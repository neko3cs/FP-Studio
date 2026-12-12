//! 他の接続（CLI など）がコミットした変更の検知。

use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::thread::{self, JoinHandle};
use std::time::Duration;

use super::{SharedConnection, data_version, lock};
use crate::domain::Result;

pub const POLL_INTERVAL: Duration = Duration::from_millis(250);

/// drop すると監視スレッドを止めて終了を待つ。
pub struct DataVersionWatcher {
    stop: Option<Sender<()>>,
    thread: Option<JoinHandle<()>>,
}

impl DataVersionWatcher {
    /// `PRAGMA data_version` を `interval` ごとに確認し、変化したら `on_change` を呼ぶ。
    pub fn spawn(
        connection: SharedConnection,
        interval: Duration,
        on_change: impl Fn() + Send + 'static,
    ) -> Result<Self> {
        // 起動直後のコミットを取りこぼさないよう、基準値はスレッドを作る前に読む。
        let mut version = data_version(&lock(&connection))?;
        let (stop, stopped) = mpsc::channel::<()>();
        let thread = thread::spawn(move || {
            while let Err(RecvTimeoutError::Timeout) = stopped.recv_timeout(interval) {
                // 読めなかった場合は次の周期で再確認する。
                let Ok(next) = data_version(&lock(&connection)) else {
                    continue;
                };
                if next != version {
                    version = next;
                    on_change();
                }
            }
        });
        Ok(Self {
            stop: Some(stop),
            thread: Some(thread),
        })
    }
}

impl Drop for DataVersionWatcher {
    fn drop(&mut self) {
        drop(self.stop.take());
        if let Some(thread) = self.thread.take() {
            // 監視スレッドがパニックしていても、終了処理は続ける。
            let _ = thread.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use std::sync::{Arc, Mutex};

    use super::*;
    use crate::database;

    const INTERVAL: Duration = Duration::from_millis(10);

    fn setup() -> (tempfile::TempDir, SharedConnection) {
        let root = tempfile::tempdir().unwrap();
        let connection = Arc::new(Mutex::new(database::open(root.path()).unwrap()));
        (root, connection)
    }

    #[test]
    fn 他の接続のコミットを検知して通知する() {
        let (root, connection) = setup();
        let (sender, receiver) = mpsc::channel();
        let _watcher = DataVersionWatcher::spawn(connection, INTERVAL, move || {
            let _ = sender.send(());
        })
        .unwrap();

        database::open(root.path())
            .unwrap()
            .execute("UPDATE settings SET value = '2'", [])
            .unwrap();

        receiver.recv_timeout(Duration::from_secs(5)).unwrap();
    }

    #[test]
    fn 同じ接続の書き込みは通知しない() {
        let (_root, connection) = setup();
        let (sender, receiver) = mpsc::channel();
        let _watcher = DataVersionWatcher::spawn(connection.clone(), INTERVAL, move || {
            let _ = sender.send(());
        })
        .unwrap();

        lock(&connection)
            .execute("UPDATE settings SET value = '2'", [])
            .unwrap();

        assert_eq!(
            receiver.recv_timeout(Duration::from_millis(200)),
            Err(RecvTimeoutError::Timeout)
        );
    }

    #[test]
    fn 停止後は通知しない() {
        let (root, connection) = setup();
        let (sender, receiver) = mpsc::channel();
        let watcher = DataVersionWatcher::spawn(connection, INTERVAL, move || {
            let _ = sender.send(());
        })
        .unwrap();

        drop(watcher);
        database::open(root.path())
            .unwrap()
            .execute("UPDATE settings SET value = '2'", [])
            .unwrap();

        // 監視スレッドの終了で送信側が破棄されている。
        assert_eq!(
            receiver.recv_timeout(Duration::from_millis(200)),
            Err(RecvTimeoutError::Disconnected)
        );
    }
}
