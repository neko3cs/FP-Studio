# NSIS インストーラーを空白を含むパスへ入れ、GUI の起動と同梱 CLI を確かめる。
$ErrorActionPreference = 'Stop'

$installers = @(Get-ChildItem -Path 'target/release/bundle/nsis' -Filter '*-setup.exe')
if ($installers.Count -ne 1) { throw "Expected one installer, found $($installers.Count)." }
$installPath = Join-Path $env:RUNNER_TEMP 'FP Studio installed'
$setup = Start-Process -FilePath $installers[0].FullName -ArgumentList "/S /D=$installPath" -WindowStyle Hidden -PassThru -Wait
if ($setup.ExitCode -ne 0) { throw "Installer exited with code $($setup.ExitCode)." }

$executable = Join-Path $installPath 'fp-studio.exe'
./e2e/package/check-installed-windows.ps1 -ExecutablePath $executable
powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -File ./e2e/package/check-installed-windows.ps1 -ExecutablePath $executable
if ($LASTEXITCODE -ne 0) { throw "Windows PowerShell 5.1 CLI check failed (exit code $LASTEXITCODE)." }
node ./e2e/package/check-packaged-cli.cjs (Join-Path $installPath 'fp-studio-cli.exe')
if ($LASTEXITCODE -ne 0) { throw 'Installed CLI smoke test failed.' }
