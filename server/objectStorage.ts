import path from "path";
import fs from "fs";

const UPLOAD_DIR = path.join(process.cwd(), "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

export const uploadRegistrationDocument = async (
  file: Express.Multer.File, userId: string, documentType: string
): Promise<string> => {
  const ext = path.extname(file.originalname);
  const filename = `${userId}-${documentType}-${Date.now()}${ext}`;
  const objectPath = `documents/${filename}`;
  const fullPath = path.join(UPLOAD_DIR, "documents");
  if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath, { recursive: true });
  fs.writeFileSync(path.join(fullPath, filename), file.buffer);
  console.log(`Document saved locally: ${objectPath}`);
  return objectPath;
};

export const uploadToObjectStorage = async (
  file: Express.Multer.File, folder: string, userId?: number
): Promise<string> => {
  const ext = path.extname(file.originalname);
  const prefix = userId ? `${userId}-${folder}` : folder;
  const filename = `${prefix}-${Date.now()}${ext}`;
  const objectPath = `${folder}/${filename}`;
  const fullPath = path.join(UPLOAD_DIR, folder);
  if (!fs.existsSync(fullPath)) fs.mkdirSync(fullPath, { recursive: true });
  fs.writeFileSync(path.join(fullPath, filename), file.buffer);
  console.log(`File saved locally: ${objectPath}`);
  return objectPath;
};

export const downloadFile = async (objectPath: string): Promise<Buffer> => {
  const fullPath = path.join(UPLOAD_DIR, objectPath);
  if (!fs.existsSync(fullPath)) throw new Error(`File not found: ${objectPath}`);
  return fs.readFileSync(fullPath);
};

export const getObjectBuffer = async (objectPath: string): Promise<Buffer> => {
  return downloadFile(objectPath);
};

export const deleteFile = async (objectPath: string): Promise<void> => {
  const fullPath = path.join(UPLOAD_DIR, objectPath);
  if (fs.existsSync(fullPath)) fs.unlinkSync(fullPath);
};

export const getFileUrl = (objectPath: string): string => `/uploads/${objectPath}`;

export const getContentType = (filename: string): string => {
  const ext = path.extname(filename).toLowerCase();
  const types: Record<string, string> = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".gif": "image/gif", ".pdf": "application/pdf", ".webp": "image/webp",
  };
  return types[ext] || "application/octet-stream";
};

export const fileExists = async (objectPath: string): Promise<boolean> => {
  return fs.existsSync(path.join(UPLOAD_DIR, objectPath));
};
