function ConvertTo-WindowsArgument([string] $argument) {
    # Before a quote, double preceding backslashes and escape the quote.
    # Double trailing backslashes so they do not escape the closing delimiter.
    $escaped = $argument -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'
    return '"' + $escaped + '"'
}

$executable = Join-Path (Split-Path -Parent $PSScriptRoot) 'FP Studio.exe'
$entry = Join-Path $PSScriptRoot 'app.asar/out/main/cli.js'
$escapedArguments = foreach ($argument in (@($entry) + $args)) {
    ConvertTo-WindowsArgument $argument
}

# Start the executable directly to bypass PowerShell 5.1 native argument handling.
$startInfo = [Diagnostics.ProcessStartInfo]::new($executable)
$startInfo.Arguments = $escapedArguments -join ' '
$startInfo.UseShellExecute = $false
$startInfo.CreateNoWindow = $true
$startInfo.EnvironmentVariables['ELECTRON_RUN_AS_NODE'] = '1'
$startInfo.RedirectStandardOutput = $true
$startInfo.StandardOutputEncoding = [Text.UTF8Encoding]::new($false)

$process = [Diagnostics.Process]::Start($startInfo)
try {
    while ($null -ne ($line = $process.StandardOutput.ReadLine())) {
        Write-Output $line
    }
    $process.WaitForExit()
    $code = $process.ExitCode
}
finally {
    $process.Dispose()
}

exit $code
