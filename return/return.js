(function () {
  var logic = window.TBDReturn;
  if (!logic) return;

  var main = document.getElementById("content");
  var card = document.getElementById("guestCard");
  var who = document.getElementById("guestWho");
  var where = document.getElementById("guestWhere");
  var nameInput = document.getElementById("guestName");
  var phoneInput = document.getElementById("guestPhone");
  var phoneAside = document.getElementById("phoneAside");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var chooseToken = 0;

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

  function updatePath() {
    var screen = state.screen;
    var afterName = {
      name: true, attend: true, phone: true, alright: true,
      list: true, noted: true, kept: true, removed: true
    };
    var afterAnswer = {
      attend: true, phone: true, alright: true,
      list: true, noted: true, kept: true, removed: true
    };
    var plan = {
      city: { now: "city", done: [] },
      evening: { now: "evening", done: ["city"] },
      name: { now: "name", done: ["city", "evening"] },
      attend: { now: "answer", done: ["city", "evening", "name"] },
      alright: { now: "", done: ["city", "evening", "name", "answer"] },
      phone: { now: "number", done: ["city", "evening", "name", "answer"] },
      list: { now: "list", done: ["city", "evening", "name", "answer", "number"] },
      noted: { now: "", done: ["city", "evening", "name", "answer", "number"] },
      kept: { now: "", done: ["city", "evening", "name", "answer", "number", "list"] },
      removed: { now: "", done: ["city", "evening", "name", "answer", "number", "list"] }
    }[screen] || { now: "", done: [] };
    document.querySelectorAll(".return-path li").forEach(function (li) {
      var key = li.getAttribute("data-stamp");
      if (key === "name") li.hidden = !afterName[screen] && screen !== "evening";
      if (key === "answer") li.hidden = !afterName[screen];
      if (key === "number") li.hidden = !afterAnswer[screen];
      if (key === "list") li.hidden = state.path !== "no";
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

  function show(screen) {
    state.screen = screen;
    if (screen === "evening") {
      var city = logic.cityBySlug(state.slug);
      document.getElementById("eveningAsk").textContent = city ? logic.eveningLine(city) : "";
    }
    if (screen === "attend") {
      document.getElementById("attendAsk").textContent = state.name + ", would you like to attend?";
    }
    if (screen === "phone") {
      var optional = state.path === "no";
      phoneAside.textContent = optional ? "Optional. With the country code." : "With the country code.";
      phoneInput.setAttribute("aria-required", optional ? "false" : "true");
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
    main.classList.toggle("is-finale", screen === "noted" || screen === "kept" || screen === "removed");
    clearErrors();
    updatePath();
    updateCard();
    var section = document.querySelector('.return-screen[data-screen="' + screen + '"]');
    var field = section && section.querySelector("input:not([hidden])");
    var head = section && section.querySelector("h1");
    window.scrollTo({ top: 0, behavior: "auto" });
    if (field) {
      field.focus({ preventScroll: true });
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
      button.textContent = "Keeping";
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
        return data || { ok: true, stored: false };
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

  phoneInput.addEventListener("focus", function () {
    window.setTimeout(function () {
      phoneInput.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    }, reduce ? 0 : 280);
  });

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

  document.getElementById("alrightContinue").addEventListener("click", function () {
    tap(8);
    show("phone");
  });

  nameInput.addEventListener("input", updateCard);

  document.getElementById("nameBack").addEventListener("click", function () {
    show("evening");
  });

  document.getElementById("phoneBack").addEventListener("click", function () {
    show(state.path === "no" ? "alright" : "attend");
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
    show("attend");
  });

  document.getElementById("phoneForm").addEventListener("submit", function (event) {
    event.preventDefault();
    if (state.saving) return;
    var digits = phoneInput.value.replace(/\D/g, "");
    var phone = digits ? logic.normalPhone(currentDial(), phoneInput.value) : "";
    if (digits && !phone) {
      fail("phoneError", phoneInput, state.path === "no"
        ? "Write the number, with the country code. Or clear it."
        : "Write the number, with the country code.");
      return;
    }
    if (state.path !== "no" && !phone) {
      fail("phoneError", phoneInput, "Write the number, with the country code.");
      return;
    }
    if (state.path === "no") {
      tap(8);
      show("list");
      return;
    }
    keep(document.getElementById("phoneContinue"), {
      city: state.slug,
      response: "yes",
      name: state.name,
      dial: currentDial(),
      phone: phoneInput.value
    }, "noted", true);
  });

  function keep(button, payload, screen, lead) {
    state.saving = true;
    setBusy(button, true);
    function finish() {
      state.saving = false;
      setBusy(button, false);
      if (lead) {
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
    post(payload).then(finish).catch(function (err) {
      state.saving = false;
      setBusy(button, false);
      if (err && err.validation) {
        show("phone");
        fail("phoneError", phoneInput, "Write the number, with the country code.");
        return;
      }
      finish();
    });
  }

  document.getElementById("keepList").addEventListener("click", function () {
    if (state.saving) return;
    keep(document.getElementById("keepList"), {
      city: state.slug,
      response: "no-keep",
      name: state.name,
      dial: phoneInput.value.replace(/\D/g, "") ? currentDial() : "",
      phone: phoneInput.value
    }, "kept", false);
  });

  document.getElementById("removeList").addEventListener("click", function () {
    if (state.saving) return;
    keep(document.getElementById("removeList"), {
      city: state.slug,
      response: "no-remove",
      name: state.name,
      dial: phoneInput.value.replace(/\D/g, "") ? currentDial() : "",
      phone: phoneInput.value
    }, "removed", false);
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
