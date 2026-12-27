
const messageTimestamps = new Map();

export const chatRateLimit = (req, res, next) => {
  const userId = req.user._id.toString();
  const now = Date.now();

  const timestamps = messageTimestamps.get(userId) || [];

  const recentMessages = timestamps.filter(
    (timestamp) => now - timestamp < 10000
  );

  if (recentMessages.length >= 5) {
    return res.status(429).json({
      message: "Too many messages. Please wait before sending again.",
    });
  }

  recentMessages.push(now);
  messageTimestamps.set(userId, recentMessages);

  next();
};
