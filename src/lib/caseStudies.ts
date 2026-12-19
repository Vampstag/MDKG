import { getCollection, type CollectionEntry } from 'astro:content';

export type CaseStudy = CollectionEntry<'caseStudies'>;

/** Site-relative URL of a project's case study page. */
export const caseStudyPath = (entry: CaseStudy) => `/portfolio/${entry.data.year}/${entry.id}`;

/**
 * Card data for the portfolio grid, in the shape src/scripts/portfolio.js reads
 * (the same fields it used to hard-code). Order does not matter: the grid sorts itself.
 */
export async function getPortfolioCards() {
    const entries = await getCollection('caseStudies', (entry) => entry.data.listed);
    return entries.map((entry) => {
        const { id, year, linked, card } = entry.data;
        return {
            id,
            year,
            ...card,
            link: linked ? caseStudyPath(entry) : '',
        };
    });
}
