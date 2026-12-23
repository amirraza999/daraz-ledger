/**
 * Daraz Ledger ⇄ Google Sheets two-way sync.
 *
 * Paste this whole file into your Google Sheet: Extensions → Apps Script → Code.gs → Save.
 * Quickest: if you copied it with "Copy script with key", just press ▶ Run (function "setup") and Allow.
 * A key made for one vendor (e.g. HUK) only brings that vendor's purchases and payments into the sheet.
 * Otherwise reload the sheet and use the new "Daraz Ledger" menu:
 *   1. Connect sync key   (make the key in the app: Settings → Google Sheets)
 *   2. Turn on auto-sync  (sends your edits right away and refreshes every 5 minutes)
 *
 * The script only creates and changes tabs whose names start with "App · ".
 * Your other tabs are never read or touched.
 */

// Filled in by the app's "Copy script with key" button. Leave empty to connect from the menu instead.
var PRESET_KEY = '';

/**
 * ONE-CLICK SETUP: with this function selected at the top of the editor, press ▶ Run, then Allow.
 * It saves the key, fills the "App · " tabs and turns on auto-sync.
 */
function setup() {
  var key = String(PRESET_KEY || '').trim();
  var props = PropertiesService.getDocumentProperties();
  if (!key) key = props.getProperty('LEDGER_KEY') || '';
  if (!/^dls_/.test(key)) throw new Error('No sync key in this script. In the app use Settings → Google Sheets → New sync key → "Copy script with key", or use the Daraz Ledger menu → Connect sync key.');
  props.setProperty('LEDGER_KEY', key);
  var ping = call_({ action: 'ping' });
  if (!ping.ok) throw new Error('The key did not work: ' + ping.error);
  var msg = syncAll();
  turnOnAutoSync();
  Logger.log('Connected ✓ ' + msg + ' Auto-sync is on. Go back to your sheet tab.');
}

var LEDGER_URL = 'https://kzzlsskhrcensszfdwwp.supabase.co/functions/v1/sheet-sync';
var PREFIX = 'App · ';
var LISTS = 'App · Lists';
var README = 'App · Read me';
var EXTRA = ['Delete?', 'Sync status', '_h'];
var BLANK_ROWS = 200; // empty rows below the data, ready for new entries

// ---------------------------------------------------------------- menu

function onOpen() {
  SpreadsheetApp.getUi().createMenu('Daraz Ledger')
    .addItem('Sync now', 'syncNow')
    .addSeparator()
    .addItem('Connect sync key…', 'connectKey')
    .addItem('Turn on auto-sync', 'turnOnAutoSync')
    .addItem('Turn off auto-sync', 'turnOffAutoSync')
    .addToUi();
  Logger.log('onOpen only adds the "Daraz Ledger" menu – it does not connect. To connect: pick "setup" in the list next to ▶ Run, then press Run.');
}

function connectKey() {
  var ui = SpreadsheetApp.getUi();
  var r = ui.prompt('Connect Daraz Ledger', 'Paste the sync key from the app (Settings → Google Sheets). It starts with dls_', ui.ButtonSet.OK_CANCEL);
  if (r.getSelectedButton() !== ui.Button.OK) return;
  var key = r.getResponseText().trim();
  if (!/^dls_/.test(key)) { ui.alert('That does not look like a sync key. It should start with dls_'); return; }
  PropertiesService.getDocumentProperties().setProperty('LEDGER_KEY', key);
  var res = call_({ action: 'ping' });
  if (!res.ok) { ui.alert('The key did not work: ' + res.error); return; }
  syncNow();
  var again = ui.alert('Connected ✓', 'Your app data is now in the "App · " tabs.\n\nTurn on auto-sync now? (edits go to the app straight away and the sheet refreshes every 5 minutes)', ui.ButtonSet.YES_NO);
  if (again === ui.Button.YES) turnOnAutoSync();
}

function turnOnAutoSync() {
  removeTriggers_();
  var ss = SpreadsheetApp.getActive();
  ScriptApp.newTrigger('syncAll').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('onLedgerEdit').forSpreadsheet(ss).onEdit().create();
  ss.toast('Auto-sync is on: edits are sent right away, and the sheet refreshes every 5 minutes.', 'Daraz Ledger', 8);
}

function turnOffAutoSync() {
  removeTriggers_();
  SpreadsheetApp.getActive().toast('Auto-sync is off. Use Daraz Ledger → Sync now when you want.', 'Daraz Ledger', 6);
}

function removeTriggers_() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    var f = t.getHandlerFunction();
    if (f === 'syncAll' || f === 'onLedgerEdit') ScriptApp.deleteTrigger(t);
  });
}

// ---------------------------------------------------------------- sync

function syncNow() {
  var ss = SpreadsheetApp.getActive();
  ss.toast('Syncing with the app…', 'Daraz Ledger', 30);
  var msg = syncAll();
  ss.toast(msg, 'Daraz Ledger', 8);
}

/** Send every changed row to the app, then refresh all App tabs from the app. */
function syncAll() {
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(60000)) return 'Another sync is running – try again in a minute.';
  try {
    var ss = SpreadsheetApp.getActive();
    var tabs = getSchema_(true);
    var sent = 0, failed = 0;
    tabs.forEach(function (tab) {
      var sh = ss.getSheetByName(tab.title);
      if (!sh) return;
      var r = pushSheet_(sh, tab);
      sent += r.sent; failed += r.failed;
    });
    var res = call_({ action: 'pull' });
    if (!res.ok) throw new Error(res.error);
    PropertiesService.getDocumentProperties().setProperty('LEDGER_SCHEMA', JSON.stringify(res.tabs));
    writeLists_(ss, res.lists);
    res.tabs.forEach(function (tab) { writeSheet_(ss, tab, res.data[tab.key] || [], res.lists); });
    writeReadme_(ss);
    var when = Utilities.formatDate(new Date(), ss.getSpreadsheetTimeZone(), 'd MMM, h:mm a');
    return 'Synced ' + when + (sent ? ' · ' + sent + ' change(s) sent' : '') + (failed ? ' · ' + failed + ' row(s) need fixing – see "Sync status"' : '');
  } finally {
    lock.releaseLock();
  }
}

/** Installable on-edit trigger: send the edited tab's changed rows right away. */
function onLedgerEdit(e) {
  if (!e || !e.range) return;
  var sh = e.range.getSheet();
  var name = sh.getName();
  if (name.indexOf(PREFIX) !== 0 || name === LISTS || name === README) return;
  if (e.range.getLastRow() < 2) return;
  var tab = getSchema_(false).filter(function (t) { return t.title === name; })[0];
  if (!tab) return;
  var lock = LockService.getDocumentLock();
  if (!lock.tryLock(30000)) return;
  try { pushSheet_(sh, tab); } finally { lock.releaseLock(); }
}

// ---------------------------------------------------------------- push

function pushSheet_(sh, tab) {
  var last = sh.getLastRow();
  if (last < 2) return { sent: 0, failed: 0 };
  var width = sh.getLastColumn();
  var head = sh.getRange(1, 1, 1, width).getValues()[0];
  var at = {};
  head.forEach(function (h, i) { at[h] = i; });
  if (at.ID === undefined || at['Sync status'] === undefined || at._h === undefined) return { sent: 0, failed: 0 };
  var values = sh.getRange(2, 1, last - 1, width).getValues();
  var tz = sh.getParent().getSpreadsheetTimeZone();
  var rows = [], waiting = [];
  values.forEach(function (row, k) {
    var rowNo = k + 2;
    var id = String(row[at.ID] || '').trim();
    var del = row[at['Delete?']] === true;
    var v = readRow_(row, at, tab, tz);
    var filled = Object.keys(v).some(function (h) { return v[h] !== ''; });
    if (del) { if (id || filled) rows.push({ i: rowNo, v: { ID: id }, del: true }); return; }
    if (!filled && !id) return;
    var h = hash_(v);
    if (id && h === String(row[at._h])) return; // unchanged
    if (!id) {
      var missing = tab.cols.filter(function (c) { return (c.req || c.t === 'store') && !c.ro && c.t !== 'id' && v[c.h] === ''; }).map(function (c) { return c.h; });
      if (missing.length) { waiting.push([rowNo, '… fill ' + missing.join(', ') + ' to save']); return; }
    }
    v.ID = id;
    rows.push({ i: rowNo, v: v });
  });
  waiting.forEach(function (w) { sh.getRange(w[0], at['Sync status'] + 1).setValue(w[1]); });
  if (!rows.length) return { sent: 0, failed: 0 };

  var results = [];
  for (var s = 0; s < rows.length; s += 100) {
    var res = call_({ action: 'push', tab: tab.key, rows: rows.slice(s, s + 100) });
    if (!res.ok) throw new Error(res.error);
    results = results.concat(res.results);
  }
  var failed = 0, toDelete = [];
  results.forEach(function (r) {
    if (!r.ok) { failed++; sh.getRange(r.i, at['Sync status'] + 1).setValue('⚠ ' + r.error); return; }
    if (r.deleted) { toDelete.push(r.i); return; }
    sh.getRange(r.i, at.ID + 1).setValue(r.id);
    sh.getRange(r.i, at['Sync status'] + 1).setValue('✓ saved');
    var row = sh.getRange(r.i, 1, 1, width).getValues()[0];
    sh.getRange(r.i, at._h + 1).setValue(hash_(readRow_(row, at, tab, tz)));
  });
  toDelete.sort(function (a, b) { return b - a; }).forEach(function (i) { sh.deleteRow(i); });
  return { sent: results.length - failed, failed: failed };
}

/** The editable cells of one row as {Header: normalised value}. */
function readRow_(row, at, tab, tz) {
  var v = {};
  tab.cols.forEach(function (c) {
    if (c.ro || c.t === 'id' || at[c.h] === undefined) return;
    v[c.h] = norm_(row[at[c.h]], c.t, tz);
  });
  return v;
}

function norm_(x, t, tz) {
  if (x === null || x === undefined || x === '') return '';
  if (x instanceof Date) return Utilities.formatDate(x, tz, t === 'month' ? 'yyyy-MM' : 'yyyy-MM-dd');
  if (typeof x === 'number') return (t === 'money' || t === 'int') ? Math.round(x * 100) / 100 : String(x);
  if (typeof x === 'boolean') return x ? 'Yes' : 'No';
  return String(x).trim();
}

function hash_(v) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(v), Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

// ---------------------------------------------------------------- write

function writeSheet_(ss, tab, data, lists) {
  var headers = tab.cols.map(function (c) { return c.h; }).concat(EXTRA);
  var W = headers.length, cID = 0, cDel = tab.cols.length, cStat = cDel + 1, cH = cDel + 2;
  var tz = ss.getSpreadsheetTimeZone();
  var sh = ss.getSheetByName(tab.title);
  var fresh = !sh;
  if (fresh) sh = ss.insertSheet(tab.title);

  // rows that are not in the app yet (or failed) stay in the sheet
  var keepNew = [], keepById = {};
  if (!fresh && sh.getLastRow() > 1) {
    var oldW = sh.getLastColumn();
    var oldHead = sh.getRange(1, 1, 1, oldW).getValues()[0];
    var at = {};
    oldHead.forEach(function (h, i) { at[h] = i; });
    if (at['Sync status'] !== undefined) {
      sh.getRange(2, 1, sh.getLastRow() - 1, oldW).getValues().forEach(function (row) {
        var st = String(row[at['Sync status']] || '');
        if (st.charAt(0) !== '⚠' && st.charAt(0) !== '…') return;
        var out = headers.map(function (h) { return at[h] === undefined ? '' : row[at[h]]; });
        var id = String(row[at.ID] || '').trim();
        if (id) keepById[id] = out; else keepNew.push(out);
      });
    }
  }

  var rows = data.map(function (r) {
    var id = String(r[0]);
    if (keepById[id]) { var k = keepById[id]; delete keepById[id]; return k; }
    return tab.cols.map(function (c, i) {
      var x = r[i];
      if (x !== '' && c.t === 'month') return String(x) + '-01';
      return x;
    }).concat([false, '', '']);
  }).concat(keepNew);
  var n = rows.length;

  var need = n + BLANK_ROWS + 1;
  if (sh.getMaxRows() < need) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows());
  if (sh.getMaxColumns() < W) sh.insertColumnsAfter(sh.getMaxColumns(), W - sh.getMaxColumns());
  var all = sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns());
  all.clearContent(); all.clearDataValidations();
  if (sh.getMaxColumns() > W) sh.getRange(1, W + 1, sh.getMaxRows(), sh.getMaxColumns() - W).clearFormat();

  // header
  sh.getRange(1, 1, 1, W).setValues([headers]).setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff').setWrap(true);
  sh.setFrozenRows(1);

  var body = sh.getRange(2, 1, n + BLANK_ROWS, W);
  body.setBackground(null).setFontColor(null);
  // number formats before values, so text stays text (order numbers, phones)
  tab.cols.forEach(function (c, i) {
    var col = sh.getRange(2, i + 1, n + BLANK_ROWS, 1);
    if (c.t === 'date') col.setNumberFormat('yyyy-mm-dd');
    else if (c.t === 'month') col.setNumberFormat('yyyy-mm');
    else if (c.t === 'money') col.setNumberFormat('#,##0.00');
    else if (c.t === 'int') col.setNumberFormat('0');
    else col.setNumberFormat('@');
    if (c.ro) col.setBackground('#f3f4f6').setFontColor('#6b7280');
  });
  sh.getRange(2, cStat + 1, n + BLANK_ROWS, 2).setNumberFormat('@');
  if (n) sh.getRange(2, 1, n, W).setValues(rows);

  // drop-downs
  tab.cols.forEach(function (c, i) {
    var col = sh.getRange(2, i + 1, n + BLANK_ROWS, 1);
    var rule = null;
    if (c.t === 'enum') rule = SpreadsheetApp.newDataValidation().requireValueInList(c.opts, true).setAllowInvalid(false).build();
    else if (c.t === 'store' || c.t === 'category') rule = listRule_(ss, c.t, lists, false);
    else if (c.t === 'product' || c.t === 'vendor') rule = listRule_(ss, c.t, lists, true);
    else if (c.t === 'date') rule = SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).setHelpText('A date, e.g. 2026-12-21').build();
    if (rule) col.setDataValidation(rule);
  });
  sh.getRange(2, cDel + 1, n + BLANK_ROWS, 1).insertCheckboxes();
  sh.getRange(2, cStat + 1, n + BLANK_ROWS, 1).setFontColor('#b45309');

  // hashes of what is in the sheet now (read back, so they match what an edit check will see)
  if (n) {
    var at2 = {};
    headers.forEach(function (h, i) { at2[h] = i; });
    var back = sh.getRange(2, 1, n, W).getValues();
    var hs = back.map(function (row) {
      var st = String(row[cStat] || '');
      if (st.charAt(0) === '⚠' || st.charAt(0) === '…') return [row[cH]]; // still unsent: keep old hash
      return [String(row[cID]) ? hash_(readRow_(row, at2, tab, tz)) : ''];
    });
    sh.getRange(2, cH + 1, n, 1).setValues(hs);
  }

  if (fresh) {
    sh.setColumnWidths(1, W, 120);
    tab.cols.forEach(function (c, i) { if (c.t === 'product' || c.h === 'Product' || c.h === 'Notes') sh.setColumnWidth(i + 1, 260); });
    sh.setColumnWidth(cDel + 1, 70);
    sh.setColumnWidth(cStat + 1, 220);
  }
  sh.hideColumns(cID + 1);
  sh.hideColumns(cH + 1);
}

function listRule_(ss, type, lists, allowNew) {
  var names = { store: 1, product: 2, vendor: 3, category: 4 };
  var sh = ss.getSheetByName(LISTS);
  var len = Math.max(1, (lists[type] || []).length);
  var range = sh.getRange(2, names[type], len, 1);
  return SpreadsheetApp.newDataValidation().requireValueInRange(range, true).setAllowInvalid(allowNew)
    .setHelpText(allowNew ? 'Pick from the list, or type a new name to add it to the app' : 'Pick from the list').build();
}

function writeLists_(ss, lists) {
  var sh = ss.getSheetByName(LISTS) || ss.insertSheet(LISTS);
  var cols = ['store', 'product', 'vendor', 'category'];
  var max = 1;
  cols.forEach(function (k) { max = Math.max(max, (lists[k] || []).length); });
  if (sh.getMaxRows() < max + 1) sh.insertRowsAfter(sh.getMaxRows(), max + 1 - sh.getMaxRows());
  sh.clearContents();
  var out = [['Stores', 'Products', 'Vendors', 'Categories']];
  for (var i = 0; i < max; i++) out.push(cols.map(function (k) { return (lists[k] || [])[i] || ''; }));
  sh.getRange(1, 1, out.length, 4).setNumberFormat('@').setValues(out);
  if (!sh.isSheetHidden()) sh.hideSheet();
}

function writeReadme_(ss) {
  if (ss.getSheetByName(README)) return;
  var sh = ss.insertSheet(README, 0);
  var lines = [
    ['Daraz Ledger ⇄ Google Sheets'],
    [''],
    ['• The "App · " tabs are connected to your Daraz Ledger app. Change them here, or in the app – both stay the same.'],
    ['• Add: type in an empty row at the bottom of a tab. Pick Store, Product, Vendor from the drop-downs (a new product or vendor name is added to the app).'],
    ['• Edit: change any white cell. Grey columns are worked out by the app (e.g. Total).'],
    ['• Delete: tick "Delete?" on the row. (Deleting the row itself does not delete it in the app – it comes back on the next sync.)'],
    ['• "Sync status" shows ✓ saved, … what is still missing, or ⚠ what to fix.'],
    ['• With auto-sync on, your edits go to the app straight away, and app changes show here within 5 minutes. Menu: Daraz Ledger → Sync now for an instant refresh.'],
    ['• Dates: YYYY-MM-DD (e.g. 2026-12-21). Ad spend month: YYYY-MM.'],
    ['• Your other tabs are never read or changed by the app.'],
  ];
  sh.getRange(1, 1, lines.length, 1).setValues(lines);
  sh.getRange(1, 1).setFontSize(16).setFontWeight('bold');
  sh.setColumnWidth(1, 900);
}

// ---------------------------------------------------------------- server

function getSchema_(fresh) {
  var props = PropertiesService.getDocumentProperties();
  var cached = props.getProperty('LEDGER_SCHEMA');
  if (cached && !fresh) return JSON.parse(cached);
  var res = call_({ action: 'schema' });
  if (!res.ok) throw new Error(res.error);
  props.setProperty('LEDGER_SCHEMA', JSON.stringify(res.tabs));
  return res.tabs;
}

function call_(body) {
  var key = PropertiesService.getDocumentProperties().getProperty('LEDGER_KEY');
  if (!key) return { ok: false, error: 'Not connected yet. Use Daraz Ledger → Connect sync key.' };
  body.sheet = SpreadsheetApp.getActive().getName();
  var resp = UrlFetchApp.fetch(LEDGER_URL, {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-sync-key': key }, payload: JSON.stringify(body),
  });
  var out;
  try { out = JSON.parse(resp.getContentText()); } catch (e) { out = { error: 'The app did not answer (' + resp.getResponseCode() + ')' }; }
  if (resp.getResponseCode() >= 300 && out.ok === undefined) out.ok = false;
  if (out.error) out.ok = false;
  return out;
}
