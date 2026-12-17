const multer = require('multer');
const ApiError = require('../utils/ApiError');

const MAX_FILE_MB = 5;
const MAX_FILES = 5;
const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_MB * 1024 * 1024,
    files: MAX_FILES,
    fields: 30,
    fieldSize: 50 * 1024,
  },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(new ApiError(400, 'Only JPG, PNG and WebP images are allowed'));
    }
    cb(null, true);
  },
});
const MULTER_MESSAGES = {
  LIMIT_FILE_SIZE: `Each image must be at most ${MAX_FILE_MB}MB`,
  LIMIT_FILE_COUNT: `You can upload up to ${MAX_FILES} images at a time`,
  LIMIT_UNEXPECTED_FILE: `Send the images in the "images" field (up to ${MAX_FILES} files)`,
};

// بنلفّه عشان أخطاء multer تطلع بنفس شكل أخطاء الـ API بتاعنا
const uploadRoomImages = (req, res, next) => {
  upload.array('images', MAX_FILES)(req, res, (err) => {
    if (!err) return next();

    if (err instanceof multer.MulterError) {
      return next(new ApiError(400, MULTER_MESSAGES[err.code] || err.message));
    }
    next(err);
  });
};

module.exports = { uploadRoomImages };