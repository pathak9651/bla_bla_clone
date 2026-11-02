const express = require("express");
const { authenticate } = require("../middleware/auth");
const {
  listConversations,
  listMessages,
  sendMessage,
} = require("../controllers/chatController");

const router = express.Router();

router.use(authenticate);
router.get("/conversations", listConversations);
router.get("/conversations/:id/messages", listMessages);
router.post("/conversations/:id/messages", sendMessage);

module.exports = router;
