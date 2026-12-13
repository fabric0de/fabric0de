# fabric0de records

Run `npm ci` and `npm run album` with Node 22. The generator owns README.md and the current and preceding SVG in assets/cassette. Without credentials it renders the standby cassette.

The workflow checks playback every five minutes. Playback position and listening timestamps are omitted so progress alone never creates a commit. The cassette links to the track. Album and year appear in the alternative text when available. GitHub scheduling and image caching may delay updates. Paused or absent playback falls back to the last track. API errors preserve the previous card. The SVG embeds an unmodified Spotify JPEG from the album image list. Missing artwork uses a built-in symbol. Both reels turn during playback unless reduced motion is enabled.

## Optional Spotify connection

On macOS with GitHub CLI signed in, [create a Spotify app](https://developer.spotify.com/dashboard) using a Premium account. Register `http://127.0.0.1:3000/callback` exactly. Run `npm run spotify:connect`, confirm storage with `y`, enter the app’s Client ID and Client Secret, and approve `user-read-currently-playing` and `user-read-recently-played` in the browser. This saves or replaces SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN in fabric0de/fabric0de Actions secrets.

Each changed snapshot leaves track details, embedded artwork and commit time in public Git history. Removing secrets stops future publication but does not erase history. Repeat authorization after six months.

## Archive

[BIT’s final screen](./bit.md) · [Growth album](./creature-album.md) · [Journey](./journey-log.md) · [Original game](./game.md)
