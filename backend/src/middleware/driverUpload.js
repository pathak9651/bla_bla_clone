const multer = require("multer");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 4 },
  fileFilter: (_request, file, callback) => {
    if (!["image/jpeg", "image/png", "application/pdf"].includes(file.mimetype)) {
      return callback(new Error("Only JPG, PNG, and PDF files are allowed"));
    }
    return callback(null, true);
  },
});

module.exports = upload.fields([
  { name: "profile_image", maxCount: 1 },
  { name: "driving_license", maxCount: 1 },
  { name: "vehicle_document", maxCount: 1 },
  { name: "insurance_document", maxCount: 1 },
]);
