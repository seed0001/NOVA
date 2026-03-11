# speak-reply.ps1
# Runs the Python script to speak voice-reply.txt (Edge TTS, default: Guy male).
# Run: .\speak-reply.ps1
# Other male voices: .\speak-reply.ps1 -Voice ryan

param(
    [ValidateSet("ryan", "thomas", "william", "guy", "christopher")]
    [string] $Voice = "ryan",
    [switch] $Slow
)

$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$PythonScript = Join-Path $ScriptDir "speak_reply.py"

if (-not (Test-Path $PythonScript)) {
    Write-Error "speak_reply.py not found."
    exit 1
}

$args = @("--voice", $Voice)
if ($Slow) { $args += "--slow" }
& python $PythonScript @args
exit $LASTEXITCODE
