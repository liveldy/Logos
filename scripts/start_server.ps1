$ErrorActionPreference = "Stop"
$RootDir = Split-Path -Parent (Split-Path -Parent $MyInvocation.MyCommand.Path)
$ServerDir = Join-Path $RootDir "server"

Write-Host "[Logos] 正在本地启动高并发 Go 服务端 (Ctrl+C 停止)..."
Set-Location $ServerDir
$env:CGO_ENABLED = "0"
go run ./cmd/server --base-dir $RootDir
