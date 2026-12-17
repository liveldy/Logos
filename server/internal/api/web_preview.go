package api

import (
	"net/http"
	"strings"

	"logos-server/internal/tools"
)

func (s *Server) handleWebPreview(w http.ResponseWriter, r *http.Request) {
	rawURL := strings.TrimSpace(r.URL.Query().Get("url"))
	if rawURL == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "missing url parameter"})
		return
	}
	format := strings.ToLower(strings.TrimSpace(r.URL.Query().Get("format")))

	res, err := tools.FetchWebPreview(r.Context(), rawURL)
	if err != nil {
		if format == "json" {
			writeJSON(w, http.StatusBadGateway, map[string]string{"error": err.Error()})
			return
		}
		http.Error(w, err.Error(), http.StatusBadGateway)
		return
	}

	if format == "json" {
		writeJSON(w, http.StatusOK, res)
		return
	}

	if res.IsDirectEmbed {
		http.Redirect(w, r, res.FinalURL, http.StatusFound)
		return
	}

	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write([]byte(res.HTML))
}
