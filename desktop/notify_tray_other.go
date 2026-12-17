//go:build !windows

package main

import "context"

type trayManager struct{}

func (a *App) initTrayAndNotify() {}
func (a *App) shutdownTray()      {}
func (a *App) beforeClose(_ context.Context) bool {
	return false
}
func (a *App) SetBackgroundMode(_ bool)          {}
func (a *App) GetBackgroundMode() bool           { return false }
func (a *App) ShowMainWindow()                   {}
func (a *App) IsWindowBackgroundOrUnfocused() bool        { return false }
func (a *App) SendDesktopNotification(_, _ string) bool { return false }
func (a *App) emitUpdateDownloadProgress(_ string, _, _ int64, _ int, _ bool, _ string) {}
func pushHeadlessDesktopNotification(_, _ string)                                           {}
func (a *App) forceShutdownDesktopWindow()                                                {}
