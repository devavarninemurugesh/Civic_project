import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { env } from '../config/env.js';
import { AppError } from './errors.js';

export const ALLOWED_IMAGE_MIME_TYPES = new Map<string, string>([
  ['image/jpeg', '.jpg'],
  ['image/png', '.png'],
  ['image/webp', '.webp'],
  ['image/gif', '.gif'],
]);

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif']);

export function getUploadRoot(): string {
  return path.resolve(process.cwd(), env.UPLOAD_DIR);
}

export function ensureUploadDir(): void {
  const root = getUploadRoot();
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    try {
      ensureUploadDir();
      cb(null, getUploadRoot());
    } catch (err) {
      cb(err as Error, '');
    }
  },
  filename: (_req, file, cb) => {
    const mimeExt = ALLOWED_IMAGE_MIME_TYPES.get(file.mimetype);
    const origExt = path.extname(file.originalname).toLowerCase();
    const ext = mimeExt ?? (ALLOWED_EXTENSIONS.has(origExt) ? origExt : '.jpg');
    const unique = `${Date.now()}-${crypto.randomUUID()}${ext}`;
    cb(null, unique);
  },
});

const fileFilter: multer.Options['fileFilter'] = (_req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.has(ext)) {
    cb(
      new AppError(
        400,
        'Only image files (JPG, PNG, WebP, GIF) are allowed.',
        'INVALID_FILE_TYPE'
      )
    );
    return;
  }
  cb(null, true);
};

export const uploadImages = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.MAX_UPLOAD_SIZE_MB * 1024 * 1024,
    files: 5,
  },
});

export function deleteUploadedFiles(files: Express.Multer.File[] | undefined): void {
  if (!files || files.length === 0) return;
  for (const file of files) {
    try {
      if (fs.existsSync(file.path)) {
        fs.unlinkSync(file.path);
      }
    } catch {
      // Ignore cleanup errors
    }
  }
}

export function resolveSafeUploadPath(filePath: string): string | null {
  const root = getUploadRoot();
  const baseName = path.basename(filePath);
  const resolved = path.resolve(root, baseName);
  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    return null;
  }
  return resolved;
}
