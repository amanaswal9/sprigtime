# Builds the signed Android release APK.
#   npm run android:release
#
# The keystore password is typed in hidden and handed to Gradle for this one
# build through an environment variable. It is never saved to a file, and it is
# wiped from memory when the build ends, even if the build fails.

$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$android = Join-Path $root "android"

if (-not (Test-Path (Join-Path $android "keystore.properties"))) {
    Write-Error "android\keystore.properties is missing. See docs\development.md, section 4, Release APK."
}

# Gradle needs to know where the Android SDK is. Use the usual install
# location when it hasn't been set.
if (-not $env:ANDROID_HOME) {
    $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA "Android\Sdk"
}

$secure = Read-Host "Keystore password" -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try {
    $env:SPRIGTIME_KEYSTORE_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)

    Push-Location $root
    try {
        npm run build
        if ($LASTEXITCODE -ne 0) { throw "The web build failed." }
        npx cap sync android
        if ($LASTEXITCODE -ne 0) { throw "Syncing the Android project failed." }
    } finally {
        Pop-Location
    }

    Push-Location $android
    try {
        # --no-daemon: no background Gradle process is left holding the password.
        .\gradlew.bat assembleRelease --no-daemon
        if ($LASTEXITCODE -ne 0) { throw "The Android release build failed." }
    } finally {
        Pop-Location
    }

    Write-Host ""
    Write-Host "Signed APK: android\app\build\outputs\apk\release\app-release.apk"
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Item Env:SPRIGTIME_KEYSTORE_PASSWORD -ErrorAction SilentlyContinue
    Remove-Variable secure, bstr -ErrorAction SilentlyContinue
}
