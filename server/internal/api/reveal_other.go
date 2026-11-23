//go:build !windows

package api

import "fmt"

func revealInExplorer(absPath string, isDir bool) error {
	return fmt.Errorf("本地文件管理器仅支持在本地 Windows 桌面环境打开（当前路径: %s）", absPath)
}
