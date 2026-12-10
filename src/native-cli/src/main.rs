#![cfg_attr(windows, windows_subsystem = "console")]

use std::ffi::OsString;
use std::path::{Path, PathBuf};
use std::process::{self, Command};

#[cfg(unix)]
use std::os::unix::process::CommandExt;

#[cfg(test)]
mod tests;

// Electron can resolve paths inside ASAR. Keep argv[1] as the CLI entry so its
// argv handling is the same as when the entry is invoked directly.
const CLI_BOOTSTRAP: &str = r#"
const entry = process.argv[1];
if (require('node:fs').existsSync(entry)) {
  require(entry);
} else {
  process.stderr.write('{"error":"FP Studio CLI の起動ファイルが見つかりません。"}\n');
  process.exitCode = 1;
}
"#;

struct Runtime {
    executable: PathBuf,
    entry: PathBuf,
}

fn runtime(launcher: &Path, os: &str) -> Option<Runtime> {
    let resources = launcher.parent()?;
    let installation = resources.parent()?;
    let binary = match os {
        "windows" => "FP Studio.exe",
        "macos" => "MacOS/FP Studio",
        "linux" => "fp-studio",
        _ => return None,
    };
    Some(Runtime {
        executable: installation.join(binary),
        entry: resources.join("app.asar/out/main/cli.js"),
    })
}

fn command(runtime: &Runtime, args: impl IntoIterator<Item = OsString>) -> Command {
    let mut command = Command::new(&runtime.executable);
    command
        .env("ELECTRON_RUN_AS_NODE", "1")
        .args(["-e", CLI_BOOTSTRAP, "--"])
        .arg(&runtime.entry)
        .args(args);
    command
}

fn launch() -> Result<i32, &'static str> {
    let launcher = std::env::current_exe().map_err(|_| "CLI ランチャーの場所を特定できません。")?;
    #[cfg(unix)]
    let launcher = launcher
        .canonicalize()
        .map_err(|_| "CLI ランチャーの場所を特定できません。")?;
    let runtime = runtime(&launcher, std::env::consts::OS)
        .ok_or("FP Studio のインストール先を特定できません。")?;
    if !runtime.executable.is_file() {
        return Err("FP Studio の実行環境が見つかりません。");
    }

    let mut command = command(&runtime, std::env::args_os().skip(1));
    #[cfg(unix)]
    {
        let _ = command.exec();
        Err("FP Studio CLI を起動できませんでした。")
    }
    #[cfg(windows)]
    {
        let status = command
            .status()
            .map_err(|_| "FP Studio CLI を起動できませんでした。")?;
        Ok(status.code().unwrap_or(1))
    }
}

fn main() {
    process::exit(match launch() {
        Ok(code) => code,
        Err(message) => {
            eprintln!(r#"{{"error":"{message}"}}"#);
            1
        }
    });
}
