/**
 * NUMARATECH landing page — Google Sheets receiver (optional).
 *
 * Use this only if you want form submissions in a Google Sheet instead of
 * Formspree. Setup, once:
 *
 *   1. Create a Google Sheet. Rename the first tab to: Leads
 *   2. Extensions > Apps Script. Delete what is there and paste this file.
 *   3. Deploy > New deployment > type "Web app".
 *        Execute as:      Me
 *        Who has access:  Anyone
 *      Deploy, approve the permissions, and copy the Web app URL
 *      (it ends in /exec).
 *   4. In site/index.html, set the form's action="…" to that URL.
 *
 * The page posts the form as ordinary form fields. Each submission becomes one
 * row; the header row is written on the first submission.
 *
 * After editing this script, Deploy > Manage deployments > edit > New version,
 * or the old code keeps running at the same URL.
 */

var SHEET_NAME = 'Leads';
var FIELDS = [
  'name', 'company', 'email', 'phone', 'vat_trn',
  'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid',
  'landing_page', 'referrer', 'form'
];

function doPost(e) {
  var p = (e && e.parameter) || {};

  // Honeypot: a person never fills this field in. Accept quietly, store nothing.
  if (p._gotcha) return ContentService.createTextOutput('ok');

  // Minimal validation, so a stray request cannot fill the sheet with blanks.
  if (!p.name || !p.email || !p.company) {
    return ContentService.createTextOutput('missing fields');
  }

  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME)
      || SpreadsheetApp.getActiveSpreadsheet().insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(['received_at'].concat(FIELDS));
      sheet.setFrozenRows(1);
    }
    var row = [new Date()].concat(FIELDS.map(function (key) {
      // A leading = + - or @ would be read as a formula: neutralise it.
      var value = String(p[key] || '').slice(0, 500);
      return /^[=+\-@]/.test(value) ? "'" + value : value;
    }));
    sheet.appendRow(row);
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput('ok');
}
