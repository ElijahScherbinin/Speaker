param(
    [string]$BackendBaseUrl = "http://localhost:8000",
    [string]$FrontendBaseUrl = "http://localhost:8080",
    [double]$ToneFrequencyHz = 220,
    [double]$ToneDurationSeconds = 1.5,
    [int]$ToneSampleRate = 16000
)

$ErrorActionPreference = "Stop"
$failedCheckCount = 0

function Add-CheckResult {
    param([string]$CheckName, [bool]$IsPassed, [string]$DetailText)
    if ($IsPassed) {
        Write-Host "PASS  $CheckName  $DetailText"
    } else {
        Write-Host "FAIL  $CheckName  $DetailText"
        $script:failedCheckCount += 1
    }
}

function ConvertTo-TestWavBytes {
    param([double]$FrequencyHz, [double]$DurationSeconds, [int]$SampleRate)
    $pcmBytesPerSample = 2
    $totalSampleCount = [int]($SampleRate * $DurationSeconds)
    $wavByteLength = 44 + $totalSampleCount * $pcmBytesPerSample
    $wavBytes = New-Object byte[] $wavByteLength
    $asciiText = [System.Text.Encoding]::ASCII
    $asciiText.GetBytes("RIFF").CopyTo($wavBytes, 0)
    [BitConverter]::GetBytes([uint32]($wavByteLength - 8)).CopyTo($wavBytes, 4)
    $asciiText.GetBytes("WAVE").CopyTo($wavBytes, 8)
    $asciiText.GetBytes("fmt ").CopyTo($wavBytes, 12)
    [BitConverter]::GetBytes([uint32]16).CopyTo($wavBytes, 16)
    [BitConverter]::GetBytes([uint16]1).CopyTo($wavBytes, 20)
    [BitConverter]::GetBytes([uint16]1).CopyTo($wavBytes, 22)
    [BitConverter]::GetBytes([uint32]$SampleRate).CopyTo($wavBytes, 24)
    [BitConverter]::GetBytes([uint32]($SampleRate * $pcmBytesPerSample)).CopyTo($wavBytes, 28)
    [BitConverter]::GetBytes([uint16]$pcmBytesPerSample).CopyTo($wavBytes, 32)
    [BitConverter]::GetBytes([uint16]16).CopyTo($wavBytes, 34)
    $asciiText.GetBytes("data").CopyTo($wavBytes, 36)
    [BitConverter]::GetBytes([uint32]($totalSampleCount * $pcmBytesPerSample)).CopyTo($wavBytes, 40)
    for ($sampleIndex = 0; $sampleIndex -lt $totalSampleCount; $sampleIndex += 1) {
        $sampleValue = 0.4 * [Math]::Sin(2 * [Math]::PI * $FrequencyHz * $sampleIndex / $SampleRate)
        $pcmValue = [int][Math]::Round($sampleValue * 32767)
        [BitConverter]::GetBytes([int16]$pcmValue).CopyTo($wavBytes, 44 + $sampleIndex * $pcmBytesPerSample)
    }
    return ,$wavBytes
}

Write-Host "=== Speaker smoke check ==="

$healthResponseText = curl.exe -s --max-time 10 "$BackendBaseUrl/api/health"
$healthIsReady = $false
$llmServerState = "unknown"
$ttsServerState = "unknown"
$sttServerState = "unknown"
try {
    $healthReport = $healthResponseText | ConvertFrom-Json
    $healthIsReady = [bool]$healthReport.is_ready
    foreach ($healthService in $healthReport.services) {
        if ($healthService.service_name -eq "llama-server") { $llmServerState = $healthService.state }
        if ($healthService.service_name -eq "llama-tts-server") { $ttsServerState = $healthService.state }
        if ($healthService.service_name -eq "whisper-server") { $sttServerState = $healthService.state }
    }
} catch {
    $healthIsReady = $false
}
Add-CheckResult "health" $healthIsReady "llama-server=$llmServerState llama-tts-server=$ttsServerState whisper-server=$sttServerState"

$frontendStatusCode = curl.exe -s -o NUL -w "%{http_code}" --max-time 10 $FrontendBaseUrl
Add-CheckResult "frontend" ($frontendStatusCode -eq "200") "http_status=$frontendStatusCode"

$testWavFilePath = Join-Path $env:TEMP "speaker-smoke-utterance.wav"
[System.IO.File]::WriteAllBytes($testWavFilePath, (ConvertTo-TestWavBytes -FrequencyHz $ToneFrequencyHz -DurationSeconds $ToneDurationSeconds -SampleRate $ToneSampleRate))

$transcribeResponseText = curl.exe -s --max-time 60 -X POST "$BackendBaseUrl/api/dialogue/transcribe" -F "recorded_audio=@$testWavFilePath;type=audio/wav"
$transcribeIsOk = $false
$transcribedPreview = ""
try {
    $transcriptionReport = $transcribeResponseText | ConvertFrom-Json
    if ($transcriptionReport.transcribed_text -is [string]) {
        $transcribeIsOk = $true
        $transcribedPreview = $transcriptionReport.transcribed_text
    }
} catch {
    $transcribeIsOk = $false
}
Add-CheckResult "transcribe" $transcribeIsOk "text='$transcribedPreview'"

$turnRequestBody = @{
    dialogue_history_messages = @()
    user_text = "Hello tutor, how are you today?"
    tutor_level = "beginner"
    tutor_scenario = "free_talk"
    tutor_correction_mode = "gentle"
} | ConvertTo-Json -Depth 4 -Compress
$turnRequestHasTokens = $false
try {
    $turnStreamResponse = Invoke-WebRequest -Uri "$BackendBaseUrl/api/dialogue/turn/stream" -Method Post -ContentType "application/json" -Body $turnRequestBody -TimeoutSec 90 -UseBasicParsing
    $turnResponseText = $turnStreamResponse.Content
    $turnTokenEventCount = ([regex]::Matches($turnResponseText, "event: token")).Count
    $turnRequestHasTokens = $turnResponseText.Contains("event: token") -and $turnResponseText.Contains("event: done")
} catch {
    $turnResponseText = ""
    $turnTokenEventCount = 0
}
Add-CheckResult "turn-stream" $turnRequestHasTokens "sse_events=$turnTokenEventCount"

$testSpeechFilePath = Join-Path $env:TEMP "speaker-smoke-tts.wav"
$synthesizeIsOk = $false
$synthesizeStatusCode = 0
$synthesizedByteCount = 0
try {
    $synthesizeRequestBody = @{ text = "Hello student, I am doing great today." } | ConvertTo-Json -Compress
    $synthesizeResponse = Invoke-WebRequest -Uri "$BackendBaseUrl/api/dialogue/synthesize" -Method Post -ContentType "application/json" -Body $synthesizeRequestBody -TimeoutSec 90 -UseBasicParsing -OutFile $testSpeechFilePath
    $synthesizeStatusCode = 200
    if ($null -ne $synthesizeResponse -and $synthesizeResponse.StatusCode -gt 0) {
        $synthesizeStatusCode = [int]$synthesizeResponse.StatusCode
    }
    $synthesizedByteCount = (Get-Item -LiteralPath $testSpeechFilePath).Length
    $synthesizeIsOk = $synthesizeStatusCode -eq 200 -and $synthesizedByteCount -gt 1000
} catch {
    $synthesizeIsOk = $false
}
Add-CheckResult "synthesize" $synthesizeIsOk "http_status=$synthesizeStatusCode bytes=$synthesizedByteCount"

Remove-Item -LiteralPath $testWavFilePath -ErrorAction SilentlyContinue
Remove-Item -LiteralPath $testSpeechFilePath -ErrorAction SilentlyContinue

if ($failedCheckCount -gt 0) {
    Write-Host "=== Smoke check FAILED ($failedCheckCount failures) ==="
    exit 1
}
Write-Host "=== Smoke check PASSED ==="
exit 0
