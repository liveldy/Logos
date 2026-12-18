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

function Copy-WebDistToDesktopAssets {
    $DesktopAssets = Join-Path $Root "desktop\assets"
    if (Test-Path $DesktopAssets) { Remove-Item -Recurse -Force $DesktopAssets }
    Copy-Item -Recurse -Force (Join-Path $Root "web\dist") $DesktopAssets
}

$EditionTs = Get-Content (Join-Path $Root "web\src\config\edition.ts") -Raw
$PortableVer = "1.0.0"
if ($EditionTs -match "PORTABLE_APP_VERSION\s*=\s*'([^']+)'") {
    $PortableVer = $Matches[1]
}
$FormalVer = (Get-Content (Join-Path $Root "web\package.json") -Raw | ConvertFrom-Json).version

Write-Host "=== [1/7] 生成图标资源 (ico.png -> Windows ICO / Android Mipmap / NSIS BMP) ==="
python (Join-Path $Root "scripts\generate_icons.py")
Assert-Ok "generate_icons"

Write-Host "=== [2/7] 构建正式版前端 v$FormalVer ==="
Set-Location (Join-Path $Root "web")
if (Test-Path Env:VITE_LOGOS_PORTABLE) { Remove-Item Env:VITE_LOGOS_PORTABLE }
npm run build:all
Assert-Ok "web formal build"

Write-Host "=== [3/7] 构建 Windows 正式版桌面端 (LogosDesktop.exe) ==="
Copy-WebDistToDesktopAssets
Set-Location (Join-Path $Root "desktop")
$env:CGO_ENABLED = "1"
& go-winres make --in winres/winres.json --out rsrc --arch amd64
Assert-Ok "go-winres formal"
go build -tags desktop,production -ldflags="-H windowsgui -s -w" -o (Join-Path $Dist "LogosDesktop.exe") .
Assert-Ok "desktop formal build"

Write-Host "=== [4/7] 打包 Windows 正式版安装包 (Logos-v$FormalVer-Setup.exe) ==="
$makensis = (Get-ChildItem (Join-Path $Root ".build-cache") -Recurse -Filter "makensis.exe" | Select-Object -First 1).FullName
if ($makensis) {
    Set-Location (Join-Path $Root "desktop\installer")
    & $makensis /INPUTCHARSET UTF8 /V2 logos.nsi
    Assert-Ok "nsis"
} else {
    Write-Warning "未找到 makensis.exe，跳过 NSIS 安装包构建。"
}

Write-Host "=== [5/7] 构建 Android 移动端 APK (Logos-v$FormalVer.apk) ==="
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
        Copy-Item $apk (Join-Path $Dist "Logos-v$FormalVer.apk") -Force
    }
}

Write-Host "=== [6/7] 构建离线便携版单文件桌面端 (Logos-Portable-v$PortableVer.exe) ==="
Set-Location (Join-Path $Root "web")
$env:VITE_LOGOS_PORTABLE = "true"
npm run build
Assert-Ok "web portable build"
Remove-Item Env:VITE_LOGOS_PORTABLE

Copy-WebDistToDesktopAssets
Set-Location (Join-Path $Root "desktop")
& go-winres make --in winres/winres-portable.json --out rsrc --arch amd64
Assert-Ok "go-winres portable"
go build -tags "desktop,production,portable" -ldflags="-H windowsgui -s -w" -o (Join-Path $Dist "Logos-Portable-v$PortableVer.exe") .
Assert-Ok "desktop portable build"

Write-Host "=== [7/7] 恢复工作区为正式版前端资源 ==="
Set-Location (Join-Path $Root "web")
npm run build:all
Assert-Ok "web formal restore build"
Copy-WebDistToDesktopAssets
Set-Location (Join-Path $Root "desktop")
for ($attempt = 1; $attempt -le 4; $attempt++) {
    Start-Sleep -Seconds 1
    & go-winres make --in winres/winres.json --out rsrc --arch amd64
    if ($LASTEXITCODE -eq 0) { break }
    Write-Warning "go-winres restore attempt $attempt hit lock, retrying..."
}
Assert-Ok "go-winres restore"

Write-Host "=== 构建完成，产物列表 ==="
Get-ChildItem $Dist | Select-Object Name, Length, LastWriteTime
