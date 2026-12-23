package main

import (
	"encoding/base64"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"
)

type localPickerRoot struct {
	ID    string `json:"id"`
	Label string `json:"label"`
	Path  string `json:"path"`
	Kind  string `json:"kind"` // quick | drive
}

type localPickerEntry struct {
	Name      string `json:"name"`
	Path      string `json:"path"`
	IsDir     bool   `json:"isDir"`
	SizeBytes int64  `json:"sizeBytes"`
	ModTimeMs int64  `json:"modTimeMs"`
	Ext       string `json:"ext"`
	IsHidden  bool   `json:"isHidden"`
}

func defaultLocalPickerDir() string {
	if home, err := os.UserHomeDir(); err == nil && strings.TrimSpace(home) != "" {
		return home
	}
	if wd, err := os.Getwd(); err == nil && strings.TrimSpace(wd) != "" {
		return wd
	}
	return string(filepath.Separator)
}

func isHiddenEntryName(name string) bool {
	return strings.HasPrefix(name, ".")
}

// ListLocalRoots returns quick-access folders and local drive roots for the custom in-app Desktop File Picker.
func (a *App) ListLocalRoots() (map[string]any, error) {
	home := defaultLocalPickerDir()
	roots := make([]localPickerRoot, 0, 12)
	addQuick := func(id, label, p string) {
		if p == "" {
			return
		}
		if st, err := os.Stat(p); err == nil && st.IsDir() {
			roots = append(roots, localPickerRoot{ID: id, Label: label, Path: filepath.Clean(p), Kind: "quick"})
		}
	}
	addQuick("desktop", "桌面", filepath.Join(home, "Desktop"))
	addQuick("downloads", "下载", filepath.Join(home, "Downloads"))
	addQuick("documents", "文档", filepath.Join(home, "Documents"))
	addQuick("pictures", "图片", filepath.Join(home, "Pictures"))
	addQuick("music", "音乐", filepath.Join(home, "Music"))
	addQuick("home", "主目录", home)

	for _, drv := range listOSLocalDrives() {
		roots = append(roots, drv)
	}
	return map[string]any{
		"roots":      roots,
		"defaultDir": home,
	}, nil
}

// ListLocalDir lists directory entries safely without invoking any native OS dialog.
func (a *App) ListLocalDir(dirPath string, showHidden bool) (map[string]any, error) {
	target := strings.TrimSpace(dirPath)
	if target == "" {
		target = defaultLocalPickerDir()
	}
	cleanTarget := filepath.Clean(target)
	st, err := os.Stat(cleanTarget)
	if err != nil {
		return map[string]any{
			"currentPath": cleanTarget,
			"parentPath":  filepath.Dir(cleanTarget),
			"entries":     []localPickerEntry{},
			"error":       err.Error(),
		}, nil
	}
	if !st.IsDir() {
		cleanTarget = filepath.Dir(cleanTarget)
	}
	items, err := os.ReadDir(cleanTarget)
	if err != nil {
		return map[string]any{
			"currentPath": cleanTarget,
			"parentPath":  filepath.Dir(cleanTarget),
			"entries":     []localPickerEntry{},
			"error":       err.Error(),
		}, nil
	}
	entries := make([]localPickerEntry, 0, len(items))
	for _, it := range items {
		name := it.Name()
		if name == "." || name == ".." {
			continue
		}
		hidden := isHiddenEntryName(name)
		if !showHidden && hidden {
			continue
		}
		full := filepath.Join(cleanTarget, name)
		info, iErr := it.Info()
		isDir := it.IsDir()
		var size int64
		var modMs int64
		if iErr == nil && info != nil {
			size = info.Size()
			modMs = info.ModTime().UnixMilli()
			if !isDir && info.Mode()&os.ModeSymlink != 0 {
				if tgt, sErr := os.Stat(full); sErr == nil && tgt.IsDir() {
					isDir = true
				}
			}
		}
		ext := ""
		if !isDir {
			ext = strings.ToLower(filepath.Ext(name))
		}
		entries = append(entries, localPickerEntry{
			Name:      name,
			Path:      full,
			IsDir:     isDir,
			SizeBytes: size,
			ModTimeMs: modMs,
			Ext:       ext,
			IsHidden:  hidden,
		})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].IsDir != entries[j].IsDir {
			return entries[i].IsDir
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})
	parent := filepath.Dir(cleanTarget)
	if parent == cleanTarget {
		parent = ""
	}
	return map[string]any{
		"currentPath": cleanTarget,
		"parentPath":  parent,
		"entries":     entries,
	}, nil
}

// CreateLocalDir safely creates a new folder inside parentPath.
func (a *App) CreateLocalDir(parentPath, folderName string) (map[string]any, error) {
	parent := filepath.Clean(strings.TrimSpace(parentPath))
	name := strings.TrimSpace(folderName)
	if parent == "" || name == "" {
		return map[string]any{"error": "目录路径或文件夹名称不能为空"}, nil
	}
	if strings.ContainsAny(name, `/\:*?"<>|`) || name == "." || name == ".." {
		return map[string]any{"error": "文件夹名称包含非法字符"}, nil
	}
	target := filepath.Join(parent, name)
	if err := os.Mkdir(target, 0o755); err != nil {
		return map[string]any{"error": err.Error()}, nil
	}
	return map[string]any{"path": target, "name": name}, nil
}

// StatLocalPath reports existence and basic metadata for overwrite confirmations.
func (a *App) StatLocalPath(filePath string) (map[string]any, error) {
	clean := filepath.Clean(strings.TrimSpace(filePath))
	if clean == "" {
		return map[string]any{"exists": false}, nil
	}
	st, err := os.Stat(clean)
	if err != nil {
		return map[string]any{"exists": false}, nil
	}
	return map[string]any{
		"exists":    true,
		"isDir":     st.IsDir(),
		"sizeBytes": st.Size(),
		"path":      clean,
	}, nil
}

// OpenLocalFileAsPreview registers a local file selected via the custom Desktop File Picker for streaming preview.
func (a *App) OpenLocalFileAsPreview(filePath string) (map[string]any, error) {
	clean := filepath.Clean(strings.TrimSpace(filePath))
	if clean == "" {
		return map[string]any{"cancelled": true}, nil
	}
	st, err := os.Stat(clean)
	if err != nil {
		return map[string]any{"cancelled": false, "error": err.Error()}, nil
	}
	if st.IsDir() {
		return map[string]any{"cancelled": false, "error": "请选择文件而非文件夹"}, nil
	}
	tok := a.registerLocalPreviewFile(clean)
	return map[string]any{
		"cancelled": false,
		"id":        tok,
		"filename":  filepath.Base(clean),
		"mimeType":  detectPreviewMimeType(clean),
		"sizeBytes": st.Size(),
		"url":       "/__local_preview/" + tok,
	}, nil
}

// ReadLocalFileBase64 reads a file chosen in the custom Desktop File Picker into base64 for web/plugin upload handlers.
func (a *App) ReadLocalFileBase64(filePath string, maxBytes int64) (map[string]any, error) {
	clean := filepath.Clean(strings.TrimSpace(filePath))
	if clean == "" {
		return map[string]any{"error": "文件路径为空"}, nil
	}
	if maxBytes <= 0 {
		maxBytes = 64 * 1024 * 1024
	}
	st, err := os.Stat(clean)
	if err != nil {
		return map[string]any{"error": err.Error()}, nil
	}
	if st.IsDir() {
		return map[string]any{"error": "无法读取文件夹"}, nil
	}
	if st.Size() > maxBytes {
		return map[string]any{"error": fmt.Sprintf("文件过大（超过 %d MB）", maxBytes/(1024*1024))}, nil
	}
	raw, err := os.ReadFile(clean)
	if err != nil {
		return map[string]any{"error": err.Error()}, nil
	}
	mimeType := detectPreviewMimeType(clean)
	b64 := base64.StdEncoding.EncodeToString(raw)
	return map[string]any{
		"filename":  filepath.Base(clean),
		"mimeType":  mimeType,
		"sizeBytes": st.Size(),
		"base64":    b64,
		"dataUrl":   "data:" + mimeType + ";base64," + b64,
	}, nil
}

// WriteLocalFileBase64 writes base64 export data to the path chosen in the custom Desktop File Picker.
func (a *App) WriteLocalFileBase64(filePath, b64Data string) (map[string]any, error) {
	clean := filepath.Clean(strings.TrimSpace(filePath))
	if clean == "" {
		return map[string]any{"error": "保存路径为空"}, nil
	}
	raw, err := base64.StdEncoding.DecodeString(b64Data)
	if err != nil {
		return map[string]any{"error": err.Error()}, nil
	}
	parent := filepath.Dir(clean)
	if err := os.MkdirAll(parent, 0o755); err != nil {
		return map[string]any{"error": err.Error()}, nil
	}
	tmpPath := clean + ".logos.tmp"
	if err := os.WriteFile(tmpPath, raw, 0o644); err != nil {
		if wErr := os.WriteFile(clean, raw, 0o644); wErr != nil {
			return map[string]any{"error": wErr.Error()}, nil
		}
		return map[string]any{"savedPath": clean}, nil
	}
	if err := os.Rename(tmpPath, clean); err != nil {
		_ = os.Remove(tmpPath)
		if wErr := os.WriteFile(clean, raw, 0o644); wErr != nil {
			return map[string]any{"error": wErr.Error()}, nil
		}
	}
	return map[string]any{"savedPath": clean}, nil
}
