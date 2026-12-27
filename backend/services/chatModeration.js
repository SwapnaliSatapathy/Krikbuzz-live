
import groq from "../config/groq.js";

export const moderateMessage = async (message) => {
  const completion = await groq.chat.completions.create({
    model: "openai/gpt-oss-safeguard-20b",
    temperature: 0,
    messages: [
      {
        role: "system",
        content: `You are a chat moderation system for a cricket fan website.

Review the user's message and decide whether it is allowed.

Block:
- Hate speech or discriminatory abuse
- Threats or encouragement of violence
- Targeted harassment and severe personal abuse
- Sexual content or exploitation
- Spam, scams, or malicious links

Allow:
- Normal cricket discussions
- Friendly jokes and harmless banter
- Criticism of players, teams, and match performance
- Excited or emotional fan reactions

Return ONLY valid JSON:
{"allowed": true}
or
{"allowed": false}`
      },
      {
        role: "user",
        content: JSON.stringify({ message })
      }
    ],
    response_format: { type: "json_object" },
  });

  const result = JSON.parse(completion.choices[0].message.content);

  if (typeof result.allowed !== "boolean") {
    throw new Error("Invalid moderation response from Groq.");
  }

  return result;
};
