# Timersystem

A simple macOS desktop timer built with Tauri. It runs in the background (menu bar tray) and shows a full-screen popup when the timer finishes.

## Features

- Hours / minutes / seconds timer
- Metro-style, no-rounded-corners UI with a blue accent
- Runs in the background when the window is closed (tray icon)
- Full-screen alert popup when time is up
- Native macOS app via Tauri v2

## Run (development)

Prerequisites:
- Rust toolchain (`cargo`, `rustc`)
- Tauri CLI

Install the Tauri CLI if needed:

```sh
cargo install tauri-cli --version "^2"
```

Then run the app:

```sh
cd src-tauri
cargo tauri dev
```

## Build

```sh
cd src-tauri
cargo tauri build
```

The built app bundle will be in `src-tauri/target/release/bundle/`.

## Notes

- Closing the main window hides it instead of quitting, so the timer keeps running.
- Use the tray icon menu to show the timer again or quit the app.
- The full-screen alert can be dismissed with the **Dismiss** button, **Enter**, or **Esc**.
