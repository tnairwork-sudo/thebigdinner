/* First-party behaviour for thebigdinner.in.
   No cookies, no third-party scripts, no names, phones, emails, or form inputs.
   ENDPOINT is the only collector setting. "" sends nothing. */
(function () {
  var ENDPOINT = "/api/t";
  var SID_KEY = "tbd_sid";
  var LAND_KEY = "tbd_land";
  var ATTR_KEY = "tbd_attr";
  var CITY_KEY = "tbd_city";
  var CITIES = {
    delhi: 1, bombay: 1, london: 1, bengaluru: 1, hyderabad: 1,
    pune: 1, dubai: 1, gurgaon: 1, bangalore: 1
  };
  var UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content"];
  var MIN_DWELL = 500;
  var MAX_MS = 21600000;

  var debug = false;
  var debugBox = null;
  var debugLines = [];
  var queue = [];
  var flushTimer = 0;
  var sid = "";
  var landing = "/";
  var city = "";
  var attr = {};
  var sections = [];
  var depths = { 25: 0, 50: 0, 75: 0, 100: 0 };
  var noticeAccum = 0;
  var noticeAt = 0;
  var noticeIsOpen = false;
  var booted = false;

  function safe(fn) {
    try { fn(); } catch (err) {}
  }

  function storageGet(key) {
    try { return sessionStorage.getItem(key); } catch (err) { return null; }
  }

  function storageSet(key, value) {
    try { sessionStorage.setItem(key, value); } catch (err) {}
  }

  function hexByte(n) {
    var text = n.toString(16);
    return text.length < 2 ? "0" + text : text;
  }

  function makeSid() {
    var out = "";
    var i;
    if (window.crypto && crypto.getRandomValues) {
      var bytes = new Uint8Array(8);
      crypto.getRandomValues(bytes);
      for (i = 0; i < bytes.length; i++) out += hexByte(bytes[i]);
      return out;
    }
    for (i = 0; i < 8; i++) out += hexByte(Math.floor(Math.random() * 256));
    return out;
  }

  function loadSid() {
    var existing = storageGet(SID_KEY) || "";
    if (/^[a-f0-9]{16}$/.test(existing)) return existing;
    var next = makeSid();
    storageSet(SID_KEY, next);
    return next;
  }

  function pagePath() {
    var path = location.pathname || "/";
    if (path.charAt(0) !== "/") path = "/" + path;
    return path.slice(0, 120);
  }

  function slug(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);
  }

  function cleanUtm(value) {
    var text = String(value || "").replace(/[\u0000-\u001F\u007F]/g, "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 80) return "";
    if (text.indexOf("@") !== -1) return "";
    if (/\d{7,}/.test(text.replace(/\s+/g, ""))) return "";
    return text;
  }

  function knownCity(value) {
    var key = String(value || "").trim().toLowerCase();
    return CITIES[key] ? key : "";
  }

  function setCity(value) {
    var next = knownCity(value);
    if (!next) return "";
    city = next;
    storageSet(CITY_KEY, next);
    return next;
  }

  function cityFromLocation() {
    var params;
    try { params = new URLSearchParams(location.search); } catch (err) { params = null; }
    var fromQuery = params ? knownCity(params.get("city")) : "";
    if (fromQuery) return fromQuery;
    var match = (location.pathname || "").match(/\/return\/([a-z]+)/i);
    if (match) return knownCity(match[1]);
    return "";
  }

  function refHost(url) {
    if (!url) return "";
    try {
      var host = new URL(url).hostname.toLowerCase();
      if (!/^[a-z0-9.-]{1,120}$/.test(host)) return "";
      return host;
    } catch (err) {
      return "";
    }
  }

  function inApp() {
    var ua = navigator.userAgent || "";
    if (/Instagram/i.test(ua)) return "instagram";
    if (/WhatsApp/i.test(ua)) return "whatsapp";
    if (/LinkedIn/i.test(ua)) return "linkedin";
    return "other";
  }

  function viewport() {
    try {
      if (window.matchMedia && window.matchMedia("(max-width: 759px)").matches) return "mobile";
    } catch (err) {}
    return "desktop";
  }

  function loadAttr() {
    var data = null;
    try { data = JSON.parse(storageGet(ATTR_KEY) || "null"); } catch (err) { data = null; }
    var next = { ref: "", has_fbclid: false };
    var i;
    for (i = 0; i < UTM_KEYS.length; i++) next[UTM_KEYS[i]] = "";
    if (!data || typeof data !== "object") return next;
    next.ref = refHost("https://" + String(data.ref || ""));
    next.has_fbclid = data.has_fbclid === true;
    for (i = 0; i < UTM_KEYS.length; i++) next[UTM_KEYS[i]] = cleanUtm(data[UTM_KEYS[i]]);
    return next;
  }

  function saveAttr() {
    storageSet(ATTR_KEY, JSON.stringify(attr));
  }

  function captureAttr() {
    attr = loadAttr();
    var params;
    try { params = new URLSearchParams(location.search); } catch (err) { params = null; }
    var i;
    var sawUtm = false;
    if (params) {
      for (i = 0; i < UTM_KEYS.length; i++) {
        var incoming = cleanUtm(params.get(UTM_KEYS[i]));
        if (!incoming) continue;
        attr[UTM_KEYS[i]] = incoming;
        sawUtm = true;
      }
      if (params.has("fbclid")) attr.has_fbclid = true;
    }
    if (!sawUtm && window.tbdReadUtms) {
      var stored = null;
      try { stored = window.tbdReadUtms(); } catch (err) { stored = null; }
      if (stored) {
        for (i = 0; i < UTM_KEYS.length; i++) {
          if (attr[UTM_KEYS[i]]) continue;
          var bridged = cleanUtm(stored[UTM_KEYS[i]]);
          if (bridged) attr[UTM_KEYS[i]] = bridged;
        }
      }
    }
    if (!attr.ref) {
      var host = refHost(document.referrer);
      var here = (location.hostname || "").toLowerCase();
      if (host && host !== here && host !== "www." + here && ("www." + host) !== here) attr.ref = host;
    }
    saveAttr();
    var located = cityFromLocation();
    if (located) setCity(located);
    else city = knownCity(storageGet(CITY_KEY));
    var land = storageGet(LAND_KEY);
    if (land && land.charAt(0) === "/") landing = land.slice(0, 120);
    else {
      landing = pagePath();
      storageSet(LAND_KEY, landing);
    }
  }

  function base() {
    return {
      t: Date.now(),
      path: pagePath(),
      sid: sid,
      ref: attr.ref || "",
      utm_source: attr.utm_source || "",
      utm_medium: attr.utm_medium || "",
      utm_campaign: attr.utm_campaign || "",
      utm_content: attr.utm_content || "",
      has_fbclid: attr.has_fbclid === true,
      landing: landing,
      city: city || "",
      viewport: viewport(),
      inapp: inApp()
    };
  }

  function paint(event) {
    if (!debug) return;
    var extra = "";
    if (event.event === "page_view") extra = " " + event.path;
    else if (event.event === "video_play" || event.event === "video_unmute") extra = " " + (event.video || "");
    else if (event.event === "video_quartile") extra = " " + (event.video || "") + " " + event.quartile;
    else if (event.event === "scroll_depth") extra = " " + event.depth;
    else if (event.event === "section_dwell") extra = " " + event.section + " " + event.ms + "ms";
    else if (event.event === "invite_cta_click" || event.event === "notice_view") extra = " " + (event.city || "-");
    else if (event.event === "form_open") extra = " " + (event.city || "-") + " " + event.notice_ms + "ms";
    debugLines.push(event.event + extra);
    if (debugLines.length > 8) debugLines.shift();
    if (debugBox) debugBox.textContent = debugLines.join("\n");
  }

  function emit(name, fields) {
    var event = base();
    event.event = name;
    if (fields) {
      var key;
      for (key in fields) {
        if (Object.prototype.hasOwnProperty.call(fields, key)) event[key] = fields[key];
      }
    }
    if (fields && Object.prototype.hasOwnProperty.call(fields, "city")) event.city = fields.city || "";
    queue.push(event);
    paint(event);
    if (!ENDPOINT) return;
    if (debug || queue.length >= 10) flush();
    else if (!flushTimer) flushTimer = window.setTimeout(flush, 8000);
  }

  function flush() {
    if (flushTimer) {
      window.clearTimeout(flushTimer);
      flushTimer = 0;
    }
    if (!ENDPOINT || !queue.length) return;
    var batch = queue.slice(0, 20);
    queue = queue.slice(batch.length);
    var body = "";
    try { body = JSON.stringify({ v: 1, events: batch }); } catch (err) { return; }
    var sent = false;
    try {
      if (navigator.sendBeacon) {
        sent = navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain;charset=UTF-8" }));
      }
    } catch (err) { sent = false; }
    if (!sent) {
      try {
        fetch(ENDPOINT, {
          method: "POST",
          body: body,
          headers: { "Content-Type": "text/plain;charset=UTF-8" },
          keepalive: true,
          credentials: "omit",
          mode: "same-origin"
        }).catch(function () {});
      } catch (err) {}
    }
    if (queue.length) flush();
  }

  function element(node) {
    if (!node) return null;
    if (node.nodeType === 1) return node;
    return node.parentElement || null;
  }

  function cityFrom(el) {
    var slugValue = "";
    if (el && el.getAttribute) slugValue = el.getAttribute("data-city") || "";
    if (!slugValue && el && el.closest) {
      var card = el.closest("[data-city]");
      if (card) slugValue = card.getAttribute("data-city") || "";
    }
    if (!slugValue) {
      var select = document.getElementById("citySelect");
      if (select && select.value) slugValue = select.value;
    }
    var known = knownCity(slugValue);
    if (known) return setCity(known);
    return city || "";
  }

  function isGoogleForm(url) {
    if (!url || url === "#") return false;
    try {
      var parsed = new URL(url, location.href);
      var host = parsed.hostname;
      if (host === "forms.gle" || host === "www.forms.gle") return true;
      if (host === "docs.google.com" || host === "www.docs.google.com" || host === "forms.google.com") {
        return parsed.pathname.indexOf("/forms/") === 0;
      }
    } catch (err) {}
    return false;
  }

  function noticePause() {
    if (!noticeAt) return;
    noticeAccum += Date.now() - noticeAt;
    if (noticeAccum > MAX_MS) noticeAccum = MAX_MS;
    noticeAt = 0;
  }

  function noticeStart() {
    if (document.visibilityState === "hidden") return;
    if (!noticeAt) noticeAt = Date.now();
  }

  function noticeReset() {
    noticeAccum = 0;
    noticeAt = 0;
  }

  function takeNoticeMs() {
    noticePause();
    var ms = Math.max(0, Math.round(noticeAccum));
    noticeReset();
    return ms;
  }

  function onClick(event) {
    if (typeof event.button === "number" && event.button !== 0) return;
    var node = element(event.target);
    if (!node || !node.closest) return;
    var invite = node.closest(".js-open-invite, .city-card-invite, .invite-links a");
    if (invite) {
      noticeReset();
      emit("invite_cta_click", { city: cityFrom(invite) });
    }
    var link = node.closest("a[href]");
    if (link && isGoogleForm(link.getAttribute("href")) && !link.closest(".invite-links")) {
      emit("form_open", { city: cityFrom(link), notice_ms: takeNoticeMs() });
      return;
    }
    if (node.closest("#noticeContinue")) {
      var step = document.getElementById("noticeStep");
      var read = document.getElementById("noticeRead");
      var button = document.getElementById("noticeContinue");
      if (button && !button.disabled && read && read.checked && step && step.hidden) {
        emit("form_open", { city: cityFrom(button), notice_ms: takeNoticeMs() });
      }
    }
    var place = node.closest("a[data-city], button[data-city]");
    if (place) setCity(place.getAttribute("data-city"));
  }

  function onChange(event) {
    var target = element(event.target);
    if (target && target.id === "citySelect") setCity(target.value);
  }

  function syncNotice() {
    var notice = document.getElementById("formNotice");
    if (!notice) return;
    var shown = notice.classList.contains("is-open") && !notice.hidden;
    if (shown && !noticeIsOpen) {
      noticeIsOpen = true;
      noticeStart();
      emit("notice_view", { city: city || "" });
    } else if (!shown && noticeIsOpen) {
      noticeIsOpen = false;
      noticePause();
    }
  }

  function watchNotice() {
    var notice = document.getElementById("formNotice");
    if (!notice || typeof MutationObserver !== "function") return;
    new MutationObserver(function () { safe(syncNotice); }).observe(notice, {
      attributes: true,
      attributeFilter: ["class", "hidden"]
    });
    syncNotice();
  }

  function videoPath(video) {
    var source = video.querySelector ? video.querySelector("source") : null;
    var raw = (source && source.getAttribute("src")) || video.getAttribute("src") || video.currentSrc || "";
    try {
      return new URL(raw, location.href).pathname.slice(0, 180);
    } catch (err) {
      return "";
    }
  }

  function videoName(video) {
    if (video.id) return String(video.id).slice(0, 80);
    var path = videoPath(video);
    var parts = path.split("/");
    return (parts[parts.length - 1] || "video").slice(0, 80);
  }

  function videoState(video) {
    if (!video.__tbd) video.__tbd = { played: 0, unmuted: 0, q: {} };
    return video.__tbd;
  }

  function videoFields(video) {
    return { video: videoName(video), src: videoPath(video) };
  }

  function onPlay(video) {
    var state = videoState(video);
    if (!state.played) {
      state.played = 1;
      emit("video_play", videoFields(video));
    }
    if (!video.muted && video.volume > 0 && !state.unmuted) {
      state.unmuted = 1;
      emit("video_unmute", videoFields(video));
    }
  }

  function onVolume(video) {
    var state = videoState(video);
    if (video.muted || video.volume <= 0 || state.unmuted) return;
    state.unmuted = 1;
    emit("video_unmute", videoFields(video));
  }

  function onQuartile(video, ended) {
    var state = videoState(video);
    var duration = video.duration;
    if (!ended && (!duration || !isFinite(duration))) return;
    var ratio = ended ? 1 : video.currentTime / duration;
    var marks = [25, 50, 75, 100];
    var gates = [0.25, 0.5, 0.75, 0.97];
    var i;
    for (i = 0; i < marks.length; i++) {
      if (state.q[marks[i]]) continue;
      if (ratio + 1e-6 < gates[i]) continue;
      state.q[marks[i]] = 1;
      var fields = videoFields(video);
      fields.quartile = marks[i];
      emit("video_quartile", fields);
    }
  }

  function bindVideo(video) {
    if (!video || video.__tbdBound || video.nodeName !== "VIDEO") return;
    video.__tbdBound = 1;
    video.addEventListener("play", function () { safe(function () { onPlay(video); }); });
    video.addEventListener("volumechange", function () { safe(function () { onVolume(video); }); });
    video.addEventListener("timeupdate", function () { safe(function () { onQuartile(video, false); }); });
    video.addEventListener("seeked", function () { safe(function () { onQuartile(video, false); }); });
    video.addEventListener("ended", function () { safe(function () { onQuartile(video, true); }); });
  }

  function scanVideos(root) {
    if (!root) return;
    if (root.nodeName === "VIDEO") bindVideo(root);
    if (!root.querySelectorAll) return;
    var list = root.querySelectorAll("video");
    var i;
    for (i = 0; i < list.length; i++) bindVideo(list[i]);
  }

  function watchVideos() {
    scanVideos(document);
    if (typeof MutationObserver !== "function") return;
    new MutationObserver(function (records) {
      var i;
      var j;
      for (i = 0; i < records.length; i++) {
        var added = records[i].addedNodes;
        for (j = 0; j < added.length; j++) safe(function () { scanVideos(added[j]); });
      }
    }).observe(document.documentElement, { childList: true, subtree: true });
  }

  function depthRatio() {
    var doc = document.documentElement;
    var body = document.body;
    var height = Math.max(doc.scrollHeight, body ? body.scrollHeight : 0, doc.offsetHeight);
    var view = window.innerHeight || doc.clientHeight || 0;
    var top = window.scrollY || doc.scrollTop || 0;
    if (height <= view + 2) return 1;
    return (top + view) / height;
  }

  function onScroll() {
    var ratio = depthRatio();
    var marks = [25, 50, 75, 100];
    var i;
    for (i = 0; i < marks.length; i++) {
      var mark = marks[i];
      if (depths[mark]) continue;
      var gate = mark === 100 ? 0.99 : mark / 100;
      if (ratio + 1e-6 < gate) continue;
      depths[mark] = 1;
      emit("scroll_depth", { depth: mark });
    }
  }

  function sectionName(el, index) {
    var raw = el.getAttribute("data-mark") || el.getAttribute("data-screen") || el.id || el.getAttribute("data-city") || el.getAttribute("aria-label") || "";
    return slug(raw) || ("section-" + index);
  }

  function entryActive(entry) {
    if (!entry.isIntersecting) return false;
    var vh = window.innerHeight || 1;
    if (entry.intersectionRect && entry.intersectionRect.height >= vh * 0.4) return true;
    return entry.intersectionRatio >= 0.5;
  }

  function settleDwell() {
    var now = Date.now();
    var i;
    for (i = 0; i < sections.length; i++) {
      var item = sections[i];
      if (!item.since) continue;
      var ms = now - item.since;
      item.since = 0;
      if (ms > MAX_MS) ms = MAX_MS;
      if (ms >= MIN_DWELL) emit("section_dwell", { section: item.name, ms: Math.round(ms) });
    }
  }

  function resumeDwell() {
    if (document.visibilityState === "hidden") return;
    var now = Date.now();
    var i;
    for (i = 0; i < sections.length; i++) {
      if (sections[i].hit && !sections[i].since) sections[i].since = now;
    }
  }

  function watchSections() {
    var nodes = [];
    var seen = [];
    function add(el) {
      if (!el || el.nodeType !== 1) return;
      if (seen.indexOf(el) !== -1) return;
      seen.push(el);
      nodes.push(el);
    }
    var marked = document.querySelectorAll("[data-mark]");
    var i;
    for (i = 0; i < marked.length; i++) add(marked[i]);
    var blocks = document.querySelectorAll("main section, #content section");
    for (i = 0; i < blocks.length; i++) add(blocks[i]);
    if (!nodes.length) add(document.querySelector("main") || document.getElementById("content"));
    if (!nodes.length || typeof IntersectionObserver !== "function") return;
    for (i = 0; i < nodes.length; i++) {
      var item = { el: nodes[i], name: sectionName(nodes[i], i + 1), hit: false, since: 0 };
      nodes[i].__tbdSection = item;
      sections.push(item);
    }
    var observer = new IntersectionObserver(function (entries) {
      var now = Date.now();
      var visibleDoc = document.visibilityState !== "hidden";
      var n;
      for (n = 0; n < entries.length; n++) {
        var entry = entries[n];
        var section = entry.target.__tbdSection;
        if (!section) continue;
        var on = visibleDoc && entryActive(entry);
        if (on && !section.hit) {
          section.hit = true;
          section.since = now;
        } else if (!on && section.hit) {
          section.hit = false;
          if (section.since) {
            var ms = now - section.since;
            section.since = 0;
            if (ms > MAX_MS) ms = MAX_MS;
            if (ms >= MIN_DWELL) emit("section_dwell", { section: section.name, ms: Math.round(ms) });
          }
        }
      }
    }, { threshold: [0, 0.25, 0.5, 0.75, 1] });
    for (i = 0; i < nodes.length; i++) observer.observe(nodes[i]);
  }

  function onHide() {
    settleDwell();
    noticePause();
    flush();
  }

  function onVisibility() {
    if (document.visibilityState === "hidden") onHide();
    else {
      resumeDwell();
      if (noticeIsOpen) noticeStart();
    }
  }

  function mountDebug() {
    if (!document.body) return;
    var css = document.createElement("style");
    css.textContent = "#tbd-debug{position:fixed;top:8px;right:8px;z-index:200;width:min(220px,46vw);max-height:28vh;overflow:hidden;margin:0;padding:6px 8px;background:rgba(16,44,31,.9);color:#F7F2E8;font:11px/1.35 ui-monospace,Menlo,Consolas,monospace;border:1px solid rgba(247,242,232,.35);pointer-events:none;white-space:pre-wrap;word-break:break-word}";
    document.head.appendChild(css);
    debugBox = document.createElement("pre");
    debugBox.id = "tbd-debug";
    debugBox.setAttribute("aria-hidden", "true");
    document.body.appendChild(debugBox);
    debugBox.textContent = debugLines.join("\n");
  }

  function bindPage() {
    if (debug && document.body) mountDebug();
    watchVideos();
    watchSections();
    watchNotice();
    document.addEventListener("click", function (event) { safe(function () { onClick(event); }); }, true);
    document.addEventListener("change", function (event) { safe(function () { onChange(event); }); }, true);
    document.addEventListener("visibilitychange", function () { safe(onVisibility); });
    window.addEventListener("pagehide", function () { safe(onHide); });
    var scrollQueued = 0;
    function queueScroll() {
      if (scrollQueued) return;
      scrollQueued = window.requestAnimationFrame(function () {
        scrollQueued = 0;
        safe(onScroll);
      });
    }
    window.addEventListener("scroll", queueScroll, { passive: true });
    window.addEventListener("resize", queueScroll);
    window.requestAnimationFrame(function () { window.requestAnimationFrame(function () { safe(onScroll); }); });
  }

  function boot() {
    if (booted) return;
    booted = true;
    try {
      debug = new URLSearchParams(location.search).get("tbd_debug") === "1";
    } catch (err) { debug = false; }
    sid = loadSid();
    captureAttr();
    emit("page_view", {});
    flush();
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { safe(bindPage); });
    } else {
      bindPage();
    }
  }

  safe(boot);
})();
