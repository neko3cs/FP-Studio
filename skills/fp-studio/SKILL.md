---
name: fp-studio
description: >-
  Estimate IFPUG unadjusted function points from specifications or source code
  and use the FP Studio CLI to inspect, create or update local estimates and
  export Excel workbooks.
---

# FP Studio

## Find the bundled CLI

Use the absolute path to the launcher shipped with the installed app. If the app is in a custom location, use the same path within that installation.

- **Windows (PowerShell):** Set `$cli = Join-Path $env:LOCALAPPDATA 'Programs\fp-studio\resources\fp-studio.exe'` and run `& $cli --help`. If the file is absent, locate the installed FP Studio app, for example via its Start menu shortcut, and look for `resources\fp-studio.exe` beside the app executable.
- **macOS:** Run `"/Applications/FP Studio.app/Contents/Resources/fp-studio-cli" --help`. If the app is installed elsewhere, find the `FP Studio.app` bundle and use the launcher under `Contents/Resources`.
- **Linux (deb):** Run `"/opt/FP Studio/resources/fp-studio-cli" --help`. Use `dpkg-query -L fp-studio` to locate `resources/fp-studio-cli` if needed.
- **Linux (AppImage):** Run the downloaded AppImage with `--appimage-extract` from the directory where you want to unpack it. Invoke the resulting `squashfs-root/resources/fp-studio-cli` by its absolute path with `--help`.

Use the same launcher with the subcommand's `--help` before using a command for the first time, for example `& $cli project get --help` in PowerShell. If the launcher cannot be found or started, report the failure to the user.

## Choose the operation the user requested

- **Estimate only:** Run `function preview` to get difficulty and FP. Do not create a project or add or edit a function.
- **Inspect an existing estimate:** Run `project list` to find candidate IDs and `project get --project-id PROJECT_ID` to read the functions and totals.
- **Save:** Create a project only when the user asks for a new estimate to be saved. For an existing estimate, confirm the project ID from its list entry and details. For an edit, confirm the function ID from the project details as well. If the target is ambiguous, ask the user to identify it before writing. Use `function add` or `function edit` as requested. An edit replaces all inputs, so carry forward every existing value and note outside the requested change. If a creation result is uncertain, check the list or details before retrying. Reuse the ID of a confirmed record and ask the user if you cannot establish whether it was created. Read the same project back with `project get` and report total UFP, estimated effort, and material counting assumptions.
- **Export to Excel:** Run `project export` only when requested. Use the confirmed project ID and the user's unused `.xlsx` path. Ask for the destination if it is unclear, and report the path returned by the CLI.

Operations return JSON on stdout. On failure, read the exit code and JSON error on stderr and tell the user why the command failed.

Identify the application boundary and count distinct business functions. EI handles data entering the boundary, EO produces derived output, and EQ retrieves data without derivation. ILF is a logical data group maintained by the application, and EIF is a logical data group referenced by it and maintained elsewhere. Count distinct user-recognizable data elements (DET, at least 1), referenced logical files (FTR for EI/EO/EQ), or logical record subgroups (RET for ILF/EIF). FTR and RET are integers of at least 0. Flag counts the source does not establish and state the assumptions behind estimates. The CLI uses read-only IFPUG rules and weights and estimates effort using project productivity.

## Optional walkthrough with disposable data

This is a reference example for a user who chooses to try it. Do not run it during skill setup or as part of a normal estimate. In PowerShell, use the absolute launcher path verified above as `$cli`. The helper confines every example command to a new temporary directory and restores the prior data path afterward.

```powershell
$demoDir = Join-Path ([IO.Path]::GetTempPath()) ("fp-studio-" + [guid]::NewGuid())
New-Item -ItemType Directory -Path $demoDir -ErrorAction Stop | Out-Null

function Invoke-FpStudioDemo {
    $previousDataPath = $env:FP_STUDIO_APP_DATA_PATH
    try {
        $env:FP_STUDIO_APP_DATA_PATH = $demoDir
        & $cli @args
        if ($LASTEXITCODE -ne 0) { throw "FP Studio exited with code $LASTEXITCODE." }
    } finally {
        $env:FP_STUDIO_APP_DATA_PATH = $previousDataPath
    }
}

$demo = Invoke-FpStudioDemo project create --name 'Example estimate' | ConvertFrom-Json
Invoke-FpStudioDemo project list
Invoke-FpStudioDemo project get --project-id $demo.id
Invoke-FpStudioDemo function preview --type EI --det 4 --reference-count 1
```

Check that the list and details identify the example project. To try a requested save, add the previewed function and read the totals back.

```powershell
Invoke-FpStudioDemo function add --project-id $demo.id --name 'Register order' --type EI --det 4 --reference-count 1
Invoke-FpStudioDemo project get --project-id $demo.id
```

To try a requested Excel export, provide a new path inside the same temporary directory.

```powershell
Invoke-FpStudioDemo project export --project-id $demo.id --output (Join-Path $demoDir 'example.xlsx')
```
