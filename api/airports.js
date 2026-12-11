const forward = require("./_proxy.js");
module.exports = (req, res) => forward(req, res, "/api/airports", { post: false });
