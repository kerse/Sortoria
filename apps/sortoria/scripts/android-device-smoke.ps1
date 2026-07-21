param(
    [ValidateSet('Baseline', 'DialogBack', 'PostCompletion', 'Performance', 'RootBack')]
    [string]$Phase = 'Baseline',
    [Parameter(Mandatory = $true)]
    [ValidatePattern('^[A-Fa-f0-9]{64}$')]
    [string]$ExpectedSha256,
    [string]$RunId = (Get-Date -Format 'yyyyMMdd-HHmmss'),
    [string]$Serial,
    [string]$ApkPath = 'android/app/build/outputs/apk/qa/app-qa.apk',
    [string]$EvidenceDirectory = '../../test-results/android/and-02',
    [switch]$CleanInstall
)

$ErrorActionPreference = 'Stop'
$packageName = 'com.sortoria.game'
$activityName = "$packageName/.MainActivity"
$appRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$resolvedApk = (Resolve-Path (Join-Path $appRoot $ApkPath)).Path
$ExpectedSha256 = $ExpectedSha256.ToUpperInvariant()
$localHash = (Get-FileHash -LiteralPath $resolvedApk -Algorithm SHA256).Hash
if ($localHash -ne $ExpectedSha256) {
    throw "QA APK SHA-256 mismatch. Expected $ExpectedSha256, got $localHash."
}

$adbCandidate = if ($env:ANDROID_HOME) {
    Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
} else {
    'adb.exe'
}
$adb = (Get-Command $adbCandidate -ErrorAction Stop).Source
$connected = @(& $adb devices | Select-String '^\S+\s+device$' | ForEach-Object {
    ($_ -split '\s+')[0]
})
if ($Serial) {
    if ($connected -notcontains $Serial) { throw "Requested Android device '$Serial' is not connected." }
} elseif ($connected.Count -eq 1) {
    $Serial = $connected[0]
} else {
    throw "Expected exactly one connected Android device; found $($connected.Count). Pass -Serial explicitly."
}

$safeSerial = $Serial -replace '[^A-Za-z0-9._-]', '_'
$safeRunId = $RunId -replace '[^A-Za-z0-9._-]', '_'
$evidenceRoot = [System.IO.Path]::GetFullPath((Join-Path $appRoot $EvidenceDirectory))
$resolvedEvidence = Join-Path $evidenceRoot "$ExpectedSha256/$safeSerial/$safeRunId/$Phase"
New-Item -ItemType Directory -Force -Path $resolvedEvidence | Out-Null

function Invoke-Adb {
    param([Parameter(ValueFromRemainingArguments = $true)][string[]]$Arguments)
    $output = & $adb -s $Serial @Arguments 2>&1
    if ($LASTEXITCODE -ne 0) { throw "adb $($Arguments -join ' ') failed:`n$output" }
    return $output
}

function Save-Text {
    param([string]$Name, [object]$Value)
    $Value | Out-File -LiteralPath (Join-Path $resolvedEvidence $Name) -Encoding utf8
}

function Assert-InstalledArtifact {
    $pathLine = (Invoke-Adb shell pm path $packageName | Select-Object -First 1) -join ''
    if (-not $pathLine.StartsWith('package:')) { throw "Installed base APK path not found: $pathLine" }
    $remoteApk = $pathLine.Substring('package:'.Length).Trim()
    $pulledApk = Join-Path $resolvedEvidence 'installed-base.apk'
    Invoke-Adb pull $remoteApk $pulledApk | Out-Null
    $installedHash = (Get-FileHash -LiteralPath $pulledApk -Algorithm SHA256).Hash
    Save-Text 'installed-artifact-sha256.txt' $installedHash
    if ($installedHash -ne $ExpectedSha256) {
        throw "Installed APK SHA-256 mismatch. Expected $ExpectedSha256, got $installedHash."
    }
}

function Capture-State {
    param([string]$Label)
    Invoke-Adb shell uiautomator dump /sdcard/sortoria-window.xml | Out-Null
    Invoke-Adb pull /sdcard/sortoria-window.xml (Join-Path $resolvedEvidence "$Label-window.xml") | Out-Null
    $screenshot = Join-Path $resolvedEvidence "$Label.png"
    & $adb -s $Serial exec-out screencap -p > $screenshot
    if ($LASTEXITCODE -ne 0) { throw "adb screencap failed for '$Label'." }
    Save-Text "$Label-activity.txt" (Invoke-Adb shell dumpsys activity activities)
    Save-Text "$Label-meminfo.txt" (Invoke-Adb shell dumpsys meminfo -d $packageName)
    Save-Text "$Label-gfxinfo.txt" (Invoke-Adb shell dumpsys gfxinfo $packageName framestats)
}

$device = [ordered]@{
    capturedAt = (Get-Date).ToString('o')
    serial = $Serial
    manufacturer = ((Invoke-Adb shell getprop ro.product.manufacturer) -join '').Trim()
    model = ((Invoke-Adb shell getprop ro.product.model) -join '').Trim()
    sdk = ((Invoke-Adb shell getprop ro.build.version.sdk) -join '').Trim()
    release = ((Invoke-Adb shell getprop ro.build.version.release) -join '').Trim()
    build = ((Invoke-Adb shell getprop ro.build.fingerprint) -join '').Trim()
    wmSize = ((Invoke-Adb shell wm size) -join ' ').Trim()
    wmDensity = ((Invoke-Adb shell wm density) -join ' ').Trim()
    fontScale = ((Invoke-Adb shell settings get system font_scale) -join '').Trim()
    phase = $Phase
    runId = $RunId
    expectedSha256 = $ExpectedSha256
}
Save-Text 'device.json' ($device | ConvertTo-Json)
Save-Text 'artifact-sha256.txt' $localHash

$restoreNetwork = $false
$wifiWasEnabled = $null
$dataWasEnabled = $null
try {
    if ($Phase -eq 'Baseline') {
        if ($CleanInstall) { & $adb -s $Serial uninstall $packageName 2>&1 | Out-Null }
        $wifiWasEnabled = ((Invoke-Adb shell settings get global wifi_on) -join '').Trim() -eq '1'
        $dataWasEnabled = ((Invoke-Adb shell settings get global mobile_data) -join '').Trim() -eq '1'
        $restoreNetwork = $true
        Invoke-Adb shell svc wifi disable | Out-Null
        Invoke-Adb shell svc data disable | Out-Null
        Save-Text 'install.txt' (Invoke-Adb install -r $resolvedApk)
        Assert-InstalledArtifact
        Invoke-Adb logcat -c | Out-Null
        Save-Text 'cold-start.txt' (Invoke-Adb shell am start -S -W -n $activityName)
        Start-Sleep -Seconds 3
        Capture-State 'baseline-offline'
        Invoke-Adb shell input keyevent KEYCODE_HOME | Out-Null
        Start-Sleep -Seconds 1
        Save-Text 'background-activity.txt' (Invoke-Adb shell dumpsys activity activities)
        Save-Text 'foreground-start.txt' (Invoke-Adb shell am start -W -n $activityName)
        Start-Sleep -Seconds 1
        Capture-State 'foreground-restored'
    } else {
        Assert-InstalledArtifact
    }

    if ($Phase -eq 'DialogBack') {
        Capture-State 'dialog-before-back'
        Invoke-Adb shell input keyevent KEYCODE_BACK | Out-Null
        Start-Sleep -Seconds 1
        Capture-State 'dialog-after-back'
    }

    if ($Phase -eq 'PostCompletion') {
        Capture-State 'completed-before-stop'
        Invoke-Adb shell am force-stop $packageName | Out-Null
        Save-Text 'post-completion-start.txt' (Invoke-Adb shell am start -W -n $activityName)
        Start-Sleep -Seconds 2
        Capture-State 'completed-after-relaunch'
    }

    if ($Phase -eq 'Performance') {
        Invoke-Adb shell am force-stop $packageName | Out-Null
        Save-Text 'stress-start.txt' (Invoke-Adb shell am start -W -a android.intent.action.VIEW -d sortoria-qa://stress -n $activityName)
        Start-Sleep -Seconds 6
        Capture-State 'stress-complete'
    }

    if ($Phase -eq 'RootBack') {
        Capture-State 'root-before-back'
        Invoke-Adb shell input keyevent KEYCODE_BACK | Out-Null
        Start-Sleep -Seconds 1
        Save-Text 'root-after-back.txt' (Invoke-Adb shell dumpsys activity activities)
    }

    Save-Text 'logcat.txt' (Invoke-Adb logcat -d -v threadtime)
} finally {
    if ($restoreNetwork) {
        & $adb -s $Serial shell svc wifi $(if ($wifiWasEnabled) { 'enable' } else { 'disable' }) 2>&1 | Out-Null
        & $adb -s $Serial shell svc data $(if ($dataWasEnabled) { 'enable' } else { 'disable' }) 2>&1 | Out-Null
    }
}

Write-Output "AND-02 $Phase evidence captured at $resolvedEvidence for $Serial."
