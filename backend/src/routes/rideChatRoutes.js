const express = require("express");
const { authenticate } = require("../middleware/auth");
const {
  discoverRideChatRooms,
  joinRideChatRoom,
  listRideChatMessages,
  listRideChatRooms,
  sendRideChatMessage,
} = require("../controllers/rideChatController");

const router = express.Router();
router.use(authenticate);
router.get("/", listRideChatRooms);
router.get("/discover", discoverRideChatRooms);
router.post("/:id/join", joinRideChatRoom);
router.get("/:id/messages", listRideChatMessages);
router.post("/:id/messages", sendRideChatMessage);

module.exports = router;
