
import gemini from "../config/gemini.js";

const COMMENTARY_INTERVAL = 12000;
const MAX_QUEUE_SIZE = 12;
const MODEL = "gemini-3.5-flash-lite";

const commentaryQueue = [];

let isProcessing = false;
let lastRequestTime = 0;

const getPriority = (ballData) => {
  if (ballData.isWicket) return 3;
  if ([4, 6].includes(ballData.batsmanRuns)) return 2;
  return 0;
};

// Generate commentary locally without using AI.
export const generateLocalCommentary = (ball) => {
  if (ball.isWicket) {
    return "WICKET! The batter is dismissed!";
  }

  if (ball.extraType === "wide") {
    return "Wide ball! An extra run for the batting side.";
  }

  if (ball.extraType === "no-ball") {
    return "No-ball! An extra delivery and a run added.";
  }

  const runs = ball.batsmanRuns ?? 0;

  if (runs === 0) return "No run. The bowler keeps it tight.";
  if (runs === 1) return "Quick single taken.";
  if (runs === 2) return "Two runs taken.";
  if (runs === 3) return "Three runs! Excellent running between the wickets.";
  if (runs === 4) return "FOUR! Beautifully played to the boundary.";
  if (runs === 6) return "SIX! That's a massive hit over the boundary.";

  return `${runs} runs scored.`;
};

// Generate important-event commentary using Gemini.
const generateWithGemini = async (ballData) => {
  const response = await gemini.models.generateContent({
    model: MODEL,
    contents: `
You are an energetic cricket commentator.

Generate exactly ONE short commentary sentence.

Delivery data:
${JSON.stringify(ballData)}

Rules:
- Use only the provided delivery data.
- Never invent events or player actions.
- If isWicket is true, announce only the wicket.
- Never describe a wicket as a four or six.
- Mention a boundary only when batsmanRuns is exactly 4 or 6.
- Keep the sentence under 20 words.
- Return only the commentary sentence.
`,
    config: {
      temperature: 0.4,
      maxOutputTokens: 80,
    },
  });

  const commentary = response.text?.trim();

  if (!commentary) {
    throw new Error("Gemini returned empty commentary.");
  }

  return commentary;
};

const wait = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms));

const processQueue = async () => {
  if (isProcessing) return;

  isProcessing = true;

  try {
    while (commentaryQueue.length > 0) {
      const item = commentaryQueue.shift();

      const elapsed = Date.now() - lastRequestTime;
      const remaining = COMMENTARY_INTERVAL - elapsed;

      if (remaining > 0) {
        await wait(remaining);
      }

      try {
        lastRequestTime = Date.now();

        const commentary = await generateWithGemini(item.ballData);

        console.log(
          `Gemini commentary for ball ${item.ballData.seq}:`,
          commentary
        );

        await item.onSuccess(commentary);
      } catch (error) {
        console.error(
          `Gemini commentary failed for ball ${item.ballData.seq}:`,
          error.message
        );
        // Fallback commentary is already persisted and broadcast immediately.
      }
    }
  } finally {
    isProcessing = false;

    if (commentaryQueue.length > 0) {
      processQueue();
    }
  }
};

export const queueCommentary = (ballData, onSuccess) => {
  const priority = getPriority(ballData);

  // Ordinary deliveries and extras already have fallback commentary persisted immediately.
  if (priority === 0) {
    return;
  }

  // Keep the queue bounded.
  if (commentaryQueue.length >= MAX_QUEUE_SIZE) {
    const lowestPriorityIndex = commentaryQueue.reduce(
      (lowestIndex, item, index, queue) =>
        item.priority < queue[lowestIndex].priority
          ? index
          : lowestIndex,
      0
    );

    if (commentaryQueue[lowestPriorityIndex].priority >= priority) {
      return;
    }

    commentaryQueue.splice(lowestPriorityIndex, 1);
  }

  const item = { ballData, onSuccess, priority };

  const insertIndex = commentaryQueue.findIndex(
    (queuedItem) => queuedItem.priority < priority
  );

  if (insertIndex === -1) {
    commentaryQueue.push(item);
  } else {
    commentaryQueue.splice(insertIndex, 0, item);
  }

  processQueue();
};
