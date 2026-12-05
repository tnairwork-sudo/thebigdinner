(function () {
  var logic = window.TBDReturn;
  if (!logic) return;

  var DRAFT = "tbd-return";
  var main = document.getElementById("content");
  var card = document.getElementById("guestCard");
  var cardLabel = card.querySelector(".label");
  var who = document.getElementById("guestWho");
  var where = document.getElementById("guestWhere");
  var nameInput = document.getElementById("guestName");
  var phoneInput = document.getElementById("guestPhone");
  var phoneAsk = document.getElementById("phoneAsk");
  var wordmarkLink = document.getElementById("wordmarkLink");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var chooseToken = 0;
  var booted = false;

  var state = {
    screen: "city",
    path: "",
    slug: "",
    name: "",
    dial: "+91",
    saving: false
  };

  function tap(pattern) {
    if (reduce || !navigator.vibrate) return;
    try { navigator.vibrate(pattern); } catch (err) {}
  }

  function cityFromLocation() {
    var path = String(location.pathname || "").replace(/\/+$/, "");
    var match = path.match(/\/return\/([a-z]+)$/i);
    var slug = match ? match[1] : "";
    if (!slug) {
      var params = new URLSearchParams(location.search);
      slug = params.get("city") || "";
    }
    return logic.cityBySlug(slug);
  }

  function dated(slug) {
    var city = logic.cityBySlug(slug || state.slug);
    return !!(city && logic.upcoming(city.date));
  }

  function paintPlaces() {
    document.querySelectorAll(".place").forEach(function (btn) {
      var on = btn.getAttribute("data-city") === state.slug;
      btn.classList.toggle("is-lit", on);
      btn.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function paintDials() {
    document.querySelectorAll(".dial").forEach(function (btn) {
      var on = btn.getAttribute("data-dial") === state.dial;
      btn.classList.toggle("is-on", on);
      btn.setAttribute("aria-checked", on ? "true" : "false");
    });
    document.getElementById("dialOther").hidden = state.dial !== "other";
  }

  function currentDial() {
    if (state.dial !== "other") return state.dial;
    return document.getElementById("dialOther").value;
  }

  function liveName() {
    return nameInput.value.replace(/\s+/g, " ").replace(/^\s+/, "").replace(/\s+$/, "");
  }

  function saveDraft() {
    try {
      sessionStorage.setItem(DRAFT, JSON.stringify({
        screen: state.screen,
        path: state.path,
        slug: state.slug,
        name: nameInput.value,
        dial: state.dial,
        phone: phoneInput.value,
        other: document.getElementById("dialOther").value
      }));
    } catch (err) {}
  }

  function readDraft() {
    try {
      var data = JSON.parse(sessionStorage.getItem(DRAFT) || "null");
      if (!data || typeof data !== "object") return null;
      if (data.slug && !logic.cityBySlug(data.slug)) return null;
      if (data.screen === "list") data.screen = "alright";
      return data;
    } catch (err) {
      return null;
    }
  }

  function updateCard() {
    var city = logic.cityBySlug(state.slug);
    var showCard = !!city && state.screen !== "city";
    var wasHidden = card.hidden;
    card.hidden = !showCard;
    card.classList.toggle("is-quiet", state.screen === "removed");
    if (cardLabel) cardLabel.hidden = state.screen === "removed";
    if (showCard && wasHidden) {
      card.classList.remove("is-shown");
      void card.offsetWidth;
      card.classList.add("is-shown");
    }
    if (city) {
      where.textContent = city.name;
      where.classList.remove("is-waiting");
    }
    var naming = state.screen === "name";
    var showName = naming || (!!state.name && state.screen !== "city");
    if (state.screen === "evening" && !state.name) showName = false;
    who.hidden = !showName;
    if (naming) {
      var typed = liveName();
      if (typed) {
        who.textContent = typed;
        who.classList.remove("is-waiting");
      } else {
        who.textContent = "Your name";
        who.classList.add("is-waiting");
      }
      return;
    }
    if (state.name) {
      who.textContent = state.name;
      who.classList.remove("is-waiting");
    }
  }

  function clearErrors() {
    document.querySelectorAll(".return-error").forEach(function (el) {
      el.hidden = true;
      el.textContent = "";
    });
    document.querySelectorAll(".is-invalid").forEach(function (el) {
      el.classList.remove("is-invalid");
      el.setAttribute("aria-invalid", "false");
    });
  }

  function clearFieldError(field, id) {
    field.classList.remove("is-invalid");
    field.setAttribute("aria-invalid", "false");
    var error = document.getElementById(id);
    if (error) {
      error.hidden = true;
      error.textContent = "";
    }
  }

  function lift(field) {
    var form = field.closest("form");
    var button = form && form.querySelector(".return-actions .btn");
    var target = button || field;
    window.setTimeout(function () {
      var vv = window.visualViewport;
      target.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
      if (!vv) return;
      var rect = target.getBoundingClientRect();
      var visibleBottom = vv.offsetTop + vv.height;
      if (rect.bottom > visibleBottom - 12) {
        window.scrollBy(0, rect.bottom - visibleBottom + 28);
      }
      var fieldRect = field.getBoundingClientRect();
      if (fieldRect.top < vv.offsetTop + 8) {
        window.scrollBy(0, fieldRect.top - vv.offsetTop - 12);
      }
    }, reduce ? 0 : 280);
  }

  function show(screen, mode) {
    state.screen = screen;
    if (screen === "evening") {
      var city = logic.cityBySlug(state.slug);
      document.getElementById("eveningAsk").textContent = city ? logic.eveningLine(city) : "";
    }
    if (screen === "attend") {
      document.getElementById("attendAsk").textContent = state.name + ", would you like to attend?";
    }
    if (screen === "phone") {
      var wish = state.path === "no";
      phoneAsk.textContent = wish ? "A number, if you wish." : "Your number.";
      phoneInput.setAttribute("aria-required", wish ? "false" : "true");
    }
    if (screen === "noted") {
      document.getElementById("notedAsk").textContent = "Noted, " + state.name + ". You will receive the details very soon.";
    }
    var closing = screen === "noted" || screen === "kept" || screen === "removed" || screen === "told";
    if (closing) wordmarkLink.setAttribute("href", "/");
    else wordmarkLink.removeAttribute("href");
    paintDials();
    document.querySelectorAll(".return-screen").forEach(function (section) {
      var on = section.getAttribute("data-screen") === screen;
      section.hidden = !on;
      section.classList.remove("is-on");
      if (on) {
        void section.offsetWidth;
        section.classList.add("is-on");
      }
    });
    main.setAttribute("data-screen", screen);
    main.classList.toggle("is-finale", closing);
    clearErrors();
    updateCard();
    saveDraft();
    var entry = { screen: screen, path: state.path, slug: state.slug };
    if (mode !== "pop") {
      if (!booted || mode === "replace") history.replaceState(entry, "");
      else history.pushState(entry, "");
    }
    booted = true;
    var section = document.querySelector('.return-screen[data-screen="' + screen + '"]');
    var field = section && section.querySelector("input.return-field:not([hidden])");
    var head = section && section.querySelector("h1");
    if (mode !== "pop") window.scrollTo({ top: 0, behavior: "auto" });
    if (field && (screen === "name" || screen === "phone")) {
      field.focus({ preventScroll: true });
      lift(field);
    } else if (head) {
      head.setAttribute("tabindex", "-1");
      head.focus({ preventScroll: true });
    }
  }

  function fail(id, field, message) {
    var error = document.getElementById(id);
    error.hidden = false;
    error.textContent = message;
    if (field) {
      field.classList.add("is-invalid");
      field.setAttribute("aria-invalid", "true");
      field.focus();
    }
  }

  function setBusy(button, on) {
    if (!button) return;
    button.disabled = on;
    button.setAttribute("aria-busy", on ? "true" : "false");
    if (on) {
      if (!button.getAttribute("data-label")) button.setAttribute("data-label", button.textContent);
      button.textContent = "One moment";
    } else if (button.getAttribute("data-label")) {
      button.textContent = button.getAttribute("data-label");
    }
  }

  function post(payload) {
    var controller = typeof AbortController === "function" ? new AbortController() : null;
    var timer = setTimeout(function () {
      if (controller) controller.abort();
    }, 12000);
    return fetch("/api/return", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload),
      signal: controller ? controller.signal : undefined
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 400) {
          var err = new Error("invalid");
          err.validation = true;
          throw err;
        }
        if (!data || data.stored !== true) return { ok: true, stored: false };
        return data;
      });
    }, function () {
      clearTimeout(timer);
      return { ok: true, stored: false };
    });
  }

  function chooseCity(slug) {
    if (state.saving) return;
    var city = logic.cityBySlug(slug);
    if (!city) return;
    var token = ++chooseToken;
    state.slug = city.slug;
    state.dial = city.dial;
    paintPlaces();
    paintDials();
    updateCard();
    tap(10);
    window.setTimeout(function () {
      if (token !== chooseToken) return;
      show("evening");
    }, reduce ? 0 : 420);
  }

  document.querySelectorAll(".place").forEach(function (btn) {
    btn.addEventListener("click", function () {
      chooseCity(btn.getAttribute("data-city"));
    });
  });

  document.querySelectorAll(".dial").forEach(function (btn) {
    btn.addEventListener("click", function () {
      state.dial = btn.getAttribute("data-dial");
      paintDials();
      tap(8);
      if (state.dial === "other") document.getElementById("dialOther").focus();
      else phoneInput.focus();
    });
  });

  nameInput.addEventListener("input", function () {
    clearFieldError(nameInput, "nameError");
    updateCard();
  });
  phoneInput.addEventListener("input", function () {
    clearFieldError(phoneInput, "phoneError");
  });
  nameInput.addEventListener("focus", function () { lift(nameInput); });
  phoneInput.addEventListener("focus", function () { lift(phoneInput); });
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", function () {
      var active = document.activeElement;
      if (active === nameInput || active === phoneInput) lift(active);
    });
  }

  document.getElementById("eveningContinue").addEventListener("click", function () {
    tap(8);
    show("name");
  });

  document.getElementById("answerYes").addEventListener("click", function () {
    state.path = "yes";
    tap([12, 36, 14]);
    show("phone");
  });

  document.getElementById("answerNo").addEventListener("click", function () {
    state.path = "no";
    tap(8);
    show("alright");
  });

  document.getElementById("notifyYes").addEventListener("click", function () {
    state.path = "notify";
    tap(8);
    show("phone");
  });

  document.getElementById("nameBack").addEventListener("click", function () {
    show("evening");
  });

  document.getElementById("phoneBack").addEventListener("click", function () {
    if (state.path === "no") show("alright");
    else if (state.path === "notify") show("notify");
    else show("attend");
  });

  document.getElementById("nameForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var cleaned = logic.cleanName(nameInput.value);
    if (!cleaned) {
      fail("nameError", nameInput, "Write your name.");
      return;
    }
    state.name = cleaned;
    updateCard();
    tap(8);
    show(dated() ? "attend" : "notify");
  });

  document.getElementById("phoneForm").addEventListener("submit", function (event) {
    event.preventDefault();
    if (state.saving) return;
    var digits = phoneInput.value.replace(/\D/g, "");
    var phone = digits ? logic.normalPhone(currentDial(), phoneInput.value) : "";
    var optional = state.path === "no";
    if (digits && !phone) {
      fail("phoneError", phoneInput, optional
        ? "Write the number, with the country code. Or clear it."
        : "Write the number, with the country code.");
      return;
    }
    if (!optional && !phone) {
      fail("phoneError", phoneInput, "Write the number, with the country code.");
      return;
    }
    if (optional) {
      keep(document.getElementById("phoneContinue"), "no-keep", "kept", false);
      return;
    }
    if (state.path === "notify") {
      keep(document.getElementById("phoneContinue"), "notify", "told", false);
      return;
    }
    keep(document.getElementById("phoneContinue"), "yes", "noted", true);
  });

  function keep(button, response, screen, lead) {
    state.saving = true;
    setBusy(button, true);
    var digits = phoneInput.value.replace(/\D/g, "");
    var payload = {
      city: state.slug,
      response: response,
      name: state.name,
      dial: digits ? currentDial() : "",
      phone: digits ? phoneInput.value : ""
    };
    function finish(data) {
      state.saving = false;
      setBusy(button, false);
      if (lead && data && data.stored) {
        var city = logic.cityBySlug(state.slug);
        if (city && typeof window.fbq === "function") {
          window.fbq("track", "Lead", { content_name: city.name });
        }
        tap([12, 40, 16]);
      } else {
        tap(8);
      }
      show(screen);
    }
    post(payload).then(function (first) {
      if (first && first.stored) return first;
      return post(payload);
    }).then(finish).catch(function (err) {
      state.saving = false;
      setBusy(button, false);
      if (err && err.validation) {
        show("phone", "replace");
        fail("phoneError", phoneInput, "Write the number, with the country code.");
        return;
      }
      finish({ stored: false });
    });
  }

  document.getElementById("keepList").addEventListener("click", function () {
    if (state.saving) return;
    state.path = "no";
    tap(8);
    show("phone");
  });

  document.getElementById("removeList").addEventListener("click", function () {
    if (state.saving) return;
    state.path = "no";
    phoneInput.value = "";
    keep(document.getElementById("removeList"), "no-remove", "removed", false);
  });

  document.querySelectorAll("[data-back]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      show(btn.getAttribute("data-back"));
    });
  });

  window.addEventListener("popstate", function (event) {
    var entry = event.state;
    if (!entry || !entry.screen) return;
    if (entry.slug && logic.cityBySlug(entry.slug)) state.slug = entry.slug;
    if (typeof entry.path === "string") state.path = entry.path;
    show(entry.screen, "pop");
  });

  var draft = readDraft();
  if (draft && draft.screen) {
    state.path = draft.path || "";
    state.slug = draft.slug || "";
    state.dial = draft.dial || "+91";
    if (draft.name) nameInput.value = draft.name;
    if (draft.phone) phoneInput.value = draft.phone;
    if (draft.other) document.getElementById("dialOther").value = draft.other;
    if (state.slug) {
      var savedCity = logic.cityBySlug(state.slug);
      if (savedCity && !draft.dial) state.dial = savedCity.dial;
    }
    state.name = logic.cleanName(nameInput.value);
    paintPlaces();
    show(draft.screen, "replace");
  } else {
    var linked = cityFromLocation();
    if (linked) {
      state.slug = linked.slug;
      state.dial = linked.dial;
      paintPlaces();
      history.replaceState({ screen: "city", path: "", slug: state.slug }, "");
      booted = true;
      show("evening");
    } else {
      show("city", "replace");
    }
  }
})();
