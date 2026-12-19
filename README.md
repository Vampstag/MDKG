# MDKG Portfolio

Personal portfolio website for M. Dimas K. G., a Digital Creative specializing in Cinematic Video Production, Content Systems, and Web Experiences.

## Live Site
🌍 [hellodimas.my.id](https://hellodimas.my.id)

## Tech Stack
- **Framework:** [Astro](https://astro.build), static output (plain HTML, no client framework)
- **Animations:** GSAP (ScrollTrigger, Draggable), Three.js for the homepage's WebGL pieces
- **Smooth Scroll:** Lenis
- **Sliders:** Swiper
- **Forms:** Formspree

All libraries come from npm and are bundled, minified and content-hashed by the build.
Nothing is loaded from a CDN except Google Fonts, Google Analytics and Formspree.

## Commands
Requires Node.js 22.23.4 or newer.

| Command           | What it does                                   |
| ----------------- | ---------------------------------------------- |
| `npm install`     | Install dependencies (once, and after pulling dependency changes) |
| `npm run dev`     | Local dev server at http://localhost:4321 with live reload |
| `npm run build`   | Build the site into `dist/`                    |
| `npm run preview` | Serve the built `dist/` locally to check it    |

## Project Structure
```
/
├── src/
│   ├── pages/                  One .astro file per page; the path is the URL
│   │   ├── index.astro         /
│   │   ├── 404.astro
│   │   ├── about/index.astro   /about   (services/, library/ the same way)
│   │   ├── journal/            /journal and the articles
│   │   └── portfolio/
│   │       ├── index.astro     /portfolio (the grid)
│   │       ├── 2025/, 2026/    /portfolio/<year>/<slug>: each case study's own sections
│   │       └── _template-case-study.astro   Starting point for a new case study (not built: "_" prefix)
│   ├── content/case-studies/   One YAML file per project: portfolio card, hero, SEO, section nav
│   ├── content.config.ts       Schema for those files (the build fails on a missing or mistyped field)
│   ├── layouts/
│   │   ├── BaseLayout.astro        <head>, stylesheets, analytics and scripts shared by every page
│   │   └── CaseStudyLayout.astro   Case study shell rendered from the project's YAML
│   ├── lib/caseStudies.ts      Helpers for reading the collection (URLs, grid cards)
│   ├── components/
│   │   ├── Navbar.astro, Footer.astro   Rendered into every page at build time
│   │   ├── SiteScripts.astro            Picks which scripts a page loads
│   │   └── scripts/                     One tiny component per script bundle
│   ├── scripts/                script.js (site), custom.js, widget.js, case-study.js, portfolio.js (grid)
│   │   └── vendor/             npm libraries, exposed on window for the site and inline scripts
│   └── styles/                 style.css (site), widget.css (music widget), webflow.css (base styles)
├── public/                     Copied to the site as-is, served from "/"
│   ├── assets/                 images/, videos/, audio/, fonts/, icons/, pdf/, webflow/
│   ├── data/                   journal.json, library-*.json
│   └── sw.js, manifest.json, robots.txt, sitemap.xml, .htaccess, favicon.ico, ...
├── docs/                       DESIGN-SYSTEM.md, vo-scripts/, notes/
├── _archive/legacy/            Unused files kept for reference (not deployed)
├── _raw/                       Full-size source exports, git-ignored, never deployed
├── .github/workflows/deploy.yml   Builds and publishes to the `deploy` branch
├── astro.config.mjs, package.json, vercel.json
```

Asset paths are always absolute from the site root (`/assets/...`, `/data/...`), whatever
folder the page is in.

### Choosing scripts and styles for a page
Each page passes what it needs to `BaseLayout`:

```astro
<BaseLayout
    styles={["swiper", "widget"]}
    scripts={["swiper", "draggable", "custom", "widget", "caseStudy"]}
>
```

`scripts` options: `swiper`, `draggable`, `three`, `custom`, `widget`, `caseStudy`, `portfolio`.
GSAP, ScrollTrigger, Lenis and `script.js` are always included. A page only downloads what it
lists; Three.js (the largest library) is only on the homepage.

### Images
Use plain `<img src="/assets/...">`. After each build, `integrations/responsive-images.mjs`
gives every JPEG/PNG/WebP that is at least 800px wide a `srcset` of WebP copies (640 to
3200px, in `/_img/`), so phones download a screen-sized file. The original stays as `src`
and as the largest candidate, and resized files are cached in `.cache/images/`.

- Without a `sizes` attribute, `sizes="100vw"` is assumed. If an image is drawn wider than
  the screen (for example `object-fit: cover` in a tall box), give it a `sizes` that says
  so, or the browser may pick a file that is too small. Case study heroes and portfolio
  cards get theirs computed automatically.
- Add `data-no-srcset` to an image whose `src` a script changes (a `srcset` always wins
  over `src`), like the before/after color-grading sliders.
- Export photos at the largest size they are ever shown; there is no need to export
  smaller copies by hand.

Page-specific `<style>` and `<script>` blocks keep `is:inline`, so Astro leaves them exactly as
written. In page text, write `&#123;` and `&#125;` for literal curly braces: Astro reads `{ }`
as code.

## Deployment
The live site is on Hostinger. Hostinger does not run the build, so GitHub Actions does it
(`.github/workflows/deploy.yml`) on every push to `main`, then uploads `dist/` with `lftp`
over FTPS. Media files are uploaded only when their size changed; html, js, css, json and
other small text files are re-sent every time. Nothing on the server is deleted, so remove
retired files by hand in the Hostinger File Manager.

Hostinger's FTP certificate is issued for `*.hstgr.io`, which does not match the server's
address, so the workflow verifies the certificate but skips the hostname check.

One-time setup:

1. In Hostinger hPanel, turn off Git auto-deployment for the site (delete the Hostinger
   webhook in GitHub > Settings > Webhooks), otherwise a push makes Hostinger overwrite the
   built site with the raw source.
2. In hPanel > Files > FTP Accounts, note the FTP host, username and password.
3. In GitHub > Settings > Secrets and variables > Actions, add the secrets `FTP_SERVER`,
   `FTP_USERNAME` and `FTP_PASSWORD`. The site's FTP account opens inside `public_html`,
   so the workflow uploads to the FTP root. For an account that opens one level higher,
   add a variable `FTP_SERVER_DIR` = `public_html`.
4. Run the workflow once from the Actions tab (Build and deploy > Run workflow) to check.

`vercel.json` is kept in sync for Vercel, which builds Astro by itself (turn on Git LFS in
the Vercel project settings).

## Large files (Git LFS)
Videos, audio, PDFs and HEIC photos (`*.mp4 *.webm *.mov *.m4v *.mp3 *.wav *.pdf *.heic`, see
`.gitattributes`) are stored with [Git LFS](https://git-lfs.com): the repository keeps small
pointers and the files themselves live on GitHub's LFS storage. Install Git LFS once
(`git lfs install`); after that, clone, commit and push work as usual and new files of those
types go to LFS automatically.

## Projects and case studies
Every project is one file in `src/content/case-studies/<slug>.yaml`. It holds:

- `card`: what the portfolio grid shows (title, badges, description, image). `listed` shows
  the card, `linked` makes it open the case study.
- `page` (only for projects with a case study): accent color, hero (title, tagline,
  Industry/Year/Role/Timeframe, image), the sections listed in the sticky dot navigation,
  the "Next Project" link, and SEO (title, description, share image, preloads, schema.org data).

The case study's own sections (overview, approach, outputs, ...) are in
`src/pages/portfolio/<year>/<slug>.astro`, wrapped in `CaseStudyLayout`, which renders
everything above from the YAML. To change a title, badge, description or the hero, edit
the YAML; the grid, the page and its search metadata all update together.

### Adding a case study
1. Copy `src/content/case-studies/_template.yaml` to `src/content/case-studies/<slug>.yaml`
   and replace the `[[...]]` placeholders.
2. Copy `src/pages/portfolio/_template-case-study.astro` to `src/pages/portfolio/<year>/<slug>.astro`,
   set `slug="<slug>"`, and fill in its sections.
3. Put its images and videos under `public/assets/images/project/<slug>/` and
   `public/assets/videos/project/<slug>/`, and reference them as `/assets/...`.
4. Add its URL to `public/sitemap.xml`.

A project with only a card (no page yet) just leaves out `page` and sets `linked: false`.

### Redirects
Old flat URLs (`/portfolio/<slug>`) are 301-redirected to the year URLs in `public/.htaccess` and `vercel.json`. Keep those when renaming or moving a page again.

---
*Designed and developed to reflect cinematic pacing and thoughtful visual execution.*

&copy; 2025 M. Dimas K. G.
