(function () {
  function textOf(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function isApplyLink(el) {
    if (!el || el.tagName !== "A") return false;
    var href = el.getAttribute("href");
    if (!href || href.charAt(0) === "#") return false;
    try {
      var parsed = new URL(href, location.href);
      return parsed.origin === location.origin && parsed.pathname.indexOf("/apply/") === 0;
    } catch (err) {
      return false;
    }
  }

  function decorate(el) {
    if (!isApplyLink(el) || typeof window.tbdDecorateUrl !== "function") return;
    el.setAttribute("href", window.tbdDecorateUrl(el.getAttribute("href")));
  }

  function decorateAll() {
    var links = document.querySelectorAll("a[href]");
    for (var i = 0; i < links.length; i++) decorate(links[i]);
  }

  function isLondon(el) {
    if (!el) return false;
    if (el.getAttribute && el.getAttribute("data-city") === "london") return true;
    var href = el.getAttribute ? el.getAttribute("href") || "" : "";
    if (href.indexOf("1FAIpQLSdZrsP5Gd6toGWuQ10uEYVDx4f6BnMFgIyjZlvAX9X7suuwQA") !== -1) return true;
    if (el.id === "formLink") {
      var select = document.getElementById("citySelect");
      if (select && select.value === "london") return true;
    }
    return false;
  }

  function match(node) {
    if (!node || !node.closest) return null;
    if (node.closest(".reel-tile, .reel-lightbox")) return null;
    var el = node.closest("a, button");
    if (!el || el.closest(".reel-tile, .reel-lightbox")) return null;
    if (el.classList.contains("js-open-invite")) return el;
    if (el.id === "formLink") return el;
    if (el.classList.contains("city-card-invite")) return el;
    if (el.closest(".invite-links")) return el;
    var text = textOf(el);
    if (text.indexOf("request an invitation") !== -1) return el;
    if (text.indexOf("open the form") !== -1) return el;
    return null;
  }

  document.addEventListener("click", function (event) {
    if (typeof event.button === "number" && event.button !== 0) return;
    var el = match(event.target);
    if (!el || isLondon(el)) return;
    if (event.__tbdCheckout) return;
    event.__tbdCheckout = true;
    decorate(el);
    if (typeof window.fbq === "function") window.fbq("track", "InitiateCheckout");
  }, true);

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", decorateAll);
  } else {
    decorateAll();
  }
})();
