
export default async function handler(req, res) {
  if (req.method !== "GET") {
    return res.status(405).json({ message: "Method not allowed" });
  }

  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      success: false,
      message: "GEMINI_API_KEY is missing"
    });
  }

  try {
    const response = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=" + apiKey,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{
            parts: [{ text: "Reply with: CareerLens AI is working!" }]
          }]
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      console.error("Gemini test failed:", data);
      return res.status(502).json({
        success: false,
        message: data.error?.message || "Gemini request failed"
      });
    }

    return res.status(200).json({
      success: true,
      reply: data.candidates?.[0]?.content?.parts?.[0]?.text || "No reply received"
    });
  } catch (error) {
    console.error("Test error:", error);
    return res.status(500).json({
      success: false,
      message: "Test request failed"
    });
  }
}
