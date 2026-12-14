# fabric0de.fm

The profile embeds public URLs on https://music.sasoo.dev. A request to `/fabric0de-fm/cassette.svg` renders the current track or the most recent song. `/fabric0de-fm/play` redirects to the Spotify track known to the serving edge. The two can temporarily differ due to GitHub image caching, different Cloudflare locations or a change of song.

The Worker shares a 60-second cache entry between the two routes per Cloudflare location. Access tokens stay in isolate memory until shortly before expiration. Spotify errors produce a standby cassette with a short retry delay. An unavailable cover uses a built-in symbol. The cassette turns its reels only while playing and respects reduced motion.

There is no scheduled profile commit. Track data and artwork are public in the image, and earlier snapshots remain in Git history. Neither route accepts credentials or a user-supplied redirect destination.

## Edge security

The custom domain belongs to fabric0de-fm. Keep workers.dev and version URLs disabled. The zone WAF allows only HTTPS GET and HEAD on the two paths without query parameters for this hostname. The Free plan rate limit matches these exact paths across sasoo.dev, including other hosts. It blocks for 10 seconds after 30 requests per IP in 10 seconds per Cloudflare location. Keep those paths reserved. The custom domain and both rules are managed separately from code deployment.

Spotify refreshes are coalesced within one isolate. A failed refresh backs off for at least 60 seconds and respects longer Spotify Retry-After values. This does not impose a global request ceiling. Public image URLs can be copied. Never add credentials to the README.

## Deployment

Use Node 24.24, npm and Cloudflare CLI (`cf` 1.1.0). Sign in to the intended Workers account with `cf auth login`. Run `npm ci`, `npm run type-check`, `npm test` and `npm run worker:build`. The build produces a self-contained Cloudflare Build Output v1 bundle. Check it with `cf deploy --prebuilt --dry-run` and deploy code changes with `cf deploy --prebuilt --no-provision`.

## Spotify authorization

On macOS, [create a Spotify app](https://developer.spotify.com/dashboard) and register `http://127.0.0.1:3000/callback`. Run `npm run spotify:connect`, confirm with `y`, enter the app’s Client ID and Client Secret, and approve `user-read-currently-playing` and `user-read-recently-played`. This command builds and deploys fabric0de-fm with three encrypted Worker secrets, SPOTIFY_CLIENT_ID, SPOTIFY_CLIENT_SECRET and SPOTIFY_REFRESH_TOKEN. A local file restricted to the owner is removed after the upload. Repeat the process when the grant expires or is revoked.

## Archive

[BIT’s final screen](./bit.md) · [Growth album](./creature-album.md) · [Journey](./journey-log.md) · [Original game](./game.md)
