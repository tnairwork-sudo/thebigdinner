(function () {
  var cityNames = {
    delhi: "Delhi",
    bombay: "Bombay",
    london: "London",
    bengaluru: "Bengaluru",
    hyderabad: "Hyderabad",
    pune: "Pune",
    dubai: "Dubai",
    gurgaon: "Gurgaon"
  };

  function isGoogleForm(url) {
    if (!url || url === "#") return false;
    var parsed;
    try { parsed = new URL(url, location.href); } catch (err) { return false; }
    var host = parsed.hostname;
    if (host === "forms.gle" || host === "www.forms.gle") return true;
    if (host === "docs.google.com" || host === "www.docs.google.com" || host === "forms.google.com") {
      return parsed.pathname.indexOf("/forms/") === 0;
    }
    return false;
  }

  function cityName(el) {
    var slug = el.getAttribute("data-city") || "";
    if (!slug && el.closest) {
      var card = el.closest("[data-city]");
      if (card && card !== el) slug = card.getAttribute("data-city") || "";
    }
    if (!slug && el.id === "formLink") {
      var select = document.getElementById("citySelect");
      if (select) slug = select.value || "";
    }
    if (cityNames[slug]) return cityNames[slug];
    if (!slug) return "";
    return slug.charAt(0).toUpperCase() + slug.slice(1);
  }

  function match(node) {
    if (!node || !node.closest) return null;
    if (node.closest(".reel-tile, .reel-lightbox")) return null;
    var el = node.closest("a, button");
    if (!el || el.closest(".reel-tile, .reel-lightbox")) return null;
    if (!isGoogleForm(el.getAttribute("href"))) return null;
    return el;
  }

  document.addEventListener("click", function (event) {
    if (typeof event.button === "number" && event.button !== 0) return;
    var el = match(event.target);
    if (!el || event.__tbdLead) return;
    var city = cityName(el);
    if (!city) return;
    event.__tbdLead = true;
    if (typeof window.fbq === "function") {
      window.fbq("track", "Lead", { content_name: city });
    }
  }, true);
})();
