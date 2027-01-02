<p align="center"><img src="docs/logo.svg" width="96" alt="Xora logo"></p>

# Xora

A fast file explorer for Windows 11, built with Tauri 2, React, TypeScript, Tailwind CSS and Rust.

- Tabs, split view, address bar and search
- Home page with your folders and drives
- Windows icons and picture previews, date groups, large icon and details views, details panel
- Settings for theme, accent colour and views; Ctrl+K to jump anywhere; F1 lists every shortcut
- Space to preview; copy, move, rename, zip, unzip and Recycle Bin through the Windows file engine
- Files that run code ask before opening; system folders are protected

## Install

Already have Xora? Press **Check for updates**, then **Install**.

Download `Xora_..._x64-setup.exe` from the [latest release](https://github.com/spac3d3v/Xora/releases/latest). The installer is not signed by a known publisher, so Windows may warn you.
want the site https://spac3d3v.github.io/Xora/docs/

Or from PowerShell:

```
irm https://raw.githubusercontent.com/spac3d3v/Xora/main/install.ps1 | iex
```

## Build

```
npm ci
npm run app:build
```

`npm test` runs the interface tests and `npm run test:rust` the file rules. Every push to `main` is built and checked on Windows. A release is published when the version is new and the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets are set.

Made by [Space](https://github.com/spac3d3v). Xora started inside [CTRL](https://github.com/spac3d3v/CTRL).
