//go:build !windows

package main

func (a *App) IsBystanderOverlaySupported() bool {
	return false
}

func (a *App) ShowBystanderOverlay(_ map[string]any) error {
	return nil
}

func (a *App) UpdateBystanderOverlay(_ map[string]any) error {
	return nil
}

func (a *App) HideBystanderOverlay() error {
	return nil
}
