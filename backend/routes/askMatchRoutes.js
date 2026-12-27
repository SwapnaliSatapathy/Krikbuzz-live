
import express from "express";

import { askMatch } from "../controllers/askMatchController.js";
import { protect } from "../middleware/authMiddleware.js";
import { askMatchRateLimit } from "../middleware/askMatchRateLimit.js";

const router = express.Router();

// Ask the Match AI (authenticated users only)
router.post("/:id/ask", protect, askMatchRateLimit, askMatch);

export default router;
