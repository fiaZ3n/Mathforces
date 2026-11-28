import cloudinary from '../config/cloudinary.js';

export function uploadBuffer(file, folder) {
  if (file?.mimetype === 'application/pdf' || file?.mimetype === 'application/x-pdf') throw Object.assign(new Error('PDF documents must be stored in the server PDF library, not Cloudinary.'), { status: 400 });
  if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary is not configured. Add CLOUDINARY_* values to the server environment.');
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
      folder: `mathforces/${folder}`,
      resource_type: 'auto',
      use_filename: true,
      unique_filename: true,
    }, (error, result) => {
      if (error) return reject(error);
      resolve({
        url: result.secure_url,
        publicId: result.public_id,
        name: file.originalname,
        format: result.format,
        resourceType: result.resource_type,
        bytes: result.bytes,
      });
    });
    stream.end(file.buffer);
  });
}
