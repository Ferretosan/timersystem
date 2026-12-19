use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Emitter, Manager, WebviewUrl, WebviewWindowBuilder, WindowEvent,
};

const ALERT_LABEL: &str = "alert";

fn show_main(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn show_alert_window(app: &tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(ALERT_LABEL) {
        let _ = window.show();
        let _ = window.set_fullscreen(true);
        let _ = window.set_focus();
        let _ = window.set_always_on_top(true);
        return Ok(());
    }

    let window = WebviewWindowBuilder::new(app, ALERT_LABEL, WebviewUrl::App("alert.html".into()))
        .title("Time's up")
        .fullscreen(true)
        .always_on_top(true)
        .resizable(false)
        .decorations(false)
        .visible(true)
        .focused(true)
        .build()
        .map_err(|e| e.to_string())?;

    // Ensure it takes focus on macOS/fullscreen transitions.
    let _ = window.set_focus();
    Ok(())
}

#[tauri::command]
fn timer_finished(app: tauri::AppHandle) -> Result<(), String> {
    show_alert_window(&app)
}

#[tauri::command]
fn dismiss_alert(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(window) = app.get_webview_window(ALERT_LABEL) {
        window.close().map_err(|e| e.to_string())?;
    }
    // Reset the main timer UI when dismissed.
    if let Some(main) = app.get_webview_window("main") {
        let _ = main.emit("timer-reset", ());
    }
    Ok(())
}

#[tauri::command]
fn show_main_window(app: tauri::AppHandle) -> Result<(), String> {
    show_main(&app);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    // Keep the app running in the background (tray) when the main window is closed.
                    let _ = window.hide();
                    api.prevent_close();
                }
            }
        })
        .setup(|app| {
            let show_item = MenuItem::with_id(app, "show", "Show Timer", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("Timersystem")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }

            builder.build(app)?;

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            timer_finished,
            dismiss_alert,
            show_main_window
        ])
        .run(tauri::generate_context!())
        .expect("error while running timersystem");
}
