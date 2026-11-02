const express = require("express");
const { authenticate } = require("../middleware/auth");
const {
  listSupportConversations,
  listSupportMessages,
  sendSupportMessage,
} = require("../controllers/supportController");

const router = express.Router();
router.use(authenticate);
router.get("/conversations", listSupportConversations);
router.get("/conversations/:id/messages", listSupportMessages);
router.post("/conversations/:id/messages", sendSupportMessage);
module.exports = router;
