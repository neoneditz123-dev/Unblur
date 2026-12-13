// Vercel serverless endpoint. Keep GROQ_API_KEY in Vercel Environment Variables.
const MODEL = process.env.GROQ_MODEL || "llama-3.3-70b-versatile";
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 20;
const hits = new Map(); // Best-effort per-instance limit; use a shared store for strict global limits.

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json; charset=utf-8");

  if (req.method === "GET") {
    return res.status(process.env.GROQ_API_KEY ? 200 : 503).json({
      ok: !!process.env.GROQ_API_KEY,
      message: process.env.GROQ_API_KEY ? "AI server configured" : "GROQ_API_KEY is not configured"
    });
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const key = process.env.GROQ_API_KEY;
  if (!key) return res.status(503).json({ error: "AI is not configured yet. Add GROQ_API_KEY in Vercel." });

  // Same-origin check. This helps prevent cross-site browser calls, but is not authentication.
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin && host) {
    try {
      if (new URL(origin).host !== host) return res.status(403).json({ error: "Forbidden origin" });
    } catch (_) {
      return res.status(403).json({ error: "Invalid origin" });
    }
  }

  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  const now = Date.now();
  const entry = hits.get(ip) || { start: now, count: 0 };
  if (now - entry.start >= WINDOW_MS) { entry.start = now; entry.count = 0; }
  entry.count += 1;
  hits.set(ip, entry);
  if (entry.count > MAX_REQUESTS) {
    res.setHeader("Retry-After", "60");
    return res.status(429).json({ error: "Too many requests. Please wait a minute." });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (_) { body = null; }
  }
  if (!body || typeof body !== "object") return res.status(400).json({ error: "Invalid request body" });
  const messages = Array.isArray(body.messages) ? body.messages : null;
  if (!messages || messages.length < 1 || messages.length > 16) {
    return res.status(400).json({ error: "Send between 1 and 16 messages." });
  }
  const clean = [];
  for (const m of messages) {
    if (!m || !["system", "user", "assistant"].includes(m.role) || typeof m.content !== "string") {
      return res.status(400).json({ error: "Invalid message format." });
    }
    clean.push({ role: m.role, content: m.content.slice(0, 24000) });
  }
  if (JSON.stringify(clean).length > 60_000) {
    return res.status(413).json({ error: "Request is too large." });
  }

  try {
    const upstream = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`
      },
      body: JSON.stringify({
        model: MODEL,
        messages: clean,
        temperature: 0.2,
        max_tokens: Math.min(3500, Math.max(200, Number(body.max_tokens) || 1000)),
        ...(body.json === true ? { response_format: { type: "json_object" } } : {})
      })
    });

    if (!upstream.ok) {
      if (upstream.status === 429) return res.status(429).json({ error: "Groq rate limit reached. Try again shortly." });
      return res.status(502).json({ error: "The AI provider returned an error. Check your Groq account and model." });
    }
    const result = await upstream.json();
    const content = result?.choices?.[0]?.message?.content;
    if (typeof content !== "string") return res.status(502).json({ error: "Unexpected response from AI provider." });
    return res.status(200).json({ content });
  } catch (_) {
    return res.status(502).json({ error: "Could not connect to the AI provider." });
  }
};
