# honorato-cyber.com.br

Static website for Honorato Cyber: application security, penetration testing and AI security consulting.

Plain HTML and CSS in `docs/`, with no build step and no third-party requests (fonts are self-hosted). The only JavaScript is the self-hosted Bug Bounty live panel on `/bounty/` and `/pt/bounty/`. Served by GitHub Pages from `main` → `/docs`, so only the `docs/` folder is published: this README and anything else at the repo root are never served.

## Structure

| Path | Page |
| --- | --- |
| `docs/index.html` | Home (EN) |
| `docs/pt/` | Home (PT-BR) |
| `docs/services/ai-security.html`, `docs/pt/servicos/seguranca-ia.html` | AI & LLM security assessment (EN, PT) |
| `docs/sast/`, `docs/pt/sast/` | AppSec Control Plane product page (EN, PT) |
| `docs/sast/pricing.html`, `docs/pt/sast/planos.html` | Platform plans and pricing (EN, PT) |
| `docs/bounty/`, `docs/pt/bounty/` | Bug bounty research page with the live panel (EN, PT) |
| `docs/cv/`, `docs/pt/cv/` | Online CV (EN, PT) |
| `docs/insights/`, `docs/pt/artigos/` | Blog (EN, PT) |
| `docs/404.html` | Not found page, in both languages (GitHub Pages serves a single one) |
| `docs/.well-known/security.txt` | Vulnerability disclosure contact |
| `api/` | Cloudflare Worker behind the Bug Bounty live widget (deployed separately, see `api/README.md`) |

## Design

The layout mirrors the AppSec Control Plane app: a side menu, white boxes on a light gray page, and red as the accent. All colors are variables at the top of `docs/assets/css/style.css`, with a dark set for visitors whose system uses a dark theme. Under 1100px the side menu becomes a full-screen menu that opens through the `#menu` link, so it needs no script. Bump the `?v=` on the stylesheet links when the CSS and HTML change together.

## Security posture

- No backend, no admin panel, no login, no forms, no cookies: nothing to brute-force or inject.
- No JavaScript except `assets/js/bounty-widget.js` on the two `/bounty/` pages, which only sets `textContent`, `hidden` and SVG attributes. The accepted reports and bounties cards stay hidden while their value is zero. A strict Content-Security-Policy (meta tag) blocks inline scripts, frames, external connections and form submissions: `default-src 'none'`, `script-src 'none'` (`'self'` on the bounty pages), `connect-src 'none'` (only the bounty API origin on the bounty pages), `base-uri 'none'`, `form-action 'none'`, `upgrade-insecure-requests`.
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

Copy `docs/insights/owasp-llm-top-10-checklist.html`, edit it, and link it from `docs/insights/index.html`, the home page and `docs/sitemap.xml`. Do the same for the Portuguese version in `docs/pt/artigos/`, and point each page's `hreflang` and language links at the other.

## AppSec Control Plane pages

The platform itself runs outside GitHub Pages, at `https://sast.honorato-cyber.com.br` (its own server and database). This site only hosts the product and pricing pages, which link to it. Prices come from `docs/negocio/PLANOS-E-PRECOS.md` in the platform repository: update both together.
