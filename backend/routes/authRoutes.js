import express from "express";
import { signup, login } from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/signup", signup);
router.post("/login", login);

// Get currently logged-in user's details
router.get("/me", protect, (req, res) => {
  res.status(200).json({
    user: req.user,
  });
});

export default router;