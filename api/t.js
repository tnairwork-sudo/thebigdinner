/* First-party collector for /track.js.
   Accepts a batch, drops anything that is not on the allowlist, and
   appends rows to TRACK_SHEET_URL when that Apps Script web app is set.
   With no sheet, the batch is acknowledged and not stored. No IP,
   cookie, name, phone, or email is written. */

var EVENTS = {
  page_view: 1,
  video_play: 1,
  video_unmute: 1,
  video_quartile: 1,
  scroll_depth: 1,
  section_dwell: 1,
  invite_cta_click: 1,
  notice_view: 1,
  form_open: 1
};

var CITIES = {
  delhi: 1,
  bombay: 1,
  london: 1,
  bengaluru: 1,
  hyderabad: 1,
  pune: 1,
  dubai: 1,
  gurgaon: 1,
  bangalore: 1
};

var MARKS = { 25: 1, 50: 1, 75: 1, 100: 1 };
var INAPP = { instagram: 1, whatsapp: 1, linkedin: 1, other: 1 };
var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];

function sheetUrl() {
  var url = String(process.env.TRACK_SHEET_URL || "").trim();
  if (/^https:\/\//.test(url)) return url;
  if (/^http:\/\/127\.0\.0\.1(?::\d+)?\//.test(url)) return url;
  return "";
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    if (Buffer.isBuffer(req.body)) {
      try { resolve(JSON.parse(req.body.toString("utf8") || "{}")); }
      catch (err) { reject(new Error("bad-json")); }
      return;
    }
    if (typeof req.body === "string") {
      try { resolve(JSON.parse(req.body || "{}")); }
      catch (err) { reject(new Error("bad-json")); }
      return;
    }
    if (req.body && typeof req.body === "object") {
      resolve(req.body);
      return;
    }
    var chunks = [];
    var size = 0;
    req.on("data", function (chunk) {
      size += chunk.length;
      if (size > 32000) {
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
      try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8"))); }
      catch (err) { reject(new Error("bad-json")); }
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

function blankIfSensitive(text) {
  if (!text) return "";
  if (text.indexOf("@") !== -1) return "";
  if (/\d{7,}/.test(text.replace(/[\s-]/g, ""))) return "";
  return text;
}

function clip(value, max) {
  var text = String(value == null ? "" : value).replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  text = blankIfSensitive(text);
  if (!text) return "";
  return text.slice(0, max);
}

function cleanPath(value) {
  var text = String(value == null ? "" : value).trim();
  if (!text || text.charAt(0) !== "/") return "";
  if (text.indexOf("?") !== -1 || text.indexOf("#") !== -1 || text.indexOf("@") !== -1) return "";
  if (!/^\/[A-Za-z0-9/_\-.]*$/.test(text)) return "";
  return text.slice(0, 180);
}

function cleanHost(value) {
  var text = String(value == null ? "" : value).trim().toLowerCase();
  if (!text || text.indexOf("@") !== -1) return "";
  if (!/^[a-z0-9.-]{1,120}$/.test(text)) return "";
  return text;
}

function cleanSid(value) {
  var text = String(value || "");
  return /^[a-f0-9]{16}$/.test(text) ? text : "";
}

function cleanCity(value) {
  var text = String(value || "").trim().toLowerCase();
  return CITIES[text] ? text : "";
}

function cleanMark(value) {
  var n = Number(value);
  return MARKS[n] ? n : 0;
}

function cleanMs(value) {
  var n = Number(value);
  if (!isFinite(n) || n < 0) return 0;
  n = Math.round(n);
  if (n > 21600000) n = 21600000;
  return n;
}

function sanitizeEvent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  var name = String(raw.event || "");
  if (!EVENTS[name]) return null;
  var event = {
    event: name,
    t: 0,
    path: cleanPath(raw.path) || "/",
    sid: cleanSid(raw.sid),
    ref: cleanHost(raw.ref),
    utm_source: "",
    utm_medium: "",
    utm_campaign: "",
    utm_content: "",
    has_fbclid: raw.has_fbclid === true,
    landing: cleanPath(raw.landing) || "/",
    city: cleanCity(raw.city),
    viewport: raw.viewport === "mobile" ? "mobile" : "desktop",
    inapp: INAPP[raw.inapp] ? raw.inapp : "other"
  };
  var clock = Number(raw.t);
  var now = Date.now();
  if (isFinite(clock) && clock > 1577836800000 && clock < now + 86400000) event.t = Math.round(clock);
  else event.t = now;
  var i;
  for (i = 0; i < UTM_KEYS.length; i++) event[UTM_KEYS[i]] = clip(raw[UTM_KEYS[i]], 80);

  if (name === "video_play" || name === "video_unmute" || name === "video_quartile") {
    event.video = clip(raw.video, 80).replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80);
    event.src = cleanPath(raw.src);
    if (!event.video && !event.src) return null;
    if (name === "video_quartile") {
      event.quartile = cleanMark(raw.quartile);
      if (!event.quartile) return null;
    }
  } else if (name === "scroll_depth") {
    event.depth = cleanMark(raw.depth);
    if (!event.depth) return null;
  } else if (name === "section_dwell") {
    event.section = clip(raw.section, 40).toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 40);
    event.ms = cleanMs(raw.ms);
    if (!event.section || event.ms < 500) return null;
  } else if (name === "form_open") {
    event.notice_ms = cleanMs(raw.notice_ms);
  }
  return event;
}

function sanitizeBatch(body) {
  var data = body && typeof body === "object" ? body : {};
  var list = Array.isArray(data.events) ? data.events : [];
  var events = [];
  var i;
  for (i = 0; i < list.length && events.length < 20; i++) {
    var event = sanitizeEvent(list[i]);
    if (event) events.push(event);
  }
  return { v: 1, events: events };
}

function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    res.status(405).end(JSON.stringify({ ok: false }));
    return;
  }
  readBody(req).then(function (body) {
    var batch = sanitizeBatch(body);
    if (!batch.events.length) {
      res.status(200).end(JSON.stringify({ ok: true, stored: false, accepted: 0 }));
      return null;
    }
    var url = sheetUrl();
    if (!url) {
      res.status(200).end(JSON.stringify({ ok: true, stored: false, accepted: batch.events.length }));
      return null;
    }
    var payload = { events: batch.events };
    if (process.env.TRACK_SHEET_SECRET) payload.secret = process.env.TRACK_SHEET_SECRET;
    return postSheet(url, payload).then(function (result) {
      if (!result.ok) console.error("track: sheet write failed");
      res.status(200).end(JSON.stringify({ ok: true, stored: !!result.ok, accepted: batch.events.length }));
    });
  }).catch(function (err) {
    if (res.headersSent) return;
    if (err && (err.message === "too-large" || err.message === "bad-json")) {
      var status = err.message === "too-large" ? 413 : 400;
      res.status(status).end(JSON.stringify({ ok: false }));
      return;
    }
    console.error("track: failed");
    res.status(200).end(JSON.stringify({ ok: true, stored: false, accepted: 0 }));
  });
}

module.exports = handler;
module.exports.sanitizeBatch = sanitizeBatch;
module.exports.sheetUrl = sheetUrl;
module.exports.postSheet = postSheet;
