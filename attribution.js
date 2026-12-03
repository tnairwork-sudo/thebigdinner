(function () {
  var store = "tbd_utm";
  var leadStore = "tbd_lead_event";

  function allowed(key) {
    return key === "fbclid" || key.indexOf("utm_") === 0;
  }

  function sharedHost() {
    var host = location.hostname;
    return host === "thebigdinner.in" || host === "www.thebigdinner.in";
  }

  function cleanSet(data) {
    if (!data || typeof data !== "object" || Array.isArray(data)) return null;
    var next = {};
    var any = false;
    Object.keys(data).forEach(function (key) {
      if (!allowed(key)) return;
      var value = data[key];
      if (typeof value !== "string") return;
      value = value.trim();
      if (!value) return;
      next[key] = value.slice(0, 255);
      any = true;
    });
    return any ? next : null;
  }

  function readSession() {
    try {
      return cleanSet(JSON.parse(sessionStorage.getItem(store) || "null"));
    } catch (err) {
      return null;
    }
  }

  function readCookie() {
    if (!sharedHost() || !document.cookie) return null;
    var prefix = store + "=";
    var parts = document.cookie.split("; ");
    for (var i = 0; i < parts.length; i++) {
      if (parts[i].indexOf(prefix) !== 0) continue;
      try {
        return cleanSet(JSON.parse(decodeURIComponent(parts[i].slice(prefix.length))));
      } catch (err) {
        return null;
      }
    }
    return null;
  }

  function writeSession(data) {
    try {
      sessionStorage.setItem(store, JSON.stringify(data));
    } catch (err) {}
  }

  function writeCookie(data) {
    if (!sharedHost()) return;
    document.cookie = store + "=" + encodeURIComponent(JSON.stringify(data)) + "; Path=/; Domain=.thebigdinner.in; SameSite=Lax; Secure";
  }

  function readStored() {
    var saved = readSession();
    if (saved) return saved;
    var bridged = readCookie();
    if (!bridged) return null;
    writeSession(bridged);
    return bridged;
  }

  function fromUrl() {
    var params = new URLSearchParams(location.search);
    var incoming = {};
    params.forEach(function (value, key) {
      if (allowed(key) && value) incoming[key] = value;
    });
    return cleanSet(incoming);
  }

  function capture() {
    var fresh = fromUrl();
    var stored = readStored() || {};
    if (!fresh && !Object.keys(stored).length) return;
    var merged = {};
    Object.keys(stored).forEach(function (key) { merged[key] = stored[key]; });
    if (fresh) {
      Object.keys(fresh).forEach(function (key) { merged[key] = fresh[key]; });
    }
    var set = cleanSet(merged);
    if (!set) return;
    writeSession(set);
    writeCookie(set);
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return "eid-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
  }

  function readLead() {
    try {
      var data = JSON.parse(sessionStorage.getItem(leadStore) || "null");
      if (!data || typeof data.eventID !== "string" || !data.eventID) return null;
      return {
        eventID: data.eventID,
        city: typeof data.city === "string" ? data.city : ""
      };
    } catch (err) {
      return null;
    }
  }

  function writeLead(data) {
    try {
      sessionStorage.setItem(leadStore, JSON.stringify(data));
    } catch (err) {}
  }

  window.tbdReadUtms = function () {
    return readStored();
  };

  window.tbdDecorateUrl = function (url) {
    var base;
    try {
      base = new URL(url, location.href);
    } catch (err) {
      return url;
    }
    var set = {};
    var stored = readStored() || {};
    var current = fromUrl() || {};
    Object.keys(stored).forEach(function (key) { set[key] = stored[key]; });
    Object.keys(current).forEach(function (key) { set[key] = current[key]; });
    Object.keys(set).forEach(function (key) {
      if (!base.searchParams.has(key)) base.searchParams.set(key, set[key]);
    });
    if (base.origin === location.origin) return base.pathname + base.search + base.hash;
    return base.toString();
  };

  window.tbdLeadEventId = function (city) {
    var wanted = typeof city === "string" ? city : "";
    var current = readLead();
    if (current && (!wanted || current.city === wanted)) return current.eventID;
    var next = { eventID: newId(), city: wanted || (current && current.city) || "" };
    writeLead(next);
    return next.eventID;
  };

  window.tbdLeadCity = function () {
    var current = readLead();
    return current && current.city ? current.city : "";
  };

  try { capture(); } catch (err) {}
})();
