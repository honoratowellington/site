# honorato-cyber.com.br

Static website for Honorato Cyber: application security, penetration testing and AI security consulting.

Plain HTML and CSS, no build step and no JavaScript, served by GitHub Pages with a custom domain.

## Structure

| Path | Page |
| --- | --- |
| `index.html` | Home (EN): services, process, projects, contact |
| `services/ai-security.html` | AI & LLM security assessment service page |
| `cv/` | Online CV |
| `insights/` | Blog / tips |
| `pt/` | Portuguese home |
| `.well-known/security.txt` | Vulnerability disclosure contact |

Items marked `TODO` on the pages still need real content (projects, certifications, CV).

## Local preview

```sh
python3 -m http.server 8000
```

## Publishing (GitHub Pages)

1. Settings → Pages → Deploy from branch `main`, folder `/`.
2. Custom domain: `honorato-cyber.com.br` (already in `CNAME`), then enable *Enforce HTTPS*.
3. DNS at Registro.br, **without touching the Zoho MX/TXT records**:
   - `A` records for `honorato-cyber.com.br`: `185.199.108.153`, `185.199.109.153`, `185.199.110.153`, `185.199.111.153`
   - `CNAME` `www` → `honoratowellington.github.io`

## Adding a post

Copy `insights/owasp-llm-top-10-checklist.html`, edit it, and link it from `insights/index.html` and `sitemap.xml`.
