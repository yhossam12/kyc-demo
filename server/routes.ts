import { triggerKycAssessment } from "./kycAssessmentEngine";
import kycRoutes from "./kycRoutes";
import express, { Request, Response, NextFunction } from "express";
import {
  createOrder,
  getOrderById,
  updateOrder,
  deleteOrder,
  createCheckoutSession,
  handleCODOrder,
  handleDirectDebitOrder,
  processPayment,
  Confirm3dsPayment,
} from "./orders";
import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import {
  login,
  register,
  sendMagicLink,
  verifyMagicLink,
  forgotPassword,
  resetPassword,
} from "./auth";
import {
  registerStep1,
  registerStep2,
  registerStep3,
  completeRegistration,
  getRegistrationStatus,
  deleteRegistrationDocument,
} from "./registration";
import {
  authenticateToken,
  requireAdmin,
  AuthRequest,
  generateToken,
} from "./middleware";
import { z, ZodError } from "zod";
import { fromZodError } from "zod-validation-error";
import Stripe from "stripe";
import { handleStripeWebhook } from "./stripeWebhookHandler";
import walletRoutes from "./walletRoutes";
import ticketRoutes from "./ticketRoutes";
import employeeRouter from "./employeeRoutes";
import chatbotRoutes from "./chatbotRoutes";
import promotionRouter from "./promotionRoutes";
import redirectRouter from "./redirectRoutes";
import meetingRoutes from "./meetingRoutes";
import productRequestRoutes from "./productRequestRoutes";
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || "", {
  apiVersion: "2023-10-16",
});
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { Client } from "@replit/object-storage";
import {
  insertProductSchema,
  insertBlogPostSchema,
  insertRentalSchema,
  insertDocumentUploadSchema,
  insertDeviceSerialNumberSchema,
  insertBundleSchema,
  insertBundleItemSchema,
  insertUserSchema,
  insertBillingAddressSchema,
  insertCompanyInformationSchema,
  users,
  invoices,
  userAgreementAcceptance,
} from "@shared/schema";
import jwt from "jsonwebtoken";
import { eq } from "drizzle-orm";
import { invoiceGenerator } from "./invoiceGeneration";
import { serialManagement } from "./serialManagement";
import { pdfGenerator } from "./pdfGenerator";
import {
  triggerBillingManually,
  triggerInvoiceGenerationManually,
  triggerStripeVerificationManually,
  triggerSubscriptionExtensionNotificationsManually,
  triggerWeeklyAdminNotificationsManually,
  triggerWeeklyDocumentExpirySummaryManually,
} from "./scheduler";
import {
  uploadToObjectStorage,
  getObjectBuffer,
  getContentType,
} from "./objectStorage";
import partnerRegistrationRoutes from "./partnerRegistrationRoutes";
import chatgptPluginRoutes from "./chatgptPluginRoutes";
export async function registerRoutes(app: Express): Promise<Server> {
  // Initialize Replit Object Storage client
  const objectStorage = new Client();

  // Configure multer storage for file uploads using memory storage
  const storage2 = multer.memoryStorage();

  // Helper function to upload files to Object Storage
  // Removed as it's now handled by objectStorage.ts

  // Create multer upload middleware
  const upload = multer({
    storage: storage2,
    limits: {
      fileSize: 5 * 1024 * 1024, // 5MB file limit
    },
    fileFilter: (req, file, cb) => {
      // Accept images and documents
      if (file.fieldname === "productImage") {
        // For product images, only accept image files
        if (!file.mimetype.startsWith("image/")) {
          return cb(new Error("Only image files are allowed for products"));
        }
      } else if (["logo", "favicon"].includes(file.fieldname)) {
        if (
          !file.mimetype.startsWith("image/") &&
          file.mimetype !== "image/x-icon"
        ) {
          return cb(
            new Error("Only image files are allowed for logos and favicon"),
          );
        }
      } else {
        // For documents, accept images and PDFs
        if (
          !file.mimetype.startsWith("image/") &&
          file.mimetype !== "application/pdf"
        ) {
          return cb(
            new Error("Only image or PDF files are allowed for documents"),
          );
        }
      }
      cb(null, true);
    },
  });

  // Stripe webhook endpoint (before API router to use raw body)
  app.post(
    "/webhook/stripe",
    express.raw({ type: "application/json" }),
    handleStripeWebhook,
  );

  // Consolidated image serving route for Object Storage
  app.get("/api/images/:folder/:filename", async (req, res) => {
    try {
      const { folder, filename } = req.params;
      const objectPath = `${folder}/${filename}`;

      console.log(`🖼️ Serving image from Object Storage: ${objectPath}`);

      let buffer;
      try {
        buffer = await getObjectBuffer(objectPath);
      } catch (downloadError) {
        console.error(`❌ Failed to download ${objectPath}:`, downloadError);
        return res.status(404).json({
          message: "Failed to download image from storage",
          error: downloadError.message,
          objectPath: objectPath,
        });
      }

      const contentType = getContentType(filename);

      // Check if buffer is empty or suspiciously small (corrupted)
      if (!buffer || buffer.length === 0) {
        console.error(
          `❌ Image ${objectPath} has 0 bytes - file may be corrupted or not properly uploaded`,
        );
        console.error(
          `💡 This usually means the file upload failed. Please re-upload the image.`,
        );
        return res.status(404).json({
          message: "Image file is empty or corrupted - please re-upload",
        });
      }

      if (buffer.length <= 10) {
        console.error(
          `❌ Image ${objectPath} has only ${buffer.length} bytes - file appears corrupted`,
        );
        console.error(
          `💡 File size is suspiciously small. Please re-upload the image.`,
        );
        return res
          .status(404)
          .json({ message: "Image file appears corrupted - please re-upload" });
      }

      console.log(
        `✅ Successfully retrieved image ${objectPath}, size: ${buffer.length} bytes, type: ${contentType}`,
      );

      res.set({
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000", // Cache for 1 year
        ETag: `"${objectPath}"`,
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
        "Access-Control-Allow-Headers":
          "Origin, X-Requested-With, Content-Type, Accept",
      });

      res.send(buffer);
    } catch (error) {
      console.error("❌ Error serving image:", error);
      res.status(404).json({
        message: "Image not found",
        error: error.message,
        objectPath: `${req.params.folder}/${req.params.filename}`,
      });
    }
  });

  // Placeholder image route
  app.get("/api/placeholder/:width/:height", (req: Request, res: Response) => {
    const { width, height } = req.params;
    const w = parseInt(width) || 400;
    const h = parseInt(height) || 300;

    // Generate a simple SVG placeholder
    const svg = `<svg width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#f3f4f6"/>
      <text x="50%" y="50%" font-family="Arial" font-size="16" fill="#9ca3af" text-anchor="middle" dy=".3em">
        ${w}×${h}
      </text>
    </svg>`;

    res.set({
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=3600",
    });

    res.send(svg);
  });

  // Legacy support for old image URLs - redirect to new endpoint
  app.get("/api/image-url/:folder/:filename", (req: Request, res: Response) => {
    const { folder, filename } = req.params;
    res.redirect(301, `/api/images/${folder}/${filename}`);
  });

  // Secure file serving with access control using Object Storage
  app.get("/uploads/:folder/:filename", async (req, res) => {
    const { folder, filename } = req.params;
    const allowedPublicFolders = ["products", "blog", "logos"];
    const objectPath = `${folder}/${filename}`;

    try {
      // Allow public access to certain folders
      if (allowedPublicFolders.includes(folder)) {
        try {
          const fileBuffer = await getObjectBuffer(objectPath);
          const contentType = getContentType(filename);

          res.setHeader("Content-Type", contentType);
          res.setHeader("Cache-Control", "public, max-age=86400");
          return res.send(fileBuffer);
        } catch (error) {
          console.error(`Error serving public file ${objectPath}:`, error);
          return res.status(404).send("File not found");
        }
      }

      // Secure access for sensitive documents
      if (folder === "documents") {
        const authHeader = req.headers["authorization"];
        const token = authHeader && authHeader.split(" ")[1];

        if (!token) {
          return res.status(401).json({ message: "Authentication required" });
        }

        try {
          const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
            id: number;
          };

          // Check if user owns this document
          if (filename.includes(`${decoded.id}-`)) {
            const fileBuffer = await getObjectBuffer(objectPath);
            const contentType = getContentType(filename);

            res.setHeader("Content-Type", contentType);
            return res.send(fileBuffer);
          } else {
            return res.status(403).json({
              message: "Access denied: Document does not belong to this user",
            });
          }
        } catch (error) {
          console.error("Error verifying token for document access:", error);
          return res.status(401).json({ message: "Invalid token" });
        }
      }

      // Admin-only access for delivery proofs
      if (folder === "delivery-proofs") {
        const authHeader = req.headers["authorization"];
        const token = authHeader && authHeader.split(" ")[1];

        if (!token) {
          return res.status(401).json({ message: "Authentication required" });
        }

        try {
          const decoded = jwt.verify(token, process.env.JWT_SECRET!) as {
            id: number;
            isAdmin?: boolean;
          };
          if (decoded.isAdmin) {
            const fileBuffer = await getObjectBuffer(objectPath);
            const contentType = getContentType(filename);

            res.setHeader("Content-Type", contentType);
            return res.send(fileBuffer);
          } else {
            return res
              .status(403)
              .json({ message: "Access denied: Admin privileges required" });
          }
        } catch (error) {
          console.error(
            "Error verifying token for delivery proof access:",
            error,
          );
          return res.status(401).json({ message: "Invalid token" });
        }
      }

      res.status(404).send("File not found or access not permitted");
    } catch (error) {
      console.error("Error serving file from Object Storage:", error);
      res.status(500).send("Error retrieving file");
    }
  });
  // Import sitemap generator
  const { generateSitemap } = await import("./sitemap");
  const { generateHtmlSitemap } = await import("./sitemapHtml");

  // HTML Sitemap route
  app.get("/sitemap", async (req: Request, res: Response) => {
    try {
      const htmlSitemap = await generateHtmlSitemap();
      res.setHeader("Content-Type", "text/html");
      res.setHeader("Cache-Control", "public, max-age=3600");
      res.send(htmlSitemap);
    } catch (error) {
      console.error("❌ Error generating HTML sitemap:", error);
      res.status(500).json({ message: "Error generating HTML sitemap" });
    }
  });

  // Sitemap.xml route (before API router to avoid conflicts)
  app.get("/sitemap.xml", async (req: Request, res: Response) => {
    try {
      console.log("🗺️ Generating sitemap.xml...");
      const sitemap = await generateSitemap();

      res.setHeader("Content-Type", "application/xml");
      res.setHeader("Cache-Control", "public, max-age=3600"); // Cache for 1 hour
      res.send(sitemap);

      console.log("✅ Sitemap.xml generated successfully");
    } catch (error) {
      console.error("❌ Error generating sitemap:", error);
      res.status(500).json({ message: "Error generating sitemap" });
    }
  });
  // Get changelog
  app.get(
    "/api/admin/changelog",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const fs = await import("fs/promises");
        const path = await import("path");
        const changelogPath = path.join(process.cwd(), "CHANGELOG.md");
        const changelog = await fs.readFile(changelogPath, "utf-8");
        res.type("text/plain").send(changelog);
      } catch (error) {
        console.error("Error reading changelog:", error);
        res.status(500).send("Error reading changelog");
      }
    },
  );
  // Update changelog with deployment entry
  app.post(
    "/api/admin/changelog/deployment",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { changelogUpdater } = await import("./changelogUpdater");
        const { version, added, changed, fixed, removed } = req.body;

        const date = new Date().toISOString().split("T")[0];

        changelogUpdater.addEntry({
          version,
          date,
          changes: {
            added: added || [],
            changed: changed || [],
            fixed: fixed || [],
            removed: removed || [],
          },
          deploymentInfo: {
            environment: "production",
            triggeredBy: (req as any).user?.username || "admin",
          },
        });

        res.json({
          success: true,
          message: "Changelog updated successfully",
        });
      } catch (error) {
        console.error("Error updating changelog:", error);
        res.status(500).json({
          success: false,
          message: "Error updating changelog",
        });
      }
    },
  );
  // Create API router
  const apiRouter = express.Router();

  // Order Management Routes
  apiRouter.post("/orders", authenticateToken, createOrder);
  apiRouter.get("/orders/:id", authenticateToken, getOrderById);
  apiRouter.put("/orders/:id", authenticateToken, updateOrder);
  apiRouter.delete("/orders/:id", authenticateToken, deleteOrder);
  // Admin Permissions Routes
  apiRouter.get(
    "/admin/roles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const roles = await storage.getAllRoles();
        res.json(roles);
      } catch (error) {
        console.error("Error fetching roles:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/roles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { name, description } = req.body;

        if (!name || typeof name !== "string") {
          return res
            .status(400)
            .json({ message: "Role name is required and must be a string" });
        }

        const role = await storage.createRole({
          name: name.trim(),
          description: description?.trim() || "",
        });

        if (!role) {
          console.error(
            "Failed to create role - storage returned null/undefined",
          );
          return res.status(500).json({
            success: false,
            message: "Failed to create role",
          });
        }

        console.log("Role created successfully:", role);
        return res.status(201).json({
          success: true,
          ...role,
        });
      } catch (error: any) {
        console.error("Error creating role:", error);
        return res.status(500).json({
          success: false,
          message: error?.message || "Internal server error",
          error:
            process.env.NODE_ENV === "development"
              ? error?.toString()
              : undefined,
        });
      }
    },
  );

  apiRouter.get(
    "/admin/roles/:id/permissions",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const roleId = parseInt(req.params.id);
        const permissions = await storage.getPermissionsByRole(roleId);
        res.json(permissions);
      } catch (error) {
        console.error("Error fetching permissions:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/permissions",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const permission = await storage.setPermission(req.body);
        res.json(permission);
      } catch (error) {
        console.error("Error setting permission:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/users/:id/roles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const userId = parseInt(req.params.id);
        const roles = await storage.getUserRoles(userId);
        res.json(roles);
      } catch (error) {
        console.error("Error fetching user roles:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/users/:id/roles",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = parseInt(req.params.id);
        const { roleId } = req.body;
        const assignedBy = req.user?.id || 0;
        const result = await storage.assignRoleToUser(
          userId,
          roleId,
          assignedBy,
        );
        res.json(result);
      } catch (error) {
        console.error("Error assigning role:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/users/:userId/roles/:roleId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const userId = parseInt(req.params.userId);
        const roleId = parseInt(req.params.roleId);
        await storage.removeRoleFromUser(userId, roleId);
        res.status(204).send();
      } catch (error) {
        console.error("Error removing role:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/user/permissions",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const permissions = await storage.getUserPermissions(userId);
        res.json(permissions);
      } catch (error) {
        console.error("Error fetching user permissions:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Get company information for a specific user (admin only)
  apiRouter.get(
    "/admin/users/:userId/company",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const userId = parseInt(req.params.userId);

        if (isNaN(userId)) {
          return res.status(400).json({ message: "Invalid user ID" });
        }

        const companyInfo = await storage.getCompanyInformation(userId);

        if (!companyInfo) {
          return res.json(null);
        }

        res.json(companyInfo);
      } catch (error) {
        console.error("Error fetching company information:", error);
        res.status(500).json({ message: "Error fetching company information" });
      }
    },
  );
  // Admin Order Routes
  apiRouter.get(
    "/admin/orders",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        res.setHeader("Content-Type", "application/json");
        const orders = await storage.getOrders();

        if (!orders) {
          return res.status(404).json({ message: "No orders found" });
        }

        const formattedOrders = orders.map((order) => {
          try {
            return {
              ...order,
              items:
                typeof order.items === "string"
                  ? JSON.parse(order.items)
                  : order.items,
              billingDetails:
                typeof order.billingDetails === "string"
                  ? JSON.parse(order.billingDetails)
                  : order.billingDetails,
              totalAmount: Number(order.totalAmount),
              createdAt: new Date(order.createdAt).toISOString(),
            };
          } catch (e) {
            console.error(`Error formatting order ${order.id}:`, e);
            return order;
          }
        });

        res.json(formattedOrders);
      } catch (error) {
        console.error("Error fetching orders:", error);
        res.status(500).json({ message: "Error fetching orders" });
      }
    },
  );

  apiRouter.patch(
    "/admin/orders/:id/status",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const orderId = parseInt(req.params.id);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const { status, deliveryProofUrl } = req.body;

        if (
          ![
            "pending",
            "processing",
            "shipped",
            "delivered",
            "cancelled",
            "refunded",
          ].includes(status)
        ) {
          return res.status(400).json({ message: "Invalid status value" });
        }

        // Get the order before updating to access user and order details
        const existingOrder = await storage.getOrder(orderId);
        if (!existingOrder) {
          return res.status(404).json({ message: "Order not found" });
        }

        // Handle cancellation with full billing cleanup
        if (status === "cancelled") {
          const adminId = (req as any).user?.id;

          // Remove Stripe subscription item without proration if present
          if (existingOrder.stripeSubscriptionItemId) {
            try {
              const { stripe } = await import("./stripe");
              await stripe.subscriptionItems.del(
                existingOrder.stripeSubscriptionItemId,
                { proration_behavior: "none" }
              );
              await storage.updateOrderBilling(orderId, {
                stripeSubscriptionItemId: null,
              });
              console.log(
                `✅ Removed Stripe subscription item for cancelled order ${orderId}`
              );
            } catch (stripeError) {
              console.error(
                `Failed to remove Stripe subscription item for cancelled order ${orderId}:`,
                stripeError
              );
            }
          }

          const cancelledOrder = await storage.updateOrderBilling(orderId, {
            status: "cancelled",
            paymentStatus: "cancelled",
            remainingPayments: 0,
            nextBillingDate: null,
            cancelledAt: new Date(),
            cancelledBy: adminId,
          });

          if (!cancelledOrder) {
            return res.status(404).json({ message: "Order not found" });
          }

          return res.status(200).json({
            message: "Order cancelled successfully",
            order: cancelledOrder,
          });
        }

        // Update order with status and delivery proof if provided
        const updateData: any = { status };
        if (status === "refunded") {
          updateData.paymentStatus = "refunded";
        }
        if (deliveryProofUrl) {
          updateData.deliveryProofUrl = deliveryProofUrl;
        }

        const order = await storage.updateOrder(orderId, updateData);

        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }

        // Send delivery notification email when status is changed to "delivered"
        if (status === "delivered") {
          try {
            // Get user details for the email
            const user = await storage.getUser(order.userId);
            if (user && user.email) {
              // Parse items if they're stored as string
              const items =
                typeof order.items === "string"
                  ? JSON.parse(order.items)
                  : order.items;

              // Parse billing details to get customer email
              const billingDetails =
                typeof order.billingDetails === "string"
                  ? JSON.parse(order.billingDetails)
                  : order.billingDetails;

              const orderDetails = {
                id: order.id,
                totalAmount: order.totalAmount,
                currency: order.currency,
                items: items,
                user: user,
              };

              // Import the delivery email function
              const { sendDeliveryNotificationEmail } = await import(
                "./emailService"
              );
              await sendDeliveryNotificationEmail(
                billingDetails?.email || user.email,
                orderDetails,
              );

              console.log(
                `📧 Delivery notification email sent for order #${order.id}`,
              );
            }
          } catch (emailError) {
            console.error(
              "Failed to send delivery notification email:",
              emailError,
            );
            // Don't fail the status update if email fails
          }

          // Generate prorated invoice for delivered order (this will also check and generate delayed delivery refund if applicable)
          try {
            await invoiceGenerator.generateProratedInvoice(order.id);
            console.log(`📄 Invoices generated for order #${order.id}`);
          } catch (invoiceError) {
            console.error(
              `Failed to generate invoices for order #${order.id}:`,
              invoiceError,
            );
            // Don't fail the status update if invoice generation fails
          }
        }

        if (status === "refunded") {
          try {
            const user = await storage.getUser(order.userId);
            const billingDetails =
              typeof order.billingDetails === "string"
                ? JSON.parse(order.billingDetails)
                : order.billingDetails;
            const items =
              typeof order.items === "string"
                ? JSON.parse(order.items)
                : order.items;
            const customerEmail = billingDetails?.email || user?.email;
            if (customerEmail) {
              const { sendOrderRefundEmail } = await import("./emailService");
              await sendOrderRefundEmail({
                orderId,
                customerEmail,
                customerName: billingDetails?.fullName || user?.fullName || "Customer",
                totalAmount: order.totalAmount?.toString() || "0",
                currency: order.currency || "AED",
                paymentMethod: order.paymentMethod || "cod",
                items: (items || []).map((i: Record<string, unknown>) => ({ name: (i.name as string) || "Item", quantity: (i.quantity as number) || 1 })),
                securityDepositAmount:
                  order.securityDepositRequired && order.securityDepositPaid
                    ? order.securityDepositAmount
                    : null,
              });
            }
          } catch (emailError) {
            console.error("Failed to send refund notification emails:", emailError);
          }
        }

        res.json(order);
      } catch (error) {
        console.error("Error updating order status:", error);
        res.status(500).json({ message: "Error updating order status" });
      }
    },
  );

  // User Order Routes
  apiRouter.get(
    "/user/orders",
    authenticateToken,
    async (req: AuthRequest, res) => {
      try {
        const userId = req.user?.id;
        console.log("User ID making the request:", userId);
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        res.setHeader("Content-Type", "application/json");
        const orders = await storage.getUserOrders(userId);

        const formattedOrders = orders.map((order) => ({
          id: order.id,
          items:
            typeof order.items === "string"
              ? JSON.parse(order.items)
              : order.items,
          billingDetails:
            typeof order.billingDetails === "string"
              ? JSON.parse(order.billingDetails)
              : order.billingDetails,
          status: order.status,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
          totalAmount: Number(order.totalAmount),
          monthlyAmount: order.monthlyAmount,
          currency: order.currency,
          rentalDuration: order.rentalDuration,
          remainingPayments: order.remainingPayments,
          nextBillingDate: order.nextBillingDate,
          taxRate: order.taxRate,
          taxAmount: order.taxAmount,
          totalWithTax: order.totalWithTax,
          createdAt: new Date(order.createdAt).toISOString(),
        }));

        res.json(formattedOrders);
      } catch (error) {
        console.error("Error fetching user orders:", error);
        res.status(500).json({ message: "Error fetching orders" });
      }
    },
  );
  // Manual Invoice Routes
  apiRouter.post(
    "/admin/invoices/manual",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const adminId = req.user?.id;
        if (!adminId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const { userId, description, lineItems, currency } = req.body;

        if (
          !userId ||
          !lineItems ||
          !Array.isArray(lineItems) ||
          lineItems.length === 0
        ) {
          return res
            .status(400)
            .json({ message: "User ID and line items are required" });
        }

        // Get user to determine currency
        const user = await storage.getUser(parseInt(userId));
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        const selectedCurrency = currency || "USD";
        // Calculate total amount
        const totalAmount = lineItems.reduce((sum: number, item: any) => {
          return sum + item.price * (item.quantity || 1);
        }, 0);

        const now = new Date();
        const monthStr = String(now.getMonth() + 1).padStart(2, "0");
        const yearStr = String(now.getFullYear());
        const randomNum = Math.floor(Math.random() * 1000000);

        // Create manual invoice ID with month and year
        const invoiceId = `MANUAL-${monthStr}-${yearStr}-${randomNum}`;
        // Create manual invoice using storage method
        await storage.createManualInvoice({
          id: invoiceId,
          userId: parseInt(userId),
          month: now.toLocaleString("default", { month: "long" }),
          year: now.getFullYear(),
          items: JSON.stringify(
            lineItems.map((item: any) => ({
              name: item.name,
              quantity: item.quantity || 1,
              price: item.price,
              description: item.description || "",
            })),
          ),
          totalAmount: totalAmount,
          currency: selectedCurrency,
          status: "generated",
          paymentMethod: "manual",
          description: description || "Manual Invoice",
          createdBy: adminId,
          generatedAt: now,
        });

        const invoice = await storage.getInvoice(invoiceId);

        // Send email notification to user
        try {
          if (user.email) {
            const { sendEmail } = await import("./emailService");
            await sendEmail({
              to: user.email,
              subject: `New Invoice - ${invoice.id}`,
              content: `
                <h2>New Invoice Received</h2>
                <p>Hello ${user.name || user.username},</p>
                <p>You have received a new invoice from us.</p>
                <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                  <p style="margin: 5px 0;"><strong>Invoice ID:</strong> ${invoice.id}</p>
                  <p style="margin: 5px 0;"><strong>Amount:</strong> ${totalAmount.toFixed(2)} ${currency.toUpperCase()}</p>
                  <p style="margin: 5px 0;"><strong>Description:</strong> ${description || "Manual Invoice"}</p>
                </div>
                <h3>Invoice Items:</h3>
                <ul>
                  ${lineItems
                    .map(
                      (item) => `
                    <li>${item.name} - ${item.quantity || 1}x ${(item.price / 100).toFixed(2)} ${currency.toUpperCase()}</li>
                  `,
                    )
                    .join("")}
                </ul>
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${process.env.APP_URL}/my-invoices" 
                     style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                    View and Pay Invoice
                  </a>
                </div>
              `,
              isHtml: true,
            });
          }
        } catch (emailError) {
          console.error("Failed to send invoice email:", emailError);
        }

        res.status(201).json(invoice);
      } catch (error) {
        console.error("Error creating manual invoice:", error);
        res.status(500).json({ message: "Error creating manual invoice" });
      }
    },
  );
  // Shareable invoice link route (public - no auth required)
  app.get(
    "/api/invoices/shared/:token",
    async (req: Request, res: Response) => {
      try {
        const { token } = req.params;

        if (!token) {
          return res.status(400).json({ message: "Invalid share token" });
        }

        // Find invoice by share token
        const invoice = await storage.GetInvoiceByShareToken(token);
        if (!invoice) {
          return res.status(404).json({ message: "Invoice not found" });
        }

        // Check if token has expired (30 days)
        if (invoice.shareTokenCreatedAt) {
          const tokenAge =
            Date.now() - new Date(invoice.shareTokenCreatedAt).getTime();
          const thirtyDaysInMs = 30 * 24 * 60 * 60 * 1000;

          if (tokenAge > thirtyDaysInMs) {
            return res.status(410).json({ message: "Share link has expired" });
          }
        }
        // Check if user is authenticated and verify ownership
        const authHeader = req.headers["authorization"];
        if (!authHeader || !authHeader.startsWith("Bearer ")) {
          return res
            .status(401)
            .json({ message: "Authentication required to view this invoice" });
        }

        const jwtToken = authHeader.substring(7);
        let userId: number;
        let isAdmin: boolean = false;

        try {
          const decoded = jwt.verify(
            jwtToken,
            process.env.JWT_SECRET!,
          ) as { id: number; isAdmin: boolean };
          userId = decoded.id;
          isAdmin = decoded.isAdmin || false;
        } catch (error) {
          console.error(
            "Invalid auth token provided for shared invoice:",
            error,
          );
          return res
            .status(401)
            .json({ message: "Invalid authentication token" });
        }

        // Verify ownership: user must either own the invoice OR be an admin
        if (!isAdmin && invoice.userId !== userId) {
          console.log(
            `Access denied: User ${userId} attempted to access invoice belonging to user ${invoice.userId}`,
          );
          return res.status(403).json({
            message: "Access denied: This invoice does not belong to you",
          });
        }
        // Get user information
        const user = invoice.userId
          ? await storage.getUser(invoice.userId)
          : null;

        // Parse items
        const items =
          typeof invoice.items === "string"
            ? JSON.parse(invoice.items)
            : invoice.items;

        // Return invoice data
        res.json({
          id: invoice.id,
          month: invoice.month,
          year: invoice.year,
          items: items,
          totalAmount: parseFloat(invoice.totalAmount.toString()),
          currency: invoice.currency,
          status: invoice.status,
          generatedAt: invoice.generatedAt,
          paidAt: invoice.paidAt,
          chargeDate: invoice.chargeDate,
          paymentMethod: invoice.paymentMethod,
          userName: user?.name || "N/A",
          userEmail: user?.email || "N/A",
        });
      } catch (error) {
        console.error("Error fetching shared invoice:", error);
        res.status(500).json({ message: "Error fetching invoice" });
      }
    },
  );

  // Generate shareable link for invoice (admin only)
  apiRouter.post(
    "/admin/invoices/:invoiceId/generate-share-link",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const { invoiceId } = req.params;

        // Generate unique token
        const crypto = await import("crypto");
        const shareToken = crypto.randomBytes(32).toString("hex");

        // Update invoice with share token
        await storage.updateInvoiceWithShareToken(invoiceId, shareToken);

        // Construct shareable URL
        const baseUrl =
          process.env.APP_URL || req.headers.origin || "http://localhost:5000";
        const shareUrl = `${baseUrl}/invoice/${shareToken}`;

        res.json({
          success: true,
          shareUrl: shareUrl,
          token: shareToken,
        });
      } catch (error) {
        console.error("Error generating share link:", error);
        res.status(500).json({ message: "Error generating share link" });
      }
    },
  );
  // Pay manual invoice endpoint with saved card (off-session)
  apiRouter.post(
    "/user/invoices/:invoiceId/pay-with-saved-card",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const invoiceId = req.params.invoiceId;
        const { paymentMethodId } = req.body;

        if (!paymentMethodId) {
          return res
            .status(400)
            .json({ message: "Payment method ID is required" });
        }

        // Get invoice
        const invoice = await storage.getInvoice(invoiceId);

        if (invoice.length === 0) {
          return res.status(404).json({ message: "Invoice not found" });
        }
       // const invoice = invoiceResult[0];
        // Verify invoice belongs to user
        if (invoice.userId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }
        // Check if already paid
        if (invoice.status === "paid") {
          return res.status(400).json({ message: "Invoice already paid" });
        }
        // Get user's Stripe customer ID
        const user = await storage.getUser(userId);
        if (!user || !user.stripeCustomerId) {
          return res.status(400).json({ message: "No payment method on file" });
        }
        // Create and confirm payment intent off-session
        const { stripe } = await import("./stripe");
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(invoice.totalAmount * 100), // Convert to cents
          currency: invoice.currency.toLowerCase(),
          customer: user.stripeCustomerId,
          payment_method: paymentMethodId,
          off_session: true,
          confirm: true,
          description: `Manual Invoice ${invoiceId}`,
          metadata: {
            invoiceId: invoiceId,
            userId: userId.toString(),
            invoiceType: "manual",
          },
        });

        if (paymentIntent.status === "succeeded") {
          // Update invoice status
          await storage.payManualInvoice(invoiceId, paymentIntent.id);

          // Send payment confirmation email
          try {
            if (user.email) {
              const { sendEmail } = await import("./emailService");
              await sendEmail({
                to: user.email,
                subject: `Payment Confirmed - Invoice ${invoiceId}`,
                content: `
                  <h2 style="color: #333; margin-bottom: 20px;">Payment Confirmed</h2>
                  <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
                    Your payment has been successfully processed.
                  </p>
                  <div style="background-color: #d4edda; border: 1px solid #c3e6cb; padding: 20px; border-radius: 8px; margin: 20px 0;">
                    <h3 style="margin-top: 0; color: #155724;">Payment Details</h3>
                    <p style="margin: 5px 0; color: #155724;"><strong>Invoice ID:</strong> ${invoiceId}</p>
                    <p style="margin: 5px 0; color: #155724;"><strong>Amount Paid:</strong> ${invoice.totalAmount} ${invoice.currency.toUpperCase()}</p>
                    <p style="margin: 5px 0; color: #155724;"><strong>Payment Date:</strong> ${new Date().toLocaleDateString()}</p>
                  </div>`,
                isHtml: true,
              });
            }
          } catch (emailError) {
            console.error(
              "Failed to send payment confirmation email:",
              emailError,
            );
          }

          res.json({
            success: true,
            message: "Payment successful",
            paymentIntentId: paymentIntent.id,
          });
        } else {
          res.status(400).json({
            success: false,
            message: "Payment requires additional authentication",
          });
        }
      } catch (error: any) {
        console.error("Error processing off-session payment:", error);

        if (error.type === "StripeCardError") {
          res.status(400).json({
            success: false,
            message: error.message || "Card payment failed",
          });
        } else {
          res.status(500).json({
            success: false,
            message: "Error processing payment",
          });
        }
      }
    },
  );
  // Delete manual invoice endpoint (admin only)
  apiRouter.delete(
    "/admin/invoices/:invoiceId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { invoiceId } = req.params;

        // Verify this is a manual invoice
        if (!invoiceId.startsWith("MANUAL-")) {
          return res.status(400).json({
            message: "Only manual invoices can be deleted",
          });
        }

        // Get the invoice to verify it exists
        const invoice = await storage.getInvoice(invoiceId);
        if (!invoice) {
          return res.status(404).json({ message: "Invoice not found" });
        }

        // Check if invoice is already paid
        if (invoice.status === "paid") {
          return res.status(400).json({
            message: "Cannot delete a paid invoice",
          });
        }

        // Delete the invoice
        await storage.db.delete(invoices).where(eq(invoices.id, invoiceId));

        res.json({
          success: true,
          message: "Manual invoice deleted successfully",
        });
      } catch (error) {
        console.error("Error deleting manual invoice:", error);
        res.status(500).json({ message: "Error deleting manual invoice" });
      }
    },
  );
  // Pay manual invoice endpoint (legacy - for new card payments)
  apiRouter.post(
    "/user/invoices/:invoiceId/pay",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const invoiceId = req.params.invoiceId;
        // Get invoice
        const invoice = await storage.getInvoice(invoiceId);

        if (invoice.length === 0) {
          return res.status(404).json({ message: "Invoice not found" });
        }
        //const invoice = invoiceResult;
        // Verify invoice belongs to user
        if (invoice.userId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }

        // Check if already paid
        if (invoice.status === "paid") {
          return res.status(400).json({ message: "Invoice already paid" });
        }

        // Get user's Stripe customer ID or create one
        let user = await storage.getUser(userId);
        let stripeCustomerId = user?.stripeCustomerId;

        if (!stripeCustomerId) {
          // Create Stripe customer if doesn't exist
          const { stripe } = await import("./stripe");
          const customer = await stripe.customers.create({
            email: user?.email,
            name: user?.name || user?.username,
          });
          stripeCustomerId = customer.id;
          await storage.updateUserStripeCustomerId(userId, customer.id);
        }
        // Create payment intent
        const { stripe } = await import("./stripe");
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(invoice.totalAmount * 100), // Convert to cents
          currency: invoice.currency.toLowerCase(),
          customer: stripeCustomerId,
          description: `Invoice ${invoiceId}`,
          metadata: {
            invoiceId: invoiceId,
            userId: userId.toString(),
            invoiceType: invoice.paymentMethod === "manual" ? "manual" : "cod",
          },
        });

        res.json({
          clientSecret: paymentIntent.client_secret,
          invoiceId: invoiceId,
        });
      } catch (error) {
        console.error("Error creating payment intent for invoice:", error);
        res.status(500).json({ message: "Error processing payment" });
      }
    },
  );

  // Confirm manual/cod invoice payment
  apiRouter.post(
    "/user/invoices/:invoiceId/confirm-payment",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const invoiceId = req.params.invoiceId;
        const { paymentIntentId } = req.body;

        if (!paymentIntentId) {
          return res
            .status(400)
            .json({ message: "Payment intent ID is required" });
        }
        // Get invoice
        const invoiceResult = await storage.getInvoice(invoiceId);
        if (invoiceResult.length === 0) {
          return res.status(404).json({ message: "Invoice not found" });
        }
        const invoice = invoiceResult[0];
        // Verify invoice belongs to user
        if (invoice.userId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }
        // Verify payment intent status
        const { stripe } = await import("./stripe");
        const paymentIntent =
          await stripe.paymentIntents.retrieve(paymentIntentId);

        if (paymentIntent.status !== "succeeded") {
          return res.status(400).json({ message: "Payment not successful" });
        }
        // Mark invoice as paid
        const updatedInvoice = await storage.payManualInvoice(
          invoiceId,
          paymentIntentId,
        );
        // Create billing history for the payment
        if (invoice.items) {
          try {
            const items = JSON.parse(invoice.items);
            if (items.length > 0 && items[0].orderId) {
              await storage.createBillingHistory({
                orderId: items[0].orderId,
                amount: invoice.totalAmount,
                currency: invoice.currency,
                status: "paid",
                paymentMethod: "stripe",
                stripePaymentIntentId: paymentIntentId,
                paidAt: new Date(),
                adminNotes: `COD invoice paid by card - Invoice: ${invoiceId}`,
              });
            }
          } catch (billingError) {
            console.error("Error creating billing history:", billingError);
          }
        }
        // Send payment confirmation email
        try {
          const user = await storage.getUser(userId);
          if (user && user.email) {
            const { sendEmail } = await import("./emailService");
            const { pdfGenerator } = await import("./pdfGenerator");
            // Generate PDF attachment
            let pdfAttachment = null;
            try {
              const pdfBuffer =
                await pdfGenerator.generateInvoicePDF(invoiceId);
              pdfAttachment = {
                filename: `invoice-${invoiceId}.pdf`,
                content: pdfBuffer,
                contentType: "application/pdf",
              };
            } catch (pdfError) {
              console.error(
                `Failed to generate PDF for ${invoiceId}:`,
                pdfError,
              );
            }
            await sendEmail({
              to: user.email,
              subject: `Payment Confirmed - Invoice ${invoiceId}`,
              content: `
                <h2>Payment Confirmed</h2>
                <p>Hello ${user.name || user.username},</p>
                <p>Your payment has been successfully processed.</p>
                <div style="background-color: #d4edda; border: 1px solid #c3e6cb; padding: 15px; border-radius: 5px; margin: 20px 0;">
                  <p style="margin: 5px 0; color: #155724;"><strong>Invoice ID:</strong> ${invoiceId}</p>
                  <p style="margin: 5px 0; color: #155724;"><strong>Amount Paid:</strong> ${invoice.totalAmount} ${invoice.currency.toUpperCase()}</p>
                  <p style="margin: 5px 0; color: #155724;"><strong>Payment Date:</strong> ${new Date().toLocaleDateString()}</p>
                </div>`,
              isHtml: true,
              attachments: pdfAttachment ? [pdfAttachment] : [],
            });
          }
        } catch (emailError) {
          console.error(
            "Failed to send payment confirmation email:",
            emailError,
          );
        }

        res.json({
          success: true,
          message: "Payment confirmed successfully",
          invoice: updatedInvoice,
        });
      } catch (error) {
        console.error("Error confirming Manual or COD invoice payment:", error);
        res.status(500).json({ message: "Error confirming payment" });
      }
    },
  );
  // User old invoice export from CSV
  apiRouter.get(
    "/user/invoices/old/export",
    authenticateToken,
    async (req, res) => {
      try {
        const { email, startDate, endDate } = req.query;
        console.log("Old invoice export request:", {
          email,
          startDate,
          endDate,
        });
        if (!email || !startDate || !endDate) {
          return res
            .status(400)
            .json({ message: "Email, start date, and end date are required" });
        }
        const fs = await import("fs");
        const path = await import("path");
        const csvFilePath = path.join(
          process.cwd(),
          "uploads",
          "oldinvoices.csv",
        );
        if (!fs.existsSync(csvFilePath)) {
          console.log("CSV file not found at:", csvFilePath);
          return res
            .status(404)
            .json({ message: "Old invoice data not found" });
        }
        // Read and parse CSV file
        const csvContent = fs.readFileSync(csvFilePath, "utf-8");
        const lines = csvContent.split("\n");
        const header = lines[0];
        const dataLines = lines.slice(1);
        console.log(
          `Total lines in CSV: ${lines.length}, Data lines: ${dataLines.length}`,
        );
        // Get unique emails for debugging
        const uniqueEmails = new Set();
        const emailMatches = [];
        const dateMatches = [];

        // Filter data based on email and date range
        const filteredLines = dataLines.filter((line, index) => {
          if (!line.trim()) return false;

          // Parse CSV line - handle quoted fields properly
          const columns = [];
          let current = "";
          let inQuotes = false;

          for (let i = 0; i < line.length; i++) {
            const char = line[i];
            if (char === '"') {
              inQuotes = !inQuotes;
            } else if (char === "," && !inQuotes) {
              columns.push(current.trim());
              current = "";
            } else {
              current += char;
            }
          }
          columns.push(current.trim()); // Add the last column

          if (columns.length < 10) {
            console.log(
              `Skipping line ${index} - insufficient columns: ${columns.length}`,
            );
            return false;
          }

          const customerEmail = columns[3]?.replace(/"/g, "").trim(); // Column 3 is "Customer Email"
          const invoiceDateStr = columns[10]?.replace(/"/g, "").trim(); // Column 10 is "Invoice Date"

          uniqueEmails.add(customerEmail);

          // Check email match (case-insensitive)
          const emailMatch =
            customerEmail.toLowerCase() === email.toString().toLowerCase();
          if (emailMatch) {
            emailMatches.push({
              line: index,
              email: customerEmail,
              date: invoiceDateStr,
            });
          }
          // Check date range
          let dateMatch = true;
          if (
            invoiceDateStr &&
            invoiceDateStr !== "--" &&
            invoiceDateStr !== ""
          ) {
            try {
              // Try different date formats
              let invoiceDate;
              if (invoiceDateStr.includes("/")) {
                // Format: "July 22, 2025" or similar
                invoiceDate = new Date(invoiceDateStr);
              } else {
                invoiceDate = new Date(invoiceDateStr);
              }

              if (!isNaN(invoiceDate.getTime())) {
                const filterStartDate = new Date(startDate.toString());
                const filterEndDate = new Date(endDate.toString());
                filterEndDate.setHours(23, 59, 59, 999);

                dateMatch =
                  invoiceDate >= filterStartDate &&
                  invoiceDate <= filterEndDate;
                if (emailMatch && dateMatch) {
                  dateMatches.push({
                    line: index,
                    email: customerEmail,
                    date: invoiceDateStr,
                    parsed: invoiceDate,
                  });
                }
              } else {
                console.warn(
                  `Invalid date format on line ${index}:`,
                  invoiceDateStr,
                );
              }
            } catch (e) {
              console.warn(
                `Date parsing failed on line ${index}:`,
                invoiceDateStr,
                e.message,
              );
            }
          }

          return emailMatch && dateMatch;
        });

        // Debug information
        console.log(`Email matches found: ${emailMatches.length}`);
        console.log(`Date matches found: ${dateMatches.length}`);
        console.log(`Filtered lines: ${filteredLines.length}`);

        if (emailMatches.length > 0) {
          console.log("Sample email matches:", emailMatches.slice(0, 3));
        }
        if (dateMatches.length > 0) {
          console.log("Sample date matches:", dateMatches.slice(0, 3));
        }

        // Show available emails for debugging (first 10)
        const emailArray = Array.from(uniqueEmails).slice(0, 10);
        console.log("Available emails in CSV (first 10):", emailArray);

        if (filteredLines.length === 0) {
          return res.status(404).json({
            message: "No invoices found for the specified criteria",
            debug: {
              searchEmail: email,
              searchDateRange: `${startDate} to ${endDate}`,
              emailMatches: emailMatches.length,
              dateMatches: dateMatches.length,
              totalRecords: dataLines.filter((line) => line.trim()).length,
              sampleEmails: emailArray,
            },
          });
        }
        // Create filtered CSV content
        const filteredCsvContent = header + "\n" + filteredLines.join("\n");
        // Set response headers for CSV download
        res.setHeader("Content-Type", "text/csv");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="old-invoices-${email}-${startDate}-to-${endDate}.csv"`,
        );
        console.log(
          `Successfully exported ${filteredLines.length} old invoice records`,
        );
        res.send(filteredCsvContent);
      } catch (error) {
        console.error("Error exporting old invoices:", error);
        res.status(500).json({
          message: "Error exporting old invoices",
          error: error.message,
        });
      }
    },
  );

  // Payment Method Routes
  apiRouter.get(
    "/payment-methods",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const paymentMethods = await storage.getPaymentMethodsByUser(userId);
        res.json(paymentMethods);
      } catch (error) {
        console.error("Error fetching payment methods:", error);
        res.status(500).json({ message: "Error fetching payment methods" });
      }
    },
  );

  apiRouter.delete(
    "/payment-methods/:paymentMethodId",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        const { paymentMethodId } = req.params;

        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        // Verify the payment method belongs to the user
        const paymentMethods = await storage.getPaymentMethodsByUser(userId);
        const paymentMethod = paymentMethods.find(
          (pm) => pm.stripePaymentMethodId === paymentMethodId,
        );

        if (!paymentMethod) {
          return res.status(404).json({ message: "Payment method not found" });
        }

        // Try to detach from Stripe, but don't let Stripe errors prevent database deletion
        let stripeDetachmentSucceeded = false;
        try {
          await stripe.paymentMethods.detach(paymentMethodId);
          console.log(
            `✅ Successfully detached payment method ${paymentMethodId} from Stripe`,
          );
          stripeDetachmentSucceeded = true;
        } catch (stripeError: any) {
          console.log(
            `⚠️ Stripe detachment failed for payment method ${paymentMethodId}:`,
            stripeError.message,
          );

          if (stripeError.type === "StripeInvalidRequestError") {
            if (
              stripeError.message?.includes("not attached to a customer") ||
              stripeError.message?.includes("No such payment_method") ||
              stripeError.code === "resource_missing"
            ) {
              console.log(
                `💡 Payment method was already detached or doesn't exist in Stripe - this is fine`,
              );
            }
          }
          // Continue with database deletion regardless of Stripe error
        }

        // Always attempt database deletion
        console.log(
          `🗑️ Deleting payment method ${paymentMethodId} from database...`,
        );
        const dbDeletionSucceeded =
          await storage.deletePaymentMethod(paymentMethodId);

        if (dbDeletionSucceeded) {
          console.log(
            `✅ Successfully deleted payment method ${paymentMethodId} from database`,
          );
          res.json({
            message: "Payment method deleted successfully",
            stripeDetachmentSucceeded,
            databaseDeletionSucceeded: dbDeletionSucceeded,
          });
        } else {
          console.error(
            `❌ Failed to delete payment method ${paymentMethodId} from database`,
          );
          res
            .status(500)
            .json({ message: "Failed to delete payment method from database" });
        }
      } catch (error) {
        console.error("❌ Unexpected error deleting payment method:", error);
        res.status(500).json({ message: "Error deleting payment method" });
      }
    },
  );

  apiRouter.post(
    "/save-payment-method",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        const {
          paymentMethodId,
          updateExistingSubscriptions = false,
          convertCODToStripe = false,
        } = req.body;

        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        // Get payment method details from Stripe
        const paymentMethod =
          await stripe.paymentMethods.retrieve(paymentMethodId);

        // Create or get Stripe customer
        let user = await storage.getUser(userId);
        let stripeCustomerId = user?.stripeCustomerId;

        if (!stripeCustomerId) {
          const customer = await stripe.customers.create({
            email: user?.email,
            name: user?.name || user?.username,
          });
          stripeCustomerId = customer.id;
          await storage.updateUserStripeCustomerId(userId, customer.id);
        }

        // Attach payment method to customer
        await stripe.paymentMethods.attach(paymentMethodId, {
          customer: stripeCustomerId,
        });

        // Check if payment method already exists
        const existingMethods = await storage.getPaymentMethodsByUser(userId);
        const methodExists = existingMethods.some(
          (pm) => pm.stripePaymentMethodId === paymentMethodId,
        );

        // Save to database only if it doesn't exist
        if (!methodExists) {
          await storage.createPaymentMethod({
            userId,
            stripePaymentMethodId: paymentMethodId,
            last4: paymentMethod.card?.last4 || "",
            brand: paymentMethod.card?.brand || "",
            expMonth: paymentMethod.card?.exp_month || 0,
            expYear: paymentMethod.card?.exp_year || 0,
            isDefault: false,
          });
        }

        let codConversionResult = null;

        // Convert COD orders to Stripe if requested
        if (convertCODToStripe) {
          try {
            const { codToStripeConverter } = await import(
              "./codToStripeConverter"
            );
            codConversionResult =
              await codToStripeConverter.convertUserCODOrdersToStripe(
                userId,
                paymentMethodId,
                stripeCustomerId,
              );
            console.log(`COD Conversion Result:`, codConversionResult);
          } catch (conversionError) {
            console.error(
              "Error converting COD orders to Stripe:",
              conversionError,
            );
            codConversionResult = {
              success: false,
              convertedOrders: [],
              errors: [{ error: conversionError.message }],
            };
          }
        }

        // Update existing subscriptions if requested
        if (updateExistingSubscriptions) {
          try {
            if (stripeCustomerId) {
              // Get all active subscriptions for this customer
              const subscriptions = await stripe.subscriptions.list({
                customer: stripeCustomerId,
                status: "active",
              });

              // Update each subscription to use the new payment method
              for (const subscription of subscriptions.data) {
                await stripe.subscriptions.update(subscription.id, {
                  default_payment_method: paymentMethodId,
                });
                console.log(
                  `Updated subscription ${subscription.id} to use new payment method ${paymentMethodId}`,
                );
              }

              console.log(
                `Updated ${subscriptions.data.length} subscriptions with new payment method`,
              );
            }
          } catch (subscriptionUpdateError) {
            console.error(
              "Error updating subscriptions with new payment method:",
              subscriptionUpdateError,
            );
            // Don't fail the payment method save if subscription update fails
          }
        }

        res.json({
          message: "Payment method saved successfully",
          subscriptionsUpdated: updateExistingSubscriptions,
          codConversion: codConversionResult,
        });
      } catch (error) {
        console.error("Error saving payment method:", error);
        res.status(500).json({ message: "Error saving payment method" });
      }
    },
  );
  // COD Payment Status Route
  apiRouter.get("/settings/cod", async (req: Request, res: Response) => {
    try {
      const codSetting = await storage.getSetting("codPaymentEnabled");
      const isCodEnabled = codSetting?.value === "true";
      res.json({ isCodEnabled });
    } catch (error) {
      console.error("Error fetching COD status:", error);
      res.status(500).json({ isCodEnabled: false });
    }
  });
  // Checkout Routes
  apiRouter.post(
    "/create-checkout-session",
    authenticateToken,
    createCheckoutSession,
  );
  apiRouter.post("/orders/cod", authenticateToken, handleCODOrder);
  apiRouter.post("/orders/direct-debit", authenticateToken, handleDirectDebitOrder);
  apiRouter.post("/process-payment", authenticateToken, processPayment);
  apiRouter.post("/confirm-3ds-payment", authenticateToken, Confirm3dsPayment);
  // Auth routes
  app.post("/api/auth/login", login);
  app.post("/api/auth/register", register);
  app.post("/api/auth/magic-link", sendMagicLink);
  app.post("/api/auth/verify-magic-link", verifyMagicLink);
  app.post("/api/auth/forgot-password", forgotPassword);
  app.post("/api/auth/reset-password", resetPassword);
  app.post(
    "/api/auth/change-password",
    authenticateToken,
    async (req: Request, res: Response) => {
      const { auth } = await import("./auth");
      return auth.changePassword(req, res);
    },
  );
  // Cart sync routes
  apiRouter.post(
    "/user/sync-cart",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const { cart, promotionCode } = req.body;
        const cartToSave =
          cart && cart.items && cart.items.length > 0 ? cart : null;
        await storage.updateUser(userId, {
          savedCart: cartToSave,
          promotionCode: promotionCode || null,
        });

        res.json({ success: true, message: "Cart synced successfully" });
      } catch (error) {
        console.error("Error syncing cart:", error);
        res.status(500).json({ message: "Error syncing cart" });
      }
    },
  );

  apiRouter.get(
    "/user/get-saved-cart",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const user = await storage.getUser(userId);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        res.json({
          savedCart: user.savedCart || null,
          promotionCode: user.promotionCode || null,
        });
      } catch (error) {
        console.error("Error getting saved cart:", error);
        res.status(500).json({ message: "Error getting saved cart" });
      }
    },
  );
  // Registration flow routes
  app.post("/api/auth/register-step1", registerStep1);
  app.post("/api/auth/register-step2", registerStep2);
  app.post("/api/auth/register-step3", registerStep3);
  app.post("/api/auth/complete-registration", completeRegistration);
  app.get("/api/auth/registration-status/:tempId", getRegistrationStatus);
  app.delete(
    "/api/auth/delete-registration-document",
    deleteRegistrationDocument,
  );

  // Public product routes
  apiRouter.get("/products", async (req: Request, res: Response) => {
    try {
      console.log("🔍 Fetching products from database...");
      const products = await storage.getProducts();
      console.log(`📦 Found ${products.length} products in database`);
      // Fetch variants for each product
      const productsWithVariants = await Promise.all(
        products.map(async (product) => {
          const variants = await storage.getProductVariants(product.id);

          return {
            ...product,
            variants: variants || [],
          };
        }),
      );
      console.log(
        `✅ Returning ${productsWithVariants.length} products with variants`,
      );
      res.json(productsWithVariants);
    } catch (error) {
      console.error("Error fetching products:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get product by slug or ID
  app.get("/api/products/:identifier", async (req: Request, res: Response) => {
    try {
      const identifier = req.params.identifier;

      // Check if identifier is a number (ID) or string (slug)
      const isNumeric = /^\d+$/.test(identifier);

      let product;
      if (isNumeric) {
        const productId = parseInt(identifier);
        product = await storage.getProduct(productId);
      } else {
        product = await storage.getProductBySlug(identifier);
      }

      if (!product) {
        return res.status(404).json({ message: "Product not found" });
      }

      // Fetch variants for this product
      const variants = await storage.getProductVariants(product.id);

      const productWithVariants = {
        ...product,
        variants: variants || [],
      };

      res.json(productWithVariants);
    } catch (error) {
      console.error("Error fetching product:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Public bundle routes
  apiRouter.get("/bundles", async (req: Request, res: Response) => {
    try {
      const bundles = await storage.getBundles();
      res.json(bundles);
    } catch (error) {
      console.error("Error fetching bundles:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  apiRouter.get("/bundles/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid bundle ID" });
      }

      const bundle = await storage.getBundle(id);
      if (!bundle) {
        return res.status(404).json({ message: "Bundle not found" });
      }

      res.json(bundle);
    } catch (error) {
      console.error("Error fetching bundle:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Public blog routes
  apiRouter.get("/blog", async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 6;
      const offset = (page - 1) * limit;

      const posts = await storage.getBlogPosts();
      // Only return published posts for public API and filter by postType
      const publishedPosts = posts.filter(
        (post) => post.status === "published" && (post.postType === "blog" || !post.postType),
      );
      // Sort by published date, newest first
      const sortedPosts = publishedPosts.sort((a, b) => {
        const dateA = a.publishedDate ? new Date(a.publishedDate).getTime() : 0;
        const dateB = b.publishedDate ? new Date(b.publishedDate).getTime() : 0;
        return dateB - dateA;
      });
      // Generate slug for posts that don't have one
      const postsWithSlug = sortedPosts.map((post) => ({
        ...post,
        slug:
          post.slug ||
          post.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, ""),
      }));

      // Apply pagination
      const totalPosts = postsWithSlug.length;
      const totalPages = Math.ceil(totalPosts / limit);
      const paginatedPosts = postsWithSlug.slice(offset, offset + limit);

      res.json({
        posts: paginatedPosts,
        pagination: {
          currentPage: page,
          totalPages,
          totalPosts,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
          limit,
        },
      });
    } catch (error) {
      console.error("Error fetching blog posts:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Public knowledgebase routes
  apiRouter.get("/knowledgebase", async (req: Request, res: Response) => {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const offset = (page - 1) * limit;

      const posts = await storage.getBlogPosts();
      // Only return published knowledgebase posts
      const publishedPosts = posts.filter(
        (post) => post.status === "published" && post.postType === "knowledgebase",
      );
      // Sort by published date, newest first
      const sortedPosts = publishedPosts.sort((a, b) => {
        const dateA = a.publishedDate ? new Date(a.publishedDate).getTime() : 0;
        const dateB = b.publishedDate ? new Date(b.publishedDate).getTime() : 0;
        return dateB - dateA;
      });
      // Generate slug for posts that don't have one
      const postsWithSlug = sortedPosts.map((post) => ({
        ...post,
        slug:
          post.slug ||
          post.title
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/(^-|-$)/g, ""),
      }));

      // Apply pagination
      const totalPosts = postsWithSlug.length;
      const totalPages = Math.ceil(totalPosts / limit);
      const paginatedPosts = postsWithSlug.slice(offset, offset + limit);

      res.json({
        posts: paginatedPosts,
        pagination: {
          currentPage: page,
          totalPages,
          totalPosts,
          hasNextPage: page < totalPages,
          hasPrevPage: page > 1,
          limit,
        },
      });
    } catch (error) {
      console.error("Error fetching knowledgebase posts:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get knowledgebase article by slug or ID
  apiRouter.get("/knowledgebase/:identifier", async (req: Request, res: Response) => {
    try {
      const identifier = req.params.identifier;
      const isNumeric = /^\d+$/.test(identifier);

      let post;
      if (isNumeric) {
        const postId = parseInt(identifier);
        post = await storage.getBlogPost(postId);
      } else {
        post = await storage.getBlogPostBySlug(identifier);
      }

      if (!post) {
        return res.status(404).json({ message: "Article not found" });
      }

      // Only return published knowledgebase posts
      if (post.status !== "published" || post.postType !== "knowledgebase") {
        return res.status(404).json({ message: "Article not found" });
      }
      res.json(post);
    } catch (error) {
      console.error("Error fetching knowledgebase article:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Get blog post by slug or ID
  apiRouter.get("/blog/:identifier", async (req: Request, res: Response) => {
    try {
      const identifier = req.params.identifier;

      // Check if identifier is a number (ID) or string (slug)
      const isNumeric = /^\d+$/.test(identifier);

      let post;
      if (isNumeric) {
        const postId = parseInt(identifier);
        post = await storage.getBlogPost(postId);
      } else {
        post = await storage.getBlogPostBySlug(identifier);
      }

      if (!post) {
        return res.status(404).json({ message: "Blog post not found" });
      }

      // Only return published blog posts (not knowledgebase)
      if (post.status !== "published" || post.postType === "knowledgebase") {
        return res.status(404).json({ message: "Blog post not found" });
      }
      res.json(post);
    } catch (error) {
      console.error("Error fetching blog post:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // File upload route for logo and dark logo
  apiRouter.post(
    "/admin/upload/logo",
    authenticateToken,
    requireAdmin,
    upload.single("logo"),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        const objectPath = await uploadToObjectStorage(req.file, "logos");
        res.status(200).json({
          imageUrl: `/api/images/${objectPath}`, // Use new API endpoint
        });
      } catch (error) {
        console.error("Error uploading logo:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/upload/darkLogo",
    authenticateToken,
    requireAdmin,
    upload.single("darkLogo"), // Corrected field name
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        const objectPath = await uploadToObjectStorage(req.file, "logos");
        return res.status(200).json({
          imageUrl: `/api/images/${objectPath}`, // Use new API endpoint
        });
      } catch (error) {
        console.error("Error uploading dark logo:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/upload/favicon",
    authenticateToken,
    requireAdmin,
    upload.single("favicon"),
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }

        const objectPath = await uploadToObjectStorage(req.file, "logos");

        return res.status(200).json({
          imageUrl: `/api/images/${objectPath}`, // Use new API endpoint
        });
      } catch (error) {
        console.error("Error uploading favicon:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // File upload route for product images
  apiRouter.post(
    "/upload/product-image",
    authenticateToken,
    requireAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      console.log("Product image upload request received");
      console.log("Request headers:", req.headers);
      console.log("Request content-type:", req.get("content-type"));
      upload.single("productImage")(req, res, (err) => {
        if (err) {
          console.error("Multer error:", err);
          return res.status(400).json({ message: err.message });
        }
        console.log("Request file:", req.file);
        console.log("Request body:", req.body);
        if (!req.file) {
          console.log("No file found in request");
          return res.status(400).json({ message: "No file uploaded" });
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }

        console.log(
          `🔄 Uploading product image: ${req.file.originalname}, size: ${req.file.buffer.length} bytes`,
        );

        if (!req.file.buffer || req.file.buffer.length === 0) {
          return res.status(400).json({
            success: false,
            message: "Empty file buffer - please try uploading again",
          });
        }

        const objectPath = await uploadToObjectStorage(req.file, "products");
        console.log(
          `✅ Product image uploaded to Object Storage: ${objectPath}`,
        );

        // Return the clean Object Storage path (without /uploads/ prefix)
        res.json({
          success: true,
          message: "Image uploaded successfully",
          imagePath: objectPath, // Clean path: "products/filename"
          imageUrl: `/api/images/${objectPath}`, // Full API URL
          filename: objectPath.split("/")[1],
        });
      } catch (error) {
        console.error("Error uploading product image:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // File upload route for blog images
  apiRouter.post(
    "/upload/blog-image",
    authenticateToken,
    requireAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      console.log("Blog image upload request received");
      upload.single("blogImage")(req, res, (err) => {
        if (err) {
          console.error("Multer error:", err);
          return res.status(400).json({ message: err.message });
        }
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }

        const objectPath = await uploadToObjectStorage(req.file, "blog");
        console.log(`Blog image uploaded to Object Storage: ${objectPath}`);

        // Return the file path that can be used in the blog creation/update
        return res.status(200).json({
          imagePath: objectPath.split("/")[1], // Extract filename from path
          imageUrl: `/api/images/${objectPath}`, // Use new API endpoint
        });
      } catch (error) {
        console.error("Error uploading blog image:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // File upload route for delivery proof
  apiRouter.post(
    "/upload/delivery-proof",
    authenticateToken,
    requireAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      console.log("Delivery proof upload request received");
      upload.single("deliveryProof")(req, res, (err) => {
        if (err) {
          console.error("Multer error:", err);
          return res.status(400).json({ message: err.message });
        }
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }

        const objectPath = await uploadToObjectStorage(
          req.file,
          "delivery-proofs",
        );
        console.log(`Delivery proof uploaded to Object Storage: ${objectPath}`);

        // Return the file path that can be used in the order update
        return res.status(200).json({
          imagePath: objectPath.split("/")[1], // Extract filename from path
          imageUrl: `/api/images/${objectPath}`, // Use new API endpoint
        });
      } catch (error) {
        console.error("Error uploading delivery proof:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Admin product routes
  apiRouter.post(
    "/admin/products",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        console.log(
          "Creating product with data:",
          JSON.stringify(req.body, null, 2),
        );
        const validatedData = insertProductSchema.parse(req.body);
        console.log(
          "Validated product data:",
          JSON.stringify(validatedData, null, 2),
        );
        const product = await storage.createProduct(validatedData);
        console.log("Product created successfully:", product);
        res.status(201).json(product);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          console.error("Validation error:", validationError.message);
          return res.status(400).json({ message: validationError.message });
        }
        console.error("Error creating product:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.put(
    "/admin/products/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid product ID" });
        }

        const product = await storage.getProduct(id);
        if (!product) {
          return res.status(404).json({ message: "Product not found" });
        }

        // Validate the update data using the schema
        const validatedData = insertProductSchema.parse(req.body);
        // Update the product with validated data
        const updatedProduct = await storage.updateProduct(id, validatedData);
        res.json(updatedProduct);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          return res.status(400).json({ message: validationError.message });
        }
        console.error("Error updating product:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/products/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid product ID" });
        }

        const product = await storage.getProduct(id);
        if (!product) {
          return res.status(404).json({ message: "Product not found" });
        }

        await storage.deleteProduct(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting product:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Admin bundle routes
  apiRouter.get(
    "/admin/bundles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const bundles = await storage.getBundles();
        res.json(bundles);
      } catch (error) {
        console.error("Error fetching bundles:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/bundles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        console.log(
          "Creating bundle with request:",
          JSON.stringify(req.body, null, 2),
        );
        // Get the actual data from request body
        let requestData = req.body;
        // If the request body has a nested structure, extract the actual data
        if (requestData.body && typeof requestData.body === "string") {
          try {
            requestData = JSON.parse(requestData.body);
          } catch (parseError) {
            console.error("Error parsing request body:", parseError);
            return res
              .status(400)
              .json({ message: "Invalid JSON in request body" });
          }
        }

        console.log(
          "Parsed request data:",
          JSON.stringify(requestData, null, 2),
        );

        // Extract items separately as they're not part of the main bundle schema
        const { items, ...bundleDataWithoutItems } = requestData;

        console.log(
          "Bundle data without items:",
          JSON.stringify(bundleDataWithoutItems, null, 2),
        );

        const validatedData = insertBundleSchema.parse(bundleDataWithoutItems);
        console.log(
          "Validated bundle data:",
          JSON.stringify(validatedData, null, 2),
        );

        // Add items back to the validated data
        const bundleDataWithItems = {
          ...validatedData,
          items: items || [],
        };

        console.log(
          "Bundle data with items:",
          JSON.stringify(bundleDataWithItems, null, 2),
        );
        const bundle = await storage.createBundle(bundleDataWithItems);
        res.status(201).json(bundle);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          console.error("Bundle validation error:", validationError.message);
          console.error("Raw validation errors:", error.errors);
          return res.status(400).json({ message: validationError.message });
        }
        console.error("Error creating bundle:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.put(
    "/admin/bundles/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid bundle ID" });
        }
        const bundle = await storage.getBundle(id);
        if (!bundle) {
          return res.status(404).json({ message: "Bundle not found" });
        }
        console.log(
          "Updating bundle with request:",
          JSON.stringify(req.body, null, 2),
        );
        // Get the actual data from request body
        let requestData = req.body;
        // If the request body has a nested structure, extract the actual data
        if (requestData.body && typeof requestData.body === "string") {
          try {
            requestData = JSON.parse(requestData.body);
          } catch (parseError) {
            console.error("Error parsing request body:", parseError);
            return res
              .status(400)
              .json({ message: "Invalid JSON in request body" });
          }
        }
        console.log(
          "Parsed request data:",
          JSON.stringify(requestData, null, 2),
        );

        // Extract items separately as they're not part of the main bundle schema
        const { items, ...bundleDataWithoutItems } = requestData;

        console.log(
          "Bundle data without items:",
          JSON.stringify(bundleDataWithoutItems, null, 2),
        );

        const validatedData = insertBundleSchema.parse(bundleDataWithoutItems);
        console.log(
          "Validated bundle data:",
          JSON.stringify(validatedData, null, 2),
        );
        // Add items back to the validated data
        const bundleDataWithItems = {
          ...validatedData,
          items: items || [],
        };

        console.log(
          "Bundle data with items:",
          JSON.stringify(bundleDataWithItems, null, 2),
        );

        const updatedBundle = await storage.updateBundle(
          id,
          bundleDataWithItems,
        );
        res.json(updatedBundle);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          console.error("Bundle validation error:", validationError.message);
          console.error("Raw validation errors:", error.errors);
          return res.status(400).json({ message: validationError.message });
        }
        console.error("Error updating bundle:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Rental Agreement Routes
  apiRouter.get(
    "/rental-agreement/terms",
    async (req: Request, res: Response) => {
      try {
        const terms = await storage.getAgreementTerms();
        res.json(terms);
      } catch (error) {
        console.error("Error fetching agreement terms:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/rental-agreement/sign",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const {
          orderId,
          digitalSignature,
          drawnSignature,
          signatureMethod,
          witnessEmail,
          agreedTerms,
        } = req.body;

        console.log(
          "Rental agreement sign request body:",
          JSON.stringify(req.body, null, 2),
        );
        console.log("User ID:", userId);

        // Validate required fields
        if (!orderId) {
          console.log("Missing orderId in request");
          return res.status(400).json({
            message:
              "Order ID is required to sign the rental agreement. Please access this page from your order confirmation.",
          });
        }

        if (
          !digitalSignature ||
          typeof digitalSignature !== "string" ||
          !digitalSignature.trim()
        ) {
          console.log("Missing or invalid digital signature");
          return res
            .status(400)
            .json({ message: "Digital signature is required" });
        }
        // Convert orderId to number if it's a string
        const orderIdNumber =
          typeof orderId === "string" ? parseInt(orderId) : orderId;
        if (isNaN(orderIdNumber)) {
          console.log("Invalid orderId format:", orderId);
          return res.status(400).json({ message: "Invalid order ID format" });
        }
        // Verify order exists and belongs to user
        const order = await storage.getOrder(orderIdNumber);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }
        if (order.userId !== userId) {
          return res
            .status(403)
            .json({ message: "Order does not belong to this user" });
        }
        // Check if agreement already exists for this order
        const existingAgreement =
          await storage.getRentalAgreementByOrder(orderId);
        if (existingAgreement) {
          return res
            .status(400)
            .json({ message: "Agreement already signed for this order" });
        }
        // Get current agreement terms to include in the signed agreement
        const terms = await storage.getAgreementTerms();
        const agreementText = terms
          .map((term) => `${term.title}\n${term.content}`)
          .join("\n\n");

        // Create the rental agreement
        const agreement = await storage.createRentalAgreement({
          userId,
          orderId,
          digitalSignature,
          drawnSignature,
          signatureMethod: signatureMethod || "type",
          witnessEmail,
          ipAddress: req.ip || req.connection.remoteAddress || "unknown",
          userAgent: req.get("User-Agent") || "unknown",
          agreementText,
        });

        // Generate PDF and send confirmation email
        try {
          const user = await storage.getUser(userId);
          const order = await storage.getOrder(orderId);

          if (user && order) {
            // Generate PDF of the signed agreement
            let pdfBuffer = null;
            try {
              const { generateRentalAgreementPDF } = await import(
                "./pdfGenerator"
              );
              pdfBuffer = await generateRentalAgreementPDF(agreement.id);
              console.log(
                `📄 Generated PDF for rental agreement #${agreement.id}`,
              );
            } catch (pdfError) {
              console.error(
                "Failed to generate rental agreement PDF:",
                pdfError,
              );
            }

            const { sendRentalAgreementConfirmation } = await import(
              "./emailService"
            );

            // Prepare PDF attachment if generated successfully
            const pdfAttachment = pdfBuffer
              ? {
                  filename: `rental-agreement-${agreement.id}.pdf`,
                  content: pdfBuffer,
                  contentType: "application/pdf",
                }
              : null;
            await sendRentalAgreementConfirmation(
              user.email!,
              {
                agreementId: agreement.id,
                orderId: order.id,
                signedAt: agreement.signedAt,
                digitalSignature: agreement.digitalSignature,
              },
              pdfAttachment,
            );

            // Send copy to witness if provided
            if (witnessEmail) {
              await sendRentalAgreementConfirmation(
                witnessEmail,
                {
                  agreementId: agreement.id,
                  orderId: order.id,
                  signedAt: agreement.signedAt,
                  digitalSignature: agreement.digitalSignature,
                  isWitnessCopy: true,
                },
                pdfAttachment,
              );
            }
          }
        } catch (emailError) {
          console.error(
            "Failed to send agreement confirmation email:",
            emailError,
          );
        }

        res.json({
          success: true,
          agreementId: agreement.id,
          message: "Rental agreement signed successfully",
        });
      } catch (error) {
        console.error("Error signing rental agreement:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/rental-agreement/user",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const agreements = await storage.getUserRentalAgreements(userId);
        res.json(agreements);
      } catch (error) {
        console.error("Error fetching user agreements:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/rental-agreement/:orderId",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        const orderId = parseInt(req.params.orderId);

        if (!userId || isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid request" });
        }

        // Verify user owns this order
        const order = await storage.getOrder(orderId);
        if (!order) {
          console.log(`Order ${orderId} not found`);
          return res.status(404).json({ message: "Order not found" });
        }

        if (order.userId !== userId) {
          console.log(
            `Order ownership validation failed: Order ${orderId} belongs to user ${order.userId}, but current user is ${userId}`,
          );
          return res.status(403).json({
            message:
              "You are not authorized to access this order's rental agreement",
          });
        }

        const agreement = await storage.getRentalAgreementByOrder(orderId);
        res.json(agreement);
      } catch (error) {
        console.error("Error fetching agreement:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // User PDF download endpoint for rental agreements
  apiRouter.get(
    "/user/rental-agreements/:id/pdf",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const agreementId = parseInt(req.params.id);
        const userId = req.user?.id;

        if (isNaN(agreementId) || !userId) {
          return res.status(400).json({ message: "Invalid request" });
        }

        // Get the agreement and verify ownership
        const agreement = await storage.getRentalAgreementById(agreementId);
        if (!agreement) {
          return res
            .status(404)
            .json({ message: "Rental agreement not found" });
        }

        if (agreement.userId !== userId) {
          return res.status(403).json({ message: "Access denied" });
        }

        // Generate PDF
        const pdfBuffer =
          await pdfGenerator.generateRentalAgreementPDF(agreementId);

        // Set response headers
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="rental-agreement-${agreementId}.pdf"`,
        );
        res.setHeader("Content-Length", pdfBuffer.length);

        // Send PDF
        res.send(pdfBuffer);
      } catch (error) {
        console.error("Error generating rental agreement PDF:", error);
        res.status(500).json({ message: "Error generating PDF" });
      }
    },
  );

  // Admin route to fetch all rental agreements
  apiRouter.get(
    "/admin/rental-agreements",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        console.log("Fetching all rental agreements for admin...");
        const agreements = await storage.getAllRentalAgreements();
        res.json(agreements);
      } catch (error) {
        console.error("Error fetching rental agreements:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Get orders without signed rental agreements
  apiRouter.get(
    "/admin/orders/unsigned-agreements",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orders = await storage.getOrdersWithoutSignedAgreements();
        res.json(orders);
      } catch (error) {
        console.error(
          "Error fetching orders without signed agreements:",
          error,
        );
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Send rental agreement reminder email (manual trigger)
  apiRouter.post(
    "/admin/send-agreement-reminder/:orderId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        // Get order details
        const order = await storage.getOrder(orderId);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }

        // Check if agreement is already signed
        const existingAgreement =
          await storage.getRentalAgreementByOrder(orderId);
        if (existingAgreement) {
          return res.status(400).json({
            message: "Rental agreement already signed for this order",
          });
        }

        // Get user details
        const user = await storage.getUser(order.userId);
        if (!user || !user.email) {
          return res
            .status(404)
            .json({ message: "User not found or no email available" });
        }

        // Parse order items
        const items =
          typeof order.items === "string"
            ? JSON.parse(order.items)
            : order.items;

        // Send reminder email
        const { sendRentalAgreementReminderEmail } = await import(
          "./emailService"
        );
        await sendRentalAgreementReminderEmail(user.email, {
          orderId: order.id,
          userName: user.name || user.username,
          totalAmount: parseFloat(order.totalAmount.toString()),
          currency: order.currency || "USD",
          items: items,
        });

        res.json({
          success: true,
          message: `Rental agreement reminder sent to ${user.email}`,
        });
      } catch (error) {
        console.error("Error sending rental agreement reminder:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.patch(
    "/admin/rental-agreements/:id/status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const agreementId = parseInt(req.params.id);
        const { status, terminationReason } = req.body;

        if (isNaN(agreementId)) {
          return res.status(400).json({ message: "Invalid agreement ID" });
        }

        if (
          !["active", "completed", "terminated", "breached"].includes(status)
        ) {
          return res.status(400).json({
            message:
              "Invalid status. Must be active, completed, terminated, or breached",
          });
        }

        const updated = await storage.updateAgreementStatus(
          agreementId,
          status,
          terminationReason,
        );

        if (!updated) {
          return res
            .status(404)
            .json({ message: "Rental agreement not found" });
        }

        res.json({
          message: "Agreement status updated successfully",
          agreement: updated,
        });
      } catch (error) {
        console.error("Error updating agreement status:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Admin PDF download endpoint for rental agreements
  apiRouter.get(
    "/admin/rental-agreements/:id/pdf",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const agreementId = parseInt(req.params.id);

        if (isNaN(agreementId)) {
          return res.status(400).json({ message: "Invalid agreement ID" });
        }

        // Get the agreement
        const agreement = await storage.getRentalAgreementById(agreementId);
        if (!agreement) {
          return res
            .status(404)
            .json({ message: "Rental agreement not found" });
        }

        // Generate PDF
        const pdfBuffer =
          await pdfGenerator.generateRentalAgreementPDF(agreementId);

        // Set response headers
        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="rental-agreement-${agreementId}.pdf"`,
        );
        res.setHeader("Content-Length", pdfBuffer.length);

        // Send PDF
        res.send(pdfBuffer);
      } catch (error) {
        console.error(
          "Error generating rental agreement PDF for admin:",
          error,
        );
        res.status(500).json({ message: "Error generating PDF" });
      }
    },
  );
  // Admin routes for managing agreement terms
  apiRouter.get(
    "/admin/rental-agreement/terms",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        console.log("Fetching agreement terms from database...");
        const terms = await storage.getAgreementTerms();
        console.log("Raw terms from database:", terms);

        // Ensure we always return a valid array with proper structure
        const validTerms = Array.isArray(terms)
          ? terms.map((term) => ({
              id: term.id,
              termType: term.termType,
              title: term.title,
              content: term.content,
              isActive: term.isActive,
              orderIndex: term.orderIndex,
              version: term.version,
              createdAt: term.createdAt,
              updatedAt: term.updatedAt,
            }))
          : [];

        console.log("Returning formatted agreement terms:", validTerms);
        res.setHeader("Content-Type", "application/json");
        res.json(validTerms);
      } catch (error) {
        console.error("Error fetching all agreement terms:", error);
        res.status(500).json({
          message: "Internal server error",
          error: error.message,
        });
      }
    },
  );

  apiRouter.post(
    "/admin/rental-agreement/terms",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { termType, title, content, orderIndex, version, isActive } =
          req.body;

        console.log("Creating agreement term with data:", req.body);

        if (!termType || !title || !content) {
          return res.status(400).json({
            message:
              "Missing required fields: termType, title, and content are required",
          });
        }

        // Basic validation for termType (must be a non-empty string)
        if (typeof termType !== "string" || termType.trim().length === 0) {
          return res.status(400).json({
            message: "termType must be a non-empty string",
          });
        }

        const term = await storage.createAgreementTerm({
          termType,
          title,
          content,
          version: version || "1.0",
          orderIndex: orderIndex || 0,
          isActive: isActive !== undefined ? isActive : true,
        });

        console.log("Created agreement term:", term);
        res.status(201).json(term);
      } catch (error) {
        console.error("Error creating agreement term:", error);
        res.status(500).json({
          message: "Internal server error",
          error: error.message,
        });
      }
    },
  );

  apiRouter.put(
    "/admin/rental-agreement/terms/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        const { title, content, isActive, orderIndex } = req.body;

        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid term ID" });
        }

        const updated = await storage.updateAgreementTerm(id, {
          title,
          content,
          isActive,
          orderIndex,
        });

        if (!updated) {
          return res.status(404).json({ message: "Agreement term not found" });
        }

        res.json(updated);
      } catch (error) {
        console.error("Error updating agreement term:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // User Agreement Acceptance Routes
  apiRouter.get(
    "/user/agreement-status",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const acceptance = await storage.getUserAgreementAcceptance(userId);

        res.json({
          hasAccepted: !!acceptance,
          acceptance: acceptance || null,
        });
      } catch (error) {
        console.error("Error checking agreement status:", error);
        res.status(500).json({
          message: "Error checking agreement status",
          error: error.message,
        });
      }
    },
  );

  apiRouter.post(
    "/user/accept-agreement",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const {
          ipAddress,
          deviceName,
          browserName,
          userAgent,
          platform,
          screenResolution,
          timezone,
          agreementText,
          activePlans,
          monthlyInvoices,
        } = req.body;

        const acceptance = await storage.createUserAgreementAcceptance({
          userId,
          ipAddress,
          deviceName,
          browserName,
          userAgent,
          platform,
          screenResolution,
          timezone,
          agreementText,
          activePlans,
          monthlyInvoices,
        });

        res.json({
          success: true,
          message: "Agreement accepted successfully",
          acceptance,
        });
      } catch (error) {
        console.error("Error accepting agreement:", error);
        res.status(500).json({ message: "Error accepting agreement" });
      }
    },
  );

  // Admin routes for viewing agreement acceptances
  apiRouter.get(
    "/admin/agreement-acceptances",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const acceptances = await storage.getAllUserAgreementAcceptances();
        res.json(acceptances);
      } catch (error) {
        console.error("Error fetching agreement acceptances:", error);
        res
          .status(500)
          .json({ message: "Error fetching agreement acceptances" });
      }
    },
  );

  apiRouter.get(
    "/admin/agreement-acceptance/:id/pdf",
    (req: Request, res: Response, next: NextFunction) => {
      // Support token via query parameter for PDF downloads
      if (req.query.token && !req.headers.authorization) {
        req.headers.authorization = `Bearer ${req.query.token}`;
      }
      authenticateToken(req, res, next);
    },
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const acceptanceId = parseInt(req.params.id);
        const { pdfGenerator } = await import("./pdfGenerator");
        const pdfBuffer =
          await pdfGenerator.generateAgreementAcceptancePDF(acceptanceId);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="agreement-acceptance-${acceptanceId}.pdf"`,
        );
        res.send(pdfBuffer);
      } catch (error) {
        console.error("Error generating agreement acceptance PDF:", error);
        res.status(500).json({ message: "Error generating PDF" });
      }
    },
  );
  // Admin bundle routes
  apiRouter.delete(
    "/admin/bundles/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid bundle ID" });
        }

        const bundle = await storage.getBundle(id);
        if (!bundle) {
          return res.status(404).json({ message: "Bundle not found" });
        }

        await storage.deleteBundle(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting bundle:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Bundle Categories routes
  apiRouter.get(
    "/admin/bundle-categories",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const categories = await storage.getBundleCategories();
        res.json(categories);
      } catch (error) {
        console.error("Error fetching bundle categories:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // public bundle category routes
  apiRouter.get("/bundle-categories", async (req: Request, res: Response) => {
    try {
      const categories = await storage.getBundleCategories();
      res.json(categories);
    } catch (error) {
      console.error("Error fetching bundle categories:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });
  apiRouter.post(
    "/admin/bundle-categories",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { name, description, status } = req.body;

        if (!name) {
          return res.status(400).json({ message: "Category name is required" });
        }

        const category = await storage.createBundleCategory({
          name,
          description,
          status: status || "active",
        });

        res.status(201).json(category);
      } catch (error) {
        console.error("Error creating bundle category:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.put(
    "/admin/bundle-categories/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid category ID" });
        }

        const { name, description, status } = req.body;
        const category = await storage.updateBundleCategory(id, {
          name,
          description,
          status,
        });

        if (!category) {
          return res.status(404).json({ message: "Category not found" });
        }

        res.json(category);
      } catch (error) {
        console.error("Error updating bundle category:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/bundle-categories/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid category ID" });
        }

        await storage.deleteBundleCategory(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting bundle category:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.post(
    "/admin/bundles/:id/items",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const bundleId = parseInt(req.params.id);
        if (isNaN(bundleId)) {
          return res.status(400).json({ message: "Invalid bundle ID" });
        }

        const validatedData = insertBundleItemSchema.parse({
          ...req.body,
          bundleId,
        });
        const item = await storage.addBundleItem(validatedData);
        res.status(201).json(item);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          return res.status(400).json({ message: validationError.message });
        }
        console.error("Error adding bundle item:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/bundles/:bundleId/items/:productId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const bundleId = parseInt(req.params.bundleId);
        const productId = parseInt(req.params.productId);

        if (isNaN(bundleId) || isNaN(productId)) {
          return res.status(400).json({ message: "Invalid IDs" });
        }

        await storage.removeBundleItem(bundleId, productId);
        res.status(204).send();
      } catch (error) {
        console.error("Error removing bundle item:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Admin blog routes
  apiRouter.get(
    "/admin/blog",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const posts = await storage.getBlogPosts();
        res.json(posts);
      } catch (error) {
        console.error("Error fetching all blog posts:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/blog",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        // Parse publishedDate to ensure it's a Date object
        const { publishedDate, ...rest } = req.body;
        const parsedPublishedDate = (publishedDate && publishedDate !== "")
          ? new Date(publishedDate)
          : null;

        // Prepare create data
        const createData: any = {
          ...rest,
        };

        // Handle publishedDate
        createData.publishedDate = (publishedDate && publishedDate !== "")
          ? new Date(publishedDate)
          : null;

        // Handle imageUrl specifically
        if (createData.imageUrl === "" || createData.imageUrl === undefined) {
          createData.imageUrl = null;
        }
        
        // Handle slug specifically
        if (createData.slug === "") {
          delete createData.slug;
        }

        console.log("Creating blog post with data:", createData);
        const post = await storage.createBlogPost(createData);

        res.status(201).json(post);
      } catch (error) {
        console.error("Error creating blog post:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Add GET endpoint for admin blog post
  apiRouter.get(
    "/admin/blog/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid blog post ID" });
        }

        const post = await storage.getBlogPost(id);
        if (!post) {
          return res.status(404).json({ message: "Blog post not found" });
        }

        res.json(post);
      } catch (error) {
        console.error("Error fetching blog post:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Update blog post
  apiRouter.put(
    "/admin/blog/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid blog post ID" });
        }

        const post = await storage.getBlogPost(id);
        if (!post) {
          return res.status(404).json({ message: "Blog post not found" });
        }

        // Parse publishedDate to ensure it's a Date object
        const { publishedDate, ...rest } = req.body;
        const parsedPublishedDate = (publishedDate && publishedDate !== "")
          ? new Date(publishedDate)
          : null;

        // Check if image is being updated and clean up old image from Object Storage
        if (rest.imageUrl && post.imageUrl && rest.imageUrl !== post.imageUrl) {
          try {
            // Extract object path from old URL
            let objectPath = "";

            if (post.imageUrl.startsWith("/api/images/")) {
              // Format: "/api/images/blog/blog-123-456.jpg"
              const urlParts = post.imageUrl.split("/api/images/")[1];
              objectPath = urlParts; // This gives us "blog/blog-123-456.jpg"
            } else if (post.imageUrl.includes("/blog/")) {
              // Format: "/uploads/blog/blog-123-456.jpg" or similar
              const urlParts = post.imageUrl.split("/blog/");
              if (urlParts.length >= 2) {
                objectPath = `blog/${urlParts[1]}`;
              }
            } else if (post.imageUrl.startsWith("blog/")) {
              // Direct object path format: "blog/blog-123-456.jpg"
              objectPath = post.imageUrl;
            } else {
              // Try to extract filename and assume blog folder
              const filename = post.imageUrl.split("/").pop();
              if (filename && filename.includes("-")) {
                objectPath = `blog/${filename}`;
              }
            }

            if (objectPath) {
              const { deleteFile } = await import("./objectStorage");
              await deleteFile(objectPath);
              console.log(
                `Deleted old blog image from Object Storage: ${objectPath}`,
              );
            } else {
              console.warn(
                `Could not determine object path for old image URL: ${post.imageUrl}`,
              );
            }
          } catch (imageError) {
            console.error(
              "Error deleting old blog image from Object Storage:",
              imageError,
            );
            // Don't fail the update if image cleanup fails
          }
        }

        // Prepare update data
        const updateData: any = {
          ...rest,
        };

        // Handle publishedDate
        if (publishedDate !== undefined) {
          updateData.publishedDate = (publishedDate && publishedDate !== "")
            ? new Date(publishedDate)
            : null;
        }

        // Handle imageUrl specifically
        if (updateData.imageUrl === "") {
          updateData.imageUrl = null;
        }
        
        // Handle slug specifically
        if (updateData.slug === "") {
          delete updateData.slug;
        }

        console.log("Updating blog post with data:", updateData);
        const updatedPost = await storage.updateBlogPost(id, updateData);
        res.json(updatedPost);
      } catch (error) {
        console.error("Error updating blog post:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/blog/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid blog post ID" });
        }

        const post = await storage.getBlogPost(id);
        if (!post) {
          return res.status(404).json({ message: "Blog post not found" });
        }

        // Delete associated image file from Object Storage if it exists
        if (post.imageUrl) {
          try {
            // Extract object path from URL
            // URLs can be in format: "/api/images/blog/blog-123-456.jpg" or "blog/blog-123-456.jpg"
            let objectPath = "";

            if (post.imageUrl.startsWith("/api/images/")) {
              // Format: "/api/images/blog/blog-123-456.jpg"
              const urlParts = post.imageUrl.split("/api/images/")[1];
              objectPath = urlParts; // This gives us "blog/blog-123-456.jpg"
            } else if (post.imageUrl.includes("/blog/")) {
              // Format: "/uploads/blog/blog-123-456.jpg" or similar
              const urlParts = post.imageUrl.split("/blog/");
              if (urlParts.length >= 2) {
                objectPath = `blog/${urlParts[1]}`;
              }
            } else if (post.imageUrl.startsWith("blog/")) {
              // Direct object path format: "blog/blog-123-456.jpg"
              objectPath = post.imageUrl;
            } else {
              // Try to extract filename and assume blog folder
              const filename = post.imageUrl.split("/").pop();
              if (filename && filename.includes("-")) {
                objectPath = `blog/${filename}`;
              }
            }

            if (objectPath) {
              const { deleteFile } = await import("./objectStorage");
              await deleteFile(objectPath);
              console.log(
                `Deleted blog image from Object Storage: ${objectPath}`,
              );
            } else {
              console.warn(
                `Could not determine object path for image URL: ${post.imageUrl}`,
              );
            }
          } catch (imageError) {
            console.error(
              "Error deleting blog image from Object Storage:",
              imageError,
            );
            // Don't fail the deletion if image cleanup fails
          }
        }

        await storage.deleteBlogPost(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting blog post:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Admin user routes
  apiRouter.get(
    "/admin/users",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const users = await storage.getUsers();
        // Fetch billing and company information for each user
        const usersWithDetails = await Promise.all(
          users.map(async (user) => {
            const billingAddress = await storage.getBillingAddress(user.id);
            const companyInfo = await storage.getCompanyInformation(user.id);

            return {
              ...user,
              billingFullName: billingAddress?.fullName || null,
              billingMobileNumber: billingAddress?.mobileNumber || null,
              billingAddress: billingAddress?.address || null,
              billingCity: billingAddress?.city || null,
              billingCountry: billingAddress?.country || null,
              businessName: companyInfo?.businessName || null,
              vatNumber: companyInfo?.vatNumber || null,
              authorisedSignatoryName:
                companyInfo?.authorisedSignatoryName || null,
              authorisedSignatoryEmail:
                companyInfo?.authorisedSignatoryEmail || null,
              authorisedSignatoryDesignation:
                companyInfo?.authorisedSignatoryDesignation || null,
              ccEmail: companyInfo?.ccEmail || null,
              businessSize: companyInfo?.businessSize || null,
            };
          }),
        );

        res.json(usersWithDetails);
      } catch (error) {
        console.error("Error fetching users:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.put(
    "/admin/users/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        const updateData = req.body;

        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid user ID" });
        }

        // Remove id from updateData to avoid conflicts
        delete updateData.id;

        console.log(`Updating user ${id} with data:`, updateData);

        const updatedUser = await storage.updateUser(id, updateData);
        if (!updatedUser) {
          return res.status(404).json({ message: "User not found" });
        }
        // Fetch the complete user data including billing and company information
        const billingAddress = await storage.getBillingAddress(id);
        const companyInfo = await storage.getCompanyInformation(id);

        const completeUserData = {
          ...updatedUser,
          billingFullName: billingAddress?.fullName || null,
          billingMobileNumber: billingAddress?.mobileNumber || null,
          billingAddress: billingAddress?.address || null,
          billingCity: billingAddress?.city || null,
          billingCountry: billingAddress?.country || null,
          businessName: companyInfo?.businessName || null,
          vatNumber: companyInfo?.vatNumber || null,
          authorisedSignatoryName: companyInfo?.authorisedSignatoryName || null,
          authorisedSignatoryEmail:
            companyInfo?.authorisedSignatoryEmail || null,
          authorisedSignatoryDesignation:
            companyInfo?.authorisedSignatoryDesignation || null,
          ccEmail: companyInfo?.ccEmail || null,
          businessSize: companyInfo?.businessSize || null,
        };

        console.log(`Returning complete user data:`, completeUserData);
        res.json(completeUserData);
      } catch (error) {
        console.error("Error updating user:", error);
        res
          .status(500)
          .json({ message: "Internal server error", error: error.message });
      }
    },
  );

  apiRouter.delete(
    "/admin/users/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        await storage.deleteUser(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting user:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/users/:id/login-as",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        const user = await storage.getUser(id);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }
        const token = generateToken({
          id: user.id,
          username: user.username,
          isAdmin: user.isAdmin,
        });
        res.json({ token });
      } catch (error) {
        console.error("Error logging in as user:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Subscription routes
  apiRouter.get(
    "/user/subscriptions",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        console.log("Subscription route - User:", req.user);
        const userId = req.user?.id;
        if (!userId) {
          console.log("No user ID found in request");
          return res.status(401).json({ message: "Unauthorized" });
        }

        console.log("Fetching subscription for user ID:", userId);

        // Get all orders with subscription data
        const orders = await storage.getOrdersByUser(userId);
        const subscriptionOrders = orders.filter(
          (order) =>
            order.stripeSubscriptionId ||
            (order.paymentMethod &&
              order.monthlyAmount &&
              order.remainingPayments),
        );

        //console.log("Found subscription orders:", subscriptionOrders);

        if (!subscriptionOrders.length) {
          console.log("No subscription orders found in database");
          return res.json([]);
        }

        // Get user details
        const user = await storage.getUser(userId);
        const stripeCustomerId = user?.stripeCustomerId;

        // Get combined Stripe data once (if any Stripe subscriptions exist)
        let combinedStripeData = {
          subscription: null,
          pastInvoices: [],
          upcomingInvoice: null,
        };

        const stripeOrders = subscriptionOrders.filter(
          (order) => order.paymentMethod === "stripe",
        );
        if (stripeOrders.length > 0) {
          const firstStripeOrder = stripeOrders.find(
            (order) => order.stripeCustomerId,
          );
          if (firstStripeOrder?.stripeCustomerId) {
            try {
              // Get the customer's active subscription (should be only one now)
              const subscriptionsResponse = await stripe.subscriptions.list({
                customer: stripeCustomerId,
                status: "active",
                limit: 1,
                expand: ["data.default_payment_method"],
              });

              if (subscriptionsResponse.data.length > 0) {
                combinedStripeData.subscription = subscriptionsResponse.data[0];

                // Get all past invoices for the customer (combined)
                const invoicesResponse = await stripe.invoices.list({
                  customer: stripeCustomerId,
                  limit: 12,
                });
                combinedStripeData.pastInvoices = invoicesResponse.data;

                // Get upcoming combined invoice
                try {
                  combinedStripeData.upcomingInvoice =
                    await stripe.invoices.retrieveUpcoming({
                      customer: stripeCustomerId,
                    });
                } catch (error) {
                  console.error("Error fetching upcoming invoice:", error);
                }
              }
            } catch (error) {
              console.error("Error fetching combined Stripe data:", error);
            }
          }
        }

        // Process all subscriptions
        const allSubscriptions = await Promise.all(
          subscriptionOrders.map(async (subscriptionOrder) => {
            // Use combined Stripe data for all subscriptions
            const stripeSubscription = combinedStripeData.subscription;
            const pastInvoices = combinedStripeData.pastInvoices;
            const upcomingInvoice = combinedStripeData.upcomingInvoice;

            // Calculate total combined amount for display
            const totalCombinedAmount = stripeSubscription
              ? stripeSubscription.items.data.reduce(
                  (sum, item) => sum + item.price.unit_amount / 100,
                  0,
                )
              : subscriptionOrder.monthlyAmount;

            // Prepare subscription data
            return {
              id:
                subscriptionOrder.stripeSubscriptionId ||
                `order-${subscriptionOrder.id}`,
              orderId: subscriptionOrder.id,
              status:
                stripeSubscription?.status ||
                (subscriptionOrder.remainingPayments > 0
                  ? "active"
                  : "completed"),
              plan: "Combined Rental Plan",
              currentPeriodEnd: stripeSubscription?.current_period_end
                ? stripeSubscription.current_period_end * 1000
                : subscriptionOrder.nextBillingDate?.getTime() || Date.now(),
              amount: subscriptionOrder.monthlyAmount, // Individual subscription amount
              totalCombinedAmount: totalCombinedAmount, // Total combined amount
              currency: (
                stripeSubscription?.currency ||
                subscriptionOrder.currency ||
                "USD"
              ).toUpperCase(),
              pastInvoices: pastInvoices.map((invoice) => ({
                id: invoice.id,
                date: invoice.created * 1000,
                amount: invoice.amount_paid / 100,
                currency: invoice.currency.toUpperCase(),
                status: invoice.status,
                invoice_pdf: invoice.invoice_pdf,
                description: "Combined rental subscriptions",
              })),
              upcomingInvoice: upcomingInvoice
                ? {
                    id: upcomingInvoice.id,
                    date: upcomingInvoice.next_payment_attempt * 1000,
                    amount: upcomingInvoice.amount_due / 100,
                    currency: upcomingInvoice.currency.toUpperCase(),
                    status: "upcoming",
                    description: "Combined rental subscriptions",
                  }
                : null,
              nextBillingDate: subscriptionOrder.nextBillingDate,
              monthlyAmount: subscriptionOrder.monthlyAmount,
              rentalDuration: subscriptionOrder.rentalDuration,
              remainingPayments: subscriptionOrder.remainingPayments,
              paymentMethod: subscriptionOrder.paymentMethod,
              createdAt: subscriptionOrder.createdAt,
              items: subscriptionOrder.items,
              isCombinedBilling: true,
              stripeSubscriptionItemId:
                subscriptionOrder.stripeSubscriptionItemId,
            };
          }),
        );

        //console.log("Returning all subscriptions:", allSubscriptions);
        return res.json(allSubscriptions);
      } catch (error) {
        console.error("Error fetching subscription:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Document Upload routes
  apiRouter.post(
    "/documents/upload",
    authenticateToken,
    upload.single("file"),
    async (req: AuthRequest, res: Response) => {
      try {
        const { userId, documentType, notes, expiryDate } = req.body;
        const file = req.file;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        if (!file) {
          return res.status(400).json({ message: "No file uploaded" });
        }
        if (!documentType) {
          return res.status(400).json({ message: "Document type is required" });
        }

        // Upload to Object Storage
        const objectPath = await uploadToObjectStorage(
          file,
          "documents",
          parseInt(userId),
        );

        console.log(`Document uploaded to Object Storage: ${objectPath}`);

        // Check if there's an existing rejected document of the same type
        const existingDocument = await storage.getDocumentsByUser(
          parseInt(userId),
        );
        const rejectedDoc = existingDocument.find(
          (doc) =>
            doc.documentType === documentType && doc.status === "rejected",
        );

        let document;
        if (rejectedDoc) {
          // Update the existing rejected document instead of creating a new one
          document = await storage.updateDocument(rejectedDoc.id, {
            filePath: objectPath, // Store clean Object Storage path
            status: "pending",
            adminNotes: notes || null,
            uploadDate: new Date(),
            approvalDate: null,
            rejectionReason: null,
            expiryDate: expiryDate ? new Date(expiryDate) : null,
          });
        } else {
          // Create new document
          const documentData = {
            userId: parseInt(userId),
            documentType,
            filePath: objectPath, // Store clean Object Storage path
            status: "pending",
            adminNotes: notes || null,
            expiryDate: expiryDate ? new Date(expiryDate) : null,
          };

          const validatedData = insertDocumentUploadSchema.parse(documentData);
          document = await storage.createDocumentUpload(validatedData);
        }

        console.log("Document saved to database:", document);

        // Send admin notification email
        try {
          const { sendAdminDocumentNotificationEmail } = await import(
            "./emailService"
          );
          const user = await storage.getUser(parseInt(userId));
          if (user) {
            await sendAdminDocumentNotificationEmail(document, user);
            console.log(
              `📧 Admin notification email sent for document upload by user ${userId}`,
            );
          }
        } catch (emailError) {
          console.error("Failed to send admin notification email:", emailError);
          // Don't fail the upload if email fails
        }

// Fire-and-forget KYC assessment on new document upload
        triggerKycAssessment(parseInt(userId)).catch((err) => {
          console.error("KYC trigger failed:", err);
        });

        res.status(201).json({
          ...document,
          message: "Document uploaded successfully",
        });
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          console.error("Validation error:", validationError.message);
          return res.status(400).json({ message: validationError.message });
        }

        console.error("Error creating document upload:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/documents",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const documentData = { ...req.body, userId };
        const validatedData = insertDocumentUploadSchema.parse(documentData);
        const document = await storage.createDocumentUpload(validatedData);

        res.status(201).json(document);
      } catch (error) {
        if (error instanceof ZodError) {
          const validationError = fromZodError(error);
          return res.status(400).json({ message: validationError.message });
        }

        console.error("Error creating document upload:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/documents/user",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const documents = await storage.getDocumentsByUser(userId);
        res.json(documents);
      } catch (error) {
        console.error("Error fetching user documents:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/documents",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        // Get userId from query params for admin to filter by user
        const userId = req.query.userId
          ? parseInt(req.query.userId as string)
          : null;

        if (userId) {
          const documents = await storage.getDocumentsByUser(userId);
          res.json(documents);
        } else {
          // Return all documents in system grouped by users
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
            }),
          );

          //res.json(results);
          // Filter out users with no documents for cleaner admin view
          const usersWithDocuments = results.filter(
            (user) => user.documents.length > 0,
          );
          res.json(usersWithDocuments);
        }
      } catch (error) {
        console.error("Error fetching documents:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // change document status route
  apiRouter.patch(
    "/admin/documents/:id/status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const documentId = parseInt(req.params.id);
        const { status, adminNotes, deleteFile } = req.body;

        if (!documentId || isNaN(documentId)) {
          return res.status(400).json({ message: "Invalid document ID" });
        }

        if (!["pending", "approved", "rejected"].includes(status)) {
          return res.status(400).json({
            message:
              "Invalid status. Must be 'pending', 'approved', or 'rejected'",
          });
        }

        const adminUsername = (req as AuthRequest).user?.username || "Unknown";

        // Delete file from storage when rejecting (default to true for rejected documents)
        const shouldDeleteFile =
          status === "rejected" ? deleteFile !== false : false;

        const updatedDocument = await storage.updateDocumentStatus(
          documentId,
          status,
          adminNotes,
          adminUsername,
          undefined, // expiryDate is not used here
          shouldDeleteFile,
        );

        if (!updatedDocument) {
          return res.status(404).json({ message: "Document not found" });
        }

        // Send email notification to user if status is approved or rejected
        if (status === "approved" || status === "rejected") {
          try {
            // Get user details for email
            const user = await storage.getUser(updatedDocument.userId);
            if (user && user.email) {
              const documentDetails = {
                ...updatedDocument,
                adminNotes: adminNotes || updatedDocument.adminNotes,
              };

              if (status === "approved") {
                const { sendDocumentApprovalEmail } = await import(
                  "./emailService"
                );
                await sendDocumentApprovalEmail(user.email, documentDetails);
                console.log(
                  `📧 Document approval email sent for document ID ${documentId}`,
                );
              } else if (status === "rejected") {
                const { sendDocumentRejectionEmail } = await import(
                  "./emailService"
                );
                await sendDocumentRejectionEmail(user.email, documentDetails);
                console.log(
                  `📧 Document rejection email sent for document ID ${documentId}`,
                );
              }
            }
          } catch (emailError) {
            console.error("Failed to send document status email:", emailError);
            // Don't fail the status update if email fails
          }
        }

        res.json(updatedDocument);
      } catch (error) {
        console.error("Error updating document status:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Admin document upload route
  apiRouter.post(
    "/admin/documents/upload",
    authenticateToken,
    requireAdmin,
    (req: Request, res: Response, next: NextFunction) => {
      console.log("Admin document upload request received");
      upload.single("file")(req, res, (err) => {
        if (err) {
          console.error("Multer error:", err);
          return res.status(400).json({ message: err.message });
        }
        if (!req.file) {
          console.log("No file found in request");
          return res.status(400).json({ message: "No file uploaded" });
        }
        next();
      });
    },
    async (req: AuthRequest, res: Response) => {
      try {
        if (!req.file) {
          return res.status(400).json({ message: "No file uploaded" });
        }

        const { userId, documentType, notes, expiryDate } = req.body;

        if (!userId || !documentType) {
          return res.status(400).json({
            message: "User ID and document type are required",
          });
        }

        // Verify user exists
        const user = await storage.getUser(parseInt(userId));
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        // Upload to Object Storage
        const objectPath = await uploadToObjectStorage(
          req.file,
          "documents",
          parseInt(userId),
        );

        console.log(`Admin uploaded document to Object Storage: ${objectPath}`);

        // Create document record
        const document = await storage.createDocumentUpload({
          userId: parseInt(userId),
          documentType,
          filePath: objectPath,
          status: "pending",
          expiryDate: expiryDate ? new Date(expiryDate) : undefined,
          adminNotes: notes || null,
        });

        console.log(
          `Document record created by admin for user ${userId}:`,
          document,
        );

        res.status(201).json({
          success: true,
          message: "Document uploaded successfully",
          document,
        });
      } catch (error) {
        console.error("Error uploading document:", error);
        res.status(500).json({ message: "Error uploading document" });
      }
    },
  );
  // Language routes
  apiRouter.get(
    "/languages/:languageCode",
    async (req: Request, res: Response) => {
      try {
        const languageCode = req.params.languageCode || "en";
        console.log(`Fetching translations for language: ${languageCode}`);

        const { translationManager } = await import("./translationManager");
        const translations = translationManager.getTranslations(languageCode);
        console.log(
          `Found ${Object.keys(translations).length} translation strings for ${languageCode}`,
        );

        // If no translations found, return default fallback data
        if (Object.keys(translations).length === 0) {
          console.log(
            `No translations found for ${languageCode}, returning default fallbacks`,
          );
          const defaultTranslations = {
            "nav.home": "Home",
            "nav.browse": "Browse",
            "nav.blog": "Blog",
            "nav.contact": "Contact",
            "nav.my_account": "My Account",
            "nav.admin": "Admin",
            "nav.signin": "Sign In",
            "nav.signout": "Sign Out",
          };
          return res.json(defaultTranslations);
        }

        res.json(translations);
      } catch (error) {
        console.error("Error fetching language strings:", error);

        // Return fallback translations instead of error
        const fallbackTranslations = {
          "nav.home": "Home",
          "nav.browse": "Browse",
          "nav.blog": "Blog",
          "nav.contact": "Contact",
          "nav.my_account": "My Account",
          "nav.admin": "Admin",
          "nav.signin": "Sign In",
          "nav.signout": "Sign Out",
        };

        res.json(fallbackTranslations);
      }
    },
  );

  // Get translations for a specific language (admin)
  apiRouter.get(
    "/admin/languages/:languageCode",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode } = req.params;
        const { translationManager } = await import("./translationManager");
        const translations =
          await translationManager.getTranslations(languageCode);
        // Convert to array format expected by the admin UI
        const translationArray = Object.entries(translations).map(
          ([key, value]) => ({
            stringKey: key,
            stringValue: value,
            languageCode: languageCode,
          }),
        );
        console.log(
          `Fetched ${translationArray.length} translations for ${languageCode}`,
        );
        res.json(translationArray);
      } catch (error) {
        console.error("Error fetching translations:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Get all translations for admin management
  apiRouter.get(
    "/admin/languages",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { translationManager } = await import("./translationManager");
        const allTranslations = await translationManager.getAllTranslations();
        res.json(allTranslations);
      } catch (error) {
        console.error("Error fetching all translations:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/languages/missing",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { translationManager } = await import("./translationManager");
        const missingTranslations =
          await translationManager.getMissingTranslations();
        res.json(missingTranslations);
      } catch (error) {
        console.error("Error fetching missing translations:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Create new language string
  apiRouter.post(
    "/admin/languages",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey, stringValue } = req.body;
        if (!languageCode || !stringKey || !stringValue) {
          return res.status(400).json({ message: "Missing required fields" });
        }
        const { translationManager } = await import("./translationManager");
        const success = await translationManager.updateTranslation(
          languageCode,
          stringKey,
          stringValue,
        );

        if (success) {
          // Invalidate server cache for this language
          delete serverTranslationCache[languageCode];
          console.log(
            `Invalidated cache for ${languageCode} after translation update`,
          );

          res.json({ message: "Translation created successfully" });
        } else {
          res.status(500).json({ message: "Failed to create translation" });
        }
      } catch (error) {
        console.error("Error creating translation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Update language string
  apiRouter.patch(
    "/admin/languages/:languageCode/:stringKey",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey } = req.params;
        const { stringValue } = req.body;
        if (!stringValue) {
          return res.status(400).json({ message: "String value is required" });
        }

        const { translationManager } = await import("./translationManager");
        const success = await translationManager.updateTranslation(
          languageCode,
          stringKey,
          stringValue,
        );

        if (success) {
          // Invalidate server cache for this language
          delete serverTranslationCache[languageCode];
          console.log(
            `Invalidated cache for ${languageCode} after translation update`,
          );

          res.json({ message: "Translation updated successfully" });
        } else {
          res.status(500).json({ message: "Failed to update translation" });
        }
      } catch (error) {
        console.error("Error updating translation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Delete language string
  apiRouter.delete(
    "/admin/languages/:languageCode/:stringKey",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey } = req.params;

        const { translationManager } = await import("./translationManager");
        const success = await translationManager.deleteTranslation(
          languageCode,
          stringKey,
        );
        if (success) {
          // Invalidate server cache for this language
          delete serverTranslationCache[languageCode];
          console.log(
            `Invalidated cache for ${languageCode} after translation deletion`,
          );

          res.json({ message: "Translation deleted successfully" });
        } else {
          res.status(500).json({ message: "Failed to delete translation" });
        }
      } catch (error) {
        console.error("Error deleting translation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Get translations for a specific language (admin)
  apiRouter.get(
    "/admin/languages/:languageCode",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode } = req.params;
        const { translationManager } = await import("./translationManager");
        const translations = translationManager.getTranslations(languageCode);
        // Convert to array format for admin UI
        const translationArray = Object.entries(translations).map(
          ([key, value]) => ({
            stringKey: key,
            stringValue: value,
            languageCode,
          }),
        );

        res.json(translationArray);
      } catch (error) {
        console.error("Error fetching language translations:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/languages",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey, stringValue } = req.body;

        if (!languageCode || !stringKey || !stringValue) {
          return res.status(400).json({
            message: "Language code, string key, and string value are required",
          });
        }
        const { translationManager } = await import("./translationManager");
        const success = translationManager.updateTranslation(
          languageCode,
          stringKey,
          stringValue,
        );

        if (success) {
          res.status(201).json({
            languageCode,
            stringKey,
            stringValue,
            message: "Translation created successfully",
          });
        } else {
          res.status(500).json({ message: "Failed to create translation" });
        }
      } catch (error) {
        console.error("Error creating language string:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.patch(
    "/admin/languages/:languageCode/:stringKey",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey } = req.params;
        const { stringValue } = req.body;

        if (!stringValue) {
          return res.status(400).json({ message: "String value is required" });
        }

        const { translationManager } = await import("./translationManager");
        const success = translationManager.updateTranslation(
          languageCode,
          stringKey,
          stringValue,
        );

        if (success) {
          res.json({
            languageCode,
            stringKey,
            stringValue,
            message: "Translation updated successfully",
          });
        } else {
          res.status(500).json({ message: "Failed to update translation" });
        }
      } catch (error) {
        console.error("Error updating language string:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/languages/:languageCode/:stringKey",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode, stringKey } = req.params;

        const { translationManager } = await import("./translationManager");
        const success = translationManager.deleteTranslation(
          languageCode,
          stringKey,
        );

        if (success) {
          res.json({ message: "Translation deleted successfully" });
        } else {
          res.status(500).json({ message: "Failed to delete translation" });
        }
      } catch (error) {
        console.error("Error deleting language string:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Create new language file
  apiRouter.post(
    "/admin/languages/create-language",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { languageCode } = req.body;
        if (!languageCode) {
          return res.status(400).json({ message: "Language code is required" });
        }

        const { translationManager } = await import("./translationManager");
        const success = translationManager.createLanguageFile(languageCode);

        if (success) {
          res.status(201).json({
            message: `Language file created for ${languageCode}`,
            languageCode,
          });
        } else {
          res.status(400).json({
            message: "Language file already exists or creation failed",
          });
        }
      } catch (error) {
        console.error("Error creating language file:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Settings routes
  apiRouter.post(
    "/admin/settings",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const settingsData = req.body;
        await Promise.all(
          Object.entries(settingsData).map(([key, value]) =>
            storage.updateSetting(key, String(value)),
          ),
        );
        res.json({ success: true, message: "Settings updated successfully" });
      } catch (error) {
        console.error("Error updating settings:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/styles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { lightMode, darkMode } = req.body;

        await Promise.all([
          storage.updateThemeSettings("light", lightMode),
          storage.updateThemeSettings("dark", darkMode),
        ]);

        res.json({ success: true, message: "Styles updated successfully" });
      } catch (error) {
        console.error("Error updating styles:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/styles",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const [lightMode, darkMode] = await Promise.all([
          storage.getThemeSettings("light"),
          storage.getThemeSettings("dark"),
        ]);

        res.json({ lightMode, darkMode });
      } catch (error) {
        console.error("Error fetching styles:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get("/admin/settings", async (req: Request, res: Response) => {
    try {
      const siteName = await storage.getSetting("siteName");
      const siteDescription = await storage.getSetting("siteDescription");
      const contactEmail = await storage.getSetting("contactEmail");
      const supportPhone = await storage.getSetting("supportPhone");
      const logo = await storage.getSetting("logo");
      const darkLogo = await storage.getSetting("darkLogo"); // Added darkLogo
      const favicon = await storage.getSetting("favicon"); // Added favicon
      const chatbotEnabled = await storage.getSetting("chatbotEnabled");
      const codPaymentEnabled = await storage.getSetting("codPaymentEnabled");

      res.json({
        settings: {
          siteName: siteName?.value || "MobileRent",
          siteDescription: siteDescription?.value || "",
          contactEmail: contactEmail?.value || "",
          supportPhone: supportPhone?.value || "",
          logo: logo?.value || "",
          darkLogo: darkLogo?.value || "", // Added darkLogo
          favicon: favicon?.value || "", // Added favicon
          chatbotEnabled: chatbotEnabled?.value === "true",
          codPaymentEnabled: codPaymentEnabled?.value === "true",
        },
      });
    } catch (error) {
      console.error("Error fetching settings:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin subscription management routes
  apiRouter.get(
    "/admin/subscriptions",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        // Get all orders with subscription data and user information
        const orders = await storage.getAllOrdersWithUsers();
        // Fetch billing history for these orders
        const subscriptionOrders = orders.filter(
          (order) =>
            order.stripeSubscriptionId ||
            (order.paymentMethod &&
              order.monthlyAmount &&
              order.remainingPayments !== null),
        );

        const subscriptionsData = await Promise.all(
          subscriptionOrders.map(async (order) => {
            // Fetch billing history for this order - only if order exists
            const billingHistory = order?.id
              ? await storage.getBillingHistoryByOrder(order.id)
              : [];

            // Count "extended" status entries
            const extensionCount = billingHistory.filter(
              (record: any) => record.status === "extended",
            ).length;

            // Determine status based on order data
            let status = "unknown";
            if (order.status === "cancelled") {
              status = "cancelled";
            } else if (order.remainingPayments > 0) {
              status = "active";
            } else {
              status = "completed";
            }

            return {
              id: order.stripeSubscriptionId || `order-${order.id}`,
              userId: order.userId,
              orderId: order.id,
              status: status,
              plan: "Rental Subscription",
              amount: order.monthlyAmount || 0,
              currency: order.currency || "USD",
              currentPeriodEnd: order.nextBillingDate
                ? new Date(order.nextBillingDate).getTime()
                : Date.now(),
              nextBillingDate: order.nextBillingDate,
              monthlyAmount: order.monthlyAmount || 0,
              remainingPayments: order.remainingPayments || 0,
              rentalDuration: order.rentalDuration || 0,
              paymentMethod: order.paymentMethod,
              paymentStatus: order.paymentStatus || null,
              createdAt: order.createdAt,
              items:
                typeof order.items === "string"
                  ? JSON.parse(order.items)
                  : order.items,
              user: {
                id: order.userId,
                name: order.userName || "Unknown",
                email: order.userEmail || "No email",
                username: order.userUsername || "No username",
              },
              stripeSubscriptionId: order.stripeSubscriptionId || null,
              stripeSubscriptionItemId: order.stripeSubscriptionItemId || null,
              cancelledAt: order.cancelledAt
                ? order.cancelledAt.toISOString()
                : null,
              cancelledBy: order.cancelledBy || null,
              cancelledByAdminName: order.cancelledByAdminName || null,
              extensionCount: extensionCount,
            };
          }),
        );

        res.json(subscriptionsData);
      } catch (error) {
        console.error("Error fetching admin subscriptions:", error);
        res.status(500).json({ message: "Error fetching subscriptions" });
      }
    },
  );

  apiRouter.patch(
    "/admin/subscriptions/:id",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const subscriptionId = req.params.id;
        const { status, monthlyAmount, remainingPayments, adminNotes, orderId } =
          req.body;

        // Get admin user info for tracking who made the change
        const adminUserId = req.user?.id;
        let adminUserName = 'Admin';
        if (adminUserId) {
          const adminUser = await storage.getUser(adminUserId);
          adminUserName = adminUser?.name || adminUser?.username || 'Admin';
        }

        console.log(`📝 Updating subscription ${subscriptionId} by ${adminUserName}:`, {
          status,
          monthlyAmount,
          remainingPayments,
          orderId,
        });

        let order;

        // Handle order-based subscriptions (COD orders with "order-" prefix)
        if (subscriptionId.startsWith("order-")) {
          const parsedOrderId = parseInt(subscriptionId.replace("order-", ""));
          order = await storage.getOrder(parsedOrderId);
          if (!order) {
            return res
              .status(404)
              .json({ message: "Order not found for this subscription" });
          }
        } else if (orderId) {
          // If orderId is provided, use it directly to get the correct order
          order = await storage.getOrder(orderId);
          if (!order) {
            return res
              .status(404)
              .json({ message: "Order not found for the provided order ID" });
          }
          // Validate that the order belongs to this subscription
          if (order.stripeSubscriptionId && order.stripeSubscriptionId !== subscriptionId) {
            return res
              .status(400)
              .json({ message: "Order does not belong to this subscription" });
          }
        } else {
          // Fallback: Get the order associated with this Stripe subscription
          const orders =
            await storage.getOrdersByStripeSubscriptionId(subscriptionId);
          if (!orders || orders.length === 0) {
            return res
              .status(404)
              .json({ message: "Order not found for this subscription" });
          }
          order = orders[0];
        }

        console.log(`📝 Found order ${order.id} with stripeSubscriptionItemId: ${order.stripeSubscriptionItemId}`);

        const updateData: any = {};

        // Update status if provided
        if (status && status !== order.status) {
          updateData.status = status;
        }

        // Update remaining payments if provided
        if (
          remainingPayments !== undefined &&
          remainingPayments !== order.remainingPayments
        ) {
          updateData.remainingPayments = parseInt(remainingPayments);
        }

        // Update monthly amount and sync with Stripe if changed
        if (
          monthlyAmount !== undefined &&
          parseFloat(monthlyAmount) !== order.monthlyAmount
        ) {
          const newMonthlyAmount = parseFloat(monthlyAmount);
          updateData.monthlyAmount = newMonthlyAmount;

          // Update Stripe subscription item price if order has a Stripe subscription item
          if (order.stripeSubscriptionItemId) {
            try {
              console.log(`🔄 Updating Stripe price for order ${order.id} with stripeSubscriptionItemId: ${order.stripeSubscriptionItemId}`);
              await storage.updateStripeSubscriptionItemPrice(
                order,
                newMonthlyAmount,
                false,
                adminUserName,
              );
              console.log(
                `✅ Updated Stripe subscription item price for order ${order.id} by ${adminUserName}`,
              );
            } catch (stripeError) {
              console.error(`❌ Failed to update Stripe price:`, stripeError);
              return res.status(500).json({
                message: "Failed to update Stripe subscription price",
                error: stripeError.message,
              });
            }
          } else {
            console.log(`ℹ️ Order ${order.id} has no stripeSubscriptionItemId, skipping Stripe price update`);
          }
        }
        // Remove status from updateData if it exists - monthly amount changes shouldn't affect order status
        delete updateData.status;
        // Update the order in database
        if (Object.keys(updateData).length > 0) {
          //console.log(`📝 Updating order ${order.id} with data:`, updateData);
          await storage.updateOrder(order.id, updateData);
        }

        // Create billing history note if admin notes provided
        if (adminNotes) {
          await storage.createBillingHistory({
            orderId: order.id,
            amount: order.monthlyAmount,
            currency: order.currency,
            status: "note",
            paymentMethod: order.paymentMethod,
            adminNotes: adminNotes,
          });
        }

        res.json({
          message: "Subscription updated successfully",
          order: await storage.getOrder(order.id),
        });
      } catch (error) {
        console.error("Error updating subscription:", error);
        res.status(500).json({ message: "Error updating subscription" });
      }
    },
  );

  // Update billing day endpoint
  apiRouter.patch(
    "/admin/subscriptions/:id/billing-day",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const subscriptionId = req.params.id;
        const { billingDay, adminNotes } = req.body;

        if (!billingDay || billingDay < 1 || billingDay > 28) {
          return res.status(400).json({
            message: "Billing day must be between 1 and 28",
          });
        }

        if (subscriptionId.startsWith("order-")) {
          const orderId = parseInt(subscriptionId.replace("order-", ""));

          // Get the current order details
          const order = await storage.getOrder(orderId);
          if (!order) {
            return res.status(404).json({ message: "Subscription not found" });
          }

          // Calculate new next billing date with the new billing day
          const newNextBillingDate =
            calculateNextBillingDateWithDay(billingDay);

          // Update the order with new billing day
          const updatedOrder = await storage.updateOrderBilling(orderId, {
            billingDay: billingDay,
            nextBillingDate: newNextBillingDate,
          });

          // Log the change in billing history
          await storage.createBillingHistory({
            orderId: orderId,
            amount: 0,
            currency: order.currency || "USD",
            status: "billing_day_updated",
            paymentMethod: order.paymentMethod || "unknown",
            adminNotes: `Billing day changed to ${billingDay}. ${adminNotes || ""}`,
            paidAt: new Date(),
          });

          res.json({
            message: `Billing day updated to ${billingDay} successfully`,
            orderId: orderId,
            newBillingDay: billingDay,
            newNextBillingDate: newNextBillingDate,
          });
        } else {
          // For Stripe subscriptions, we need to handle differently
          // We'll extend the orders in our database and let Stripe continue billing
          try {
            console.log(
              `🔄 Changing billing day for Stripe subscription ${subscriptionId} to day ${billingDay} using trial period method`,
            );

            // Calculate the trial end date (new billing cycle anchor)
            const newBillingDate = calculateNextBillingDateWithDay(billingDay);
            const trialEndTimestamp = Math.floor(
              newBillingDate.getTime() / 1000,
            );

            console.log(
              `📅 Setting trial end date to: ${newBillingDate.toISOString()} (${trialEndTimestamp})`,
            );

            // Update subscription with trial period to change billing cycle
            const updatedSubscription = await stripe.subscriptions.update(
              subscriptionId,
              {
                trial_end: trialEndTimestamp,
                proration_behavior: "none", // Disable proration as recommended in Stripe docs
              },
            );

            console.log(
              `✅ Stripe subscription updated successfully. Status: ${updatedSubscription.status}`,
            );
            console.log(
              `📊 Trial end: ${new Date(updatedSubscription.trial_end * 1000).toISOString()}`,
            );
            console.log(
              `🔄 Current period end: ${new Date(updatedSubscription.current_period_end * 1000).toISOString()}`,
            );

            // Update local orders
            const orders =
              await storage.getOrdersByStripeSubscriptionId(subscriptionId);
            console.log(`📋 Updating ${orders.length} local orders`);

            for (const order of orders) {
              await storage.updateOrderBilling(order.id, {
                billingDay: billingDay,
                nextBillingDate: newBillingDate,
              });

              // Log the change
              await storage.createBillingHistory({
                orderId: order.id,
                amount: 0,
                currency: order.currency || "USD",
                status: "billing_day_updated",
                paymentMethod: "stripe",
                stripeSubscriptionId: subscriptionId,
                adminNotes: `Stripe billing day changed to ${billingDay}. ${adminNotes || ""}`,
                paidAt: new Date(),
              });

              console.log(
                `✅ Updated order ${order.id} with new billing day ${billingDay}`,
              );
            }

            res.json({
              success: true,
              message: `Stripe subscription billing day updated to ${billingDay} successfully using trial period method`,
              subscriptionId: subscriptionId,
              newBillingDay: billingDay,
              newBillingDate: newBillingDate.toISOString(),
              trialEndTimestamp: trialEndTimestamp,
              updatedOrders: orders.length,
              subscriptionStatus: updatedSubscription.status,
            });
          } catch (stripeError) {
            console.error("Error updating Stripe billing cycle:", stripeError);
            res.status(500).json({
              error: "Error updating Stripe billing cycle",
              message: stripeError.message || "Unknown Stripe error",
              type: stripeError.type || "stripe_error",
            });
          }
        }
      } catch (error) {
        console.error("Error updating billing day:", error);
        res.status(500).json({ message: "Error updating billing day" });
      }
    },
  );

  // Extend subscription endpoint - ONLY extends the specific item/order requested
  apiRouter.patch(
    "/admin/subscriptions/:id/extend",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const subscriptionId = req.params.id;
        const { extensionMonths, adminNotes, orderId } = req.body;

        if (!extensionMonths || extensionMonths < 1) {
          return res.status(400).json({
            message: "Extension months must be at least 1",
          });
        }

        if (subscriptionId.startsWith("order-")) {
          const orderIdToExtend = parseInt(
            subscriptionId.replace("order-", ""),
          );

          // Get the current order details
          const order = await storage.getOrder(orderIdToExtend);
          if (!order) {
            return res.status(404).json({ message: "Subscription not found" });
          }

          // Calculate new remaining payments (only this should change)
          const newRemainingPayments =
            (order.remainingPayments || 0) + extensionMonths;
          // Update the order with extended rental - DO NOT change rentalDuration
          const updatedOrder = await storage.updateOrderBilling(
            orderIdToExtend,
            {
              remainingPayments: newRemainingPayments,
            },
          );

          // Log the extension in billing history
          await storage.createBillingHistory({
            orderId: orderIdToExtend,
            amount: 0,
            currency: order.currency || "USD",
            status: "extended",
            paymentMethod: order.paymentMethod || "unknown",
            adminNotes: `Subscription extended by ${extensionMonths} months. ${adminNotes || ""}`,
            paidAt: new Date(),
          });

          res.json({
            message: `Subscription extended by ${extensionMonths} months successfully`,
            orderId: orderIdToExtend,
            newRemainingPayments: newRemainingPayments,
          });
        } else {
          // For Stripe subscriptions, ONLY extend the specific order passed in the request
          if (!orderId) {
            return res.status(400).json({
              message:
                "Order ID is required to extend specific item in Stripe subscription",
            });
          }

          const order = await storage.getOrder(orderId);
          if (!order) {
            return res.status(404).json({ message: "Order not found" });
          }

          // Verify this order belongs to the subscription
          if (order.stripeSubscriptionId !== subscriptionId) {
            return res.status(400).json({
              message: "Order does not belong to this subscription",
            });
          }

          const newRemainingPayments =
            (order.remainingPayments || 0) + extensionMonths;
          const newRentalDuration =
            (order.rentalDuration || 0) + extensionMonths;

          const updatedOrder = await storage.updateOrderBilling(orderId, {
            remainingPayments: newRemainingPayments,
          });

          // Log the extension for this specific order only
          await storage.createBillingHistory({
            orderId: orderId,
            amount: 0,
            currency: order.currency || "USD",
            status: "extended",
            paymentMethod: "stripe",
            stripeSubscriptionId: subscriptionId,
            adminNotes: `Stripe subscription item extended by ${extensionMonths} months. ${adminNotes || ""}`,
            paidAt: new Date(),
          });

          res.json({
            message: `Subscription item extended by ${extensionMonths} months successfully`,
            subscriptionId: subscriptionId,
            orderId: orderId,
            newRemainingPayments: newRemainingPayments,
          });
        }
      } catch (error) {
        console.error("Error extending subscription:", error);
        res.status(500).json({ message: "Error extending subscription" });
      }
    },
  );

  // Cancel individual subscription item
  apiRouter.delete(
    "/admin/subscriptions/:id/item/:itemId",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res) => {
      try {
        const subscriptionId = req.params.id;
        const itemId = req.params.itemId;
        const cancelledBy = req.user?.id;
        const cancelledAt = new Date();
        console.log(
          `Cancelling subscription item: ${subscriptionId}, Item: ${itemId}, Admin: ${cancelledBy}`,
        );
        if (subscriptionId.startsWith("order-")) {
          const orderId = parseInt(subscriptionId.replace("order-", ""));
          // Get the current order details
          const order = await storage.getOrder(orderId);
          if (!order) {
            return res.status(404).json({ message: "Subscription not found" });
          }
          // Cancel the order-based subscription
          const updatedOrder = await storage.updateOrderBilling(orderId, {
            remainingPayments: 0,
            paymentStatus: "cancelled",
            status: "cancelled",
            nextBillingDate: null,
            cancelledAt: cancelledAt,
            cancelledBy: cancelledBy,
          });

          // Log the cancellation in billing history
          await storage.createBillingHistory({
            orderId: orderId,
            amount: 0,
            currency: order.currency || "USD",
            status: "cancelled",
            paymentMethod: order.paymentMethod || "unknown",
            adminNotes: `Subscription item cancelled by admin (User ID: ${cancelledBy})`,
            paidAt: new Date(),
          });

          // Generate prorated invoice for the cancellation
          try {
            await invoiceGenerator.generateCancellationProratedInvoice(
              orderId,
              cancelledBy,
            );
            console.log(
              `✅ Generated cancellation prorated invoice for order ${orderId}`,
            );
          } catch (error) {
            console.error(
              `❌ Failed to generate cancellation prorated invoice for order ${orderId}:`,
              error,
            );
          }

          res.json({
            message: "COD subscription item cancelled successfully",
            orderId: orderId,
            status: "cancelled",
            cancelledAt: cancelledAt,
            cancelledBy: cancelledBy,
            updatedOrder: updatedOrder,
          });
        } else {
          // For Stripe subscription items, schedule the subscription for cancellation at period end
          const orders = await storage.getOrders();
          const order = orders.find(
            (o) => o.stripeSubscriptionItemId === itemId,
          );

          if (!order) {
            return res
              .status(404)
              .json({ message: "Subscription item not found" });
          }

          // Schedule the subscription for cancellation at period end (instead of immediate removal)
          // This allows admin to resume if needed
          const updatedSubscription = await stripe.subscriptions.update(
            subscriptionId,
            {
              cancel_at_period_end: true,
            },
          );

          // Update the order in our database to mark as scheduled for cancellation
          await storage.updateOrderBilling(order.id, {
            paymentStatus: "scheduled_cancellation",
            cancelledAt: cancelledAt,
            cancelledBy: cancelledBy,
          });

          // Log the scheduled cancellation
          await storage.createBillingHistory({
            orderId: order.id,
            amount: 0,
            currency: order.currency || "USD",
            status: "scheduled_cancellation",
            paymentMethod: "stripe",
            stripeSubscriptionId: subscriptionId,
            adminNotes: `Stripe subscription item scheduled for cancellation at period end by admin (User ID: ${cancelledBy})`,
            paidAt: new Date(),
          });

          res.json({
            message: "Stripe subscription item scheduled for cancellation at period end",
            subscriptionId: subscriptionId,
            itemId: itemId,
            status: "scheduled_cancellation",
            cancel_at_period_end: updatedSubscription.cancel_at_period_end,
            current_period_end: updatedSubscription.current_period_end,
            cancelledAt: cancelledAt,
            cancelledBy: cancelledBy,
            updatedOrder: await storage.getOrder(order.id),
          });
        }
      } catch (error) {
        console.error("Error cancelling subscription item:", error);
        res.status(500).json({ message: "Error cancelling subscription item" });
      }
    },
  );

  // Cancel entire subscription (kept for backward compatibility)
  apiRouter.delete(
    "/admin/subscriptions/:id",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const subscriptionId = req.params.id;
        const cancelledBy = (req as AuthRequest).user?.id;
        if (subscriptionId.startsWith("order-")) {
          const orderId = parseInt(subscriptionId.replace("order-", ""));
          // Get the current order details
          const order = await storage.getOrder(orderId);
          if (!order) {
            return res.status(404).json({ message: "Subscription not found" });
          }
          // Cancel the order-based subscription
          const updatedOrder = await storage.updateOrderBilling(orderId, {
            remainingPayments: 0,
            paymentStatus: "cancelled",
            status: "cancelled",
            nextBillingDate: null,
            cancelledAt: new Date(),
            cancelledBy: cancelledBy,
          });
          if (!updatedOrder) {
            return res
              .status(404)
              .json({ message: "Failed to cancel subscription" });
          }
          // Log the cancellation in billing history
          await storage.createBillingHistory({
            orderId: orderId,
            amount: 0,
            currency: order.currency || "USD",
            status: "cancelled",
            paymentMethod: order.paymentMethod || "unknown",
            adminNotes: `Subscription cancelled by (User ID: ${cancelledBy})`,
            paidAt: new Date(),
          });

          // Generate prorated invoice for the cancellation
          try {
            await invoiceGenerator.generateCancellationProratedInvoice(
              orderId,
              cancelledBy,
            );
            console.log(
              `✅ Generated cancellation prorated invoice for order ${orderId}`,
            );
          } catch (error) {
            console.error(
              `❌ Failed to generate cancellation prorated invoice for order ${orderId}:`,
              error,
            );
          }

          res.json({
            message: "COD subscription cancelled successfully",
            orderId: orderId,
            status: "cancelled",
          });
        } else {
          // Schedule Stripe subscription to cancel at period end (allows admin to resume if needed)
          const updatedSubscription = await stripe.subscriptions.update(
            subscriptionId,
            {
              cancel_at_period_end: true,
            },
          );

          // Also update any related orders in our database to mark as scheduled for cancellation
          const orders =
            await storage.getOrdersByStripeSubscriptionId(subscriptionId);
          for (const order of orders) {
            await storage.updateOrderBilling(order.id, {
              paymentStatus: "scheduled_cancellation",
              cancelledAt: new Date(),
              cancelledBy: cancelledBy,
            });

            // Log the scheduled cancellation
            await storage.createBillingHistory({
              orderId: order.id,
              amount: 0,
              currency: order.currency || "USD",
              status: "scheduled_cancellation",
              paymentMethod: "stripe",
              stripeSubscriptionId: subscriptionId,
              adminNotes: `Stripe subscription scheduled for cancellation at period end by admin (User ID: ${cancelledBy})`,
              paidAt: new Date(),
            });
          }

          res.json({
            message: "Stripe subscription scheduled for cancellation at period end",
            subscriptionId: subscriptionId,
            status: updatedSubscription.status,
            cancel_at_period_end: updatedSubscription.cancel_at_period_end,
            current_period_end: updatedSubscription.current_period_end,
            cancelledAt: new Date(),
            cancelledBy: cancelledBy,
          });
        }
      } catch (error) {
        console.error("Error cancelling subscription:", error);
        res.status(500).json({ message: "Error cancelling subscription" });
      }
    },
  );
  // Device Serial Number routes - Import the service
  const { serialManagementService } = await import("./serialManagement");
  // Check user profile completion status
  apiRouter.get(
    "/admin/users/:id/profile-status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const userId = parseInt(req.params.id);
        if (isNaN(userId)) {
          return res.status(400).json({ message: "Invalid user ID" });
        }

        const user = await storage.getUser(userId);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        const billingAddress = await storage.getBillingAddress(userId);
        const companyInfo = await storage.getCompanyInformation(userId);

        const hasBillingAddress = !!(
          billingAddress?.fullName &&
          billingAddress?.mobileNumber &&
          billingAddress?.address &&
          billingAddress?.city &&
          billingAddress?.country
        );

        const hasCompanyInfo = !!(
          companyInfo?.businessName &&
          companyInfo?.vatNumber &&
          companyInfo?.authorisedSignatoryName &&
          companyInfo?.authorisedSignatoryEmail
        );

        res.json({
          userId,
          hasBillingAddress,
          hasCompanyInfo,
          isComplete: hasBillingAddress && hasCompanyInfo,
        });
      } catch (error) {
        console.error("Error checking user profile status:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Quotation management routes
  apiRouter.get(
    "/admin/quotations",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const quotations = await storage.getQuotations();
        res.json(quotations);
      } catch (error) {
        console.error("Error fetching quotations:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/quotations",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const quotationData = {
          ...req.body,
          createdBy: userId,
        };

        const quotation = await storage.createQuotation(quotationData);
        res.status(201).json(quotation);
      } catch (error) {
        console.error("Error creating quotation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/quotations/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid quotation ID" });
        }

        const quotation = await storage.getQuotation(id);
        if (!quotation) {
          return res.status(404).json({ message: "Quotation not found" });
        }

        res.json(quotation);
      } catch (error) {
        console.error("Error fetching quotation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.put(
    "/admin/quotations/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid quotation ID" });
        }

        const quotation = await storage.updateQuotation(id, req.body);
        if (!quotation) {
          return res.status(404).json({ message: "Quotation not found" });
        }

        res.json(quotation);
      } catch (error) {
        console.error("Error updating quotation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.delete(
    "/admin/quotations/:id",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid quotation ID" });
        }

        await storage.deleteQuotation(id);
        res.status(204).send();
      } catch (error) {
        console.error("Error deleting quotation:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Public quotation view route (for customers)
  apiRouter.get("/quotations/:id", async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id);
      if (isNaN(id)) {
        return res.status(400).json({ message: "Invalid quotation ID" });
      }

      const quotation = await storage.getQuotation(id);
      if (!quotation || quotation.status !== "active") {
        return res
          .status(404)
          .json({ message: "Quotation not found or inactive" });
      }

      // Check if quotation is expired
      if (quotation.validUntil && new Date() > new Date(quotation.validUntil)) {
        return res.status(410).json({ message: "Quotation has expired" });
      }
      res.json(quotation);
    } catch (error) {
      console.error("Error fetching public quotation:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });

  // Admin routes for serial management
  apiRouter.get(
    "/admin/orders/delivered",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orders =
          await serialManagementService.getDeliveredOrdersWithoutSerials();
        res.json(orders);
      } catch (error) {
        console.error("Error fetching delivered orders:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/serial/assign",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { orderId, serialNumbers, notes } = req.body;

        if (!orderId || !serialNumbers || !Array.isArray(serialNumbers)) {
          return res.status(400).json({
            message: "Order ID and serial numbers array are required",
          });
        }

        const bundleAssignments = req.body.bundleAssignments;

        const createdSerials =
          await serialManagementService.assignSerialsToOrder(
            orderId,
            serialNumbers,
            notes,
            bundleAssignments,
          );
        res.status(201).json(createdSerials);
      } catch (error) {
        console.error("Error assigning serial numbers:", error);
        res
          .status(500)
          .json({ message: error.message || "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/serial/by-order/:orderId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const serials =
          await serialManagementService.getSerialsByOrder(orderId);
        res.json(serials);
      } catch (error) {
        console.error("Error fetching serials for order:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.get(
    "/admin/orders/:orderId/serials",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const serials = await storage.getSerialsByOrderId(orderId);
        res.json(serials);
      } catch (error) {
        console.error("Error fetching serials for order:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.get(
    "/admin/orders/bundle-products/:orderId",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const bundleProducts = await storage.getBundleProductsForOrder(orderId);
        res.json(bundleProducts);
      } catch (error) {
        console.error("Error fetching bundle products:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Get devices with optional orderId filter
  apiRouter.get(
    "/admin/devices",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = req.query.orderId ? parseInt(req.query.orderId as string) : null;

        if (orderId) {
          // Filter devices by order ID
          const allSerials = await serialManagementService.getAllSerials();
          const orderDevices = allSerials.filter((device: any) => device.orderId === orderId);

          // Enrich with product information
          const enrichedDevices = await Promise.all(
            orderDevices.map(async (device: any) => {
              const product = device.productId
                ? await storage.getProduct(device.productId)
                : null;
              return {
                ...device,
                productName: product?.name || "Unknown Product",
              };
            })
          );

          console.log(`Found ${enrichedDevices.length} devices for order ${orderId}`);
          res.json(enrichedDevices);
        } else {
          // Return all devices if no orderId filter
          const serialNumbers = await serialManagementService.getAllSerials();
          res.json(serialNumbers);
        }
      } catch (error) {
        console.error("Error fetching devices:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.get(
    "/admin/devices/serial",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const serialNumbers = await serialManagementService.getAllSerials();
        res.json(serialNumbers);
      } catch (error) {
        console.error("Error fetching all device serial numbers:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.patch(
    "/admin/devices/serial/:id/status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid serial number ID" });
        }

        const { status, notes, actualReturnDate } = req.body;

        if (
          !["with-client", "assigned", "returned", "damaged"].includes(status)
        ) {
          return res.status(400).json({
            message:
              "Invalid status. Must be with-client, assigned, returned, or damaged",
          });
        }

        const returnDate = actualReturnDate
          ? new Date(actualReturnDate)
          : new Date();
        const serialNumber = await serialManagementService.updateSerialStatus(
          id,
          status,
          notes,
          returnDate,
        );

        if (!serialNumber) {
          return res.status(404).json({ message: "Serial number not found" });
        }

        res.json(serialNumber);
      } catch (error) {
        console.error("Error updating serial number status:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Customer routes for device management
  apiRouter.get(
    "/customer/devices",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const devices =
          await serialManagementService.getCustomerDevices(userId);
        res.json(devices);
      } catch (error) {
        console.error("Error fetching customer devices:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Return Management Routes
  apiRouter.post(
    "/returns/request",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const {
          orderId,
          deviceSerialId,
          requestType,
          reason,
          description,
          preferredReturnDate,
          customerImages,
        } = req.body;

        if (!orderId || !requestType || !reason) {
          return res.status(400).json({
            message: "Order ID, request type, and reason are required",
          });
        }

        // Verify the order belongs to the user
        const order = await storage.getOrder(orderId);
        if (!order || order.userId !== userId) {
          return res.status(404).json({ message: "Order not found" });
        }

        const returnRequest = await storage.createReturnRequest({
          userId,
          orderId,
          deviceSerialId,
          requestType,
          reason,
          description,
          preferredReturnDate: preferredReturnDate
            ? new Date(preferredReturnDate)
            : undefined,
          customerImages: customerImages
            ? JSON.stringify(customerImages)
            : undefined,
        });

        // Send notification email to admin
        try {
          const { sendReturnRequestNotificationEmail } = await import(
            "./emailService"
          );
          const user = await storage.getUser(userId);
          if (user) {
            await sendReturnRequestNotificationEmail(
              returnRequest,
              user,
              order,
            );
            console.log(
              `📧 Return request notification sent for request ${returnRequest.id}`,
            );
          }
        } catch (emailError) {
          console.error(
            "Failed to send return request notification:",
            emailError,
          );
        }

        res.status(201).json(returnRequest);
      } catch (error) {
        console.error("Error creating return request:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/returns/user",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const requests = await storage.getReturnRequestsByUser(userId);
        res.json(requests);
      } catch (error) {
        console.error("Error fetching user return requests:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Admin return management routes
  apiRouter.get(
    "/admin/returns",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const requests = await storage.getAllReturnRequests();
        res.json(requests);
      } catch (error) {
        console.error("Error fetching return requests:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Admin route to create return request on behalf of customer
  apiRouter.post(
    "/admin/returns/create-for-customer",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const {
          userId,
          orderId,
          deviceSerialId,
          requestType,
          reason,
          description,
          preferredReturnDate,
        } = req.body;

        if (!userId || !orderId || !requestType || !reason) {
          return res.status(400).json({
            message: "User ID, order ID, request type, and reason are required",
          });
        }

        // Verify the order belongs to the user
        const order = await storage.getOrder(orderId);
        if (!order || order.userId !== userId) {
          return res.status(404).json({ message: "Order not found for this user" });
        }

        const returnRequest = await storage.createReturnRequest({
          userId,
          orderId,
          deviceSerialId,
          requestType,
          reason,
          description,
          preferredReturnDate: preferredReturnDate
            ? new Date(preferredReturnDate)
            : undefined,
          customerImages: undefined,
        });

        // Send notification email to customer
        try {
          const user = await storage.getUser(userId);
          if (user && user.email) {
            const { sendEmail } = await import("./emailService");
            await sendEmail({
              to: user.email,
              subject: `Return Request Created - Request #${returnRequest.id}`,
              content: `
                <h2>Return Request Created</h2>
                <p>Hello ${user.name || user.username},</p>
                <p>A return request has been created on your behalf by our support team.</p>
                <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
                  <p style="margin: 5px 0;"><strong>Request ID:</strong> #${returnRequest.id}</p>
                  <p style="margin: 5px 0;"><strong>Order ID:</strong> #${orderId}</p>
                  <p style="margin: 5px 0;"><strong>Type:</strong> ${requestType.replace("_", " ")}</p>
                  <p style="margin: 5px 0;"><strong>Reason:</strong> ${reason}</p>
                  ${description ? `<p style="margin: 5px 0;"><strong>Description:</strong> ${description}</p>` : ""}
                </div>
                <div style="text-align: center; margin: 30px 0;">
                  <a href="${process.env.APP_URL}/return-request" 
                     style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
                    View Your Return Requests
                  </a>
                </div>
              `,
              isHtml: true,
            });
          }
        } catch (emailError) {
          console.error("Failed to send customer notification:", emailError);
        }

        res.status(201).json(returnRequest);
      } catch (error) {
        console.error("Error creating return request for customer:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.patch(
    "/admin/returns/:id",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const requestId = parseInt(req.params.id);
        const { status, adminResponse } = req.body;
        const processedBy = req.user?.username;

        if (isNaN(requestId)) {
          return res.status(400).json({ message: "Invalid request ID" });
        }

        if (
          ![
            "pending",
            "approved",
            "rejected",
            "completed",
            "cancelled",
          ].includes(status)
        ) {
          return res.status(400).json({ message: "Invalid status" });
        }

        const updatedRequest = await storage.updateReturnRequest(requestId, {
          status,
          adminResponse,
          processedBy,
          processedAt: new Date(),
        });

        if (!updatedRequest) {
          return res.status(404).json({ message: "Return request not found" });
        }
        // Update device status if request is approved
        if (status === "approved" && updatedRequest.deviceSerialId) {
          try {
            await storage.updateDeviceSerialNumberStatus(
              updatedRequest.deviceSerialId,
              "pending_return",
              `Return request ${requestId} approved - awaiting physical return`,
            );
            console.log(
              `Device ${updatedRequest.deviceSerialId} marked as pending return`,
            );
          } catch (deviceError) {
            console.error("Failed to update device status:", deviceError);
          }
        }

        // Send notification email to customer if status is approved or rejected
        if (status === "approved" || status === "rejected") {
          try {
            const user = await storage.getUser(updatedRequest.userId);
            if (user && user.email) {
              const { sendReturnRequestResponseEmail } = await import(
                "./emailService"
              );
              await sendReturnRequestResponseEmail(user.email, updatedRequest);
              console.log(
                `📧 Return request response sent for request ${requestId}`,
              );
            }
          } catch (emailError) {
            console.error(
              "Failed to send return request response:",
              emailError,
            );
          }
        }

        res.json(updatedRequest);
      } catch (error) {
        console.error("Error updating return request:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.get(
    "/admin/devices/awaiting-return",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const devices = await storage.getDevicesAwaitingReturn();
        res.json(devices);
      } catch (error) {
        console.error("Error fetching devices awaiting return:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/admin/devices/:id/process-return",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const deviceId = parseInt(req.params.id);
        const { status, returnCondition, returnNotes, returnImages } = req.body;
        const processedBy = req.user?.username;

        if (isNaN(deviceId)) {
          return res.status(400).json({ message: "Invalid device ID" });
        }

        if (!["returned", "damaged"].includes(status)) {
          return res
            .status(400)
            .json({ message: "Invalid status for return processing" });
        }
        if (!returnCondition) {
          return res
            .status(400)
            .json({ message: "Return condition is required" });
        }

        console.log(
          `Processing device return: Device ${deviceId}, Status: ${status}, Condition: ${returnCondition}, Processed by: ${processedBy}`,
        );
        const processedDevice = await storage.processDeviceReturn(deviceId, {
          status,
          returnCondition,
          returnNotes,
          returnImages: returnImages ? JSON.stringify(returnImages) : undefined,
          processedBy,
          actualReturnDate: new Date(),
        });

        if (!processedDevice) {
          return res.status(404).json({ message: "Device not found" });
        }

        console.log(
          `Device ${deviceId} successfully marked as ${status} with condition ${returnCondition}`,
        );

        // Determine if this should generate penalty or refund invoice
        try {
          const device = await storage.getDeviceSerialNumber(deviceId);
          if (device) {
            // Check if it's an exchange return - only generate refund for exchanges
            const returnRequest =
              await storage.getReturnRequestByDeviceId(deviceId);

            if (returnRequest?.requestType === "exchange") {
              console.log(`Processing exchange return for device ${deviceId}`);
              try {
                await invoiceGenerator.generateCancellationProratedInvoice(
                  device.orderId,
                  processedBy,
                );
                console.log(
                  `Generated exchange refund invoice for order ${device.orderId}`,
                );
              } catch (invoiceError) {
                console.error(
                  `Failed to generate exchange refund invoice:`,
                  invoiceError,
                );
              }
            } else {
              console.log(
                `Processing early return (non-exchange) for device ${deviceId} - generating penalty invoice`,
              );
              try {
                await invoiceGenerator.generatePenaltyInvoice(
                  device.orderId,
                  deviceId,
                  processedBy,
                );
                console.log(
                  `Generated penalty invoice for early return - Order ${device.orderId}, Device ${deviceId}`,
                );
              } catch (invoiceError) {
                console.error(
                  `Failed to generate penalty invoice:`,
                  invoiceError,
                );
              }
            }

            console.log(
              `Order quantity and monthly amount adjusted for returned device ${deviceId}`,
            );
            console.log(`   - Order ID: ${device.orderId}`);
            console.log(`   - Device Serial: ${device.serialNumber}`);
            console.log(
              `   - Return Type: ${returnRequest?.requestType || "Unknown"}`,
            );
            console.log(`   - Admin: ${processedBy}`);

            // Log the updated order details for verification
            try {
              const updatedOrder = await storage.getOrder(device.orderId);
              if (updatedOrder) {
                const updatedItems =
                  typeof updatedOrder.items === "string"
                    ? JSON.parse(updatedOrder.items)
                    : updatedOrder.items;

                console.log(`Updated order ${device.orderId} summary:`);
                console.log(
                  `   - Monthly amount: ${updatedOrder.monthlyAmount} ${updatedOrder.currency}`,
                );
                console.log(`   - Status: ${updatedOrder.status}`);
                console.log(
                  `   - Remaining payments: ${updatedOrder.remainingPayments}`,
                );

                // Log item quantities
                for (const item of updatedItems) {
                  if (item.returnedQuantity) {
                    console.log(
                      `   - ${item.name}: Qty ${item.quantity} (${item.returnedQuantity} returned)`,
                    );
                  }
                }
              }
            } catch (logError) {
              console.error(`Failed to log updated order details:`, logError);
            }
          }
        } catch (emailError) {
          console.error(
            "Failed to send device return notification:",
            emailError,
          );
        }
        res.json(processedDevice);
      } catch (error) {
        console.error("Error processing device return:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.patch(
    "/customer/devices/:id/assign",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const deviceId = parseInt(req.params.id);
        if (isNaN(deviceId)) {
          return res.status(400).json({ message: "Invalid device ID" });
        }

        const {
          employeeName,
          employeeEmail,
          employeeAddress,
          expectedReturnDate,
        } = req.body;

        if (!employeeName) {
          return res.status(400).json({ message: "Employee name is required" });
        }

        const returnDate = expectedReturnDate
          ? new Date(expectedReturnDate)
          : undefined;
        const updatedDevice =
          await serialManagementService.assignDeviceToEmployee(
            deviceId,
            userId,
            employeeName,
            employeeEmail,
            employeeAddress,
            returnDate,
          );

        res.json(updatedDevice);
      } catch (error) {
        console.error("Error assigning device to employee:", error);
        res
          .status(500)
          .json({ message: error.message || "Internal server error" });
      }
    },
  );
  apiRouter.get(
    "/customer/devices/order/:orderId",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const devices = await storage.getDevicesByOrderId(orderId, userId);
        res.json(devices);
      } catch (error) {
        console.error("Error fetching devices by order ID:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  apiRouter.get(
    "/customer/devices/history",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const history =
          await serialManagementService.getCustomerDeviceHistory(userId);
        res.json(history);
      } catch (error) {
        console.error("Error fetching device history:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // User verification routes
  apiRouter.post(
    "/admin/users/:id/verify",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const id = parseInt(req.params.id);
        if (isNaN(id)) {
          return res.status(400).json({ message: "Invalid user ID" });
        }

        const user = await storage.verifyUser(id);

        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        // Remove sensitive data before returning
        const { password, ...userData } = user;
        res.json(userData);
      } catch (error) {
        console.error("Error verifying user:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Account Settings routes
  apiRouter.get(
    "/user/profile",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const user = await storage.getUser(userId);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        const { password, ...userData } = user;
        res.json(userData);
      } catch (error) {
        console.error("Error fetching user profile:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.patch(
    "/user/profile",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const {
          name,
          email,
          mobileNumber,
          designation,
          currentPassword,
          newPassword,
        } = req.body;

        // If password change is requested, verify current password
        if (newPassword && currentPassword) {
          const user = await storage.getUser(userId);
          if (!user) {
            return res.status(404).json({ message: "User not found" });
          }

          const bcrypt = await import("bcrypt");
          const isCurrentPasswordValid = await bcrypt.compare(
            currentPassword,
            user.password,
          );
          if (!isCurrentPasswordValid) {
            return res
              .status(400)
              .json({ message: "Current password is incorrect" });
          }

          const hashedNewPassword = await bcrypt.hash(newPassword, 10);
          await storage.updateUser(userId, {
            name,
            email,
            mobileNumber,
            designation,
            password: hashedNewPassword,
          });
        } else {
          await storage.updateUser(userId, {
            name,
            email,
            mobileNumber,
            designation,
          });
        }

        const updatedUser = await storage.getUser(userId);
        const { password, ...userData } = updatedUser!;

        res.json(userData);
      } catch (error) {
        console.error("Error updating user profile:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Billing Address routes
  apiRouter.get(
    "/user/billing-address",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const billingAddress = await storage.getBillingAddress(userId);
        res.json(billingAddress);
      } catch (error) {
        console.error("Error fetching billing address:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/user/billing-address",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const { fullName, mobileNumber, address, city, country } = req.body;

        // Check if billing address already exists
        const existingAddress = await storage.getBillingAddress(userId);

        if (existingAddress) {
          const updatedAddress = await storage.updateBillingAddress(userId, {
            fullName,
            mobileNumber,
            address,
            city,
            country,
          });
          res.json(updatedAddress);
        } else {
          const newAddress = await storage.createBillingAddress({
            userId,
            fullName,
            mobileNumber,
            address,
            city,
            country,
          });
          res.json(newAddress);
        }
      } catch (error) {
        console.error("Error saving billing address:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Company Information routes
  apiRouter.get(
    "/user/company-information",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const companyInfo = await storage.getCompanyInformation(userId);
        res.json(companyInfo);
      } catch (error) {
        console.error("Error fetching company information:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  apiRouter.post(
    "/user/company-information",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const {
          businessName,
          vatNumber,
          authorisedSignatoryName,
          authorisedSignatoryEmail,
          authorisedSignatoryDesignation,
          ccEmail,
          businessSize,
        } = req.body;

        // Check if company information already exists
        const existingInfo = await storage.getCompanyInformation(userId);

        if (existingInfo) {
          const updatedInfo = await storage.updateCompanyInformation(userId, {
            businessName,
            vatNumber,
            authorisedSignatoryName,
            authorisedSignatoryEmail,
            authorisedSignatoryDesignation,
            ccEmail,
            businessSize,
          });
          res.json(updatedInfo);
        } else {
          const newInfo = await storage.createCompanyInformation({
            userId,
            businessName,
            vatNumber,
            authorisedSignatoryName,
            authorisedSignatoryEmail,
            authorisedSignatoryDesignation,
            ccEmail,
            businessSize,
          });
          res.json(newInfo);
        }
      } catch (error) {
        console.error("Error saving company information:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );

  // Wallet management
  apiRouter.post(
    "/users/wallet/add",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const { amount } = req.body;

        if (!amount || isNaN(amount) || amount <= 0) {
          return res.status(400).json({ message: "Invalid amount" });
        }

        const user = await storage.updateUserWalletBalance(userId, amount);

        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        // Remove sensitive data before returning
        const { password, ...userData } = user;

        res.json(userData);
      } catch (error) {
        console.error("Error adding to wallet:", error);
        res.status(500).json({ message: "Internal server error" });
      }
    },
  );
  // Invoice management routes
  apiRouter.post(
    "/admin/generate-invoices",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        await invoiceGenerator.generateMonthlyInvoices();
        res.json({
          success: true,
          message: "Monthly invoices generated successfully",
        });
      } catch (error) {
        console.error("Manual invoice generation error:", error);
        res.status(500).json({ message: "Error generating invoices" });
      }
    },
  );

  // Invoice monitoring and verification endpoints
  apiRouter.post(
    "/admin/verify-invoices",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        await invoiceGenerator.verifyAllInvoicesGenerated();
        res.json({
          success: true,
          message: "Invoice verification completed successfully",
        });
      } catch (error) {
        console.error("Invoice verification error:", error);
        res.status(500).json({ message: "Error verifying invoices" });
      }
    },
  );

  apiRouter.post(
    "/admin/monitor-invoices",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        await invoiceGenerator.monitorInvoiceGeneration();
        res.json({
          success: true,
          message: "Invoice monitoring completed successfully",
        });
      } catch (error) {
        console.error("Invoice monitoring error:", error);
        res.status(500).json({ message: "Error monitoring invoices" });
      }
    },
  );

  apiRouter.post(
    "/admin/backup-invoice-generation",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        await invoiceGenerator.backupInvoiceGeneration();
        res.json({
          success: true,
          message: "Backup invoice generation completed successfully",
        });
      } catch (error) {
        console.error("Backup invoice generation error:", error);
        res.status(500).json({ message: "Error in backup invoice generation" });
      }
    },
  );

  apiRouter.get(
    "/admin/invoice-statistics",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const stats = await invoiceGenerator.getInvoiceStatistics();
        res.json(stats);
      } catch (error) {
        console.error("Error fetching invoice statistics:", error);
        res.status(500).json({ message: "Error fetching invoice statistics" });
      }
    },
  );

  apiRouter.get(
    "/admin/invoices",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const invoices = await invoiceGenerator.getAllInvoices();
        res.json(invoices);
      } catch (error) {
        console.error("Error fetching invoices:", error);
        res.status(500).json({ message: "Error fetching invoices" });
      }
    },
  );

  apiRouter.get(
    "/user/invoices",
    authenticateToken,
    async (req: AuthRequest, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const invoices = await invoiceGenerator.getUserInvoices(userId);
        res.json(invoices);
      } catch (error) {
        console.error("Error fetching user invoices:", error);
        res.status(500).json({ message: "Error fetching invoices" });
      }
    },
  );

  // Mark invoice as paid (admin only)
  app.post(
    "/api/admin/invoices/:invoiceId/mark-paid",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { invoiceId } = req.params;
        const { adminNotes } = req.body;

        await invoiceGenerator.markInvoiceAsPaid(invoiceId, adminNotes);

        res.json({ success: true, message: "Invoice marked as paid" });
      } catch (error) {
        console.error("Error marking invoice as paid:", error);
        res.status(500).json({ error: "Failed to mark invoice as paid" });
      }
    },
  );
  // Reverse/Cancel penalty invoice
  apiRouter.post(
    "/admin/invoices/:invoiceId/reverse",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const { invoiceId } = req.params;
        const { reason } = req.body;
        const adminId = req.user?.id;

        if (!adminId) {
          return res.status(401).json({
            success: false,
            message: "Unauthorized",
          });
        }

        if (
          !reason ||
          typeof reason !== "string" ||
          reason.trim().length === 0
        ) {
          return res.status(400).json({
            success: false,
            message: "Reversal reason is required",
          });
        }

        await invoiceGenerator.reversePenaltyInvoice(
          invoiceId,
          adminId,
          reason.trim(),
        );

        res.json({
          success: true,
          message: "Penalty invoice reversed successfully",
        });
      } catch (error: any) {
        console.error("Error reversing penalty invoice:", error);
        res.status(500).json({
          success: false,
          message: error.message || "Error reversing penalty invoice",
        });
      }
    },
  );

  // Refund security deposit endpoint
  apiRouter.post(
    "/admin/orders/:orderId/refund-security-deposit",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        const adminId = req.user?.id;
        const { refundMethod, notes } = req.body;

        if (!adminId || isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid request" });
        }

        // Get order
        const order = await storage.getOrder(orderId);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }

        // Check if security deposit was paid
        if (!order.securityDepositRequired || !order.securityDepositPaid) {
          return res.status(400).json({
            message: "No security deposit to refund for this order",
          });
        }

        // Check if already refunded
        if (order.securityDepositRefunded) {
          return res.status(400).json({
            message: "Security deposit already refunded for this order",
          });
        }

        // Generate refund invoice using the existing method
        const refundInvoiceId =
          await invoiceGenerator.generateSecurityDepositRefundInvoice(
            orderId,
            adminId,
            undefined, // refundTransactionId - will be generated by Stripe if applicable
            notes,
          );

        // Update order to mark security deposit as refunded
        await storage.updateOrder(orderId, {
          securityDepositRefunded: true,
        });

        res.json({
          success: true,
          message: "Security deposit refunded successfully",
          invoiceId: refundInvoiceId,
          refundAmount: order.securityDepositAmount,
          currency: order.currency,
        });
      } catch (error) {
        console.error("Error refunding security deposit:", error);
        res.status(500).json({
          message: error.message || "Error processing security deposit refund",
        });
      }
    },
  );

  // Refund order (admin)
  app.post(
    "/api/admin/orders/:orderId/refund",
    authenticateToken,
    requireAdmin,
    async (req: AuthRequest, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        const adminId = req.user?.id;

        if (!adminId || isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid request" });
        }

        const order = await storage.getOrder(orderId);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }

        if (order.status === "refunded") {
          return res.status(400).json({ message: "Order is already refunded" });
        }

        if (order.paymentMethod !== "stripe" || !order.stripePaymentIntentId) {
          return res.status(400).json({
            message: "Only Stripe orders with a payment intent can be refunded through this endpoint. For COD orders, update the status manually.",
          });
        }

        let stripeRefundId: string | null = null;
        let subscriptionItemRemoved = false;

        const refund = await stripe.refunds.create({
          payment_intent: order.stripePaymentIntentId,
        });
        stripeRefundId = refund.id;
        console.log(`✅ Stripe refund created: ${refund.id} for order ${orderId}`);

        if (order.stripeSubscriptionItemId) {
          const subscriptionId = order.stripeSubscriptionId ||
            (await stripe.subscriptionItems.retrieve(order.stripeSubscriptionItemId)).subscription as string;

          const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
            expand: ["items"],
          });
          const itemCount = subscription.items.data.length;

          if (itemCount <= 1) {
            await stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: true });
            console.log(`✅ Cancelled subscription ${subscriptionId} (was last item, money already refunded separately)`);
          } else {
            await stripe.subscriptionItems.del(order.stripeSubscriptionItemId, {
              proration_behavior: "none",
            });
            console.log(`✅ Removed subscription item ${order.stripeSubscriptionItemId} from subscription (no proration)`);
          }
          subscriptionItemRemoved = true;
        }

        await storage.updateOrder(orderId, {
          status: "refunded",
          paymentStatus: "refunded",
          ...(order.securityDepositRequired && order.securityDepositPaid
            ? { securityDepositRefunded: true }
            : {}),
        });

        const refundAmount = parseFloat(order.totalAmount?.toString() || "0");
        await storage.createBillingHistory({
          orderId: orderId,
          amount: -refundAmount,
          currency: order.currency || "USD",
          status: "refunded",
          paymentMethod: order.paymentMethod || "unknown",
          stripePaymentIntentId: order.stripePaymentIntentId || undefined,
          stripeSubscriptionId: order.stripeSubscriptionId || undefined,
          adminNotes: `Order refunded by admin (User ID: ${adminId})${stripeRefundId ? `. Stripe refund: ${stripeRefundId}` : ""}${subscriptionItemRemoved ? ". Subscription item removed (no proration)." : ""}`,
          paidAt: new Date(),
        });

        try {
          const user = await storage.getUser(order.userId);
          const billingDetails =
            typeof order.billingDetails === "string"
              ? JSON.parse(order.billingDetails)
              : order.billingDetails;
          const items =
            typeof order.items === "string"
              ? JSON.parse(order.items)
              : order.items;
          const customerEmail = billingDetails?.email || user?.email;
          if (customerEmail) {
            const { sendOrderRefundEmail } = await import("./emailService");
            await sendOrderRefundEmail({
              orderId,
              customerEmail,
              customerName: billingDetails?.fullName || user?.fullName || "Customer",
              totalAmount: order.totalAmount?.toString() || "0",
              currency: order.currency || "USD",
              paymentMethod: order.paymentMethod || "stripe",
              items: (items || []).map((i: Record<string, unknown>) => ({ name: (i.name as string) || "Item", quantity: (i.quantity as number) || 1 })),
              stripeRefundId,
              securityDepositAmount:
                order.securityDepositRequired && order.securityDepositPaid
                  ? order.securityDepositAmount
                  : null,
            });
          }
        } catch (emailError) {
          console.error("Failed to send refund notification emails:", emailError);
        }

        res.json({
          success: true,
          message: "Order refunded successfully",
          orderId,
          stripeRefundId,
          subscriptionItemRemoved,
          refundAmount: order.totalAmount,
          currency: order.currency,
        });
      } catch (error: any) {
        console.error("Error refunding order:", error);
        res.status(500).json({
          message: error.message || "Error processing order refund",
        });
      }
    },
  );

  // Download invoice PDF (admin)
  app.get(
    "/api/admin/invoices/:invoiceId/pdf",
    (req: Request, res: Response, next: NextFunction) => {
      // Support token via query parameter for PDF downloads
      if (req.query.token && !req.headers.authorization) {
        req.headers.authorization = `Bearer ${req.query.token}`;
      }
      authenticateToken(req, res, next);
    },
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { invoiceId } = req.params;

        const pdf = await pdfGenerator.generateInvoicePDF(invoiceId);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="invoice-${invoiceId}.pdf"`,
        );
        res.send(pdf);
      } catch (error) {
        console.error("Error generating invoice PDF:", error);
        res.status(500).json({ error: "Failed to generate invoice PDF" });
      }
    },
  );
  // Download rental agreement PDF (admin)
  app.get(
    "/api/admin/rental-agreements/:agreementId/pdf",
    (req: Request, res: Response, next: NextFunction) => {
      // Support token via query parameter for PDF downloads
      if (req.query.token && !req.headers.authorization) {
        req.headers.authorization = `Bearer ${req.query.token}`;
      }
      authenticateToken(req, res, next);
    },
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const agreementId = parseInt(req.params.agreementId);

        if (isNaN(agreementId)) {
          return res.status(400).json({ error: "Invalid agreement ID" });
        }

        const pdf = await pdfGenerator.generateRentalAgreementPDF(agreementId);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="rental-agreement-${agreementId}.pdf"`,
        );
        res.send(pdf);
      } catch (error) {
        console.error("Error generating rental agreement PDF:", error);
        res
          .status(500)
          .json({ error: "Failed to generate rental agreement PDF" });
      }
    },
  );
  // Get user invoices
  app.get(
    "/api/user/invoices",
    authenticateToken,
    async (req: Request, res: Response) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ error: "User not authenticated" });
        }

        const invoices = await invoiceGenerator.getUserInvoices(userId);
        res.json(invoices);
      } catch (error) {
        console.error("Error fetching user invoices:", error);
        res.status(500).json({ error: "Failed to fetch invoices" });
      }
    },
  );
  // Download user invoice PDF
  app.get(
    "/api/user/invoices/:invoiceId/pdf",
    (req: Request, res: Response, next: NextFunction) => {
      // Support token via query parameter for PDF downloads
      if (req.query.token && !req.headers.authorization) {
        req.headers.authorization = `Bearer ${req.query.token}`;
      }
      authenticateToken(req, res, next);
    },
    async (req: Request, res: Response) => {
      try {
        const userId = req.user?.id;
        const { invoiceId } = req.params;

        if (!userId) {
          return res.status(401).json({ error: "User not authenticated" });
        }

        // Verify the invoice belongs to the user
        const userInvoices = await invoiceGenerator.getUserInvoices(userId);
        const invoice = userInvoices.find((inv) => inv.id === invoiceId);

        if (!invoice) {
          return res.status(404).json({ error: "Invoice not found" });
        }

        const pdf = await pdfGenerator.generateInvoicePDF(invoiceId);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="invoice-${invoiceId}.pdf"`,
        );
        res.send(pdf);
      } catch (error) {
        console.error("Error generating user invoice PDF:", error);
        res.status(500).json({ error: "Failed to generate invoice PDF" });
      }
    },
  );
  // Download user rental agreement PDF
  app.get(
    "/api/user/rental-agreements/:agreementId/pdf",
    (req: Request, res: Response, next: NextFunction) => {
      // Support token via query parameter for PDF downloads
      if (req.query.token && !req.headers.authorization) {
        req.headers.authorization = `Bearer ${req.query.token}`;
      }
      authenticateToken(req, res, next);
    },
    async (req: Request, res: Response) => {
      try {
        const userId = req.user?.id;
        const agreementId = parseInt(req.params.agreementId);

        if (!userId) {
          return res.status(401).json({ error: "User not authenticated" });
        }

        if (isNaN(agreementId)) {
          return res.status(400).json({ error: "Invalid agreement ID" });
        }

        // Verify the agreement belongs to the user
        const agreement = await storage.getRentalAgreementById(agreementId);
        if (!agreement || agreement.userId !== userId) {
          return res.status(404).json({ error: "Rental agreement not found" });
        }

        const pdf = await pdfGenerator.generateRentalAgreementPDF(agreementId);

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="rental-agreement-${agreementId}.pdf"`,
        );
        res.send(pdf);
      } catch (error) {
        console.error("Error generating user rental agreement PDF:", error);
        res
          .status(500)
          .json({ error: "Failed to generate rental agreement PDF" });
      }
    },
  );
  // Manual invoice generation trigger (admin only)
  app.post(
    "/api/admin/trigger-invoice-generation",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const result = await triggerInvoiceGenerationManually();
        res.json(result);
      } catch (error) {
        console.error("Error triggering invoice generation:", error);
        res.status(500).json({ error: "Failed to trigger invoice generation" });
      }
    },
  );

  // Regenerate invoices for specific orders (admin only)
  app.post(
    "/api/admin/regenerate-invoices",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { orderIds } = req.body;

        if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
          return res
            .status(400)
            .json({ error: "Order IDs are required and must be an array" });
        }

        await invoiceGenerator.regenerateInvoiceForOrders(orderIds);
        res.json({
          success: true,
          message: `Invoices regenerated for orders: ${orderIds.join(", ")}`,
        });
      } catch (error) {
        console.error("Error regenerating invoices:", error);
        res.status(500).json({ error: "Failed to regenerate invoices" });
      }
    },
  );

  // Generate prorated invoices for delivered orders (admin only)
  app.post(
    "/api/admin/generate-prorated-invoices",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { orderIds } = req.body;

        if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
          return res
            .status(400)
            .json({ error: "Order IDs are required and must be an array" });
        }

        const results = [];
        for (const orderId of orderIds) {
          try {
            await invoiceGenerator.generateProratedInvoice(orderId);
            results.push({ orderId, success: true });
          } catch (error) {
            results.push({ orderId, success: false, error: error.message });
          }
        }

        res.json({
          success: true,
          message: `Prorated invoices processed for orders: ${orderIds.join(", ")}`,
          results: results,
        });
      } catch (error) {
        console.error("Error generating prorated invoices:", error);
        res.status(500).json({ error: "Failed to generate prorated invoices" });
      }
    },
  );

  // Generate cancellation prorated invoices for cancelled orders (admin only)
  app.post(
    "/api/admin/generate-cancellation-prorated-invoices",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { orderIds } = req.body;

        if (!orderIds || !Array.isArray(orderIds) || orderIds.length === 0) {
          return res
            .status(400)
            .json({ error: "Order IDs are required and must be an array" });
        }

        const cancelledBy = (req as AuthRequest).user?.id;
        const results = [];

        for (const orderId of orderIds) {
          try {
            await invoiceGenerator.generateCancellationProratedInvoice(
              orderId,
              cancelledBy,
            );
            results.push({ orderId, success: true });
          } catch (error) {
            results.push({ orderId, success: false, error: error.message });
          }
        }

        res.json({
          success: true,
          message: `Cancellation prorated invoices processed for orders: ${orderIds.join(", ")}`,
          results: results,
        });
      } catch (error) {
        console.error(
          "Error generating cancellation prorated invoices:",
          error,
        );
        res
          .status(500)
          .json({ error: "Failed to generate cancellation prorated invoices" });
      }
    },
  );

  // Manual Stripe verification trigger (admin only)
  app.post(
    "/api/admin/trigger-stripe-verification",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const result = await triggerStripeVerificationManually();
        res.json(result);
      } catch (error) {
        console.error("Error triggering Stripe verification:", error);
        res
          .status(500)
          .json({ error: "Failed to trigger Stripe verification" });
      }
    },
  );
  // Verify Stripe payments for specific customer and month
  app.post(
    "/api/admin/verify-stripe-payment",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { customerId, invoiceDate } = req.body;

        if (!customerId || !invoiceDate) {
          return res.status(400).json({
            error: "Customer ID and invoice date are required",
          });
        }

        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const status = await stripePaymentVerifier.checkInvoiceForMonth(
          customerId,
          new Date(invoiceDate),
        );

        res.json({
          customerId,
          invoiceDate,
          status,
          message: `Invoice status for ${new Date(invoiceDate).toLocaleDateString()}: ${status}`,
        });
      } catch (error) {
        console.error("Error verifying specific Stripe payment:", error);
        res.status(500).json({ error: "Failed to verify Stripe payment" });
      }
    },
  );

  // Audit and fix invoice statuses
  app.post(
    "/api/admin/audit-invoice-statuses",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const result = await stripePaymentVerifier.auditAndFixInvoiceStatuses();
        res.json(result);
      } catch (error) {
        console.error("Error auditing invoice statuses:", error);
        res.status(500).json({ error: "Failed to audit invoice statuses" });
      }
    },
  );

  // Monitor upcoming Stripe invoices
  app.get(
    "/api/admin/monitor-upcoming-invoices",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const result =
          await stripePaymentVerifier.monitorUpcomingStripeInvoices();
        res.json(result);
      } catch (error) {
        console.error("Error monitoring upcoming invoices:", error);
        res.status(500).json({ error: "Failed to monitor upcoming invoices" });
      }
    },
  );

  // Track specific Stripe invoice by number
  app.post(
    "/api/admin/track-stripe-invoice",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { invoiceNumber } = req.body;

        if (!invoiceNumber) {
          return res.status(400).json({ error: "Invoice number is required" });
        }

        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const result =
          await stripePaymentVerifier.trackStripeInvoiceByNumber(invoiceNumber);
        res.json(result);
      } catch (error) {
        console.error("Error tracking Stripe invoice:", error);
        res.status(500).json({ error: "Failed to track Stripe invoice" });
      }
    },
  );

  // Auto-sync invoice status by Stripe invoice number
  app.post(
    "/api/admin/auto-sync-by-invoice-number",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { invoiceNumber } = req.body;

        if (!invoiceNumber) {
          return res.status(400).json({ error: "Invoice number is required" });
        }

        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const result =
          await stripePaymentVerifier.autoSyncByInvoiceNumber(invoiceNumber);
        res.json(result);
      } catch (error) {
        console.error("Error auto-syncing by invoice number:", error);
        res
          .status(500)
          .json({ error: "Failed to auto-sync by invoice number" });
      }
    },
  );

  // Check invoice correlation
  app.get(
    "/api/admin/check-invoice-correlation",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { subscriptionId } = req.query;

        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const result = await stripePaymentVerifier.checkInvoiceCorrelation(
          subscriptionId as string,
        );
        res.json(result);
      } catch (error) {
        console.error("Error checking invoice correlation:", error);
        res.status(500).json({ error: "Failed to check invoice correlation" });
      }
    },
  );

  // Sync subscription invoice status
  app.post(
    "/api/admin/sync-subscription-invoice",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { subscriptionId } = req.body;

        if (!subscriptionId) {
          return res.status(400).json({ error: "Subscription ID is required" });
        }

        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        await stripePaymentVerifier.syncSubscriptionInvoiceStatus(
          subscriptionId,
        );

        res.json({
          success: true,
          message: `Subscription ${subscriptionId} invoice status synced successfully`,
        });
      } catch (error) {
        console.error("Error syncing subscription invoice:", error);
        res
          .status(500)
          .json({ error: "Failed to sync subscription invoice status" });
      }
    },
  );

  // Get Stripe verification system status
  app.get(
    "/api/admin/stripe-verification-status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const { stripePaymentVerifier } = await import(
          "./stripePaymentVerifier"
        );
        const status = await stripePaymentVerifier.getVerificationStatus();
        res.json(status);
      } catch (error) {
        console.error("Error getting verification status:", error);
        res.status(500).json({ error: "Failed to get verification status" });
      }
    },
  );
  // Server-side translation cache with memory management
  const serverTranslationCache: Record<
    string,
    { data: Record<string, string>; timestamp: number; etag: string }
  > = {};
  const CACHE_DURATION = 10 * 60 * 1000; // 10 minutes server cache
  const CLIENT_CACHE_DURATION = 300; // 5 minutes client cache

  // Cleanup old cache entries periodically
  setInterval(() => {
    const now = Date.now();
    for (const [key, value] of Object.entries(serverTranslationCache)) {
      if (now - value.timestamp > CACHE_DURATION * 2) {
        delete serverTranslationCache[key];
        console.log(`Cleaned up old cache entry for ${key}`);
      }
    }
  }, CACHE_DURATION);

  // Get language strings
  app.get(
    "/api/languages/:languageCode",
    async (req: Request, res: Response) => {
      try {
        const languageCode = req.params.languageCode || "en";
        console.log(`Fetching translations for language: ${languageCode}`);

        const { translationManager } = await import("./translationManager");
        const translations =
          await translationManager.getTranslations(languageCode);
        console.log(
          `Found ${Object.keys(translations).length} translation strings for ${languageCode}`,
        );

        // If no translations found, return default fallback data
        if (Object.keys(translations).length === 0) {
          console.log(
            `No translations found for ${languageCode}, returning default fallbacks`,
          );
          const defaultTranslations = {
            "nav.home": "Home",
            "nav.browse": "Browse",
            "nav.blog": "Blog",
            "nav.contact": "Contact",
            "nav.my_account": "My Account",
            "nav.admin": "Admin",
            "nav.signin": "Sign In",
            "nav.signout": "Sign Out",
          };
          return res.json(defaultTranslations);
        }

        res.json(translations);
      } catch (error) {
        console.error("Error fetching language strings:", error);

        // Return fallback translations instead of error
        const fallbackTranslations = {
          "nav.home": "Home",
          "nav.browse": "Browse",
          "nav.blog": "Blog",
          "nav.contact": "Contact",
          "nav.my_account": "My Account",
          "nav.admin": "Admin",
          "nav.signin": "Sign In",
          "nav.signout": "Sign Out",
        };

        res.json(fallbackTranslations);
      }
    },
  );

  // Bulk translation endpoint for faster initial loading
  app.get("/api/translations/all", async (req: Request, res: Response) => {
    try {
      const { translationManager } = await import("./translationManager");
      const languages = await translationManager.getAvailableLanguages();
      const allTranslations: Record<string, Record<string, string>> = {};

      for (const lang of languages) {
        const cached = serverTranslationCache[lang];
        if (cached && Date.now() - cached.timestamp < CACHE_DURATION) {
          allTranslations[lang] = cached.data;
        } else {
          const translations = await translationManager.getTranslations(lang);

          serverTranslationCache[lang] = {
            data: translations,
            timestamp: Date.now(),
          };
          allTranslations[lang] = translations;
        }
      }

      res.set({
        "Cache-Control": "public, max-age=3600",
        "X-Cache": "BULK",
      });

      res.json(allTranslations);
    } catch (error) {
      console.error("Error fetching all translations:", error);
      res.status(500).json({ message: "Failed to fetch translations" });
    }
  });

  // Sync Stripe customers by email (temporary utility)
  // apiRouter.post(
  //   "/sync-stripe-customers",
  //   authenticateToken,
  //   async (req: AuthRequest, res: Response) => {
  //     try {
  //       // Only allow admin users to run this operation
  //       if (!req.user?.isAdmin) {
  //         return res.status(403).json({ message: "Admin access required" });
  //       }

  //       const results = {
  //         processed: 0,
  //         synced: 0,
  //         errors: [],
  //         skipped: 0
  //       };

  //       // Get all users from your database
  //       const users = await storage.getUsers();

  //       console.log(`🔄 Starting Stripe customer sync for ${users.length} users...`);

  //       for (const user of users) {
  //         if (!user.email) {
  //           results.skipped++;
  //           console.log(`⚠️ Skipping user ${user.id} - no email address`);
  //           continue;
  //         }

  //         results.processed++;
  //         console.log(`📧 Processing user: ${user.email} (ID: ${user.id})`);

  //         try {
  //           // Search for Stripe customer by email
  //           const stripeCustomers = await stripe.customers.list({
  //             email: user.email,
  //             limit: 1
  //           });

  //           if (stripeCustomers.data.length === 0) {
  //             console.log(`❌ No Stripe customer found for email: ${user.email}`);
  //             continue;
  //           }

  //           const stripeCustomer = stripeCustomers.data[0];
  //           console.log(`✅ Found Stripe customer ${stripeCustomer.id} for ${user.email}`);

  //           // Update user's Stripe customer ID if not already set
  //           if (!user.stripeCustomerId) {
  //             await storage.updateUserStripeCustomerId(user.id, stripeCustomer.id);
  //             console.log(`🔗 Updated user ${user.id} with Stripe customer ID: ${stripeCustomer.id}`);
  //           }

  //           // Get customer's default payment method
  //           let paymentMethodToSync = null;

  //           if (stripeCustomer.invoice_settings?.default_payment_method) {
  //             paymentMethodToSync = stripeCustomer.invoice_settings.default_payment_method as string;
  //             console.log(`💳 Found default payment method: ${paymentMethodToSync}`);
  //           } else {
  //             // Try to get any payment methods attached to customer
  //             const paymentMethods = await stripe.paymentMethods.list({
  //               customer: stripeCustomer.id,
  //               type: 'card',
  //               limit: 1
  //             });

  //             if (paymentMethods.data.length > 0) {
  //               paymentMethodToSync = paymentMethods.data[0].id;
  //               console.log(`💳 Found attached payment method: ${paymentMethodToSync}`);
  //             }
  //           }

  //           if (paymentMethodToSync) {
  //             // Check if payment method already exists in database
  //             const existingMethods = await storage.getPaymentMethodsByUser(user.id);
  //             const methodExists = existingMethods.some(pm => pm.stripePaymentMethodId === paymentMethodToSync);

  //             if (!methodExists) {
  //               try {
  //                 // Retrieve payment method details from Stripe
  //                 const paymentMethod = await stripe.paymentMethods.retrieve(paymentMethodToSync);

  //                 if (paymentMethod.card) {
  //                   // Save payment method to database
  //                   await storage.createPaymentMethod({
  //                     userId: user.id,
  //                     stripePaymentMethodId: paymentMethodToSync,
  //                     last4: paymentMethod.card.last4,
  //                     brand: paymentMethod.card.brand,
  //                     expMonth: paymentMethod.card.exp_month,
  //                     expYear: paymentMethod.card.exp_year,
  //                     isDefault: true
  //                   });

  //                   results.synced++;
  //                   console.log(`✅ Synced payment method **** ${paymentMethod.card.last4} for user: ${user.email}`);
  //                 } else {
  //                   console.log(`⚠️ Payment method ${paymentMethodToSync} is not a card type`);
  //                 }
  //               } catch (pmError) {
  //                 console.error(`❌ Error retrieving payment method ${paymentMethodToSync}:`, pmError);
  //                 results.errors.push({
  //                   email: user.email,
  //                   error: `Failed to retrieve payment method: ${pmError.message}`
  //                 });
  //               }
  //             } else {
  //               console.log(`⏭️ Payment method already exists for user: ${user.email}`);
  //             }
  //           } else {
  //             console.log(`⚠️ No payment methods found for Stripe customer: ${stripeCustomer.id}`);
  //           }

  //         } catch (userError) {
  //           console.error(`❌ Error processing user ${user.email}:`, userError);
  //           results.errors.push({
  //             email: user.email,
  //             error: userError.message
  //           });
  //         }
  //       }

  //       console.log(`🏁 Stripe customer sync completed:`);
  //       console.log(`   - Total users: ${users.length}`);
  //       console.log(`   - Processed: ${results.processed}`);
  //       console.log(`   - Synced: ${results.synced}`);
  //       console.log(`   - Skipped: ${results.skipped}`);
  //       console.log(`   - Errors: ${results.errors.length}`);

  //       res.json({
  //         message: "Stripe customer sync completed",
  //         results: {
  //           ...results,
  //           totalUsers: users.length,
  //           successRate: results.processed > 0 ? ((results.synced / results.processed) * 100).toFixed(1) + '%' : '0%'
  //         }
  //       });

  //     } catch (error) {
  //       console.error("❌ Error syncing Stripe customers:", error);
  //       res.status(500).json({
  //         message: "Error syncing Stripe customers",
  //         error: error.message
  //       });
  //     }
  //   }
  // );
  // Contact form submission route
  apiRouter.post("/contact", async (req: Request, res: Response) => {
    try {
      const { name, email, phone, company, subject, message, inquiryType } =
        req.body;

      if (!name || !email || !subject || !message) {
        return res.status(400).json({
          message: "Name, email, subject, and message are required",
        });
      }

      // Send notification email to admins
      try {
        const { sendContactFormNotificationEmail } = await import(
          "./emailService"
        );
        await sendContactFormNotificationEmail({
          name,
          email,
          phone: phone || "Not provided",
          company: company || "Not provided",
          subject,
          message,
          inquiryType: inquiryType || "General Inquiry",
          submittedAt: new Date(),
        });

        console.log(
          `📧 Contact form notification sent for inquiry from ${email}`,
        );
      } catch (emailError) {
        console.error("Failed to send contact form notification:", emailError);
        // Don't fail the submission if email fails
      }

      res.json({
        success: true,
        message:
          "Thank you for contacting us. We'll get back to you within 24 hours.",
      });
    } catch (error) {
      console.error("Error processing contact form:", error);
      res.status(500).json({ message: "Internal server error" });
    }
  });
  // Register the API router
  app.use("/api/kyc", kycRoutes);
  app.use("/api", apiRouter);
  // Register wallet routes
  app.use("/api", walletRoutes);
  // Mount ticket routes
  app.use("/api/tickets", ticketRoutes);
  // Import and mount the new employee router
  app.use("/api/employee", employeeRouter);
  // Register chatbot routes
  app.use("/api/chatbot", chatbotRoutes);
  app.use("/api/promotion", promotionRouter);
  app.use("/api", redirectRouter);
  // Register meeting routes
  app.use("/api/meetings", meetingRoutes);
  app.use("/api", productRequestRoutes);
  app.use("/api/partner-register", partnerRegistrationRoutes);
  
  // ChatGPT Plugin routes
  app.use("/api/chatgpt", chatgptPluginRoutes);
  
  // Serve .well-known files for ChatGPT plugin
  app.get("/.well-known/ai-plugin.json", (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.sendFile("public/.well-known/ai-plugin.json", { root: process.cwd() });
  });
  
  app.get("/.well-known/openapi.json", (req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.sendFile("public/.well-known/openapi.json", { root: process.cwd() });
  });

  // User profile endpoints
  app.get(
    "/api/user/profile",
    authenticateToken,
    async (req: AuthRequest, res) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const user = await storage.getUser(userId);
        if (!user) {
          return res.status(404).json({ message: "User not found" });
        }

        res.json({
          id: user.id,
          username: user.username,
          name: user.name,
          email: user.email,
          mobileNumber: user.mobileNumber,
          designation: user.designation,
          isAdmin: user.isAdmin,
          isVerified: user.isVerified,
          walletBalance: user.walletBalance,
          walletBalanceAED: user.walletBalanceAED,
          walletBalanceSAR: user.walletBalanceSAR,
          promotionBalance: user.promotionBalance,
          promotionBalanceAED: user.promotionBalanceAED,
          promotionBalanceSAR: user.promotionBalanceSAR,
        });
      } catch (error) {
        console.error("Error fetching user profile:", error);
        res.status(500).json({ message: "Failed to fetch user profile" });
      }
    },
  );

  app.patch(
    "/api/user/profile",
    authenticateToken,
    async (req: AuthRequest, res) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }

        const {
          name,
          email,
          mobileNumber,
          designation,
          currentPassword,
          newPassword,
        } = req.body;

        // If password change is requested, verify current password
        if (newPassword && currentPassword) {
          const user = await storage.getUser(userId);
          if (!user) {
            return res.status(404).json({ message: "User not found" });
          }

          const bcrypt = await import("bcrypt");
          const isCurrentPasswordValid = await bcrypt.compare(
            currentPassword,
            user.password,
          );
          if (!isCurrentPasswordValid) {
            return res
              .status(400)
              .json({ message: "Current password is incorrect" });
          }

          const hashedNewPassword = await bcrypt.hash(newPassword, 10);
          await storage.updateUser(userId, {
            name,
            email,
            mobileNumber,
            designation,
            password: hashedNewPassword,
          });
        } else {
          await storage.updateUser(userId, {
            name,
            email,
            mobileNumber,
            designation,
          });
        }

        const updatedUser = await storage.getUser(userId);
        const { password, ...userData } = updatedUser!;

        res.json(userData);
      } catch (error) {
        console.error("Error updating user profile:", error);
        res.status(500).json({ message: "Failed to update profile" });
      }
    },
  );

  app.patch(
    "/api/user/company",
    authenticateToken,
    async (req: AuthRequest, res) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const {
          businessName,
          vatNumber,
          authorisedSignatoryName,
          authorisedSignatoryEmail,
          authorisedSignatoryDesignation,
          ccEmail,
          businessSize,
        } = req.body;

        // Check if company information already exists
        const existingInfo = await storage.getCompanyInformation(userId);

        if (existingInfo) {
          const updatedInfo = await storage.updateCompanyInformation(userId, {
            businessName,
            vatNumber,
            authorisedSignatoryName,
            authorisedSignatoryEmail,
            authorisedSignatoryDesignation,
            ccEmail,
            businessSize,
          });
          res.json(updatedInfo);
        } else {
          const newInfo = await storage.createCompanyInformation({
            userId,
            businessName,
            vatNumber,
            authorisedSignatoryName,
            authorisedSignatoryEmail,
            authorisedSignatoryDesignation,
            ccEmail,
            businessSize,
          });
          res.json(newInfo);
        }
      } catch (error) {
        console.error("Error updating company info:", error);
        res
          .status(500)
          .json({ message: "Failed to update company information" });
      }
    },
  );

  app.patch(
    "/api/user/billing-address",
    authenticateToken,
    async (req: AuthRequest, res) => {
      try {
        const userId = req.user?.id;
        if (!userId) {
          return res.status(401).json({ message: "Unauthorized" });
        }
        const { fullName, mobileNumber, address, city, country } = req.body;

        // Check if billing address already exists
        const existingAddress = await storage.getBillingAddress(userId);

        if (existingAddress) {
          const updatedAddress = await storage.updateBillingAddress(userId, {
            fullName,
            mobileNumber,
            address,
            city,
            country,
          });
          res.json(updatedAddress);
        } else {
          const newAddress = await storage.createBillingAddress({
            userId,
            fullName,
            mobileNumber,
            address,
            city,
            country,
          });
          res.json(newAddress);
        }
      } catch (error) {
        console.error("Error updating billing address:", error);
        res.status(500).json({ message: "Failed to update billing address" });
      }
    },
  );

  // Admin endpoint to resume a Stripe subscription that was scheduled to cancel
  app.post(
    "/api/admin/resume-subscription/:subscriptionId",
    authenticateToken,
    requireAdmin,
    async (req, res) => {
      try {
        const { subscriptionId } = req.params;
        
        if (!subscriptionId) {
          return res.status(400).json({ success: false, message: "Subscription ID is required" });
        }

        // Get the subscription from Stripe to verify it exists and check its status
        const subscription = await stripe.subscriptions.retrieve(subscriptionId);
        
        if (!subscription) {
          return res.status(404).json({ success: false, message: "Subscription not found" });
        }

        // Check if subscription is already cancelled (not just scheduled to cancel)
        if (subscription.status === "canceled") {
          return res.status(400).json({ 
            success: false, 
            message: "Cannot resume a subscription that is already cancelled. You need to create a new subscription." 
          });
        }

        // Check if subscription is scheduled to cancel at period end
        if (!subscription.cancel_at_period_end) {
          return res.status(400).json({ 
            success: false, 
            message: "Subscription is not scheduled for cancellation, no action needed" 
          });
        }

        // Resume the subscription by setting cancel_at_period_end to false
        await stripe.subscriptions.update(subscriptionId, {
          cancel_at_period_end: false,
        });

        // Update all related orders to clear scheduled_cancellation status
        const orders = await storage.getOrdersByStripeSubscriptionId(subscriptionId);
        for (const order of orders) {
          if (order.paymentStatus === "scheduled_cancellation") {
            await storage.updateOrderBilling(order.id, {
              paymentStatus: "active",
              status: "active",
              cancelledAt: undefined,
              cancelledBy: undefined,
            });

            // Log the resumption in billing history
            await storage.createBillingHistory({
              orderId: order.id,
              amount: 0,
              currency: order.currency || "USD",
              status: "resumed",
              paymentMethod: "stripe",
              stripeSubscriptionId: subscriptionId,
              adminNotes: `Subscription resumed by admin (User ID: ${(req as AuthRequest).user?.id})`,
              paidAt: new Date(),
            });
          }
        }

        console.log(`✅ Subscription ${subscriptionId} resumed by admin`);

        res.json({ 
          success: true, 
          message: "Subscription has been resumed successfully",
          subscriptionId 
        });
      } catch (error: any) {
        console.error("Failed to resume subscription:", error);
        res.status(500).json({ 
          success: false, 
          message: error.message || "Failed to resume subscription" 
        });
      }
    },
  );

  // Manual trigger for subscription extension notifications
  app.post(
    "/api/admin/trigger-subscription-extension-notifications",
    requireAdmin,
    async (req, res) => {
      try {
        const result =
          await triggerSubscriptionExtensionNotificationsManually();
        res.json(result);
      } catch (error) {
        console.error(
          "Failed to trigger subscription extension notifications:",
          error,
        );
        res
          .status(500)
          .json({ success: false, message: "Failed to trigger notifications" });
      }
    },
  );

  // Manual trigger for weekly admin notifications
  app.post(
    "/api/admin/trigger-weekly-admin-notifications",
    requireAdmin,
    async (req, res) => {
      try {
        const result = await triggerWeeklyAdminNotificationsManually();
        res.json(result);
      } catch (error) {
        console.error("Failed to trigger weekly admin notifications:", error);
        res.status(500).json({
          success: false,
          message: "Failed to trigger weekly admin notifications",
        });
      }
    },
  );

  // Manual trigger for subscription extension notifications
  app.post(
    "/api/admin/trigger-subscription-extension-notifications",
    requireAdmin,
    async (req, res) => {
      try {
        const result =
          await triggerSubscriptionExtensionNotificationsManually();
        res.json(result);
      } catch (error) {
        console.error(
          "Failed to trigger subscription extension notifications:",
          error,
        );
        res
          .status(500)
          .json({ success: false, message: "Failed to trigger notifications" });
      }
    },
  );

  // Manual trigger for weekly admin notifications
  app.post(
    "/api/admin/trigger-weekly-admin-notifications",
    requireAdmin,
    async (req, res) => {
      try {
        const result = await triggerWeeklyAdminNotificationsManually();
        res.json(result);
      } catch (error) {
        console.error("Failed to trigger weekly admin notifications:", error);
        res.status(500).json({
          success: false,
          message: "Failed to trigger weekly admin notifications",
        });
      }
    },
  );
  // Manual weekly document expiry summary trigger (admin only)
  app.post(
    "/api/admin/trigger-weekly-document-summary",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const result = await triggerWeeklyDocumentExpirySummaryManually();
        res.json(result);
      } catch (error) {
        console.error("Error triggering weekly document summary:", error);
        res
          .status(500)
          .json({ error: "Failed to trigger weekly document summary" });
      }
    },
  );

  // Direct Debit admin endpoints
  apiRouter.get(
    "/admin/direct-debit/orders",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const allOrders = await storage.getAllOrdersWithUsers();
        const ddOrders = allOrders.filter(
          (order: any) => order.paymentMethod === "direct_debit",
        );

        // Enrich with user details and backfill null directDebitStatus
        const enrichedOrders = await Promise.all(
          ddOrders.map(async (order: any) => {
            const user = await storage.getUser(order.userId);
            const billingDetails = typeof order.billingDetails === "string"
              ? JSON.parse(order.billingDetails)
              : order.billingDetails;

            // Backfill: if DD order has no directDebitStatus, set to dd_captured
            if (!order.directDebitStatus) {
              await storage.updateOrder(order.id, { directDebitStatus: "dd_captured" });
              order.directDebitStatus = "dd_captured";
            }

            return {
              ...order,
              customerName: user?.name || billingDetails?.fullName || billingDetails?.name || "Unknown",
              customerEmail: user?.email || billingDetails?.email || "Unknown",
              customerPhone: user?.phone || billingDetails?.phone || "N/A",
            };
          }),
        );

        res.json(enrichedOrders);
      } catch (error) {
        console.error("Error fetching direct debit orders:", error);
        res.status(500).json({ message: "Failed to fetch direct debit orders" });
      }
    },
  );

  apiRouter.patch(
    "/orders/:id/dd-status",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.id);
        const { directDebitStatus } = req.body;

        const validStatuses = ["dd_captured", "dd_sms_sent", "dd_active"];
        if (!validStatuses.includes(directDebitStatus)) {
          return res.status(400).json({
            message: `Invalid status. Must be one of: ${validStatuses.join(", ")}`,
          });
        }

        const order = await storage.getOrderById(orderId);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }
        if (order.paymentMethod !== "direct_debit") {
          return res
            .status(400)
            .json({ message: "Order is not a direct debit order" });
        }

        await storage.updateOrder(orderId, { directDebitStatus });

        // If marking as active, also update the order status to active
        if (directDebitStatus === "dd_active") {
          await storage.updateOrder(orderId, { status: "active" });
        }

        const updatedOrder = await storage.getOrderById(orderId);
        res.json(updatedOrder);
      } catch (error) {
        console.error("Error updating direct debit status:", error);
        res.status(500).json({ message: "Failed to update direct debit status" });
      }
    },
  );

  // Switch an active Stripe order to Direct Debit payment method
  apiRouter.post(
    "/admin/orders/:orderId/switch-to-direct-debit",
    authenticateToken,
    requireAdmin,
    async (req: Request, res: Response) => {
      try {
        const orderId = parseInt(req.params.orderId);
        if (isNaN(orderId)) {
          return res.status(400).json({ message: "Invalid order ID" });
        }

        const { billingDay } = req.body;
        if (!billingDay || billingDay < 1 || billingDay > 28) {
          return res.status(400).json({ message: "Billing day must be between 1 and 28" });
        }

        const order = await storage.getOrder(orderId);
        if (!order) {
          return res.status(404).json({ message: "Order not found" });
        }

        if (order.paymentMethod === "Direct Debit" || order.paymentMethod === "direct_debit") {
          return res.status(400).json({ message: "Order is already on Direct Debit" });
        }

        if (order.status === "cancelled") {
          return res.status(400).json({ message: "Cannot switch a cancelled order" });
        }

        const adminId = (req as AuthRequest).user?.id;

        // Calculate next billing date based on new billing day
        const now = new Date();
        let nextBilling = new Date(now.getFullYear(), now.getMonth(), billingDay);
        if (nextBilling <= now) {
          nextBilling.setMonth(nextBilling.getMonth() + 1);
        }

        // Switch payment method and clear Stripe subscription fields
        await storage.updateOrder(orderId, {
          paymentMethod: "Direct Debit",
          stripeSubscriptionId: null,
          stripeSubscriptionItemId: null,
          stripePriceId: null,
          billingDay: billingDay,
          nextBillingDate: nextBilling,
        });

        // Log the switch in billing history
        await storage.createBillingHistory({
          orderId,
          amount: 0,
          currency: order.currency || "AED",
          status: "note",
          paymentMethod: "Direct Debit",
          stripeSubscriptionId: order.stripeSubscriptionId || undefined,
          adminNotes: `Switched from Stripe to Direct Debit. Billing day set to ${billingDay}. Previous Stripe sub: ${order.stripeSubscriptionId || "N/A"}. Updated by Admin (User ID: ${adminId})`,
          paidAt: new Date(),
        });

        console.log(`✅ Order ${orderId} switched to Direct Debit (billing day ${billingDay}) by admin ${adminId}`);

        const updatedOrder = await storage.getOrder(orderId);
        res.json({
          success: true,
          message: "Order switched to Direct Debit successfully",
          order: updatedOrder,
        });
      } catch (error) {
        console.error("Error switching to Direct Debit:", error);
        res.status(500).json({ message: "Failed to switch to Direct Debit" });
      }
    },
  );

  const httpServer = createServer(app);
  const PORT = Number(process.env.PORT) || 5000;

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`🌐 Your site should be available at your Replit URL`);
  });

  return httpServer;
}
function getNextBillingDate(): Date {
  const date = new Date();
  date.setMonth(date.getMonth() + 1);
  date.setDate(1); // Set to 1st of next month
  date.setHours(0, 0, 0, 0); // Set time to midnight
  return date;
}
