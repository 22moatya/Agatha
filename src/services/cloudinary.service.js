const { v2: cloudinary } = require('cloudinary');
const ApiError = require('../utils/ApiError');
const { cloudinary: config } = require('../config/env');

const FOLDER = 'hotel/rooms';
const ALLOWED_FORMATS = ['jpg', 'png', 'webp'];

const configured = Boolean(config.cloudName && config.apiKey && config.apiSecret);

if (configured) {
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });
}

const assertConfigured = () => {
  if (!configured) throw new ApiError(503, 'Image upload is not configured');
};

// بيرفع صورة من الذاكرة (Buffer) لـ Cloudinary
const uploadImage = (buffer) => {
  assertConfigured();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: FOLDER,
        resource_type: 'image',
        // Cloudinary بيفحص محتوى الملف الحقيقي مش اسمه
        allowed_formats: ALLOWED_FORMATS,
        // مانحتفظش بصور أكبر من اللازم
        transformation: [{ width: 1600, height: 1600, crop: 'limit' }],
      },
      (error, result) => {
        if (error) {
          console.error('Cloudinary upload error:', error.message);
          return reject(
            error.http_code === 400
              ? new ApiError(400, 'File is not a valid JPG, PNG or WebP image')
              : new ApiError(502, 'Image upload failed. Please try again')
          );
        }
        resolve({ url: result.secure_url, publicId: result.public_id });
      }
    );

    stream.end(buffer);
  });
};

// المسح "best effort": لو فشل منوقفش العملية، بس نسجّل
const deleteImage = async (publicId) => {
  if (!configured || !publicId) return;

  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true,
    });
  } catch (err) {
    console.error(`Cloudinary delete failed for ${publicId}:`, err.message);
  }
};

const deleteImages = (publicIds) => Promise.all(publicIds.map(deleteImage));

module.exports = { uploadImage, deleteImage, deleteImages };