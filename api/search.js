const forward = require("./_proxy.js");
module.exports = (req, res) => req.method === "POST"
  ? forward(req, res, "/api/meeting-points", { post: true })
  : res.status(405).json({ error: "Usa POST." });
