use std::ffi::OsString;
use std::path::Path;

use super::{CLI_BOOTSTRAP, command, runtime};

#[test]
fn 同梱する実行環境の場所はランチャーから決まる() {
    let cases = [
        (
            "windows",
            "FP Studio/resources/fp-studio.exe",
            "FP Studio/FP Studio.exe",
        ),
        (
            "macos",
            "FP Studio.app/Contents/Resources/fp-studio-cli",
            "FP Studio.app/Contents/MacOS/FP Studio",
        ),
        (
            "linux",
            "FP Studio/resources/fp-studio-cli",
            "FP Studio/fp-studio",
        ),
    ];
    for (os, launcher, expected) in cases {
        let launcher = Path::new(launcher);
        let resolved = runtime(launcher, os).unwrap();
        assert_eq!(resolved.executable, Path::new(expected));
        assert_eq!(
            resolved.entry,
            launcher.parent().unwrap().join("app.asar/out/main/cli.js")
        );
    }
}

#[test]
fn 入力引数と作業ディレクトリはシェルを経由せずに渡す() {
    let runtime = runtime(Path::new("FP Studio/resources/fp-studio-cli"), "linux").unwrap();
    let args = [
        "project",
        "create",
        "--name",
        "案件 \"A\"",
        "--description",
        "",
        r"C:\Folder\",
    ]
    .map(OsString::from);
    let command = command(&runtime, args.iter().cloned());
    let expected = ["-e", CLI_BOOTSTRAP, "--"].map(std::ffi::OsStr::new);
    assert_eq!(
        command.get_args().collect::<Vec<_>>(),
        expected
            .into_iter()
            .chain(std::iter::once(runtime.entry.as_os_str()))
            .chain(args.iter().map(|arg| arg.as_os_str()))
            .collect::<Vec<_>>(),
    );
    assert!(command.get_current_dir().is_none());
    assert!(command.get_envs().any(
        |(key, value)| key == "ELECTRON_RUN_AS_NODE" && value.is_some_and(|value| value == "1")
    ));
}

#[test]
fn 未対応の_os_とパッケージ外の配置を拒否する() {
    assert!(
        runtime(
            Path::new("FP Studio/resources/fp-studio-cli"),
            "unsupported"
        )
        .is_none()
    );
    assert!(runtime(Path::new("fp-studio-cli"), "linux").is_none());
}
