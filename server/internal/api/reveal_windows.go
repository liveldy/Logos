//go:build windows

package api

import (
	"os"
	"os/exec"
	"path/filepath"
	"syscall"
)

func revealInExplorer(absPath string, isDir bool) error {
	clean := filepath.Clean(absPath)
	if abs, err := filepath.Abs(clean); err == nil {
		clean = abs
	}
	var cmdLine string
	explorerExe := "explorer.exe"
	if isDir {
		if err := os.MkdirAll(clean, 0o755); err != nil {
			return err
		}
		cmdLine = `explorer.exe "` + clean + `"`
	} else {
		cmdLine = `explorer.exe /select,"` + clean + `"`
	}
	cmd := exec.Command(explorerExe)
	cmd.SysProcAttr = &syscall.SysProcAttr{CmdLine: cmdLine}
	return cmd.Start()
}
