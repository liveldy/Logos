package api

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"logos-server/internal/audit"
)

func (s *Server) handleListCollections(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	cols, err := s.kbMgr.ListCollectionsFor(uid)
	if err != nil {
		writeErr(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "collections": cols})
}

func (s *Server) handleCreateCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		Title       string   `json:"title"`
		Author      string   `json:"author"`
		Cover       string   `json:"cover"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	c, err := s.kbMgr.CreateCollectionFor(uid, body.Title, body.Author, body.Cover, body.Description, body.Tags)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "collection_create", fmt.Sprintf("创建合集《%s》", c.Title), "collection_id="+c.ID)
	writeJSON(w, 201, map[string]any{"ok": true, "collection": c})
}

func (s *Server) handleUpdateCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Title       string   `json:"title"`
		Author      string   `json:"author"`
		Cover       *string  `json:"cover"`
		Description string   `json:"description"`
		Tags        []string `json:"tags"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	coverArg := ""
	if body.Cover != nil {
		if strings.TrimSpace(*body.Cover) == "" {
			coverArg = "__CLEAR__"
		} else {
			coverArg = *body.Cover
		}
	}
	c, err := s.kbMgr.UpdateCollectionFor(uid, id, body.Title, body.Author, coverArg, body.Description, body.Tags)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "collection_update", fmt.Sprintf("更新合集《%s》", c.Title), "collection_id="+c.ID)
	writeJSON(w, 200, map[string]any{"ok": true, "collection": c})
}

func (s *Server) handleDeleteCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	deleteContents := r.URL.Query().Get("delete_contents") == "true"
	if err := s.kbMgr.DeleteCollectionFor(uid, id, deleteContents); err != nil {
		writeKBError(w, 400, err)
		return
	}
	s.auditLog(r, audit.LevelInfo, "kb", uid, "collection_delete", fmt.Sprintf("删除合集 (delete_contents=%v)", deleteContents), "collection_id="+id)
	writeJSON(w, 200, map[string]any{"ok": true})
}

func (s *Server) handleArchiveCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		Archived bool `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	c, err := s.kbMgr.SetCollectionArchivedFor(uid, id, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "collection": c})
}

func (s *Server) handleBatchArchiveCollections(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		CollectionIDs []string `json:"collection_ids"`
		Archived      bool     `json:"archived"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	cols, err := s.kbMgr.BatchSetCollectionsArchivedFor(uid, body.CollectionIDs, body.Archived)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "collections": cols})
}

func (s *Server) handleMoveBookCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	id := r.PathValue("id")
	var body struct {
		CollectionID string `json:"collection_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	b, err := s.kbMgr.MoveBookToCollectionFor(uid, id, body.CollectionID)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "book": b})
}

func (s *Server) handleBatchMoveDocsCollection(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	var body struct {
		DocIDs       []string `json:"doc_ids"`
		CollectionID string   `json:"collection_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	docs, err := s.kbMgr.BatchMoveDocsToCollectionFor(uid, body.DocIDs, body.CollectionID)
	if err != nil {
		writeKBError(w, 400, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "docs": docs})
}

func (s *Server) handleSyncKBCollectionShare(w http.ResponseWriter, r *http.Request) {
	uid, ok := s.requireCloudUser(w, r)
	if !ok {
		return
	}
	res, err := s.shareMgr.SyncCollectionFromShare(uid, r.PathValue("id"))
	if err != nil {
		writeShareErr(w, err)
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "imported": res})
}
