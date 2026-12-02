
import { createHmac, timingSafeEqual } from "node:crypto";

function verifyToken(token) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;

    const [header, payload, signature] = parts;

    const decodedHeader = JSON.parse(
      Buffer.from(header, "base64url").toString()
    );

    const decodedPayload = JSON.parse(
      Buffer.from(payload, "base64url").toString()
    );

    if (decodedHeader.alg !== "HS256") return false;
    if (!decodedPayload.userId) return false;

    if (decodedPayload.exp && Date.now() >= decodedPayload.exp * 1000) {
      return false;
    }

    const expected = createHmac(
      "sha256",
      process.env.JWT_SECRET
    )
      .update(`${header}.${payload}`)
      .digest();

    const actual = Buffer.from(signature, "base64url");

    return (
      actual.length === expected.length &&
      timingSafeEqual(actual, expected)
    ) ? decodedPayload : false;

  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      message: "Method not allowed"
    });
  }

  const authHeader = req.headers.authorization || "";

  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      message: "Authorization token required"
    });
  }

  if (!process.env.JWT_SECRET || !process.env.GEMINI_API_KEY) {
    return res.status(500).json({
      message: "Server environment variables are missing"
    });
  }

  const decoded = verifyToken(authHeader.slice(7));

  if (!decoded) {
    return res.status(401).json({
      message: "Invalid or expired token"
    });
  }

  const { message, context = {} } = req.body || {};

  if (!message || typeof message !== "string" || !message.trim()) {
    return res.status(400).json({
      message: "Please enter a question."
    });
  }

  try {
    const {
      career = "Not Selected",
      skillScore = 0,
      assessmentScore = 0,
      finalScore = 0,
      readinessLevel = "Not Available",
      selectedSkills = [],
      missingSkills = []
    } = context;

    const systemInstruction = `
You are CareerLens AI Career Assistant.

Student Profile:
Target Career: ${career}
Skill Readiness Score: ${skillScore}%
Technical Assessment Score: ${assessmentScore}%
Final Career Readiness Score: ${finalScore}%
Readiness Level: ${readinessLevel}
Known Skills: ${selectedSkills.join(", ") || "None recorded"}
Missing Skills: ${missingSkills.join(", ") || "None recorded"}

Give personalized, practical and beginner-friendly career guidance.
Focus on the selected career and prioritize missing skills.
Recommend realistic learning steps and useful projects.
Keep answers structured and reasonably concise.
`;

    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" +
        encodeURIComponent(process.env.GEMINI_API_KEY),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemInstruction }]
          },
          contents: [{
            parts: [{ text: message.trim() }]
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini API Error:", data);
      return res.status(502).json({
        message: "Gemini could not generate a response right now."
      });
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map(part => part.text || "")
      .join("")
      .trim();

    if (!reply) {
      return res.status(502).json({
        message: "AI returned an empty response."
      });
    }

    return res.status(200).json({
      message: "AI response generated successfully",
      reply
    });

  } catch (error) {
    console.error("CareerLens AI Error:", error);

    return res.status(500).json({
      message: "Unable to generate AI career guidance right now."
    });
  }
}
