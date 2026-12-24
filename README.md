# Tsukine 月音
An unofficial YouTube Music desktop client for Windows (Tauri 2 + WebView2).
Not affiliated with Google or YouTube.

- The real YouTube Music in a rounded frame, with your own sign-in
- Plugins: sakura theme, playback speed, auto-dismiss prompts, skip disliked songs
- Tray controls; closing the window keeps the music playing
- Optional Discord Rich Presence (paste your application ID in Settings)
- Portable mode: an empty file named `portable` next to the exe

## Build
Needs Rust, Microsoft C++ Build Tools and Node.js LTS.

    npm install
    npm run tauri dev
    npm run tauri build    # exe in src-tauri/target/release
