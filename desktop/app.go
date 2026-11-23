package main

import (
	"context"
	"encoding/base64"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"
)

type App struct {
	ctx       context.Context
	mu        sync.Mutex
	serverURL string
	serverCmd *exec.Cmd
}

func NewApp() *App {
	return &App{
		serverURL: "http://127.0.0.1:8780",
	}
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
	a.ensureLocalServer()
}

func (a *App) shutdown(ctx context.Context) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.serverCmd != nil && a.serverCmd.Process != nil {
		_ = a.serverCmd.Process.Kill()
		_, _ = a.serverCmd.Process.Wait()
		a.serverCmd = nil
	}
}

func (a *App) GetServerURL() string {
	a.mu.Lock()
	defer a.mu.Unlock()
	return a.serverURL
}

func (a *App) SetServerURL(url string) {
	a.mu.Lock()
	a.serverURL = url
	a.mu.Unlock()
}

// SaveAndRevealPDF writes base64 PDF bytes into the user's Downloads\Logos folder and reveals it in Windows Explorer.
func (a *App) SaveAndRevealPDF(filename string, b64Data string) (string, error) {
	clean := filepath.Base(strings.TrimSpace(filename))
	if clean == "" || clean == "." {
		clean = "logos_export.pdf"
	}
	if !strings.HasSuffix(strings.ToLower(clean), ".pdf") {
		clean += ".pdf"
	}
	raw := b64Data
	if idx := strings.Index(raw, ","); idx >= 0 {
		raw = raw[idx+1:]
	}
	data, err := base64.StdEncoding.DecodeString(raw)
	if err != nil {
		return "", err
	}
	home, err := os.UserHomeDir()
	if err != nil {
		home = os.TempDir()
	}
	dir := filepath.Join(home, "Downloads", "Logos")
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return "", err
	}
	outPath := filepath.Join(dir, clean)
	if err := os.WriteFile(outPath, data, 0o644); err != nil {
		return "", err
	}
	cmd := exec.Command("explorer.exe", "/select,"+outPath)
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
	_ = cmd.Start()
	return outPath, nil
}

func (a *App) GetLocalIPs() []string {
	var ips []string
	ifaces, err := net.Interfaces()
	if err != nil {
		return ips
	}
	for _, iface := range ifaces {
		if (iface.Flags&net.FlagUp) == 0 || (iface.Flags&net.FlagLoopback) != 0 {
			continue
		}
		addrs, _ := iface.Addrs()
		for _, addr := range addrs {
			if ipNet, ok := addr.(*net.IPNet); ok {
				if ip4 := ipNet.IP.To4(); ip4 != nil && !ip4.IsLoopback() {
					ips = append(ips, fmt.Sprintf("http://%s:8780", ip4.String()))
				}
			}
		}
	}
	return ips
}

func (a *App) ensureLocalServer() {
	if isServerUp(a.serverURL) {
		return
	}

	exePath, err := os.Executable()
	if err != nil {
		return
	}
	exeDir := filepath.Dir(exePath)
	candidates := []string{
		filepath.Join(exeDir, "LogosServer.exe"),
		filepath.Join(filepath.Dir(exeDir), "LogosServer.exe"),
		filepath.Join(filepath.Dir(exeDir), "dist", "LogosServer.exe"),
	}

	var serverExe string
	for _, c := range candidates {
		if st, sErr := os.Stat(c); sErr == nil && !st.IsDir() {
			serverExe = c
			break
		}
	}
	if serverExe == "" {
		return
	}

	baseDir := filepath.Dir(serverExe)
	if filepath.Base(baseDir) == "dist" {
		baseDir = filepath.Dir(baseDir)
	}

	cmd := exec.Command(serverExe, "--base-dir", baseDir)
	cmd.Dir = baseDir
	cmd.SysProcAttr = &syscall.SysProcAttr{
		CreationFlags: 0x08000000, // CREATE_NO_WINDOW
	}
	if err := cmd.Start(); err != nil {
		return
	}
	a.mu.Lock()
	a.serverCmd = cmd
	a.mu.Unlock()

	deadline := time.Now().Add(6 * time.Second)
	for time.Now().Before(deadline) {
		if isServerUp(a.serverURL) {
			return
		}
		time.Sleep(150 * time.Millisecond)
	}
}

func isServerUp(baseURL string) bool {
	c := &http.Client{Timeout: 800 * time.Millisecond}
	resp, err := c.Get(baseURL + "/api/system/status")
	if err != nil {
		return false
	}
	resp.Body.Close()
	return resp.StatusCode == http.StatusOK
}
