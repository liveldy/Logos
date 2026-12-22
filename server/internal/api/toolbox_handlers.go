package api

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"mime"
	"net/http"
	"os"
	"path/filepath"
	"strings"

	"logos-server/internal/auth"
	"logos-server/internal/toolbox"
	"logos-server/internal/tools"
)

func (s *Server) buildToolboxCatalogResponse(uid string) map[string]any {
	installedMap := map[string]bool{}
	var installedIDs []string
	if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil {
		ids, _ := s.authSvc.ListInstalledTools(uid)
		installedIDs = ids
		for _, id := range ids {
			installedMap[id] = true
		}
	}
	snap := s.cfg.Snapshot()
	items := toolbox.BuildCatalog(snap.ToolboxDir, installedMap)
	officialDocsID := ""
	if s.shareMgr != nil {
		if id, err := s.shareMgr.EnsureOfficialDocsCollection(); err == nil {
			officialDocsID = id
		}
	}
	return map[string]any{
		"ok":                     true,
		"catalog":                items,
		"installed_tools":        installedIDs,
		"workbench_tools":        s.authSvc.ResolveUserWorkbenchTools(uid),
		"official_docs_share_id": officialDocsID,
	}
}

func (s *Server) handleToolboxCatalog(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	writeJSON(w, 200, s.buildToolboxCatalogResponse(uid))
}

func (s *Server) handleToolboxInstall(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	var body struct {
		ToolID  string   `json:"tool_id"`
		ToolIDs []string `json:"tool_ids"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	ids := make([]string, 0, len(body.ToolIDs)+1)
	if sID := strings.TrimSpace(body.ToolID); sID != "" {
		ids = append(ids, sID)
	}
	ids = append(ids, body.ToolIDs...)
	if len(ids) == 0 {
		writeErr(w, 400, "tool_id or tool_ids required")
		return
	}

	versionMap := map[string]string{}
	for _, rawID := range ids {
		norm := strings.ToLower(strings.TrimSpace(rawID))
		spec, ok := toolbox.FindSpec(norm)
		if !ok {
			writeErr(w, 400, "未知工具标识: "+rawID)
			return
		}
		if spec.Preset {
			continue
		}
		versionMap[spec.ID] = spec.Version
	}

	if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil {
		if _, _, err := s.authSvc.SetToolsInstalled(uid, ids, versionMap, true); err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		if s.bus != nil {
			s.bus.Publish("toolbox_changed", map[string]any{
				"user_id":         uid,
				"action":          "install",
				"tool_ids":        ids,
				"installed_tools": func() []string { out, _ := s.authSvc.ListInstalledTools(uid); return out }(),
			})
		}
	}
	writeJSON(w, 200, s.buildToolboxCatalogResponse(uid))
}

func (s *Server) handleToolboxUninstall(w http.ResponseWriter, r *http.Request) {
	uid := auth.UserIDFromContext(r.Context())
	var body struct {
		ToolID    string   `json:"tool_id"`
		ToolIDs   []string `json:"tool_ids"`
		ClearData bool     `json:"clear_data"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	ids := make([]string, 0, len(body.ToolIDs)+1)
	if sID := strings.TrimSpace(body.ToolID); sID != "" {
		ids = append(ids, sID)
	}
	ids = append(ids, body.ToolIDs...)
	if len(ids) == 0 {
		writeErr(w, 400, "tool_id or tool_ids required")
		return
	}

	for _, rawID := range ids {
		norm := strings.ToLower(strings.TrimSpace(rawID))
		spec, ok := toolbox.FindSpec(norm)
		if !ok {
			writeErr(w, 400, "未知工具标识: "+rawID)
			return
		}
		if spec.Preset || !spec.Uninstallable {
			writeErr(w, 400, "核心预设工具「"+spec.Name+"」不可卸载")
			return
		}
	}

	if uid != "" && !strings.HasPrefix(uid, "client_") && s.authSvc != nil {
		if _, _, err := s.authSvc.SetToolsInstalled(uid, ids, nil, false); err != nil {
			writeErr(w, 400, err.Error())
			return
		}
		if body.ClearData && s.authSvc.Store() != nil && s.authSvc.Store().DB != nil {
			db := s.authSvc.Store().DB
			for _, rawID := range ids {
				switch strings.ToLower(strings.TrimSpace(rawID)) {
				case "infovault":
					_, _ = db.Exec(`DELETE FROM user_infovaults WHERE owner_id = ?`, uid)
				case "recorder":
					rows, qErr := db.Query(`SELECT audio_rel FROM recorder_items WHERE owner_id = ?`, uid)
					if qErr == nil {
						for rows.Next() {
							var rel string
							if rows.Scan(&rel) == nil {
								if p := s.recorderResolveAudioPath(uid, rel); p != "" {
									_ = os.Remove(p)
								}
							}
						}
						rows.Close()
					}
					_, _ = db.Exec(`DELETE FROM recorder_items WHERE owner_id = ?`, uid)
				case "memory":
					_, _ = db.Exec(`DELETE FROM memory_decks WHERE user_id = ?`, uid)
				case "scheduler":
					_, _ = db.Exec(`DELETE FROM scheduler_logs WHERE owner_id = ?`, uid)
					_, _ = db.Exec(`DELETE FROM scheduler_tasks WHERE owner_id = ?`, uid)
				case "teaching":
					_, _ = db.Exec(`DELETE FROM teaching_docs WHERE course_id IN (SELECT id FROM teaching_courses WHERE owner_id = ?)`, uid)
					_, _ = db.Exec(`DELETE FROM teaching_books WHERE course_id IN (SELECT id FROM teaching_courses WHERE owner_id = ?)`, uid)
					_, _ = db.Exec(`DELETE FROM teaching_messages WHERE course_id IN (SELECT id FROM teaching_courses WHERE owner_id = ?)`, uid)
					_, _ = db.Exec(`DELETE FROM teaching_resources WHERE course_id IN (SELECT id FROM teaching_courses WHERE owner_id = ?)`, uid)
					_, _ = db.Exec(`DELETE FROM teaching_lessons WHERE course_id IN (SELECT id FROM teaching_courses WHERE owner_id = ?)`, uid)
					_, _ = db.Exec(`DELETE FROM teaching_courses WHERE owner_id = ?`, uid)
				}
			}
		}
		if s.bus != nil {
			s.bus.Publish("toolbox_changed", map[string]any{
				"user_id":         uid,
				"action":          "uninstall",
				"tool_ids":        ids,
				"clear_data":      body.ClearData,
				"installed_tools": func() []string { out, _ := s.authSvc.ListInstalledTools(uid); return out }(),
			})
		}
	}
	writeJSON(w, 200, s.buildToolboxCatalogResponse(uid))
}

func (s *Server) handleToolboxPackageFile(w http.ResponseWriter, r *http.Request) {
	toolID := strings.TrimSpace(r.PathValue("toolId"))
	relFile := strings.TrimSpace(r.PathValue("file"))
	if relFile == "" {
		relFile = "index.js"
	}
	snap := s.cfg.Snapshot()
	fullPath, _, ok := toolbox.ResolvePackageAsset(snap.ToolboxDir, toolID, relFile)
	if !ok {
		writeErr(w, 404, "工具资源包文件不存在")
		return
	}
	raw, err := os.ReadFile(fullPath)
	if err != nil {
		writeErr(w, 404, "读取工具资源包失败")
		return
	}
	sum := sha256.Sum256(raw)
	etag := `"` + hex.EncodeToString(sum[:16]) + `"`
	ext := strings.ToLower(filepath.Ext(fullPath))
	ctype := mime.TypeByExtension(ext)
	switch ext {
	case ".js", ".mjs":
		ctype = "application/javascript; charset=utf-8"
	case ".css":
		ctype = "text/css; charset=utf-8"
	case ".json":
		ctype = "application/json; charset=utf-8"
	}
	if ctype != "" {
		w.Header().Set("Content-Type", ctype)
	}
	w.Header().Set("ETag", etag)
	w.Header().Set("X-Toolbox-Sha256", hex.EncodeToString(sum[:]))
	w.Header().Set("Cache-Control", "public, max-age=300, must-revalidate")
	if r.Header.Get("If-None-Match") == etag {
		w.WriteHeader(http.StatusNotModified)
		return
	}
	_, _ = w.Write(raw)
}

func (s *Server) handleCalculatorEval(w http.ResponseWriter, r *http.Request) {
	var payload tools.CalculatorPayload
	if err := json.NewDecoder(r.Body).Decode(&payload); err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	res, err := tools.EvaluateCalculator(r.Context(), s.pyWorker, payload)
	if err != nil {
		writeErr(w, 400, err.Error())
		return
	}
	writeJSON(w, 200, map[string]any{"ok": true, "result": res})
}
