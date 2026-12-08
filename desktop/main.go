package main

import (
	"embed"
	"io/fs"
	"os"
	"path/filepath"

	"github.com/wailsapp/wails/v2"
	"github.com/wailsapp/wails/v2/pkg/options"
	"github.com/wailsapp/wails/v2/pkg/options/assetserver"
	"github.com/wailsapp/wails/v2/pkg/options/windows"
)

//go:embed all:assets
var embeddedAssets embed.FS

func main() {
	app := NewApp()
	subFS, err := fs.Sub(embeddedAssets, "assets")
	if err != nil {
		subFS = embeddedAssets
	}

	userDataDir := ""
	if cfgDir, err := os.UserConfigDir(); err == nil {
		userDataDir = filepath.Join(cfgDir, editionAppDataFolder, "WebView2")
		_ = os.MkdirAll(userDataDir, 0o755)
	}

	initWinState := loadSavedWindowState()
	startState := options.Maximised
	startW, startH := 1380, 860
	switch initWinState.Mode {
	case "fullscreen":
		startState = options.Fullscreen
	case "normal":
		startState = options.Normal
		if initWinState.Width >= 920 && initWinState.Height >= 620 {
			startW = initWinState.Width
			startH = initWinState.Height
		}
	}

	err = wails.Run(&options.App{
		Title:            "Logos",
		Width:            startW,
		Height:           startH,
		MinWidth:         920,
		MinHeight:        620,
		WindowStartState: startState,
		SingleInstanceLock: &options.SingleInstanceLock{
			UniqueId: editionSingleInstanceID,
			OnSecondInstanceLaunch: func(_ options.SecondInstanceData) {
				app.ShowMainWindow()
			},
		},
		AssetServer: &assetserver.Options{
			Assets: subFS,
		},
		BackgroundColour: &options.RGBA{R: 7, G: 12, B: 20, A: 255},
		OnStartup:        app.startup,
		OnBeforeClose:    app.beforeClose,
		OnShutdown:       app.shutdown,
		Bind: []interface{}{
			app,
		},
		Windows: &windows.Options{
			WebviewIsTransparent: false,
			WindowIsTranslucent:  false,
			Theme:                windows.Dark,
			WebviewUserDataPath:  userDataDir,
		},
	})
	if err != nil {
		println("Error:", err.Error())
	}
}
