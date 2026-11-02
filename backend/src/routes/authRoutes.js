const express = require("express");
const {
  getCurrentUser,
  changePassword,
  login,
  register,
} = require("../controllers/authController");
const { authenticate } = require("../middleware/auth");

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", authenticate, getCurrentUser);
router.patch("/password", authenticate, changePassword);

module.exports = router;
