# fabric0de.fm

A Cloudflare Cron Trigger runs every two minutes. The scheduled handler alone uses the Spotify credentials to render the current or most recently played track. It overwrites one JSON snapshot in the fabric0de-fm-current KV namespace (binding `MUSIC`, key `current`). Normal operation uses 720 scheduled invocations and at most 720 writes per day. No listening history is committed.

The public handler reads that snapshot once per accepted request. [Cassette](https://music.sasoo.dev/fabric0de-fm/cassette.svg) returns SVG and [Play](https://music.sasoo.dev/fabric0de-fm/play) redirects to Spotify. Both are public. The handler has no refresh route. Both handlers run in the same Worker. KV propagation and GitHub image caching can delay updates or temporarily show different songs.

On Spotify errors, the next scheduled run retries unless a longer Retry-After is in effect. After 30 minutes without a successful update, the image switches to standby and the link opens Spotify home. Missing or unreadable data also uses standby.

## Edge security

The custom domain belongs to fabric0de-fm. Keep workers.dev and version URLs disabled. The zone WAF allows only HTTPS GET and HEAD on the two paths without query parameters for this hostname. The Free plan rate limit matches these exact paths across sasoo.dev, including other hosts. It blocks for 10 seconds after 30 requests per IP in 10 seconds per Cloudflare location. Keep those paths reserved. The custom domain and both rules are managed separately from code deployment.

The limits are shared across the account. Public reads still use Workers and KV quotas. Never add credentials to the README.

## Deployment

Run all commands from the `worker/` directory (`cd worker` from the repository root). Use Node 24.24, npm and Cloudflare CLI (`cf` 1.1.0). Sign in to the intended Workers account with `cf auth login`. Run `npm ci`, `npm run type-check`, `npm test` and `npm run worker:build`. The build produces a self-contained Cloudflare Build Output v1 bundle. Check it with `cf deploy --prebuilt --dry-run` and deploy code changes with `cf deploy --prebuilt --no-provision`.

## Spotify authorization

On macOS, [create a Spotify app](https://developer.spotify.com/dashboard) and register `http://127.0.0.1:3000/callback`. Run `npm run spotify:connect`, confirm with `y`, enter the app’s Client ID and Client Secret, and approve `user-read-currently-playing` and `user-read-recently-played`. This command builds and deploys fabric0de-fm with three encrypted Worker secrets, SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN. A local file restricted to the owner is removed after the upload. Repeat the process when the grant expires or is revoked.

## Archive

[BIT](https://github.com/fabric0de/fabric0de/blob/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/docs/bit.md) · [Growth album](https://github.com/fabric0de/fabric0de/blob/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/docs/creature-album.md) · [Journey](https://github.com/fabric0de/fabric0de/blob/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/docs/journey-log.md) · [Game source](https://github.com/fabric0de/fabric0de/tree/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/scripts/game) · [Quiz archive](https://github.com/fabric0de/fabric0de/blob/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/docs/archive.md) · [Korean profile](https://github.com/fabric0de/fabric0de/blob/e7ceee7ed99616eaa4648e35bba2adfadeeb9d37/docs/profile-ko.md)
