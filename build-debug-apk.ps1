$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$androidDir = Join-Path $root 'android'

Write-Host '=== 1. Sinkronisasi Aset Offline ==='
& (Join-Path $root 'sync-android-assets.ps1')

Write-Host ''
Write-Host '=== 2. Pemeriksaan Toolchain Android ==='
$javaCmd = Get-Command java -ErrorAction SilentlyContinue
if (-not $javaCmd -and -not $env:JAVA_HOME) {
    Write-Error 'JDK 17+ tidak ditemukan. Pasang Android Studio atau Eclipse Temurin JDK 17 lalu coba lagi.'
}

$defaultSdk = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$sdkDir = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } elseif (Test-Path -LiteralPath $defaultSdk) { $defaultSdk } else { $null }
$localProps = Join-Path $androidDir 'local.properties'

if (-not (Test-Path -LiteralPath $localProps)) {
    if ($sdkDir) {
        $escapedSdk = $sdkDir.Replace('\', '\\')
        Set-Content -LiteralPath $localProps -Value "sdk.dir=$escapedSdk" -Encoding ASCII
        Write-Host "local.properties dibuat otomatis -> $sdkDir"
    } else {
        Write-Error 'Android SDK tidak ditemukan. Pasang Android Studio / Android SDK atau buat android\local.properties terlebih dahulu.'
    }
}

Write-Host ''
Write-Host '=== 3. Menjalankan Build APK Debug ==='
Push-Location $androidDir
try {
    $gradlew = Join-Path $androidDir 'gradlew.bat'
    $gradleWrapperJar = Join-Path $androidDir 'gradle\wrapper\gradle-wrapper.jar'
    $gradleCmd = Get-Command gradle -ErrorAction SilentlyContinue

    if ((Test-Path -LiteralPath $gradlew) -and (Test-Path -LiteralPath $gradleWrapperJar)) {
        & $gradlew assembleDebug
    } elseif ($gradleCmd) {
        & $gradleCmd.Source assembleDebug
    } else {
        Write-Error 'Gradle Wrapper JAR atau perintah gradle tidak ditemukan. Buka folder android\ di Android Studio (otomatis mengunduh Gradle) atau jalankan "gradle wrapper" lalu ulangi.'
    }

    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    $apkPath = Join-Path $androidDir 'app\build\outputs\apk\debug\app-debug.apk'
    if (Test-Path -LiteralPath $apkPath) {
        Write-Host "Build APK debug berhasil: $apkPath"
    }
} finally {
    Pop-Location
}
