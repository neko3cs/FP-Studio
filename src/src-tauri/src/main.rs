// リリースビルドの Windows でコンソールウィンドウを開かない。
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    fp_studio_lib::run();
}
