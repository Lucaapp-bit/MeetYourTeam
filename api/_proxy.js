// Forwards to the MidPoint Flights backend, which already holds the flight-provider keys.
const BASE = process.env.MIDPOINT_URL || "https://midpoint-flights.vercel.app";
module.exports = async function forward(req, res, path, { post }) {
  try {
    const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
    const r = await fetch(BASE + path + (post ? "" : qs), {
      method: post ? "POST" : "GET",
      headers: post ? { "content-type": "application/json" } : {},
      body: post ? JSON.stringify(typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {}) : undefined,
      signal: AbortSignal.timeout(58000)
    });
    const text = await r.text();
    res.setHeader("content-type", "application/json");
    if (!post) res.setHeader("Cache-Control", "public, max-age=3600");
    res.status(r.status).send(text);
  } catch (e) {
    res.status(502).json({ error: "Il servizio dei prezzi non risponde. Riprova tra poco." });
  }
};
