$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$Dist = Join-Path $Root "dist"
New-Item -ItemType Directory -Force $Dist | Out-Null

$env:PATH = "D:\MinGW\x86_64-13.2.0-release-win32-seh-msvcrt-rt_v11-rev1\bin;D:\DevTools\gopath\bin;" + $env:PATH

function Assert-Ok($StepName) {
    if ($LASTEXITCODE -ne 0) {
        throw "Step failed ($StepName) with exit code $LASTEXITCODE"
    }
}

Write-Host "=== [1/6] 生成图标资源 (ico.png -> Windows ICO / Android Mipmap / NSIS BMP) ==="
python (Join-Path $Root "scripts\generate_icons.py")
Assert-Ok "generate_icons"

Write-Host "=== [2/6] 构建统一前端 (React + KaTeX + Mermaid + FunctionPlot + WaveDrom) ==="
Set-Location (Join-Path $Root "web")
npm run build
Assert-Ok "web build"

Write-Host "=== [3/6] 构建高并发 Go 服务端 (LogosServer.exe) ==="
Set-Location (Join-Path $Root "server")
$env:CGO_ENABLED = "0"
go build -ldflags="-s -w" -o (Join-Path $Dist "LogosServer.exe") ./cmd/server
Assert-Ok "server build"

Write-Host "=== [4/6] 构建 Windows 原生桌面客户端 (LogosDesktop.exe) ==="
$DesktopAssets = Join-Path $Root "desktop\assets"
if (Test-Path $DesktopAssets) { Remove-Item -Recurse -Force $DesktopAssets }
Copy-Item -Recurse -Force (Join-Path $Root "web\dist") $DesktopAssets
Set-Location (Join-Path $Root "desktop")
$env:CGO_ENABLED = "1"
& go-winres make --in winres/winres.json --out rsrc --arch amd64
Assert-Ok "go-winres"
go build -tags desktop,production -ldflags="-H windowsgui -s -w" -o (Join-Path $Dist "LogosDesktop.exe") .
Assert-Ok "desktop build"

Write-Host "=== [5/6] 打包 Windows 安装包 (NSIS: 可选桌面/开始菜单图标 + 程序图标) ==="
$makensis = (Get-ChildItem (Join-Path $Root ".build-cache") -Recurse -Filter "makensis.exe" | Select-Object -First 1).FullName
if ($makensis) {
    Set-Location (Join-Path $Root "desktop\installer")
    & $makensis /INPUTCHARSET UTF8 /V2 logos.nsi
    Assert-Ok "nsis"
} else {
    Write-Warning "未找到 makensis.exe，跳过 NSIS 安装包构建。"
}

Write-Host "=== [6/6] 构建 Android 移动端 APK ==="
$AndroidWeb = Join-Path $Root "android\app\src\main\assets\web"
if (Test-Path $AndroidWeb) { Remove-Item -Recurse -Force $AndroidWeb }
New-Item -ItemType Directory -Force $AndroidWeb | Out-Null
Copy-Item -Recurse -Force (Join-Path $Root "web\dist\*") $AndroidWeb
$gradle = "C:\Users\Nelson\.gradle\wrapper\dists\gradle-8.11.1-all\2qik7nd48slq1ooc2496ixf4i\gradle-8.11.1\bin\gradle.bat"
if (Test-Path $gradle) {
    Set-Location (Join-Path $Root "android")
    $env:JAVA_HOME = "D:\JAVA21"
    & $gradle assembleDebug --no-daemon
    Assert-Ok "android gradle"
    $apk = Join-Path $Root "android\app\build\outputs\apk\debug\app-debug.apk"
    if (Test-Path $apk) {
        Copy-Item $apk (Join-Path $Dist "Logos-v1.0.0.apk") -Force
    }
}

Write-Host "=== 构建完成，产物列表 ==="
Get-ChildItem $Dist | Select-Object Name, Length, LastWriteTime
