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
	var cmd *exec.Cmd
	if isDir {
		if err := os.MkdirAll(clean, 0o755); err != nil {
			return err
		}
		cmd = exec.Command("explorer.exe", clean)
	} else {
		cmd = exec.Command("explorer.exe", "/select,"+clean)
	}
	cmd.SysProcAttr = &syscall.SysProcAttr{CreationFlags: 0x08000000}
	return cmd.Start()
}
