/**
 * kycAssessmentEngine.ts — Core Orchestration Logic
 *
 * DESIGN DECISIONS:
 * - This is the BRAIN of the module. It orchestrates:
 *   1. Fetching documents from DB
 *   2. Processing each document through AI vision
 *   3. Analyzing bank statements
 *   4. Checking social presence
 *   5. Computing the composite score
 *   6. Routing the decision (approve / review / decline)
 *   7. Updating documentUploads statuses
 *   8. Sending notification emails
 *
 * - triggerKycAssessment() is the ONLY exported function that the main
 *   codebase calls. It's fire-and-forget: creates the assessment record
 *   synchronously, then runs the pipeline asynchronously.
 *
 * - If any step fails, the whole assessment is marked 'failed' and the
 *   user falls into manual review — safe default, no user-facing crash.
 *
 * - Processing runs in parallel where possible:
 *   → All document extractions run concurrently (Promise.all)
 *   → Social presence check runs in parallel with document processing
 *   → Only scoring is sequential (needs all data first)
 */

import * as kycStorage from './kycStorage';
import {
  processDocument,
  processBankStatement,
  type DocumentAnalysis,
  type BankStatementData,
} from './kycDocumentProcessor';
import { analyzeBankHealth } from './kycBankStatementAnalyzer';
import { checkSocialPresence } from './kycSocialPresence';
import { computeCompositeScore } from './kycScoring';
import { notifyCustomer } from './kycNotifier';

// ---------------------------------------------------------------------------
// The one function the main codebase calls
// ---------------------------------------------------------------------------

/**
 * Trigger a KYC assessment for a user.
 *
 * Called from:
 *   - server/registration.ts (after Step 3 completes)
 *   - server/routes.ts (after POST /api/documents/upload)
 *
 * This function is NON-BLOCKING. It creates the assessment record
 * immediately, then runs the full pipeline in the background.
 * If anything fails, the user falls into manual review.
 */
export async function triggerKycAssessment(userId: number): Promise<void> {
  console.log(`[KYC] Assessment triggered for user ${userId}`);

  // 1. Create the assessment record (status = 'processing')
  const assessment = await kycStorage.createAssessment(userId);
  console.log(`[KYC] Assessment ${assessment.id} created for user ${userId}`);

  // 2. Run the full pipeline asynchronously
  runAssessment(userId, assessment.id).catch(async (err) => {
    console.error(`[KYC] Assessment ${assessment.id} failed:`, err);

    // Mark assessment as failed
    await kycStorage.markFailed(assessment.id, (err as Error).message);

    // Safe default: flag for manual review
    await kycStorage.flagForManualReview(
      userId,
      `Automated assessment failed: ${(err as Error).message}`,
    );
  });
}

// ---------------------------------------------------------------------------
// The full assessment pipeline
// ---------------------------------------------------------------------------

async function runAssessment(
  userId: number,
  assessmentId: number,
): Promise<void> {
  // ── Step 1: Gather inputs ────────────────────────────────────
  const [documents, userInfo] = await Promise.all([
    kycStorage.getUserDocuments(userId),
    kycStorage.getUserInfo(userId),
  ]);

  if (!documents.length) {
    throw new Error('No documents found for user');
  }

  const customerName = userInfo?.name ?? 'Customer';
  const customerEmail = userInfo?.email ?? '';

  console.log(
    `[KYC] Processing ${documents.length} documents for user ${userId}`,
  );

  // ── Step 2: Process all documents in parallel ────────────────
  // Separate bank statements (need special processing) from other docs
  const bankStatements = documents.filter(
    (d) => d.documentType === 'bank_statement',
  );
  const otherDocuments = documents.filter(
    (d) => d.documentType !== 'bank_statement',
  );

  // Extract business name from trade license (needed for social search)
  // We kick off all processing concurrently
  const [documentAnalyses, bankStatementData] = await Promise.all([
    // Process ID cards, trade license, VAT cert, passport
    Promise.all(
      otherDocuments.map((doc) =>
        processDocument(doc.filePath, doc.documentType),
      ),
    ),
    // Process bank statement(s) — use the first one if multiple
    bankStatements.length > 0
      ? processBankStatement(bankStatements[0].filePath)
      : Promise.resolve(null),
  ]);

  // ── Step 3: Extract business/owner names for social search ───
  const tradeLicense = documentAnalyses.find(
    (d) => d.documentType === 'trade_license',
  );
  const idCard = documentAnalyses.find(
    (d) => d.documentType === 'id_card_front',
  );

  const businessName =
    tradeLicense?.companyName ?? userInfo?.businessName ?? bankStatementData?.accountHolderName ?? 'Unknown';
  const ownerName =
    idCard?.holderName ?? tradeLicense?.holderName ?? customerName;

  // ── Step 4: Social presence check (can run after we have names) ──
  const socialPresence = await checkSocialPresence(businessName, ownerName);

  // ── Step 5: Compute scores ───────────────────────────────────
  const bankHealth = analyzeBankHealth(bankStatementData);

  const scoringResult = computeCompositeScore({
    documentAnalyses,
    bankHealth,
    socialPresence,
  });

  console.log(
    `[KYC] User ${userId}: Score ${scoringResult.overallScore}, Recommendation: ${scoringResult.recommendation}`,
  );

  // ── Step 6: Save assessment result ───────────────────────────
  await kycStorage.completeAssessment(assessmentId, {
    overallScore: scoringResult.overallScore,
    recommendation: scoringResult.recommendation,
    documentValidityScore: scoringResult.documentValidityScore,
    businessHealthScore: scoringResult.businessHealthScore,
    socialPresenceScore: scoringResult.socialPresenceScore,
    documentExpiryResults: documentAnalyses.reduce(
      (acc, d) => {
        acc[d.documentType] = d.status;
        return acc;
      },
      {} as Record<string, string>,
    ),
    bankStatementAnalysis: {
      avgMonthlyBalance: bankHealth.avgMonthlyBalance,
      trend: bankHealth.trend,
      redFlags: bankHealth.redFlags,
      currency: bankHealth.currency,
    },
    socialMediaFindings: {
      website: socialPresence.website,
      linkedin: socialPresence.linkedin,
      instagram: socialPresence.instagram,
      googleBusiness: socialPresence.googleBusiness,
      sources: socialPresence.sources,
    },
    businessName,
    ownerName,
    riskFlags: scoringResult.riskFlags,
  });

  // ── Step 7: Apply decision to documentUploads ────────────────
  await applyDecision(userId, scoringResult, customerName, customerEmail);
}

// ---------------------------------------------------------------------------
// Apply the scoring decision to the existing documentUploads table
// ---------------------------------------------------------------------------

async function applyDecision(
  userId: number,
  scoring: ReturnType<typeof computeCompositeScore>,
  customerName: string,
  customerEmail: string,
): Promise<void> {
  switch (scoring.recommendation) {
    case 'auto_approve': {
      // Set all required documents to 'approved'
      await kycStorage.updateDocumentStatuses(userId, 'approved', {
        adminNotes: scoring.adminSummary,
      });

      // Mark user as verified
      await kycStorage.setUserVerified(userId);

      console.log(`[KYC] User ${userId}: AUTO-APPROVED (score: ${scoring.overallScore})`);
      break;
    }

    case 'manual_review': {
      // Documents stay 'pending' — just add the AI analysis notes
      await kycStorage.setDocumentAdminNotes(userId, scoring.adminSummary);

      console.log(`[KYC] User ${userId}: FLAGGED FOR MANUAL REVIEW (score: ${scoring.overallScore})`);
      break;
    }

    case 'auto_decline': {
      // Build a customer-facing rejection reason (not the full admin summary)
      const customerReason = buildCustomerRejectionReason(scoring.riskFlags);

      await kycStorage.updateDocumentStatuses(userId, 'rejected', {
        rejectionReason: customerReason,
        adminNotes: scoring.adminSummary,
      });

      console.log(`[KYC] User ${userId}: AUTO-DECLINED (score: ${scoring.overallScore})`);
      break;
    }
  }

  // ── Step 8: Send notification email ──────────────────────────
  if (customerEmail) {
    await notifyCustomer({
      to: customerEmail,
      customerName,
      recommendation: scoring.recommendation,
      score: scoring.overallScore,
      rejectionReason:
        scoring.recommendation === 'auto_decline'
          ? buildCustomerRejectionReason(scoring.riskFlags)
          : undefined,
    });
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Build a customer-facing rejection reason from risk flags.
 * We don't expose internal scoring details — just actionable reasons.
 */
function buildCustomerRejectionReason(riskFlags: string[]): string {
  const customerFriendlyFlags = riskFlags
    .filter(
      (flag) =>
        !flag.startsWith('HARD DECLINE') && // Internal label
        !flag.includes('Processing error'), // Technical error
    )
    .map((flag) => `• ${flag}`);

  if (customerFriendlyFlags.length === 0) {
    return 'Your documents did not meet our verification requirements. Please re-upload updated documents or contact us for assistance.';
  }

  return [
    'Your verification was unsuccessful for the following reasons:',
    '',
    ...customerFriendlyFlags,
    '',
    'Please re-upload corrected documents or contact us if you believe this is an error.',
  ].join('\n');
}
