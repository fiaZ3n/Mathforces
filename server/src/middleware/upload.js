import multer from 'multer';

const allowed = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'application/pdf']);
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Number(process.env.MAX_UPLOAD_MB || 12) * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    if (!allowed.has(file.mimetype)) return cb(Object.assign(new Error('Only JPG, PNG, WEBP, HEIC, and PDF files are supported.'), { status: 400 }));
    cb(null, true);
  },
});
