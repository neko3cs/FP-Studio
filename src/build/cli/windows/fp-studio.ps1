$executable = Join-Path (Split-Path -Parent $PSScriptRoot) 'FP Studio.exe'
$entry = Join-Path $PSScriptRoot 'app.asar/out/main/cli.js'
$previousRunAsNode = $env:ELECTRON_RUN_AS_NODE
$previousEncoding = [Console]::OutputEncoding
$PSNativeCommandUseErrorActionPreference = $false

try {
    $env:ELECTRON_RUN_AS_NODE = '1'
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    # Piping makes PowerShell wait for the Windows GUI-subsystem executable.
    & $executable $entry @args | ForEach-Object { $_ }
    $code = $LASTEXITCODE
}
finally {
    [Console]::OutputEncoding = $previousEncoding
    $env:ELECTRON_RUN_AS_NODE = $previousRunAsNode
}

exit $code
