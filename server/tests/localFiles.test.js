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
    assert.equal(result.url, '/api/files/contributions/abc123/0');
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

test('question images can be persisted locally with a protected API URL fallback', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mathforces-image-'));
  const previous = process.env.UPLOAD_STORAGE_DIR;
  const previousUrl = process.env.PUBLIC_API_URL;
  try {
    process.env.UPLOAD_STORAGE_DIR = directory;
    process.env.PUBLIC_API_URL = 'https://mathforces.example/api';
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = await (await import('../src/utils/localFiles.js')).storeLocalImage({ buffer: Buffer.concat([pngHeader, Buffer.from('image-data')]), originalname: '../../diagram.png', size: 18 }, 'contest-questions', 'question123', 0);
    const { resolveStoredImage } = await import('../src/utils/localFiles.js');
    assert.equal(result.storage, 'local');
    assert.equal(result.mimeType, 'image/png');
    assert.equal(result.url, '/api/files/contest-questions/question123/0');
    assert.equal(path.basename(result.name), 'diagram.png');
    assert.ok((await readFile(resolveStoredImage(result.storageKey))).subarray(0, 8).equals(pngHeader));
  } finally {
    await rm(directory, { recursive: true, force: true });
    if (previous === undefined) delete process.env.UPLOAD_STORAGE_DIR; else process.env.UPLOAD_STORAGE_DIR = previous;
    if (previousUrl === undefined) delete process.env.PUBLIC_API_URL; else process.env.PUBLIC_API_URL = previousUrl;
  }
});

test('image uploads reject filename and MIME spoofing when contents are not a supported image', async () => {
  const { detectUploadedFile } = await import('../src/utils/localFiles.js');
  assert.throws(() => detectUploadedFile({ buffer: Buffer.from('<script>alert(1)</script>'), originalname: 'diagram.png', mimetype: 'image/png' }), /not a supported PDF or image/);
});

test('question image uploads automatically fall back to local storage when Cloudinary fails', async () => {
  const { storeContestAttachment } = await import('../src/utils/contestAttachments.js');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mathforces-cloudinary-fallback-'));
  const previous = process.env.UPLOAD_STORAGE_DIR;
  try {
    process.env.UPLOAD_STORAGE_DIR = directory;
    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const result = await storeContestAttachment({ buffer: Buffer.concat([pngHeader, Buffer.from('fallback-image')]), originalname: 'diagram.png', mimetype: 'image/png', size: 21 }, 'contest-questions', 'question-1', 0, {
      uploadBuffer: async () => { throw new Error('Simulated Cloudinary outage'); },
    });
    assert.equal(result.storage, 'local');
    assert.equal(result.fallback, true);
    assert.equal(result.url, '/api/files/contest-questions/question-1/0');
    assert.equal((await readFile(path.join(directory, result.storageKey))).subarray(0, 8).equals(pngHeader), true);
  } finally {
    await rm(directory, { recursive: true, force: true });
    if (previous === undefined) delete process.env.UPLOAD_STORAGE_DIR; else process.env.UPLOAD_STORAGE_DIR = previous;
  }
});

test('contest PDFs never call the Cloudinary uploader', async () => {
  const { storeContestAttachment } = await import('../src/utils/contestAttachments.js');
  const directory = await mkdtemp(path.join(os.tmpdir(), 'mathforces-contest-pdf-'));
  const previous = process.env.PDF_STORAGE_DIR;
  try {
    process.env.PDF_STORAGE_DIR = directory;
    let called = false;
    const result = await storeContestAttachment({ buffer: Buffer.from('%PDF-1.7\nquestion'), originalname: 'question.pdf', mimetype: 'application/pdf', size: 18 }, 'contest-questions', 'question-2', 0, {
      uploadBuffer: async () => { called = true; throw new Error('Cloudinary must not receive PDFs'); },
    });
    assert.equal(called, false);
    assert.equal(result.storage, 'local');
    assert.equal(result.mimeType, 'application/pdf');
    assert.equal(result.url, '/api/files/contest-questions/question-2/0');
    assert.equal((await readFile(path.join(directory, result.storageKey))).subarray(0, 5).toString(), '%PDF-');
  } finally {
    await rm(directory, { recursive: true, force: true });
    if (previous === undefined) delete process.env.PDF_STORAGE_DIR; else process.env.PDF_STORAGE_DIR = previous;
  }
});
