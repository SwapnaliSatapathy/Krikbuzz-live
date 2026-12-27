
const WINDOW_MS = 60 * 1000;
const MAX_REQUESTS = 10;

const userRequests = new Map();

export const askMatchRateLimit = (req, res, next) => {
  const userId = req.user._id.toString();
  const now = Date.now();

  let userData = userRequests.get(userId);

  // Create or reset the user's time window
  if (!userData || now - userData.startTime >= WINDOW_MS) {
    userData = {
      startTime: now,
      count: 0,
    };
  }

  // Reject requests after the limit
  if (userData.count >= MAX_REQUESTS) {
    return res.status(429).json({
      message: "Too many questions. Please try again in a minute.",
    });
  }

  userData.count += 1;
  userRequests.set(userId, userData);

  // Remove expired entries to prevent unnecessary memory growth
  for (const [id, data] of userRequests.entries()) {
    if (now - data.startTime >= WINDOW_MS) {
      userRequests.delete(id);
    }
  }

  next();
};
