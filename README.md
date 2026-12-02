# Reel Player

Reel Player plays Instagram Reels or TikTok in a small window above WoW Forever. WoW's add-on system has no web browser, so Reel Player runs as a desktop companion.

## Download

Download the archive for your computer from [Releases](https://github.com/guike8/reel-player/releases). Extract it and open the application inside.

| System | Architecture | Open |
| --- | --- | --- |
| Windows | x64 or ARM64 | `ReelPlayer.exe` |
| macOS | Universal for Intel and Apple silicon | `Reel Player.app` |
| Linux | x64 or ARM64 | `ReelPlayer` |

The macOS app is ad-hoc signed and has no Apple notarization. The Windows app has no publisher signature. On Linux, keep the extracted files together. Reel Player uses X11 or XWayland when available. Always-on-top and global shortcuts depend on the compositor, especially on Wayland.

## Use

1. Select **Instagram** or **TikTok** and click **Sign In**. Use the service's own login form.
2. Click **Feed**, play a clip, and switch on **Auto-advance**. **Next Clip** skips manually.
3. Use WoW in **Fullscreen (Windowed)** or regular windowed mode. Move Reel Player to a free corner, leave **Float over WoW** checked, and click back into WoW. **Ctrl+Shift+R** shows or hides the player when the shortcut is available.

Fullscreen (Windowed) is sometimes called borderless fullscreen. Exclusive fullscreen can prevent the system from drawing another app over the game.

Chromium stores each site's session on your device. Reel Player does not read credentials, attach scripts to login forms, or send account information to a separate service. Only the selected provider's official HTTPS hosts are allowed for top-level navigation. Provider redirects to external sign-in services are blocked.

Playback controls were tested using local fixtures. Account sign-in and playback on the live sites can depend on current site behavior.

## Build from source

Install Node.js 24, then run `npm ci`, `npm test`, and `npm start`. `npm run test:desktop` runs the offline Electron fixture in a desktop session. On Linux it can also run in Xvfb.

`npm run package` produces a portable archive for the current OS and architecture in `dist/`. On macOS, use `npm run package -- universal` to build a dual-architecture bundle.

Run [Build desktop apps](https://github.com/guike8/reel-player/actions/workflows/build.yml) to build every target. Enter an existing GitHub release tag to attach the downloads to that release.
