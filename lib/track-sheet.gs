/**
 * Behaviour rows for The Big Dinner. One row per event, in the sheet
 * this script is bound to. No names, phones, or emails.
 *
 * Setup
 * 1. Create a private spreadsheet titled "The Big Dinner · Behaviour".
 *    Keep it private. Do not turn on link sharing.
 * 2. Extensions, Apps Script. Replace the default file with this one. Save.
 * 3. Project settings, Script properties. Add TRACK_SECRET with a long random string.
 * 4. Deploy, New deployment, Web app.
 *    Execute as: Me
 *    Who has access: Anyone
 * 5. Copy the URL that ends in /exec into Vercel as TRACK_SHEET_URL.
 *    Put the same secret in Vercel as TRACK_SHEET_SECRET.
 *    Set both for Production and Preview, then redeploy.
 *
 * Until those two variables are set, /api/t accepts events and stores nothing.
 * The web app only appends rows. It never returns them.
 */
var HEADERS = [
  "received", "t", "sid", "event", "path", "landing", "ref",
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "has_fbclid",
  "city", "viewport", "inapp", "video", "src", "quartile", "depth",
  "section", "ms", "notice_ms"
];

function doGet() {
  return json_({ ok: true });
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData && e.postData.contents ? e.postData.contents : "{}");
    var expected = PropertiesService.getScriptProperties().getProperty("TRACK_SECRET");
    if (expected && data.secret !== expected) return json_({ ok: false });
    var book = SpreadsheetApp.getActive();
    if (!book) return json_({ ok: false });
    var sheet = book.getSheetByName("Events") || book.getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
    var events = data.events && data.events.length ? data.events : [];
    var received = new Date().toISOString();
    var i;
    for (i = 0; i < events.length && i < 20; i++) {
      var row = events[i] || {};
      sheet.appendRow([
        received,
        safe_(row.t),
        safe_(row.sid),
        safe_(row.event),
        safe_(row.path),
        safe_(row.landing),
        safe_(row.ref),
        safe_(row.utm_source),
        safe_(row.utm_medium),
        safe_(row.utm_campaign),
        safe_(row.utm_content),
        row.has_fbclid === true ? "true" : "false",
        safe_(row.city),
        safe_(row.viewport),
        safe_(row.inapp),
        safe_(row.video),
        safe_(row.src),
        safe_(row.quartile),
        safe_(row.depth),
        safe_(row.section),
        safe_(row.ms),
        safe_(row.notice_ms)
      ]);
    }
    return json_({ ok: true });
  } catch (err) {
    return json_({ ok: false });
  }
}

function safe_(value) {
  var text = String(value == null ? "" : value).replace(/[\r\n\t]+/g, " ").trim();
  if (text.charAt(0) === "'") return text;
  if (/^[=+\-@]/.test(text)) return "'" + text;
  return text;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
