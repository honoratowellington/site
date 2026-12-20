# Bug Bounty live stats API (Cloudflare Worker)

Feeds the "Bug Bounty — live" widget on the home pages (`docs/index.html`, `docs/pt/index.html`).
GitHub Pages can't run a backend, so this folder is deployed separately to Cloudflare Workers
at `https://honorato-bounty-stats.<subdomain>.workers.dev`. It is not part of the Pages site.

| Endpoint | Who | What |
| --- | --- | --- |
| `POST /api/bounty-stats` | your PC | `Authorization: Bearer <BOUNTY_STATS_TOKEN>`, `Content-Type: application/json`, body ≤ 4 KB, strict schema (extra fields rejected), 1 request per minute |
| `GET /api/bounty-stats/public` | the widget | last payload + `received_at`, `"stale": true` when older than 2 h, cached 60 s |

Responses: `200` stored · `401` missing/wrong token · `413` body > 4 KB · `415` wrong content type ·
`400` invalid JSON · `422` schema error (with `details`) · `429` more than 1 request per minute
(every authenticated request counts, valid or not; see `Retry-After`) · `503` token not configured.

Storage is one SQLite Durable Object that keeps only the latest payload (the free plan's KV
allows only 1,000 writes a day). The token is compared as SHA-256 digests with
`crypto.subtle.timingSafeEqual`. Requests without a valid token are also braked per IP
(10 per minute) by the Workers rate-limiting binding.

## Deploy (once)

```sh
cd api
npm install
npx wrangler login
openssl rand -base64 32 | tr -d '\n'     # generates the token: keep it in your password manager
npx wrangler secret put BOUNTY_STATS_TOKEN   # paste the token (min. 32 chars)
npx wrangler deploy                          # prints https://honorato-bounty-stats.<subdomain>.workers.dev
```

Windows (PowerShell) alternative to `openssl` for the token:
`[Convert]::ToBase64String((1..32 | % { Get-Random -Max 256 }) -as [byte[]])` or
`python -c "import secrets; print(secrets.token_urlsafe(32))"`.

To rotate the token, run `wrangler secret put BOUNTY_STATS_TOKEN` again and update the PC.

The widget's API origin appears in two places in each home page: the `data-src` attribute of
`<section id="bounty">` and `connect-src` in the Content-Security-Policy meta tag.

## Sending from the PC

```sh
curl -sS -X POST "https://honorato-bounty-stats.<subdomain>.workers.dev/api/bounty-stats" \
  -H "Authorization: Bearer $BOUNTY_STATS_TOKEN" \
  -H "Content-Type: application/json" \
  --data-binary @stats.json
```

Send every 5 to 15 minutes. After 2 hours without a POST the widget shows "Offline".

## Tests

```sh
npm test                                   # schema unit tests
echo 'BOUNTY_STATS_TOKEN="<32+ chars>"' > .dev.vars && npx wrangler dev
TOKEN="<same>" node test/e2e.mjs           # end-to-end against wrangler dev (~3 min, waits for limits)
```

### Pointing the widget at your Worker

The home pages ship with the placeholder `SUBDOMINIO`. After the first deploy, replace it with
your workers.dev subdomain (from the URL `wrangler deploy` printed):

```sh
sed -i 's/honorato-bounty-stats\.SUBDOMINIO\.workers\.dev/honorato-bounty-stats.<subdomain>.workers.dev/g' docs/index.html docs/pt/index.html
```
