package api

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"

	"logos-server/internal/collab"
	"logos-server/internal/social"
)

// aiSocialAdapter implements ai.SocialAccessor without introducing import cycles between ai and social.
type aiSocialAdapter struct {
	svc *social.Service
}

func (a aiSocialAdapter) GetOverviewJSON(uid string) (string, error) {
	ov, err := a.svc.GetOverview(uid)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "overview": ov})
	return string(b), nil
}

func (a aiSocialAdapter) SearchUsersJSON(actorUID, query string) (string, error) {
	first, list, err := a.svc.LookupUser(actorUID, query)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "user": first, "users": list})
	return string(b), nil
}

func (a aiSocialAdapter) SendRequestJSON(fromUID, toUID, message string) (string, error) {
	req, err := a.svc.SendRequest(fromUID, toUID, message)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "request": req})
	return string(b), nil
}

func (a aiSocialAdapter) RespondRequestJSON(uid, reqID, action string) (string, error) {
	if err := a.svc.RespondRequest(uid, reqID, action); err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "status": action})
	return string(b), nil
}

func (a aiSocialAdapter) CancelRequestJSON(uid, reqID string) (string, error) {
	if err := a.svc.CancelRequest(uid, reqID); err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "cancelled": true})
	return string(b), nil
}

func (a aiSocialAdapter) UpdateRemarkJSON(uid, friendID, remark string) (string, error) {
	if err := a.svc.UpdateRemark(uid, friendID, remark); err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "friend_id": friendID, "remark": remark})
	return string(b), nil
}

func (a aiSocialAdapter) RemoveFriendJSON(uid, friendID string) (string, error) {
	if err := a.svc.RemoveFriend(uid, friendID); err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "removed": friendID})
	return string(b), nil
}

func (a aiSocialAdapter) ListMessagesJSON(uid, friendID string, limit int) (string, error) {
	msgs, err := a.svc.ListMessages(uid, friendID, limit)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "friend_id": friendID, "messages": msgs})
	return string(b), nil
}

func (a aiSocialAdapter) SendAssistantMessageJSON(senderUID, friendID, content, assistantLabel string) (string, error) {
	msg, err := a.svc.SendMessage(senderUID, friendID, content, "ai_assistant", assistantLabel, nil)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "message": msg})
	return string(b), nil
}

func (a aiSocialAdapter) Notify(userID, kind, title, body string, payload map[string]any) {
	if a.svc == nil {
		return
	}
	_, _ = a.svc.CreateNotification(userID, kind, title, body, payload)
}

func (a aiSocialAdapter) NotifyEphemeral(userID, kind, title, body string, payload map[string]any) {
	if a.svc == nil {
		return
	}
	_ = a.svc.PublishSystemOnlyNotification(userID, kind, title, body, payload)
}

// aiCollabAdapter implements ai.CollabAccessor without import cycles between ai and collab.
type aiCollabAdapter struct {
	svc *collab.Service
}

func (a aiCollabAdapter) ListProjectsJSON(uid string) (string, error) {
	list, err := a.svc.ListProjects(uid)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "projects": list})
	return string(b), nil
}

func (a aiCollabAdapter) GetProjectDetailJSON(uid, projectID string) (string, error) {
	det, err := a.svc.GetProjectDetail(uid, projectID)
	if err != nil {
		return "", err
	}
	// Trim raw full content from doc list so LLM uses collab_read_doc explicitly on long chapters.
	type docSummary struct {
		ID        string `json:"id"`
		Title     string `json:"title"`
		Path      string `json:"path"`
		WordCount int    `json:"word_count"`
		UpdatedAt string `json:"updated_at"`
	}
	docsMeta := make([]docSummary, 0, len(det.Docs))
	for _, d := range det.Docs {
		docsMeta = append(docsMeta, docSummary{
			ID:        d.ID,
			Title:     d.Title,
			Path:      d.Path,
			WordCount: d.WordCount,
			UpdatedAt: d.UpdatedAt,
		})
	}
	b, _ := json.Marshal(map[string]any{
		"ok":        true,
		"project":   det.Project,
		"book":      det.Book,
		"docs":      docsMeta,
		"members":   det.Members,
		"proposals": det.Proposals,
		"comments":  det.Comments,
		"messages":  det.Messages,
		"locks":     det.Locks,
	})
	return string(b), nil
}

func (a aiCollabAdapter) ReadProjectDoc(uid, projectID, docID string, offset, limit, startLine, endLine int) (string, error) {
	det, err := a.svc.GetProjectDetail(uid, projectID)
	if err != nil {
		return "", err
	}
	var target *struct {
		ID      string
		Title   string
		Path    string
		Content string
	}
	for _, d := range det.Docs {
		if d.ID == docID || strings.EqualFold(d.Title, docID) || d.Path == docID {
			cp := d
			target = &struct {
				ID      string
				Title   string
				Path    string
				Content string
			}{ID: cp.ID, Title: cp.Title, Path: cp.Path, Content: cp.Content}
			break
		}
	}
	if target == nil {
		return "", fmt.Errorf("未在协作项目中找到文档 %q", docID)
	}
	lines := strings.Split(target.Content, "\n")
	if startLine > 0 || endLine > 0 {
		s := startLine
		if s < 1 {
			s = 1
		}
		e := endLine
		if e <= 0 || e > len(lines) {
			e = len(lines)
		}
		if s > len(lines) {
			s = len(lines)
		}
		if e < s {
			e = s
		}
		chunk := strings.Join(lines[s-1:e], "\n")
		hasMore := e < len(lines)
		res := map[string]any{
			"ok":          true,
			"doc_id":      target.ID,
			"title":       target.Title,
			"content":     chunk,
			"total_lines": len(lines),
			"has_more":    hasMore,
		}
		if hasMore {
			res["next_start_line"] = e + 1
		}
		b, _ := json.Marshal(res)
		return string(b), nil
	}

	runes := []rune(target.Content)
	if offset < 0 {
		offset = 0
	}
	if offset > len(runes) {
		offset = len(runes)
	}
	if limit <= 0 || limit > 60000 {
		limit = 30000
	}
	end := offset + limit
	if end > len(runes) {
		end = len(runes)
	}
	hasMore := end < len(runes)
	res := map[string]any{
		"ok":             true,
		"doc_id":         target.ID,
		"title":          target.Title,
		"content":        string(runes[offset:end]),
		"total_chars":    len(runes),
		"returned_start": offset,
		"returned_end":   end,
		"has_more":       hasMore,
	}
	if hasMore {
		res["next_offset"] = end
	}
	b, _ := json.Marshal(res)
	return string(b), nil
}

func (a aiCollabAdapter) SaveProjectDocJSON(uid, projectID, docID, title, content, summary string) (string, error) {
	doc, err := a.svc.SaveDocDirect(uid, projectID, docID, title, content, summary)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "doc_id": doc.ID, "title": doc.Title, "word_count": doc.WordCount, "updated_at": doc.UpdatedAt})
	return string(b), nil
}

func (a aiCollabAdapter) CreateProjectChapterJSON(uid, projectID, title, content string) (string, error) {
	doc, err := a.svc.CreateChapter(uid, projectID, title, content)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "doc_id": doc.ID, "title": doc.Title, "path": doc.Path})
	return string(b), nil
}

func (a aiCollabAdapter) CreateProjectProposalJSON(uid, projectID, docID, proposedContent, summary, assistantLabel string) (string, error) {
	pr, err := a.svc.CreateProposal(uid, projectID, docID, proposedContent, summary, "ai", assistantLabel)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "proposal": pr})
	return string(b), nil
}

func (a aiCollabAdapter) ResolveProjectProposalJSON(uid, projectID, proposalID, action string) (string, error) {
	if err := a.svc.ResolveProposal(uid, projectID, proposalID, action); err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "proposal_id": proposalID, "action": action})
	return string(b), nil
}

func (a aiCollabAdapter) AddProjectCommentJSON(uid, projectID, docID, anchorText, content string) (string, error) {
	cm, err := a.svc.AddComment(uid, projectID, docID, anchorText, content)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "comment": cm})
	return string(b), nil
}

func (a aiCollabAdapter) PostProjectMessageJSON(uid, projectID, content, assistantModel string) (string, error) {
	msg, err := a.svc.PostAssistantMessage(uid, projectID, content, assistantModel)
	if err != nil {
		return "", err
	}
	b, _ := json.Marshal(map[string]any{"ok": true, "message": msg})
	return string(b), nil
}

// --- Direct Friend Messaging & Notification Center Handlers ---

func (s *Server) handleFriendsListMessages(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	limit := 80
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			limit = n
		}
	}
	msgs, err := s.socialSvc.ListMessages(uid, r.PathValue("friendId"), limit)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "messages": msgs})
}

func (s *Server) handleFriendsSendMessage(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		Content  string         `json:"content"`
		Metadata map[string]any `json:"metadata,omitempty"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 1<<20)).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	msg, err := s.socialSvc.SendMessage(uid, r.PathValue("friendId"), body.Content, "human", "", body.Metadata)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "message": msg})
}

func (s *Server) handleNotificationsList(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	limit := 40
	if raw := r.URL.Query().Get("limit"); raw != "" {
		if n, err := strconv.Atoi(raw); err == nil && n > 0 {
			limit = n
		}
	}
	list, unread, err := s.socialSvc.ListNotifications(uid, limit)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{
		"ok":            true,
		"notifications": list,
		"unread_count":  unread,
	})
}

func (s *Server) handleNotificationsMarkRead(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	var body struct {
		IDs []string `json:"ids"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 256<<10)).Decode(&body)
	if err := s.socialSvc.MarkNotificationsRead(uid, body.IDs); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleNotificationsClear(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireRegisteredUID(w, r)
	if !ok {
		return
	}
	if err := s.socialSvc.ClearNotifications(uid); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true})
}
