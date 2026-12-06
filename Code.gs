/**
 * IT Help Desk & Asset Register — Google Apps Script backend
 * Author: Ahmed Alrayah Suliman
 * Data lives in this spreadsheet: Employees, Assets, Tickets, Notes, Attachments, Settings.
 * Attachments are saved as files in a Drive folder named "IT Ticket Attachments" owned by the deploying account.
 */

function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('الدعم الفني IT')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/* ---------- helpers ---------- */
function sh_(name) {
  var s = SpreadsheetApp.getActive().getSheetByName(name);
  if (!s) throw new Error('الورقة غير موجودة: ' + name);
  return s;
}
function table_(name) {
  var s = sh_(name), v = s.getDataRange().getValues(), h = v.shift().map(String);
  return { sheet: s, h: h, rows: v.map(function (r, i) {
    var o = { _row: i + 2 };
    h.forEach(function (k, j) { var x = r[j]; o[k] = x instanceof Date ? x.getTime() : x; });
    return o;
  }) };
}
function ensureCols_(name, cols) {
  var s = sh_(name), h = s.getRange(1, 1, 1, Math.max(1, s.getLastColumn())).getValues()[0].map(String);
  cols.forEach(function (c) { if (h.indexOf(c) < 0) { h.push(c); s.getRange(1, h.length).setValue(c); } });
}
function isDone_(st) { return st === 'تم الحل' || st === 'مغلق'; }
function s_(v) { return v === null || v === undefined ? '' : String(v).trim(); }
function col_(t, name) { var i = t.h.indexOf(name); if (i < 0) throw new Error('عمود غير موجود: ' + name); return i + 1; }
function setting_(k) {
  var r = table_('Settings').rows.filter(function (x) { return s_(x.Key) === k; })[0];
  return r ? s_(r.Value) : '';
}
function defPass_() { return setting_('DefaultPassword') || '123456789'; }
function hash_(email, pw) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, 'itdesk1|' + email.toLowerCase() + '|' + pw, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function newSession_(o) {
  var t = Utilities.getUuid();
  CacheService.getScriptCache().put('s_' + t, JSON.stringify(o), 21600);
  return t;
}
function session_(tok) {
  var v = tok && CacheService.getScriptCache().get('s_' + tok);
  if (!v) throw new Error('SESSION');
  return JSON.parse(v);
}
function admin_(tok) { var s = session_(tok); if (!s.admin) throw new Error('غير مصرح'); return s; }
function empRow_(key) {
  var t = table_('Employees');
  return { t: t, e: t.rows.filter(function (r) { return s_(r.EmpKey) === key; })[0] };
}
function cleanEmp_(e) {
  return { key: s_(e.EmpKey), staffId: s_(e['Staff ID']), name: s_(e.Name), job: s_(e.Job), loc: s_(e.Location), email: s_(e.Email).toLowerCase(), changed: !!s_(e['Password Hash']) };
}
function cleanAsset_(a) {
  return { key: s_(a.EmpKey), type: s_(a.Type), sn: s_(a['Serial / Number']), tag: s_(a['Tag / Description']), fee: Number(a['Fee SAR']) || 0, loc: s_(a.Location), holder: s_(a.Holder) };
}
function tickets_(filterKey) {
  var notes = table_('Notes').rows, byNo = {}, atts = attsByTicket_();
  notes.forEach(function (n) { var k = s_(n['Ticket No']); (byNo[k] = byNo[k] || []).push({ at: n.Time, by: s_(n.By), text: s_(n.Text) }); });
  return table_('Tickets').rows.filter(function (r) { return s_(r['Ticket No']) && (!filterKey || s_(r.EmpKey) === filterKey); })
    .map(function (r) {
      var no = s_(r['Ticket No']);
      return { id: no, createdAt: r.Created, empKey: s_(r.EmpKey), empName: s_(r.Employee), staffId: s_(r['Staff ID']), email: s_(r.Email), loc: s_(r.Location),
        type: s_(r.Type) || 'بلاغ عطل', subject: s_(r.Subject), category: s_(r.Category), priority: s_(r.Priority), asset: s_(r.Asset), phone: s_(r.Phone), desc: s_(r.Description), status: s_(r.Status) || 'جديد',
        updatedAt: r.Updated, closedAt: r.Closed || null, rating: Number(r.Rating) || 0, notes: byNo[no] || [], files: atts[no] || [] };
    }).sort(function (a, b) { return (b.createdAt || 0) - (a.createdAt || 0); });
}

/* ---------- attachments ---------- */
var ATT_MAX_FILES = 5, ATT_MAX_BYTES = 10 * 1024 * 1024;
function attSheet_() {
  var ss = SpreadsheetApp.getActive(), s = ss.getSheetByName('Attachments');
  if (!s) { s = ss.insertSheet('Attachments'); s.appendRow(['Ticket No', 'Time', 'By', 'File Name', 'Type', 'Size KB', 'File ID', 'Drive Link']); s.setFrozenRows(1); }
  return s;
}
function attFolder_() {
  var p = PropertiesService.getScriptProperties(), id = p.getProperty('ATT_FOLDER');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  var f = DriveApp.createFolder('IT Ticket Attachments'); p.setProperty('ATT_FOLDER', f.getId()); return f;
}
function saveFiles_(no, by, files) {
  files = files || [];
  if (!files.length) return 0;
  if (files.length > ATT_MAX_FILES) throw new Error('الحد الأقصى ' + ATT_MAX_FILES + ' مرفقات للطلب.');
  var blobs = files.map(function (f) {
    var bytes = Utilities.base64Decode(String(f.data || ''));
    if (!bytes.length) throw new Error('الملف فارغ: ' + s_(f.name));
    if (bytes.length > ATT_MAX_BYTES) throw new Error('حجم الملف أكبر من 10 ميجابايت: ' + s_(f.name));
    var name = s_(f.name).replace(/[\\/:*?"<>|]/g, '_').slice(0, 120) || 'file';
    return { blob: Utilities.newBlob(bytes, s_(f.mime) || 'application/octet-stream', no + ' - ' + name), name: name, size: bytes.length };
  });
  var folder = attFolder_(), sh = attSheet_(), now = new Date();
  blobs.forEach(function (b) {
    var file = folder.createFile(b.blob);
    sh.appendRow([no, now, by, b.name, file.getMimeType(), Math.ceil(b.size / 1024), file.getId(), file.getUrl()]);
  });
  return blobs.length;
}
function attsByTicket_() {
  var s = SpreadsheetApp.getActive().getSheetByName('Attachments'), by = {};
  if (!s || s.getLastRow() < 2) return by;
  table_('Attachments').rows.forEach(function (r) {
    var k = s_(r['Ticket No']); if (!k) return;
    (by[k] = by[k] || []).push({ id: s_(r['File ID']), name: s_(r['File Name']), mime: s_(r.Type), kb: Number(r['Size KB']) || 0, at: r.Time, by: s_(r.By) });
  });
  return by;
}
// returns the file content (base64) so the page can show it or save it; employees only reach their own tickets
function getAttachment(tok, fileId) {
  var s = session_(tok), row = table_('Attachments').rows.filter(function (r) { return s_(r['File ID']) === s_(fileId); })[0];
  if (!row) throw new Error('المرفق غير موجود.');
  if (!s.admin) {
    var t = table_('Tickets').rows.filter(function (r) { return s_(r['Ticket No']) === s_(row['Ticket No']); })[0];
    if (!t || s_(t.EmpKey) !== s.emp) throw new Error('غير مصرح');
  }
  var b = DriveApp.getFileById(fileId).getBlob();
  return { name: s_(row['File Name']), mime: b.getContentType(), data: Utilities.base64Encode(b.getBytes()), url: s.admin ? s_(row['Drive Link']) : '' };
}

/* ---------- auth ---------- */
// user account = the part of the email before @ (user.name); the full email also works
function findUser_(rows, u) {
  u = s_(u).toLowerCase(); if (!u) return null;
  return rows.filter(function (r) {
    var em = s_(r.Email).toLowerCase();
    return em && (em === u || em.split('@')[0] === u);
  })[0] || null;
}
function login(email, pw) {
  email = s_(email).toLowerCase(); pw = String(pw || '');
  if (email && email === setting_('AdminUser').toLowerCase()) {
    if (pw !== setting_('AdminPassword')) return { ok: false, code: 'bad_admin', msg: 'كلمة مرور المسؤول غير صحيحة.' };
    return { ok: true, admin: true, token: newSession_({ admin: true }) };
  }
  var e = findUser_(table_('Employees').rows, email);
  if (!e) return { ok: false, code: 'no_email', msg: 'حساب المستخدم غير مسجّل. تواصل مع الدعم الفني.' };
  email = s_(e.Email).toLowerCase();
  var ph = s_(e['Password Hash']);
  if (!ph) {
    if (pw !== defPass_()) return { ok: false, code: 'bad_pw', msg: 'كلمة المرور غير صحيحة.' };
    return { ok: true, mustChange: true, token: newSession_({ emp: s_(e.EmpKey) }) };
  }
  if (hash_(email, pw) !== ph) return { ok: false, code: 'bad_pw', msg: 'كلمة المرور غير صحيحة.' };
  return { ok: true, token: newSession_({ emp: s_(e.EmpKey) }) };
}
function changePassword(tok, pw) {
  var s = session_(tok); pw = String(pw || '');
  if (!s.emp) throw new Error('غير مصرح');
  if (pw.length < 6) return { ok: false, code: 'short', msg: 'كلمة المرور قصيرة، 6 خانات على الأقل.' };
  if (pw === defPass_()) return { ok: false, code: 'same_default', msg: 'اختر كلمة مرور غير ' + defPass_() + '.' };
  var x = empRow_(s.emp); if (!x.e) throw new Error('SESSION');
  x.t.sheet.getRange(x.e._row, col_(x.t, 'Password Hash')).setValue(hash_(s_(x.e.Email), pw));
  return { ok: true };
}
function forgotPassword(email) {
  email = s_(email).toLowerCase();
  var t = table_('Employees'), e = findUser_(t.rows, email);
  if (!e) return { ok: false, code: 'no_email', msg: 'حساب المستخدم غير مسجّل.' };
  t.sheet.getRange(e._row, col_(t, 'Password Hash')).clearContent();
  return { ok: true, msg: 'تمت إعادة كلمة المرور إلى ' + defPass_() + '. ادخل بها وسيُطلب منك تغييرها.' };
}

/* ---------- employee ---------- */
function myData(tok) {
  var s = session_(tok); if (!s.emp) throw new Error('غير مصرح');
  var x = empRow_(s.emp); if (!x.e) throw new Error('SESSION');
  var assets = table_('Assets').rows.filter(function (a) { return s_(a.EmpKey) === s.emp; }).map(cleanAsset_);
  return { emp: cleanEmp_(x.e), assets: assets, tickets: tickets_(s.emp) };
}
function createTicket(tok, t) {
  var s = session_(tok); if (!s.emp) throw new Error('غير مصرح');
  var e = empRow_(s.emp).e; if (!e) throw new Error('SESSION');
  if (!s_(t.asset)) throw new Error('اختر الجهاز أو العهدة المعنية.');
  if (!s_(t.category) || !s_(t.subject)) throw new Error('اختر التصنيف ونوع المشكلة.');
  if (['عاجلة', 'عالية', 'عادية', 'منخفضة'].indexOf(s_(t.priority)) < 0) throw new Error('الأولوية غير صحيحة.');
  if (s_(t.desc).length < 10) throw new Error('اكتب وصفاً واضحاً للمشكلة (10 أحرف على الأقل).');
  if (!/^\+?[0-9 ]{9,15}$/.test(s_(t.phone))) throw new Error('اكتب رقم تواصل صحيحاً.');
  if ((t.files || []).length > ATT_MAX_FILES) throw new Error('الحد الأقصى ' + ATT_MAX_FILES + ' مرفقات للطلب.');
  var no, lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    ensureCols_('Tickets', ['Type', 'Subject', 'Rating']);
    var tt = table_('Tickets'), max = 0;
    tt.rows.forEach(function (r) { var m = /(\d+)$/.exec(s_(r['Ticket No'])); if (m) max = Math.max(max, +m[1]); });
    no = 'T-' + ('0000' + (max + 1)).slice(-4); var now = new Date();
    var rec = { 'Ticket No': no, Created: now, EmpKey: s.emp, Employee: s_(e.Name), 'Staff ID': s_(e['Staff ID']), Email: s_(e.Email), Location: s_(e.Location),
      Category: s_(t.category), Priority: s_(t.priority), Asset: s_(t.asset), Phone: s_(t.phone) ? "'" + s_(t.phone) : '', Description: s_(t.desc).slice(0, 4000), Status: 'جديد', Updated: now, Closed: '', Type: s_(t.type) || 'بلاغ عطل', Subject: s_(t.subject).slice(0, 200) };
    tt.sheet.appendRow(tt.h.map(function (k) { return rec[k] === undefined ? '' : rec[k]; }));
  } finally { lock.releaseLock(); }
  var n = 0;
  try { n = saveFiles_(no, s_(e.Name), t.files); }
  catch (err) { return { ok: true, id: no, fileError: String(err.message || err) }; }
  return { ok: true, id: no, files: n };
}
function addNote(tok, no, text, status) {
  var s = session_(tok), tt = table_('Tickets');
  var r = tt.rows.filter(function (x) { return s_(x['Ticket No']) === no; })[0];
  if (!r) throw new Error('الطلب غير موجود');
  if (!s.admin && s_(r.EmpKey) !== s.emp) throw new Error('غير مصرح');
  text = s_(text).slice(0, 4000);
  var cur = s_(r.Status) || 'جديد', next = cur;
  if (s.admin && status) next = status;
  if (s.admin && status && ['جديد', 'قيد المعالجة', 'بانتظار الموظف', 'تم الحل', 'مغلق'].indexOf(status) < 0) next = cur;
  if (!s.admin) {
    if (status === 'مغلق' && isDone_(cur)) next = 'مغلق';
    else if (status === 'قيد المعالجة' && isDone_(cur)) next = 'قيد المعالجة';
    else if (cur === 'بانتظار الموظف' && text) next = 'قيد المعالجة';
  }
  var now = new Date();
  if (text) sh_('Notes').appendRow([no, now, s.admin ? 'الدعم الفني' : s_(r.Employee), text]);
  if (next !== cur) {
    tt.sheet.getRange(r._row, col_(tt, 'Status')).setValue(next);
    if (isDone_(next) && !isDone_(cur)) tt.sheet.getRange(r._row, col_(tt, 'Closed')).setValue(now);
    if (!isDone_(next)) tt.sheet.getRange(r._row, col_(tt, 'Closed')).setValue('');
  }
  tt.sheet.getRange(r._row, col_(tt, 'Updated')).setValue(now);
  return { ok: true };
}

function rateTicket(tok, no, stars) {
  var s = session_(tok); if (!s.emp) throw new Error('غير مصرح');
  stars = Math.max(1, Math.min(5, Math.round(Number(stars) || 0)));
  var tt = table_('Tickets');
  if (tt.h.indexOf('Rating') < 0) { tt.sheet.getRange(1, tt.h.length + 1).setValue('Rating'); tt = table_('Tickets'); }
  var r = tt.rows.filter(function (x) { return s_(x['Ticket No']) === no; })[0];
  if (!r || s_(r.EmpKey) !== s.emp) throw new Error('غير مصرح');
  if (!isDone_(s_(r.Status))) throw new Error('يمكن التقييم بعد حل الطلب');
  tt.sheet.getRange(r._row, col_(tt, 'Rating')).setValue(stars);
  return { ok: true };
}

function updateTicket(tok, no, f) {
  admin_(tok);
  var tt = table_('Tickets'), r = tt.rows.filter(function (x) { return s_(x['Ticket No']) === no; })[0];
  if (!r) throw new Error('الطلب غير موجود');
  if (f.priority && ['منخفضة', 'عادية', 'عالية', 'عاجلة'].indexOf(f.priority) >= 0) tt.sheet.getRange(r._row, col_(tt, 'Priority')).setValue(f.priority);
  if (f.category) tt.sheet.getRange(r._row, col_(tt, 'Category')).setValue(s_(f.category));
  tt.sheet.getRange(r._row, col_(tt, 'Updated')).setValue(new Date());
  return { ok: true };
}

/* ---------- admin ---------- */
function adminData(tok) {
  admin_(tok);
  var assets = table_('Assets').rows.map(cleanAsset_), byKey = {}, shared = [];
  assets.forEach(function (a) { if (a.key) (byKey[a.key] = byKey[a.key] || []).push(a); else shared.push(a); });
  var emps = table_('Employees').rows.filter(function (e) { return s_(e.EmpKey) || s_(e.Name); }).map(function (e) {
    var c = cleanEmp_(e); c.assets = byKey[c.key] || []; return c;
  });
  return { emps: emps, shared: shared, tickets: tickets_(null) };
}
function saveEmployee(tok, emp) {
  admin_(tok);
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    var t = table_('Employees'), email = s_(emp.email).toLowerCase(), key = s_(emp.key);
    if (!s_(emp.name)) throw new Error('الاسم مطلوب.');
    var dup = email && t.rows.filter(function (r) { return s_(r.Email).toLowerCase() === email && s_(r.EmpKey) !== key; })[0];
    if (dup) throw new Error('هذا الإيميل مسجّل لموظف آخر: ' + s_(dup.Name));
    var e = key && t.rows.filter(function (r) { return s_(r.EmpKey) === key; })[0];
    if (!key) key = 'E' + Date.now().toString(36).toUpperCase();
    var vals = { EmpKey: key, 'Staff ID': s_(emp.staffId), Name: s_(emp.name), Job: s_(emp.job), Location: s_(emp.loc), Email: email };
    if (e) {
      t.h.forEach(function (k, j) { if (k in vals) t.sheet.getRange(e._row, j + 1).setValue(vals[k]); });
      if (email !== s_(e.Email).toLowerCase()) t.sheet.getRange(e._row, col_(t, 'Password Hash')).clearContent();
    } else {
      t.sheet.appendRow(t.h.map(function (k) { return k in vals ? vals[k] : ''; }));
    }
    var at = table_('Assets');
    at.rows.filter(function (a) { return s_(a.EmpKey) === key; }).map(function (a) { return a._row; })
      .sort(function (a, b) { return b - a; }).forEach(function (r) { at.sheet.deleteRow(r); });
    (emp.assets || []).forEach(function (a) {
      if (!s_(a.sn) && !s_(a.tag)) return;
      var rec = { EmpKey: key, 'Employee Name': s_(emp.name), Type: s_(a.type), 'Serial / Number': s_(a.sn), 'Tag / Description': s_(a.tag), 'Fee SAR': a.fee || '', Location: s_(a.loc), Holder: s_(a.holder) };
      at.sheet.appendRow(at.h.map(function (k) { return rec[k] === undefined ? '' : rec[k]; }));
    });
    return { ok: true, key: key };
  } finally { lock.releaseLock(); }
}
function resetPassword(tok, key) {
  admin_(tok);
  var x = empRow_(key); if (!x.e) throw new Error('الموظف غير موجود');
  x.t.sheet.getRange(x.e._row, col_(x.t, 'Password Hash')).clearContent();
  return { ok: true };
}
function deleteEmployee(tok, key) {
  admin_(tok);
  var x = empRow_(key); if (!x.e) return { ok: true };
  var at = table_('Assets');
  at.rows.filter(function (a) { return s_(a.EmpKey) === key; }).map(function (a) { return a._row; })
    .sort(function (a, b) { return b - a; }).forEach(function (r) { at.sheet.deleteRow(r); });
  x.t.sheet.deleteRow(x.e._row);
  return { ok: true };
}
