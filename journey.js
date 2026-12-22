(function () {
  var STORE = "tbd_journey";
  var QUESTIONS = [
    {
      id: "q1",
      prompt: "What is The Big Dinner fundamentally about?",
      correct: "closed-room",
      answers: [
        { id: "closed-room", text: "A closed monthly room built around unhurried conversation and friendships without transactions." },
        { id: "networking", text: "A networking evening for introductions, titles, and professional exchange." },
        { id: "open-social", text: "An open social gathering that anyone may join without selection." },
        { id: "pitches", text: "A monthly room for pitches, business cards, and useful contacts." }
      ]
    },
    {
      id: "q2",
      prompt: "On what basis are guests selected?",
      correct: "written-depth",
      answers: [
        { id: "titles", text: "Professional title, income, and public profile." },
        { id: "written-depth", text: "The depth, thought, and substance of their written responses, with criteria kept private." },
        { id: "first-come", text: "The order in which requests arrive, with criteria published in advance." },
        { id: "referrals", text: "Referrals from current guests, judged on designation alone." }
      ]
    },
    {
      id: "q3",
      prompt: "What happens if an invited guest goes silent or does not confirm or decline?",
      correct: "permanent-removal",
      answers: [
        { id: "reminder", text: "A reminder is sent, and the invitation remains open." },
        { id: "one-city", text: "The guest is removed from that city only, for that edition." },
        { id: "permanent-removal", text: "Silence and ghosting result in permanent removal across every city and country, without exception." },
        { id: "treated-decline", text: "Silence is treated as a decline, with no further consequence." }
      ]
    },
    {
      id: "q4",
      prompt: "How do the dress code, tariff, and evening bill work?",
      correct: "dress-tariff-bill",
      answers: [
        { id: "informal", text: "Informal dress is welcome, there is no tariff, and the evening is hosted in full." },
        { id: "shared-bill", text: "Cocktail attire is optional, the tariff is collected at the door, and the bill is shared equally." },
        { id: "tariff-covers", text: "A suit is required of every guest, the tariff covers food and beverages, and nothing further is settled." },
        { id: "dress-tariff-bill", text: "Men in a suit and women in cocktail attire, a participation tariff applies upon selection as a filter of intent, and food and beverages are settled individually." }
      ]
    }
  ];

  var cityForms = {
    delhi: "https://forms.gle/zVchUBLogxfGeH5g6",
    bombay: "https://forms.gle/Am7Z96A1Ur1ZHF2X6",
    london: "https://docs.google.com/forms/d/e/1FAIpQLSdZrsP5Gd6toGWuQ10uEYVDx4f6BnMFgIyjZlvAX9X7suuwQA/viewform",
    bengaluru: "https://docs.google.com/forms/d/e/1FAIpQLSeOmRzh8oDVehdVauDcbmUsJTYla-mTBYo_91mjRAtQsW8XYw/viewform?usp=send_form",
    hyderabad: "https://forms.gle/maV5MoNA5wGTWkjZ9",
    pune: "https://forms.gle/kmytu8kWLQKz9DLH8",
    dubai: "https://forms.gle/59dfvTV3jtLq1ws26",
    gurgaon: "https://forms.gle/crgWDVsHNKjjUZ336"
  };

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

  var state = loadState();
  var debugEvents = [];
  var debugOn = false;
  try {
    debugOn = new URLSearchParams(location.search).get("tbd_debug") === "1";
  } catch (err) {}

  function defaultState() {
    return {
      v: 1,
      current: 0,
      correct: {},
      chosen: {},
      comprehensionComplete: false,
      acknowledged: false,
      unlocked: false,
      videoPlayed: false,
      videoComplete: false,
      quartiles: {}
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = JSON.parse(localStorage.getItem(STORE) || "null");
      if (!raw || typeof raw !== "object") return base;
      base.current = Math.max(0, Math.min(QUESTIONS.length, parseInt(raw.current, 10) || 0));
      base.correct = raw.correct && typeof raw.correct === "object" ? raw.correct : {};
      base.chosen = raw.chosen && typeof raw.chosen === "object" ? raw.chosen : {};
      base.comprehensionComplete = !!raw.comprehensionComplete;
      base.acknowledged = !!raw.acknowledged;
      base.unlocked = !!raw.unlocked && !!raw.acknowledged && !!raw.comprehensionComplete;
      base.videoPlayed = !!raw.videoPlayed;
      base.videoComplete = !!raw.videoComplete;
      base.quartiles = raw.quartiles && typeof raw.quartiles === "object" ? raw.quartiles : {};
    } catch (err) {}
    return base;
  }

  function saveState() {
    try {
      localStorage.setItem(STORE, JSON.stringify(state));
    } catch (err) {}
  }

  function stageName() {
    if (state.unlocked) return "invitation";
    if (state.comprehensionComplete) return "acknowledgement";
    if (state.current > 0 || Object.keys(state.chosen).length) return "comprehension";
    if (state.videoPlayed) return "understand";
    return "discover";
  }

  function beacon(eventName, extra) {
    var payload = {
      event: eventName,
      stage: stageName(),
      path: location.pathname,
      ts: Date.now()
    };
    if (extra && typeof extra === "object") {
      Object.keys(extra).forEach(function (key) {
        payload[key] = extra[key];
      });
    }
    debugEvents.push(payload);
    renderDebug();
    var body = JSON.stringify(payload);
    try {
      if (navigator.sendBeacon) {
        var blob = new Blob([body], { type: "application/json" });
        if (navigator.sendBeacon("/api/t", blob)) return;
      }
    } catch (err) {}
    try {
      fetch("/api/t", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: body,
        keepalive: true
      }).catch(function () {});
    } catch (err) {}
  }

  function renderDebug() {
    if (!debugOn) return;
    var panel = document.getElementById("tbdDebug");
    if (!panel) {
      panel = document.createElement("aside");
      panel.id = "tbdDebug";
      panel.className = "tbd-debug";
      panel.setAttribute("aria-live", "polite");
      panel.innerHTML = "<h2>Funnel inspector</h2><ol></ol>";
      document.body.appendChild(panel);
    }
    var list = panel.querySelector("ol");
    list.innerHTML = "";
    debugEvents.slice(-24).forEach(function (item) {
      var li = document.createElement("li");
      var bits = [item.event, item.stage];
      if (item.city) bits.push(item.city);
      if (item.question) bits.push(item.question);
      if (item.quartile) bits.push(String(item.quartile));
      if (typeof item.correct === "boolean") bits.push(item.correct ? "correct" : "review");
      li.textContent = bits.join(" · ");
      list.appendChild(li);
    });
  }

  function formatDuration(seconds) {
    var total = Math.floor(Number(seconds) || 0);
    if (total <= 0) return "";
    var minutes = Math.floor(total / 60);
    var remain = total % 60;
    var minuteLabel = minutes === 1 ? "1 minute" : minutes + " minutes";
    if (!minutes) return remain === 1 ? "1 second" : remain + " seconds";
    if (!remain) return minuteLabel;
    var secondLabel = remain === 1 ? "1 second" : remain + " seconds";
    return minuteLabel + " " + secondLabel;
  }

  function setDurationLabel(seconds) {
    var el = document.getElementById("filmDuration");
    if (!el) return;
    var text = formatDuration(seconds);
    el.textContent = text ? "Duration: " + text + "." : "Duration: 1 minute 50 seconds.";
  }

  function isUnlocked() {
    return !!(state.unlocked && state.acknowledged && state.comprehensionComplete);
  }

  function ctaLabel() {
    return isUnlocked() ? "Request an Invitation" : "Begin the Introduction";
  }

  function paintCtas() {
    document.querySelectorAll(".js-journey-cta").forEach(function (el) {
      el.textContent = ctaLabel();
    });
  }

  function scrollToId(id) {
    var el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    if (el.focus) {
      try { el.focus({ preventScroll: true }); } catch (err) { el.focus(); }
    }
  }

  function guideToUnderstanding() {
    if (!state.videoPlayed) {
      scrollToId("introduction");
      return;
    }
    if (!state.comprehensionComplete) {
      scrollToId("comprehension");
      return;
    }
    if (!state.acknowledged) {
      scrollToId("acknowledgement");
      return;
    }
    scrollToId("invitation");
  }

  var overlay = document.getElementById("cityOverlay");
  var returnFocus = null;

  function lockables() {
    return [
      document.getElementById("content"),
      document.querySelector(".colophon"),
      document.getElementById("soundToggle"),
      overlay
    ].filter(Boolean);
  }

  function setLocked(active) {
    lockables().forEach(function (el) {
      if (active && el !== active) el.setAttribute("inert", "");
      else el.removeAttribute("inert");
    });
    document.documentElement.classList.toggle("is-modal", !!active);
    document.body.classList.toggle("is-locked", !!active);
  }

  function focusables(root) {
    return Array.prototype.filter.call(
      root.querySelectorAll("a[href], button:not([disabled]):not([tabindex='-1']), select, textarea, input"),
      function (el) {
        if (el.closest("[hidden]")) return false;
        return el.getClientRects().length > 0;
      }
    );
  }

  function showCityStep() {
    document.getElementById("pickerCity").hidden = false;
    document.getElementById("pickerForm").hidden = true;
    overlay.setAttribute("aria-labelledby", "overlayTitle");
  }

  function showFormStep() {
    var select = document.getElementById("citySelect");
    var option = select.options[select.selectedIndex];
    document.getElementById("selectedCityDisplay").textContent = option ? option.text : "";
    var link = document.getElementById("formLink");
    link.setAttribute("href", cityForms[select.value] || "#");
    link.setAttribute("data-city", select.value || "");
    document.getElementById("pickerCity").hidden = true;
    document.getElementById("pickerForm").hidden = false;
    overlay.setAttribute("aria-labelledby", "formTitle");
  }

  function openOverlay(event) {
    if (event) event.preventDefault();
    if (!isUnlocked()) {
      guideToUnderstanding();
      return;
    }
    returnFocus = event && event.currentTarget ? event.currentTarget : document.querySelector(".js-journey-cta");
    showCityStep();
    overlay.classList.add("is-open");
    setLocked(overlay);
    var select = document.getElementById("citySelect");
    select.classList.remove("is-invalid");
    select.focus();
  }

  function closeOverlay() {
    overlay.classList.remove("is-open");
    showCityStep();
    setLocked(null);
    if (returnFocus && returnFocus.focus) returnFocus.focus();
  }

  function paintInviteAccess() {
    var unlocked = isUnlocked();
    var invitation = document.getElementById("invitation");
    var lockNote = document.getElementById("inviteLockNote");
    var links = document.getElementById("inviteLinks");
    var cityPanel = document.getElementById("inviteCityPanel");
    if (invitation) invitation.classList.toggle("is-unlocked", unlocked);
    if (lockNote) lockNote.hidden = unlocked;
    if (links) links.classList.toggle("is-locked", !unlocked);
    if (cityPanel) cityPanel.hidden = !unlocked;
    document.querySelectorAll(".invite-links a, .city-card-invite, #formLink").forEach(function (link) {
      if (unlocked) {
        link.removeAttribute("aria-disabled");
        link.removeAttribute("tabindex");
      } else {
        link.setAttribute("aria-disabled", "true");
      }
    });
    paintCtas();
  }

  function currentQuestion() {
    return QUESTIONS[state.current] || null;
  }

  function paintComprehension() {
    var root = document.getElementById("comprehension");
    if (!root) return;
    var progress = document.getElementById("comprehensionProgress");
    var ask = document.getElementById("comprehensionAsk");
    var answers = document.getElementById("comprehensionAnswers");
    var guide = document.getElementById("comprehensionGuide");
    var done = document.getElementById("comprehensionDone");
    var ack = document.getElementById("acknowledgement");

    if (state.comprehensionComplete) {
      if (progress) progress.textContent = "Four of four";
      if (ask) ask.hidden = true;
      if (answers) answers.innerHTML = "";
      if (guide) guide.hidden = true;
      if (done) done.hidden = false;
      if (ack) ack.hidden = false;
      paintAcknowledgement();
      return;
    }

    if (done) done.hidden = true;
    if (ack) ack.hidden = true;
    var question = currentQuestion();
    if (!question) return;
    if (progress) progress.textContent = (state.current + 1) + " of " + QUESTIONS.length;
    if (ask) {
      ask.hidden = false;
      ask.textContent = question.prompt;
    }
    if (answers) {
      answers.innerHTML = "";
      question.answers.forEach(function (answer) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "journey-answer";
        btn.textContent = answer.text;
        btn.setAttribute("data-answer", answer.id);
        if (state.chosen[question.id] === answer.id) btn.classList.add("is-chosen");
        btn.addEventListener("click", function () {
          onAnswer(question, answer);
        });
        answers.appendChild(btn);
      });
    }
    if (guide) {
      var last = state.chosen[question.id];
      if (last && last !== question.correct) {
        guide.hidden = false;
        guide.textContent = "That answer does not match the house rules. Review the standard above, then choose again.";
      } else {
        guide.hidden = true;
      }
    }
  }

  function onAnswer(question, answer) {
    state.chosen[question.id] = answer.id;
    var correct = answer.id === question.correct;
    beacon("comprehension_attempt", {
      question: question.id,
      correct: correct
    });
    if (!correct) {
      saveState();
      paintComprehension();
      return;
    }
    state.correct[question.id] = true;
    if (state.current < QUESTIONS.length - 1) {
      state.current += 1;
      saveState();
      paintComprehension();
      return;
    }
    state.comprehensionComplete = QUESTIONS.every(function (item) {
      return state.correct[item.id];
    });
    if (state.comprehensionComplete) {
      state.current = QUESTIONS.length;
      beacon("comprehension_complete");
    }
    saveState();
    paintComprehension();
    paintInviteAccess();
    if (state.comprehensionComplete) scrollToId("acknowledgement");
  }

  function paintAcknowledgement() {
    var box = document.getElementById("ackCheck");
    var button = document.getElementById("ackConfirm");
    if (box) box.checked = !!state.acknowledged;
    if (button) button.disabled = !(box && box.checked);
    if (state.acknowledged) {
      if (button) button.disabled = true;
    }
  }

  function confirmAcknowledgement() {
    var box = document.getElementById("ackCheck");
    if (!state.comprehensionComplete || !box || !box.checked) return;
    if (!state.acknowledged) {
      state.acknowledged = true;
      beacon("acknowledgement_confirmed");
    }
    if (!state.unlocked) {
      state.unlocked = true;
      beacon("invite_unlocked");
    }
    saveState();
    paintAcknowledgement();
    paintInviteAccess();
    scrollToId("invitation");
  }

  function bindVideo() {
    var video = document.getElementById("explainerFilm");
    var playBtn = document.getElementById("explainerPlay");
    if (!video) return;
    video.autoplay = false;
    video.muted = false;
    video.removeAttribute("autoplay");

    function hidePlay() {
      if (playBtn) playBtn.hidden = true;
    }

    function showPlay() {
      if (playBtn && video.paused && !video.ended) playBtn.hidden = false;
    }

    if (video.readyState >= 1 && video.duration) setDurationLabel(video.duration);
    else setDurationLabel(110);

    video.addEventListener("loadedmetadata", function () {
      if (video.duration && isFinite(video.duration)) setDurationLabel(video.duration);
    });

    video.addEventListener("play", function () {
      hidePlay();
      if (!state.videoPlayed) {
        state.videoPlayed = true;
        saveState();
      }
      beacon("video_play");
    });

    video.addEventListener("pause", showPlay);
    video.addEventListener("ended", function () {
      showPlay();
      if (!state.videoComplete) {
        state.videoComplete = true;
        saveState();
        beacon("video_complete");
      }
    });

    video.addEventListener("timeupdate", function () {
      if (!video.duration || !isFinite(video.duration)) return;
      var ratio = video.currentTime / video.duration;
      [25, 50, 75].forEach(function (mark) {
        if (ratio * 100 >= mark && !state.quartiles[mark]) {
          state.quartiles[mark] = true;
          saveState();
          beacon("video_quartile", { quartile: mark });
        }
      });
    });

    if (playBtn) {
      playBtn.addEventListener("click", function () {
        video.muted = false;
        var attempt = video.play();
        if (attempt && attempt.catch) attempt.catch(function () {});
      });
    }
  }

  function bindComprehensionView() {
    var section = document.getElementById("comprehension");
    if (!section || !("IntersectionObserver" in window)) {
      beacon("comprehension_view");
      return;
    }
    var seen = false;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting || seen) return;
        seen = true;
        beacon("comprehension_view");
        observer.disconnect();
      });
    }, { threshold: 0.35 });
    observer.observe(section);
  }

  function isGoogleFormUrl(url) {
    if (!url || url === "#") return false;
    var parsed;
    try { parsed = new URL(url, location.href); } catch (err) { return false; }
    var host = parsed.hostname;
    if (host === "forms.gle" || host === "www.forms.gle") return true;
    if (host === "docs.google.com" || host === "forms.google.com") {
      return parsed.pathname.indexOf("/forms/") === 0;
    }
    return false;
  }

  function cityFromLink(link) {
    var city = link.getAttribute("data-city") || "";
    if (!city && link.id === "formLink") {
      var select = document.getElementById("citySelect");
      if (select) city = select.value || "";
    }
    return city;
  }

  document.querySelectorAll(".js-journey-cta, .js-open-invite").forEach(function (el) {
    el.addEventListener("click", function (event) {
      event.preventDefault();
      if (!isUnlocked()) {
        guideToUnderstanding();
        return;
      }
      openOverlay(event);
    });
  });

  if (document.getElementById("closeOverlay")) {
    document.getElementById("closeOverlay").addEventListener("click", closeOverlay);
  }
  document.querySelectorAll(".scrim-close").forEach(function (button) {
    button.addEventListener("click", function () {
      if (overlay && overlay.classList.contains("is-open")) closeOverlay();
    });
  });

  var cityContinue = document.getElementById("cityContinue");
  if (cityContinue) {
    cityContinue.addEventListener("click", function () {
      var select = document.getElementById("citySelect");
      if (!select.value) {
        select.classList.add("is-invalid");
        select.focus();
        return;
      }
      select.classList.remove("is-invalid");
      showFormStep();
      document.getElementById("formLink").focus();
    });
  }

  var formBack = document.getElementById("formBack");
  if (formBack) {
    formBack.addEventListener("click", function () {
      showCityStep();
      document.getElementById("citySelect").focus();
    });
  }

  var formLink = document.getElementById("formLink");
  if (formLink) {
    formLink.addEventListener("click", function (event) {
      if (!isUnlocked()) {
        event.preventDefault();
        closeOverlay();
        guideToUnderstanding();
        return;
      }
      var href = this.getAttribute("href");
      if (!href || href === "#") {
        event.preventDefault();
        return;
      }
      closeOverlay();
    });
  }

  var pageCityContinue = document.getElementById("pageCityContinue");
  if (pageCityContinue) {
    pageCityContinue.addEventListener("click", function () {
      if (!isUnlocked()) {
        guideToUnderstanding();
        return;
      }
      var select = document.getElementById("pageCitySelect");
      if (!select || !select.value || !cityForms[select.value]) {
        if (select) {
          select.classList.add("is-invalid");
          select.focus();
        }
        return;
      }
      select.classList.remove("is-invalid");
      var overlaySelect = document.getElementById("citySelect");
      if (overlaySelect) overlaySelect.value = select.value;
      openOverlay();
      showFormStep();
    });
  }

  document.addEventListener("click", function (event) {
    if (event.button !== 0) return;
    var node = event.target;
    if (!node || !node.closest) return;
    var link = node.closest("a[href]");
    if (!link || !isGoogleFormUrl(link.getAttribute("href"))) return;
    if (!isUnlocked()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      guideToUnderstanding();
      return;
    }
    beacon("form_open", { city: cityFromLink(link) || "none" });
  }, true);

  document.addEventListener("keydown", function (event) {
    if (!overlay || !overlay.classList.contains("is-open")) return;
    if (event.key === "Escape") {
      closeOverlay();
      return;
    }
    if (event.key !== "Tab") return;
    var items = focusables(overlay);
    if (!items.length) return;
    var first = items[0];
    var last = items[items.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  var ackCheck = document.getElementById("ackCheck");
  var ackConfirm = document.getElementById("ackConfirm");
  if (ackCheck) {
    ackCheck.addEventListener("change", function () {
      if (ackConfirm) ackConfirm.disabled = !ackCheck.checked || state.acknowledged;
    });
  }
  if (ackConfirm) ackConfirm.addEventListener("click", confirmAcknowledgement);

  bindVideo();
  paintComprehension();
  paintInviteAccess();
  bindComprehensionView();
  beacon("page_view");
  renderDebug();

  var params = new URLSearchParams(location.search);
  if (params.get("invite") === "1" || params.get("begin") === "1" || location.hash === "#introduction") {
    if (params.get("invite") === "1" || params.get("begin") === "1") {
      var clean = location.pathname.replace(/index\.html$/, "");
      if (!clean) clean = "/";
      history.replaceState(null, "", clean + (debugOn ? "?tbd_debug=1" : "") + "#introduction");
    }
    if (isUnlocked() && params.get("invite") === "1") openOverlay();
    else guideToUnderstanding();
  } else if (state.current > 0 && !state.comprehensionComplete) {
    scrollToId("comprehension");
  } else if (state.comprehensionComplete && !state.unlocked) {
    scrollToId("acknowledgement");
  }
})();
