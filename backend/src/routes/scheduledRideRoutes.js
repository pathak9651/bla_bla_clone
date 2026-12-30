const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  cancelScheduledRide,
  checkAvailability,
  createScheduledRide,
  driverAcceptRide,
  driverRejectRide,
  getScheduledRideById,
  listScheduledRides,
  triggerAutoAssign,
  updateDriverAvailability,
  updateRideStatus,
  updateScheduledRide,
} = require("../controllers/scheduledRideController");

const router = express.Router();

router.get("/availability", authenticate, checkAvailability);
router.patch("/driver/availability", authenticate, requireRole("driver"), updateDriverAvailability);
router.post("/", authenticate, createScheduledRide);
router.get("/", authenticate, listScheduledRides);
router.get("/:id", authenticate, getScheduledRideById);
router.patch("/:id", authenticate, updateScheduledRide);
router.patch("/:id/cancel", authenticate, cancelScheduledRide);
router.patch("/:id/accept", authenticate, requireRole("driver"), driverAcceptRide);
router.patch("/:id/reject", authenticate, requireRole("driver"), driverRejectRide);
router.patch("/:id/status", authenticate, requireRole("driver", "admin"), updateRideStatus);
router.post("/:id/assign", authenticate, requireRole("admin"), triggerAutoAssign);

module.exports = router;
