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
│   │       ├── 2025/, 2026/    /portfolio/<year>/<slug>, one file per case study
│   │       └── _template-case-study.astro   Starting point for a new case study (not built: "_" prefix)
│   ├── layouts/BaseLayout.astro    <head>, stylesheets, analytics and scripts shared by every page
│   ├── components/
│   │   ├── Navbar.astro, Footer.astro   Rendered into every page at build time
│   │   ├── SiteScripts.astro            Picks which scripts a page loads
│   │   └── scripts/                     One tiny component per script bundle
│   ├── scripts/                script.js (site), custom.js, widget.js, case-study.js, portfolio.js (grid data)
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

Page-specific `<style>` and `<script>` blocks keep `is:inline`, so Astro leaves them exactly as
written. In page text, write `&#123;` and `&#125;` for literal curly braces: Astro reads `{ }`
as code.

## Deployment
The live site is on Hostinger, which deploys by pulling a Git branch. Hostinger does not run
the build, so it must pull the **built** site, not the source:

1. Push to `main`.
2. GitHub Actions (`.github/workflows/deploy.yml`) runs `npm run build` and commits `dist/`
   to the `deploy` branch.
3. Hostinger pulls `deploy` (hPanel: Websites > Advanced > Git, branch `deploy`).

`vercel.json` is kept in sync for Vercel, which builds Astro by itself.

## Adding a case study
1. Copy `src/pages/portfolio/_template-case-study.astro` to `src/pages/portfolio/<year>/<slug>.astro`
   and replace the `[[...]]` placeholders, including `[[YEAR]]`.
2. Add its card to `src/scripts/portfolio.js` (`year` and `link: "/portfolio/<year>/<slug>"`) and its URL to `public/sitemap.xml`.
3. Put its images and videos under `public/assets/images/project/<slug>/` and
   `public/assets/videos/project/<slug>/`, and reference them as `/assets/...`.
4. Old flat URLs (`/portfolio/<slug>`) are 301-redirected to the year URLs in `public/.htaccess` and `vercel.json`. Keep those when renaming or moving a page again.

---
*Designed and developed to reflect cinematic pacing and thoughtful visual execution.*

&copy; 2025 M. Dimas K. G.
