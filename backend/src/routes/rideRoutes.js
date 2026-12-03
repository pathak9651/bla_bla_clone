const express = require("express");
const { authenticate, requireRole } = require("../middleware/auth");
const {
  bookRide,
  cancelBooking,
  completeBooking,
  confirmBooking,
  createRide,
  getDriverVerification,
  listDriverRides,
  listDriverBookings,
  listMyRides,
  listRides,
  reviewRide,
} = require("../controllers/rideController");

const router = express.Router();

router.get("/", authenticate, listRides);
router.get("/mine", authenticate, listMyRides);
router.get("/driver", authenticate, requireRole("driver"), listDriverRides);
router.get("/driver/bookings", authenticate, requireRole("driver"), listDriverBookings);
router.get("/driver/verification", authenticate, requireRole("driver"), getDriverVerification);
router.post("/:id/book", authenticate, bookRide);
router.patch("/bookings/:id/confirm", authenticate, requireRole("driver"), confirmBooking);
router.patch("/bookings/:id/cancel", authenticate, cancelBooking);
router.patch("/bookings/:id/complete", authenticate, completeBooking);
router.post("/:id/review", authenticate, reviewRide);
router.post("/", authenticate, requireRole("user", "driver"), createRide);

module.exports = router;
