/**
 * kycSocialPresence.ts — Online Presence Validation
 *
 * DESIGN DECISIONS:
 * - Uses SerpAPI (Google Search API) to find the business online.
 *   Why SerpAPI?
 *   → Avoids scraping & TOS violations
 *   → Single API for website, LinkedIn, Instagram, Google Business
 *   → Returns structured JSON with direct links
 *
 * - Searches for: company website, LinkedIn, Instagram, Google Business.
 *   Each presence adds to the score (spec Section 10).
 *
 * - Falls back gracefully: if the API fails or returns nothing,
 *   we assign a neutral score (20) — many legit B2B businesses
 *   have no social media. We don't punish them to zero.
 *
 * - The search combines business name + owner name + location
 *   for better disambiguation (common names like "Al Noor Trading").
 */

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface SocialPresenceResult {
  score: number; // 0–100
  website: string | null;
  linkedin: string | null;
  instagram: string | null;
  googleBusiness: boolean;
  sources: string[]; // URLs of evidence found
  details: string;   // human-readable summary for admin
}

// ---------------------------------------------------------------------------
// SerpAPI integration
// ---------------------------------------------------------------------------

interface SerpApiResult {
  title: string;
  link: string;
  snippet: string;
}

/**
 * Search Google via SerpAPI for a given query.
 * Returns the top organic results.
 */
async function searchGoogle(query: string): Promise<SerpApiResult[]> {
  const apiKey = process.env.KYC_SEARCH_API_KEY;
  if (!apiKey) {
    console.warn('[KYC] KYC_SEARCH_API_KEY not set — skipping social presence check');
    return [];
  }

  try {
    const params = new URLSearchParams({
      q: query,
      api_key: apiKey,
      engine: 'google',
      num: '10',
      gl: 'ae', // UAE-focused results
    });

    const response = await fetch(
      `https://serpapi.com/search.json?${params.toString()}`,
    );

    if (!response.ok) {
      console.error(`[KYC] SerpAPI returned ${response.status}`);
      return [];
    }

    const data = await response.json();
    return (data.organic_results ?? []).map((r: Record<string, string>) => ({
      title: r.title ?? '',
      link: r.link ?? '',
      snippet: r.snippet ?? '',
    }));
  } catch (error) {
    console.error('[KYC] SerpAPI search failed:', error);
    return [];
  }
}

// ---------------------------------------------------------------------------
// Presence detection helpers
// ---------------------------------------------------------------------------

function findWebsite(
  results: SerpApiResult[],
  businessName: string,
): string | null {
  // Look for a result that isn't a social media platform
  // and appears to be the company's own website.
  const socialDomains = [
    'linkedin.com',
    'instagram.com',
    'facebook.com',
    'twitter.com',
    'x.com',
    'youtube.com',
    'tiktok.com',
    'yelp.com',
    'tripadvisor.com',
  ];

  const nameWords = businessName.toLowerCase().split(/\s+/);

  for (const result of results) {
    const domain = new URL(result.link).hostname.toLowerCase();
    const isSocial = socialDomains.some((sd) => domain.includes(sd));
    if (isSocial) continue;

    // Check if the domain or title contains any word from the business name
    const matchesBusiness = nameWords.some(
      (word) =>
        word.length > 2 &&
        (domain.includes(word) ||
          result.title.toLowerCase().includes(word)),
    );

    if (matchesBusiness) {
      return result.link;
    }
  }
  return null;
}

function findLinkedIn(results: SerpApiResult[]): string | null {
  const match = results.find(
    (r) =>
      r.link.includes('linkedin.com/company') ||
      r.link.includes('linkedin.com/in/'),
  );
  return match?.link ?? null;
}

function findInstagram(results: SerpApiResult[]): string | null {
  const match = results.find((r) => r.link.includes('instagram.com'));
  return match?.link ?? null;
}

function detectGoogleBusiness(results: SerpApiResult[]): boolean {
  // Google Business listings typically show up with
  // specific patterns in search results
  return results.some(
    (r) =>
      r.link.includes('google.com/maps') ||
      r.link.includes('business.google.com') ||
      r.snippet.toLowerCase().includes('google business') ||
      r.snippet.toLowerCase().includes('directions') ||
      r.snippet.toLowerCase().includes('opening hours'),
  );
}

// ---------------------------------------------------------------------------
// Main function
// ---------------------------------------------------------------------------

/**
 * Check online presence for a business + owner combination.
 * Scoring matches spec Section 10:
 *   Website: +30, LinkedIn: +30, Google Business: +25, Instagram: +15
 *   Cap at 100. Zero presence = 20 (not 0).
 */
export async function checkSocialPresence(
  businessName: string,
  ownerName: string,
): Promise<SocialPresenceResult> {
  // Run two searches: one for the company, one for the owner
  const [companyResults, ownerResults] = await Promise.all([
    searchGoogle(`"${businessName}" UAE company`),
    searchGoogle(`"${ownerName}" ${businessName} UAE`),
  ]);

  // Merge results for broader coverage (deduplicate by link)
  const allResults = [...companyResults, ...ownerResults];
  const seen = new Set<string>();
  const uniqueResults = allResults.filter((r) => {
    if (seen.has(r.link)) return false;
    seen.add(r.link);
    return true;
  });

  // Detect each platform
  const website = findWebsite(uniqueResults, businessName);
  const linkedin = findLinkedIn(uniqueResults);
  const instagram = findInstagram(uniqueResults);
  const googleBusiness = detectGoogleBusiness(uniqueResults);

  // Compute score per spec
  let score = 0;
  const sources: string[] = [];

  if (website) {
    score += 30;
    sources.push(website);
  }
  if (linkedin) {
    score += 30;
    sources.push(linkedin);
  }
  if (googleBusiness) {
    score += 25;
  }
  if (instagram) {
    score += 15;
    sources.push(instagram);
  }

  // Cap at 100, floor at 20 (legit B2B businesses may have no web presence)
  score = Math.min(100, Math.max(20, score));

  // Human-readable summary
  const findings: string[] = [];
  findings.push(website ? `Website: ${website} ✅` : 'Website: Not found ⚠️');
  findings.push(linkedin ? `LinkedIn: ${linkedin} ✅` : 'LinkedIn: Not found ⚠️');
  findings.push(
    googleBusiness
      ? 'Google Business: Found ✅'
      : 'Google Business: Not found ⚠️',
  );
  findings.push(
    instagram ? `Instagram: ${instagram} ✅` : 'Instagram: Not found',
  );

  const details = [
    `Social Presence Score: ${score}/100`,
    `Business searched: "${businessName}"`,
    `Owner searched: "${ownerName}"`,
    '',
    ...findings,
  ].join('\n');

  return {
    score,
    website,
    linkedin,
    instagram,
    googleBusiness,
    sources,
    details,
  };
}
