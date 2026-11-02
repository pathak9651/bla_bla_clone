const express = require("express");
const {
  approveDriver,
  createUser,
  deleteUser,
  getProfilePicture,
  getRideReports,
  listRideAudit,
  listUsers,
  uploadProfilePicture,
} = require("../controllers/userController");
const { authenticate, requireRole } = require("../middleware/auth");
const driverUpload = require("../middleware/driverUpload");
const profileUpload = require("../middleware/profileUpload");
const {
  approveDriverDocuments,
  getDriverDocuments,
  listDriverDocuments,
  previewDriverDocument,
  reviewDriverDocument,
  serveDriverDocument,
  uploadDriverDocuments,
} = require("../controllers/driverDocumentController");

const router = express.Router();

router.get("/", authenticate, requireRole("admin"), listUsers);
router.post("/", authenticate, requireRole("admin"), createUser);
router.patch("/:id/driver-approval", authenticate, requireRole("admin"), approveDriver);
router.delete("/:id", authenticate, requireRole("admin"), deleteUser);
router.get("/ride-audit", authenticate, requireRole("admin"), listRideAudit);
router.get("/reports", authenticate, requireRole("admin"), getRideReports);
router.get("/profile-picture", authenticate, getProfilePicture);
router.post("/profile-picture", authenticate, profileUpload, uploadProfilePicture);
router.get("/driver-documents", authenticate, requireRole("admin"), listDriverDocuments);
router.patch("/driver-documents/:id/review", authenticate, requireRole("admin"), reviewDriverDocument);
router.patch("/:id/driver-documents/approve", authenticate, requireRole("admin"), approveDriverDocuments);
router.get("/driver-documents/:id/file", authenticate, serveDriverDocument);
router.get("/driver-documents/:id/preview", authenticate, previewDriverDocument);
router.get("/driver-profile", authenticate, requireRole("driver"), getDriverDocuments);
router.post("/driver-profile", authenticate, requireRole("driver"), driverUpload, uploadDriverDocuments);

module.exports = router;
