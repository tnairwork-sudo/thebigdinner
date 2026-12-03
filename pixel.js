(function () {
  function textOf(el) {
    return (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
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
    if (!el || event.__tbdCheckout) return;
    event.__tbdCheckout = true;
    if (typeof window.fbq === "function") window.fbq("track", "InitiateCheckout");
  }, true);
})();
