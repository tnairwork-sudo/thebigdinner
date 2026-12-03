(function () {
  var cities = window.TBD_CITIES || {};
  var slug = location.pathname.replace(/\/index\.html$/, "").replace(/\/+$/, "").split("/").filter(Boolean).pop();
  var city = cities[slug] || null;
  var nameEl = document.getElementById("cityName");
  var noteEl = document.getElementById("inviteNote");
  var slot = document.getElementById("formSlot");
  var list = document.getElementById("cityList");

  function showCities() {
    if (nameEl) nameEl.hidden = true;
    if (noteEl) noteEl.textContent = "Choose a city.";
    if (slot) slot.hidden = true;
    if (!list) return;
    list.hidden = false;
    Object.keys(cities).forEach(function (key) {
      var link = document.createElement("a");
      link.className = "btn-line";
      link.href = "/apply/" + key;
      link.textContent = cities[key].name;
      if (typeof window.tbdDecorateUrl === "function") {
        link.href = window.tbdDecorateUrl(link.href);
      }
      list.appendChild(link);
    });
  }

  if (!city) {
    showCities();
    return;
  }

  if (nameEl) nameEl.textContent = city.name;
  document.title = city.name + " · The Big Dinner";
  window.tbdLeadEventId(slug);

  var frame = document.createElement("iframe");
  frame.title = "Request an Invitation for The Big Dinner.";
  frame.setAttribute("loading", "eager");
  var loads = 0;
  var done = false;
  var pages = typeof city.pages === "number" && city.pages > 0 ? city.pages : 1;
  var threshold = pages + 1;

  frame.addEventListener("load", function () {
    try {
      var href = frame.contentWindow && frame.contentWindow.location.href;
      if (!href || href === "about:blank") return;
    } catch (err) {}
    loads += 1;
    document.documentElement.dataset.formLoads = String(loads);
    if (done || loads < threshold) return;
    done = true;
    var eventId = window.tbdLeadEventId(slug);
    if (typeof window.fbq === "function") {
      window.fbq("track", "Lead", { content_name: slug }, { eventID: eventId });
    }
    var next = "/thank-you";
    if (typeof window.tbdDecorateUrl === "function") next = window.tbdDecorateUrl(next);
    window.setTimeout(function () {
      window.location.assign(next);
    }, 350);
  });

  if (slot) slot.appendChild(frame);
  frame.src = "https://docs.google.com/forms/d/e/" + city.formId + "/viewform?embedded=true";
})();
