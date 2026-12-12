import { mkdir, writeFile, unlink } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url));

export function detectUploadedFile(file) {
  const buffer = file?.buffer;
  if (!buffer || buffer.length < 8) throw Object.assign(new Error('The uploaded file is empty or incomplete.'), { status: 400 });
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return { format: 'pdf', mimeType: 'application/pdf', extension: 'pdf', resourceType: 'raw' };
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { format: 'jpg', mimeType: 'image/jpeg', extension: 'jpg', resourceType: 'image' };
  if (buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { format: 'png', mimeType: 'image/png', extension: 'png', resourceType: 'image' };
  if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return { format: 'webp', mimeType: 'image/webp', extension: 'webp', resourceType: 'image' };
  const gif = buffer.subarray(0, 6).toString('ascii');
  if (gif === 'GIF87a' || gif === 'GIF89a') return { format: 'gif', mimeType: 'image/gif', extension: 'gif', resourceType: 'image' };
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp' && /heic|heix|hevc|mif1|msf1/.test(buffer.subarray(8, 16).toString('ascii'))) return { format: 'heic', mimeType: 'image/heic', extension: 'heic', resourceType: 'image' };
  throw Object.assign(new Error(`${path.basename(String(file.originalname || 'File'))} is not a supported PDF or image. The file contents do not match a supported format.`), { status: 400 });
}

function safeFileName(name, fallback) {
  const base = path.basename(String(name || fallback).replaceAll('\\', '/')).replace(/[\r\n"<>]/g, '').trim();
  return (base || fallback).slice(0, 180);
}

function apiUrl(kind, documentId, index) {
  // This is a single-service application: a relative URL always points at the
  // current host, whether the app is running locally or behind a production domain.
  return `/api/files/${kind}/${documentId}/${index}`;
}

async function writeLocal(file, kind, documentId, index, detected, directoryEnv, fallbackDirectory) {
  const configured = process.env[directoryEnv] || fallbackDirectory;
  const directory = path.resolve(projectRoot, configured);
  await mkdir(directory, { recursive: true });
  const storageKey = `${randomUUID()}.${detected.extension}`;
  await writeFile(path.join(directory, storageKey), file.buffer, { flag: 'wx', mode: 0o640 });
  return {
    url: apiUrl(kind, documentId, index), storage: 'local', storageKey,
    name: safeFileName(file.originalname, `attachment.${detected.extension}`),
    format: detected.format, resourceType: detected.resourceType, mimeType: detected.mimeType,
    bytes: Number(file.size || file.buffer.length),
  };
}

export async function storePdf(file, kind, documentId, index) {
  if (!file?.buffer || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw Object.assign(new Error('The uploaded file is not a valid PDF document.'), { status: 400 });
  const detected = detectUploadedFile(file);
  if (detected.format !== 'pdf') throw Object.assign(new Error('The uploaded file is not a valid PDF document.'), { status: 400 });
  return writeLocal(file, kind, documentId, index, detected, 'PDF_STORAGE_DIR', './server/storage/pdfs');
}

export async function storeLocalImage(file, kind, documentId, index) {
  const detected = detectUploadedFile(file);
  if (detected.resourceType !== 'image') throw Object.assign(new Error('Only supported image files can use local image storage.'), { status: 400 });
  return writeLocal(file, kind, documentId, index, detected, 'UPLOAD_STORAGE_DIR', './server/storage/uploads');
}

export function resolveStoredPdf(storageKey) {
  if (!/^[a-f0-9-]{36}\.pdf$/i.test(String(storageKey || ''))) return null;
  const directory = path.resolve(projectRoot, process.env.PDF_STORAGE_DIR || './server/storage/pdfs');
  return path.join(directory, storageKey);
}

export function resolveStoredImage(storageKey) {
  if (!/^[a-f0-9-]{36}\.(?:jpg|png|webp|gif|heic)$/i.test(String(storageKey || ''))) return null;
  const directory = path.resolve(projectRoot, process.env.UPLOAD_STORAGE_DIR || './server/storage/uploads');
  return path.join(directory, storageKey);
}

export async function deleteLocalAttachment(record) {
  if (!record?.storageKey) return;
  const filePath = record.format === 'pdf' ? resolveStoredPdf(record.storageKey) : resolveStoredImage(record.storageKey);
  if (filePath) await unlink(filePath).catch(() => {});
}
