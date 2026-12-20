package api

import (
	"encoding/json"
	"errors"
	"io"
	"net/http"

	"logos-server/internal/infovault"
)

func (s *Server) ensureInfoVaultSvc() *infovault.Service {
	if s.infoVaultSvc == nil && s.authSvc != nil && s.authSvc.Store() != nil {
		s.infoVaultSvc = infovault.NewService(s.authSvc.Store())
		if s.assistant != nil {
			s.assistant.SetInfoVaultService(s.infoVaultSvc)
		}
	}
	return s.infoVaultSvc
}

func (s *Server) handleGetInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	view, err := svc.Get(ownerID)
	if err != nil {
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleSaveInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Data infovault.Data `json:"data"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4<<20)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效的信息匣数据")
		return
	}
	view, err := svc.Save(ownerID, body.Data)
	if err != nil {
		if errors.Is(err, infovault.ErrLocked) {
			writeJSON(w, http.StatusLocked, map[string]any{"ok": false, "locked": true, "error": err.Error()})
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleUnlockInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Password string `json:"password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效请求")
		return
	}
	view, err := svc.Unlock(ownerID, body.Password)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleSetInfoVaultPassword(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		OldPassword string `json:"old_password"`
		NewPassword string `json:"new_password"`
	}
	if err := json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body); err != nil {
		writeErr(w, http.StatusBadRequest, "无效请求")
		return
	}
	view, err := svc.SetPassword(ownerID, body.OldPassword, body.NewPassword)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleRemoveInfoVaultPassword(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	var body struct {
		Password string `json:"password"`
	}
	_ = json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&body)
	view, err := svc.RemovePassword(ownerID, body.Password)
	if err != nil {
		if errors.Is(err, infovault.ErrWrongPassword) {
			writeErr(w, http.StatusForbidden, err.Error())
			return
		}
		writeErr(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"ok": true, "vault": view})
}

func (s *Server) handleLockInfoVault(w http.ResponseWriter, r *http.Request) {
	svc := s.ensureInfoVaultSvc()
	if svc == nil {
		writeErr(w, http.StatusServiceUnavailable, "信息匣服务未就绪")
		return
	}
	ownerID := s.workspaceOwner(r)
	_ = svc.LockNow(ownerID)
	writeJSON(w, http.StatusOK, map[string]any{"ok": true})
}
