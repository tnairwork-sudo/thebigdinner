var test = require("node:test");
var assert = require("node:assert/strict");
var fs = require("fs");
var path = require("path");
var api = require("../api/t");

function sample(extra) {
  var event = {
    event: "page_view",
    t: Date.now(),
    path: "/info",
    sid: "ab12cd34ef567890",
    ref: "l.instagram.com",
    utm_source: "ig",
    utm_medium: "social",
    utm_campaign: "dec",
    utm_content: "reel",
    has_fbclid: true,
    landing: "/info",
    city: "delhi",
    viewport: "mobile",
    inapp: "instagram"
  };
  var key;
  for (key in extra) event[key] = extra[key];
  return event;
}

test("keeps an allowlisted page view and drops contact fields", function () {
  var batch = api.sanitizeBatch({
    v: 1,
    events: [sample({
      name: "A Guest",
      email: "guest@example.com",
      phone: "+919876543210",
      fbclid: "should-not-survive"
    })]
  });
  assert.equal(batch.events.length, 1);
  var event = batch.events[0];
  assert.equal(event.event, "page_view");
  assert.equal(event.city, "delhi");
  assert.equal(event.has_fbclid, true);
  assert.equal(event.inapp, "instagram");
  assert.equal(Object.prototype.hasOwnProperty.call(event, "name"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(event, "email"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(event, "phone"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(event, "fbclid"), false);
  assert.equal(JSON.stringify(event).indexOf("guest@example.com"), -1);
  assert.equal(JSON.stringify(event).indexOf("9876543210"), -1);
});

test("drops emails, phone-like utms, unknown events, and query strings", function () {
  var batch = api.sanitizeBatch({
    events: [
      sample({ utm_source: "guest@example.com", ref: "not a host" }),
      sample({ event: "identify", email: "a@b.co" }),
      sample({
        event: "video_quartile",
        video: "featureFilm",
        src: "/assets/film/tbd-film.mp4?token=secret",
        quartile: 25
      }),
      sample({
        event: "video_quartile",
        video: "featureFilm",
        src: "/assets/film/tbd-film.mp4",
        quartile: 25
      }),
      sample({ event: "scroll_depth", depth: 10 }),
      sample({ event: "section_dwell", section: "Room", ms: 200 }),
      sample({ event: "section_dwell", section: "Room", ms: 800 })
    ]
  });
  assert.equal(batch.events.length, 4);
  assert.equal(batch.events[0].utm_source, "");
  assert.equal(batch.events[0].ref, "");
  assert.equal(batch.events[1].src, "");
  assert.equal(batch.events[1].video, "featureFilm");
  assert.equal(JSON.stringify(batch.events[1]).indexOf("secret"), -1);
  assert.equal(batch.events[2].event, "video_quartile");
  assert.equal(batch.events[2].src, "/assets/film/tbd-film.mp4");
  assert.equal(batch.events[2].quartile, 25);
  assert.equal(batch.events[3].section, "room");
  assert.equal(batch.events[3].ms, 800);
});

test("sheet url stays empty until configured", function () {
  var previous = process.env.TRACK_SHEET_URL;
  delete process.env.TRACK_SHEET_URL;
  assert.equal(api.sheetUrl(), "");
  process.env.TRACK_SHEET_URL = "http://example.com/exec";
  assert.equal(api.sheetUrl(), "");
  process.env.TRACK_SHEET_URL = "https://script.google.com/macros/s/abc/exec";
  assert.equal(api.sheetUrl(), "https://script.google.com/macros/s/abc/exec");
  if (previous == null) delete process.env.TRACK_SHEET_URL;
  else process.env.TRACK_SHEET_URL = previous;
});

function mockRes() {
  var res = {
    statusCode: 0,
    body: "",
    headers: {},
    setHeader: function (key, value) { this.headers[key] = value; },
    status: function (code) { this.statusCode = code; return this; },
    end: function (body) { this.body = body; return this; }
  };
  return res;
}

test("POST without a sheet acknowledges the batch", async function () {
  delete process.env.TRACK_SHEET_URL;
  var res = mockRes();
  api({
    method: "POST",
    body: { v: 1, events: [sample()] }
  }, res);
  await new Promise(function (resolve) { setImmediate(resolve); });
  assert.equal(res.statusCode, 200);
  assert.deepEqual(JSON.parse(res.body), { ok: true, stored: false, accepted: 1 });
});

test("GET is refused and bad JSON is refused", async function () {
  var res = mockRes();
  api({ method: "GET" }, res);
  assert.equal(res.statusCode, 405);

  var { Readable } = require("stream");
  var req = Readable.from([Buffer.from("{")]);
  req.method = "POST";
  var bad = mockRes();
  api(req, bad);
  await new Promise(function (resolve) { setTimeout(resolve, 30); });
  assert.equal(bad.statusCode, 400);
});

test("every page that loads the pixel also loads the tracker", function () {
  var root = path.join(__dirname, "..");
  var found = 0;
  function walk(dir) {
    fs.readdirSync(dir, { withFileTypes: true }).forEach(function (entry) {
      var full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "test" || entry.name === "node_modules") return;
        walk(full);
        return;
      }
      if (!entry.name.endsWith(".html")) return;
      var html = fs.readFileSync(full, "utf8");
      if (html.indexOf('src="/pixel.js"') === -1) return;
      found += 1;
      assert.ok(html.indexOf("877778778734446") !== -1, full);
      var deferred = html.indexOf('<script src="/track.js" defer></script>') !== -1;
      var blocking = html.indexOf('<script src="/track.js"></script>') !== -1;
      var bounce = /\/(story|tariff)\/index\.html$/.test(full);
      if (bounce) {
        assert.equal(blocking, true, full);
        assert.equal(deferred, false, full);
        assert.ok(html.indexOf("track.js") < html.indexOf("location"), full);
      } else {
        assert.equal(deferred, true, full);
        assert.ok(html.indexOf("track.js") > html.indexOf("pixel.js"), full);
      }
    });
  }
  walk(root);
  assert.ok(found >= 16);
});

test("the browser script sets no cookie and names one endpoint", function () {
  var source = fs.readFileSync(path.join(__dirname, "../track.js"), "utf8");
  assert.equal(source.indexOf("document.cookie"), -1);
  assert.equal(source.indexOf("localStorage"), -1);
  assert.ok(source.indexOf('var ENDPOINT = "/api/t"') !== -1);
  assert.ok(source.length < 24000);
});
