/**
 * kycScoring.ts — Composite Score Calculation
 *
 * DESIGN DECISIONS:
 * - Pure functions, no side effects, no DB access.
 *   This makes it trivially testable — pass in data, get a score back.
 *
 * - Weights and thresholds read from env vars (with defaults).
 *   The CTO can adjust scoring without code changes:
 *     KYC_SCORE_THRESHOLD_AUTO_APPROVE=90
 *     KYC_SCORE_THRESHOLD_MANUAL_REVIEW=70
 *
 * - Implements "hard decline rules" from spec Section 10:
 *   → Any required document expired = auto-decline regardless of score
 *   → ID name ≠ trade license name = forced manual review minimum
 *
 * - Returns a ScoringResult with the overall score, recommendation,
 *   component breakdown, and risk flags for the admin panel.
 */

import type { DocumentAnalysis } from './kycDocumentProcessor';
import type { BankHealthResult } from './kycBankStatementAnalyzer';
import type { SocialPresenceResult } from './kycSocialPresence';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface ScoringResult {
  overallScore: number;
  recommendation: 'auto_approve' | 'manual_review' | 'auto_decline';
  documentValidityScore: number;
  businessHealthScore: number;
  socialPresenceScore: number;
  riskFlags: string[];
  adminSummary: string; // human-readable summary for admin notes
}

// ---------------------------------------------------------------------------
// Configuration (env-driven with sensible defaults from spec)
// ---------------------------------------------------------------------------

function getThreshold(envKey: string, fallback: number): number {
  const val = process.env[envKey];
  return val ? parseInt(val, 10) : fallback;
}

const WEIGHTS = {
  document: 0.35,
  business: 0.40,
  social: 0.25,
};

// ---------------------------------------------------------------------------
// Document Validity Score (0–100)
// ---------------------------------------------------------------------------

/**
 * Score documents based on expiry status.
 * Spec rules:
 *   All valid → 100
 *   One expiring within 30 days → −15
 *   One expired → −40
 *   Unreadable → −30
 */
export function scoreDocuments(
  documents: DocumentAnalysis[],
): { score: number; expiryResults: Record<string, string>; flags: string[] } {
  let score = 100;
  const expiryResults: Record<string, string> = {};
  const flags: string[] = [];

  const requiredTypes = ['id_card_front', 'id_card_back', 'trade_license'];
  const allDocTypes = documents.map((d) => d.documentType);

  // Check for missing required documents
  for (const reqType of requiredTypes) {
    if (!allDocTypes.includes(reqType)) {
      score -= 30;
      expiryResults[reqType] = 'missing';
      flags.push(`Required document missing: ${reqType}`);
    }
  }

  // Score each document that was processed
  for (const doc of documents) {
    switch (doc.status) {
      case 'valid':
        expiryResults[doc.documentType] = doc.expiryDate
          ? `Valid until ${doc.expiryDate}`
          : 'valid';
        break;

      case 'expiring_soon':
        score -= 15;
        expiryResults[doc.documentType] = `Expiring in ${doc.daysUntilExpiry} days`;
        flags.push(
          `${doc.documentType} expires in ${doc.daysUntilExpiry} days`,
        );
        break;

      case 'expired':
        score -= 40;
        expiryResults[doc.documentType] = 'EXPIRED';
        flags.push(
          `${doc.documentType} is expired (${doc.expiryDate})`,
        );
        break;

      case 'unreadable':
        score -= 30;
        expiryResults[doc.documentType] = 'unreadable';
        flags.push(`Could not read ${doc.documentType}`);
        break;
    }
  }

  return {
    score: Math.max(0, Math.min(100, score)),
    expiryResults,
    flags,
  };
}

// ---------------------------------------------------------------------------
// Hard decline / forced-review checks
// ---------------------------------------------------------------------------

interface HardRuleResult {
  forceDecline: boolean;
  forceManualReview: boolean;
  reasons: string[];
}

export function checkHardRules(documents: DocumentAnalysis[]): HardRuleResult {
  const result: HardRuleResult = {
    forceDecline: false,
    forceManualReview: false,
    reasons: [],
  };

  // Rule 1: Any required document expired → auto-decline
  const requiredTypes = ['id_card_front', 'id_card_back', 'trade_license'];
  for (const doc of documents) {
    if (requiredTypes.includes(doc.documentType) && doc.isExpired === true) {
      result.forceDecline = true;
      result.reasons.push(
        `HARD DECLINE: ${doc.documentType} is expired`,
      );
    }
  }

  // Rule 2: Name mismatch between ID and trade license → forced manual review
  const idDoc = documents.find(
    (d) => d.documentType === 'id_card_front' && d.holderName,
  );
  const tradeLicenseDoc = documents.find(
    (d) => d.documentType === 'trade_license' && d.holderName,
  );

  if (idDoc?.holderName && tradeLicenseDoc?.holderName) {
    const idName = idDoc.holderName.toLowerCase().trim();
    const licenseName = tradeLicenseDoc.holderName.toLowerCase().trim();

    // Simple name mismatch check — names don't need to be identical
    // (transliteration variations are common in Arabic names),
    // but they should share at least one significant word.
    const idWords = idName.split(/\s+/).filter((w) => w.length > 2);
    const licenseWords = licenseName.split(/\s+/).filter((w) => w.length > 2);
    const hasCommonWord = idWords.some((w) => licenseWords.includes(w));

    if (!hasCommonWord) {
      result.forceManualReview = true;
      result.reasons.push(
        `Name mismatch: ID card says "${idDoc.holderName}", trade license says "${tradeLicenseDoc.holderName}"`,
      );
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Composite Score Calculation
// ---------------------------------------------------------------------------

/**
 * Compute the final composite score and recommendation.
 *
 * Formula (from spec Section 10):
 *   overallScore = (documentValidityScore × 0.35)
 *                + (businessHealthScore × 0.40)
 *                + (socialPresenceScore × 0.25)
 *
 * Routing:
 *   ≥ 90 → auto_approve
 *   70–89 → manual_review
 *   < 70 → auto_decline
 *
 * Hard rules override the score-based routing:
 *   - forceDecline → auto_decline regardless of score
 *   - forceManualReview → at minimum manual_review
 */
export function computeCompositeScore(params: {
  documentAnalyses: DocumentAnalysis[];
  bankHealth: BankHealthResult;
  socialPresence: SocialPresenceResult;
}): ScoringResult {
  const { documentAnalyses, bankHealth, socialPresence } = params;

  // 1. Component scores
  const docResult = scoreDocuments(documentAnalyses);
  const documentValidityScore = docResult.score;
  const businessHealthScore = bankHealth.score;
  const socialPresenceScore = socialPresence.score;

  // 2. Weighted composite
  const rawScore = Math.round(
    documentValidityScore * WEIGHTS.document +
      businessHealthScore * WEIGHTS.business +
      socialPresenceScore * WEIGHTS.social,
  );
  const overallScore = Math.max(0, Math.min(100, rawScore));

  // 3. Score-based recommendation
  const autoApproveThreshold = getThreshold(
    'KYC_SCORE_THRESHOLD_AUTO_APPROVE',
    90,
  );
  const manualReviewThreshold = getThreshold(
    'KYC_SCORE_THRESHOLD_MANUAL_REVIEW',
    70,
  );

  let recommendation: ScoringResult['recommendation'];
  if (overallScore >= autoApproveThreshold) {
    recommendation = 'auto_approve';
  } else if (overallScore >= manualReviewThreshold) {
    recommendation = 'manual_review';
  } else {
    recommendation = 'auto_decline';
  }

  // 4. Hard rules override
  const hardRules = checkHardRules(documentAnalyses);
  const allFlags = [
    ...docResult.flags,
    ...bankHealth.redFlags,
    ...hardRules.reasons,
  ];

  if (hardRules.forceDecline) {
    recommendation = 'auto_decline';
  } else if (
    hardRules.forceManualReview &&
    recommendation === 'auto_approve'
  ) {
    recommendation = 'manual_review';
  }

  // Add social presence flags
  if (socialPresenceScore <= 20) {
    allFlags.push('No online presence found for this business');
  }

  // 5. Build admin summary
  const adminSummary = [
    `=== KYC ASSESSMENT SUMMARY ===`,
    `Overall Score: ${overallScore}/100 → ${recommendation.replace('_', ' ').toUpperCase()}`,
    '',
    `📄 Document Validity: ${documentValidityScore}/100`,
    ...Object.entries(docResult.expiryResults).map(
      ([type, status]) => `   ${type}: ${status}`,
    ),
    '',
    `🏦 Business Health: ${businessHealthScore}/100`,
    bankHealth.details,
    '',
    `🌐 Social Presence: ${socialPresenceScore}/100`,
    socialPresence.details,
    '',
    allFlags.length > 0
      ? `⚠️ Risk Flags:\n${allFlags.map((f) => `   • ${f}`).join('\n')}`
      : '✅ No risk flags',
  ].join('\n');

  return {
    overallScore,
    recommendation,
    documentValidityScore,
    businessHealthScore,
    socialPresenceScore,
    riskFlags: allFlags,
    adminSummary,
  };
}
