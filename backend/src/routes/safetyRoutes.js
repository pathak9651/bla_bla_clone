const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  addEmergencyContact,
  createTripShareLink,
  deleteEmergencyContact,
  listEmergencyContacts,
  listSosAlerts,
  trackTripByToken,
  triggerSosAlert,
  updateSafetyProfile,
  updateSosAlert,
} = require("../controllers/safetyController");

const router = express.Router();

router.get("/track/:token", trackTripByToken);
router.patch("/profile", authenticate, updateSafetyProfile);
router.get("/contacts", authenticate, listEmergencyContacts);
router.post("/contacts", authenticate, addEmergencyContact);
router.delete("/contacts/:id", authenticate, deleteEmergencyContact);
router.post("/sos", authenticate, triggerSosAlert);
router.get("/sos", authenticate, requireRole("admin"), listSosAlerts);
router.patch("/sos/:id", authenticate, requireRole("admin"), updateSosAlert);
router.post("/share-link", authenticate, createTripShareLink);

module.exports = router;
