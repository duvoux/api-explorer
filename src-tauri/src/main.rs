// API Explorer as a desktop app: the HTTP / API client of https://duvoux.net/api, built from this repository and
// shown in the system's web view, plus the bridge (public/api/api-bridge.py built as a standalone executable)
// started by the app on a free port of 127.0.0.1. The page is opened with the bridge's address and token in
// its URL fragment, as when you click the link the bridge prints, so it connects at once.
//
// The page gets no access to the native side (no Tauri permissions): it talks to the bridge over HTTP like
// in a browser, and the bridge accepts only this app's origin. The bridge reads the app's stdin and stops
// when it closes, so it never outlives the app, even after a crash.
//
// Options: the app passes its own command-line arguments to the bridge (e.g. `--no-store`, `--max-body 200`,
// `--quiet`); with none, the bridge keeps the workspace file in ~/.config/api-explorer/workspace.json.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::net::TcpListener;
use std::sync::Mutex;

use tauri::{Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_shell::process::{CommandChild, CommandEvent};
use tauri_plugin_shell::ShellExt;

struct Bridge(Mutex<Option<CommandChild>>);

/// The app's own pages: tauri://localhost (macOS, Linux) or http://tauri.localhost (Windows)
fn is_app_url(url: &Url) -> bool {
    matches!(url.scheme(), "tauri" | "asset") || url.host_str() == Some("tauri.localhost")
}

/// The page in the system's language: French, Spanish, otherwise English
fn page() -> &'static str {
    let locale = sys_locale::get_locale().unwrap_or_default().to_lowercase();
    if locale.starts_with("fr") {
        "api.html"
    } else if locale.starts_with("es") {
        "es/api.html"
    } else {
        "en/api.html"
    }
}

fn free_port() -> u16 {
    TcpListener::bind("127.0.0.1:0").and_then(|l| l.local_addr()).map(|a| a.port()).unwrap_or(8796)
}

fn main() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let handle = app.handle().clone();
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("loading.html".into()))
                .title("API Explorer")
                // dark before the page paints (WebKitGTK otherwise shows white on a light desktop)
                .background_color(tauri::webview::Color(10, 10, 10, 255))
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 600.0)
                .on_navigation(move |url| {
                    if is_app_url(url) {
                        return true;
                    }
                    // Links out of the app (documentation, GitHub, an API's own pages) open in the browser
                    if matches!(url.scheme(), "http" | "https") {
                        let _ = handle.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .build()?;

            let port = free_port().to_string();
            let mut args: Vec<String> = std::env::args().skip(1).filter(|a| !a.starts_with("-psn_")).collect();
            args.extend(
                [
                    "--port", &port, "--no-default-origin", "--origin", "tauri://localhost", "--origin",
                    "http://tauri.localhost", "--exit-on-stdin-eof",
                ]
                .map(String::from),
            );
            let (mut rx, child) = app.shell().sidecar("api-bridge")?.args(args).spawn()?;
            app.manage(Bridge(Mutex::new(Some(child))));

            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let mut log: Vec<String> = Vec::new();
                let mut connected = false;
                while let Some(event) = rx.recv().await {
                    match event {
                        CommandEvent::Stdout(line) | CommandEvent::Stderr(line) => {
                            let line = String::from_utf8_lossy(&line).trim_end().to_string();
                            println!("bridge | {line}");
                            // "Open: <origin>/api#bridge=127.0.0.1:<port>&token=<token>"
                            if !connected {
                                if let Some(i) = line.find("#bridge=") {
                                    if let Ok(url) = window.url().and_then(|u| {
                                        u.join(&format!("/{}{}", page(), &line[i..])).map_err(|e| tauri::Error::Anyhow(e.into()))
                                    }) {
                                        connected = window.navigate(url).is_ok();
                                    }
                                }
                            }
                            log.push(line);
                            if log.len() > 40 {
                                log.remove(0);
                            }
                        }
                        CommandEvent::Terminated(status) => {
                            if !connected {
                                // No bridge: open the page anyway (it can still send straight from the web view,
                                // within CORS limits) and say why
                                if let Ok(url) = window.url().and_then(|u| {
                                    u.join(&format!("/{}", page())).map_err(|e| tauri::Error::Anyhow(e.into()))
                                }) {
                                    let _ = window.navigate(url);
                                }
                                handle
                                    .dialog()
                                    .message(format!(
                                        "The bridge stopped (exit code {:?}).\n\n{}\n\nWithout it, requests are sent from the app's web view, \
                                         within CORS limits. Options on the app's command line go to the bridge, e.g.:\n\
                                         open -a \"API Explorer\" --args --no-store --max-body 200",
                                        status.code,
                                        log.join("\n")
                                    ))
                                    .kind(MessageDialogKind::Error)
                                    .title("API Explorer")
                                    .show(|_| {});
                            }
                            break;
                        }
                        _ => {}
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building the app");

    app.run(|handle, event| {
        if let RunEvent::Exit = event {
            if let Some(child) = handle.try_state::<Bridge>().and_then(|b| b.0.lock().ok().and_then(|mut c| c.take())) {
                let _ = child.kill();
            }
        }
    });
}
