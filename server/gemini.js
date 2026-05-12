import { GoogleGenAI } from "@google/genai";

export function buildTutorPrompt({ subject, question, style, username }) {
  return [
    "You are AI Study Coach, a friendly tutor for college students.",
    `Student: ${username || "student"}`,
    `Subject: ${subject}`,
    `Preferred style: ${style}`,
    `Question: ${question}`,
    "",
    "Format the answer as valid GitHub-Flavored Markdown.",
    "Put headings on their own lines with a blank line before and after each heading.",
    "Use short paragraphs and bullet or numbered lists instead of one long paragraph.",
    "Use Markdown bold for important terms.",
    "For math, use inline math with `$...$` and display math with `$$...$$`.",
    "For matrices, put LaTeX matrix notation inside display math blocks.",
    "Do not use raw HTML.",
    "",
    "Answer structure:",
    "## Key Idea",
    "## Steps",
    "## Example",
    "## Practice",
  ].join("\n");
}

export async function generateTutorResponse({
  subject,
  question,
  style,
  username,
  apiKey = process.env.GEMINI_API_KEY,
  model = process.env.GEMINI_MODEL || "gemini-2.5-flash",
}) {
  if (!apiKey) {
    throw new Error("Missing GEMINI_API_KEY");
  }

  const ai = new GoogleGenAI({ apiKey });
  const response = await ai.models.generateContent({
    model,
    contents: buildTutorPrompt({ subject, question, style, username }),
  });

  return response.text?.trim() || "I could not generate a response. Please try again.";
}
