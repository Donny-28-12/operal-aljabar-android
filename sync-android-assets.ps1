$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$wwwDir = Join-Path $root 'android\app\src\main\assets\www'

if (Test-Path -LiteralPath $wwwDir) {
    Remove-Item -LiteralPath $wwwDir -Recurse -Force
}
New-Item -ItemType Directory -Force -Path $wwwDir | Out-Null

$topFiles = @('index.html', 'styles.css', 'app.js', 'manifest.webmanifest')
foreach ($file in $topFiles) {
    $src = Join-Path $root $file
    if (-not (Test-Path -LiteralPath $src)) {
        throw "File wajib tidak ditemukan: $src"
    }
    Copy-Item -LiteralPath $src -Destination (Join-Path $wwwDir $file) -Force
}

foreach ($dirName in @('assets', 'data')) {
    $srcDir = Join-Path $root $dirName
    if (-not (Test-Path -LiteralPath $srcDir)) {
        throw "Folder wajib tidak ditemukan: $srcDir"
    }
    Copy-Item -LiteralPath $srcDir -Destination $wwwDir -Recurse -Force
}

$count = (Get-ChildItem -LiteralPath $wwwDir -Recurse -File).Count
Write-Host "Sinkronisasi offline selesai: $count file disalin ke $wwwDir"
