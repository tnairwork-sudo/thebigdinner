/* Dates mirror the city cards on the home page.
   Bombay 2026-11-21 and Hyderabad 2026-11-20 are published there.
   Dubai's card reads "Saturday 5 December", which is 2026-12-05.
   A date that has already passed is not the next evening. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.TBDReturn = api;
})(typeof window !== "undefined" ? window : null, function () {
  var CITIES = [
    { slug: "delhi", name: "Delhi", dial: "+91", date: "" },
    { slug: "bombay", name: "Bombay", dial: "+91", date: "2026-11-21" },
    { slug: "london", name: "London", dial: "+44", date: "" },
    { slug: "bengaluru", name: "Bengaluru", dial: "+91", date: "" },
    { slug: "hyderabad", name: "Hyderabad", dial: "+91", date: "2026-11-20" },
    { slug: "pune", name: "Pune", dial: "+91", date: "" },
    { slug: "dubai", name: "Dubai", dial: "+971", date: "2026-12-05" },
    { slug: "gurgaon", name: "Gurgaon", dial: "+91", date: "" }
  ];

  var WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

  function pad(n) {
    return (n < 10 ? "0" : "") + n;
  }

  function cityBySlug(slug) {
    var key = String(slug || "").trim().toLowerCase();
    var i;
    for (i = 0; i < CITIES.length; i++) {
      if (CITIES[i].slug === key) return CITIES[i];
    }
    return null;
  }

  function upcoming(iso, now) {
    var parts = String(iso || "").split("-");
    if (parts.length !== 3) return "";
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    if (!y || m < 1 || m > 12 || d < 1 || d > 31) return "";
    var target = new Date(y, m - 1, d);
    if (target.getFullYear() !== y || target.getMonth() !== m - 1 || target.getDate() !== d) return "";
    var clock = now ? new Date(now) : new Date();
    var today = new Date(clock.getFullYear(), clock.getMonth(), clock.getDate());
    if (target.getTime() < today.getTime()) return "";
    return y + "-" + pad(m) + "-" + pad(d);
  }

  function spoken(iso) {
    var parts = String(iso || "").split("-");
    if (parts.length !== 3) return "";
    var y = parseInt(parts[0], 10);
    var m = parseInt(parts[1], 10);
    var d = parseInt(parts[2], 10);
    var dt = new Date(y, m - 1, d);
    if (!y || !m || !d || dt.getFullYear() !== y) return "";
    return WEEKDAYS[dt.getDay()] + ", " + d + " " + MONTHS[m - 1] + " " + y;
  }

  function eveningLine(city, now) {
    if (!city) return "";
    var iso = upcoming(city.date, now);
    if (!iso) return "The next evening in " + city.name + " has no date yet.";
    return "The next evening in " + city.name + " is on " + spoken(iso) + ".";
  }

  function cleanName(value) {
    var text = String(value || "").replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
    if (!text || text.length > 80) return "";
    try {
      if (!/\p{L}/u.test(text)) return "";
    } catch (err) {
      if (!/[A-Za-z]/.test(text)) return "";
    }
    return text;
  }

  function normalPhone(dial, national) {
    var code = String(dial || "").replace(/\D/g, "");
    var raw = String(national || "").replace(/\D/g, "");
    if (!code || code.length > 4) return "";
    if (raw.indexOf(code) === 0 && raw.length > code.length + 6) raw = raw.slice(code.length);
    if (code === "91" && raw.length === 11 && raw.charAt(0) === "0") raw = raw.slice(1);
    if (raw.length < 8 || raw.length > 12) return "";
    var all = code + raw;
    if (all.length < 10 || all.length > 15) return "";
    return "+" + all;
  }

  function responseLabel(value) {
    if (value === "yes") return "Yes";
    if (value === "no") return "No";
    if (value === "opt-out") return "Opt out";
    return "";
  }

  function safe(value) {
    var text = String(value == null ? "" : value).replace(/[\r\n\t]+/g, " ").trim();
    if (text.charAt(0) === "'") return text;
    if (/^[=+\-@]/.test(text)) return "'" + text;
    return text;
  }

  function prepare(body, now) {
    var data = body && typeof body === "object" ? body : {};
    var city = cityBySlug(data.city);
    var kind = responseLabel(data.response);
    if (!city || !kind) return { ok: false };
    var iso = upcoming(city.date, now);
    var name = "";
    var phone = "";
    if (data.response === "yes") {
      name = cleanName(data.name);
      phone = normalPhone(data.dial, data.phone);
      if (!name || !phone) return { ok: false };
    } else if (data.response === "opt-out") {
      if (String(data.phone || "").replace(/\D/g, "")) {
        phone = normalPhone(data.dial, data.phone);
        if (!phone) return { ok: false };
      }
    }
    var clock = now ? new Date(now) : new Date();
    return {
      ok: true,
      row: {
        timestamp: clock.toISOString(),
        city: safe(city.name),
        dinnerDate: safe(iso ? spoken(iso) : ""),
        response: safe(kind),
        name: safe(name),
        phone: safe(phone)
      }
    };
  }

  return {
    CITIES: CITIES,
    cityBySlug: cityBySlug,
    upcoming: upcoming,
    spoken: spoken,
    eveningLine: eveningLine,
    cleanName: cleanName,
    normalPhone: normalPhone,
    prepare: prepare,
    safe: safe
  };
});
