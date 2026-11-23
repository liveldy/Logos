$ErrorActionPreference = "Stop"
$WorkerDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$VenvDir = Join-Path $WorkerDir ".venv"

if (-not (Test-Path (Join-Path $VenvDir "Scripts\python.exe"))) {
    Write-Host "[知明 Logos] 创建 Python OCR/公式转换虚拟环境..."
    python -m venv $VenvDir
}

$Pip = Join-Path $VenvDir "Scripts\pip.exe"
& $Pip install --upgrade pip
& $Pip install -r (Join-Path $WorkerDir "requirements.txt")
Write-Host "[知明 Logos] 文档转换器与科学绘图 Python 依赖安装完成。"
