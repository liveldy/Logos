package main

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestBuildExplorerCommandLineAndLocalFiles(t *testing.T) {
	fileCmd := buildExplorerCommandLine(`C:\Windows\explorer.exe`, `C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记\欢迎使用 Logos.md`, false)
	if !strings.Contains(fileCmd, `/select,"C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记\欢迎使用 Logos.md"`) {
		t.Fatalf("unexpected file explorer cmdline: %s", fileCmd)
	}
	dirCmd := buildExplorerCommandLine(`C:\Windows\explorer.exe`, `C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记`, true)
	if dirCmd != `"C:\Windows\explorer.exe" "C:\Users\Demo\AppData\Roaming\Logos\vault\控制与科学笔记"` {
		t.Fatalf("unexpected dir explorer cmdline: %s", dirCmd)
	}

	tmp := t.TempDir()
	app := &App{
		vaultDir: tmp,
		metaPath: filepath.Join(tmp, ".logos-vault.json"),
	}
	bk, err := app.LocalCreateBook("测试书籍", "作者", "", "")
	if err != nil {
		t.Fatalf("LocalCreateBook failed: %v", err)
	}
	doc, err := app.LocalCreateDoc(bk.ID, "", "章节 1.md", "章节 1", "# Hello", nil)
	if err != nil {
		t.Fatalf("LocalCreateDoc failed: %v", err)
	}
	diskPath := filepath.Join(tmp, filepath.FromSlash(doc.Path))
	if _, err := os.Stat(diskPath); err != nil {
		t.Fatalf("expected local doc materialized on disk at %s: %v", diskPath, err)
	}
}
