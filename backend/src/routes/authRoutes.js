const express = require("express");
const {
  getCurrentUser,
  changePassword,
  login,
  register,
  requestPasswordReset,
  resetPassword,
} = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.post("/forgot-password", requestPasswordReset);
router.post("/reset-password", resetPassword);
router.get("/me", authenticate, getCurrentUser);
router.patch("/password", authenticate, changePassword);

module.exports = router;
