/* JMG HR Portal — database.js
   The employee database page: every employee's HR file, their papers in Drive, and the Excel import. */
(function () {
'use strict';
const A = App;
const { $, $$, esc, t, call, icon, toast, errMsg, setBusy, fmtNum } = A;
const nm = A.nm, PR = window.Payroll;

let me = null, data = null;
const f = { q: '', dept: '' };
const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
const pad = n => String(n).padStart(2, '0');

/* ---------- small helpers ---------- */
const fmtBytes = n => {
  n = Number(n) || 0;
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return Math.round(n / 1024) + ' KB';
  return (Math.round(n / 1048576 * 10) / 10) + ' MB';
};
const isoD = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/* The Egyptian national ID: 2 or 3, then yy mm dd, then the governorate, then a serial whose last digit
   says the gender (odd = male). Reading it here saves typing the date of birth and the gender twice. */
function nidInfo(v) {
  const d = String(v || '').replace(/\D/g, '');
  if (d.length !== 14) return null;
  const c = Number(d.charAt(0));
  if (c !== 2 && c !== 3) return null;
  const y = (c === 2 ? 1900 : 2000) + Number(d.substr(1, 2)), m = Number(d.substr(3, 2)), dd = Number(d.substr(5, 2));
  if (!(m >= 1 && m <= 12) || !(dd >= 1 && dd <= 31)) return null;
  return { birth: `${y}-${pad(m)}-${pad(dd)}`, gender: Number(d.charAt(12)) % 2 ? 'male' : 'female' };
}
const nidTxt = v => String(v || '').replace(/\D/g, '');
const dateTxt = v => (v ? String(v) : '');
/* An ID card that has expired, or is about to: the one thing in this page that needs acting on. */
function idState(v) {
  if (!v) return null;
  const exp = new Date(String(v) + 'T12:00:00');
  if (isNaN(exp)) return null;
  const days = Math.round((exp - new Date(new Date().toDateString())) / 864e5);
  if (days < 0) return { kind: 'bad', label: t('db_id_expired') };
  if (days <= 60) return { kind: 'warn', label: t('db_id_soon'), days };
  return null;
}
const ENUM = { gender: ['male', 'female'], religion: ['muslim', 'christian', 'other'], marital: ['single', 'married', 'divorced', 'widowed'], military: ['done', 'exempt', 'postponed', 'na'] };
const PREF = { gender: 'g_', religion: 'r_', marital: 'm_', military: 'mil_' };
const enumTxt = (k, v) => (v ? t(PREF[k] + v) : '');
const enumOpts = (k, v) => opt('', '-', !v) + ENUM[k].map(x => opt(x, t(PREF[k] + x), x === v)).join('');

/* ---------- what counts as a complete record ---------- */
const CORE = ['nameAr', 'jobTitle', 'department', 'hireDate', 'mobile', 'nationalId', 'birthDate'];
const fill = d => {
  if (!d) return 0;
  const n = CORE.filter(k => String(d[k] || '').trim() !== '').length;
  return n / CORE.length;
};
const stateOf = r => (!r.data || !fill(r.data) ? 'none' : fill(r.data) >= 1 ? 'ok' : 'part');

/* ---------- render ---------- */
/* Searching "18" must not bury employee 18 under 118: an exact code wins, then a code that starts with it. */
function codeRank(code, q) {
  if (!q) return 0;
  const c = String(code || '').toLowerCase().replace(/\s+/g, '');
  return c === q ? 0 : c.indexOf(q) === 0 ? 1 : 2;
}
function visible() {
  const q = f.q.trim().toLowerCase();
  const qk = q.replace(/\s+/g, '');
  return data.rows.filter(r => {
    if (f.dept && r.department !== f.dept) return false;
    if (!q) return true;
    const d = r.data || {};
    return [r.name, r.nameAr, r.nameEn, r.code, r.jobTitle, d.nationalId, d.mobile, d.mobile2, d.emergency, d.email, d.address, d.address2, d.qualification, d.simNote, d.laptopNote, d.pcNote, d.equipNotes]
      .some(x => String(x || '').toLowerCase().indexOf(q) > -1);
  }).sort((a, b) => (qk ? codeRank(a.code, qk) - codeRank(b.code, qk) : 0));
}
function renderStats() {
  const rows = data.rows;
  const done = rows.filter(r => stateOf(r) === 'ok').length;
  const sub = $('#dbSub');
  if (sub) sub.textContent = t('db_count_all', { n: fmtNum(rows.length), done: fmtNum(done) });
  A.countUp($('#sAll'), rows.length);
  A.countUp($('#sDone'), done);
  A.countUp($('#sMiss'), rows.length - done);
  A.countUp($('#sDocs'), rows.reduce((n, r) => n + (r.docs || 0), 0));
}
const EQ = [['sim', 'eq_sim', 'Sim'], ['laptop', 'eq_laptop', 'Laptop'], ['pc', 'eq_pc', 'Pc']];
const eqList = d => EQ.filter(([k]) => d && d[k]).map(([, lab]) => t(lab)).join('، ');
const eqLine = d => { const s = eqList(d); return s ? `<span class="sm eq-line">${esc(s)}</span>` : ''; };
const eqRow = (key, lab, on, note) => `<div class="eq-row">
  <label class="check"><input type="checkbox" id="d${key}"${on ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t(lab))}</span></label>
  <input class="input" id="d${key}Note" maxlength="200" placeholder="${esc(t('eq_note_ph'))}" value="${esc(note || '')}">
</div>`;
function rowHTML(r, i) {
  const st = stateOf(r), d = r.data || {};
  const ids = idState(d.idExpiry);
  const badge = st === 'ok' ? `<span class="badge Approved">${esc(t('db_state_ok'))}</span>`
    : st === 'part' ? `<span class="badge Pending">${esc(t('db_state_part'))}</span>`
    : `<span class="badge moff">${esc(t('db_state_none'))}</span>`;
  return `<tr style="--i:${Math.min(i, 10)}" data-open="${esc(r.code)}" tabindex="0">
    <td><span class="nm">${esc(nm(r) || r.code)}</span><span class="sm">${esc(r.code)}${r.jobTitle ? ' - ' + esc(r.jobTitle) : ''}${r.orphan ? ' - ' + esc(t('db_orphan')) : ''}</span>${eqLine(d)}</td>
    <td>${esc(d.mobile || '-')}${d.mobile2 ? `<span class="sm">${esc(d.mobile2)}</span>` : ''}</td>
    <td class="num">${esc(nidTxt(d.nationalId) || '-')}</td>
    <td>${d.idExpiry ? `<span class="num">${esc(dateTxt(d.idExpiry))}</span>${ids ? `<span class="sm" style="color:var(--${ids.kind === 'bad' ? 'bad' : 'warn'})">${esc(ids.label)}${ids.days != null ? ' - ' + esc(t('db_days_left', { n: ids.days })) : ''}</span>` : ''}` : '-'}</td>
    <td>${r.docs ? `<span class="db-files">${icon('file', 14)}${esc(r.docs)}</span>` : '<span class="sm">-</span>'}</td>
    <td>${badge}</td>
    <td><button class="btn btn-soft btn-xs" data-open="${esc(r.code)}">${icon('id', 14)}${esc(t('db_open'))}</button></td>
  </tr>`;
}
function renderList() {
  const rows = visible(), box = $('#dbList');
  if (!rows.length) { box.innerHTML = `<section class="card reveal"><div class="empty">${esc(t('db_empty'))}</div></section>`; return; }
  const groups = {}, order = [];
  rows.forEach(r => {
    const k = r.department || '';
    if (!groups[k]) { groups[k] = []; order.push(k); }
    groups[k].push(r);
  });
  order.sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)));
  box.innerHTML = order.map((k, gi) => {
    const qk = f.q.trim().toLowerCase().replace(/\s+/g, '');
    const list = groups[k].sort((a, b) => (qk ? codeRank(a.code, qk) - codeRank(b.code, qk) : 0) || String(nm(a)).localeCompare(String(nm(b))));
    return `<section class="card reveal db-group">
      <div class="card-h"><div><h3>${esc(k || t('db_no_dept'))}<span class="db-count">${icon('users', 13)}${list.length}</span></h3></div></div>
      <div class="tbl-wrap">
        <table class="tbl tbl-wide tbl-card">
          <thead><tr><th data-i18n="db_col_name">الموظف</th><th data-i18n="db_col_mobile">الموبايل</th><th data-i18n="db_col_nid">الرقم القومي</th><th data-i18n="db_col_expiry">انتهاء البطاقة</th><th data-i18n="db_col_docs">الملفات</th><th data-i18n="db_col_state">البيانات</th><th data-i18n="th_action">تعمل إيه</th></tr></thead>
          <tbody>${list.map(rowHTML).join('')}</tbody>
        </table>
      </div>
    </section>`;
  }).join('');
}
function renderAll() {
  if (!data) return;
  renderStats(); renderList();
  $('#tplBtn').innerHTML = icon('download', 18) + esc(t('db_tpl'));
  const rb = $('#repBtn'); if (rb) rb.innerHTML = icon('download', 18) + esc(t('db_report'));
  $('#impBtn').innerHTML = icon('upload', 18) + esc(t('db_import'));
  const r = $('#dbRoot');
  r.hidden = false;
  r.innerHTML = esc(t('db_docs_hint')) + (data.root ? ` <b dir="auto">${esc(data.root)}</b>` : '');
  A.applyI18n();
}
function renderSelects() {
  $('#dlDepts').innerHTML = data.departments.map(d => `<option value="${esc(d)}">`).join('');
  $('#dlTitles').innerHTML = data.titles.map(d => `<option value="${esc(d)}">`).join('');
  const el = $('#dbDept'), cur = el.value;
  el.innerHTML = opt('', t('db_all_depts'), true) + data.departments.map(d => opt(d, d, d === cur)).join('');
  el.value = cur || '';
}
async function load() {
  const key = 'db_' + me.id, hit = A.cache.get(key);
  if (hit && hit.rows) { data = hit; renderSelects(); renderAll(); }
  try { data = await call('empDb'); A.cache.set(key, data); renderSelects(); renderAll(); }
  catch (e) {
    toast(errMsg(e), 'err');
    const sub = $('#dbSub');
    if (sub && !A.quieting()) sub.textContent = t('db_stale', { err: errMsg(e) });   // said on a manual reload, never by the quiet retry
  }
}

/* ---------- the Excel report ----------
   He picks who goes in it and which columns appear, and the file comes straight out of the browser: only the
   ticked columns, in the order below, one row per employee. Nothing is written back to the sheet. */
const REPORT_COLS = [
  ['code', 'db_col_code', r => r.code],
  ['nameAr', 'db_col_name', r => (r.data && r.data.nameAr) || r.nameAr || r.name || ''],
  ['nameEn', 'db_col_name_en', r => (r.data && r.data.nameEn) || r.nameEn || ''],
  ['department', 'db_col_department', r => (r.data && r.data.department) || r.department || ''],
  ['jobTitle', 'db_col_jobtitle', r => (r.data && r.data.jobTitle) || r.jobTitle || ''],
  ['hireDate', 'db_col_hire', r => (r.data && r.data.hireDate) || ''],
  ['email', 'db_col_email', r => (r.data && r.data.email) || ''],
  ['mobile', 'db_col_mobile', r => (r.data && r.data.mobile) || ''],
  ['mobile2', 'db_col_mobile2', r => (r.data && r.data.mobile2) || ''],
  ['emergency', 'db_col_emergency', r => (r.data && r.data.emergency) || ''],
  ['nationalId', 'db_col_nid', r => (r.data && r.data.nationalId) || ''],
  ['idIssue', 'db_col_issue', r => (r.data && r.data.idIssue) || ''],
  ['idExpiry', 'db_col_expiry', r => (r.data && r.data.idExpiry) || ''],
  ['birthDate', 'db_col_birth', r => (r.data && r.data.birthDate) || ''],
  ['address', 'db_col_address', r => (r.data && r.data.address) || ''],
  ['address2', 'db_col_address2', r => (r.data && r.data.address2) || ''],
  ['religion', 'db_col_religion', r => (r.data && r.data.religion) || ''],
  ['gender', 'db_col_gender', r => (r.data && r.data.gender) || ''],
  ['marital', 'db_col_marital', r => (r.data && r.data.marital) || ''],
  ['qualification', 'db_col_qual', r => (r.data && r.data.qualification) || ''],
  ['military', 'db_col_military', r => (r.data && r.data.military) || ''],
  ['sim', 'eq_sim', r => (r.data && r.data.sim ? t('rep_yes') : '')],
  ['laptop', 'eq_laptop', r => (r.data && r.data.laptop ? t('rep_yes') : '')],
  ['pc', 'eq_pc', r => (r.data && r.data.pc ? t('rep_yes') : '')],
  ['simNote', 'db_col_sim_note', r => (r.data && r.data.simNote) || ''],
  ['laptopNote', 'db_col_laptop_note', r => (r.data && r.data.laptopNote) || ''],
  ['pcNote', 'db_col_pc_note', r => (r.data && r.data.pcNote) || ''],
  ['equipNotes', 'db_col_equip_notes', r => (r.data && r.data.equipNotes) || ''],
  ['docs', 'db_col_docs', r => String(r.docs || 0)],
  ['status', 'db_col_state', r => (r.orphan ? t('db_orphan') : t('st_' + (r.status || 'Active')))]
];
const REPORT_DEFAULT = ['nameAr', 'department', 'jobTitle', 'mobile', 'hireDate'];
function reportDialog() {
  if (!data) { toast(t('loading_data'), 'err'); return; }
  const rows = data.rows;
  const picked = {}; REPORT_DEFAULT.forEach(k => { picked[k] = true; });
  const who = { mode: 'all', ids: {} };
  const colBox = (k, on) => `<label class="check chk-sm"><input type="checkbox" value="${esc(k)}" data-col="${esc(k)}"${on ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t(REPORT_COLS.find(c => c[0] === k)[1]))}</span></label>`;
  const m = A.modal({
    title: t('db_report'),
    body: `<div class="form">
        <div class="field"><label>${esc(t('rep_who'))}</label>
          <div class="tabs" id="repWho"><button type="button" class="on" data-who="all">${esc(t('rep_all'))}</button><button type="button" data-who="shown">${esc(t('rep_shown'))}</button><button type="button" data-who="pick">${esc(t('rep_pick'))}</button></div>
        </div>
        <div class="field" id="repPickWrap" hidden>
          <input class="input" id="repQ" placeholder="${esc(t('rep_search'))}" autocomplete="off">
          <div class="chk-grid" id="repPeople" style="max-height:190px;overflow:auto;margin-top:8px">
            ${rows.map(r => `<label class="check chk-sm"><input type="checkbox" value="${esc(r.code)}" data-person><span class="box">${CHECK}</span><span>${esc(nm(r) || r.code)}</span></label>`).join('')}
          </div>
        </div>
        <div class="field"><label>${esc(t('rep_cols'))}</label>
          <div style="display:flex;gap:8px;margin-bottom:6px"><button class="btn btn-soft btn-xs" type="button" id="repAllCols">${esc(t('rep_cols_all'))}</button><button class="btn btn-soft btn-xs" type="button" id="repNoCols">${esc(t('rep_cols_none'))}</button></div>
          <div class="chk-grid" id="repCols">${REPORT_COLS.map(c => colBox(c[0], picked[c[0]])).join('')}</div>
        </div>
        <div class="hint" id="repCount"></div>
      </div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('rep_download'), cls: 'btn-gold', onClick: ov => downloadReport(ov, who) }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
  const count = () => {
    const n = who.mode === 'all' ? rows.length : who.mode === 'shown' ? visible().length : Object.keys(who.ids).length;
    const c = $('#repCount', m.el); if (c) c.textContent = t('rep_count', { n: fmtNum(n), cols: String($$('#repCols input:checked', m.el).length) });
  };
  $$('#repWho button', m.el).forEach(b => b.addEventListener('click', () => {
    who.mode = b.dataset.who;
    $$('#repWho button', m.el).forEach(x => x.classList.toggle('on', x === b));
    $('#repPickWrap', m.el).hidden = who.mode !== 'pick';
    count();
  }));
  $('#repPeople', m.el).addEventListener('change', e => {
    const c = e.target.closest('[data-person]'); if (!c) return;
    if (c.checked) who.ids[c.value] = 1; else delete who.ids[c.value];
    count();
  });
  $('#repQ', m.el).addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    $$('#repPeople label', m.el).forEach(l => { l.hidden = !!q && l.textContent.toLowerCase().indexOf(q) < 0; });
  });
  $('#repAllCols', m.el).addEventListener('click', () => { $$('#repCols input', m.el).forEach(i => { i.checked = true; }); count(); });
  $('#repNoCols', m.el).addEventListener('click', () => { $$('#repCols input', m.el).forEach(i => { i.checked = false; }); count(); });
  count();
}
async function downloadReport(ov, who) {
  const cols = $$('#repCols input:checked', ov).map(i => i.value);
  if (!cols.length) { toast(t('rep_need_cols'), 'err'); return false; }
  const all = data.rows;
  const list = who.mode === 'all' ? all
    : who.mode === 'shown' ? visible()
    : all.filter(r => who.ids[r.code]);
  if (!list.length) { toast(t('rep_need_people'), 'err'); return false; }
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return false; }
  const order = REPORT_COLS.map(c => c[0]).filter(k => cols.indexOf(k) > -1);
  const head = order.map(k => t(REPORT_COLS.find(c => c[0] === k)[1]));
  const body = list.map(r => order.map(k => { const v = REPORT_COLS.find(c => c[0] === k)[2](r); return String(v == null ? '' : v); }));
  const ws = XLSX.utils.aoa_to_sheet([head].concat(body));
  ws['!cols'] = head.map(h => ({ wch: Math.max(12, Math.min(34, String(h).length + 6)) }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: A.State.lang === 'ar' }] };
  XLSX.utils.book_append_sheet(wb, ws, t('rep_sheet'));
  XLSX.writeFile(wb, t('rep_file') + ' ' + A.isoDate(new Date()) + '.xlsx');
  try { await call('empDbExport', { rows: list.length, columns: order }); } catch (e) { /* the file is already out; the log is a bonus */ }
  return true;
}

/* ---------- one employee's file ---------- */
function field(id, label, value, opts) {
  opts = opts || {};
  const attrs = `id="${id}" class="input"${opts.type ? ` type="${opts.type}"` : ''}${opts.dir ? ` dir="${opts.dir}"` : ''}${opts.list ? ` list="${opts.list}"` : ''}${opts.max ? ` maxlength="${opts.max}"` : ''}${opts.ph ? ` placeholder="${esc(opts.ph)}"` : ''}${opts.auto ? ` autocomplete="${opts.auto}"` : ''}`;
  const v = opts.type === 'date' ? esc(String(value || '').slice(0, 10)) : esc(value == null ? '' : value);
  return `<div class="field"><label for="${id}">${esc(label)}</label><input ${attrs} value="${v}"></div>`;
}
function selectField(id, label, html) {
  return `<div class="field"><label for="${id}">${esc(label)}</label><select class="input" id="${id}">${html}</select></div>`;
}
function docRow(d) {
  return `<div class="db-doc" data-doc="${esc(d.id)}">
    <span class="db-doc-ic">${icon(/^image\//.test(d.mime) ? 'file' : 'file', 18)}</span>
    <span class="db-doc-t"><b dir="auto">${esc(d.name)}</b><small><span dir="ltr">${esc(fmtBytes(d.size))}</span> · <span dir="ltr">${esc(String(d.at || '').slice(0, 10))}</span>${d.type ? ' · ' + esc(d.type) : ''}</small></span>
    ${d.url ? `<a class="btn btn-soft btn-xs" href="${esc(d.url)}" target="_blank" rel="noopener">${icon('download', 14)}${esc(t('db_open'))}</a>` : ''}
    <button class="btn btn-bad btn-xs" type="button" data-deldoc="${esc(d.id)}" title="${esc(t('btn_delete'))}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button>
  </div>`;
}
function renderDocs(box, docs) {
  box.innerHTML = docs.length ? docs.map(docRow).join('') : `<div class="empty" style="padding:18px 8px">${esc(t('db_no_docs'))}</div>`;
}

function openRecord(code, isNew) {
  const r = isNew ? { code: '', nameAr: '', nameEn: '', jobTitle: '', department: '', status: 'New', data: null, docs: 0 }
    : data.rows.filter(x => x.code === code)[0];
  if (!r) return;
  const d = r.data || {};
  const body = `<div class="form">
    ${isNew ? `<div class="row2">${field('dCode', t('f_code'), '', { dir: 'ltr', max: 20 })}<div class="field"><label>&nbsp;</label><span class="hint">${esc(t('db_add_code_hint'))}</span></div></div>`
      : `<p class="hint" id="dLinkState" style="${r.orphan ? 'color:var(--bad)' : ''}">${esc(r.orphan ? t('db_link_none') : t('db_link_ok', { code: r.code }))}</p>`}
    <div class="card-h" style="margin:0"><div><h3>${esc(t('db_sec_basic'))}</h3></div></div>
    <div class="row2">${field('dNameAr', t('f_name_ar'), d.nameAr || r.nameAr || '')}${field('dNameEn', t('f_name_en'), d.nameEn || r.nameEn || '', { dir: 'ltr' })}</div>
    <div class="row2">${field('dTitle', t('f_jobtitle'), d.jobTitle || r.jobTitle || '', { list: 'dlTitles', max: 60 })}${field('dDept', t('f_dept'), d.department || r.department || '', { list: 'dlDepts', max: 40 })}</div>
    <div class="row2">${field('dHire', t('f_hire'), d.hireDate, { type: 'date' })}${field('dEmail', t('f_email'), d.email, { type: 'email', dir: 'ltr' })}</div>
    <div class="card-h" style="margin:6px 0 0"><div><h3>${esc(t('db_sec_contact'))}</h3></div></div>
    <div class="row2">${field('dMob', t('f_mobile'), d.mobile, { type: 'tel', dir: 'ltr' })}${field('dMob2', t('f_mobile2'), d.mobile2, { type: 'tel', dir: 'ltr' })}</div>
    <div class="row2">${field('dEmg', t('f_emergency'), d.emergency, { type: 'tel', dir: 'ltr' })}${field('dAddr', t('f_address'), d.address, { max: 240 })}</div>
    <div class="row2">${field('dAddr2', t('f_address2'), d.address2, { max: 240 })}<div></div></div>
    <div class="card-h" style="margin:6px 0 0"><div><h3>${esc(t('db_sec_personal'))}</h3></div></div>
    <div class="row2">${field('dNid', t('f_nid'), d.nationalId, { dir: 'ltr', max: 14 })}${field('dBirth', t('f_birth'), d.birthDate, { type: 'date' })}</div>
    <span class="hint">${esc(t('db_nid_hint'))}</span>
    <div class="row2">${selectField('dGender', t('f_gender'), enumOpts('gender', d.gender))}${selectField('dMarital', t('f_marital'), enumOpts('marital', d.marital))}</div>
    <div class="row2">${selectField('dRelig', t('f_religion'), enumOpts('religion', d.religion))}${field('dIssue', t('f_id_issue'), d.idIssue, { type: 'date' })}</div>
    <div class="row2">${field('dExpiry', t('f_id_expiry'), d.idExpiry, { type: 'date' })}${field('dQual', t('f_qual'), d.qualification, { max: 120 })}</div>
    <div class="row2">${selectField('dMil', t('f_military'), enumOpts('military', d.military))}<div></div></div>
    <div class="card-h" style="margin:6px 0 0"><div><h3>${esc(t('eq_sec'))}</h3><div class="sub">${esc(t('eq_hint'))}</div></div></div>
    <div class="eq-grid">
      ${eqRow('Sim', 'eq_sim', d.sim, d.simNote)}
      ${eqRow('Laptop', 'eq_laptop', d.laptop, d.laptopNote)}
      ${eqRow('Pc', 'eq_pc', d.pc, d.pcNote)}
    </div>
    <div class="field"><label for="dEqNotes">${esc(t('eq_more'))}</label><textarea class="input" id="dEqNotes" rows="2" maxlength="500">${esc(d.equipNotes || '')}</textarea></div>
    ${isNew ? '' : `<div class="card-h" style="margin:10px 0 0"><div><h3>${esc(t('db_docs'))}</h3><div class="sub">${esc(t('db_docs_hint'))}</div></div></div>
    <div class="db-docs" id="dDocs"><div class="sk" style="height:48px"></div></div>
    <div class="add-row" style="margin-top:10px">
      <button class="btn btn-line" type="button" id="dUp">${icon('upload', 16)}${esc(t('db_upload'))}</button>
      <input type="file" id="dFile" multiple hidden accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.txt">
      <span class="hint" id="dUpHint"></span>
    </div>`}
  </div>`;
  const acts = [
    { label: t('btn_close'), cls: 'btn-soft' },
    { label: t('btn_save'), cls: 'btn-gold', onClick: () => save(r, m, isNew) }
  ];
  if (!isNew && r.orphan) acts.unshift({ label: t('db_link_btn'), cls: 'btn-line', close: false, onClick: () => { linkDialog(r); } });
  if (!isNew && !r.orphan) acts.unshift({ label: t('btn_archive'), cls: 'btn-line', close: false, onClick: async () => {   // no record is ever deleted: it moves to the archive
    if (!(await A.confirmDialog(t('confirm_archive', { name: nm(r) || r.code, code: r.code }), { danger: true }))) return;
    try {
      await call('archiveAdd', { code: r.code });
      data.rows = data.rows.filter(x => x.code !== r.code);
      A.cache.set('db_' + me.id, data);
      m.close();
      renderAll();
      toast(t('toast_archived'));
    } catch (ex) { toast(errMsg(ex), 'err'); }
  } });
  const m = A.modal({
    title: isNew ? t('db_add') : (nm(r) || r.code) + ' - ' + r.code, body,
    actions: acts
  });
  m.el.querySelector('.modal').classList.add('wide');
  const ov = m.el, docsBox = $('#dDocs', ov);
  let docs = [];

  $('#dNid', ov).addEventListener('input', () => {                        // type the ID, get the birth date and the gender
    const info = nidInfo($('#dNid', ov).value);
    if (!info) return;
    if (!$('#dBirth', ov).value) $('#dBirth', ov).value = info.birth;
    if (!$('#dGender', ov).value) $('#dGender', ov).value = info.gender;
  });
  if (isNew) return;                                             // a new record has no code yet, so no papers folder yet
  const refreshCount = () => { r.docs = docs.length; renderList(); renderStats(); };

  async function loadDocs() {
    try {
      const res = await call('empDbDocList', { code: r.code });
      docs = res.docs || [];
      renderDocs(docsBox, docs);
    } catch (e) { docsBox.innerHTML = `<div class="empty" style="padding:18px 8px">${esc(errMsg(e))}</div>`; }
  }
  docsBox.addEventListener('click', async e => {
    const b = e.target.closest('[data-deldoc]');
    if (!b) return;
    if (!(await A.confirmDialog(t('db_doc_del_confirm'), { danger: true }))) return;
    try {
      await call('empDbDocDelete', { id: b.dataset.deldoc });
      docs = docs.filter(x => x.id !== b.dataset.deldoc);
      renderDocs(docsBox, docs); refreshCount(); toast(t('db_doc_deleted'));
    } catch (ex) { toast(errMsg(ex), 'err'); }
  });
  $('#dUp', ov).addEventListener('click', () => $('#dFile', ov).click());
  $('#dFile', ov).addEventListener('change', async e => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    const hint = $('#dUpHint', ov);
    for (let i = 0; i < files.length; i++) {
      const fl = files[i];
      hint.textContent = t('db_uploading', { n: i + 1, t: files.length });
      if (fl.size > 10 * 1024 * 1024) { toast(t('err_FILE_BIG'), 'err'); continue; }
      try {
        const b64 = await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(String(fr.result).split(',')[1] || '');
          fr.onerror = () => rej(new Error('read'));
          fr.readAsDataURL(fl);
        });
        const out = await call('empDbUpload', { code: r.code, name: fl.name, mime: fl.type || 'application/octet-stream', data: b64, type: '' });
        docs.unshift(out.doc); renderDocs(docsBox, docs); refreshCount();
      } catch (ex) { toast(errMsg(ex), 'err'); }
    }
    hint.textContent = '';
    e.target.value = '';
    if (docs.length) toast(t('db_uploaded'));
  });
  loadDocs();
}

async function save(r, m, isNew) {
  const ov = m.el;
  const p = {
    code: isNew ? $('#dCode', ov).value.trim() : r.code,
    nameAr: $('#dNameAr', ov).value.trim(), nameEn: $('#dNameEn', ov).value.trim(),
    jobTitle: $('#dTitle', ov).value.trim(), department: $('#dDept', ov).value.trim(),
    hireDate: $('#dHire', ov).value, email: $('#dEmail', ov).value.trim(),
    mobile: $('#dMob', ov).value.trim(), mobile2: $('#dMob2', ov).value.trim(),
    emergency: $('#dEmg', ov).value.trim(), address: $('#dAddr', ov).value.trim(), address2: $('#dAddr2', ov).value.trim(),
    nationalId: $('#dNid', ov).value.trim(), birthDate: $('#dBirth', ov).value,
    gender: $('#dGender', ov).value, marital: $('#dMarital', ov).value,
    religion: $('#dRelig', ov).value, idIssue: $('#dIssue', ov).value, idExpiry: $('#dExpiry', ov).value,
    qualification: $('#dQual', ov).value.trim(), military: $('#dMil', ov).value,
    sim: $('#dSim', ov).checked, laptop: $('#dLaptop', ov).checked, pc: $('#dPc', ov).checked,
    simNote: $('#dSimNote', ov).value.trim(), laptopNote: $('#dLaptopNote', ov).value.trim(), pcNote: $('#dPcNote', ov).value.trim(),
    equipNotes: $('#dEqNotes', ov).value.trim()
  };
  if (!p.nameAr && !p.nameEn) { toast(t('db_need_name'), 'err'); return false; }
  if (p.nationalId && p.nationalId.replace(/\D/g, '').length !== 14) { toast(t('db_nid_bad'), 'err'); return false; }
  try {
    if (isNew) {                                                       // a hand-added employee is a real account too
      const res = await call('empDbAdd', p);
      m.close();
      if (res && res.account) showCreds(res.account);
      else toast(t('db_saved'));
      load();
      return true;
    }
    const out = await call('empDbSave', p);
    const i = data.rows.findIndex(x => x.code === r.code);
    if (i > -1) data.rows[i] = Object.assign({}, data.rows[i], { data: out.record, nameAr: out.record.nameAr || data.rows[i].nameAr, nameEn: out.record.nameEn || data.rows[i].nameEn, jobTitle: out.record.jobTitle || data.rows[i].jobTitle, department: out.record.department || data.rows[i].department });
    A.cache.set('db_' + me.id, data);
    renderList(); renderStats();
    toast(t('db_saved'));
  } catch (ex) { toast(errMsg(ex), 'err'); return false; }
}

/* attach a record with no account to one of the employees who has no file yet */
function linkDialog(r) {
  const free = data.rows.filter(x => !x.orphan && !x.data);
  if (!free.length) { toast(t('db_link_nofree'), 'err'); return; }
  A.modal({
    title: t('db_link_title'),
    body: `<p>${esc(t('db_link_hint', { code: r.code }))}</p>
      <div class="field"><label for="lkSel">${esc(t('th_emp'))}</label>
        <select class="input" id="lkSel">${free.map(x => opt(x.code, `${nm(x) || x.code} (${x.code})`)).join('')}</select></div>`,
    actions: [{ label: t('btn_no'), cls: 'btn-soft' }, { label: t('db_link_do'), cls: 'btn-gold', onClick: async ov => {
      const to = $('#lkSel', ov).value;
      try { await call('empDbLink', { from: r.code, to }); toast(t('db_linked')); closeAll(); load(); }
      catch (ex) { toast(errMsg(ex), 'err'); return false; }
    } }]
  });
}
function closeAll() { document.querySelectorAll('.overlay [data-x]').forEach(b => b.click()); }

function showCreds(acc) {
  const body = `<p>${esc(t('db_creds_hint'))}</p>
    <div class="pre" dir="ltr" style="padding:12px">${esc(acc.id)}<br>${esc(acc.password)}</div>`;
  A.modal({
    title: t('db_creds_title'), body,
    actions: [{ label: t('btn_close'), cls: 'btn-gold' }, { label: t('db_imp_dl_creds'), cls: 'btn-soft', close: false, onClick: () => A.downloadCreds([acc]) }]
  });
}

/* ---------- the Excel form ---------- */
const IMP_FIELDS = [
  ['code', 'db_col_code'], ['nameAr', 'f_name_ar'], ['nameEn', 'f_name_en'], ['jobTitle', 'db_col_jobtitle'], ['department', 'db_col_department'],
  ['hireDate', 'db_col_hire'], ['email', 'db_col_email'], ['mobile2', 'db_col_mobile2'], ['mobile', 'db_col_mobile'], ['emergency', 'db_col_emergency'],
  ['address', 'db_col_address'], ['address2', 'f_address2'], ['religion', 'db_col_religion'], ['gender', 'db_col_gender'], ['marital', 'db_col_marital'],
  ['nationalId', 'db_col_nid'], ['idIssue', 'db_col_issue'], ['idExpiry', 'db_col_expiry'], ['birthDate', 'db_col_birth'],
  ['qualification', 'db_col_qual'], ['military', 'db_col_military']
];
const KEYS = {
  code: ['كود', 'الكود', 'code', 'employee id', 'empid', 'emp id', 'id', 'رقم الموظف'],
  nameAr: ['الاسم بالعربي', 'الاسم العربي', 'الاسم بالكامل', 'الاسم كامل', 'الاسم الرباعي', 'اسم الموظف', 'الاسم', 'arabic name', 'employee name', 'full name', 'name ar'],
  nameEn: ['الاسم بالانجليزي', 'english name', 'name en', 'name'],
  jobTitle: ['المسمى الوظيفي', 'المسمي الوظيفي', 'الوظيفة', 'الوظيفه', 'job title', 'job', 'title'],
  department: ['القسم', 'الادارة', 'الاداره', 'department', 'dept'],
  hireDate: ['تاريخ التعيين', 'التعيين', 'hire date', 'hiring', 'hire'],
  email: ['الايميل', 'الايميل', 'البريد', 'email', 'e-mail', 'mail'],
  mobile: ['الموبايل', 'موبايل', 'الجوال', 'الهاتف', 'mobile', 'phone'],
  mobile2: ['احتياطي', 'احتياطى', 'backup', 'second'],
  emergency: ['الطوارئ', 'طوارئ', 'emergency'],
  address: ['العنوان', 'address'],
  address2: ['عنوان تاني', 'عنوان احتياطي', 'العنوان التاني', 'العنوان الاحتياطي', 'address 2', 'address2', 'second address', 'backup address', 'alt address'],
  religion: ['الديانة', 'الديانه', 'religion'],
  gender: ['الجنس', 'gender', 'sex'],
  marital: ['الحالة الاجتماعية', 'الحاله الاجتماعيه', 'marital', 'social status'],
  nationalId: ['الرقم القومي', 'القومي', 'national id', 'national', 'nid'],
  idIssue: ['تاريخ الاصدار', 'الاصدار', 'issue'],
  idExpiry: ['تاريخ الانتهاء', 'الانتهاء', 'expiry', 'expire'],
  birthDate: ['تاريخ الميلاد', 'الميلاد', 'الميلاد', 'birth'],
  qualification: ['المؤهل', 'مؤهل', 'qualification', 'education'],
  military: ['الخدمة العسكرية', 'الخدمه العسكريه', 'العسكرية', 'التجنيد', 'military', 'army']
};
const fold = s => PR.fold ? PR.fold(String(s)) : String(s).trim().toLowerCase().replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[\u064B-\u0652]/g, '');
function detectCols(headers) {
  const h = headers.map(fold), used = [], map = {};
  IMP_FIELDS.forEach(([field]) => {
    const keys = KEYS[field] || [];                    // a field without header synonyms can never break the mapping
    let idx = -1;
    for (const k of keys) {
      const fk = fold(k);
      idx = h.findIndex((x, i) => used.indexOf(i) < 0 && x === fk);
      if (idx > -1) break;
    }
    if (idx < 0) {
      for (const k of keys) {
        const fk = fold(k);
        idx = h.findIndex((x, i) => used.indexOf(i) < 0 && x && x.indexOf(fk) > -1);
        if (idx > -1) break;
      }
    }
    map[field] = idx;
    if (idx > -1) used.push(idx);
  });
  return map;
}
const cellDate = v => {
  if (v == null || v === '') return '';
  if (v instanceof Date) return isoD(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) { const d = new Date(Math.round((v - 25569) * 86400000) + 43200000); return isoD(d); }
  return String(v).trim();
};
function buildRows(aoa, hdr, map) {
  const out = [];
  for (let i = hdr + 1; i < aoa.length; i++) {
    const r = aoa[i] || [];
    if (r.every(c => String(c).trim() === '')) continue;
    const cell = k => (map[k] > -1 ? r[map[k]] : '');
    const row = { row: i + 1 };
    IMP_FIELDS.forEach(([k]) => { row[k] = k === 'hireDate' || k === 'idIssue' || k === 'idExpiry' || k === 'birthDate' ? cellDate(cell(k)) : String(cell(k) == null ? '' : cell(k)).trim(); });
    if (!row.code && !row.nameAr && !row.nameEn) continue;
    out.push(row);
  }
  return out;
}

async function downloadTemplate() {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  const ar = A.State.lang === 'ar';
  const H = IMP_FIELDS.map(([, lab]) => t(lab));
  const ex = ['', ar ? 'محمد أحمد' : 'Mohamed Ahmed', ar ? 'Mohamed Ahmed' : '', ar ? 'محاسب' : 'Accountant', ar ? 'المالية' : 'Finance',
    '2025-03-01', 'name@company.com', '01100000000', '01200000000', '01000000000', ar ? 'الإسكندرية' : 'Alexandria', ar ? 'سموحة - شارع فؤاد' : 'Smouha - Fouad St',
    ar ? 'الإسلام' : 'Islam', ar ? 'ذكر' : 'Male', ar ? 'متزوج' : 'Married', '29812300101234', '2022-05-10', '2029-05-10', '1998-12-30',
    ar ? 'بكالوريوس تجارة' : 'BSc Commerce', ar ? 'أدى الخدمة' : 'Served'];
  const ws = XLSX.utils.aoa_to_sheet([H, ex]);
  ws['!cols'] = [10, 22, 22, 18, 14, 13, 24, 14, 14, 14, 20, 20, 12, 10, 14, 18, 13, 13, 13, 20, 14].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: ar }] };
  XLSX.utils.book_append_sheet(wb, ws, t('nav_database'));
  XLSX.writeFile(wb, A.Brand.slug() + '-employees-data-form.xlsx');
}

async function openImport() {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  let book = null, aoa = null, hdr = 0, rows = [];
  const m = A.modal({
    title: t('db_imp_title'),
    body: `<p>${esc(t('db_imp_hint'))}</p>
      <button class="btn btn-soft btn-xs" id="dbTpl" type="button">${icon('download', 14)}${esc(t('db_tpl'))}</button>
      <div class="field" style="margin-top:14px"><label for="dbFile">${esc(t('db_imp_file'))}</label><input class="input" id="dbFile" type="file" accept=".xlsx,.xls,.csv" style="height:auto;padding:10px"></div>
      <div id="dbSheetWrap" class="field" hidden><label for="dbSheet">${esc(t('db_imp_sheet'))}</label><select class="input" id="dbSheet"></select></div>
      <div id="dbMap" hidden></div>
      <div id="dbInfo" class="note"></div>
      <div id="dbDup" hidden></div>
      <div class="pre" id="dbPre" hidden></div>
      <div class="progress" id="dbProg" hidden><i></i></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('db_imp_go'), cls: 'btn-gold', onClick: ov => doImport(ov) }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
  const ov = m.el;

  function readSheet(name) {
    aoa = XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: '' });
    hdr = PR.findHeaderRow(aoa);
    const headers = (aoa[hdr] || []).map(String), det = detectCols(headers);
    $('#dbMap', ov).innerHTML = `<div class="map-grid">${IMP_FIELDS.map(([k, lab]) => `<div class="field"><label for="mc_${k}">${esc(t(lab))}</label><select class="input" id="mc_${k}">${opt(-1, t('up_none'), det[k] < 0)}${headers.map((h, i) => opt(i, String(h || `#${i + 1}`), i === det[k])).join('')}</select></div>`).join('')}</div>`;
    $('#dbMap', ov).hidden = false;
    $$('#dbMap select', ov).forEach(el => el.addEventListener('change', recalc));
    recalc();
  }
  function recalc() {
    const map = {};
    IMP_FIELDS.forEach(([k]) => { map[k] = Number($('#mc_' + k, ov).value); });
    rows = buildRows(aoa, hdr, map);
    const noName = map.nameAr < 0 && map.nameEn < 0;
    $('#dbInfo', ov).textContent = t('db_imp_rows', { n: rows.length }) + (noName ? ' - ' + t('db_imp_noname') : '');
    /* A code that appears twice in the file used to overwrite silently: the last row won. Show it before the save. */
    const seen = {}, dups = [];
    rows.forEach(r => {
      const k = String(r.code || '').trim().toLowerCase().replace(/\s+/g, '');
      if (!k) return;
      if (seen[k]) { if (dups.indexOf(seen[k]) < 0) dups.push(seen[k]); } else seen[k] = String(r.code).trim();
    });
    const have = {}; (data ? data.rows : []).forEach(x => { have[String(x.code || '').trim().toLowerCase().replace(/\s+/g, '')] = 1; });
    const exist = []; rows.forEach(r => { const k = String(r.code || '').trim().toLowerCase().replace(/\s+/g, ''); if (have[k] && exist.indexOf(String(r.code).trim()) < 0) exist.push(String(r.code).trim()); });
    const dw = $('#dbDup', ov);
    dw.hidden = !dups.length && !exist.length;
    dw.innerHTML = (dups.length ? `<div class="err-line" style="display:block;margin:8px 0">${esc(t('db_imp_dup_pre', { list: dups.slice(0, 12).join('، ') }))}</div>` : '') +
      (exist.length ? `<div class="note">${esc(t('db_imp_exist_pre', { list: exist.slice(0, 12).join('، ') + (exist.length > 12 ? ' …' : '') }))}</div>` : '');
    if (dups.length) {                                                 // impossible to miss: jump to it and say it out loud
      try { dw.scrollIntoView({ block: 'center' }); } catch (e) { /* old browser */ }
      toast(t('db_imp_dup_pre', { list: dups.slice(0, 6).join('، ') }), 'err');
    }
    const pre = $('#dbPre', ov);
    pre.hidden = !rows.length;
    pre.innerHTML = rows.length ? `<table><thead><tr><th>${esc(t('db_col_code'))}</th><th>${esc(t('f_name_ar'))}</th><th>${esc(t('db_col_department'))}</th><th>${esc(t('db_col_nid'))}</th></tr></thead><tbody>${rows.slice(0, 6).map(r => `<tr><td>${esc(r.code)}</td><td>${esc(r.nameAr || r.nameEn)}</td><td>${esc(r.department)}</td><td>${esc(r.nationalId)}</td></tr>`).join('')}</tbody></table>` : '';
  }
  $('#dbTpl', ov).addEventListener('click', downloadTemplate);
  $('#dbFile', ov).addEventListener('change', async e => {
    const fl = e.target.files[0];
    if (!fl) return;
    try {
      book = XLSX.read(await fl.arrayBuffer(), { type: 'array', cellDates: true });
      const names = book.SheetNames;
      $('#dbSheet', ov).innerHTML = names.map((n, i) => opt(n, n, i === 0)).join('');
      $('#dbSheetWrap', ov).hidden = names.length < 2;
      $('#dbSheet', ov).onchange = ev => readSheet(ev.target.value);
      readSheet(names[0]);
    } catch (ex) { $('#dbInfo', ov).textContent = t('err_up_file'); }
  });

  async function doImport(box) {
    if (!rows.length) { toast(t('err_MISSING'), 'err'); return false; }
    const prog = $('#dbProg', box), bar = $('i', prog);
    prog.hidden = false;
    const tot = { saved: 0, created: 0, updated: 0, skipped: [], nomatch: [], dup: [], newDepts: [], newTitles: [], noAccount: [], accounts: [], generated: [] };
    try {
      for (let i = 0; i < rows.length; i += 40) {
        const d = await call('empDbImport', { rows: rows.slice(i, i + 40) });
        tot.saved += d.saved || 0; tot.created += d.created || 0; tot.updated += d.updated || 0;
        ['skipped', 'nomatch', 'dup', 'newDepts', 'newTitles', 'noAccount', 'accounts', 'generated'].forEach(k => { tot[k] = tot[k].concat(d[k] || []); });
        bar.style.width = Math.min(100, Math.round((i + 40) / rows.length * 100)) + '%';
      }
    } catch (ex) { toast(errMsg(ex), 'err'); prog.hidden = true; return false; }
    const lines = [t('db_imp_done', { s: tot.saved })];
    if (tot.created || tot.updated) lines.push(t('db_imp_split', { c: tot.created || 0, u: tot.updated || 0 }));
    if (tot.accounts && tot.accounts.length) {
      lines.push(t('db_imp_accounts', { n: tot.accounts.length }) + ' - ' + tot.accounts.slice(0, 12).map(a => a.id).join(', ') + (tot.accounts.length > 12 ? ' …' : ''));
      lines.push(t('db_imp_acc_note'));
    }
    if (tot.noAccount && tot.noAccount.length) lines.push(t('db_imp_noacct', { list: tot.noAccount.slice(0, 12).join(', ') }));
    if (tot.generated && tot.generated.length) lines.push(t('db_imp_generated', { list: tot.generated.slice(0, 12).map(g => `${g.code} ${g.name}`).join('، ') + (tot.generated.length > 12 ? ' …' : '') }));
    if (tot.newDepts && tot.newDepts.length) lines.push(t('db_imp_newdept', { list: tot.newDepts.slice(0, 12).join(', ') }));
    if (tot.newTitles && tot.newTitles.length) lines.push(t('db_imp_newtitle', { list: tot.newTitles.slice(0, 12).join(', ') }));
    if (tot.dup && tot.dup.length) lines.push(t('db_imp_dup', { list: tot.dup.slice(0, 12).join(', ') }));
    if (tot.skipped.length) lines.push(t('db_imp_skip', { n: tot.skipped.length }) + ' - ' + tot.skipped.slice(0, 8).map(s => `#${s.row} ${s.name || '-'} (${t('err_' + s.code) || s.code})`).join('، '));
    if (tot.nomatch && tot.nomatch.length) lines.push(t('db_imp_nomatch', { list: tot.nomatch.slice(0, 12).join(', ') + (tot.nomatch.length > 12 ? ' …' : '') }));
    const acts = [{ label: t('btn_close'), cls: 'btn-gold' }];
    if (tot.accounts && tot.accounts.length) acts.unshift({ label: t('db_imp_dl_creds'), cls: 'btn-soft', close: false, onClick: () => A.downloadCreds(tot.accounts) });
    A.modal({ title: t('db_imp_title'), body: lines.map(l => `<p>${esc(l)}</p>`).join(''), actions: acts });
    load();
  }
}

/* ---------- boot ---------- */
A.boot({
  page: 'database',
  roles: ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'],
  onReady(u) {
    if (!u.canDb) { A.refusePage(); return; }                             // HR, or a department HR gave the database to
    me = u;
    $('#dbQ').addEventListener('input', e => { f.q = e.target.value; renderList(); });
    $('#dbDept').addEventListener('change', e => { f.dept = e.target.value; renderList(); });
    $('#dbList').addEventListener('click', e => {
      const b = e.target.closest('[data-open]');
      if (b) openRecord(b.dataset.open);
    });
    $('#dbList').addEventListener('keydown', e => {
      if (e.key !== 'Enter') return;
      const tr = e.target.closest('tr[data-open]');
      if (tr) openRecord(tr.dataset.open);
    });
    $('#addBtn').innerHTML = icon('plus', 18) + esc(t('db_add'));
    $('#addBtn').addEventListener('click', () => openRecord(null, true));
    $('#tplBtn').addEventListener('click', downloadTemplate);
    const rb = $('#repBtn'); if (rb) rb.addEventListener('click', reportDialog);
    $('#impBtn').addEventListener('click', openImport);
    A.onLang(() => { if (data) { renderSelects(); renderAll(); } });
    A.watch(load);
    load();
  }
});
})();
