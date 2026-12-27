
import { getMatchContext } from "../services/matchContextService.js";
import { askMatchAI } from "../services/askMatchService.js";

export const askMatch = async (req, res) => {
  try {
    const matchId = req.params.id;
    const { question } = req.body;

    // 1. Validate the question
    if (
      typeof question !== "string" ||
      !question.trim() ||
      question.trim().length > 500
    ) {
      return res.status(400).json({
        message: "Please provide a question between 1 and 500 characters.",
      });
    }

    // 2. Retrieve the match context
    const matchContext = await getMatchContext(matchId);

    if (!matchContext) {
      return res.status(404).json({
        message: "Match not found.",
      });
    }

    // 3. Ask Gemini using only stored match data
    const result = await askMatchAI(
      matchContext,
      question.trim()
    );

    return res.status(200).json({
      matchId,
      question: question.trim(),
      answer: result.answer,
      supported: result.supported,
    });
  } catch (error) {
    console.error("Ask Match AI error:", error.message);

    return res.status(503).json({
      message: "Ask the Match is temporarily unavailable. Please try again.",
    });
  }
};
