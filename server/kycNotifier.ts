/**
 * kycNotifier.ts — Email Notifications for KYC Results
 *
 * Uses the existing sendEmail function from ./emailService
 * matching the { to, subject, content, isHtml } pattern.
 */

import { sendEmail } from "./emailService";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface NotificationParams {
  to: string;
  customerName: string;
  recommendation: "auto_approve" | "manual_review" | "auto_decline";
  score: number;
  rejectionReason?: string;
}

// ---------------------------------------------------------------------------
// Email templates
// ---------------------------------------------------------------------------

const BRAND_COLOR = "#10B981";
const BASE_URL = process.env.APP_URL ?? "https://business.revent.store";

function wrapTemplate(content: string): string {
  return `
<div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #1a1a1a;">
  <div style="text-align: center; margin-bottom: 30px;">
    <h2 style="color: ${BRAND_COLOR}; margin: 0;">Revent Business</h2>
  </div>
  ${content}
  <div style="margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; font-size: 12px; color: #6b7280; text-align: center;">
    <p>Revent Business · business.revent.store</p>
  </div>
</div>`;
}

function approvedEmail(name: string): { subject: string; content: string } {
  return {
    subject: "✅ You're verified — start shopping on Revent Business!",
    content: wrapTemplate(`
      <h1 style="color: ${BRAND_COLOR};">You're Verified! ✅</h1>
      <p>Hi ${name},</p>
      <p>Great news — your documents have been verified automatically and your account is now fully active.</p>
      <p>You can start browsing our catalogue and placing orders right away.</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${BASE_URL}/products" style="background: ${BRAND_COLOR}; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600;">Start Shopping →</a>
      </div>
      <p>Welcome aboard!</p>
    `),
  };
}

function manualReviewEmail(name: string): { subject: string; content: string } {
  return {
    subject: "⏳ Your documents are under review — Revent Business",
    content: wrapTemplate(`
      <h1 style="color: #F59E0B;">Under Review ⏳</h1>
      <p>Hi ${name},</p>
      <p>Thank you for submitting your verification documents. Our team is reviewing them and you'll hear from us within <strong>24 hours</strong>.</p>
      <p>No action is needed from your side right now.</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${BASE_URL}/contact" style="background: #F59E0B; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600;">Contact Us</a>
      </div>
    `),
  };
}

function declinedEmail(
  name: string,
  reason: string
): { subject: string; content: string } {
  return {
    subject: "❌ Verification update — Revent Business",
    content: wrapTemplate(`
      <h1 style="color: #EF4444;">Verification Unsuccessful</h1>
      <p>Hi ${name},</p>
      <p>Unfortunately, we were unable to verify your documents at this time.</p>
      <div style="background: #FEF2F2; border: 1px solid #FECACA; border-radius: 8px; padding: 16px; margin: 20px 0;">
        <strong>Reason:</strong> ${reason}
      </div>
      <p>You can re-upload corrected documents or contact our team if you believe this is an error.</p>
      <div style="text-align: center; margin: 30px 0;">
        <a href="${BASE_URL}/documents/upload" style="background: #3B82F6; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600; margin-right: 10px;">Re-upload Documents</a>
        <a href="${BASE_URL}/contact" style="background: #6B7280; color: white; padding: 14px 28px; border-radius: 8px; text-decoration: none; font-weight: 600;">Contact Us</a>
      </div>
    `),
  };
}

// ---------------------------------------------------------------------------
// Main notification function
// ---------------------------------------------------------------------------

export async function notifyCustomer(
  params: NotificationParams
): Promise<void> {
  try {
    let email: { subject: string; content: string };

    switch (params.recommendation) {
      case "auto_approve":
        email = approvedEmail(params.customerName);
        break;
      case "manual_review":
        email = manualReviewEmail(params.customerName);
        break;
      case "auto_decline":
        email = declinedEmail(
          params.customerName,
          params.rejectionReason ??
            "Documents did not meet verification requirements."
        );
        break;
    }

    await sendEmail({
      to: params.to,
      subject: email.subject,
      content: email.content,
      isHtml: true,
    });

    console.log(
      `[KYC] Notification sent to ${params.to}: ${params.recommendation}`
    );
  } catch (error) {
    // Non-blocking — log and continue
    console.error("[KYC] Failed to send notification email:", error);
  }
}
