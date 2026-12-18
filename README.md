# Quiet Audio Deck

Desktop audio player for Windows 11 built with Electron, React, TypeScript, and Tailwind CSS.

## Features
- Modular open audio providers (SoundCloud, YouTube Music, Internet Archive) with automatic fallback
- Smart relevance ranking & synced lyrics (LRCLIB)
- Local playlists, liked tracks, play history, and offline track caching
- Windows 11 SMTC media keys, system overlay, and tray controls
- Playlist import from public Spotify URLs or CSV/track lists

## Development

```powershell
npm install
npm run dev
```

## Tests & Build

```powershell
npm test
npm run typecheck
npm run dist:win
```
