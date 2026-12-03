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

  if (!city || !city.questions) {
    showCities();
    return;
  }

  if (nameEl) nameEl.textContent = city.name;
  if (noteEl) noteEl.hidden = true;
  document.title = city.name + " · The Big Dinner";
  if (typeof window.tbdLeadEventId === "function") window.tbdLeadEventId(slug);

  var form = document.createElement("form");
  form.className = "invite-form";
  form.noValidate = true;
  form.action = "https://docs.google.com/forms/d/e/" + city.formId + "/formResponse";
  form.method = "POST";

  var title = document.createElement("p");
  title.className = "form-title";
  title.textContent = city.title || "";
  form.appendChild(title);

  var intro = document.createElement("div");
  intro.className = "form-step";
  intro.dataset.step = "0";
  (city.description || "").split("\n").forEach(function (line) {
    if (!line.trim()) return;
    var p = document.createElement("p");
    p.textContent = line;
    intro.appendChild(p);
  });
  var next = document.createElement("button");
  next.type = "button";
  next.className = "form-btn";
  next.textContent = "Next";
  intro.appendChild(next);
  form.appendChild(intro);

  var questions = document.createElement("div");
  questions.className = "form-step";
  questions.dataset.step = "1";
  questions.hidden = true;

  city.questions.forEach(function (question, index) {
    questions.appendChild(renderQuestion(question, index));
  });

  var actions = document.createElement("div");
  actions.className = "form-actions";
  var back = document.createElement("button");
  back.type = "button";
  back.className = "form-btn form-btn-line";
  back.textContent = "Back";
  var submit = document.createElement("button");
  submit.type = "submit";
  submit.className = "form-btn";
  submit.textContent = "Submit";
  actions.appendChild(back);
  actions.appendChild(submit);
  questions.appendChild(actions);

  var status = document.createElement("p");
  status.className = "form-status";
  status.hidden = true;
  status.setAttribute("role", "alert");
  questions.appendChild(status);
  form.appendChild(questions);

  if (slot) {
    slot.hidden = false;
    slot.appendChild(form);
  }

  next.addEventListener("click", function () {
    intro.hidden = true;
    questions.hidden = false;
    status.hidden = true;
    var first = questions.querySelector("input, textarea");
    if (first) first.focus();
    form.scrollIntoView({ block: "start" });
  });

  back.addEventListener("click", function () {
    questions.hidden = true;
    intro.hidden = false;
    status.hidden = true;
    intro.scrollIntoView({ block: "start" });
  });

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (submit.disabled) return;
    if (!validate(questions, city.questions)) return;
    submit.disabled = true;
    status.hidden = true;
    var body = buildBody(questions, city);
    fetch(form.action, {
      method: "POST",
      mode: "no-cors",
      body: body
    }).then(function () {
      finish();
    }).catch(function () {
      submit.disabled = false;
      status.hidden = false;
      status.textContent = "The form did not send. Try again.";
    });
  });

  function finish() {
    var eventId = typeof window.tbdLeadEventId === "function" ? window.tbdLeadEventId(slug) : "";
    if (typeof window.fbq === "function" && eventId) {
      window.fbq("track", "Lead", { content_name: slug }, { eventID: eventId });
    }
    var nextUrl = "/thank-you";
    if (typeof window.tbdDecorateUrl === "function") nextUrl = window.tbdDecorateUrl(nextUrl);
    var target = new URL(nextUrl, location.origin);
    if (eventId) target.searchParams.set("eid", eventId);
    window.setTimeout(function () {
      window.location.assign(target.pathname + target.search + target.hash);
    }, 350);
  }
})();

function linesOf(text) {
  return String(text || "").split("\n");
}

function renderQuestion(question, index) {
  var field = document.createElement("fieldset");
  field.className = "q";
  field.dataset.entry = question.entry;
  field.dataset.type = question.type;
  field.dataset.required = question.required ? "true" : "false";
  if (question.format) field.dataset.format = question.format;

  var legend = document.createElement("legend");
  var parts = linesOf(question.text);
  var heading = document.createElement("span");
  heading.className = "q-title";
  heading.textContent = parts[0] || "";
  legend.appendChild(heading);
  if (question.required) {
    var mark = document.createElement("span");
    mark.className = "q-required";
    mark.textContent = "Required";
    legend.appendChild(mark);
  }
  parts.slice(1).forEach(function (line) {
    if (!line.trim()) return;
    var hint = document.createElement("span");
    hint.className = "q-hint";
    hint.textContent = line;
    legend.appendChild(hint);
  });
  field.appendChild(legend);

  var controlId = "q-" + question.entry + "-" + index;
  if (question.type === "paragraph") {
    var area = document.createElement("textarea");
    area.id = controlId;
    area.name = "entry." + question.entry;
    area.rows = 5;
    field.appendChild(area);
  } else if (question.type === "checkbox" || question.type === "radio") {
    var group = document.createElement("div");
    group.className = "q-options";
    (question.options || []).forEach(function (option, optionIndex) {
      var label = document.createElement("label");
      label.className = "q-option";
      var input = document.createElement("input");
      input.type = question.type === "radio" ? "radio" : "checkbox";
      input.name = "entry." + question.entry;
      input.value = option;
      input.id = controlId + "-" + optionIndex;
      var span = document.createElement("span");
      span.textContent = option;
      label.appendChild(input);
      label.appendChild(span);
      group.appendChild(label);
    });
    field.appendChild(group);
  } else if (question.type === "dropdown") {
    var select = document.createElement("select");
    select.id = controlId;
    select.name = "entry." + question.entry;
    var empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "Select";
    select.appendChild(empty);
    (question.options || []).forEach(function (option) {
      var item = document.createElement("option");
      item.value = option;
      item.textContent = option;
      select.appendChild(item);
    });
    field.appendChild(select);
  } else if (question.type === "unsupported") {
    var note = document.createElement("p");
    note.className = "q-hint";
    note.textContent = "This question cannot be collected here.";
    field.appendChild(note);
  } else {
    var input = document.createElement("input");
    input.type = "text";
    input.id = controlId;
    input.name = "entry." + question.entry;
    if (question.format === "email") input.inputMode = "email";
    if (question.format === "tel") input.inputMode = "tel";
    if (question.format === "email") input.autocomplete = "email";
    if (question.format === "tel") input.autocomplete = "tel";
    if (question.type === "date") input.type = "date";
    if (question.type === "time") input.type = "time";
    field.appendChild(input);
  }

  var error = document.createElement("p");
  error.className = "q-error";
  error.hidden = true;
  field.appendChild(error);
  return field;
}

function fieldValue(field) {
  var type = field.dataset.type;
  if (type === "checkbox" || type === "radio") {
    return Array.prototype.map.call(field.querySelectorAll("input:checked"), function (input) {
      return input.value;
    });
  }
  var control = field.querySelector("input, textarea, select");
  return control ? control.value.trim() : "";
}

function validate(root, questions) {
  var fields = root.querySelectorAll(".q");
  var first = null;
  Array.prototype.forEach.call(fields, function (field, index) {
    var question = questions[index];
    var error = field.querySelector(".q-error");
    var message = "";
    var value = fieldValue(field);
    var empty = Array.isArray(value) ? value.length === 0 : value === "";
    if (question.required && empty) message = "This answer is required.";
    else if (!empty && !Array.isArray(value) && question.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      message = "Enter an email address.";
    } else if (!empty && !Array.isArray(value) && question.format === "tel") {
      var digits = value.replace(/\D/g, "");
      if (!/^[+]?[\d\s().-]{8,}$/.test(value) || digits.length < 8 || digits.length > 15) {
        message = "Enter a phone number.";
      }
    }
    field.classList.toggle("is-invalid", !!message);
    if (error) {
      error.hidden = !message;
      error.textContent = message;
    }
    if (message && !first) first = field.querySelector("input, textarea, select");
  });
  if (first) first.focus();
  return !first;
}

function buildBody(root, city) {
  var params = new URLSearchParams();
  var fbzx = "";
  for (var i = 0; i < 18; i++) fbzx += String(Math.floor(Math.random() * 10));
  if (fbzx.charAt(0) === "0") fbzx = "1" + fbzx.slice(1);
  root.querySelectorAll(".q").forEach(function (field) {
    var entry = field.dataset.entry;
    var type = field.dataset.type;
    if (!entry || type === "unsupported") return;
    if (type === "checkbox" || type === "radio") {
      field.querySelectorAll("input:checked").forEach(function (input) {
        params.append("entry." + entry, input.value);
      });
      params.append("entry." + entry + "_sentinel", "");
      return;
    }
    var control = field.querySelector("input, textarea, select");
    params.append("entry." + entry, control ? control.value.trim() : "");
  });
  params.set("fvv", "1");
  params.set("partialResponse", '[null,null,"' + fbzx + '"]');
  params.set("pageHistory", city.pageHistory || "0");
  params.set("fbzx", fbzx);
  params.set("submissionTimestamp", "-1");
  return params;
}
