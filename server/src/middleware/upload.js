import multer from 'multer';

const acceptedMimeTypes = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
  'application/pdf', 'application/x-pdf',
]);

const maxFileMb = Math.max(1, Math.min(25, Number(process.env.MAX_UPLOAD_MB || 12)));
const baseUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxFileMb * 1024 * 1024, files: 12, fields: 120, fieldSize: 256 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!acceptedMimeTypes.has(String(file.mimetype || '').toLowerCase())) {
      return callback(Object.assign(new Error('Only PDF, JPG, PNG, WEBP, GIF, and HEIC image files are supported.'), { status: 400 }));
    }
    callback(null, true);
  },
});

// Reject oversized known-length multipart requests before Multer buffers their files.
// The route also checks the exact sum of file bytes after parsing (48 MB).
function limitMultipartRequest(req, res, next) {
  const contentLength = Number(req.headers['content-length'] || 0);
  if (Number.isFinite(contentLength) && contentLength > 52 * 1024 * 1024) {
    return res.status(413).json({ message: 'This upload is larger than the 48 MB combined file limit. Please reduce the file sizes and try again.' });
  }
  next();
}

export const contestUpload = [limitMultipartRequest, baseUpload.fields([{ name: 'questionAttachments', maxCount: 12 }])];
export const submissionUpload = [limitMultipartRequest, baseUpload.array('attachments', 12)];
export const solutionUpload = [limitMultipartRequest, baseUpload.fields([{ name: 'solutionAttachments', maxCount: 12 }])];
export const upload = baseUpload;
