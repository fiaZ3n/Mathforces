import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { storePdf, resolveStoredPdf } from '../src/utils/localFiles.js';

test('PDF uploads are written to local persistent storage and receive an API URL', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mathforces-pdf-'));
  const previous = process.env.PDF_STORAGE_DIR;
  const previousUrl = process.env.PUBLIC_API_URL;
  try {
    process.env.PDF_STORAGE_DIR = directory;
    process.env.PUBLIC_API_URL = 'http://localhost:5000/api';
    const result = await storePdf({ buffer: Buffer.from('%PDF-1.7\nbody'), originalname: '../../exam.pdf', size: 14 }, 'contributions', 'abc123', 0);
    assert.equal(result.storage, 'local');
    assert.match(result.url, /^http:\/\/localhost:5000\/api\/files\/contributions\/abc123\/0$/);
    assert.equal(path.basename(result.name), 'exam.pdf');
    assert.equal((await readFile(resolveStoredPdf(result.storageKey))).subarray(0, 5).toString(), '%PDF-');
  } finally {
    await rm(directory, { recursive: true, force: true });
    if (previous === undefined) delete process.env.PDF_STORAGE_DIR; else process.env.PDF_STORAGE_DIR = previous;
    if (previousUrl === undefined) delete process.env.PUBLIC_API_URL; else process.env.PUBLIC_API_URL = previousUrl;
  }
});

test('PDF storage rejects files without a PDF signature', async () => {
  await assert.rejects(() => storePdf({ buffer: Buffer.from('not a pdf'), originalname: 'bad.pdf', size: 9 }, 'contributions', 'abc', 0), /not a valid PDF/);
});
