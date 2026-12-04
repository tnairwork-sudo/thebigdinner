var logic = require("../lib/return-logic");

function sheetUrl() {
  var url = String(process.env.RETURN_SHEET_URL || "").trim();
  if (/^https:\/\//.test(url)) return url;
  if (/^http:\/\/127\.0\.0\.1(?::\d+)?\//.test(url)) return url;
  return "";
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) {
      resolve(req.body);
      return;
    }
    var chunks = [];
    var size = 0;
    req.on("data", function (chunk) {
      size += chunk.length;
      if (size > 8000) {
        reject(new Error("too-large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", function () {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (err) {
        reject(new Error("bad-json"));
      }
    });
    req.on("error", reject);
  });
}

function fetchWithTimeout(url, options, ms) {
  var controller = typeof AbortController === "function" ? new AbortController() : null;
  var timer = setTimeout(function () {
    if (controller) controller.abort();
  }, ms);
  var opts = {};
  var key;
  for (key in options) opts[key] = options[key];
  if (controller) opts.signal = controller.signal;
  return fetch(url, opts).then(function (res) {
    clearTimeout(timer);
    return res;
  }, function (err) {
    clearTimeout(timer);
    throw err;
  });
}

/* Apps Script accepts the POST, then redirects to the result.
   Following that redirect reads the result. It does not send the row twice. */
function postSheet(url, payload) {
  return fetchWithTimeout(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    redirect: "follow"
  }, 8000).then(function (response) {
    return response.text().then(function (text) {
      var parsed = null;
      try { parsed = JSON.parse(text); } catch (err) { parsed = null; }
      return { ok: !!(response.ok && parsed && parsed.ok === true) };
    });
  });
}

module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).end(JSON.stringify({ ok: false }));
    return;
  }
  readBody(req).then(function (body) {
    var prepared = logic.prepare(body);
    if (!prepared.ok) {
      res.status(400).end(JSON.stringify({ ok: false }));
      return null;
    }
    var url = sheetUrl();
    var payload = {
      timestamp: prepared.row.timestamp,
      city: prepared.row.city,
      dinnerDate: prepared.row.dinnerDate,
      response: prepared.row.response,
      name: prepared.row.name,
      phone: prepared.row.phone
    };
    if (!url) {
      console.error("return: RETURN_SHEET_URL is not set; " + payload.city + " / " + payload.response);
      res.status(200).end(JSON.stringify({ ok: true, stored: false }));
      return null;
    }
    if (process.env.RETURN_SHEET_SECRET) payload.secret = process.env.RETURN_SHEET_SECRET;
    return postSheet(url, payload).then(function (result) {
      if (!result.ok) console.error("return: sheet write failed; " + payload.city + " / " + payload.response);
      res.status(200).end(JSON.stringify({ ok: true, stored: !!result.ok }));
    });
  }).catch(function (err) {
    if (res.headersSent) return;
    var status = 502;
    if (err && err.message === "too-large") status = 413;
    else if (err && err.message === "bad-json") status = 400;
    res.status(status).end(JSON.stringify({ ok: false }));
  });
};

module.exports.postSheet = postSheet;
module.exports.sheetUrl = sheetUrl;
