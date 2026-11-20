import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';

export const UPLOAD_DIR = path.resolve(process.cwd(), './uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['.jpg', '.jpeg'],
  'image/png': ['.png'],
  'image/webp': ['.webp'],
  'application/pdf': ['.pdf'],
  'text/plain': ['.txt'],
  'application/msword': ['.doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = /^[a-z0-9.]{1,10}$/.test(ext) ? ext : '';
    const uniqueName = `${Date.now()}-${crypto.randomBytes(12).toString('hex')}${safeExt}`;
    cb(null, uniqueName);
  },
});

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file
    files: 6,
  },
  fileFilter: (_req, file, cb) => {
    const allowedExts = ALLOWED_MIME_EXTENSIONS[file.mimetype];
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!allowedExts || !allowedExts.includes(ext)) {
      cb(
        new Error(
          `Unsupported file type (${file.originalname}). Allowed: JPG, PNG, WEBP, PDF, TXT, DOC, DOCX.`
        )
      );
      return;
    }
    cb(null, true);
  },
});

export function cleanupUploadedFiles(files: Express.Multer.File[]): void {
  for (const file of files) {
    try {
      const target = path.resolve(UPLOAD_DIR, path.basename(file.filename));
      if (target.startsWith(UPLOAD_DIR) && fs.existsSync(target)) {
        fs.unlinkSync(target);
      }
    } catch {
      // ignore cleanup error
    }
  }
}
