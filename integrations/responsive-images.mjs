// Responsive images, added after the build so pages keep plain <img src="/assets/...">.
//
// For every local JPEG/PNG/WebP <img> in the built HTML, this writes smaller WebP copies
// to dist/_img/ and adds srcset + sizes, so phones download a file sized for their screen
// instead of the full-size original (which stays as the largest candidate and as src).
// It does the same for <link rel="preload" as="image"> pointing at one of those images,
// and for the portfolio grid's card images (the JSON in #projects-data).
//
// Opt an image out with data-no-srcset (needed when a script swaps its src, because a
// srcset always wins over src). Resized files are cached in .cache/images/ by content
// hash, so only new or changed images cost time on the next build.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

/** Candidate widths. Phones at 2-3x pick 960 or 1280, desktops 1920, retina desktops 2560-3200. */
const WIDTHS = [640, 960, 1280, 1920, 2560, 3200];
/** Images narrower than this are left alone: resizing them saves almost nothing. */
const MIN_WIDTH = 800;
const QUALITY = 78;
const OUT_DIR = '_img';
const CACHE_DIR = '.cache/images';

const IMG_TAG = /<img\b[^>]*>/gi;
const PRELOAD_TAG = /<link\b[^>]*\brel="preload"[^>]*>/gi;
const LOCAL_RASTER = /^\/assets\/[^"?#]+\.(?:jpe?g|png|webp)$/i;

const getAttr = (tag, name) => {
    const m = tag.match(new RegExp(`\\s${name}="([^"]*)"`, 'i'));
    return m ? m[1] : null;
};
const hasAttr = (tag, name) => new RegExp(`\\s${name}(=|\\s|>|/)`, 'i').test(tag);
const addAttrs = (tag, attrs) => tag.replace(/\s*\/?>$/, (end) => `${attrs}${end.includes('/') ? ' />' : '>'}`);
const decodeUrl = (src) => src.replace(/&amp;/g, '&');

async function walk(dir, out = []) {
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) await walk(full, out);
        else if (entry.name.endsWith('.html')) out.push(full);
    }
    return out;
}

async function mapLimit(items, limit, fn) {
    const queue = [...items];
    await Promise.all(Array.from({ length: limit }, async () => {
        while (queue.length) await fn(queue.shift());
    }));
}

export default function responsiveImages() {
    return {
        name: 'mdkg-responsive-images',
        hooks: {
            'astro:build:done': async ({ dir, logger }) => {
                const distDir = fileURLToPath(dir);
                const projectRoot = process.cwd();
                const cacheDir = path.join(projectRoot, CACHE_DIR);
                const outDir = path.join(distDir, OUT_DIR);
                await fs.mkdir(cacheDir, { recursive: true });
                await fs.mkdir(outDir, { recursive: true });

                const htmlFiles = await walk(distDir);
                const pages = await Promise.all(htmlFiles.map(async (file) => ({ file, html: await fs.readFile(file, 'utf8') })));

                // 1. Collect every image that should get a srcset.
                const sources = new Set();
                for (const { html } of pages) {
                    for (const tag of html.match(IMG_TAG) || []) {
                        const src = getAttr(tag, 'src');
                        if (src && LOCAL_RASTER.test(src) && !hasAttr(tag, 'srcset') && !hasAttr(tag, 'data-no-srcset')) sources.add(decodeUrl(src));
                    }
                    const cards = html.match(/<script[^>]*id="projects-data"[^>]*>([\s\S]*?)<\/script>/);
                    if (cards) for (const card of JSON.parse(cards[1])) if (LOCAL_RASTER.test(card.image) && !card.srcset) sources.add(card.image);
                }

                // 2. Resize each one (cached by content hash) and build its srcset.
                const srcsets = new Map();
                const aspects = new Map();
                let generated = 0;
                let cached = 0;
                await mapLimit([...sources], Math.max(2, os.cpus().length - 1), async (src) => {
                    const file = path.join(distDir, decodeURIComponent(src));
                    if (!existsSync(file)) return; // missing asset: leave the tag as it is
                    const buffer = await fs.readFile(file);
                    const meta = await sharp(buffer).metadata();
                    const width = meta.autoOrient?.width ?? meta.width;
                    if (!width || width < MIN_WIDTH) return;
                    aspects.set(src, width / (meta.autoOrient?.height ?? meta.height));

                    const hash = crypto.createHash('sha1').update(buffer).digest('hex').slice(0, 10);
                    const base = path.basename(src).replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '-');
                    const candidates = [];
                    for (const w of WIDTHS.filter((w) => w <= width * 0.9)) {
                        const name = `${base}-${hash}-${w}.webp`;
                        const cachedFile = path.join(cacheDir, name);
                        if (existsSync(cachedFile)) cached++;
                        else {
                            await sharp(buffer).rotate().resize({ width: w }).webp({ quality: QUALITY, effort: 5 }).toFile(cachedFile);
                            generated++;
                        }
                        await fs.copyFile(cachedFile, path.join(outDir, name));
                        candidates.push(`/${OUT_DIR}/${name} ${w}w`);
                    }
                    if (!candidates.length) return;
                    // as written in the page (already URL-safe), minus the characters srcset can't hold
                    candidates.push(`${src.replace(/ /g, '%20').replace(/,/g, '%2C')} ${width}w`);
                    srcsets.set(src, candidates.join(', '));
                });

                // 3. Rewrite the pages.
                let tagsChanged = 0;
                await Promise.all(pages.map(async ({ file, html }) => {
                    let changed = false;
                    const chosen = new Map(); // src -> sizes, for the preload links
                    html = html.replace(IMG_TAG, (tag) => {
                        const src = getAttr(tag, 'src');
                        const srcset = src && srcsets.get(decodeUrl(src));
                        if (!srcset || hasAttr(tag, 'srcset') || hasAttr(tag, 'data-no-srcset')) return tag;
                        // Without measured layout widths, the viewport width is the safe upper
                        // bound: never blurry, and phones still get a phone-sized file.
                        const sizes = getAttr(tag, 'sizes') ?? '100vw';
                        chosen.set(decodeUrl(src), sizes);
                        changed = true;
                        tagsChanged++;
                        return addAttrs(tag, ` srcset="${srcset}"${hasAttr(tag, 'sizes') ? '' : ` sizes="${sizes}"`}`);
                    });
                    // Preload the same candidate the <img> will pick, not the original.
                    html = html.replace(PRELOAD_TAG, (tag) => {
                        const href = getAttr(tag, 'href');
                        if (getAttr(tag, 'as') !== 'image' || !href || hasAttr(tag, 'imagesrcset')) return tag;
                        const sizes = chosen.get(decodeUrl(href));
                        if (!sizes) return tag;
                        changed = true;
                        return addAttrs(tag, ` imagesrcset="${srcsets.get(decodeUrl(href))}" imagesizes="${sizes}"`);
                    });
                    html = html.replace(/(<script[^>]*id="projects-data"[^>]*>)([\s\S]*?)(<\/script>)/, (all, open, json, close) => {
                        const cards = JSON.parse(json);
                        let any = false;
                        for (const card of cards) {
                            const srcset = srcsets.get(card.image);
                            if (srcset && !card.srcset) {
                                card.srcset = srcset;
                                // Card images are object-fit: cover in a 4:3 box, so a wider photo
                                // is drawn wider than the card by (its aspect / 4:3).
                                const f = Math.max(1, aspects.get(card.image) / (4 / 3));
                                if (f > 1.02 && !card.sizes) card.sizes = `(max-width: 767px) ${Math.ceil(100 * f)}vw, (max-width: 991px) ${Math.ceil(95 * f)}vw, ${Math.ceil(940 * f)}px`;
                                any = true;
                            }
                        }
                        if (!any) return all;
                        changed = true;
                        return open + JSON.stringify(cards).replace(/</g, '\\u003c') + close;
                    });
                    if (changed) await fs.writeFile(file, html);
                }));

                logger.info(`${srcsets.size} images responsive (${tagsChanged} <img> tags), ${generated} files resized, ${cached} from cache`);
            },
        },
    };
}
