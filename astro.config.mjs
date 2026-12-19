// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
    site: 'https://hellodimas.my.id',
    build: {
        // Same file layout the site has always had (about/index.html, portfolio/2026/x.html),
        // so .htaccess rewrites, vercel.json redirects and every existing URL keep working.
        format: 'preserve',
        // Keep stylesheets as cacheable files instead of inlining small ones into each page.
        inlineStylesheets: 'never',
    },
    // Whitespace between inline elements is part of the current layout; don't collapse it.
    compressHTML: false,
});
