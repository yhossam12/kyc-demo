/**
 * kycDocumentProcessor.ts — Document OCR & Expiry Extraction
 *
 * Uses GPT-4o Vision for document analysis.
 * Fetches files via downloadFile() from ./objectStorage (the existing helper).
 */

import OpenAI from "openai";
import { downloadFile } from "./objectStorage";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface DocumentAnalysis {
  documentType: string;
  expiryDate: string | null;
  issueDate: string | null;
  holderName: string | null;
  documentNumber: string | null;
  companyName: string | null;
  currency: string | null;
  isExpired: boolean | null;
  daysUntilExpiry: number | null;
  status: "valid" | "expiring_soon" | "expired" | "unreadable";
  rawAnalysis: string;
  confidence: number;
}

export interface BankStatementData {
  accountHolderName: string | null;
  currency: string;
  monthlyBalances: Array<{
    month: string;
    openingBalance: number;
    closingBalance: number;
    totalCredits: number;
    totalDebits: number;
  }>;
  avgMonthlyBalance: number;
  trend: "positive" | "flat" | "negative";
  redFlags: string[];
  rawAnalysis: string;
}

// ---------------------------------------------------------------------------
// Setup
// ---------------------------------------------------------------------------
function getOpenAI() { return new OpenAI({ apiKey: process.env.KYC_VISION_API_KEY || "not-set" }); }




// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function getMimeType(filePath: string): string {
  const ext = filePath.split(".").pop()?.toLowerCase();
  const mimeMap: Record<string, string> = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    gif: "image/gif",
    webp: "image/webp",
    pdf: "application/pdf",
  };
  return mimeMap[ext ?? ""] ?? "image/jpeg";
}

// ---------------------------------------------------------------------------
// Extraction prompts per document type
// ---------------------------------------------------------------------------

const EXTRACTION_PROMPTS: Record<string, string> = {
  id_card_front: `You are analyzing the FRONT of a UAE/GCC national ID card or Emirates ID.
Extract the following into JSON:
{
  "holderName": "full name in English (or transliterated from Arabic)",
  "documentNumber": "ID number",
  "expiryDate": "YYYY-MM-DD format or null if not visible",
  "issueDate": "YYYY-MM-DD format or null",
  "nationality": "string or null",
  "confidence": 0.0 to 1.0
}
Return ONLY valid JSON, no markdown.`,

  id_card_back: `You are analyzing the BACK of a UAE/GCC national ID card.
Extract any additional fields visible into JSON:
{
  "holderName": "if visible here",
  "documentNumber": "if visible here",
  "expiryDate": "YYYY-MM-DD if visible",
  "additionalInfo": "any other relevant text",
  "confidence": 0.0 to 1.0
}
Return ONLY valid JSON, no markdown.`,

  passport: `You are analyzing a passport identity page.
Extract into JSON:
{
  "holderName": "full name",
  "documentNumber": "passport number",
  "expiryDate": "YYYY-MM-DD",
  "issueDate": "YYYY-MM-DD or null",
  "nationality": "string",
  "confidence": 0.0 to 1.0
}
Return ONLY valid JSON, no markdown.`,

  trade_license: `You are analyzing a UAE trade license (commercial license).
Extract into JSON:
{
  "companyName": "registered business name in English",
  "licenseNumber": "license number",
  "expiryDate": "YYYY-MM-DD",
  "issueDate": "YYYY-MM-DD or null",
  "activities": ["list of licensed activities if visible"],
  "holderName": "owner/manager name if visible",
  "confidence": 0.0 to 1.0
}
Return ONLY valid JSON, no markdown.`,

  vat_certificate: `You are analyzing a UAE VAT registration certificate.
Extract into JSON:
{
  "companyName": "registered business name",
  "trnNumber": "Tax Registration Number",
  "issueDate": "YYYY-MM-DD or null",
  "expiryDate": "YYYY-MM-DD or null (VAT certs may not have expiry)",
  "holderName": "authorized signatory if visible",
  "confidence": 0.0 to 1.0
}
Return ONLY valid JSON, no markdown.`,

  bank_statement: `You are analyzing a bank statement (potentially 6 months).
Extract into JSON:
{
  "accountHolderName": "name on statement",
  "bankName": "bank name",
  "currency": "AED/USD/etc",
  "statementPeriod": "start to end date",
  "monthlyData": [
    {
      "month": "YYYY-MM",
      "openingBalance": number,
      "closingBalance": number,
      "totalCredits": number,
      "totalDebits": number
    }
  ],
  "confidence": 0.0 to 1.0
}
Extract as many months as visible. Return ONLY valid JSON, no markdown.`,
};

// ---------------------------------------------------------------------------
// Main processing function
// ---------------------------------------------------------------------------

export async function processDocument(
  filePath: string,
  documentType: string
): Promise<DocumentAnalysis> {
  try {
    // Use the existing downloadFile helper from objectStorage.ts
    const buffer = await downloadFile(filePath);
    const base64 = buffer.toString("base64");
    const mimeType = getMimeType(filePath);
    const prompt =
      EXTRACTION_PROMPTS[documentType] ?? EXTRACTION_PROMPTS.id_card_front;

    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o",
      max_tokens: 1500,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64}`,
                detail: "high",
              },
            },
            { type: "text", text: prompt },
          ],
        },
      ],
    });

    const rawText = response.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(rawText);

    // Compute expiry status
    const expiryDate = parsed.expiryDate ?? null;
    let isExpired: boolean | null = null;
    let daysUntilExpiry: number | null = null;
    let status: DocumentAnalysis["status"] = "unreadable";

    if (expiryDate) {
      const expiry = new Date(expiryDate);
      const now = new Date();
      const diffMs = expiry.getTime() - now.getTime();
      daysUntilExpiry = Math.ceil(diffMs / (1000 * 60 * 60 * 24));

      if (daysUntilExpiry < 0) {
        isExpired = true;
        status = "expired";
      } else if (daysUntilExpiry <= 30) {
        isExpired = false;
        status = "expiring_soon";
      } else {
        isExpired = false;
        status = "valid";
      }
    }

    return {
      documentType,
      expiryDate,
      issueDate: parsed.issueDate ?? null,
      holderName: parsed.holderName ?? parsed.accountHolderName ?? null,
      documentNumber:
        parsed.documentNumber ?? parsed.licenseNumber ?? parsed.trnNumber ?? null,
      companyName: parsed.companyName ?? null,
      currency: parsed.currency ?? null,
      isExpired,
      daysUntilExpiry,
      status,
      rawAnalysis: rawText,
      confidence: parsed.confidence ?? 0.5,
    };
  } catch (error) {
    console.error(`[KYC] Document processing failed for ${filePath}:`, error);
    return {
      documentType,
      expiryDate: null,
      issueDate: null,
      holderName: null,
      documentNumber: null,
      companyName: null,
      currency: null,
      isExpired: null,
      daysUntilExpiry: null,
      status: "unreadable",
      rawAnalysis: `Error: ${(error as Error).message}`,
      confidence: 0,
    };
  }
}

// ---------------------------------------------------------------------------
// Bank Statement specialized parser
// ---------------------------------------------------------------------------

export async function processBankStatement(
  filePath: string
): Promise<BankStatementData> {
  try {
    const buffer = await downloadFile(filePath);
    const base64 = buffer.toString("base64");
    const mimeType = getMimeType(filePath);

    const response = await getOpenAI().chat.completions.create({
      model: "gpt-4o",
      max_tokens: 2000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url",
              image_url: {
                url: `data:${mimeType};base64,${base64}`,
                detail: "high",
              },
            },
            { type: "text", text: EXTRACTION_PROMPTS.bank_statement },
          ],
        },
      ],
    });

    const rawText = response.choices[0]?.message?.content ?? "{}";
    const parsed = JSON.parse(rawText);

    const monthlyData: BankStatementData["monthlyBalances"] = (
      parsed.monthlyData ?? []
    ).map((m: Record<string, unknown>) => ({
      month: String(m.month ?? ""),
      openingBalance: Number(m.openingBalance ?? 0),
      closingBalance: Number(m.closingBalance ?? 0),
      totalCredits: Number(m.totalCredits ?? 0),
      totalDebits: Number(m.totalDebits ?? 0),
    }));

    const closingBalances = monthlyData.map((m) => m.closingBalance);
    const avgMonthlyBalance =
      closingBalances.length > 0
        ? closingBalances.reduce((a, b) => a + b, 0) / closingBalances.length
        : 0;

    let trend: BankStatementData["trend"] = "flat";
    if (closingBalances.length >= 4) {
      const mid = Math.floor(closingBalances.length / 2);
      const firstHalf = closingBalances.slice(0, mid);
      const secondHalf = closingBalances.slice(mid);
      const avgFirst = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
      const avgSecond =
        secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;
      const changePct =
        ((avgSecond - avgFirst) / Math.abs(avgFirst || 1)) * 100;

      if (changePct > 10) trend = "positive";
      else if (changePct < -10) trend = "negative";
    }

    const redFlags: string[] = [];
    for (const m of monthlyData) {
      if (m.closingBalance < 0) {
        redFlags.push(`Negative balance in ${m.month}`);
      }
      if (m.closingBalance < 10000) {
        redFlags.push(`Balance below AED 10,000 in ${m.month}`);
      }
    }
    if (trend === "negative") {
      redFlags.push("Declining balance trend over statement period");
    }

    return {
      accountHolderName: parsed.accountHolderName ?? null,
      currency: parsed.currency ?? "AED",
      monthlyBalances: monthlyData,
      avgMonthlyBalance: Math.round(avgMonthlyBalance),
      trend,
      redFlags,
      rawAnalysis: rawText,
    };
  } catch (error) {
    console.error(`[KYC] Bank statement processing failed:`, error);
    return {
      accountHolderName: null,
      currency: "AED",
      monthlyBalances: [],
      avgMonthlyBalance: 0,
      trend: "flat",
      redFlags: ["Unable to process bank statement"],
      rawAnalysis: `Error: ${(error as Error).message}`,
    };
  }
}
