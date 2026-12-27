
import Chat from "../models/Chat.js";
import { moderateMessage } from "../services/chatModeration.js";

export const sendMessage = async (req, res) => {
  try {
    const { id: matchId } = req.params;
    const { text, message } = req.body || {};
    const rawMessage = text !== undefined ? text : message;

    if (typeof rawMessage !== "string" || !rawMessage.trim()) {
      return res.status(400).json({
        message: "Message cannot be empty.",
      });
    }

    const cleanMessage = rawMessage.trim();

    if (cleanMessage.length > 500) {
      return res.status(400).json({
        message: "Message cannot exceed 500 characters.",
      });
    }

    // Ask Groq to moderate the message
    let moderation;

    try {
      moderation = await moderateMessage(cleanMessage);
    } catch (error) {
      console.error("Groq moderation error:", error.message);

      return res.status(503).json({
        message: "Chat moderation is temporarily unavailable. Please try again.",
      });
    }

    // Reject abusive messages
    if (!moderation.allowed) {
      return res.status(422).json({
        message: "Your message was blocked by chat moderation.",
      });
    }

    // Save only messages approved by moderation
    const chat = await Chat.create({
      matchId,
      userId: req.user._id,
      username: req.user.name,
      message: cleanMessage,
      isModerated: true,
    });

    const io = req.app.get("io");

    io.to(`match:${matchId}`).emit("chat_message", chat);

    return res.status(201).json({
      message: "Message sent successfully.",
      chat,
    });
  } catch (error) {
    console.error("Chat error:", error.message);

    return res.status(500).json({
      message: "Failed to send message.",
    });
  }
};


export const getMessages = async (req, res) => {
  try {
    const { id: matchId } = req.params;

    const messages = await Chat.find({ matchId })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    return res.status(200).json({
      messages: messages.reverse(),
    });
  } catch (error) {
    console.error("Chat history error:", error.message);

    return res.status(500).json({
      message: "Failed to fetch chat messages.",
    });
  }
};

