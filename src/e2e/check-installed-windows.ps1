param(
    [Parameter(Mandatory)]
    [string] $ExecutablePath
)

$ErrorActionPreference = 'Stop'
$executable = (Resolve-Path -LiteralPath $ExecutablePath).Path
$dataPath = Join-Path ([IO.Path]::GetTempPath()) "fp-studio-startup-$([guid]::NewGuid())"
New-Item -ItemType Directory -Path $dataPath | Out-Null
$databasePath = Join-Path $dataPath 'FP Studio\FP Studio.db'
$stderrPath = Join-Path $dataPath 'electron.stderr.log'
$previousDataPath = $env:FP_STUDIO_APP_DATA_PATH
$process = $null

try {
    $env:FP_STUDIO_APP_DATA_PATH = $dataPath
    $process = Start-Process -FilePath $executable -PassThru -RedirectStandardError $stderrPath `
        -ArgumentList "--enable-logging=stderr --user-data-dir=`"$dataPath`""

    $deadline = [DateTime]::UtcNow.AddSeconds(30)
    do {
        $process.Refresh()
        if ($process.HasExited) {
            throw "FP Studio exited during startup (exit code $($process.ExitCode))."
        }
        if ($process.MainWindowTitle -eq 'FP Studio' -and (Test-Path -LiteralPath $databasePath)) {
            Write-Host 'Installed FP Studio opened its main window and created the SQLite database.'
            return
        }
        Start-Sleep -Milliseconds 250
    } while ([DateTime]::UtcNow -lt $deadline)

    throw 'Installed FP Studio did not open its main window and create the SQLite database within 30 seconds.'
}
catch {
    if (Test-Path -LiteralPath $stderrPath) {
        Get-Content -LiteralPath $stderrPath | Write-Host
    }
    throw
}
finally {
    $env:FP_STUDIO_APP_DATA_PATH = $previousDataPath
    if ($process -and !$process.HasExited) {
        if (!$process.CloseMainWindow() -or !$process.WaitForExit(3000)) {
            Stop-Process -InputObject $process
        }
    }
}
