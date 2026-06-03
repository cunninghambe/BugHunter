// Unit tests for SEO indexability gating — closes the spoonworks FP where
// seo_h1_missing_or_multiple (and other hygiene rules) fired on auth-gated
// /admin/* pages that search engines never index.

import { describe, it, expect } from 'vitest';
import { classifySeoCorpus, isSeoIndexable } from './seo.js';
import type { SeoPageInput } from './seo.js';

function makePage(overrides: Partial<SeoPageInput> = {}): SeoPageInput {
  return {
    pageRoute: '/',
    title: 'Home',
    metaDescription: 'desc',
    canonicalHref: null,
    h1Count: 1,
    metaRobots: null,
    ...overrides,
  };
}

const ORIGIN = 'http://localhost:3456';

describe('classifySeoCorpus — indexability gating', () => {
  it('does not emit seo_h1_missing_or_multiple for a non-indexable (auth-gated) page', () => {
    const dets = classifySeoCorpus({
      pages: [makePage({ pageRoute: '/admin/accounting/pl', h1Count: 2, indexable: false })],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.some(d => d.kind === 'seo_h1_missing_or_multiple')).toBe(false);
  });

  it('still emits seo_h1_missing_or_multiple for an indexable public page', () => {
    const dets = classifySeoCorpus({
      pages: [makePage({ pageRoute: '/products/x', h1Count: 2, indexable: true })],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.some(d => d.kind === 'seo_h1_missing_or_multiple')).toBe(true);
  });

  it('treats indexable:undefined as indexable (backward compatibility)', () => {
    const dets = classifySeoCorpus({
      pages: [makePage({ pageRoute: '/p', h1Count: 0 })],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.some(d => d.kind === 'seo_h1_missing_or_multiple')).toBe(true);
  });

  it('suppresses all per-page hygiene findings for a non-indexable page', () => {
    const dets = classifySeoCorpus({
      pages: [makePage({ pageRoute: '/admin/x', title: null, metaDescription: null, h1Count: 2, indexable: false })],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.length).toBe(0);
  });

  it('excludes a non-indexable page from the duplicate-title cross-check', () => {
    const dets = classifySeoCorpus({
      pages: [
        makePage({ pageRoute: '/', title: 'Healthy Spoon', indexable: true }),
        makePage({ pageRoute: '/admin/orders', title: 'Healthy Spoon', indexable: false }),
      ],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.some(d => d.kind === 'seo_title_duplicate_across_routes')).toBe(false);
  });

  it('still flags duplicate titles across two indexable public pages', () => {
    const dets = classifySeoCorpus({
      pages: [
        makePage({ pageRoute: '/', title: 'Healthy Spoon', indexable: true }),
        makePage({ pageRoute: '/contact', title: 'Healthy Spoon', indexable: true }),
      ],
      robotsTxt: null,
      origin: ORIGIN,
    });
    expect(dets.some(d => d.kind === 'seo_title_duplicate_across_routes')).toBe(true);
  });
});

describe('isSeoIndexable', () => {
  it('returns false when metaRobots declares noindex', () => {
    expect(isSeoIndexable({ anonStatus: 200, metaRobots: 'noindex, nofollow' })).toBe(false);
  });

  it('returns true for an anonymously-reachable 200 page with no noindex', () => {
    expect(isSeoIndexable({ anonStatus: 200, metaRobots: null })).toBe(true);
  });

  it('returns false when an anonymous request is redirected away (auth-gated)', () => {
    expect(isSeoIndexable({ anonStatus: 307, metaRobots: null })).toBe(false);
  });

  it('returns false for a non-2xx anonymous response', () => {
    expect(isSeoIndexable({ anonStatus: 404, metaRobots: null })).toBe(false);
  });

  it('defaults to indexable when the anon probe is unavailable (null status)', () => {
    expect(isSeoIndexable({ anonStatus: null, metaRobots: null })).toBe(true);
  });
});
