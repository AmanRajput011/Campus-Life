import { useEffect } from 'react';

export const SITE_URL = 'https://mycampuslife.ai.studio';
export const SITE_NAME = 'Campus Life';
export const SITE_TAGLINE = 'Study • Connect • Explore';
export const OFFICIAL_FOUNDER_NAME = 'Aman Rajput';
export const OFFICIAL_FOUNDER_CREDIT = 'Founder & Developer – Aman Rajput';
export const OFFICIAL_FOUNDER_COURSE = 'B.Tech CSE (AI/ML)';
export const OFFICIAL_FOUNDER_LINKEDIN = 'https://www.linkedin.com/in/aman-rajput-8956a7380';
export const OFFICIAL_FOUNDER_GITHUB = 'https://github.com/AmanRajput011';
export const OFFICIAL_INSTITUTION = 'Hindustan College of Science & Technology (HCST)';
export const OFFICIAL_LOCATION = 'Mathura, Uttar Pradesh, India';
export const OFFICIAL_OG_IMAGE = `${SITE_URL}/pwa-512x512.png`;

export const OFFICIAL_PERSON_ID = `${SITE_URL}/founder#person`;
export const OFFICIAL_ORG_ID = `${SITE_URL}/#organization`;
export const OFFICIAL_WEBSITE_ID = `${SITE_URL}/#website`;

export interface SeoMetadataOptions {
  title: string;
  description: string;
  canonicalPath: string;
  robots?: 'index, follow' | 'noindex, nofollow';
  ogType?: 'website' | 'profile';
  jsonLd?: Record<string, unknown> | null;
}

function upsertMeta(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href: string): void {
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', href);
}

const DYNAMIC_JSON_LD_ID = 'campus-page-jsonld';

/**
 * Updates document title, canonical URL, robots directive, OpenGraph/Twitter tags,
 * and optional page-specific Schema.org JSON-LD safely on route transitions.
 */
export function useSeoMetadata(options: SeoMetadataOptions): void {
  const {
    title,
    description,
    canonicalPath,
    robots = 'index, follow',
    ogType = 'website',
    jsonLd = null,
  } = options;

  const jsonLdString = jsonLd ? JSON.stringify(jsonLd) : '';

  useEffect(() => {
    const normalizedPath = canonicalPath.startsWith('/') ? canonicalPath : `/${canonicalPath}`;
    const canonicalUrl = `${SITE_URL}${normalizedPath === '/' ? '/' : normalizedPath}`;

    document.title = title;
    upsertMeta('name', 'description', description);
    upsertMeta('name', 'robots', robots);
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:site_name', SITE_NAME);
    upsertMeta('property', 'og:type', ogType);
    upsertMeta('property', 'og:title', title);
    upsertMeta('property', 'og:description', description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', OFFICIAL_OG_IMAGE);

    upsertMeta('name', 'twitter:card', 'summary_large_image');
    upsertMeta('name', 'twitter:title', title);
    upsertMeta('name', 'twitter:description', description);
    upsertMeta('name', 'twitter:image', OFFICIAL_OG_IMAGE);

    let script = document.getElementById(DYNAMIC_JSON_LD_ID) as HTMLScriptElement | null;
    if (jsonLdString) {
      if (!script) {
        script = document.createElement('script');
        script.type = 'application/ld+json';
        script.id = DYNAMIC_JSON_LD_ID;
        document.head.appendChild(script);
      }
      script.textContent = jsonLdString;
    } else if (script) {
      script.remove();
    }

    return () => {
      const existing = document.getElementById(DYNAMIC_JSON_LD_ID);
      if (existing && jsonLdString) {
        existing.remove();
      }
    };
  }, [title, description, canonicalPath, robots, ogType, jsonLdString]);
}

/**
 * Ensures authenticated student dashboards, profile screens, and admin routes
 * are explicitly excluded from search engine indexing.
 */
export function useNoIndexMeta(): void {
  useEffect(() => {
    const prev = document.querySelector('meta[name="robots"]')?.getAttribute('content') || 'index, follow';
    upsertMeta('name', 'robots', 'noindex, nofollow');
    return () => {
      upsertMeta('name', 'robots', prev);
    };
  }, []);
}
