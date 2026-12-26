import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One YAML file per project in src/content/case-studies/<slug>.yaml. The file name is the
// slug, and the case study page lives at src/pages/portfolio/<year>/<slug>.astro.
// Files starting with "_" (the template) are skipped.

const image = z.object({
    src: z.string(),
    position: z.string().optional(),
});

/** What the portfolio grid card shows. Read by src/scripts/portfolio.js. */
const card = z.object({
    title: z.string(),
    category: z.string(),
    industry: z.string(),
    roles: z.array(z.string()),
    clientName: z.string(),
    description: z.string(),
    brandInfo: z.string(),
    image: z.string(),
    /** CSS object-position for the card crop, e.g. "center 30%". */
    imagePosition: z.string().optional(),
    /** Several frames the card cross-fades through; `image` is the first and the fallback. */
    images: z.array(image).optional(),
    /** Still in progress: the card shows a lock and sorts last. */
    ongoing: z.boolean().optional(),
    /** An ongoing project whose card can still be opened. */
    openable: z.boolean().optional(),
});

const section = z.object({
    /** id of the <section> on the page, e.g. "overview". */
    id: z.string(),
    /** Label in the sticky dot navigation. */
    label: z.string(),
    /** Keep the entry but leave it out of the navigation (section not published yet). */
    hidden: z.boolean().optional(),
});

/** Everything the case study page renders from data; the page's own sections stay in its .astro file. */
const page = z.object({
    /** --page-accent color for the page. */
    accent: z.string(),
    hero: z.object({
        title: z.string(),
        tagline: z.string(),
        /** Rows of the hero's Industry / Year / Role / Timeframe list; each value line is one row of text. */
        meta: z.array(z.object({ label: z.string(), value: z.array(z.string()) })),
        image: z.object({
            src: z.string(),
            alt: z.string(),
            /** Inline style on the hero <img>, e.g. a scale to crop out a frame's margins. */
            style: z.string().optional(),
            /** File name shown as a placeholder until the image is delivered. */
            placeholderFile: z.string().optional(),
        }),
        /** Optional muted autoplay loop over the hero image; the image stays as poster and LCP. */
        video: z.string().optional(),
        /** CSS object-position for the hero video, e.g. "20% 50%" to keep its subject in the mobile 4:5 crop. */
        videoPosition: z.string().optional(),
    }),
    /** The preloader waits for the hero image to load before revealing the page. */
    waitForHeroImage: z.boolean().optional(),
    sections: z.array(section),
    /** aria-label of the sticky navigation; defaults to "Portfolio Navigation". */
    sectionsLabel: z.string().optional(),
    /** Slug of the case study the "Next Project" link points to, or an explicit link. */
    next: z.union([z.string(), z.object({ href: z.string(), title: z.string() })]),
    /** Overrides the linked project's card title in the "Next Project" link. */
    nextTitle: z.string().optional(),
    /** Overrides the "Next Project" label. */
    nextLabel: z.string().optional(),
    seo: z.object({
        /** <title> */
        title: z.string(),
        description: z.string(),
        /** Open Graph / Twitter title. */
        ogTitle: z.string(),
        /** Open Graph / Twitter description; defaults to `description`. */
        ogDescription: z.string().optional(),
        /** Site-relative path of the share image. */
        ogImage: z.string(),
        /** Keep the page out of search results (unfinished case studies). */
        noindex: z.boolean().optional(),
        /** Assets to fetch early: the hero image, a showreel video, ... */
        preload: z.array(z.object({ as: z.string(), href: z.string(), type: z.string().optional() })).optional(),
        /** Last breadcrumb name; defaults to the card title. */
        breadcrumbName: z.string().optional(),
        /** schema.org CreativeWork for the page, emitted as JSON-LD as written. */
        schema: z.record(z.string(), z.unknown()),
    }),
});

const caseStudies = defineCollection({
    loader: glob({ pattern: ['*.yaml', '!_*.yaml'], base: './src/content/case-studies' }),
    schema: z.object({
        /** Tie-break when sorting the grid within a year: higher = added later. */
        id: z.number(),
        year: z.string(),
        /** Show a card on /portfolio. */
        listed: z.boolean(),
        /** The card links to the case study page (needs `page` and the .astro file). */
        linked: z.boolean(),
        card,
        /** Omitted for projects that only have a portfolio card. */
        page: page.optional(),
    }),
});

export const collections = { caseStudies };
