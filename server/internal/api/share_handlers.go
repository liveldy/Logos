package api

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"path/filepath"
	"strconv"
	"strings"

	"logos-server/internal/audit"
	"logos-server/internal/auth"
	"logos-server/internal/locks"
	"logos-server/internal/ops"
	"logos-server/internal/share"
	"logos-server/internal/tools"
	"time"
)

func writeShareErr(w http.ResponseWriter, err error) {
	if le, ok := locks.AsLockedError(err); ok {
		writeJSON(w, http.StatusLocked, map[string]any{
			"ok":     false,
			"locked": true,
			"error":  le.Error(),
			"lock":   le,
		})
		return
	}
	switch {
	case errors.Is(err, locks.ErrShareLockedForbidden):
		writeErr(w, http.StatusForbidden, err.Error())
	case errors.Is(err, share.ErrNotFound):
		writeErr(w, http.StatusNotFound, err.Error())
	case errors.Is(err, share.ErrForbidden):
		writeErr(w, http.StatusForbidden, err.Error())
	case errors.Is(err, share.ErrTooLarge):
		writeErr(w, http.StatusRequestEntityTooLarge, "共享内容超过 32MB 大小限制")
	case errors.Is(err, share.ErrInvalid):
		writeErr(w, http.StatusBadRequest, err.Error())
	case errors.Is(err, auth.ErrQuotaExceeded) || strings.Contains(err.Error(), "quota exceeded"):
		writeErr(w, http.StatusRequestEntityTooLarge, "个人云端空间剩余配额不足，无法移入此共享项目")
	default:
		writeErr(w, http.StatusInternalServerError, err.Error())
	}
}

func (s *Server) handleListShares(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	mine := q.Get("mine") == "1" || q.Get("mine") == "true"

	items, err := s.shareMgr.ListItems(share.ListFilter{
		ViewerID: viewerID,
		Kind:     strings.TrimSpace(q.Get("kind")),
		Status:   strings.TrimSpace(q.Get("status")),
		Query:    strings.TrimSpace(q.Get("q")),
		Sort:     strings.TrimSpace(q.Get("sort")),
		MineOnly: mine,
		Limit:    limit,
	})
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":             true,
		"items":          items,
		"max_share_bytes": share.MaxShareBytes,
	})
}

func (s *Server) handleCreateShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if uid == "" {
		uid = s.workspaceOwner(r)
	}
	if uid == "" {
		uid = "local_user"
	}

	authorName := "Logos 用户"
	if s.authSvc != nil {
		if u, err := s.authSvc.GetUser(uid); err == nil && u != nil {
			if strings.TrimSpace(u.DisplayName) != "" {
				authorName = strings.TrimSpace(u.DisplayName)
			} else if strings.TrimSpace(u.Username) != "" {
				authorName = strings.TrimSpace(u.Username)
			}
		}
	}

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	if strings.HasPrefix(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
		if err := r.ParseMultipartForm(8 << 20); err != nil {
			writeErr(w, http.StatusRequestEntityTooLarge, "上传内容超过 32MB 大小限制或表单格式无效")
			return
		}
		file, hdr, err := r.FormFile("file")
		if err != nil {
			writeErr(w, http.StatusBadRequest, "请选择要共享的图像文件")
			return
		}
		defer file.Close()

		raw, err := io.ReadAll(io.LimitReader(file, share.MaxShareBytes+1))
		if err != nil {
			writeErr(w, http.StatusBadRequest, "读取图像文件失败")
			return
		}
		if int64(len(raw)) > share.MaxShareBytes {
			writeErr(w, http.StatusRequestEntityTooLarge, "图像文件超过 32MB 大小限制")
			return
		}
		tags := splitTagsField(r.FormValue("tags"))
		opts := s.shareCreateOptionsForUser(
			r.Context(),
			uid,
			r.FormValue("vault_scope"),
			r.FormValue("vault_path"),
		)
		item, err := s.shareMgr.CreateImageWithOptions(
			uid,
			authorName,
			r.FormValue("title"),
			r.FormValue("description"),
			tags,
			hdr.Filename,
			hdr.Header.Get("Content-Type"),
			raw,
			opts,
		)
		if err != nil {
			writeShareErr(w, err)
			return
		}
		auditAction := fmt.Sprintf("提交共享图像《%s》", item.Title)
		if item.Status == share.StatusApproved {
			auditAction = fmt.Sprintf("发布共享图像《%s》（管理员直通免审）", item.Title)
		}
		s.auditLog(r, audit.LevelInfo, "share", uid, "share_create_image", auditAction, fmt.Sprintf("share_id=%s status=%s size=%d", item.ID, item.Status, item.SizeBytes))
		writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "item": item})
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(1<<20))
	var payload struct {
		Kind               string                      `json:"kind"`
		Title              string                      `json:"title"`
		Author             string                      `json:"author"`
		Cover              string                      `json:"cover"`
		Description        string                      `json:"description"`
		Tags               []string                    `json:"tags"`
		SourceCollectionID string                      `json:"source_collection_id"`
		SourceDocID        string                      `json:"source_doc_id"`
		SourceBookID       string                      `json:"source_book_id"`
		VaultScope         string                      `json:"vault_scope"`
		VaultPath          string                      `json:"vault_path"`
		Content            string                      `json:"content"`
		Chapters           []share.ShareChapter        `json:"chapters"`
		Books              []share.ShareCollectionBook `json:"books"`
		Docs               []share.ShareCollectionDoc  `json:"docs"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			writeErr(w, http.StatusRequestEntityTooLarge, "共享内容超过 32MB 大小限制")
			return
		}
		writeErr(w, http.StatusBadRequest, "无效的共享请求体")
		return
	}

	opts := s.shareCreateOptionsForUser(r.Context(), uid, payload.VaultScope, payload.VaultPath)
	var (
		item *share.ShareItem
		err  error
	)
	switch strings.ToLower(strings.TrimSpace(payload.Kind)) {
	case share.KindDoc:
		item, err = s.shareMgr.CreateDocWithOptions(uid, authorName, share.CreateDocInput{
			SourceDocID: payload.SourceDocID,
			Title:       payload.Title,
			Description: payload.Description,
			Tags:        payload.Tags,
			Content:     payload.Content,
		}, opts)
	case share.KindBook:
		item, err = s.shareMgr.CreateBookWithOptions(uid, authorName, share.CreateBookInput{
			SourceBookID: payload.SourceBookID,
			Title:        payload.Title,
			Author:       payload.Author,
			Cover:        payload.Cover,
			Description:  payload.Description,
			Tags:         payload.Tags,
			Chapters:     payload.Chapters,
		}, opts)
	case share.KindCollection:
		item, err = s.shareMgr.CreateCollectionWithOptions(uid, authorName, share.CreateCollectionInput{
			SourceCollectionID: payload.SourceCollectionID,
			Title:              payload.Title,
			Author:             payload.Author,
			Cover:              payload.Cover,
			Description:        payload.Description,
			Tags:               payload.Tags,
			Books:              payload.Books,
			Docs:               payload.Docs,
		}, opts)
	default:
		writeErr(w, http.StatusBadRequest, "请选择有效共享类型：collection、book、doc 或 image")
		return
	}
	if err != nil {
		writeShareErr(w, err)
		return
	}
	auditMsg := fmt.Sprintf("提交共享 %s《%s》", item.Kind, item.Title)
	if item.Status == share.StatusApproved {
		auditMsg = fmt.Sprintf("发布共享 %s《%s》（管理员直通免审）", item.Kind, item.Title)
	}
	s.auditLog(r, audit.LevelInfo, "share", uid, "share_create", auditMsg, fmt.Sprintf("share_id=%s status=%s size=%d", item.ID, item.Status, item.SizeBytes))
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "item": item})
}

func (s *Server) shareCreateOptionsForUser(ctx context.Context, uid, vaultScope, vaultPath string) share.CreateOptions {
	opts := share.CreateOptions{
		SourceVaultScope: strings.TrimSpace(vaultScope),
		SourceVaultPath:  strings.TrimSpace(vaultPath),
	}
	if s.authSvc != nil && strings.TrimSpace(uid) != "" {
		allowAuto := true
		if mgr := s.ensureRuntimeCfg(); mgr != nil {
			allowAuto = mgr.AppInternal().AdminShareAutoApprove
		}
		isAdmin, isTopAdmin, _, displayName := s.authSvc.ResolveHolosAdminStatus(ctx, uid)
		if isAdmin || isTopAdmin {
			opts.AutoApprove = allowAuto
			opts.IsAdmin = true
			if isTopAdmin {
				opts.ReviewerID = "holos_top_admin:" + uid
				if displayName != "" {
					opts.ReviewerName = "顶级管理员直通免审 (" + displayName + ")"
				} else {
					opts.ReviewerName = "顶级管理员直通免审"
				}
			} else {
				opts.ReviewerID = "holos_admin:" + uid
				if displayName != "" {
					opts.ReviewerName = "管理员直通免审 (" + displayName + ")"
				} else {
					opts.ReviewerName = "管理员直通免审"
				}
			}
		}
	}
	return opts
}

func (s *Server) handleGetShare(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	id := r.PathValue("id")
	item, err := s.shareMgr.GetItem(id, viewerID, true)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if r.URL.Query().Get("skip_view") != "1" && item.Status == share.StatusApproved {
		s.shareMgr.IncrementViews(id)
		item.Views++
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": item})
}

func (s *Server) handleToggleShareLike(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	liked, count, err := s.shareMgr.ToggleLike(id, uid)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "liked": liked, "likes": count})
}

func (s *Server) handleTrackShareEvent(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if _, err := s.shareMgr.GetItem(id, auth.UserIDFromContext(r.Context()), false); err != nil {
		writeShareErr(w, err)
		return
	}
	var body struct {
		Event string `json:"event"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body)
	switch strings.ToLower(strings.TrimSpace(body.Event)) {
	case "share":
		s.shareMgr.IncrementShares(id)
	case "download":
		s.shareMgr.IncrementDownloads(id)
	case "view":
		s.shareMgr.IncrementViews(id)
	default:
		writeErr(w, http.StatusBadRequest, "unsupported share event")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleUpdateShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if uid == "" {
		uid = s.workspaceOwner(r)
	}
	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
	var payload struct {
		Kind               *string                    `json:"kind"`
		Title              *string                    `json:"title"`
		Author             *string                    `json:"author"`
		Cover              *string                    `json:"cover"`
		Description        *string                    `json:"description"`
		Tags               []string                   `json:"tags"`
		Content            *string                    `json:"content"`
		Chapters           []share.ShareChapter       `json:"chapters"`
		CollectionMeta     *share.ShareCollectionMeta `json:"collection_meta"`
		SourceCollectionID string                     `json:"source_collection_id"`
		SourceBookID       string                     `json:"source_book_id"`
		SourceDocID        string                     `json:"source_doc_id"`
	}
	rawBody, err := io.ReadAll(r.Body)
	if err != nil {
		writeErr(w, http.StatusRequestEntityTooLarge, "更新内容超过 32MB 大小限制")
		return
	}
	if err := json.Unmarshal(rawBody, &payload); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的共享更新请求体")
		return
	}
	var rawMap map[string]any
	_ = json.Unmarshal(rawBody, &rawMap)
	_, hasTags := rawMap["tags"]
	_, hasChapters := rawMap["chapters"]

	opts := s.shareCreateOptionsForUser(r.Context(), uid, "", "")
	item, err := s.shareMgr.UpdateOwnedItemWithOptions(r.PathValue("id"), uid, share.UpdateOwnedShareInput{
		Kind:               payload.Kind,
		Title:              payload.Title,
		Author:             payload.Author,
		Cover:              payload.Cover,
		Description:        payload.Description,
		Tags:               payload.Tags,
		HasTags:            hasTags,
		Content:            payload.Content,
		Chapters:           payload.Chapters,
		HasChapters:        hasChapters,
		CollectionMeta:     payload.CollectionMeta,
		SourceCollectionID: payload.SourceCollectionID,
		SourceBookID:       payload.SourceBookID,
		SourceDocID:        payload.SourceDocID,
	}, opts)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if opts.IsAdmin {
		s.auditLog(r, audit.LevelInfo, "share", uid, "share_admin_overwrite", fmt.Sprintf("管理员覆盖修改共享《%s》", item.Title), fmt.Sprintf("share_id=%s kind=%s", item.ID, item.Kind))
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": item})
}

func (s *Server) handleDeleteShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if uid == "" {
		uid = s.workspaceOwner(r)
	}
	opts := s.shareCreateOptionsForUser(r.Context(), uid, "", "")
	if err := s.shareMgr.DeleteItem(r.PathValue("id"), uid, opts.IsAdmin); err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleShareFile(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	data, ct, _, err := s.shareMgr.ReadImageBytes(r.PathValue("id"), viewerID)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleShareDownload(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	id := r.PathValue("id")
	data, fname, mimeType, _, err := s.shareMgr.BuildDownloadPayload(id, viewerID)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	s.shareMgr.IncrementDownloads(id)
	if mimeType != "" {
		w.Header().Set("Content-Type", mimeType)
	}
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename*=UTF-8''%s", url.PathEscape(fname)))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleExportSharePDF(w http.ResponseWriter, r *http.Request) {
	if s.shareMgr == nil || s.pdfExporter == nil {
		writeErr(w, http.StatusServiceUnavailable, "共享 PDF 导出服务暂未就绪")
		return
	}
	viewerID := auth.UserIDFromContext(r.Context())
	id := r.PathValue("id")
	item, err := s.shareMgr.GetItem(id, viewerID, true)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if item.Kind != share.KindDoc && item.Kind != share.KindBook && item.Kind != share.KindCollection {
		writeErr(w, http.StatusBadRequest, "仅支持将共享合集、书籍或文档导出为 PDF")
		return
	}

	r, uid := s.withWorkspaceOwner(r)
	if uid != "" && !strings.HasPrefix(uid, "client_") {
		if qErr := s.authSvc.CheckQuota(uid, item.SizeBytes+65536); qErr != nil {
			writeKBError(w, http.StatusRequestEntityTooLarge, qErr)
			return
		}
	}

	pubName := strings.TrimSpace(item.PublisherName)
	if pubName == "" {
		pubName = strings.TrimSpace(item.AuthorName)
	}
	if pubName == "" {
		pubName = "Logos 用户"
	}

	if item.Kind == share.KindDoc {
		runJSONWithKeepalive(w, r, func() (map[string]any, error) {
			outPath, pdfURL, err := s.pdfExporter.Export(r.Context(), item.Title, pubName, item.Content)
			if err != nil {
				return nil, err
			}
			s.shareMgr.IncrementDownloads(id)
			return map[string]any{
				"ok":       true,
				"pdf_url":  pdfURL,
				"pdf_path": outPath,
				"filename": filepath.Base(outPath),
			}, nil
		})
		return
	}

	bookAuthor := ""
	cover := strings.TrimSpace(item.Cover)
	var chapters []tools.BookExportDoc
	if item.Kind == share.KindCollection && item.CollectionMeta != nil {
		bookAuthor = strings.TrimSpace(item.CollectionMeta.Author)
		if cover == "" {
			cover = strings.TrimSpace(item.CollectionMeta.Cover)
		}
		for _, bk := range item.CollectionMeta.Books {
			for _, ch := range bk.Chapters {
				grp := strings.TrimSpace(bk.Title)
				if strings.TrimSpace(ch.GroupName) != "" {
					grp += " · " + strings.TrimSpace(ch.GroupName)
				}
				chapters = append(chapters, tools.BookExportDoc{
					Title:     ch.Title,
					GroupName: grp,
					Markdown:  ch.Content,
				})
			}
		}
		for _, d := range item.CollectionMeta.Docs {
			chapters = append(chapters, tools.BookExportDoc{
				Title:     d.Title,
				GroupName: "独立文档",
				Markdown:  d.Content,
			})
		}
	} else if item.BookMeta != nil {
		bookAuthor = strings.TrimSpace(item.BookMeta.Author)
		if cover == "" {
			cover = strings.TrimSpace(item.BookMeta.Cover)
		}
		for _, ch := range item.BookMeta.Chapters {
			chapters = append(chapters, tools.BookExportDoc{
				Title:     ch.Title,
				GroupName: ch.GroupName,
				Markdown:  ch.Content,
			})
		}
	}
	if len(chapters) == 0 {
		writeErr(w, http.StatusBadRequest, "该共享条目内暂无章节可导出")
		return
	}
	displayAuthor := pubName
	if bookAuthor != "" && bookAuthor != pubName {
		displayAuthor = fmt.Sprintf("%s（发布者：%s）", bookAuthor, pubName)
	} else if bookAuthor != "" {
		displayAuthor = bookAuthor
	}
	bookIn := tools.BookExportInput{
		Title:       item.Title,
		Author:      displayAuthor,
		Cover:       cover,
		Description: item.Description,
		Docs:        chapters,
	}
	runJSONWithKeepalive(w, r, func() (map[string]any, error) {
		outPath, pdfURL, err := s.pdfExporter.ExportBook(r.Context(), bookIn)
		if err != nil {
			return nil, err
		}
		s.shareMgr.IncrementDownloads(id)
		return map[string]any{
			"ok":       true,
			"pdf_url":  pdfURL,
			"pdf_path": outPath,
			"filename": filepath.Base(outPath),
		}, nil
	})
}

func (s *Server) handleShareAsset(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	data, ct, err := s.shareMgr.ReadAssetBytes(r.PathValue("id"), viewerID, r.PathValue("filename"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if ct != "" {
		w.Header().Set("Content-Type", ct)
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(data)
}

func (s *Server) handleImportShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	if uid == "" {
		uid = s.workspaceOwner(r)
	}
	var body struct {
		TargetCollectionID string `json:"target_collection_id"`
		TargetBookID       string `json:"target_book_id"`
		TargetDocID        string `json:"target_doc_id"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body)
	res, err := s.shareMgr.ImportToCloudKBWithTargetCollection(r.PathValue("id"), uid, strings.TrimSpace(body.TargetCollectionID), strings.TrimSpace(body.TargetBookID), strings.TrimSpace(body.TargetDocID))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	s.shareMgr.IncrementDownloads(r.PathValue("id"))
	s.auditLog(r, audit.LevelInfo, "share", uid, "share_import", "从共享区移入个人知识库", fmt.Sprintf("share_id=%s", r.PathValue("id")))
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "imported": res})
}

func (s *Server) handleSyncKBBookShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	res, err := s.shareMgr.SyncBookFromShare(uid, r.PathValue("id"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "imported": res})
}

func (s *Server) handleSyncKBDocShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	res, err := s.shareMgr.SyncDocFromShare(uid, r.PathValue("id"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "imported": res})
}

func (s *Server) verifyShareAPIRequest(r *http.Request) bool {
	if s.verifyHolosCallback(r) {
		return true
	}
	candidates := []string{
		strings.TrimSpace(r.Header.Get("X-Share-API-Token")),
		strings.TrimSpace(r.Header.Get("X-API-Key")),
	}
	if h := r.Header.Get("Authorization"); strings.HasPrefix(strings.ToLower(h), "bearer ") {
		candidates = append(candidates, strings.TrimSpace(h[7:]))
	}
	for _, tok := range candidates {
		if tok != "" && s.shareMgr.VerifyShareAPIToken(tok) {
			return true
		}
	}
	return false
}

func (s *Server) verifyHolosCallback(r *http.Request) bool {
	if s.holosCtrl == nil {
		return false
	}
	tok := strings.TrimSpace(r.Header.Get("X-Holos-Callback-Token"))
	return tok != "" && s.holosCtrl.VerifyCallbackToken(tok)
}

func (s *Server) handleAPIUploadShare(w http.ResponseWriter, r *http.Request) {
	if !s.verifyShareAPIRequest(r) {
		writeErr(w, http.StatusUnauthorized, "missing or invalid Share API token")
		return
	}

	opts := share.CreateOptions{
		AutoApprove:  true,
		ReviewerID:   "api_upload",
		ReviewerName: "API 直传免审",
	}

	ct := strings.ToLower(r.Header.Get("Content-Type"))
	var (
		item *share.ShareItem
		err  error
	)

	if strings.HasPrefix(ct, "multipart/form-data") {
		r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
		if err := r.ParseMultipartForm(8 << 20); err != nil {
			writeErr(w, http.StatusRequestEntityTooLarge, "上传内容超过 32MB 大小限制或表单格式无效")
			return
		}
		authorID := strings.TrimSpace(r.FormValue("author_id"))
		if authorID == "" {
			authorID = "api_publisher"
		}
		authorName := strings.TrimSpace(r.FormValue("author_name"))
		if authorName == "" {
			authorName = "API 发布者"
		}
		title := strings.TrimSpace(r.FormValue("title"))
		desc := strings.TrimSpace(r.FormValue("description"))
		tags := splitTagsField(r.FormValue("tags"))
		kind := strings.ToLower(strings.TrimSpace(r.FormValue("kind")))

		if kind == share.KindBook || (kind == "" && strings.TrimSpace(r.FormValue("chapters")) != "") {
			var chapters []share.ShareChapter
			if chRaw := strings.TrimSpace(r.FormValue("chapters")); chRaw != "" {
				if jErr := json.Unmarshal([]byte(chRaw), &chapters); jErr != nil {
					writeErr(w, http.StatusBadRequest, "chapters 必须为合法 JSON 数组")
					return
				}
			}
			item, err = s.shareMgr.CreateBookWithOptions(authorID, authorName, share.CreateBookInput{
				Title:       title,
				Author:      strings.TrimSpace(r.FormValue("author")),
				Cover:       strings.TrimSpace(r.FormValue("cover")),
				Description: desc,
				Tags:        tags,
				Chapters:    chapters,
			}, opts)
		} else if file, hdr, fErr := r.FormFile("file"); fErr == nil {
			defer file.Close()
			raw, rErr := io.ReadAll(io.LimitReader(file, share.MaxShareBytes+1))
			if rErr != nil {
				writeErr(w, http.StatusBadRequest, "读取上传文件失败")
				return
			}
			if int64(len(raw)) > share.MaxShareBytes {
				writeErr(w, http.StatusRequestEntityTooLarge, "上传内容超过 32MB 大小限制")
				return
			}
			ext := strings.ToLower(filepath.Ext(strings.TrimSpace(hdr.Filename)))
			if kind == "" {
				switch ext {
				case ".md", ".markdown", ".txt", ".tex", ".rst":
					kind = share.KindDoc
				default:
					kind = share.KindImage
				}
			}
			if kind == share.KindDoc {
				if title == "" {
					title = strings.TrimSuffix(filepath.Base(hdr.Filename), ext)
				}
				item, err = s.shareMgr.CreateDocWithOptions(authorID, authorName, share.CreateDocInput{
					Title:       title,
					Description: desc,
					Tags:        tags,
					Content:     string(raw),
				}, opts)
			} else {
				item, err = s.shareMgr.CreateImageWithOptions(authorID, authorName, title, desc, tags, hdr.Filename, hdr.Header.Get("Content-Type"), raw, opts)
			}
		} else {
			content := r.FormValue("content")
			if strings.TrimSpace(content) == "" {
				writeErr(w, http.StatusBadRequest, "multipart 请求请提供 file 文件、content 文本或 chapters")
				return
			}
			item, err = s.shareMgr.CreateDocWithOptions(authorID, authorName, share.CreateDocInput{
				Title:       title,
				Description: desc,
				Tags:        tags,
				Content:     content,
			}, opts)
		}
	} else {
		r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
		var payload struct {
			Kind          string               `json:"kind"`
			Title         string               `json:"title"`
			AuthorID      string               `json:"author_id"`
			AuthorName    string               `json:"author_name"`
			Author        string               `json:"author"`
			Cover         string               `json:"cover"`
			Description   string               `json:"description"`
			Tags          []string             `json:"tags"`
			Content       string               `json:"content"`
			ContentBase64 string               `json:"content_base64"`
			Chapters      []share.ShareChapter `json:"chapters"`
			Filename      string               `json:"filename"`
			MimeType      string               `json:"mime_type"`
			ImageBase64   string               `json:"image_base64"`
		}
		if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
			if strings.Contains(strings.ToLower(err.Error()), "too large") {
				writeErr(w, http.StatusRequestEntityTooLarge, "上传内容超过 32MB 大小限制")
				return
			}
			writeErr(w, http.StatusBadRequest, "无效的 JSON 请求体")
			return
		}
		authorID := strings.TrimSpace(payload.AuthorID)
		if authorID == "" {
			authorID = "api_publisher"
		}
		authorName := strings.TrimSpace(payload.AuthorName)
		if authorName == "" {
			authorName = strings.TrimSpace(payload.Author)
		}
		if authorName == "" {
			authorName = "API 发布者"
		}
		kind := strings.ToLower(strings.TrimSpace(payload.Kind))
		if kind == "" {
			switch {
			case len(payload.Chapters) > 0:
				kind = share.KindBook
			case strings.TrimSpace(payload.ImageBase64) != "":
				kind = share.KindImage
			default:
				kind = share.KindDoc
			}
		}

		switch kind {
		case share.KindDoc:
			md := payload.Content
			if md == "" && strings.TrimSpace(payload.ContentBase64) != "" {
				rawB64 := strings.TrimSpace(payload.ContentBase64)
				if decoded, decErr := base64.StdEncoding.DecodeString(rawB64); decErr == nil {
					md = string(decoded)
				} else if decoded, decErr := base64.RawStdEncoding.DecodeString(rawB64); decErr == nil {
					md = string(decoded)
				} else {
					writeErr(w, http.StatusBadRequest, "content_base64 解码失败")
					return
				}
			}
			item, err = s.shareMgr.CreateDocWithOptions(authorID, authorName, share.CreateDocInput{
				Title:       payload.Title,
				Description: payload.Description,
				Tags:        payload.Tags,
				Content:     md,
			}, opts)
		case share.KindBook:
			item, err = s.shareMgr.CreateBookWithOptions(authorID, authorName, share.CreateBookInput{
				Title:       payload.Title,
				Author:      payload.Author,
				Cover:       payload.Cover,
				Description: payload.Description,
				Tags:        payload.Tags,
				Chapters:    payload.Chapters,
			}, opts)
		case share.KindImage:
			rawStr := strings.TrimSpace(payload.ImageBase64)
			mimeType := strings.TrimSpace(payload.MimeType)
			if idx := strings.Index(rawStr, ";base64,"); idx > 0 && strings.HasPrefix(strings.ToLower(rawStr), "data:") {
				if mimeType == "" {
					mimeType = strings.TrimPrefix(rawStr[:idx], "data:")
				}
				rawStr = rawStr[idx+8:]
			}
			imgBytes, decErr := base64.StdEncoding.DecodeString(rawStr)
			if decErr != nil {
				imgBytes, decErr = base64.RawStdEncoding.DecodeString(rawStr)
			}
			if decErr != nil || len(imgBytes) == 0 {
				writeErr(w, http.StatusBadRequest, "请提供有效的 image_base64 图像数据")
				return
			}
			fname := strings.TrimSpace(payload.Filename)
			if fname == "" {
				fname = "api_upload.png"
			}
			item, err = s.shareMgr.CreateImageWithOptions(authorID, authorName, payload.Title, payload.Description, payload.Tags, fname, mimeType, imgBytes, opts)
		default:
			writeErr(w, http.StatusBadRequest, "kind 必须为 doc、book 或 image")
			return
		}
	}

	if err != nil {
		writeShareErr(w, err)
		return
	}
	pubBase := strings.TrimRight(strings.TrimSpace(s.cfg.Snapshot().PublicURL), "/")
	if pubBase == "" {
		pubBase = "https://logos.lmliheng.work"
	}
	writeJSON(w, http.StatusCreated, map[string]any{
		"ok":           true,
		"auto_approved": true,
		"item":         item,
		"share_url":    fmt.Sprintf("%s/?share=%s", pubBase, item.ID),
		"download_url": fmt.Sprintf("%s/api/share/items/%s/download", pubBase, item.ID),
	})
}

func (s *Server) handleHolosListUsers(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	users, err := s.authSvc.ListUsersForMonitor()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "users": users})
}

func (s *Server) handleHolosGetUser(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		writeErr(w, http.StatusBadRequest, "missing user id")
		return
	}
	users, err := s.authSvc.ListUsersForMonitor()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	for _, u := range users {
		if u.ID == id || u.HolosSub == id || strings.EqualFold(u.Username, id) || strings.EqualFold(u.Email, id) {
			writeJSON(w, http.StatusOK, map[string]any{"ok": true, "user": u})
			return
		}
	}
	writeErr(w, http.StatusNotFound, "未找到云端用户")
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func (s *Server) handleHolosAction(w http.ResponseWriter, r *http.Request) {
	if s.holosCtrl == nil {
		writeErr(w, http.StatusServiceUnavailable, "Holos monitor controller unavailable")
		return
	}
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
	var req struct {
		PanelID    string         `json:"panel_id"`
		ActionID   string         `json:"action_id"`
		ItemID     string         `json:"item_id"`
		InputValue string         `json:"input_value"`
		Extra      map[string]any `json:"extra"`
		Data       map[string]any `json:"data"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid callback payload")
		return
	}
	extra := req.Extra
	if len(extra) == 0 && len(req.Data) > 0 {
		extra = req.Data
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	if req.PanelID == "cloud_logs" || req.ActionID == "view_user_logs" || req.ActionID == "export_user_logs" {
		resp, statusCode, lErr := s.handleHolosCloudLogsAction(req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
		if lErr != nil {
			writeErr(w, statusCode, lErr.Error())
			return
		}
		writeJSON(w, http.StatusOK, resp)
		return
	}
	if req.PanelID == "tools_manage" {
		resp, status, tErr := s.handleHolosToolsAction(req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
		if tErr != nil {
			s.auditLog(r, audit.LevelError, "tools", actorID, "holos_tools_action_error", fmt.Sprintf("Holos 工具链操作 %s 失败", req.ActionID), tErr.Error())
			writeErr(w, status, tErr.Error())
			return
		}
		if req.ActionID != "get_tool_template" && req.ActionID != "get_tool" {
			s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_tools_action", fmt.Sprintf("Holos 工具链操作 %s (%s)", req.ActionID, req.ItemID), fmt.Sprintf("actor=%s", actorName))
		}
		writeJSON(w, status, resp)
		return
	}
	if req.PanelID == "engines_manage" {
		resp, status, eErr := s.handleHolosEnginesAction(r.Context(), req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
		if eErr != nil {
			s.auditLog(r, audit.LevelError, "tools", actorID, "holos_engines_action_error", fmt.Sprintf("Holos 引擎窗口操作 %s 失败", req.ActionID), eErr.Error())
			writeErr(w, status, eErr.Error())
			return
		}
		if req.ActionID != "get_engine" && req.ActionID != "probe_engines" {
			s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_engines_action", fmt.Sprintf("Holos 引擎窗口操作 %s (%s)", req.ActionID, req.ItemID), fmt.Sprintf("actor=%s", actorName))
		}
		writeJSON(w, status, resp)
		return
	}
	if req.PanelID == "server_ops" {
		resp, status, oErr := s.handleHolosOpsAction(req.ActionID, req.InputValue, extra, actorID, actorName)
		if oErr != nil {
			writeErr(w, status, oErr.Error())
			return
		}
		s.auditLog(r, audit.LevelInfo, "system", actorID, "holos_ops_"+req.ActionID, fmt.Sprint(resp["message"]), fmt.Sprintf("actor=%s", actorName))
		writeJSON(w, status, resp)
		return
	}
	if req.PanelID == "chat_telemetry" {
		if s.assistant == nil {
			writeErr(w, http.StatusServiceUnavailable, "AI 助手服务未初始化")
			return
		}
		resp, cErr := s.assistant.HandleHolosChatTelemetryAction(req.ActionID, req.ItemID)
		if cErr != nil {
			writeErr(w, http.StatusBadRequest, cErr.Error())
			return
		}
		writeJSON(w, http.StatusOK, resp)
		return
	}
	if req.PanelID == "agent_assistant_cfg" || req.PanelID == "agent_teaching_cfg" || req.PanelID == "app_internal_cfg" || req.PanelID == "official_ai_cfg" {
		resp, status, cErr := s.handleHolosRuntimeConfigAction(req.PanelID, req.ActionID, req.ItemID, extra, actorID, actorName)
		if cErr != nil {
			writeErr(w, status, cErr.Error())
			return
		}
		s.auditLog(r, audit.LevelInfo, "config", actorID, "holos_cfg_"+req.ActionID, fmt.Sprint(resp["message"]), fmt.Sprintf("panel=%s actor=%s", req.PanelID, actorName))
		writeJSON(w, status, resp)
		return
	}
	resp, err := s.shareMgr.ApplyHolosActionWithExtra(req.PanelID, req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "share", "", "holos_"+req.ActionID, fmt.Sprint(resp["message"]), fmt.Sprintf("panel=%s item=%s actor=%s", req.PanelID, req.ItemID, actorName))
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleHolosToolsAction(actionID, itemID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	if s.registry == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("工具注册表未初始化")
	}
	actor := strings.TrimSpace(actorName)
	if actor == "" {
		actor = strings.TrimSpace(actorID)
	}
	if actor == "" {
		actor = "holos-admin"
	}

	switch actionID {
	case "get_tool_template":
		tpl := tools.ManagedTool{
			ID:             "",
			Kind:           "http",
			Name:           "",
			ZhName:         "",
			Category:       "custom",
			Description:    "",
			Enabled:        true,
			MaxConcurrency: 4,
			TimeoutSec:     60,
			IsBuiltin:      false,
			ParametersSchemaJSON: `{
  "type": "object",
  "required": ["query"],
  "properties": {
    "query": {
      "type": "string",
      "description": "输入参数说明"
    }
  }
}`,
			ConfigJSON: `{
  "url": "https://example.com/api/tool",
  "method": "POST",
  "headers": {},
  "body_template": "",
  "allow_private": false
}`,
		}
		return map[string]any{
			"ok":          true,
			"modal_type":  "tool",
			"modal_mode":  "create",
			"save_action": "create_tool",
			"tool":        tpl,
		}, http.StatusOK, nil

	case "get_tool":
		mt, err := s.registry.GetManagedTool(itemID)
		if err != nil {
			return nil, http.StatusNotFound, err
		}
		return map[string]any{
			"ok":          true,
			"modal_type":  "tool",
			"modal_mode":  "edit",
			"save_action": "edit_tool",
			"tool":        mt,
		}, http.StatusOK, nil

	case "create_tool", "add_tool":
		def := tools.ManagedTool{
			Kind:           "http",
			Category:       "custom",
			Enabled:        true,
			MaxConcurrency: 4,
			TimeoutSec:     60,
		}
		mt, err := decodeManagedToolPayload(itemID, inputValue, extra, &def)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		saved, err := s.registry.UpsertManagedTool(mt, actor, true)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已新增工具 %s (%s)", saved.ZhName, saved.ID),
			"tool":    saved,
		}, http.StatusOK, nil

	case "edit_tool", "save_tool":
		targetID := strings.TrimSpace(itemID)
		if targetID == "" {
			if v, ok := extra["id"].(string); ok {
				targetID = strings.TrimSpace(v)
			}
		}
		if targetID == "" {
			if tm, ok := extra["tool"].(map[string]any); ok {
				if v, ok := tm["id"].(string); ok {
					targetID = strings.TrimSpace(v)
				}
			}
		}
		existing, err := s.registry.GetManagedTool(targetID)
		if err != nil {
			return nil, http.StatusNotFound, err
		}
		mt, err := decodeManagedToolPayload(targetID, inputValue, extra, existing)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		saved, err := s.registry.UpsertManagedTool(mt, actor, false)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已保存工具 %s (%s) 配置", saved.ZhName, saved.ID),
			"tool":    saved,
		}, http.StatusOK, nil

	case "toggle_tool":
		var setEnabled *bool
		if v, ok := extra["enabled"].(bool); ok {
			setEnabled = &v
		}
		saved, err := s.registry.ToggleManagedTool(itemID, setEnabled, actor)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		stateText := "停用"
		if saved.Enabled {
			stateText = "启用"
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已%s工具 %s (%s)", stateText, saved.ZhName, saved.ID),
			"tool":    saved,
		}, http.StatusOK, nil

	case "delete_tool":
		if err := s.registry.DeleteManagedTool(itemID); err != nil {
			return nil, http.StatusBadRequest, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已删除自定义工具 %s", itemID),
		}, http.StatusOK, nil

	default:
		return nil, http.StatusBadRequest, fmt.Errorf("未知工具链管理操作: %s", actionID)
	}
}

func decodeManagedToolPayload(itemID, inputValue string, extra map[string]any, base *tools.ManagedTool) (tools.ManagedTool, error) {
	var mt tools.ManagedTool
	if base != nil {
		mt = *base
	}
	src := extra
	if tm, ok := extra["tool"].(map[string]any); ok && tm != nil {
		src = tm
	}
	if len(src) > 0 {
		rawBytes, _ := json.Marshal(src)
		if err := json.Unmarshal(rawBytes, &mt); err != nil {
			return mt, fmt.Errorf("工具参数解析失败: %w", err)
		}
	}
	iv := strings.TrimSpace(inputValue)
	if strings.HasPrefix(iv, "{") {
		if err := json.Unmarshal([]byte(iv), &mt); err != nil {
			return mt, fmt.Errorf("输入 JSON 解析失败: %w", err)
		}
	} else if iv != "" && mt.ID == "" && strings.TrimSpace(itemID) == "" {
		mt.ID = iv
	}
	if strings.TrimSpace(mt.ID) == "" && strings.TrimSpace(itemID) != "" {
		mt.ID = strings.TrimSpace(itemID)
	}
	return mt, nil
}

func (s *Server) handleHolosListTools(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	if s.registry == nil {
		writeErr(w, http.StatusServiceUnavailable, "工具注册表未初始化")
		return
	}
	list, err := s.registry.ListAllManaged()
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "tools": list})
}

func (s *Server) handleHolosCreateTool(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	if s.registry == nil {
		writeErr(w, http.StatusServiceUnavailable, "工具注册表未初始化")
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		writeErr(w, http.StatusBadRequest, "无效 JSON 请求体")
		return
	}
	def := tools.ManagedTool{
		Kind:           "http",
		Category:       "custom",
		Enabled:        true,
		MaxConcurrency: 4,
		TimeoutSec:     60,
	}
	mt, err := decodeManagedToolPayload("", "", payload, &def)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	saved, err := s.registry.UpsertManagedTool(mt, firstStr(actorName, actorID, "holos-api"), true)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_tool_create", fmt.Sprintf("新增工具 %s (%s)", saved.ZhName, saved.ID), saved.Kind)
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "tool": saved})
}

func (s *Server) handleHolosUpdateTool(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	if s.registry == nil {
		writeErr(w, http.StatusServiceUnavailable, "工具注册表未初始化")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	existing, err := s.registry.GetManagedTool(id)
	if err != nil {
		writeErr(w, http.StatusNotFound, err.Error())
		return
	}
	raw, err := io.ReadAll(io.LimitReader(r.Body, 2<<20))
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	var payload map[string]any
	if err := json.Unmarshal(raw, &payload); err != nil {
		writeErr(w, http.StatusBadRequest, "无效 JSON 请求体")
		return
	}
	mt, err := decodeManagedToolPayload(id, "", payload, existing)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	mt.ID = id
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	saved, err := s.registry.UpsertManagedTool(mt, firstStr(actorName, actorID, "holos-api"), false)
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_tool_update", fmt.Sprintf("更新工具 %s (%s)", saved.ZhName, saved.ID), saved.Kind)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "tool": saved})
}

func (s *Server) handleHolosDeleteTool(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	if s.registry == nil {
		writeErr(w, http.StatusServiceUnavailable, "工具注册表未初始化")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if err := s.registry.DeleteManagedTool(id); err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_tool_delete", fmt.Sprintf("删除自定义工具 %s", id), "")
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "deleted": id})
}

func (s *Server) handleHolosEnginesAction(ctx context.Context, actionID, itemID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	if s.registry == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("引擎注册表未初始化")
	}
	actor := firstStr(actorName, actorID, "holos-admin")
	switch strings.TrimSpace(actionID) {
	case "probe_engines":
		return s.registry.EngineRuntimeCheck(ctx, s.pyWorker, s.cfg), http.StatusOK, nil

	case "enable_all_engines":
		n, err := s.registry.EnableAllEngines(actor)
		if err != nil {
			return nil, http.StatusInternalServerError, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已恢复启用所有内置引擎（本次恢复 %d 项）", n),
		}, http.StatusOK, nil

	case "get_engine":
		eng, err := s.registry.GetManagedEngine(itemID)
		if err != nil {
			return nil, http.StatusNotFound, err
		}
		return map[string]any{
			"ok":          true,
			"message":     fmt.Sprintf("已加载引擎 %s (%s)", eng.ZhName, eng.ID),
			"save_action": "edit_engine",
			"engine":      eng,
			"fields":      tools.BuildHolosEngineFields(eng),
			"detail": map[string]any{
				"id":          eng.ID,
				"zh_name":     eng.ZhName,
				"scope":       eng.Scope,
				"category":    eng.Category,
				"enabled":     eng.Enabled,
				"timeout_sec": eng.TimeoutSec,
				"updated_by":  eng.UpdatedBy,
				"updated_at":  eng.UpdatedAt,
			},
		}, http.StatusOK, nil

	case "edit_engine", "save_engine":
		targetID := strings.TrimSpace(itemID)
		if targetID == "" && extra != nil {
			if v, ok := extra["id"].(string); ok {
				targetID = strings.TrimSpace(v)
			}
		}
		existing, err := s.registry.GetManagedEngine(targetID)
		if err != nil {
			return nil, http.StatusNotFound, err
		}
		next := *existing
		if extra != nil {
			if en, ok := extra["enabled"].(bool); ok {
				next.Enabled = en
			}
			if ts, ok := extra["timeout_sec"].(float64); ok {
				next.TimeoutSec = int(ts)
			}
			if desc, ok := extra["description"].(string); ok && strings.TrimSpace(desc) != "" {
				next.Description = strings.TrimSpace(desc)
			}
			if cj, ok := extra["config_json"].(string); ok && strings.TrimSpace(cj) != "" {
				next.ConfigJSON = cj
			} else if cm, ok := extra["config_json"].(map[string]any); ok {
				if rawB, mErr := json.MarshalIndent(cm, "", "  "); mErr == nil {
					next.ConfigJSON = string(rawB)
				}
			}
		}
		if strings.HasPrefix(strings.TrimSpace(inputValue), "{") {
			next.ConfigJSON = inputValue
		}
		saved, err := s.registry.UpsertManagedEngine(next, actor)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已更新引擎 %s (%s)", saved.ZhName, saved.ID),
			"engine":  saved,
		}, http.StatusOK, nil

	case "toggle_engine":
		var setEnabled *bool
		if extra != nil {
			if v, ok := extra["enabled"].(bool); ok {
				setEnabled = &v
			}
		}
		saved, err := s.registry.ToggleManagedEngine(itemID, setEnabled, actor)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		st := "停用"
		if saved.Enabled {
			st = "启用"
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已%s引擎 %s (%s)", st, saved.ZhName, saved.ID),
			"engine":  saved,
		}, http.StatusOK, nil

	case "reset_engine":
		saved, err := s.registry.ResetManagedEngine(itemID, actor)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已将引擎 %s (%s) 恢复为默认配置", saved.ZhName, saved.ID),
			"engine":  saved,
		}, http.StatusOK, nil

	default:
		return nil, http.StatusBadRequest, fmt.Errorf("未知引擎管理操作: %s", actionID)
	}
}

func (s *Server) handleHolosListEngines(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"engines": s.registry.ListManagedEngines(),
	})
}

func (s *Server) handleHolosUpdateEngine(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	raw, err := io.ReadAll(io.LimitReader(r.Body, 1<<20))
	if err != nil {
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	var extra map[string]any
	if err := json.Unmarshal(raw, &extra); err != nil {
		writeErr(w, http.StatusBadRequest, "无效 JSON 请求体")
		return
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	resp, status, hErr := s.handleHolosEnginesAction(r.Context(), "edit_engine", id, "", extra, actorID, actorName)
	if hErr != nil {
		writeErr(w, status, hErr.Error())
		return
	}
	s.auditLog(r, audit.LevelInfo, "tools", actorID, "holos_engine_update", fmt.Sprintf("更新内置引擎 %s", id), "")
	writeJSON(w, status, resp)
}

func (s *Server) handleHolosOpsAction(actionID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	if s.opsCtrl == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("运维停服控制器未初始化")
	}
	actor := firstStr(actorName, actorID, "holos-admin")
	msg := strings.TrimSpace(inputValue)
	estSec := 30
	if extra != nil {
		if m, ok := extra["message"].(string); ok && strings.TrimSpace(m) != "" {
			msg = strings.TrimSpace(m)
		}
		if es, ok := extra["estimated_sec"].(float64); ok && es > 0 {
			estSec = int(es)
		}
	}
	switch strings.TrimSpace(actionID) {
	case "refresh_ops_status":
		st := s.opsCtrl.Snapshot()
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("当前状态：%s（活跃 AI 任务 %d 个，活跃转换任务 %d 个）", st.State, st.ActiveAIRuns, st.ActiveToolJobs),
			"stats": []map[string]any{
				{"label": "服务状态", "value": string(st.State)},
				{"label": "活跃 AI 任务", "value": st.ActiveAIRuns},
				{"label": "活跃转换任务", "value": st.ActiveToolJobs},
				{"label": "服务端版本", "value": st.ServerVersion},
			},
			"detail": st,
		}, http.StatusOK, nil

	case "enter_draining":
		st := s.opsCtrl.SetState(ops.StateDraining, msg, estSec, actor)
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已全站公告并进入更新前排空态（新 AI 已暂停，进行中 AI=%d / 转换=%d 将受保护完成）", st.ActiveAIRuns, st.ActiveToolJobs),
			"status":  st,
		}, http.StatusOK, nil

	case "prepare_update":
		st := s.opsCtrl.SetState(ops.StateUpdating, msg, estSec, actor)
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已进入更新停服保护状态，等待 %d 个 AI 与 %d 个转换任务收尾", st.ActiveAIRuns, st.ActiveToolJobs),
			"status":  st,
		}, http.StatusOK, nil

	case "resume_normal":
		st := s.opsCtrl.SetState(ops.StateNormal, "", 0, actor)
		return map[string]any{
			"ok":      true,
			"message": "已解除维护锁定并恢复全站 AI 与文档转换接入",
			"status":  st,
		}, http.StatusOK, nil

	default:
		return nil, http.StatusBadRequest, fmt.Errorf("未知运维控制操作: %s", actionID)
	}
}

func firstStr(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

func (s *Server) handleHolosCloudLogsAction(actionID, itemID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	if s.auditLogger == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("cloud audit logger unavailable")
	}
	uidFilter := strings.TrimSpace(itemID)
	if uidFilter == "__all__" || uidFilter == "all" {
		uidFilter = ""
	}
	if uidFilter != "" && strings.HasPrefix(uidFilter, "user:") {
		uidFilter = strings.TrimPrefix(uidFilter, "user:")
	}

	rawFilter := strings.TrimSpace(inputValue)
	if rawFilter == "" && extra != nil {
		if qv, ok := extra["q"]; ok && qv != nil {
			rawFilter = strings.TrimSpace(fmt.Sprint(qv))
		}
	}
	_ = actorID
	_ = actorName

	switch strings.TrimSpace(actionID) {
	case "view_logs", "view_user_logs", "filter_logs":
		f := audit.ParseFilterExpression(rawFilter, uidFilter)
		if extra != nil {
			if lv, ok := extra["level"]; ok && lv != nil {
				f.Level = strings.TrimSpace(fmt.Sprint(lv))
			}
			if cat, ok := extra["category"]; ok && cat != nil {
				f.Category = strings.TrimSpace(fmt.Sprint(cat))
			}
			if uidExtra, ok := extra["user_id"]; ok && uidExtra != nil && strings.TrimSpace(fmt.Sprint(uidExtra)) != "" {
				f.UserID = strings.TrimSpace(fmt.Sprint(uidExtra))
			}
		}
		f.Limit = 200
		logs, total, err := s.auditLogger.Query(f)
		if err != nil {
			return nil, http.StatusInternalServerError, err
		}
		title := fmt.Sprintf("Logos 全站云端运行日志（共 %d 条，展示最新 %d 条）", total, len(logs))
		if f.UserID != "" {
			title = fmt.Sprintf("用户 %s 云端运行日志（共 %d 条）", f.UserID, total)
		}
		return map[string]any{
			"ok":                     true,
			"message":                fmt.Sprintf("已加载 %d 条云端日志（总计 %d 条）", len(logs), total),
			"viewer_title":           title,
			"total":                  total,
			"logs":                   logs,
			"filter_query":           rawFilter,
			"filter_action_id":       "filter_logs",
			"export_action_id":       "export_logs_csv",
			"export_json_action_id":  "export_logs_json",
			"target_item_id":         itemID,
		}, http.StatusOK, nil

	case "export_logs_csv", "export_user_logs":
		f := audit.ParseFilterExpression(rawFilter, uidFilter)
		f.Limit = 5000
		rawCSV, count, err := s.auditLogger.ExportCSV(f)
		if err != nil {
			return nil, http.StatusInternalServerError, err
		}
		fname := fmt.Sprintf("logos-cloud-logs-%s.csv", time.Now().UTC().Format("20060102-150405"))
		if f.UserID != "" {
			fname = fmt.Sprintf("logos-logs-%s-%s.csv", f.UserID, time.Now().UTC().Format("20060102-150405"))
		}
		return map[string]any{
			"ok":                true,
			"message":           fmt.Sprintf("已生成 CSV 导出文件（%d 条日志）", count),
			"download_filename": fname,
			"download_mime":     "text/csv;charset=utf-8",
			"download_content":  string(rawCSV),
		}, http.StatusOK, nil

	case "export_logs_json":
		f := audit.ParseFilterExpression(rawFilter, uidFilter)
		f.Limit = 5000
		rawJSON, count, err := s.auditLogger.ExportJSON(f)
		if err != nil {
			return nil, http.StatusInternalServerError, err
		}
		fname := fmt.Sprintf("logos-cloud-logs-%s.json", time.Now().UTC().Format("20060102-150405"))
		if f.UserID != "" {
			fname = fmt.Sprintf("logos-logs-%s-%s.json", f.UserID, time.Now().UTC().Format("20060102-150405"))
		}
		return map[string]any{
			"ok":                true,
			"message":           fmt.Sprintf("已生成 JSON 导出文件（%d 条日志）", count),
			"download_filename": fname,
			"download_mime":     "application/json;charset=utf-8",
			"download_content":  string(rawJSON),
		}, http.StatusOK, nil

	default:
		return nil, http.StatusBadRequest, fmt.Errorf("unknown cloud_logs action: %s", actionID)
	}
}

func (s *Server) handleHolosListLogs(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	if s.auditLogger == nil {
		writeJSON(w, http.StatusOK, map[string]any{"ok": true, "total": 0, "logs": []any{}})
		return
	}
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	offset, _ := strconv.Atoi(q.Get("offset"))
	logs, total, err := s.auditLogger.Query(audit.Filter{
		UserID:   strings.TrimSpace(q.Get("user_id")),
		Level:    strings.TrimSpace(q.Get("level")),
		Category: strings.TrimSpace(q.Get("category")),
		Query:    strings.TrimSpace(q.Get("q")),
		Limit:    limit,
		Offset:   offset,
	})
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "total": total, "logs": logs})
}

func (s *Server) handleHolosExportLogs(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	if s.auditLogger == nil {
		writeErr(w, http.StatusServiceUnavailable, "cloud audit logger unavailable")
		return
	}
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	if limit <= 0 {
		limit = 5000
	}
	f := audit.Filter{
		UserID:   strings.TrimSpace(q.Get("user_id")),
		Level:    strings.TrimSpace(q.Get("level")),
		Category: strings.TrimSpace(q.Get("category")),
		Query:    strings.TrimSpace(q.Get("q")),
		Limit:    limit,
	}
	format := strings.ToLower(strings.TrimSpace(q.Get("format")))
	ts := time.Now().UTC().Format("20060102-150405")
	if format == "json" {
		raw, _, err := s.auditLogger.ExportJSON(f)
		if err != nil {
			writeErr(w, http.StatusInternalServerError, err.Error())
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"logos-cloud-logs-%s.json\"", ts))
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(raw)
		return
	}
	raw, _, err := s.auditLogger.ExportCSV(f)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	w.Header().Set("Content-Type", "text/csv; charset=utf-8")
	w.Header().Set("Content-Disposition", fmt.Sprintf("attachment; filename=\"logos-cloud-logs-%s.csv\"", ts))
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(raw)
}

func (s *Server) handleHolosListShares(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	q := r.URL.Query()
	limit, _ := strconv.Atoi(q.Get("limit"))
	items, err := s.shareMgr.ListAllItemsForHolos(strings.TrimSpace(q.Get("kind")), strings.TrimSpace(q.Get("status")), strings.TrimSpace(q.Get("q")), limit)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "items": items})
}

func (s *Server) handleHolosGetShare(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	item, err := s.shareMgr.GetHolosItemDetail(r.PathValue("id"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": item})
}

func (s *Server) handleHolosUpdateShare(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(2<<20))
	var raw map[string]any
	if err := json.NewDecoder(r.Body).Decode(&raw); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid edit payload")
		return
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	resp, err := s.shareMgr.ApplyHolosActionWithExtra("share_published", "edit_share", r.PathValue("id"), "", raw, actorID, actorName)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, resp)
}

func (s *Server) handleListShareComments(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	comments, err := s.shareMgr.ListComments(r.PathValue("id"), viewerID)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "comments": comments})
}

func (s *Server) handleCreateShareComment(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareCommentBytes+(8<<10))
	var payload struct {
		Content    string `json:"content"`
		ChapterIdx *int   `json:"chapter_idx"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			writeErr(w, http.StatusRequestEntityTooLarge, "评论内容超过 64KB 大小限制")
			return
		}
		writeErr(w, http.StatusBadRequest, "无效的评论请求体")
		return
	}

	authorName := "Logos 用户"
	if s.authSvc != nil && uid != "" {
		if u, err := s.authSvc.GetUser(uid); err == nil && u != nil {
			if strings.TrimSpace(u.DisplayName) != "" {
				authorName = strings.TrimSpace(u.DisplayName)
			} else if strings.TrimSpace(u.Username) != "" {
				authorName = strings.TrimSpace(u.Username)
			}
		}
	}

	chapterIdx := -1
	if payload.ChapterIdx != nil {
		chapterIdx = *payload.ChapterIdx
	}
	comment, item, err := s.shareMgr.AddComment(r.PathValue("id"), uid, authorName, payload.Content, chapterIdx)
	if err != nil {
		writeShareErr(w, err)
		return
	}

	if s.socialSvc != nil && item != nil && item.AuthorID != "" && item.AuthorID != uid {
		_, _ = s.socialSvc.CreateNotification(
			item.AuthorID,
			"share_comment",
			fmt.Sprintf("%s 评论了《%s》", comment.AuthorName, item.Title),
			compactShareCommentPreview(comment.Content, 120),
			map[string]any{
				"share_id":    item.ID,
				"comment_id":  comment.ID,
				"chapter_idx": comment.ChapterIdx,
			},
		)
	}
	s.auditLog(r, audit.LevelInfo, "share", uid, "share_comment_create", fmt.Sprintf("评论共享内容《%s》", item.Title), fmt.Sprintf("share_id=%s comment_id=%s", item.ID, comment.ID))
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "comment": comment})
}

func (s *Server) handleDeleteShareComment(w http.ResponseWriter, r *http.Request) {
	isAdmin := s.verifyHolosCallback(r)
	var actorID string
	if isAdmin {
		actorID = strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	} else {
		uid, ok := s.requireCloudUser(w, r)
		if !ok {
			return
		}
		actorID = uid
	}
	shareID := r.PathValue("id")
	commentID := r.PathValue("commentId")
	if err := s.shareMgr.DeleteComment(shareID, commentID, actorID, isAdmin); err != nil {
		writeShareErr(w, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "share", actorID, "share_comment_delete", "删除共享评论", fmt.Sprintf("share_id=%s comment_id=%s", shareID, commentID))
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func compactShareCommentPreview(content string, maxRunes int) string {
	collapsed := strings.Join(strings.Fields(strings.TrimSpace(content)), " ")
	runes := []rune(collapsed)
	if maxRunes > 0 && len(runes) > maxRunes {
		return string(runes[:maxRunes]) + "..."
	}
	return collapsed
}

func splitTagsField(raw string) []string {
	var out []string
	for _, seg := range strings.Split(raw, ",") {
		s := strings.TrimSpace(seg)
		if s != "" {
			out = append(out, s)
		}
	}
	return out
}
