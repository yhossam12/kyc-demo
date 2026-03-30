/**
 * kycStorage.ts — Database operations for the KYC module
 *
 * Uses the existing `storage` singleton from ./storage.ts for all DB access.
 * Follows the same pattern as the rest of the codebase:
 *   - storage.db for direct Drizzle queries
 *   - storage.methodName() for existing operations
 */

import { eq, and, desc, gte, lte, sql, inArray } from "drizzle-orm";
import { storage } from "./storage";
import {
  documentUploads,
  users,
  kycAssessments,
  companyInformation,
  type KycAssessment,
  type DocumentUpload,
} from "@shared/schema";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DashboardFilters {
  scoreMin?: number;
  scoreMax?: number;
  recommendation?: string;
  status?: string;
  limit?: number;
  offset?: number;
}

// ---------------------------------------------------------------------------
// Assessment CRUD
// ---------------------------------------------------------------------------

export async function createAssessment(userId: number): Promise<KycAssessment> {
  const [assessment] = await storage.db
    .insert(kycAssessments)
    .values({
      userId,
      status: "processing",
      assessmentStartedAt: new Date(),
    })
    .returning();
  return assessment;
}

export async function completeAssessment(
  assessmentId: number,
  data: {
    overallScore: number;
    recommendation: string;
    documentValidityScore: number;
    businessHealthScore: number;
    socialPresenceScore: number;
    documentExpiryResults: Record<string, string>;
    bankStatementAnalysis: Record<string, unknown>;
    socialMediaFindings: Record<string, unknown>;
    businessName: string;
    ownerName: string;
    riskFlags: string[];
  }
): Promise<KycAssessment> {
  const [updated] = await storage.db
    .update(kycAssessments)
    .set({
      ...data,
      status: "completed",
      assessmentCompletedAt: new Date(),
    })
    .where(eq(kycAssessments.id, assessmentId))
    .returning();
  return updated;
}

export async function markFailed(
  assessmentId: number,
  errorMessage: string
): Promise<void> {
  await storage.db
    .update(kycAssessments)
    .set({
      status: "failed",
      riskFlags: [`Processing error: ${errorMessage}`],
      assessmentCompletedAt: new Date(),
    })
    .where(eq(kycAssessments.id, assessmentId));
}

export async function getLatestAssessment(
  userId: number
): Promise<KycAssessment | null> {
  const [assessment] = await storage.db
    .select()
    .from(kycAssessments)
    .where(eq(kycAssessments.userId, userId))
    .orderBy(desc(kycAssessments.createdAt))
    .limit(1);
  return assessment ?? null;
}

export async function getAssessmentById(
  assessmentId: number
): Promise<KycAssessment | null> {
  const [assessment] = await storage.db
    .select()
    .from(kycAssessments)
    .where(eq(kycAssessments.id, assessmentId))
    .limit(1);
  return assessment ?? null;
}

export async function getDashboardAssessments(
  filters: DashboardFilters
): Promise<{ assessments: KycAssessment[]; total: number }> {
  const conditions = [];

  if (filters.scoreMin !== undefined) {
    conditions.push(gte(kycAssessments.overallScore, filters.scoreMin));
  }
  if (filters.scoreMax !== undefined) {
    conditions.push(lte(kycAssessments.overallScore, filters.scoreMax));
  }
  if (filters.recommendation) {
    conditions.push(eq(kycAssessments.recommendation, filters.recommendation));
  }
  if (filters.status) {
    conditions.push(eq(kycAssessments.status, filters.status));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const [assessments, countResult] = await Promise.all([
    storage.db
      .select()
      .from(kycAssessments)
      .where(whereClause)
      .orderBy(desc(kycAssessments.createdAt))
      .limit(filters.limit ?? 20)
      .offset(filters.offset ?? 0),
    storage.db
      .select({ count: sql<number>`count(*)` })
      .from(kycAssessments)
      .where(whereClause),
  ]);

  return {
    assessments,
    total: Number(countResult[0]?.count ?? 0),
  };
}

// ---------------------------------------------------------------------------
// Admin Override
// ---------------------------------------------------------------------------

export async function applyAdminOverride(
  assessmentId: number,
  adminUserId: number,
  decision: "approve" | "reject",
  reason: string
): Promise<KycAssessment> {
  const [assessment] = await storage.db
    .update(kycAssessments)
    .set({
      adminOverride: true,
      adminOverrideBy: adminUserId,
      adminOverrideReason: reason,
      adminOverrideAt: new Date(),
    })
    .where(eq(kycAssessments.id, assessmentId))
    .returning();

  // Cascade to documentUploads
  const requiredDocTypes = ["id_card_front", "id_card_back", "trade_license"];

  if (decision === "approve") {
    await storage.db
      .update(documentUploads)
      .set({
        status: "approved",
        approvalDate: new Date(),
        actionBy: `admin-override-${adminUserId}`,
        adminNotes: `Admin override: ${reason}`,
      })
      .where(
        and(
          eq(documentUploads.userId, assessment.userId),
          inArray(documentUploads.documentType, requiredDocTypes)
        )
      );
  } else {
    await storage.db
      .update(documentUploads)
      .set({
        status: "rejected",
        rejectionReason: `Admin override: ${reason}`,
        actionBy: `admin-override-${adminUserId}`,
      })
      .where(
        and(
          eq(documentUploads.userId, assessment.userId),
          inArray(documentUploads.documentType, requiredDocTypes)
        )
      );
  }

  return assessment;
}

// ---------------------------------------------------------------------------
// Document Upload helpers
// ---------------------------------------------------------------------------

export async function getUserDocuments(
  userId: number
): Promise<DocumentUpload[]> {
  return storage.getDocumentsByUser(userId);
}

export async function updateDocumentStatuses(
  userId: number,
  status: "approved" | "rejected",
  options: {
    rejectionReason?: string;
    adminNotes?: string;
    documentTypes?: string[];
  } = {}
): Promise<void> {
  const requiredDocTypes =
    options.documentTypes ?? ["id_card_front", "id_card_back", "trade_license"];

  const updateData: Record<string, unknown> = {
    status,
    actionBy: "kyc-automation",
  };

  if (status === "approved") {
    updateData.approvalDate = new Date();
  }
  if (options.rejectionReason) {
    updateData.rejectionReason = options.rejectionReason;
  }
  if (options.adminNotes) {
    updateData.adminNotes = options.adminNotes;
  }

  await storage.db
    .update(documentUploads)
    .set(updateData)
    .where(
      and(
        eq(documentUploads.userId, userId),
        inArray(documentUploads.documentType, requiredDocTypes)
      )
    );
}

export async function setDocumentAdminNotes(
  userId: number,
  notes: string
): Promise<void> {
  await storage.db
    .update(documentUploads)
    .set({ adminNotes: notes })
    .where(eq(documentUploads.userId, userId));
}

export async function flagForManualReview(
  userId: number,
  reason: string
): Promise<void> {
  await setDocumentAdminNotes(
    userId,
    `[KYC Automation] Flagged for manual review: ${reason}`
  );
}

// ---------------------------------------------------------------------------
// User helpers
// ---------------------------------------------------------------------------

export async function setUserVerified(userId: number): Promise<void> {
  // Use the existing storage.verifyUser method
  await storage.verifyUser(userId);
}

export async function getUserInfo(
  userId: number
): Promise<{ name: string; email: string; businessName: string | null } | null> {
  const user = await storage.getUserById(userId);
  if (!user) return null;

  // Get business name from companyInformation table
  const companyInfo = await storage.getCompanyInformation(userId);

  return {
    name: user.name,
    email: user.email,
    businessName: companyInfo?.businessName ?? null,
  };
}
