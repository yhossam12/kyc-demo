import { triggerKycAssessment } from "./kycAssessmentEngine";
import { Request, Response } from "express";
import { storage } from "./storage";
import { z } from "zod";
import crypto from "crypto";
import multer from "multer";
import path from "path";
import fs from "fs";
import {
  uploadRegistrationDocument,
  uploadProductFile,
  uploadBlogFile,
  uploadDocumentFile,
  getFileUrl,
  deleteFile,
} from "./objectStorage";

// Temporary registration data store (in production, use Redis or database)
const tempRegistrationStore = new Map<string, any>();

// Validation schemas
const step1Schema = z.object({
  name: z.string().min(1, "Name is required"),
  businessName: z.string().min(1, "Business name is required"),
  email: z.string().email("Invalid email address"),
  phoneNumber: z
    .string()
    .min(10, "Phone number must be at least 10 characters"),
  password: z.string().min(6, "Password must be at least 6 characters"),
});

// Multer configuration for document uploads using memory storage
const uploadDocument = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      "image/jpeg",
      "image/jpg",
      "image/png",
      "application/pdf",
    ];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(
        new Error(
          "Invalid file type. Only JPG, PNG, and PDF files are allowed.",
        ),
      );
    }
  },
});

import { sendEmail, emailTemplates, sendWelcomeEmail } from "./emailService";

export const registerStep1 = async (req: Request, res: Response) => {
  try {
    const { savedCart, promotionCode, ...bodyData } = req.body;
    const validatedData = step1Schema.parse(bodyData);

    console.log("Checking email:", validatedData.email);

    // Check if email already exists
    const existingUser = await storage.getUserByEmail(validatedData.email);
    console.log(
      "Existing user found:",
      existingUser
        ? { id: existingUser.id, email: existingUser.email }
        : "None",
    );

    if (existingUser) {
      // User exists, return their ID so they can continue with document uploads
      console.log(
        `Existing user ${existingUser.id} continuing registration for document uploads`,
      );
      return res.json({
        success: true,
        userId: existingUser.id,
        message: "User found. You can now upload documents.",
        existingUser: true,
      });
    }
    // Import bcrypt for password hashing
    const bcrypt = await import("bcrypt");
    const SALT_ROUNDS = 10;
    // Hash the default password
    // Hash the user-provided password
    const hashedPassword = await bcrypt.hash(
      validatedData.password,
      SALT_ROUNDS,
    );
    // Create user directly in database with user's password
    const userData = {
      username: validatedData.email, // Use email as username
      password: hashedPassword,
      name: validatedData.name,
      email: validatedData.email,
      isAdmin: false,
      isVerified: false, // Will be verified after document approval
      savedCart: savedCart || null,
      promotionCode: promotionCode || null,
    };

    const newUser = await storage.createUser(userData);
    // Create company information record with business name
    try {
      await storage.createCompanyInformation({
        userId: newUser.id,
        businessName: validatedData.businessName,
      });
    } catch (companyError) {
      console.error(
        "Failed to create company information during registration:",
        companyError,
      );
      // Don't fail the registration if company info creation fails
    }

    // Create billing address with phone number
    try {
      await storage.createBillingAddress({
        userId: newUser.id,
        fullName: validatedData.name,
        mobileNumber: validatedData.phoneNumber,
        address: "",
        city: "",
        country: "",
      });
    } catch (billingError) {
      console.error(
        "Failed to create billing address during registration:",
        billingError,
      );
      // Don't fail the registration if billing address creation fails
    }

    // Send user welcome email immediately after account creation
    try {
      await sendWelcomeEmail(newUser.email, newUser.name);
      console.log(
        `Welcome email sent to ${newUser.email} after account creation`,
      );
    } catch (emailError) {
      console.error(
        "Failed to send welcome email after account creation:",
        emailError,
      );
      // Don't fail the registration if email fails
    }
    // Send admin notification email about new user
    try {
      const adminEmailsString = process.env.ADMIN_EMAIL || "admin@revent.store";
      const adminEmails = adminEmailsString
        .split(",")
        .map((email) => email.trim())
        .filter((email) => email);

      const emailPromises = adminEmails.map((adminEmail) =>
        sendEmail({
          to: adminEmail,
          subject: `New User Registration - ${newUser.name}`,
          content: `
            <h2 style="color: #007bff; margin-bottom: 20px;">👤 New User Registration</h2>
            <p style="color: #666; line-height: 1.6; margin-bottom: 20px;">
              A new user has registered on the platform and is pending document verification.
            </p>
            <div style="background-color: #e7f3ff; border: 1px solid #bee5eb; padding: 20px; border-radius: 8px; margin: 20px 0;">
              <h3 style="margin-top: 0; color: #004085;">User Information</h3>
              <p style="margin: 5px 0; color: #004085;"><strong>Name:</strong> ${newUser.name}</p>
              <p style="margin: 5px 0; color: #004085;"><strong>Email:</strong> ${newUser.email}</p>
              <p style="margin: 5px 0; color: #004085;"><strong>Business Name:</strong> ${validatedData.businessName}</p>
              <p style="margin: 5px 0; color: #004085;"><strong>Phone Number:</strong> ${validatedData.phoneNumber}</p>
              <p style="margin: 5px 0; color: #004085;"><strong>Registration Date:</strong> ${new Date().toLocaleString()}</p>
            </div>
            <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 0; color: #856404;">
                <strong>Next Steps:</strong><br>
                • User will upload identity and business documents<br>
                • Documents will require verification in the admin panel<br>
                • User account is currently pending verification
              </p>
            </div>
            <div style="text-align: center; margin: 30px 0;">
              <a href="${process.env.APP_URL}/admin/users" 
                 style="background-color: #007bff; color: white; padding: 15px 30px; text-decoration: none; border-radius: 8px; font-weight: bold; display: inline-block;">
                View User in Admin Panel
              </a>
            </div>
          `,
          isHtml: true,
        }),
      );

      await Promise.all(emailPromises);
      console.log(
        `Admin notification emails sent to: ${adminEmails.join(", ")} for new user ${newUser.id}`,
      );
    } catch (adminEmailError) {
      console.error(
        "Failed to send admin notification email:",
        adminEmailError,
      );
      // Don't fail the registration if admin email fails
    }
    res.json({
      success: true,
      userId: newUser.id,
      message: "Account created successfully",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({
        message: "Validation error",
        errors: error.errors,
      });
    }

    console.error("Step 1 registration error:", error);
    res.status(500).json({
      message: "Internal server error",
    });
  }
};

export const registerStep2 = [
  uploadDocument.single("file"),
  async (req: Request, res: Response) => {
    try {
      const { userId, documentType, oldFileUrl } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      if (!userId) {
        return res.status(400).json({ message: "User ID is required" });
      }

      if (!documentType) {
        return res.status(400).json({ message: "Document type is required" });
      }

      // Verify user exists
      const user = await storage.getUserById(parseInt(userId));
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // If there's an old file, delete it from Object Storage
      if (oldFileUrl) {
        try {
          const objectPath = oldFileUrl.replace("/uploads/", "");
          await deleteFile(objectPath);
          console.log(`Deleted old file: ${objectPath}`);
        } catch (deleteError) {
          console.error("Error deleting old file:", deleteError);
          // Continue with upload even if delete fails
        }
      }

      // Convert camelCase to snake_case for database
      const documentTypeMap: Record<string, string> = {
        idCardFront: "id_card_front",
        idCardBack: "id_card_back",
      };

      const dbDocumentType = documentTypeMap[documentType] || documentType;
      // Upload to Object Storage
      const objectPath = await uploadRegistrationDocument(
        file,
        userId,
        documentType,
      );

      // Save document to database with Object Storage path
      const documentData = {
        userId: parseInt(userId),
        documentType: dbDocumentType,
        filePath: objectPath,
        status: "pending",
      };

      await storage.createDocumentUpload(documentData);

      res.json({
        success: true,
        fileUrl: objectPath,
        message: "Document uploaded successfully",
      });
    } catch (error) {
      console.error("Step 2 registration error:", error);
      res.status(500).json({ message: "Upload failed" });
    }
  },
];

export const registerStep3 = [
  uploadDocument.single("file"),
  async (req: Request, res: Response) => {
    try {
      const { userId, documentType, oldFileUrl } = req.body;
      const file = req.file;

      if (!file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      if (!userId) {
        return res.status(400).json({ message: "User ID is required" });
      }

      if (!documentType) {
        return res.status(400).json({ message: "Document type is required" });
      }

      // Verify user exists
      const user = await storage.getUserById(parseInt(userId));
      if (!user) {
        return res.status(404).json({ message: "User not found" });
      }

      // If there's an old file, delete it from Object Storage
      if (oldFileUrl) {
        try {
          const objectPath = oldFileUrl.replace("/uploads/", "");
          await deleteFile(objectPath);
          console.log(`Deleted old file: ${objectPath}`);
        } catch (deleteError) {
          console.error("Error deleting old file:", deleteError);
          // Continue with upload even if delete fails
        }
      }

      // Convert camelCase to snake_case for database
      const documentTypeMap: Record<string, string> = {
        tradeLicense: "trade_license",
        bankStatement: "bank_statement",
        vatCertificate: "vat_certificate",
      };

      const dbDocumentType = documentTypeMap[documentType] || documentType;
      // Upload to Object Storage
      const objectPath = await uploadRegistrationDocument(
        file,
        userId,
        documentType,
      );

      // Save document to database with Object Storage path
      const documentData = {
        userId: parseInt(userId),
        documentType: dbDocumentType,
        filePath: objectPath,
        status: "pending",
      };

      await storage.createDocumentUpload(documentData);

      res.json({
        success: true,
        fileUrl: objectPath,
        message: "Document uploaded successfully",
      });
    } catch (error) {
      console.error("Step 3 registration error:", error);
      res.status(500).json({ message: "Upload failed" });
    }
  },
];

export const deleteRegistrationDocument = async (
  req: Request,
  res: Response,
) => {
  try {
    const { fileUrl } = req.body;

    if (!fileUrl) {
      return res.status(400).json({ message: "File URL is required" });
    }

    // Extract object path from URL
    const objectPath = fileUrl.replace("/uploads/", "");

    // Delete from Object Storage
    await deleteFile(objectPath);
    console.log(`Deleted registration document: ${objectPath}`);

    res.json({
      success: true,
      message: "Document deleted successfully",
    });
  } catch (error) {
    console.error("Delete registration document error:", error);
    res.status(500).json({ message: "Failed to delete document" });
  }
};

export const completeRegistration = async (req: Request, res: Response) => {
  try {
    const { userId } = req.body;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Verify user exists
    const user = await storage.getUserById(parseInt(userId));
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    // Registration is already complete since user was created in step 1
    // Documents are already saved in steps 2 and 3

    // Send welcome email
    // try {
    //   await sendWelcomeEmail(user.email, user.name);
    //   console.log(`Welcome email sent to ${user.email}`);
    // } catch (emailError) {
    //   console.error('Failed to send welcome email:', emailError);
    //   // Don't fail the registration if email fails
    // }

// Fire-and-forget KYC assessment — non-blocking
    triggerKycAssessment(parseInt(userId)).catch((err) => {
      console.error("KYC assessment trigger failed:", err);
    });
    res.json({
      success: true,
      userId: user.id,
      message:
        "Registration completed successfully- Please check your email for further instructions.",
    });
  } catch (error) {
    console.error("Complete registration error:", error);
    res.status(500).json({ message: "Registration completion failed" });
  }
};

export const getRegistrationStatus = async (req: Request, res: Response) => {
  try {
    const { userId } = req.params;

    if (!userId) {
      return res.status(400).json({ message: "User ID is required" });
    }

    // Get user and their documents
    const user = await storage.getUserById(parseInt(userId));
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const documents = await storage.getDocumentsByUser(parseInt(userId));

    // Check which steps are complete based on documents
    const step2Complete = documents.some(
      (doc) =>
        doc.documentType === "idCardFront" || doc.documentType === "idCardBack",
    );

    const step3Complete = documents.some((doc) =>
      ["tradeLicense", "bankStatement", "vatCertificate"].includes(
        doc.documentType,
      ),
    );

    res.json({
      success: true,
      data: {
        step1Complete: true, // Always true since user exists
        step2Complete,
        step3Complete,
        createdAt: user.createdAt,
      },
    });
  } catch (error) {
    console.error("Get registration status error:", error);
    res.status(500).json({ message: "Failed to get registration status" });
  }
};
