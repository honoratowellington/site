# honorato-cyber.com.br

Static website for Honorato Cyber: application security, penetration testing and AI security consulting.

Plain HTML and CSS in `docs/`, with no build step, no JavaScript and no third-party requests (fonts are self-hosted). Served by GitHub Pages from `main` → `/docs`, so only the `docs/` folder is published: this README and anything else at the repo root are never served.

## Structure

| Path | Page |
| --- | --- |
| `docs/index.html` | Home (EN) |
| `docs/pt/` | Home (PT-BR) |
| `docs/services/ai-security.html` | AI & LLM security assessment |
| `docs/cv/` | Online CV |
| `docs/insights/` | Blog |
| `docs/404.html` | Not found page |
| `docs/.well-known/security.txt` | Vulnerability disclosure contact |

## Security posture

- No backend, no admin panel, no login, no forms, no cookies: nothing to brute-force or inject.
- No JavaScript at all. A strict Content-Security-Policy (meta tag) blocks scripts, frames, external connections and form submissions: `default-src 'none'`, `script-src 'none'`, `base-uri 'none'`, `form-action 'none'`, `upgrade-insecure-requests`.
- No external resources: fonts (Inter, JetBrains Mono, SIL OFL) and icons are local, so no third party sees visitors.
- External links use `rel="noopener noreferrer"`.
- `robots.txt` lists no private paths (it would only advertise them), and every unknown path such as `/admin` returns the 404 page.
- GitHub Pages serves everything over HTTPS (enable *Enforce HTTPS*) with HSTS on `github.io`.

Limits of GitHub Pages: response headers can't be customized, so `X-Frame-Options`/`frame-ancestors`, `Permissions-Policy` and HSTS on the custom domain can't be set. The site has no actions to clickjack, so the risk is low. To add those headers, put Cloudflare (free plan) in front later.

## Local preview

```sh
cd docs && python3 -m http.server 8000
```

## Publishing (GitHub Pages)

1. Settings → Pages → Deploy from branch: `main`, folder `/docs`.
2. Custom domain `honorato-cyber.com.br` (already in `docs/CNAME`), then enable *Enforce HTTPS*.
3. DNS at Registro.br, **without touching the Zoho MX/TXT records**:
   - `A` records for `honorato-cyber.com.br`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` `www` → `honoratowellington.github.io`
4. Verify the domain in GitHub (Settings → Pages → verified domains) to prevent domain takeover.

## Adding a post

Copy `docs/insights/owasp-llm-top-10-checklist.html`, edit it, and link it from `docs/insights/index.html`, the home page and `docs/sitemap.xml`.
