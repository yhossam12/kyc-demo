/**
 * kycRoutes.ts — API Endpoints for the KYC Module
 *
 * Uses authenticateToken and requireAdmin from ./middleware (the actual auth system).
 * All routes are under /api/kyc — registered via app.use('/api/kyc', kycRoutes).
 */

import { Router, type Request, type Response } from "express";
import { triggerKycAssessment } from "./kycAssessmentEngine";
import * as kycStorage from "./kycStorage";
import { authenticateToken, requireAdmin, type AuthRequest } from "./middleware";

const router = Router();

// ---------------------------------------------------------------------------
// POST /api/kyc/assess/:userId — Admin manually trigger assessment
// ---------------------------------------------------------------------------

router.post(
  "/assess/:userId",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId, 10);
      if (isNaN(userId)) {
        return res.status(400).json({ error: "Invalid userId" });
      }

      await triggerKycAssessment(userId);

      const assessment = await kycStorage.getLatestAssessment(userId);
      res.json({
        assessmentId: assessment?.id,
        status: assessment?.status ?? "processing",
      });
    } catch (error) {
      console.error("[KYC Route] assess error:", error);
      res.status(500).json({ error: "Failed to start assessment" });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/kyc/status/:userId — Customer status polling
// ---------------------------------------------------------------------------

router.get(
  "/status/:userId",
  authenticateToken,
  async (req: Request, res: Response) => {
    try {
      const userId = parseInt(req.params.userId, 10);
      if (isNaN(userId)) {
        return res.status(400).json({ error: "Invalid userId" });
      }

      const authReq = req as AuthRequest;
      const isAdmin = authReq.user?.isAdmin;
      if (!isAdmin && authReq.user?.id !== userId) {
        return res.status(403).json({ error: "Access denied" });
      }

      const assessment = await kycStorage.getLatestAssessment(userId);

      if (!assessment) {
        return res.json({
          status: "not_started",
          message:
            "No assessment found. Documents may still be under manual review.",
        });
      }

      res.json({
        assessmentId: assessment.id,
        status: assessment.status,
        score: isAdmin ? assessment.overallScore : undefined,
        recommendation: assessment.recommendation,
        riskFlags: isAdmin ? assessment.riskFlags : undefined,
        documentResults: assessment.documentExpiryResults,
        adminOverride: assessment.adminOverride,
        createdAt: assessment.createdAt,
        completedAt: assessment.assessmentCompletedAt,
      });
    } catch (error) {
      console.error("[KYC Route] status error:", error);
      res.status(500).json({ error: "Failed to fetch status" });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/kyc/assessment/:assessmentId — Full admin detail
// ---------------------------------------------------------------------------

router.get(
  "/assessment/:assessmentId",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const assessmentId = parseInt(req.params.assessmentId, 10);
      if (isNaN(assessmentId)) {
        return res.status(400).json({ error: "Invalid assessmentId" });
      }

      const assessment = await kycStorage.getAssessmentById(assessmentId);

      if (!assessment) {
        return res.status(404).json({ error: "Assessment not found" });
      }

      res.json(assessment);
    } catch (error) {
      console.error("[KYC Route] assessment detail error:", error);
      res.status(500).json({ error: "Failed to fetch assessment" });
    }
  }
);

// ---------------------------------------------------------------------------
// POST /api/kyc/override/:assessmentId — Admin override
// ---------------------------------------------------------------------------

router.post(
  "/override/:assessmentId",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const assessmentId = parseInt(req.params.assessmentId, 10);
      if (isNaN(assessmentId)) {
        return res.status(400).json({ error: "Invalid assessmentId" });
      }

      const { decision, reason } = req.body as {
        decision?: string;
        reason?: string;
      };

      if (!decision || !["approve", "reject"].includes(decision)) {
        return res
          .status(400)
          .json({ error: 'Invalid decision. Must be "approve" or "reject".' });
      }

      if (!reason || reason.trim().length === 0) {
        return res
          .status(400)
          .json({ error: "Override reason is required." });
      }

      const authReq = req as AuthRequest;
      const adminUserId = authReq.user!.id;

      const updated = await kycStorage.applyAdminOverride(
        assessmentId,
        adminUserId,
        decision as "approve" | "reject",
        reason
      );

      res.json({ success: true, assessment: updated });
    } catch (error) {
      console.error("[KYC Route] override error:", error);
      res.status(500).json({ error: "Failed to apply override" });
    }
  }
);

// ---------------------------------------------------------------------------
// GET /api/kyc/dashboard — Admin dashboard (paginated list)
// ---------------------------------------------------------------------------

router.get(
  "/dashboard",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const filters: kycStorage.DashboardFilters = {
        scoreMin: req.query.scoreMin
          ? parseInt(req.query.scoreMin as string, 10)
          : undefined,
        scoreMax: req.query.scoreMax
          ? parseInt(req.query.scoreMax as string, 10)
          : undefined,
        recommendation: (req.query.recommendation as string) || undefined,
        status: (req.query.status as string) || undefined,
        limit: req.query.limit
          ? parseInt(req.query.limit as string, 10)
          : 20,
        offset: req.query.offset
          ? parseInt(req.query.offset as string, 10)
          : 0,
      };

      const result = await kycStorage.getDashboardAssessments(filters);
      res.json(result);
    } catch (error) {
      console.error("[KYC Route] dashboard error:", error);
      res.status(500).json({ error: "Failed to fetch dashboard data" });
    }
  }
);

export default router;
