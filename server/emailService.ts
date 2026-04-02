/**
 * emailService.ts — Stub for the KYC demo
 * Logs emails to console instead of sending them.
 * The real emailService exists in the full production codebase.
 */

export async function sendEmail(params: {
  to: string;
  subject: string;
  content: string;
  isHtml?: boolean;
  attachments?: any[];
}): Promise<void> {
  console.log(`📧 [EMAIL] To: ${params.to} | Subject: ${params.subject}`);
}

export async function sendWelcomeEmail(
  email: string,
  name: string
): Promise<void> {
  console.log(`📧 [WELCOME EMAIL] To: ${email} (${name})`);
}

export async function sendAdminDocumentNotificationEmail(
  document: any,
  user: any
): Promise<void> {
  console.log(
    `📧 [ADMIN NOTIFY] New document from ${user?.email}: ${document?.documentType}`
  );
}

export async function sendDocumentApprovalEmail(
  email: string,
  document: any
): Promise<void> {
  console.log(`📧 [DOC APPROVED] To: ${email} | Doc: ${document?.documentType}`);
}

export async function sendDocumentRejectionEmail(
  email: string,
  document: any
): Promise<void> {
  console.log(`📧 [DOC REJECTED] To: ${email} | Doc: ${document?.documentType}`);
}

export const emailTemplates = {
  magicLink: (link: string) => `<p>Your magic link: <a href="${link}">${link}</a></p>`,
  passwordReset: (link: string, name: string) =>
    `<p>Hi ${name}, reset your password: <a href="${link}">${link}</a></p>`,
  passwordResetConfirmation: (name: string) =>
    `<p>Hi ${name}, your password has been reset.</p>`,
  passwordChangeConfirmation: (name: string) =>
    `<p>Hi ${name}, your password has been changed.</p>`,
};
