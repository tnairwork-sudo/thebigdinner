/* Headless check for /track.js. Serves the site, stubs third parties, and
   asserts the collector payloads. Run with playwright-core and system Chrome:
   NODE_PATH=/tmp/pw/node_modules node test/behaviour.cjs */
var http = require("http");
var fs = require("fs");
var path = require("path");
var assert = require("assert");
var handler = require("../api/t");

var root = path.join(__dirname, "..");
var tiny = process.env.TBD_TINY_MP4 || "/tmp/tiny.mp4";
var shots = process.env.TBD_SHOTS || "/tmp/tbd-shots";

var TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".mp3": "audio/mpeg",
  ".mp4": "video/mp4",
  ".ico": "image/x-icon"
};

function resolveFile(urlPath) {
  var decoded = decodeURIComponent(urlPath.split("?")[0]);
  if (decoded.indexOf("\0") !== -1) return null;
  var rel = path.normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, "");
  var file = path.join(root, rel);
  if (file !== root && file.indexOf(root + path.sep) !== 0) return null;
  if (decoded === "/") return path.join(root, "index.html");
  var returnCity = decoded.match(/^\/return\/([a-zA-Z]+)$/);
  if (returnCity) return path.join(root, "return", "index.html");
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) return path.join(file, "index.html");
  if (fs.existsSync(file) && fs.statSync(file).isFile()) return file;
  if (fs.existsSync(path.join(file, "index.html"))) return path.join(file, "index.html");
  return null;
}

function adapt(res) {
  if (typeof res.status !== "function") {
    res.status = function (code) {
      res.statusCode = code;
      return res;
    };
  }
  return res;
}

function sendFile(req, res, file) {
  if (file.endsWith(".mp4")) file = tiny;
  var buf = fs.readFileSync(file);
  var type = TYPES[path.extname(file)] || "application/octet-stream";
  var range = req.headers.range;
  if (range && type.indexOf("video/") === 0) {
    var match = /bytes=(\d+)-(\d*)/.exec(range);
    var start = match ? parseInt(match[1], 10) : 0;
    var end = match && match[2] ? parseInt(match[2], 10) : buf.length - 1;
    if (end >= buf.length) end = buf.length - 1;
    if (start > end || start >= buf.length) {
      res.statusCode = 416;
      res.end();
      return;
    }
    res.statusCode = 206;
    res.setHeader("Content-Range", "bytes " + start + "-" + end + "/" + buf.length);
    res.setHeader("Accept-Ranges", "bytes");
    res.setHeader("Content-Length", String(end - start + 1));
    res.setHeader("Content-Type", type);
    res.end(buf.slice(start, end + 1));
    return;
  }
  res.statusCode = 200;
  res.setHeader("Content-Type", type);
  res.setHeader("Content-Length", String(buf.length));
  res.setHeader("Cache-Control", "no-store");
  res.end(buf);
}

function startServer() {
  var server = http.createServer(function (req, res) {
    var urlPath = (req.url || "/").split("?")[0];
    if (urlPath === "/favicon.ico") {
      res.statusCode = 204;
      res.end();
      return;
    }
    if (urlPath === "/_vercel/insights/script.js") {
      res.statusCode = 200;
      res.setHeader("Content-Type", "text/javascript");
      res.end("void 0;");
      return;
    }
    if (urlPath === "/api/t") {
      handler(req, adapt(res));
      return;
    }
    var file = resolveFile(urlPath);
    if (!file) {
      res.statusCode = 404;
      res.end("not found");
      return;
    }
    sendFile(req, res, file);
  });
  return new Promise(function (resolve) {
    server.listen(0, "127.0.0.1", function () {
      resolve({ server: server, port: server.address().port });
    });
  });
}

function waitFor(pred, label, ms) {
  var timeout = ms || 4000;
  var start = Date.now();
  return new Promise(function (resolve, reject) {
    (function poll() {
      var value;
      try { value = pred(); } catch (err) { value = null; }
      if (value) return resolve(value);
      if (Date.now() - start > timeout) {
        return reject(new Error(label || "timed out"));
      }
      setTimeout(poll, 40);
    })();
  });
}

async function arm(context) {
  await context.route("**/*", function (route) {
    var url = route.request().url();
    if (url.indexOf("instagram.com") !== -1) {
      route.fulfill({ status: 200, contentType: "text/html", body: "<!doctype html><title>ig</title>" });
      return;
    }
    if (url.indexOf("facebook.net") !== -1 || url.indexOf("facebook.com") !== -1) {
      route.fulfill({ status: 200, contentType: "application/javascript", body: "void 0;" });
      return;
    }
    if (url.indexOf("fonts.googleapis.com") !== -1 || url.indexOf("fonts.gstatic.com") !== -1) {
      route.fulfill({ status: 200, contentType: "text/css", body: "" });
      return;
    }
    route.continue();
  });
}

function watch(page) {
  var posts = [];
  var statuses = [];
  var errors = [];
  page.on("pageerror", function (err) { errors.push("pageerror: " + err.message); });
  page.on("console", function (msg) {
    if (msg.type() === "error") errors.push("console: " + msg.text());
  });
  page.on("request", function (req) {
    var pathname = "";
    try { pathname = new URL(req.url()).pathname; } catch (err) { return; }
    if (pathname !== "/api/t" || req.method() !== "POST") return;
    var data = {};
    try { data = JSON.parse(req.postData() || "{}"); } catch (err) { data = {}; }
    (data.events || []).forEach(function (event) { posts.push(event); });
  });
  page.on("response", function (res) {
    try {
      if (new URL(res.url()).pathname === "/api/t") statuses.push(res.status());
    } catch (err) {}
  });
  return { posts: posts, statuses: statuses, errors: errors };
}

function names(posts, eventName) {
  return posts.filter(function (event) { return event.event === eventName; });
}

async function hidePage(page) {
  await page.evaluate(function () {
    var state = "hidden";
    function override(proto, key, get) {
      var desc = Object.getOwnPropertyDescriptor(proto, key);
      if (desc && desc.configurable === false) return false;
      Object.defineProperty(proto, key, { configurable: true, get: get });
      return true;
    }
    override(Document.prototype, "visibilityState", function () { return state; });
    override(Document.prototype, "hidden", function () { return state === "hidden"; });
    document.dispatchEvent(new Event("visibilitychange"));
    window.__tbdSetVisibility = function (next) {
      state = next;
      document.dispatchEvent(new Event("visibilitychange"));
    };
  });
}

(async function main() {
  fs.mkdirSync(shots, { recursive: true });
  var started = await startServer();
  var base = "http://127.0.0.1:" + started.port;
  var playwright = require("playwright-core");
  var browser = await playwright.chromium.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"]
  });
  var failures = [];

  async function check(name, fn) {
    try {
      await fn();
      console.log("ok  " + name);
    } catch (err) {
      failures.push(name + ": " + err.message);
      console.error("FAIL " + name + "\n" + (err.stack || err.message));
    }
  }

  await check("listed pages send page_view, keep the pixel, and show nothing new", async function () {
    var context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await arm(context);
    var pages = ["/", "/info", "/evening", "/return", "/story", "/repositories", "/videos.html"];
    var i;
    for (i = 0; i < pages.length; i++) {
      var page = await context.newPage();
      var bag = watch(page);
      var leaving = pages[i] === "/story";
      var response = await page.goto(base + pages[i], {
        waitUntil: leaving ? "commit" : "domcontentloaded",
        timeout: 20000
      });
      assert.equal(response.status(), 200, pages[i]);
      var html = await response.text();
      assert.ok(html.indexOf("877778778734446") !== -1, pages[i]);
      assert.ok(html.indexOf('src="/pixel.js"') !== -1, pages[i]);
      assert.ok(html.indexOf('src="/track.js"') !== -1, pages[i]);
      if (!leaving) {
        assert.equal(await page.locator("#tbd-debug").count(), 0, pages[i]);
        var fbq = await page.evaluate(function () { return typeof window.fbq; });
        assert.equal(fbq, "function", pages[i]);
        await page.evaluate(function () { window.dispatchEvent(new Event("pagehide")); });
      }
      await waitFor(function () {
        return names(bag.posts, "page_view").some(function (event) { return event.path === pages[i]; });
      }, "page_view " + pages[i] + " " + JSON.stringify(bag.posts) + " " + bag.errors.join(" | "));
      var pageErrors = bag.errors.filter(function (line) {
        if (!leaving) return true;
        return line.indexOf("instagram") === -1 && line.indexOf("ERR_UNKNOWN_URL_SCHEME") === -1 && line.indexOf("unsupported protocol") === -1;
      });
      assert.deepEqual(pageErrors, [], pages[i] + " " + pageErrors.join(" | "));
      await page.close();
    }
    await context.close();
  });

  await check("debug inspector is opt-in and normal layout is unchanged", async function () {
    var context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await arm(context);
    var plain = await context.newPage();
    await plain.goto(base + "/info", { waitUntil: "domcontentloaded" });
    assert.equal(await plain.locator("#tbd-debug").count(), 0);
    var plainButton = await plain.locator(".js-open-invite").boundingBox();
    var plainText = await plain.locator(".js-open-invite").evaluate(function (el) {
      return el.textContent.replace(/\s+/g, " ").trim();
    });
    assert.equal(plainText, "Request an Invitation for The Big Dinner.");
    await plain.screenshot({ path: path.join(shots, "info-desktop.png") });
    await plain.setViewportSize({ width: 390, height: 844 });
    await plain.screenshot({ path: path.join(shots, "info-mobile.png") });
    var home = await context.newPage();
    await home.goto(base + "/", { waitUntil: "domcontentloaded" });
    await home.screenshot({ path: path.join(shots, "home-desktop.png") });
    assert.equal(await home.locator("#tbd-debug").count(), 0);
    assert.ok((await home.locator(".js-open-invite").count()) >= 1);
    var homeText = await home.locator(".js-open-invite").first().evaluate(function (el) {
      return el.textContent.replace(/\s+/g, " ").trim();
    });
    assert.equal(homeText, "Request an Invitation");
    await plain.close();
    await home.close();

    var debugPage = await context.newPage();
    var bag = watch(debugPage);
    await debugPage.setViewportSize({ width: 1280, height: 900 });
    await debugPage.goto(base + "/info?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await waitFor(function () { return names(bag.posts, "page_view").length; }, "debug page_view");
    assert.equal(await debugPage.locator("#tbd-debug").count(), 1);
    var pointer = await debugPage.locator("#tbd-debug").evaluate(function (el) {
      return getComputedStyle(el).pointerEvents;
    });
    assert.equal(pointer, "none");
    var debugButton = await debugPage.locator(".js-open-invite").boundingBox();
    assert.equal(plainButton.x, debugButton.x);
    assert.equal(plainButton.y, debugButton.y);
    assert.equal(plainButton.width, debugButton.width);
    await debugPage.screenshot({ path: path.join(shots, "info-debug.png") });
    var overflow = await debugPage.evaluate(function () {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    });
    assert.ok(overflow <= 1, "horizontal overflow " + overflow);
    await debugPage.close();
    await context.close();
  });

  await check("attribution, scroll, dwell, and hidden tabs", async function () {
    var context = await browser.newContext({
      viewport: { width: 1280, height: 520 },
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 250.0.0.0"
    });
    await arm(context);
    var page = await context.newPage();
    var bag = watch(page);
    await page.addInitScript(function () {
      document.addEventListener("DOMContentLoaded", function () {
        var spacer = document.createElement("div");
        spacer.style.height = "5000px";
        document.body.appendChild(spacer);
      });
    });
    await page.goto(base + "/terms?tbd_debug=1&utm_source=ig&utm_medium=social&utm_campaign=dec&utm_content=reel&fbclid=FBCLIDTOKEN99&city=delhi", {
      waitUntil: "domcontentloaded",
      referer: "https://l.instagram.com/reel/abc?user=secret"
    });
    await waitFor(function () { return names(bag.posts, "page_view").length; }, "attr page_view");
    var view = names(bag.posts, "page_view")[0];
    assert.equal(view.path, "/terms");
    assert.equal(view.landing, "/terms");
    assert.equal(view.ref, "l.instagram.com");
    assert.equal(view.utm_source, "ig");
    assert.equal(view.utm_medium, "social");
    assert.equal(view.utm_campaign, "dec");
    assert.equal(view.utm_content, "reel");
    assert.equal(view.has_fbclid, true);
    assert.equal(view.city, "delhi");
    assert.equal(view.viewport, "desktop");
    assert.equal(view.inapp, "instagram");
    assert.equal(JSON.stringify(bag.posts).indexOf("FBCLIDTOKEN99"), -1);
    assert.equal(JSON.stringify(bag.posts).indexOf("secret"), -1);
    assert.ok(/^[a-f0-9]{16}$/.test(view.sid));
    var early100 = names(bag.posts, "scroll_depth").some(function (event) { return event.depth === 100; });
    assert.equal(early100, false);
    var mark = Date.now();
    await page.waitForTimeout(700);
    await hidePage(page);
    var visibleFor = Date.now() - mark;
    await waitFor(function () { return names(bag.posts, "section_dwell").length; }, "section_dwell");
    var dwell = names(bag.posts, "section_dwell")[0];
    assert.equal(dwell.section, "content");
    assert.ok(dwell.ms >= 500, "dwell ms " + dwell.ms);
    assert.ok(dwell.ms < visibleFor + 1500, "dwell inflated " + dwell.ms + " vs " + visibleFor);
    var firstCount = names(bag.posts, "section_dwell").length;
    await page.waitForTimeout(1000);
    assert.equal(names(bag.posts, "section_dwell").length, firstCount);
    await page.evaluate(function () { window.__tbdSetVisibility("visible"); });
    var secondMark = Date.now();
    await page.waitForTimeout(700);
    await page.evaluate(function () { window.__tbdSetVisibility("hidden"); });
    var secondVisible = Date.now() - secondMark;
    await waitFor(function () { return names(bag.posts, "section_dwell").length > firstCount; }, "second dwell");
    var again = names(bag.posts, "section_dwell").slice(firstCount)[0];
    assert.ok(again.ms >= 500, "second dwell " + again.ms);
    assert.ok(again.ms < secondVisible + 800, "hidden time leaked " + again.ms + " vs " + secondVisible);
    await page.evaluate(function () { window.__tbdSetVisibility("visible"); });
    await page.evaluate(function () { window.scrollTo(0, document.documentElement.scrollHeight); });
    await waitFor(function () {
      var depths = names(bag.posts, "scroll_depth").map(function (event) { return event.depth; });
      return [25, 50, 75, 100].every(function (depth) { return depths.indexOf(depth) !== -1; });
    }, "scroll depths " + JSON.stringify(names(bag.posts, "scroll_depth")));
    var depthEvents = names(bag.posts, "scroll_depth");
    [25, 50, 75, 100].forEach(function (depth) {
      assert.equal(depthEvents.filter(function (event) { return event.depth === depth; }).length, 1);
    });
    var sid = view.sid;
    await page.waitForTimeout(1000);
    await page.evaluate(function () { window.__tbdSetVisibility("visible"); });
    await page.goto(base + "/refunds?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await waitFor(function () {
      return names(bag.posts, "page_view").some(function (event) { return event.path === "/refunds"; });
    }, "second page");
    var second = names(bag.posts, "page_view").filter(function (event) { return event.path === "/refunds"; })[0];
    assert.equal(second.sid, sid);
    assert.equal(second.landing, "/terms");
    assert.equal(second.ref, "l.instagram.com");
    assert.equal(second.utm_campaign, "dec");
    assert.equal(second.has_fbclid, true);
    assert.equal(second.city, "delhi");
    var cookies = await context.cookies();
    assert.equal(cookies.length, 0);
    assert.deepEqual(bag.errors, [], bag.errors.join(" | "));
    assert.ok(bag.statuses.every(function (status) { return status === 200; }));
    await context.close();
  });

  await check("in-app labels and mobile viewport", async function () {
    var cases = [
      ["Mozilla/5.0 WhatsApp/2.23.20", "whatsapp", "mobile"],
      ["Mozilla/5.0 LinkedInApp/1.0", "linkedin", "mobile"],
      ["Mozilla/5.0 Chrome/120.0.0.0", "other", "desktop"]
    ];
    var i;
    for (i = 0; i < cases.length; i++) {
      var context = await browser.newContext({
        viewport: cases[i][2] === "mobile" ? { width: 390, height: 844 } : { width: 1280, height: 800 },
        userAgent: cases[i][0]
      });
      await arm(context);
      var page = await context.newPage();
      var bag = watch(page);
      await page.goto(base + "/contact?tbd_debug=1", { waitUntil: "domcontentloaded" });
      await waitFor(function () {
        return names(bag.posts, "page_view").some(function (event) { return event.path === "/contact"; });
      }, cases[i][1] + " " + JSON.stringify(bag.posts) + " " + bag.errors.join(" | "));
      var view = names(bag.posts, "page_view").filter(function (event) { return event.path === "/contact"; })[0];
      assert.equal(view.inapp, cases[i][1]);
      assert.equal(view.viewport, cases[i][2]);
      await context.close();
    }
  });

  await check("video play, unmute, and quartiles fire once", async function () {
    var context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await arm(context);
    var page = await context.newPage();
    var bag = watch(page);
    await page.goto(base + "/info?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await page.evaluate(async function () {
      var video = document.querySelector("video");
      if (video.readyState < 1) {
        await new Promise(function (resolve) {
          video.addEventListener("loadedmetadata", resolve, { once: true });
        });
      }
      video.muted = true;
      await video.play();
      function seek(ratio) {
        return new Promise(function (resolve) {
          function done() {
            video.removeEventListener("seeked", done);
            resolve();
          }
          video.addEventListener("seeked", done);
          var target = video.duration * ratio;
          video.currentTime = target;
        });
      }
      await seek(0.3);
      await seek(0.3);
      await seek(0.55);
      await seek(0.8);
      await seek(0.99);
      video.muted = false;
      video.muted = true;
      video.muted = false;
    });
    await waitFor(function () {
      var marks = names(bag.posts, "video_quartile").map(function (event) { return event.quartile; });
      return names(bag.posts, "video_play").length && names(bag.posts, "video_unmute").length &&
        [25, 50, 75, 100].every(function (mark) { return marks.indexOf(mark) !== -1; });
    }, "video events " + JSON.stringify(bag.posts.map(function (event) { return event.event + (event.quartile || ""); })));
    assert.equal(names(bag.posts, "video_play").length, 1);
    assert.equal(names(bag.posts, "video_unmute").length, 1);
    [25, 50, 75, 100].forEach(function (mark) {
      assert.equal(names(bag.posts, "video_quartile").filter(function (event) { return event.quartile === mark; }).length, 1);
    });
    var play = names(bag.posts, "video_play")[0];
    assert.equal(play.video, "explainer.mp4");
    assert.equal(play.src, "/assets/film/explainer.mp4");
    assert.equal(play.path, "/info");
    assert.deepEqual(bag.errors, [], bag.errors.join(" | "));
    await context.close();
  });

  await check("evening film and invitation funnel", async function () {
    var context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await arm(context);
    var evening = await context.newPage();
    var eveningBag = watch(evening);
    await evening.goto(base + "/evening?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await waitFor(function () { return names(eveningBag.posts, "video_play").length; }, "evening play");
    await evening.click("#filmSound");
    await waitFor(function () { return names(eveningBag.posts, "video_unmute").length; }, "evening unmute");
    var play = names(eveningBag.posts, "video_play")[0];
    assert.equal(play.video, "eveningFilm");
    assert.equal(play.src, "/assets/film/evening.mp4");
    assert.equal(names(eveningBag.posts, "video_unmute").length, 1);
    assert.deepEqual(eveningBag.errors, [], eveningBag.errors.join(" | "));
    await evening.close();

    var page = await context.newPage();
    var bag = watch(page);
    await page.goto(base + "/info?tbd_debug=1&utm_source=ig&utm_medium=social&utm_campaign=dec&utm_content=reel&fbclid=FBCLIDTOKEN99", {
      waitUntil: "domcontentloaded",
      referer: "https://l.instagram.com/x"
    });
    await page.evaluate(function () {
      window.__leads = [];
      var orig = window.fbq;
      window.fbq = function () {
        if (arguments[0] === "track" && arguments[1] === "Lead") window.__leads.push(arguments[2] || null);
        if (typeof orig === "function") return orig.apply(this, arguments);
      };
      document.addEventListener("click", function (event) {
        var link = event.target && event.target.closest ? event.target.closest("#formLink") : null;
        if (link) event.preventDefault();
      }, true);
    });
    await page.click(".js-open-invite");
    await waitFor(function () { return names(bag.posts, "invite_cta_click").length === 1; }, "invite");
    await page.selectOption("#citySelect", "bombay");
    await page.click("#cityContinue");
    await waitFor(function () { return names(bag.posts, "notice_view").length === 1; }, "notice");
    await page.waitForSelector("#formNotice.is-open");
    var ready = false;
    var spins = 0;
    while (!ready && spins < 30) {
      ready = await page.evaluate(function () {
        var input = document.getElementById("noticeRead");
        return !!(input && !input.disabled);
      });
      if (!ready) {
        await page.evaluate(function () {
          var body = document.querySelector(".form-notice-body");
          if (!body) return;
          body.scrollTop = body.scrollHeight;
          body.dispatchEvent(new Event("scroll"));
        });
        await page.waitForTimeout(80);
      }
      spins += 1;
    }
    assert.equal(ready, true);
    await page.waitForTimeout(600);
    await page.locator("#noticeRead").check({ force: true });
    var opensBefore = names(bag.posts, "form_open").length;
    await page.click("#noticeContinue");
    await page.waitForSelector("#formLink");
    assert.equal(names(bag.posts, "form_open").length, opensBefore);
    var href = await page.locator("#formLink").getAttribute("href");
    assert.equal(href, "https://forms.gle/Am7Z96A1Ur1ZHF2X6");
    await page.click("#formLink");
    await waitFor(function () { return names(bag.posts, "form_open").length === 1; }, "form_open");
    var opened = names(bag.posts, "form_open")[0];
    assert.equal(opened.city, "bombay");
    assert.equal(opened.path, "/info");
    assert.ok(opened.notice_ms >= 400, "notice_ms " + opened.notice_ms);
    assert.equal(names(bag.posts, "notice_view").length, 1);
    assert.equal(names(bag.posts, "invite_cta_click")[0].path, "/info");
    var lead = await page.evaluate(function () { return window.__leads; });
    assert.equal(lead.length, 1);
    assert.equal(lead[0].content_name, "Bombay");
    var inspector = await page.locator("#tbd-debug").innerText();
    assert.ok(inspector.indexOf("form_open") !== -1);
    assert.equal(JSON.stringify(bag.posts).indexOf("FBCLIDTOKEN99"), -1);
    assert.deepEqual(bag.errors, [], bag.errors.join(" | "));
    await context.close();
  });

  await check("return city is kept and form fields are not", async function () {
    var context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await arm(context);
    var page = await context.newPage();
    var bag = watch(page);
    await page.goto(base + "/return/delhi?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await waitFor(function () {
      return names(bag.posts, "page_view").some(function (event) { return event.path === "/return/delhi" && event.city === "delhi"; });
    }, "return page_view");
    await page.evaluate(function () { sessionStorage.removeItem("tbd-return"); });
    await page.goto(base + "/return?tbd_debug=1", { waitUntil: "domcontentloaded" });
    await page.evaluate(function () {
      var name = document.getElementById("guestName");
      var phone = document.getElementById("guestPhone");
      name.value = "Jane Secret";
      phone.value = "9876543210";
      name.dispatchEvent(new Event("input", { bubbles: true }));
      phone.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await page.click('button.place[data-city="bombay"]');
    await page.waitForTimeout(1200);
    await page.evaluate(function () { window.dispatchEvent(new Event("pagehide")); });
    await waitFor(function () {
      return bag.posts.some(function (event) { return event.city === "bombay"; });
    }, "city selection");
    var body = JSON.stringify(bag.posts);
    assert.equal(body.indexOf("Jane"), -1);
    assert.equal(body.indexOf("Secret"), -1);
    assert.equal(body.indexOf("9876543210"), -1);
    assert.equal(body.indexOf("@"), -1);
    assert.equal(names(bag.posts, "invite_cta_click").length, 0);
    assert.deepEqual(bag.errors, [], bag.errors.join(" | "));
    await context.close();
  });

  await browser.close();
  started.server.close();
  if (failures.length) {
    console.error("\n" + failures.length + " failed");
    process.exit(1);
  }
  console.log("\nall behaviour checks passed");
})().catch(function (err) {
  console.error(err);
  process.exit(1);
});
