const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  cancelMember,
  cancelRecurrence,
  confirmMemberShare,
  createInvite,
  createRecurrence,
  driverReconfirmRide,
  getInvitePreview,
  getSharedRideDetails,
  joinByInvite,
  listRecurrences,
  markMemberNoShow,
  payMemberShare,
  verifyMemberOtp,
} = require("../controllers/sharedRideController");

const router = express.Router();

router.get("/invite/:code", getInvitePreview);
router.post("/invite/:code/join", authenticate, joinByInvite);
router.post("/recurrences", authenticate, createRecurrence);
router.get("/recurrences", authenticate, listRecurrences);
router.patch("/recurrences/:id/cancel", authenticate, cancelRecurrence);

router.post("/:rideId/invite", authenticate, createInvite);
router.get("/:rideId", authenticate, getSharedRideDetails);
router.patch("/:rideId/members/:memberId/confirm", authenticate, confirmMemberShare);
router.patch("/:rideId/members/:memberId/cancel", authenticate, cancelMember);
router.post("/:rideId/members/:memberId/verify-otp", authenticate, requireRole("driver"), verifyMemberOtp);
router.patch("/:rideId/members/:memberId/no-show", authenticate, requireRole("driver"), markMemberNoShow);
router.post("/:rideId/members/:memberId/pay", authenticate, payMemberShare);
router.post("/:rideId/reconfirm", authenticate, requireRole("driver"), driverReconfirmRide);

module.exports = router;
