/**
 * kycBankStatementAnalyzer.ts — Financial Health Assessment
 *
 * DESIGN DECISIONS:
 * - This is a PURE SCORING MODULE. It receives already-parsed bank data
 *   (from kycDocumentProcessor.processBankStatement) and returns a score.
 * - Separated from the document processor because scoring logic is
 *   business rules (easily tunable), while parsing is AI-dependent.
 * - All thresholds are clearly named constants at the top for easy tuning.
 * - Score is 0–100 matching the spec's scoring rubric.
 */

import type { BankStatementData } from './kycDocumentProcessor';

// ---------------------------------------------------------------------------
// Configurable thresholds (match spec Section 10)
// ---------------------------------------------------------------------------

const BALANCE_TIERS = [
  { min: 50_000, score: 100 },
  { min: 25_000, score: 80 },
  { min: 10_000, score: 60 },
  { min: 0, score: 40 },
] as const;

const PENALTY_NEGATIVE_BALANCE = -20;
const PENALTY_DECLINING_TREND = -15;
const SCORE_MISSING_STATEMENT = 50; // neutral — don't penalise heavily

// ---------------------------------------------------------------------------
// Main scoring function
// ---------------------------------------------------------------------------

export interface BankHealthResult {
  score: number; // 0–100
  avgMonthlyBalance: number;
  trend: 'positive' | 'flat' | 'negative';
  redFlags: string[];
  currency: string;
  details: string; // human-readable summary for admin notes
}

/**
 * Compute the business health score from bank statement data.
 */
export function analyzeBankHealth(
  data: BankStatementData | null,
): BankHealthResult {
  // If no statement data available, return neutral score
  if (!data || data.monthlyBalances.length === 0) {
    return {
      score: SCORE_MISSING_STATEMENT,
      avgMonthlyBalance: 0,
      trend: 'flat',
      redFlags: ['Bank statement could not be processed or was not provided'],
      currency: 'AED',
      details: 'Bank statement data unavailable — neutral score assigned.',
    };
  }

  // 1. Base score from average monthly balance
  let score = BALANCE_TIERS[BALANCE_TIERS.length - 1].score; // default lowest
  for (const tier of BALANCE_TIERS) {
    if (data.avgMonthlyBalance >= tier.min) {
      score = tier.score;
      break;
    }
  }

  // 2. Apply penalties
  const hasNegativeBalance = data.monthlyBalances.some(
    (m) => m.closingBalance < 0,
  );
  if (hasNegativeBalance) {
    score += PENALTY_NEGATIVE_BALANCE;
  }

  if (data.trend === 'negative') {
    score += PENALTY_DECLINING_TREND;
  }

  // Clamp to 0–100
  score = Math.max(0, Math.min(100, score));

  // 3. Build human-readable summary
  const details = [
    `Average monthly balance: ${data.currency} ${data.avgMonthlyBalance.toLocaleString()}`,
    `Cash flow trend: ${data.trend}`,
    `Months analysed: ${data.monthlyBalances.length}`,
    data.redFlags.length > 0
      ? `Red flags: ${data.redFlags.join('; ')}`
      : 'No red flags detected',
  ].join('\n');

  return {
    score,
    avgMonthlyBalance: data.avgMonthlyBalance,
    trend: data.trend,
    redFlags: data.redFlags,
    currency: data.currency,
    details,
  };
}
