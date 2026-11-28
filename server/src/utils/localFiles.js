import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('../../../', import.meta.url));

export async function storePdf(file, kind, documentId, index) {
  if (!file?.buffer || file.buffer.subarray(0, 5).toString('ascii') !== '%PDF-') throw Object.assign(new Error('The uploaded file is not a valid PDF document.'), { status: 400 });
  const configured = process.env.PDF_STORAGE_DIR || './server/storage/pdfs';
  const directory = path.resolve(projectRoot, configured);
  await mkdir(directory, { recursive: true });
  const storageKey = `${randomUUID()}.pdf`;
  await writeFile(path.join(directory, storageKey), file.buffer, { flag: 'wx', mode: 0o640 });
  const apiBase = (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5001}/api`).replace(/\/$/, '');
  return { url: `${apiBase}/files/${kind}/${documentId}/${index}`, storage: 'local', storageKey, name: path.basename(String(file.originalname || 'document.pdf').replaceAll('\\', '/')), format: 'pdf', resourceType: 'raw', bytes: file.size };
}

export function resolveStoredPdf(storageKey) {
  if (!/^[a-f0-9-]{36}\.pdf$/i.test(String(storageKey || ''))) return null;
  const directory = path.resolve(projectRoot, process.env.PDF_STORAGE_DIR || './server/storage/pdfs');
  return path.join(directory, storageKey);
}
