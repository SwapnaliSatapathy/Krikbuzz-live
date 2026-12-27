
import express from "express";
import { submitPrediction } from "../controllers/predictionController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/:id/predictions", protect, submitPrediction);

export default router;
