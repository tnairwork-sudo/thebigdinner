/**
 * The Return. One row per response, in the sheet this script is bound to.
 *
 * Setup
 * 1. Open the spreadsheet titled "The Big Dinner · The Return", tab "Responses".
 *    Keep the sheet private. Do not turn on link sharing.
 * 2. Extensions, Apps Script. Replace the default file with this one. Save.
 * 3. Project settings, Script properties. Add RETURN_SECRET with a long random string.
 * 4. Deploy, New deployment, Web app.
 *    Execute as: Me
 *    Who has access: Anyone
 * 5. Copy the URL that ends in /exec into Vercel as RETURN_SHEET_URL.
 *    Put the same secret in Vercel as RETURN_SHEET_SECRET.
 *    Set both for Production and Preview, then redeploy.
 *
 * The web app only appends a row. It never returns names or numbers.
 */
function doGet() {
  return json_({ ok: true });
}

function doPost(e) {
  try {
    var data = JSON.parse(e.postData && e.postData.contents ? e.postData.contents : "{}");
    var expected = PropertiesService.getScriptProperties().getProperty("RETURN_SECRET");
    if (expected && data.secret !== expected) return json_({ ok: false });
    var book = SpreadsheetApp.getActive();
    if (!book) return json_({ ok: false });
    var sheet = book.getSheetByName("Responses") || book.getSheets()[0];
    sheet.appendRow([
      safe_(data.timestamp),
      safe_(data.city),
      safe_(data.dinnerDate),
      safe_(data.response),
      safe_(data.name),
      safe_(data.phone)
    ]);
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
