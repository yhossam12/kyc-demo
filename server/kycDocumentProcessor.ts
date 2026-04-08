/**
 * kycDocumentProcessor.ts — Local OCR version (no external API)
 *
 * Uses pdf-parse for text PDFs and tesseract.js for scanned images.
 * Extracts expiry dates, names, and document numbers via pattern matching.
 * Falls back gracefully if OCR quality is low.
 */

import { downloadFile } from "./objectStorage";

// ---------------------------------------------------------------------------
// Dynamic imports
// ---------------------------------------------------------------------------
let pdfParse: any = null;
let Tesseract: any = null;

async function getPdfParse() {
  if (!pdfParse) pdfParse = (await import("pdf-parse")).default;
  return pdfParse;
}

async function getTesseract() {
  if (!Tesseract) Tesseract = await import("tesseract.js");
  return Tesseract;
}

// ---------------------------------------------------------------------------
// Types — must match what kycAssessmentEngine.ts expects
// ---------------------------------------------------------------------------
export interface DocumentAnalysis {
  documentType: string;
  status: "valid" | "expired" | "expiring_soon" | "unreadable";
  expiryDate?: string;
  holderName?: string;
  companyName?: string;
  documentNumber?: string;
  rawText?: string;
  confidence: number;
}

export interface BankStatementData {
  accountHolderName?: string;
  avgMonthlyBalance: number;
  trend: "positive" | "flat" | "negative";
  currency: string;
  redFlags: string[];
  monthlyBalances: number[];
}

// ---------------------------------------------------------------------------
// Text extraction
// ---------------------------------------------------------------------------
async function extractTextFromFile(filePath: string): Promise<string> {
  const buffer = await downloadFile(filePath);
  const ext = filePath.toLowerCase().split(".").pop();
  if (ext === "pdf") return await extractTextFromPdf(buffer);
  return await extractTextFromImage(buffer);
}

async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  try {
    const parse = await getPdfParse();
    const data = await parse(buffer);
    return (data.text || "").trim();
  } catch (err) {
    console.error("[OCR] PDF text extraction failed:", err);
    return "";
  }
}

async function extractTextFromImage(buffer: Buffer): Promise<string> {
  try {
    const tesseract = await getTesseract();
    const worker = await tesseract.createWorker("eng+ara");
    const { data: { text, confidence } } = await worker.recognize(buffer);
    await worker.terminate();
    console.log(`[OCR] Tesseract confidence: ${confidence}%`);
    return text || "";
  } catch (err) {
    console.error("[OCR] Tesseract failed:", err);
    return "";
  }
}

// ---------------------------------------------------------------------------
// Date extraction
// ---------------------------------------------------------------------------
const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3,
  apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7,
  aug: 8, august: 8, sep: 9, september: 9, oct: 10, october: 10,
  nov: 11, november: 11, dec: 12, december: 12,
};

function extractDates(text: string): Date[] {
  const dates: Date[] = [];
  let match;
  const p1 = /(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/g;
  while ((match = p1.exec(text)) !== null) {
    const [, d, m, y] = match.map(Number);
    if (y >= 2020 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31)
      dates.push(new Date(y, m - 1, d));
  }
  const p2 = /(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/g;
  while ((match = p2.exec(text)) !== null) {
    const [, y, m, d] = match.map(Number);
    if (y >= 2020 && y <= 2035 && m >= 1 && m <= 12 && d >= 1 && d <= 31)
      dates.push(new Date(y, m - 1, d));
  }
  const p3 = /(\d{1,2})\s+(Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+(\d{4})/gi;
  while ((match = p3.exec(text)) !== null) {
    const day = parseInt(match[1]);
    const month = MONTH_MAP[match[2].toLowerCase().slice(0, 3)];
    const year = parseInt(match[3]);
    if (year >= 2020 && year <= 2035 && month && day >= 1 && day <= 31)
      dates.push(new Date(year, month - 1, day));
  }
  return dates;
}

function findExpiryDate(text: string): Date | null {
  const dates = extractDates(text);
  if (dates.length === 0) return null;
  const expiryKeywords = [
    "expiry", "expires", "expiration", "valid until", "valid to",
    "valid till", "date of expiry", "\u062a\u0627\u0631\u064a\u062e \u0627\u0644\u0627\u0646\u062a\u0647\u0627\u0621",
  ];
  const lines = text.split("\n");
  for (const line of lines) {
    const lineLower = line.toLowerCase();
    if (expiryKeywords.some((kw) => lineLower.includes(kw))) {
      const lineDates = extractDates(line);
      if (lineDates.length > 0)
        return lineDates.sort((a, b) => b.getTime() - a.getTime())[0];
    }
  }
  const now = new Date();
  const futureDates = dates.filter((d) => d > now);
  if (futureDates.length > 0)
    return futureDates.sort((a, b) => b.getTime() - a.getTime())[0];
  return dates.sort((a, b) => b.getTime() - a.getTime())[0];
}

// ---------------------------------------------------------------------------
// Name & company extraction
// ---------------------------------------------------------------------------
function extractName(text: string): string | null {
  const nameKeywords = ["name", "holder", "owner", "issued to", "\u0627\u0644\u0627\u0633\u0645"];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (nameKeywords.some((kw) => lineLower.includes(kw))) {
      const colonSplit = lines[i].split(/[:;]/);
      if (colonSplit.length > 1) {
        const name = colonSplit.slice(1).join(":").trim();
        if (name.length > 2 && name.length < 100) return name;
      }
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (nextLine.length > 2 && nextLine.length < 100 && !/^\d/.test(nextLine))
          return nextLine;
      }
    }
  }
  return null;
}

function extractCompanyName(text: string): string | null {
  const kw = [
    "company name", "business name", "trade name", "trading as",
    "establishment name", "\u0627\u0633\u0645 \u0627\u0644\u0634\u0631\u0643\u0629", "\u0627\u0633\u0645 \u0627\u0644\u0645\u0646\u0634\u0623\u0629",
  ];
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i++) {
    const lineLower = lines[i].toLowerCase();
    if (kw.some((k) => lineLower.includes(k))) {
      const colonSplit = lines[i].split(/[:;]/);
      if (colonSplit.length > 1) {
        const name = colonSplit.slice(1).join(":").trim();
        if (name.length > 2 && name.length < 200) return name;
      }
      if (i + 1 < lines.length) {
        const nextLine = lines[i + 1].trim();
        if (nextLine.length > 2 && nextLine.length < 200) return nextLine;
      }
    }
  }
  return null;
}

function extractDocumentNumber(text: string, docType: string): string | null {
  const numberKeywords: Record<string, string[]> = {
    id_card_front: ["id no", "id number", "identity"],
    id_card_back: ["id no", "id number", "card number"],
    passport: ["passport no", "passport number"],
    trade_license: ["license no", "licence no", "license number"],
    vat_certificate: ["trn", "tax registration"],
  };
  const keywords = numberKeywords[docType] || ["number", "no."];
  const lines = text.split("\n");
  for (const line of lines) {
    const lineLower = line.toLowerCase();
    if (keywords.some((kw) => lineLower.includes(kw))) {
      const numbers = line.match(/\b\d[\d\-\/]{4,20}\b/);
      if (numbers) return numbers[0];
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Main exports
// ---------------------------------------------------------------------------
export async function processDocument(
  filePath: string,
  documentType: string
): Promise<DocumentAnalysis> {
  console.log(`[OCR] Processing ${documentType}: ${filePath}`);
  try {
    const text = await extractTextFromFile(filePath);
    if (!text || text.trim().length < 10) {
      console.log(`[OCR] Could not extract text from ${filePath}`);
      return { documentType, status: "unreadable", confidence: 0 };
    }
    console.log(`[OCR] Extracted ${text.length} chars from ${documentType}`);

    const expiryDate = findExpiryDate(text);
    const holderName = extractName(text);
    const companyName = extractCompanyName(text);
    const documentNumber = extractDocumentNumber(text, documentType);
    const now = new Date();
    const thirtyDays = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    let status: DocumentAnalysis["status"] = "valid";
    if (expiryDate) {
      if (expiryDate < now) status = "expired";
      else if (expiryDate < thirtyDays) status = "expiring_soon";
    }

    return {
      documentType, status,
      expiryDate: expiryDate?.toISOString().split("T")[0],
      holderName: holderName || undefined,
      companyName: companyName || undefined,
      documentNumber: documentNumber || undefined,
      rawText: text.substring(0, 500),
      confidence: expiryDate ? 80 : text.length > 100 ? 60 : 30,
    };
  } catch (err) {
    console.error(`[OCR] Failed to process ${documentType}:`, err);
    return { documentType, status: "unreadable", confidence: 0 };
  }
}

export async function processBankStatement(filePath: string): Promise<BankStatementData> {
  console.log(`[OCR] Processing bank statement: ${filePath}`);
  try {
    const text = await extractTextFromFile(filePath);
    if (!text || text.trim().length < 20) {
      return { avgMonthlyBalance: 0, trend: "flat", currency: "AED", redFlags: ["Bank statement could not be read"], monthlyBalances: [] };
    }

    const accountHolderName = extractName(text) || undefined;
    let currency = "AED";
    if (/USD|\$/.test(text)) currency = "USD";
    else if (/EUR|\u20ac/.test(text)) currency = "EUR";
    else if (/GBP|\u00a3/.test(text)) currency = "GBP";

    const amountPattern = /[\d,]+\.\d{2}/g;
    const amounts: number[] = [];
    let match;
    while ((match = amountPattern.exec(text)) !== null) {
      const amount = parseFloat(match[0].replace(/,/g, ""));
      if (amount > 100 && amount < 100000000) amounts.push(amount);
    }

    if (amounts.length === 0) {
      return { accountHolderName, avgMonthlyBalance: 0, trend: "flat", currency, redFlags: ["Could not extract financial figures"], monthlyBalances: [] };
    }

    const sorted = [...amounts].sort((a, b) => b - a);
    const balances = sorted.slice(0, Math.min(6, sorted.length));
    const avgBalance = balances.reduce((a, b) => a + b, 0) / balances.length;

    let trend: "positive" | "flat" | "negative" = "flat";
    if (balances.length >= 3) {
      const half = Math.floor(balances.length / 2);
      const firstAvg = balances.slice(0, half).reduce((a, b) => a + b, 0) / half;
      const secondAvg = balances.slice(half).reduce((a, b) => a + b, 0) / (balances.length - half);
      if (secondAvg > firstAvg * 1.1) trend = "positive";
      else if (secondAvg < firstAvg * 0.9) trend = "negative";
    }

    const redFlags: string[] = [];
    if (amounts.filter((a) => a < 10000).length > 0) redFlags.push("Low balance entries detected");
    if (/\-[\d,]+\.\d{2}/.test(text)) redFlags.push("Possible negative balance detected");

    return { accountHolderName, avgMonthlyBalance: Math.round(avgBalance), trend, currency, redFlags, monthlyBalances: balances.map(Math.round) };
  } catch (err) {
    console.error("[OCR] Bank statement processing failed:", err);
    return { avgMonthlyBalance: 0, trend: "flat", currency: "AED", redFlags: ["Bank statement processing failed"], monthlyBalances: [] };
  }
}