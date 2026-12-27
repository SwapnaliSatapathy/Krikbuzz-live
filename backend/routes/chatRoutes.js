
import express from "express";
import { sendMessage, getMessages } from "../controllers/chatController.js";
import { protect } from "../middleware/authMiddleware.js";
import { chatRateLimit } from "../middleware/chatRateLimit.js";

const router = express.Router();

router.get("/:id/chat", protect, getMessages);
router.post("/:id/chat", protect, chatRateLimit, sendMessage);

export default router;
