const path = require('path');
const fs = require('fs');
const multer = require('multer');

const UPLOAD_ROOT = path.join(__dirname, '..', '..', 'uploads');
const PHOTO_DIR = path.join(UPLOAD_ROOT, 'photos');
const ATTACHMENT_DIR = path.join(UPLOAD_ROOT, 'attachments');

for (const dir of [UPLOAD_ROOT, PHOTO_DIR, ATTACHMENT_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    if (file.fieldname === 'photo') {
      cb(null, PHOTO_DIR);
    } else {
      cb(null, ATTACHMENT_DIR);
    }
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path
      .basename(file.originalname, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 40);
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${safeBase || 'file'}-${unique}${ext}`);
  },
});

const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'photo') {
    const allowedImages = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!allowedImages.includes(file.mimetype)) {
      return cb(new Error('Photo must be a JPG, PNG, WEBP, or GIF image.'));
    }
    return cb(null, true);
  }
  if (file.fieldname === 'attachments') {
    // Allow common documents, PDFs, images, audio/video sheets up to 10MB
    return cb(null, true);
  }
  return cb(null, false);
};

const uploadRegistrationFiles = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE,
    files: 11, // 1 photo + up to 10 attachments
  },
  fileFilter,
}).fields([
  { name: 'photo', maxCount: 1 },
  { name: 'attachments', maxCount: 10 },
]);

module.exports = {
  UPLOAD_ROOT,
  PHOTO_DIR,
  ATTACHMENT_DIR,
  MAX_FILE_SIZE,
  uploadRegistrationFiles,
};
