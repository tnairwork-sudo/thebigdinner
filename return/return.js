(function () {
  var logic = window.TBDReturn;
  if (!logic) return;

  var main = document.getElementById("content");
  var card = document.getElementById("guestCard");
  var who = document.getElementById("guestWho");
  var where = document.getElementById("guestWhere");
  var nameInput = document.getElementById("guestName");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var chooseToken = 0;

  var state = {
    screen: "city",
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
    var other = state.dial === "other";
    document.getElementById("dialOther").hidden = !other;
    document.getElementById("optDialOther").hidden = !other;
  }

  function currentDial() {
    if (state.dial !== "other") return state.dial;
    var field = state.screen === "declined"
      ? document.getElementById("optDialOther")
      : document.getElementById("dialOther");
    return field ? field.value : "";
  }

  function updatePath() {
    var extended = state.screen === "name" || state.screen === "phone" || state.screen === "noted";
    var plan = {
      city: { now: "city", done: [] },
      evening: { now: "evening", done: ["city"] },
      attend: { now: "answer", done: ["city", "evening"] },
      name: { now: "name", done: ["city", "evening", "answer"] },
      phone: { now: "number", done: ["city", "evening", "answer", "name"] },
      noted: { now: "", done: ["city", "evening", "answer", "name", "number"] },
      declined: { now: "", done: ["city", "evening", "answer"] },
      opted: { now: "", done: ["city", "evening", "answer"] }
    }[state.screen] || { now: "", done: [] };
    document.querySelectorAll(".return-path li").forEach(function (li) {
      var key = li.getAttribute("data-stamp");
      var extra = key === "name" || key === "number";
      li.hidden = extra && !extended;
      var done = plan.done.indexOf(key) !== -1;
      var now = plan.now === key;
      li.classList.toggle("is-done", done);
      li.classList.toggle("is-now", now);
      if (now) li.setAttribute("aria-current", "step");
      else li.removeAttribute("aria-current");
    });
  }

  function liveName() {
    return nameInput.value.replace(/\s+/g, " ").replace(/^\s+/, "").replace(/\s+$/, "");
  }

  function updateCard() {
    var city = logic.cityBySlug(state.slug);
    var showCard = !!city && state.screen !== "city";
    var wasHidden = card.hidden;
    card.hidden = !showCard;
    if (showCard && wasHidden) {
      card.classList.remove("is-shown");
      void card.offsetWidth;
      card.classList.add("is-shown");
    }
    if (city) {
      where.textContent = city.name;
      where.classList.remove("is-waiting");
    }
    var showName = state.screen === "name" || state.screen === "phone" || state.screen === "noted" || !!state.name;
    if (state.screen === "declined" || state.screen === "opted" || state.screen === "evening" || state.screen === "attend") {
      showName = !!state.name && state.screen !== "evening" && state.screen !== "attend";
    }
    if (state.screen === "name") showName = true;
    who.hidden = !showName;
    if (state.screen === "name") {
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

  function show(screen) {
    state.screen = screen;
    if (screen === "evening") {
      var city = logic.cityBySlug(state.slug);
      document.getElementById("eveningAsk").textContent = city ? logic.eveningLine(city) : "";
    }
    if (screen === "noted") {
      document.getElementById("notedAsk").textContent = "Noted, " + state.name + ". You will receive the details very soon.";
    }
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
    main.classList.toggle("is-finale", screen === "noted" || screen === "declined" || screen === "opted");
    clearErrors();
    updatePath();
    updateCard();
    var section = document.querySelector('.return-screen[data-screen="' + screen + '"]');
    var head = section && section.querySelector("h1");
    if (head) {
      head.setAttribute("tabindex", "-1");
      head.focus({ preventScroll: true });
    }
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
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
      button.textContent = "Keeping";
    } else if (button.getAttribute("data-label")) {
      button.textContent = button.getAttribute("data-label");
    }
  }

  function post(payload) {
    return fetch("/api/return", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(payload)
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data || data.ok !== true) throw new Error("save");
        return data;
      });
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
    }, reduce ? 0 : 560);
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
    });
  });

  document.getElementById("dialOther").addEventListener("input", function (event) {
    document.getElementById("optDialOther").value = event.target.value;
  });
  document.getElementById("optDialOther").addEventListener("input", function (event) {
    document.getElementById("dialOther").value = event.target.value;
  });

  document.getElementById("eveningContinue").addEventListener("click", function () {
    tap(8);
    show("attend");
  });

  document.getElementById("answerYes").addEventListener("click", function () {
    tap([12, 36, 14]);
    show("name");
  });

  document.getElementById("answerNo").addEventListener("click", function () {
    if (state.saving) return;
    var button = document.getElementById("answerNo");
    state.saving = true;
    setBusy(button, true);
    post({ city: state.slug, response: "no", name: "", dial: "", phone: "" }).then(function () {
      state.saving = false;
      setBusy(button, false);
      tap(8);
      show("declined");
    }).catch(function () {
      state.saving = false;
      setBusy(button, false);
      fail("attendError", null, "This was not kept. Try once more.");
    });
  });

  nameInput.addEventListener("input", updateCard);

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
    show("phone");
  });

  document.getElementById("phoneForm").addEventListener("submit", function (event) {
    event.preventDefault();
    if (state.saving) return;
    var field = document.getElementById("guestPhone");
    var phone = logic.normalPhone(currentDial(), field.value);
    if (!phone) {
      fail("phoneError", field, "Write the number, with the country code.");
      return;
    }
    var button = document.getElementById("phoneContinue");
    state.saving = true;
    setBusy(button, true);
    post({
      city: state.slug,
      response: "yes",
      name: state.name,
      dial: currentDial(),
      phone: field.value
    }).then(function () {
      state.saving = false;
      setBusy(button, false);
      var city = logic.cityBySlug(state.slug);
      if (city && typeof window.fbq === "function") {
        window.fbq("track", "Lead", { content_name: city.name });
      }
      tap([12, 40, 16]);
      show("noted");
    }).catch(function () {
      state.saving = false;
      setBusy(button, false);
      fail("phoneError", null, "This was not kept. Try once more.");
    });
  });

  document.getElementById("optOut").addEventListener("click", function () {
    if (state.saving) return;
    var field = document.getElementById("optPhone");
    var digits = field.value.replace(/\D/g, "");
    if (digits && !logic.normalPhone(currentDial(), field.value)) {
      fail("optError", field, "Write the number, with the country code.");
      return;
    }
    var button = document.getElementById("optOut");
    state.saving = true;
    setBusy(button, true);
    post({
      city: state.slug,
      response: "opt-out",
      name: "",
      dial: digits ? currentDial() : "",
      phone: digits ? field.value : ""
    }).then(function () {
      state.saving = false;
      setBusy(button, false);
      tap(8);
      show("opted");
    }).catch(function () {
      state.saving = false;
      setBusy(button, false);
      fail("optError", null, "This was not kept. Try once more.");
    });
  });

  document.querySelectorAll("[data-back]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      show(btn.getAttribute("data-back"));
    });
  });

  var linked = cityFromLocation();
  if (linked) {
    state.slug = linked.slug;
    state.dial = linked.dial;
    paintPlaces();
    paintDials();
    show("evening");
  } else {
    paintDials();
    show("city");
  }
})();
