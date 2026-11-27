package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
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
	case strings.Contains(err.Error(), "quota exceeded"):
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
	res, err := s.shareMgr.ImportToCloudKB(r.PathValue("id"), uid)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "imported": res})
}

func (s *Server) handleHolosAction(w http.ResponseWriter, r *http.Request) {
	if s.holosCtrl == nil {
		writeErr(w, http.StatusServiceUnavailable, "Holos monitor controller unavailable")
		return
	}
	tok := strings.TrimSpace(r.Header.Get("X-Holos-Callback-Token"))
	if !s.holosCtrl.VerifyCallbackToken(tok) {
		writeErr(w, http.StatusUnauthorized, "invalid Holos callback token")
		return
	}

	var req struct {
		PanelID    string `json:"panel_id"`
		ActionID   string `json:"action_id"`
		ItemID     string `json:"item_id"`
		InputValue string `json:"input_value"`
	}
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeErr(w, http.StatusBadRequest, "invalid callback payload")
		return
	}
	actorID := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Id"))
	actorName := strings.TrimSpace(r.Header.Get("X-Holos-Actor-Name"))
	msg, err := s.shareMgr.ApplyHolosAction(req.PanelID, req.ActionID, req.ItemID, req.InputValue, actorID, actorName)
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"ok":      true,
		"message": msg,
	})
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
