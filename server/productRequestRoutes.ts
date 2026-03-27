
import express, { Request, Response } from "express";
import { storage } from "./storage";
import { authenticateToken, requireAdmin, AuthRequest, generateToken } from "./middleware";
import { sendEmail } from "./emailService";
import bcrypt from "bcrypt";

const router = express.Router();

// Generate unique request number
function generateRequestNumber(): string {
  const timestamp = Date.now();
  const random = Math.floor(Math.random() * 1000);
  return `REQ-${timestamp}-${random}`;
}

// OTP store for product request email verification
interface OTPEntry {
  code: string;
  expiresAt: number;
  attempts: number;
  name: string;
  email: string;
}

const otpStore = new Map<string, OTPEntry>();
const OTP_EXPIRY_MS = 10 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Cleanup expired OTPs every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of otpStore.entries()) {
    if (now > entry.expiresAt) otpStore.delete(key);
  }
}, 5 * 60 * 1000);

// Rate limiting for OTP sends per email
const otpRateLimit = new Map<string, number>();

// Send OTP to email
router.post("/product-requests/send-otp", async (req: Request, res: Response) => {
  try {
    const { name, email } = req.body;
    if (!name || !email) {
      return res.status(400).json({ message: "Name and email are required" });
    }

    const key = email.toLowerCase();

    const lastSent = otpRateLimit.get(key);
    if (lastSent && Date.now() - lastSent < 30000) {
      return res.status(429).json({ message: "Please wait before requesting another code." });
    }

    const otp = generateOTP();

    otpStore.set(key, {
      code: otp,
      expiresAt: Date.now() + OTP_EXPIRY_MS,
      attempts: 0,
      name,
      email,
    });

    await sendEmail({
      to: email,
      subject: "Your Revent Verification Code",
      content: `
        <h2>Email Verification</h2>
        <p>Hi ${name},</p>
        <p>Your verification code is:</p>
        <div style="background-color: #f3e8ff; padding: 20px; text-align: center; margin: 20px 0; border-radius: 12px;">
          <h1 style="color: #7c3aed; letter-spacing: 8px; margin: 0; font-size: 32px;">${otp}</h1>
        </div>
        <p>This code is valid for 10 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `,
      isHtml: true,
    });

    otpRateLimit.set(key, Date.now());

    res.json({ success: true, message: "OTP sent to your email" });
  } catch (error: any) {
    console.error("Error sending OTP:", error);
    res.status(500).json({ message: "Failed to send verification code" });
  }
});

// Verify OTP and log user in
router.post("/product-requests/verify-otp", async (req: Request, res: Response) => {
  try {
    const { email, otp, requestNumber } = req.body;
    if (!otp) {
      return res.status(400).json({ message: "OTP is required" });
    }

    let resolvedEmail = email;
    if (!resolvedEmail && requestNumber) {
      const request = await storage.getProductRequestByNumber(requestNumber);
      if (request) {
        resolvedEmail = request.customerEmail;
      }
    }

    if (!resolvedEmail) {
      return res.status(400).json({ message: "Email or request number is required" });
    }

    const key = resolvedEmail.toLowerCase();
    const entry = otpStore.get(key);

    if (!entry) {
      return res.status(400).json({ message: "No verification code found. Please request a new one." });
    }

    if (Date.now() > entry.expiresAt) {
      otpStore.delete(key);
      return res.status(400).json({ message: "Verification code has expired. Please request a new one." });
    }

    if (entry.attempts >= MAX_OTP_ATTEMPTS) {
      otpStore.delete(key);
      return res.status(400).json({ message: "Too many attempts. Please request a new code." });
    }

    entry.attempts++;

    if (entry.code !== otp) {
      return res.status(400).json({ message: "Invalid verification code. Please try again." });
    }

    // OTP verified - clean up
    otpStore.delete(key);

    // Check if user exists
    let user = await storage.getUserByEmail(resolvedEmail);

    if (!user) {
      // Create user with random password
      const randomPassword = Math.random().toString(36).slice(-10) + Math.random().toString(36).slice(-10);
      const hashedPassword = await bcrypt.hash(randomPassword, 10);
      user = await storage.createUser({
        username: resolvedEmail.split("@")[0] + "_" + Date.now().toString(36),
        password: hashedPassword,
        name: entry.name,
        email: resolvedEmail,
        role: "user",
        isApproved: false,
      });
    }

    // Generate auth token
    const token = generateToken({
      id: user.id,
      username: user.username,
      isAdmin: user.role === "admin",
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
      },
    });
  } catch (error: any) {
    console.error("Error verifying OTP:", error);
    res.status(500).json({ message: "Failed to verify code" });
  }
});

// Public route - Create new product request
router.post("/product-requests", async (req: Request, res: Response) => {
  try {
    const {
      customerName,
      customerEmail,
      customerMobile,
      businessName,
      deviceType,
      purpose,
      items,
      customerNotes,
      currency = 'USD'
    } = req.body;

    // Validation
    if (!customerName || !customerEmail || !customerMobile || !deviceType || !purpose || !items?.length) {
      return res.status(400).json({ message: "Missing required fields" });
    }

    // Generate unique request number
    const requestNumber = generateRequestNumber();

    // Create product request
    const request = await storage.createProductRequest({
      requestNumber,
      customerName,
      customerEmail,
      customerMobile,
      businessName,
      deviceType,
      purpose,
      status: 'submitted',
      customerNotes,
      currency
    });

    // Create request items and calculate total
    let calculatedTotal = 0;
    for (const item of items) {
      const unitPrice = parseFloat(item.unitPrice) || 0;
      const itemTotal = parseFloat(item.totalPrice) || (unitPrice * (item.quantity || 1));
      calculatedTotal += itemTotal;
      await storage.createProductRequestItem({
        requestId: request.id,
        productId: item.productId || null,
        customProductName: item.customProductName || null,
        quantity: item.quantity,
        duration: item.duration || 3,
        unitPrice: unitPrice || undefined,
        totalPrice: itemTotal || undefined,
        storage: item.storage || null,
        color: item.color || null,
        condition: item.condition || null,
      });
    }

    // Update total price on the request
    if (calculatedTotal > 0) {
      await storage.updateProductRequest(request.id, { totalPrice: calculatedTotal });
    }

    // Create initial status history
    await storage.createProductRequestStatusHistory({
      requestId: request.id,
      status: 'submitted',
      notes: 'Request submitted by customer'
    });

    // Send confirmation email to customer
    const trackingLink = `${process.env.APP_URL}/quote-request?requestNumber=${requestNumber}`;
    
    await sendEmail({
      to: customerEmail,
      subject: 'Product Request Received - ' + requestNumber,
      content: `
        <h2>Thank you for your product request!</h2>
        <p>Hello ${customerName},</p>
        <p>We have received your product request. Here are the details:</p>
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Request Number:</strong> ${requestNumber}</p>
          <p style="margin: 5px 0;"><strong>Device Type:</strong> ${deviceType}</p>
          <p style="margin: 5px 0;"><strong>Purpose:</strong> ${purpose}</p>
          <p style="margin: 5px 0;"><strong>Items:</strong> ${items.length} product(s)</p>
        </div>
        <p>You can track your request status at any time:</p>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${trackingLink}" 
             style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
            View Your Request
          </a>
        </div>
        <p>We'll notify you once we prepare quote for your request.</p>
      `,
      isHtml: true
    });

    // Send notification to admin
    const adminEmails = process.env.SUPPORT_EMAIL?.split(',') || ['m.atiq@revent.store'];
    for (const adminEmail of adminEmails) {
      await sendEmail({
        to: adminEmail.trim(),
        subject: `New Product Request - ${requestNumber}`,
        content: `
          <h2>New Product Request Received</h2>
          <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
            <p style="margin: 5px 0;"><strong>Request Number:</strong> ${requestNumber}</p>
            <p style="margin: 5px 0;"><strong>Customer:</strong> ${customerName}</p>
            <p style="margin: 5px 0;"><strong>Email:</strong> ${customerEmail}</p>
            <p style="margin: 5px 0;"><strong>Mobile:</strong> ${customerMobile}</p>
            <p style="margin: 5px 0;"><strong>Business:</strong> ${businessName || 'N/A'}</p>
            <p style="margin: 5px 0;"><strong>Device Type:</strong> ${deviceType}</p>
            <p style="margin: 5px 0;"><strong>Purpose:</strong> ${purpose}</p>
            <p style="margin: 5px 0;"><strong>Items:</strong> ${items.length} product(s)</p>
          </div>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.APP_URL}/admin/product-requests/${request.id}" 
               style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
              View Request
            </a>
          </div>
        `,
        isHtml: true
      });
    }

    res.status(201).json({
      success: true,
      requestNumber,
      trackingLink
    });
  } catch (error) {
    console.error("Error creating product request:", error);
    res.status(500).json({ message: "Error creating product request" });
  }
});

// Public route - Get request email info for OTP login (returns masked email)
router.get("/product-requests/:requestNumber/email-info", async (req: Request, res: Response) => {
  try {
    const { requestNumber } = req.params;
    const request = await storage.getProductRequestByNumber(requestNumber);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    const email = request.customerEmail;
    const [local, domain] = email.split('@');
    const maskedLocal = local.length > 2
      ? local[0] + '*'.repeat(local.length - 2) + local[local.length - 1]
      : local[0] + '*';
    const maskedEmail = `${maskedLocal}@${domain}`;

    res.json({
      maskedEmail,
      customerName: request.customerName,
      status: request.status,
    });
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
});

// Public route - Send OTP for a specific request (auto-fills email from request)
router.post("/product-requests/:requestNumber/send-login-otp", async (req: Request, res: Response) => {
  try {
    const { requestNumber } = req.params;
    const request = await storage.getProductRequestByNumber(requestNumber);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    const email = request.customerEmail;
    const name = request.customerName;
    const key = email.toLowerCase();

    const lastSent = otpRateLimit.get(key);
    if (lastSent && Date.now() - lastSent < 30000) {
      return res.status(429).json({ message: "Please wait before requesting another code." });
    }

    const otp = generateOTP();

    otpStore.set(key, {
      code: otp,
      expiresAt: Date.now() + OTP_EXPIRY_MS,
      attempts: 0,
      name,
      email,
    });

    await sendEmail({
      to: email,
      subject: "Your Revent Verification Code",
      content: `
        <h2>Email Verification</h2>
        <p>Hi ${name},</p>
        <p>Your verification code is:</p>
        <div style="background-color: #f3e8ff; padding: 20px; text-align: center; margin: 20px 0; border-radius: 12px;">
          <h1 style="color: #7c3aed; letter-spacing: 8px; margin: 0; font-size: 32px;">${otp}</h1>
        </div>
        <p>This code is valid for 10 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `,
      isHtml: true,
    });

    otpRateLimit.set(key, Date.now());

    const [local, domain] = email.split('@');
    const maskedLocal = local.length > 2
      ? local[0] + '*'.repeat(local.length - 2) + local[local.length - 1]
      : local[0] + '*';

    res.json({ success: true, maskedEmail: `${maskedLocal}@${domain}` });
  } catch (error: any) {
    console.error("Error sending login OTP:", error);
    res.status(500).json({ message: "Failed to send verification code" });
  }
});

// Public route - Check for active request by email
router.get("/product-requests/check-email/:email", async (req: Request, res: Response) => {
  try {
    const { email } = req.params;
    const request = await storage.getActiveProductRequestByEmail(email);
    if (request) {
      res.json({ hasActiveRequest: true, requestNumber: request.requestNumber, status: request.status });
    } else {
      res.json({ hasActiveRequest: false });
    }
  } catch (error: any) {
    res.status(500).json({ message: error.message });
  }
});

// Public route - Get request by request number
router.get("/product-requests/:requestNumber", async (req: Request, res: Response) => {
  try {
    const { requestNumber } = req.params;
    
    const request = await storage.getProductRequestByNumber(requestNumber);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    const items = await storage.getProductRequestItems(request.id);
    const history = await storage.getProductRequestStatusHistory(request.id);
    const negotiations = await storage.getProductRequestNegotiations(request.id);

    const enrichedItems = await Promise.all(
      items.map(async (item: any) => {
        if (item.productId) {
          const product = await storage.getProduct(item.productId);
          return { ...item, imageUrl: product?.imageUrl || '' };
        }
        return { ...item, imageUrl: '' };
      })
    );

    res.json({
      request,
      items: enrichedItems,
      history,
      negotiations
    });
  } catch (error) {
    console.error("Error fetching product request:", error);
    res.status(500).json({ message: "Error fetching product request" });
  }
});

// Admin route - List all product requests
router.get("/admin/product-requests", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const { status, search } = req.query;
    
    const requests = await storage.getAllProductRequests(
      status as string,
      search as string
    );

    // Fetch items for each request
    const requestsWithItems = await Promise.all(
      requests.map(async (request) => {
        const items = await storage.getProductRequestItems(request.id);
        return {
          ...request,
          items
        };
      })
    );

    res.json(requestsWithItems);
  } catch (error) {
    console.error("Error fetching product requests:", error);
    res.status(500).json({ message: "Error fetching product requests" });
  }
});

// Admin route - Get request details
router.get("/admin/product-requests/:id", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    
    const request = await storage.getProductRequest(requestId);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    const items = await storage.getProductRequestItems(requestId);
    const history = await storage.getProductRequestStatusHistory(requestId);
    const negotiations = await storage.getProductRequestNegotiations(requestId);

    const enrichedItems = await Promise.all(
      items.map(async (item: any) => {
        if (item.productId) {
          const product = await storage.getProduct(item.productId);
          return { ...item, imageUrl: product?.imageUrl || '' };
        }
        return { ...item, imageUrl: '' };
      })
    );

    res.json({
      request,
      items: enrichedItems,
      history,
      negotiations
    });
  } catch (error) {
    console.error("Error fetching product request:", error);
    res.status(500).json({ message: "Error fetching product request" });
  }
});

// Admin route - Update request status
router.put("/admin/product-requests/:id/status", authenticateToken, requireAdmin, async (req: AuthRequest, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    const { status, notes } = req.body;

    await storage.updateProductRequestStatus(requestId, status);
    
    await storage.createProductRequestStatusHistory({
      requestId,
      status,
      notes,
      changedBy: req.user?.id
    });

    const request = await storage.getProductRequest(requestId);

    // Send email notification to customer
    if (request && status === 'preparing_price') {
      await sendEmail({
        to: request.customerEmail,
        subject: `Request Update - ${request.requestNumber}`,
        content: `
          <h2>Your Request is Being Processed</h2>
          <p>Hello ${request.customerName},</p>
          <p>We're now preparing pricing for your product request.</p>
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.APP_URL}/quote-request?requestNumber=${request.requestNumber}" 
               style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
              View Your Request
            </a>
          </div>
        `,
        isHtml: true
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error updating request status:", error);
    res.status(500).json({ message: "Error updating request status" });
  }
});

// Admin route - Set pricing for items
router.put("/admin/product-requests/:id/pricing", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    const { items } = req.body;

    console.log("Received pricing data:", JSON.stringify(items, null, 2));

    let totalPrice = 0;

    for (const item of items) {
      // Ensure unitPrice and totalPrice are proper numbers
      const unitPrice = parseFloat(item.unitPrice) || 0;
      const itemTotalPrice = parseFloat(item.totalPrice) || 0;
      
      console.log(`Item ${item.id}: unitPrice=${unitPrice}, totalPrice=${itemTotalPrice}`);
      
      if (isNaN(unitPrice) || isNaN(itemTotalPrice)) {
        console.error(`Invalid pricing for item ${item.id}:`, item);
        return res.status(400).json({ 
          message: `Invalid pricing data for item ${item.id}` 
        });
      }
      
      totalPrice += itemTotalPrice;

      await storage.updateProductRequestItemPricing(item.id, {
        unitPrice: unitPrice,
        totalPrice: itemTotalPrice,
        adminNotes: item.adminNotes
      });
    }

    console.log(`Total price calculated: ${totalPrice}`);

    await storage.updateProductRequest(requestId, { totalPrice });

    res.json({ success: true, totalPrice });
  } catch (error) {
    console.error("Error setting pricing:", error);
    res.status(500).json({ message: "Error setting pricing" });
  }
});

// Admin route - Send price to customer
router.post("/admin/product-requests/:id/send-price", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    
    const request = await storage.getProductRequest(requestId);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    const items = await storage.getProductRequestItems(requestId);

    // Update status to price_sent
    await storage.updateProductRequestStatus(requestId, 'price_sent');
    await storage.createProductRequestStatusHistory({
      requestId,
      status: 'price_sent',
      notes: 'Price sent to customer'
    });

    // Send email with pricing
    const trackingLink = `${process.env.APP_URL}/quote-request?requestNumber=${request.requestNumber}`;
    
    const itemsHtml = items.map(item => `
      <tr>
        <td style="padding: 10px; border-bottom: 1px solid #ddd;">
          ${item.customProductName || item.productName}
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: center;">
          ${item.quantity}
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: right;">
          ${item.unitPrice ? Number(item.unitPrice).toFixed(2) : '0.00'} ${request.currency}
        </td>
        <td style="padding: 10px; border-bottom: 1px solid #ddd; text-align: right;">
          ${item.totalPrice ? Number(item.totalPrice).toFixed(2) : '0.00'} ${request.currency}
        </td>
      </tr>
    `).join('');

    await sendEmail({
      to: request.customerEmail,
      subject: `Quote Ready - ${request.requestNumber}`,
      content: `
        <h2>Your Quote is Ready!</h2>
        <p>Hello ${request.customerName},</p>
        <p>We've prepared pricing for your product request:</p>
        <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
          <thead>
            <tr style="background-color: #f8f9fa;">
              <th style="padding: 10px; text-align: left; border-bottom: 2px solid #ddd;">Product</th>
              <th style="padding: 10px; text-align: center; border-bottom: 2px solid #ddd;">Qty</th>
              <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Unit Price</th>
              <th style="padding: 10px; text-align: right; border-bottom: 2px solid #ddd;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHtml}
          </tbody>
          <tfoot>
            <tr style="background-color: #f8f9fa; font-weight: bold;">
              <td colspan="3" style="padding: 10px; text-align: right;">Total:</td>
              <td style="padding: 10px; text-align: right;">${request.totalPrice ? Number(request.totalPrice).toFixed(2) : '0.00'} ${request.currency}</td>
            </tr>
          </tfoot>
        </table>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${trackingLink}" 
             style="background-color: #28a745; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
            Review & Approve
          </a>
        </div>
      `,
      isHtml: true
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error sending price:", error);
    res.status(500).json({ message: "Error sending price" });
  }
});

// Customer route - Add negotiation message
router.post("/product-requests/:requestNumber/negotiate", async (req: Request, res: Response) => {
  try {
    const { requestNumber } = req.params;
    const { message, proposedPrice } = req.body;

    const request = await storage.getProductRequestByNumber(requestNumber);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    await storage.createProductRequestNegotiation({
      requestId: request.id,
      message,
      proposedPrice,
      isFromCustomer: true
    });

    // Update status to negotiation
    await storage.updateProductRequestStatus(request.id, 'negotiation');

    // Notify admin
    const adminEmails = process.env.SUPPORT_EMAIL?.split(',') || ['m.atiq@revent.store'];
    for (const adminEmail of adminEmails) {
      await sendEmail({
        to: adminEmail.trim(),
        subject: `Price Negotiation - ${requestNumber}`,
        content: `
          <h2>Customer Requested Price Negotiation</h2>
          <p><strong>Request:</strong> ${requestNumber}</p>
          <p><strong>Customer:</strong> ${request.customerName}</p>
          <p><strong>Message:</strong></p>
          <p>${message}</p>
          ${proposedPrice ? `<p><strong>Proposed Price:</strong> ${proposedPrice} ${request.currency}</p>` : ''}
          <div style="text-align: center; margin: 30px 0;">
            <a href="${process.env.APP_URL}/admin/product-requests/${request.id}" 
               style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
              View & Respond
            </a>
          </div>
        `,
        isHtml: true
      });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error creating negotiation:", error);
    res.status(500).json({ message: "Error creating negotiation" });
  }
});

// Customer route - Approve and proceed to checkout
router.post("/product-requests/:requestNumber/approve", async (req: Request, res: Response) => {
  try {
    const { requestNumber } = req.params;

    const request = await storage.getProductRequestByNumber(requestNumber);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    await storage.updateProductRequestStatus(request.id, 'approved');
    await storage.createProductRequestStatusHistory({
      requestId: request.id,
      status: 'approved',
      notes: 'Customer approved pricing'
    });

    res.json({ success: true, redirectTo: `/checkout?requestId=${request.id}` });
  } catch (error) {
    console.error("Error approving request:", error);
    res.status(500).json({ message: "Error approving request" });
  }
});

// Admin route - Get negotiations for a request
router.get("/admin/product-requests/:id/negotiations", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    const negotiations = await storage.getProductRequestNegotiations(requestId);
    res.json({ negotiations });
  } catch (error) {
    console.error("Error fetching negotiations:", error);
    res.status(500).json({ message: "Error fetching negotiations" });
  }
});

// Admin route - Send negotiation response
router.post("/admin/product-requests/:id/admin-negotiate", authenticateToken, requireAdmin, async (req: Request, res: Response) => {
  try {
    const requestId = parseInt(req.params.id);
    const { message, proposedPrice } = req.body;

    const request = await storage.getProductRequest(requestId);
    if (!request) {
      return res.status(404).json({ message: "Request not found" });
    }

    await storage.createProductRequestNegotiation({
      requestId,
      message,
      proposedPrice: proposedPrice || null,
      isFromCustomer: false
    });

    // Send email to customer
    await sendEmail({
      to: request.customerEmail,
      subject: `Response to Your Request - ${request.requestNumber}`,
      content: `
        <h2>We've Responded to Your Request</h2>
        <p>Hello ${request.customerName},</p>
        <p>We have a response regarding your product request:</p>
        <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
          <p style="margin: 5px 0;"><strong>Request Number:</strong> ${request.requestNumber}</p>
          ${proposedPrice ? `<p style="margin: 5px 0;"><strong>Our Counter Offer:</strong> ${proposedPrice} ${request.currency}</p>` : ''}
          <p style="margin: 10px 0;"><strong>Message:</strong></p>
          <p style="margin: 5px 0;">${message}</p>
        </div>
        <div style="text-align: center; margin: 30px 0;">
          <a href="${process.env.APP_URL}/quote-request?requestNumber=${request.requestNumber}" 
             style="background-color: #007bff; color: white; padding: 12px 30px; text-decoration: none; border-radius: 5px; font-weight: bold; display: inline-block;">
            View Request & Respond
          </a>
        </div>
      `,
      isHtml: true
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error sending admin negotiation:", error);
    res.status(500).json({ message: "Error sending negotiation" });
  }
});

export default router;
