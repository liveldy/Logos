package api

import (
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

	"logos-server/internal/auth"
	"logos-server/internal/share"
)

func writeShareErr(w http.ResponseWriter, err error) {
	switch {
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
		item, err := s.shareMgr.CreateImage(
			uid,
			authorName,
			r.FormValue("title"),
			r.FormValue("description"),
			tags,
			hdr.Filename,
			hdr.Header.Get("Content-Type"),
			raw,
		)
		if err != nil {
			writeShareErr(w, err)
			return
		}
		writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "item": item})
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, share.MaxShareBytes+(1<<20))
	var payload struct {
		Kind         string               `json:"kind"`
		Title        string               `json:"title"`
		Author       string               `json:"author"`
		Cover        string               `json:"cover"`
		Description  string               `json:"description"`
		Tags         []string             `json:"tags"`
		SourceDocID  string               `json:"source_doc_id"`
		SourceBookID string               `json:"source_book_id"`
		Content      string               `json:"content"`
		Chapters     []share.ShareChapter `json:"chapters"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "too large") {
			writeErr(w, http.StatusRequestEntityTooLarge, "共享内容超过 32MB 大小限制")
			return
		}
		writeErr(w, http.StatusBadRequest, "无效的共享请求体")
		return
	}

	var (
		item *share.ShareItem
		err  error
	)
	switch strings.ToLower(strings.TrimSpace(payload.Kind)) {
	case share.KindDoc:
		item, err = s.shareMgr.CreateDoc(uid, authorName, share.CreateDocInput{
			SourceDocID: payload.SourceDocID,
			Title:       payload.Title,
			Description: payload.Description,
			Tags:        payload.Tags,
			Content:     payload.Content,
		})
	case share.KindBook:
		item, err = s.shareMgr.CreateBook(uid, authorName, share.CreateBookInput{
			SourceBookID: payload.SourceBookID,
			Title:        payload.Title,
			Author:       payload.Author,
			Cover:        payload.Cover,
			Description:  payload.Description,
			Tags:         payload.Tags,
			Chapters:     payload.Chapters,
		})
	default:
		writeErr(w, http.StatusBadRequest, "请选择有效共享类型：book、doc 或 image")
		return
	}
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]any{"ok": true, "item": item})
}

func (s *Server) handleGetShare(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	id := r.PathValue("id")
	item, err := s.shareMgr.GetItem(id, viewerID, true)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "item": item})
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
		Title       *string              `json:"title"`
		Author      *string              `json:"author"`
		Cover       *string              `json:"cover"`
		Description *string              `json:"description"`
		Tags        []string             `json:"tags"`
		Content     *string              `json:"content"`
		Chapters    []share.ShareChapter `json:"chapters"`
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

	item, err := s.shareMgr.UpdateOwnedItem(r.PathValue("id"), uid, share.UpdateOwnedShareInput{
		Title:       payload.Title,
		Author:      payload.Author,
		Cover:       payload.Cover,
		Description: payload.Description,
		Tags:        payload.Tags,
		HasTags:     hasTags,
		Content:     payload.Content,
		Chapters:    payload.Chapters,
	})
	if err != nil {
		writeShareErr(w, err)
		return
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
	if err := s.shareMgr.DeleteItem(r.PathValue("id"), uid, false); err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}

func (s *Server) handleShareFile(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	fp, item, err := s.shareMgr.ResolveImageFile(r.PathValue("id"), viewerID)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	if item.MimeType != "" {
		w.Header().Set("Content-Type", item.MimeType)
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	http.ServeFile(w, r, fp)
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

func (s *Server) handleShareAsset(w http.ResponseWriter, r *http.Request) {
	viewerID := auth.UserIDFromContext(r.Context())
	fp, err := s.shareMgr.ResolveAsset(r.PathValue("id"), viewerID, r.PathValue("filename"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	w.Header().Set("Cache-Control", "public, max-age=300")
	http.ServeFile(w, r, fp)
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
		TargetBookID string `json:"target_book_id"`
		TargetDocID  string `json:"target_doc_id"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 1<<16)).Decode(&body)
	res, err := s.shareMgr.ImportToCloudKBWithTarget(r.PathValue("id"), uid, strings.TrimSpace(body.TargetBookID), strings.TrimSpace(body.TargetDocID))
	if err != nil {
		writeShareErr(w, err)
		return
	}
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

func (s *Server) handleHolosUpdateUserQuota(w http.ResponseWriter, r *http.Request) {
	if !s.verifyHolosCallback(r) {
		writeErr(w, http.StatusUnauthorized, "invalid holos callback token")
		return
	}
	id := strings.TrimSpace(r.PathValue("id"))
	if id == "" {
		writeErr(w, http.StatusBadRequest, "missing user id")
		return
	}
	var payload struct {
		QuotaBytes int64  `json:"quota_bytes"`
		Quota      string `json:"quota"`
		QuotaMB    int64  `json:"quota_mb"`
	}
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid json payload")
		return
	}
	targetBytes := payload.QuotaBytes
	if targetBytes <= 0 && payload.QuotaMB > 0 {
		targetBytes = payload.QuotaMB * 1024 * 1024
	}
	if targetBytes <= 0 && strings.TrimSpace(payload.Quota) != "" {
		parsed, err := auth.ParseQuotaBytes(payload.Quota)
		if err != nil {
			writeErr(w, http.StatusBadRequest, err.Error())
			return
		}
		targetBytes = parsed
	}
	u, err := s.authSvc.UpdateUserQuota(id, targetBytes)
	if err != nil {
		status := http.StatusBadRequest
		if strings.Contains(err.Error(), "未找到") {
			status = http.StatusNotFound
		}
		writeErr(w, status, err.Error())
		return
	}
	if s.bus != nil {
		s.bus.Publish("quota_updated", map[string]any{"user_id": u.ID, "quota_bytes": u.QuotaBytes})
	}
	if s.holosCtrl != nil {
		s.holosCtrl.SyncNow()
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"message": fmt.Sprintf("已将用户 %s 的云端配额调整为 %s", firstNonEmpty(u.DisplayName, u.Username, u.Email, u.ID), auth.FormatBytes(u.QuotaBytes)),
		"user":    u,
	})
}

func (s *Server) handleHolosUserQuotaAction(actionID, itemID, inputValue string, extra map[string]any, actorID, actorName string) (map[string]any, int, error) {
	if s.authSvc == nil {
		return nil, http.StatusServiceUnavailable, fmt.Errorf("auth service unavailable")
	}
	resolveSpec := func() (int64, error) {
		raw := strings.TrimSpace(inputValue)
		if raw == "" && extra != nil {
			for _, k := range []string{"quota", "quota_mb", "quota_bytes"} {
				if v, ok := extra[k]; ok && v != nil {
					s := strings.TrimSpace(fmt.Sprint(v))
					if s != "" {
						if k == "quota_bytes" {
							if n, err := strconv.ParseInt(s, 10, 64); err == nil {
								return n, nil
							}
						}
						raw = s
						break
					}
				}
			}
		}
		return auth.ParseQuotaBytes(raw)
	}

	switch strings.TrimSpace(actionID) {
	case "set_quota":
		qBytes, err := resolveSpec()
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		u, err := s.authSvc.UpdateUserQuota(itemID, qBytes)
		if err != nil {
			code := http.StatusBadRequest
			if strings.Contains(err.Error(), "未找到") {
				code = http.StatusNotFound
			}
			return nil, code, err
		}
		if s.bus != nil {
			s.bus.Publish("quota_updated", map[string]any{"user_id": u.ID, "quota_bytes": u.QuotaBytes, "actor": actorName})
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		label := firstNonEmpty(u.DisplayName, u.Username, u.Email, u.ID)
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已将用户 %s 的云端配额更新为 %s", label, auth.FormatBytes(u.QuotaBytes)),
			"user":    u,
		}, http.StatusOK, nil

	case "set_quota_256mb":
		const qBytes int64 = 256 * 1024 * 1024
		u, err := s.authSvc.UpdateUserQuota(itemID, qBytes)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		if s.bus != nil {
			s.bus.Publish("quota_updated", map[string]any{"user_id": u.ID, "quota_bytes": u.QuotaBytes, "actor": actorName})
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		label := firstNonEmpty(u.DisplayName, u.Username, u.Email, u.ID)
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已将用户 %s 的云端配额扩容至 256 MB", label),
			"user":    u,
		}, http.StatusOK, nil

	case "reset_quota":
		u, err := s.authSvc.UpdateUserQuota(itemID, auth.DefaultQuotaBytes)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		if s.bus != nil {
			s.bus.Publish("quota_updated", map[string]any{"user_id": u.ID, "quota_bytes": u.QuotaBytes, "actor": actorName})
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		label := firstNonEmpty(u.DisplayName, u.Username, u.Email, u.ID)
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已将用户 %s 的云端配额重置为默认 %s", label, auth.FormatBytes(auth.DefaultQuotaBytes)),
			"user":    u,
		}, http.StatusOK, nil

	case "set_all_quota":
		qBytes, err := resolveSpec()
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		affected, err := s.authSvc.UpdateAllUsersQuota(qBytes)
		if err != nil {
			return nil, http.StatusBadRequest, err
		}
		if s.bus != nil {
			s.bus.Publish("quota_updated", map[string]any{"all": true, "quota_bytes": qBytes, "actor": actorName})
		}
		if s.holosCtrl != nil {
			s.holosCtrl.SyncNow()
		}
		return map[string]any{
			"ok":      true,
			"message": fmt.Sprintf("已将全部 %d 位云端用户的配额统一调整为 %s", affected, auth.FormatBytes(qBytes)),
		}, http.StatusOK, nil

	default:
		_ = actorID
		return nil, http.StatusBadRequest, fmt.Errorf("unknown users_quota action: %s", actionID)
	}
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
	if req.PanelID == "users_quota" {
		resp, statusCode, hErr := s.handleHolosUserQuotaAction(req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
		if hErr != nil {
			writeErr(w, statusCode, hErr.Error())
			return
		}
		writeJSON(w, http.StatusOK, resp)
		return
	}
	resp, err := s.shareMgr.ApplyHolosActionWithExtra(req.PanelID, req.ActionID, req.ItemID, req.InputValue, extra, actorID, actorName)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, resp)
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
