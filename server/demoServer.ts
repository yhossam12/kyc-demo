/**
 * demoServer.ts — Standalone KYC Demo Server
 *
 * Replaces the massive routes.ts from the full production app.
 * Only includes routes needed for the KYC demo:
 *   - Registration (3 steps + complete)
 *   - Auth (login)
 *   - KYC assessment endpoints
 *   - Admin document/user views
 *   - File serving from Object Storage
 */

import express, { type Request, type Response } from "express";
import path from "path";
import cors from "cors";
import bcrypt from "bcrypt";
import multer from "multer";
import { storage } from "./storage";
import {
  authenticateToken,
  requireAdmin,
  generateToken,
  type AuthRequest,
} from "./middleware";
import {
  registerStep1,
  registerStep2,
  registerStep3,
  completeRegistration,
} from "./registration";
import { login } from "./auth";
import kycRoutes from "./kycRoutes";
import { triggerKycAssessment } from "./kycAssessmentEngine";
import {
  getObjectBuffer,
  getContentType,
  uploadToObjectStorage,
} from "./objectStorage";
import { insertDocumentUploadSchema } from "@shared/schema";

const app = express();

// ---------------------------------------------------------------------------
// Middleware
// ---------------------------------------------------------------------------
app.use(cors());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(process.cwd(), "public")));

// ---------------------------------------------------------------------------
// Auth routes
// ---------------------------------------------------------------------------
app.post("/api/auth/login", login);
app.post("/api/auth/register-step1", registerStep1);
app.post("/api/auth/register-step2", registerStep2 as any);
app.post("/api/auth/register-step3", registerStep3 as any);
app.post("/api/auth/complete-registration", completeRegistration);

// ---------------------------------------------------------------------------
// KYC routes (all under /api/kyc)
// ---------------------------------------------------------------------------
app.use("/api/kyc", kycRoutes);

// ---------------------------------------------------------------------------
// Document upload (post-registration re-upload)
// ---------------------------------------------------------------------------
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = ["image/jpeg", "image/jpg", "image/png", "application/pdf"];
    cb(null, allowed.includes(file.mimetype));
  },
});

app.post(
  "/api/documents/upload",
  authenticateToken,
  upload.single("file"),
  async (req: Request, res: Response) => {
    try {
      const authReq = req as AuthRequest;
      const userId = authReq.user?.id;
      const { documentType } = req.body;
      const file = req.file;

      if (!userId) return res.status(401).json({ message: "Unauthorized" });
      if (!file) return res.status(400).json({ message: "No file uploaded" });
      if (!documentType)
        return res.status(400).json({ message: "Document type required" });

      const objectPath = await uploadToObjectStorage(file, "documents", userId);

      const documentData = {
        userId,
        documentType,
        filePath: objectPath,
        status: "pending",
      };

      const validatedData = insertDocumentUploadSchema.parse(documentData);
      const document = await storage.createDocumentUpload(validatedData);

      // Fire KYC assessment
      triggerKycAssessment(userId).catch((err) =>
        console.error("KYC trigger failed:", err)
      );

      res.status(201).json({ ...document, message: "Document uploaded" });
    } catch (error) {
      console.error("Document upload error:", error);
      res.status(500).json({ message: "Upload failed" });
    }
  }
);

// ---------------------------------------------------------------------------
// User documents (customer view)
// ---------------------------------------------------------------------------
app.get(
  "/api/documents/user",
  authenticateToken,
  async (req: Request, res: Response) => {
    const userId = (req as AuthRequest).user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const docs = await storage.getDocumentsByUser(userId);
    res.json(docs);
  }
);

// ---------------------------------------------------------------------------
// Admin routes
// ---------------------------------------------------------------------------

// List all users
app.get(
  "/api/admin/users",
  authenticateToken,
  requireAdmin,
  async (_req: Request, res: Response) => {
    try {
      const users = await storage.getUsers();
      const safeUsers = users.map(({ password, ...u }) => u);
      res.json(safeUsers);
    } catch (error) {
      console.error("Error fetching users:", error);
      res.status(500).json({ message: "Error fetching users" });
    }
  }
);

// List documents (all or by userId)
app.get(
  "/api/admin/documents",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const userId = req.query.userId
        ? parseInt(req.query.userId as string)
        : null;

      if (userId) {
        const documents = await storage.getDocumentsByUser(userId);
        return res.json(documents);
      }

      const users = await storage.getUsers();
      const results = await Promise.all(
        users.map(async (user) => {
          const docs = await storage.getDocumentsByUser(user.id);
          return {
            userId: user.id,
            username: user.username,
            name: user.name,
            documents: docs,
          };
        })
      );

      res.json(results.filter((u) => u.documents.length > 0));
    } catch (error) {
      console.error("Error fetching documents:", error);
      res.status(500).json({ message: "Error fetching documents" });
    }
  }
);

// Update document status (admin approve/reject)
app.patch(
  "/api/admin/documents/:id/status",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const documentId = parseInt(req.params.id);
      const { status, adminNotes } = req.body;
      const adminUsername = (req as AuthRequest).user?.username || "admin";

      if (!["pending", "approved", "rejected"].includes(status)) {
        return res.status(400).json({ message: "Invalid status" });
      }

      const updated = await storage.updateDocumentStatus(
        documentId,
        status,
        adminNotes,
        adminUsername
      );

      if (!updated) {
        return res.status(404).json({ message: "Document not found" });
      }

      res.json(updated);
    } catch (error) {
      console.error("Error updating document status:", error);
      res.status(500).json({ message: "Error updating status" });
    }
  }
);

// Verify user (admin)
app.post(
  "/api/admin/users/:id/verify",
  authenticateToken,
  requireAdmin,
  async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      const user = await storage.verifyUser(id);
      if (!user) return res.status(404).json({ message: "User not found" });
      const { password, ...userData } = user;
      res.json(userData);
    } catch (error) {
      console.error("Error verifying user:", error);
      res.status(500).json({ message: "Error" });
    }
  }
);

// ---------------------------------------------------------------------------
// Setup admin account (one-time helper)
// ---------------------------------------------------------------------------
app.post("/api/setup-admin", async (_req: Request, res: Response) => {
  try {
    const existing = await storage.getUserByEmail("admin@revent.store");
    if (existing) {
      return res.json({
        message: "Admin already exists",
        username: existing.username,
      });
    }

    const hashedPassword = await bcrypt.hash("admin123", 10);
    const admin = await storage.createUser({
      username: "admin@revent.store",
      password: hashedPassword,
      name: "Admin",
      email: "admin@revent.store",
      isAdmin: true,
      isVerified: true,
    });

    res.json({
      message: "Admin created",
      username: admin.username,
      password: "admin123",
    });
  } catch (error) {
    console.error("Error creating admin:", error);
    res.status(500).json({ message: "Error creating admin" });
  }
});

// ---------------------------------------------------------------------------
// File serving from Object Storage
// ---------------------------------------------------------------------------
app.get("/uploads/:folder/:filename", async (req: Request, res: Response) => {
  try {
    const { folder, filename } = req.params;
    const objectPath = `${folder}/${filename}`;
    const buffer = await getObjectBuffer(objectPath);
    const contentType = getContentType(filename);

    if (!buffer || buffer.length === 0) {
      return res.status(404).json({ message: "File not found" });
    }

    res.set({ "Content-Type": contentType, "Cache-Control": "public, max-age=86400" });
    res.send(buffer);
  } catch (error) {
    console.error("Error serving file:", error);
    res.status(404).json({ message: "File not found" });
  }
});

app.get("/api/images/:folder/:filename", async (req: Request, res: Response) => {
  try {
    const { folder, filename } = req.params;
    const objectPath = `${folder}/${filename}`;
    const buffer = await getObjectBuffer(objectPath);
    const contentType = getContentType(filename);
    res.set({ "Content-Type": contentType, "Cache-Control": "public, max-age=86400" });
    res.send(buffer);
  } catch (error) {
    res.status(404).json({ message: "Image not found" });
  }
});

// ---------------------------------------------------------------------------
// User profile (for frontend to get current user info)
// ---------------------------------------------------------------------------
app.get(
  "/api/user/profile",
  authenticateToken,
  async (req: Request, res: Response) => {
    const userId = (req as AuthRequest).user?.id;
    if (!userId) return res.status(401).json({ message: "Unauthorized" });
    const user = await storage.getUser(userId);
    if (!user) return res.status(404).json({ message: "User not found" });
    const { password, ...userData } = user;
    res.json(userData);
  }
);

// ---------------------------------------------------------------------------
// Catch-all: serve frontend
// ---------------------------------------------------------------------------
app.get("*", (_req: Request, res: Response) => {
  res.sendFile(path.join(process.cwd(), "public", "index.html"));
});

// ---------------------------------------------------------------------------
// Start server
// ---------------------------------------------------------------------------
const PORT = parseInt(process.env.PORT || "3000");
app.listen(PORT, "0.0.0.0", () => {
  console.log(`✅ KYC Demo Server running on port ${PORT}`);
  console.log(`📋 Setup admin: POST /api/setup-admin`);
  console.log(`🔗 Open: http://localhost:${PORT}`);
});
