import { detectUploadedFile, storePdf, storeLocalImage, deleteLocalAttachment } from './localFiles.js';

export async function storeContestAttachment(file, kind, documentId, index, options = {}) {
  const detected = detectUploadedFile(file);
  // PDFs are deliberately never sent to Cloudinary.
  if (detected.format === 'pdf') return storePdf(file, kind, documentId, index);

  // Load the Cloudinary adapter only when an image is uploaded. This also lets
  // deployments without Cloudinary configured use the local fallback normally.
  try {
    const uploadImage = options.uploadBuffer || (await import('./cloudinaryUpload.js')).uploadBuffer;
    const uploaded = await uploadImage({ ...file, mimetype: detected.mimeType }, kind);
    return {
      ...uploaded,
      storage: 'cloudinary',
      mimeType: detected.mimeType,
      bytes: Number(file.size || file.buffer.length),
    };
  } catch (cloudError) {
    const local = await storeLocalImage(file, kind, documentId, index);
    return { ...local, fallback: true, fallbackReason: String(cloudError?.message || 'Cloudinary upload failed').slice(0, 300) };
  }
}

export async function cleanupContestAttachments(records = []) {
  const cloudRecords = records.filter((record) => record?.storage === 'cloudinary' && record.publicId);
  if (cloudRecords.length) {
    try {
      const cloudinary = (await import('../config/cloudinary.js')).default;
      await Promise.all(cloudRecords.map((record) => cloudinary.uploader.destroy(record.publicId, { resource_type: record.resourceType || 'image' }).catch(() => {})));
    } catch {
      // Best-effort remote cleanup must not prevent local/DB rollback.
    }
  }
  await Promise.all(records.filter((record) => record?.storage === 'local').map((record) => deleteLocalAttachment(record)));
}
