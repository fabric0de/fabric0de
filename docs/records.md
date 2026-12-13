# fabric0de records

Run `npm ci` and `npm run album` with Node 22. The generator owns README.md, assets/album.svg and assets/cover.svg. Without credentials it renders the original still becoming. sleeve.

The workflow checks playback every five minutes. Playback position and listening timestamps are omitted so progress alone never creates a commit. The card shows album details and a release year when available. GitHub scheduling and image caching may delay updates. Paused or absent playback falls back to the last track. API errors preserve the previous card. Spotify album covers are linked directly.

## Optional Spotify connection

On macOS with GitHub CLI signed in, [create a Spotify app](https://developer.spotify.com/dashboard) using a Premium account. Register `http://127.0.0.1:3000/callback` exactly. Run `npm run spotify:connect`, confirm storage with `y`, enter the app’s Client ID and Client Secret, and approve `user-read-currently-playing` and `user-read-recently-played` in the browser. This saves or replaces SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN in fabric0de/fabric0de Actions secrets.

Each changed snapshot leaves track details, cover URL and commit time in public Git history. Removing secrets stops future publication but does not erase history. Repeat authorization after six months.

## Archive

[BIT’s final screen](./bit.md) · [Growth album](./creature-album.md) · [Journey](./journey-log.md) · [Original game](./game.md)
