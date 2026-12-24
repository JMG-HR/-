/* JMG HR Portal — attendance.js */
(function () {
'use strict';
const A = App, PR = window.Payroll, XW = window.XlsxWrite;
const { $, $$, esc, t, call, icon, toast, errMsg, setBusy, fmtNum, fmtDur } = A;
const nm = A.nm;

let meta = null;                       // { users, shifts, payroll, titles }
let sel = null;                        // selected employee
let month = null;                      // payroll month (label), set from the server's current period
let view = null;                       // last computed month for the selected employee
let missions = [];
let locks = {};                        // payroll period -> { state:'closed'|'open', by, at, note }
let adj = [];                          // named payroll adjustments for the selected employee + month
const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const opt = (v, l, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(l)}</option>`;
const money = n => Number(n).toLocaleString(A.locale(), { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const today = () => A.isoDate(new Date());
const shiftFor = u => meta.shifts.find(s => s.id === u.shiftId) || meta.shifts[0] || null;
const normQ = s => PR.norm(s).toLowerCase();

function punchMap(rows, code) {
  const m = {};
  rows.filter(r => PR.codeKey(r.code) === PR.codeKey(code)).forEach(r => { m[r.date] = r.times ? r.times.split(',') : []; });
  return m;
}
const reqsOf = (all, id) => all.filter(r => PR.codeKey(r.userId) === PR.codeKey(id));
const V = window.AttView;

/* ---------- search ---------- */
let suggIdx = -1, suggUsers = [];
function showSugg() {
  const q = normQ($('#q').value), box = $('#sugg');
  suggUsers = (meta ? meta.users : []).filter(u => !q || [u.name, u.nameAr, u.nameEn].some(n => normQ(n || '').indexOf(q) > -1) || normQ(u.id).indexOf(q) > -1 || normQ(u.jobTitle || '').indexOf(q) > -1).slice(0, 8);
  suggIdx = suggUsers.length ? 0 : -1;
  box.innerHTML = suggUsers.length
    ? suggUsers.map((u, i) => `<div class="sugg-item${i === 0 ? ' on' : ''}" role="option" data-i="${i}"><span>${esc(nm(u))}<small> ${esc(u.jobTitle || '')}</small></span><small>${esc(u.id)}${u.department ? ' - ' + esc(u.department) : ''}</small></div>`).join('')
    : `<div class="sugg-none">${esc(t('att_none'))}</div>`;
  box.hidden = false; $('#q').setAttribute('aria-expanded', 'true');
}
function hideSugg() { $('#sugg').hidden = true; $('#q').setAttribute('aria-expanded', 'false'); }
function pick(u) { sel = u; $('#q').value = `${nm(u)} (${u.id})`; hideSugg(); loadEmployee(); }
function initSearch() {
  const q = $('#q');
  q.addEventListener('input', showSugg);
  q.addEventListener('focus', showSugg);
  q.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (!suggUsers.length) return;
      suggIdx = (suggIdx + (e.key === 'ArrowDown' ? 1 : -1) + suggUsers.length) % suggUsers.length;
      $$('.sugg-item').forEach((el, i) => el.classList.toggle('on', i === suggIdx));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const exact = meta && meta.users.find(u => normQ(u.id) === normQ(q.value));
      const u = exact || suggUsers[suggIdx]; if (u) pick(u);
    } else if (e.key === 'Escape') hideSugg();
  });
  $('#sugg').addEventListener('mousedown', e => { const it = e.target.closest('.sugg-item'); if (it) { e.preventDefault(); pick(suggUsers[+it.dataset.i]); } });
  document.addEventListener('click', e => { if (!e.target.closest('.sugg')) hideSugg(); });
  const mi = $('#month');
  mi.addEventListener('change', () => { if (mi.value) { month = mi.value; loadEmployee(); } });
}

/* ---------- selected employee ---------- */
/* soft = an action re-read the same employee: the month stays on screen while the answer is on its way, and
   only the row and the figures that changed are swapped in when it lands. A hard load (another employee,
   another month, first paint) is the only one allowed to put the placeholder up. */
async function loadEmployee(opts) {
  if (!sel || !meta) return;
  const soft = !!(opts && opts.soft) && !!view && !!$('#dayBody').children.length && !$('#empView').hidden;
  const R = PR.periodRange(month, meta.payroll.cycleStartDay);
  $('#pick').hidden = true; $('#empView').hidden = false;
  if (!soft) $('#dayBody').innerHTML = `<tr><td colspan="10"><div class="sk" style="height:44px"></div></td></tr>`;
  let d;
  try { d = await call('hrAttendanceData', { from: R.from, to: R.to, codes: [sel.id] }); } catch (e) { toast(errMsg(e), 'err'); return; }
  const uu = d.users.find(u => u.id === sel.id) || sel;
  if (d.locks) locks = d.locks;
  adj = (d.adjustments || []).filter(a => a.code === sel.id && a.period === month);
  view = PR.computeMonth({ user: uu, month, punches: punchMap(d.punches, sel.id), manual: V.manualMap(d.manual), adjustments: adj, permCover: (d.permCover || {})[PR.codeKey(sel.id)] || {}, locked: lockedNow(), requests: reqsOf(d.requests, sel.id), advances: reqsOf(d.advances || [], sel.id), shift: shiftFor(sel), payroll: meta.payroll,
    holidays: (d.holidays || []).map(h => ({ date: h.date, name: V.holName(h) })), weekend: A.restDays(d.deptRest, uu.department), today: today(), opts: { showOvertime: true } });
  missions = reqsOf(d.requests, sel.id);
  renderEmployee(soft);
}
const setHTML = (el, html) => { if (el && el.innerHTML !== html) el.innerHTML = html; };
function renderEmployee(soft) {
  if (!view || !sel) return;
  const S = view.summary, sh = shiftFor(sel);
  $('#empName').textContent = `${nm(sel)} (${sel.id})`;
  $('#empMeta').textContent = [sel.jobTitle, sel.department, sh ? `${sh.name} ${A.fmtTime(sh.start)} - ${A.fmtTime(sh.end)}` : '', V.periodText(S.range)].filter(Boolean).join(' - ');
  const lk = lockedNow();
  const sumHTML = V.summaryHTML(S);
  let rowsHTML = V.rowsHTML(view.rows, true, !lk, lk ? t('att_locked_row') : '');   // no edit buttons on a closed month
  const msnHTML = V.missionsHTML(missions);
  if (soft) {                                    // only what changed: the edited day, the figures it moved
    /* the effect badges are stamped on after the rows are built, so the rows are stamped the same way before
       they are compared: otherwise every effect day would look changed on every refresh */
    const tmp = document.createElement('tbody');
    tmp.innerHTML = rowsHTML;
    markFxDays(tmp);
    rowsHTML = tmp.innerHTML;
    A.patchHTML($('#sum'), sumHTML);
    A.patchHTML($('#dayBody'), rowsHTML);
    A.patchHTML($('#msnBody'), msnHTML);
  } else {
    $('#sum').innerHTML = sumHTML;
    $('#dayBody').innerHTML = rowsHTML;
    $('#msnBody').innerHTML = msnHTML;
  }
  $('#noData').hidden = S.hasData;
  markFxDays();
  renderLockBar(); renderAdj();
}

/* ---------- closing a month that has been paid ---------- */
const lockOf = () => locks[month] || null;
const lockedNow = () => { const l = lockOf(); return !!l && l.state === 'closed'; };
function renderLockBar() {
  const bar = $('#lockBar'); if (!bar) return;
  const l = lockOf(), closed = lockedNow();
  bar.className = 'lock-bar' + (closed ? ' closed' : '');
  setHTML(bar, `<div class="lock-state">${A.icon(closed ? 'lock' : 'edit', 16)}<b>${esc(t(closed ? 'lock_closed' : 'lock_open', { m: month ? slipMonth(month) : '' }))}</b>
      ${l && l.at ? `<span class="sm">${esc(t('lock_by', { who: l.by || '-', at: String(l.at).slice(0, 16).replace('T', ' ') }))}</span>` : ''}</div>
    <button type="button" class="btn btn-gold btn-xs" id="fxBtn">${A.icon('plus', 14)}${esc(t('fx_btn'))}</button>`);
  renderLockBtn();
}
/* The month lock is a real feature, it just moved: it is now the small button beside the month itself. */
function renderLockBtn() {
  const b = $('#lockMonth'); if (!b) return;
  const closed = lockedNow();
  b.className = 'btn btn-soft btn-xs';
  setHTML(b, A.icon(closed ? 'lock' : 'edit', 13) + esc(t(closed ? 'lock_short_open' : 'lock_short_close')));
  b.title = t(closed ? 'lock_confirm_open' : 'lock_confirm_close', { m: month ? slipMonth(month) : '' });
  b.disabled = !month;
}
async function setLock(state) {
  const closed = state === 'closed';
  const ok = await A.confirmDialog(t(closed ? 'lock_confirm_close' : 'lock_confirm_open', { m: month ? slipMonth(month) : '' }), { danger: closed });
  if (!ok) return;
  try { const d = await call('payLock', { period: month, state: state }); locks = d.locks || locks; toast(t(closed ? 'lock_done_closed' : 'lock_done_open')); }
  catch (ex) { toast(errMsg(ex), 'err'); return; }
  renderLockBar();
  if (sel) loadEmployee({ soft: true });
}

/* ---------- named adjustments: how a closed month still gets corrected ---------- */
function renderAdj() {
  const box = $('#adjBox'); if (!box) return;
  const rows = (view && view.summary.adjList) || [];
  const body = rows.length ? rows.map(a => `<div class="adj-row" data-k="adj:${esc(a.id)}"><span class="badge adj-${esc(a.type)}">${esc(t('adj_' + a.type))}</span>
      <b class="num">${esc(money(a.amount))} ${esc(t('cur'))}</b><span class="adj-why">${esc(a.reason || '')}</span>
      <span class="sm">${esc(a.by || '')}</span><button type="button" class="btn-icon" data-adjdel="${esc(a.id)}" title="${esc(t('att_delete'))}">${A.icon('x', 13)}</button></div>`).join('')
    : `<div class="empty sm">${esc(t('adj_empty'))}</div>`;
  setHTML(box, `<div class="adj-head" data-k="head"><span class="hint">${esc(t('adj_hint'))}</span><button type="button" class="btn btn-soft btn-xs" id="adjAdd">${esc(t('adj_add'))}</button></div>${body}`);
}
function adjAdd() {
  if (!sel) return;
  A.modal({
    title: t('adj_add') + ' - ' + month,
    body: `<p class="hint">${esc(t('adj_hint'))}</p>
      <div class="grid2">
        <div class="field"><label for="adjType">${esc(t('adj_type'))}</label><select class="input" id="adjType">
          ${opt('bonus', t('adj_bonus'), true)}${opt('penalty', t('adj_penalty'))}${opt('advance', t('adj_advance'))}${opt('correction', t('adj_correction'))}</select></div>
        <div class="field"><label for="adjAmt">${esc(t('adj_amount'))}</label><input class="input" id="adjAmt" type="number" min="1" step="1" dir="ltr"></div>
      </div>
      <div class="field"><label for="adjReason">${esc(t('adj_reason'))}</label><input class="input" id="adjReason" maxlength="160"></div>
      <div class="err-line" id="adjErr" role="alert"></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const err = $('#adjErr', ov);
        const amount = $('#adjAmt', ov).value, reason = $('#adjReason', ov).value.trim();
        if (!amount || Number(amount) <= 0) { err.textContent = t('adj_need'); return false; }
        if (!reason) { err.textContent = t('adj_need_reason'); return false; }
        try { await call('payAdjust', { code: sel.id, period: month, type: $('#adjType', ov).value, amount: Number(amount), reason: reason }); toast(t('adj_saved')); await loadEmployee({ soft: true }); return true; }
        catch (ex) { err.textContent = errMsg(ex); return false; }
      } }
    ]
  });
}
async function adjDel(id) {
  const ok = await A.confirmDialog(t('adj_delete_confirm'), { danger: true });
  if (!ok) return;
  try { await call('payAdjustDelete', { id: id }); toast(t('adj_deleted')); await loadEmployee({ soft: true }); } catch (ex) { toast(errMsg(ex), 'err'); }
}

/* ---------- one day, corrected by hand ---------- */
function editDay(date) {
  if (!sel) return;
  const row = (view && view.rows.find(r => r.date === date)) || {};
  const cur = { in: row.manual ? row.first : row.first, out: row.manual ? row.last : row.last, status: row.status === 'absent' ? 'absent' : 'present', late: row.late || '', note: row.note || '' };
  A.modal({
    title: `${t('att_edit_title')} - ${date}`,
    body: `<p class="hint">${esc(t('att_edit_hint'))}</p>
      <div class="grid2">
        <div class="field"><label for="edIn">${esc(t('att_in'))}</label><input class="input" id="edIn" type="time" value="${esc(cur.in)}" dir="ltr"></div>
        <div class="field"><label for="edOut">${esc(t('att_out'))}</label><input class="input" id="edOut" type="time" value="${esc(cur.out)}" dir="ltr"></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="edStatus">${esc(t('att_status'))}</label><select class="input" id="edStatus"><option value="present"${cur.status === 'present' ? ' selected' : ''}>${esc(t('d_present'))}</option><option value="absent"${cur.status === 'absent' ? ' selected' : ''}>${esc(t('d_absent'))}</option></select></div>
        <div class="field"><label for="edLate">${esc(t('att_late'))}</label><input class="input" id="edLate" type="number" min="0" max="1440" value="${esc(cur.late)}" dir="ltr"></div>
      </div>
      <div class="field"><label for="edNote">${esc(t('att_note'))}</label><input class="input" id="edNote" maxlength="120" value="${esc(cur.note)}"></div>
      <div class="err-line" id="edErr" role="alert"></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      row.manual ? { label: t('att_delete'), cls: 'btn-bad', onClick: async () => { await delDay(date); return true; } } : null,
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const err = $('#edErr', ov);
        const body = { code: sel.id, date: date, in: $('#edIn', ov).value, out: $('#edOut', ov).value, status: $('#edStatus', ov).value, late: $('#edLate', ov).value, note: $('#edNote', ov).value };
        if (body.status === 'present' && !body.in && !body.out) { err.textContent = t('att_need_time'); return false; }
        try { await call('attCorrect', body); toast(t('att_saved')); await loadEmployee({ soft: true }); return true; }
        catch (ex) { err.textContent = errMsg(ex); return false; }
      } }
    ].filter(Boolean)
  });
}
async function delDay(date) {
  if (!(await A.confirmDialog(t('att_delete_confirm'), { danger: true }))) return false;
  try { await call('attCorrectDelete', { code: sel.id, date: date }); toast(t('att_deleted')); await loadEmployee({ soft: true }); return true; }
  catch (ex) { toast(errMsg(ex), 'err'); return false; }
}

/* ---------- lateness rules ---------- */
/* ---------- fingerprint file upload ---------- */
async function openUpload() {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  let sheets = null, aoa = null, hdrRow = 0, parsed = null;
  const m = A.modal({
    title: t('up_title'),
    body: `<p>${esc(t('up_hint'))}</p>
      <div class="field"><label for="upFile">${esc(t('f_file'))}</label><input class="input" id="upFile" type="file" accept=".xlsx,.xls,.csv" style="height:auto;padding:10px"></div>
      <div id="upSheetWrap" class="field" hidden><label for="upSheet">${esc(t('up_sheet'))}</label><select class="input" id="upSheet"></select></div>
      <div id="upMap" hidden></div>
      <label class="check" id="upRegWrap" hidden style="margin-top:12px"><input type="checkbox" id="upReg"><span class="box">${CHECK}</span><span>${esc(t('up_register'))}</span></label><div id="upInfo" class="note"></div><div class="pre" id="upPre" hidden></div>
      <div class="progress" id="upProg" hidden><i></i></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_upload'), cls: 'btn-gold', onClick: ov => doUpload(ov) }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
  const ov = m.el;

  function colSelect(id, label, headers, val, optional) {
    return `<div class="field"><label for="${id}">${esc(label)}</label><select class="input" id="${id}">${optional ? opt(-1, t('up_none'), val < 0) : ''}${headers.map((h, i) => opt(i, String(h || `#${i + 1}`), i === val)).join('')}</select></div>`;
  }
  function readSheet(name) {
    const ws = sheets.Sheets[name];
    aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
    hdrRow = PR.findHeaderRow(aoa);
    const headers = (aoa[hdrRow] || []).map(String), map = PR.detectColumns(headers);
    $('#upMap', ov).innerHTML = `<div class="map-grid">
      ${colSelect('mCode', t('f_col_code'), headers, map.code, false)}${colSelect('mName', t('f_col_name'), headers, map.name, true)}
      ${colSelect('mDept', t('f_col_dept'), headers, map.dept, true)}${colSelect('mDate', t('f_col_date'), headers, map.combined ? map.datetime : map.date, false)}
      ${colSelect('mTime', t('f_col_time'), headers, map.time, true)}${colSelect('mTime2', t('f_col_time2'), headers, -1, true)}
      ${colSelect('mTitle', t('f_col_title'), headers, map.title, true)}</div>
      <label class="check" style="margin-top:12px"><input type="checkbox" id="mComb"${map.combined ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t('f_combined'))}</span></label>`;
    $('#upMap', ov).hidden = false; $('#upRegWrap', ov).hidden = false;
    $$('#upMap select, #upMap input', ov).forEach(el => el.addEventListener('change', recalc));
    recalc();
  }
  function currentMap() {
    const g = id => Number($('#' + id, ov).value), comb = $('#mComb', ov).checked;
    return { code: g('mCode'), name: g('mName'), dept: g('mDept'), date: comb ? -1 : g('mDate'), datetime: comb ? g('mDate') : -1, combined: comb, time: comb ? -1 : g('mTime'), time2: comb ? -1 : g('mTime2'), title: g('mTitle') };
  }
  function recalc() {
    const map = currentMap(), pre = $('#upPre', ov);
    $('#mTime', ov).disabled = $('#mTime2', ov).disabled = map.combined;
    if (map.code < 0 || (!map.combined && (map.date < 0 || map.time < 0))) { parsed = null; $('#upInfo', ov).textContent = t('err_up_cols'); pre.hidden = true; return; }
    parsed = PR.groupPunches(aoa, hdrRow, map);
    $('#upInfo', ov).textContent = t('up_rows_found', { n: parsed.ok, d: parsed.rows.length, b: parsed.bad });
    pre.hidden = !parsed.rows.length;
    pre.innerHTML = `<table><thead><tr><th>${esc(t('col_code'))}</th><th>${esc(t('th_date'))}</th><th>${esc(t('th_punches'))}</th><th>${esc(t('col_name'))}</th></tr></thead><tbody>${parsed.rows.slice(0, 6).map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table>`;
  }
  $('#upFile', ov).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      sheets = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const names = sheets.SheetNames;
      $('#upSheet', ov).innerHTML = names.map((n, i) => opt(n, n, i === 0)).join('');
      $('#upSheetWrap', ov).hidden = names.length < 2;
      $('#upSheet', ov).onchange = ev => readSheet(ev.target.value);
      readSheet(names[0]);
    } catch (ex) { $('#upInfo', ov).textContent = t('err_up_file'); }
  });

  async function doUpload(box) {
    if (!parsed || !parsed.rows.length) { toast(t('err_up_cols'), 'err'); return false; }
    const rows = parsed.rows, prog = $('#upProg', box), bar = $('i', prog); prog.hidden = false;
    const tot = { added: 0, updated: 0, skipped: 0, unknown: {} };
    try {
      for (let i = 0; i < rows.length; i += 300) {
        const d = await call('hrUploadPunches', { rows: rows.slice(i, i + 300) });
        tot.added += d.added; tot.updated += d.updated; tot.skipped += d.skipped; d.unknown.forEach(c => { tot.unknown[c] = 1; });
        bar.style.width = Math.min(100, Math.round((i + 300) / rows.length * 100)) + '%';
      }
    } catch (ex) { toast(errMsg(ex), 'err'); prog.hidden = true; return false; }
    const unk = Object.keys(tot.unknown);
    let reg = null;
    if ($('#upReg', box).checked && parsed.people) {                    // register the employees found in the file
      const known = new Set(meta.users.map(u => u.id.toLowerCase()));
      const fresh = Object.values(parsed.people).filter(p => !known.has(p.code.toLowerCase()));
      reg = { created: [], updated: 0, skipped: 0, warnings: [], newDepts: [], newTitles: [] };
      try {
        for (let i = 0; i < fresh.length; i += 40) {
          const d = await call('hrImportUsers', { rows: fresh.slice(i, i + 40).map(p => ({ code: p.code, name: p.name || p.code, department: p.department, jobTitle: p.jobTitle })), mode: 'skip', noOverview: true });
          reg.created = reg.created.concat(d.created); reg.skipped += d.skipped; reg.warnings = reg.warnings.concat(d.warnings); reg.newDepts = reg.newDepts.concat(d.newDepts); reg.newTitles = reg.newTitles.concat(d.newTitles);
        }
      } catch (ex) { toast(errMsg(ex), 'err'); }
      loadMeta();
    }
    A.modal({
      title: t('up_title'),
      body: `<p>${esc(t('up_done', { added: tot.added, updated: tot.updated }))}</p>${unk.length && !reg ? `<p>${esc(t('up_unknown', { n: unk.length, list: unk.slice(0, 40).join(', ') }))}</p>` : ''}${reg ? `<p>${esc(t('up_registered', { n: reg.created.length }))}</p>` : ''}`,
      actions: [{ label: t('btn_close'), cls: 'btn-gold' }]
    });
    if (reg && (reg.created.length || reg.warnings.length)) A.showImportResult(reg);
    if (sel) loadEmployee({ soft: true });
  }
}

/* ---------- payroll export ---------- */
async function openPayroll() {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  const users = meta.users.slice().sort((a, b) => nm(a).localeCompare(nm(b)));
  const depts = Array.from(new Set(users.map(u => u.department).filter(Boolean))).sort();
  const m = A.modal({
    title: t('pay_title'),
    body: `<div class="form">
      <div class="field"><label for="pEmp">${esc(t('f_ex_emp'))}</label><select class="input" id="pEmp">${opt('', t('flt_all_emps'), true)}${users.map(u => opt(u.id, `${nm(u)} (${u.id})`)).join('')}</select></div>
      <div class="field"><label for="pDept">${esc(t('f_ex_dept'))}</label><select class="input" id="pDept">${opt('', t('flt_all_depts'), true)}${depts.map(d => opt(d, d)).join('')}</select></div>
      <div class="field"><label>${esc(t('f_ex_period'))}</label><div class="tabs" id="pMode"><button type="button" class="on" data-m="range">${esc(t('ex_range'))}</button><button type="button" data-m="all">${esc(t('ex_all'))}</button></div></div>
      <div class="row2" id="pRange"><div class="field"><label for="pFrom">${esc(t('pay_from'))}</label><input class="input" type="month" id="pFrom" value="${month}"></div>
      <div class="field"><label for="pTo">${esc(t('pay_to'))}</label><input class="input" type="month" id="pTo" value="${month}"></div></div>
      </div>`,
    actions: [{ label: t('btn_no'), cls: 'btn-soft' }, { label: t('btn_print_slips'), cls: 'btn-white', onClick: ov => printSlips(ov) }, { label: t('btn_download'), cls: 'btn-gold', onClick: ov => exportPayroll(ov) }]
  });
  $$('#pMode button', m.el).forEach(b => b.addEventListener('click', () => {
    $$('#pMode button', m.el).forEach(x => x.classList.toggle('on', x === b));
    $('#pRange', m.el).hidden = b.dataset.m === 'all';
  }));
}
function monthsBetween(a, b) {
  const out = []; let [y, m] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number);
  while (y < y2 || (y === y2 && m <= m2)) { out.push(`${y}-${String(m).padStart(2, '0')}`); m++; if (m > 12) { m = 1; y++; } }
  return out;
}
/* One data path for the Excel export and for the printed slips, so the paper and the file can never disagree.
   Returns the filtered employees, the months in scope and, per month, the computed row of every employee. */
async function payrollData(emp, dept, from, to, all) {
  const OT = meta.payroll.overtime || {};                       // the two switches live on the rules page
  const incOT = OT.includeInPayroll !== false, offLate = !!OT.offsetLate;
  const sd = meta.payroll.cycleStartDay, cur = meta.currentPeriod;
  const R1 = all ? '2000-01-01' : PR.periodRange(from, sd).from, R2 = all ? today() : PR.periodRange(to, sd).to;
  const d = await call('hrAttendanceData', { from: R1, to: R2 });
  const users = d.users.filter(u => (!emp || u.id === emp) && (!dept || u.department === dept));
  if (!users.length) return null;
  let months;
  if (all) {
    const seen = d.punches.map(p => PR.periodKey(p.date, sd)).concat(d.requests.map(r => PR.periodKey(r.startDate, sd))).sort();
    months = seen.length ? monthsBetween(seen[0], cur) : [cur];
  } else months = monthsBetween(from, to);
  const shiftOf = u => d.shifts.find(s => s.id === u.shiftId) || d.shifts[0] || null;
  const pm = {}; users.forEach(u => { pm[u.id] = punchMap(d.punches, u.id); });
  const hols = (d.holidays || []).map(h => ({ date: h.date, name: V.holName(h) }));
  const perMonth = months.map(mo => {
    const range = PR.periodRange(mo, sd), list = [];
    users.forEach(u => {
      const adjOf = (d.adjustments || []).filter(a => PR.codeKey(a.code) === PR.codeKey(u.id) && a.period === mo);   // HR settlements count in the pay, as on the employee's page
      const r = PR.computeMonth({ user: u, month: mo, punches: pm[u.id], manual: V.manualMap(d.manual), requests: reqsOf(d.requests, u.id), advances: reqsOf(d.advances || [], u.id), adjustments: adjOf, shift: shiftOf(u), payroll: d.payroll, holidays: hols,
        weekend: A.restDays(d.deptRest, u.department), today: today(), opts: { showOvertime: true, includeOvertime: incOT, offsetLate: offLate } });
      const S = r.summary;
      if (!S.hasData && !S.leaveDays && !S.salary && !S.advanceDed && !S.transport) return;
      list.push({ u, S, r });
    });
    return { mo, range, list };
  });
  return { d, users, months, perMonth };
}
async function exportPayroll(ov) {
  const emp = $('#pEmp', ov).value, dept = $('#pDept', ov).value, all = $('#pMode .on', ov).dataset.m === 'all';
  const from = $('#pFrom', ov).value, to = $('#pTo', ov).value;
  if (!all && (!from || !to || from > to)) { toast(t('err_BAD_RANGE'), 'err'); return false; }
  let D;
  try { D = await payrollData(emp, dept, from, to, all); } catch (e) { toast(errMsg(e), 'err'); return false; }
  if (!D) { toast(t('pay_empty'), 'err'); return false; }
  const { d, users, months, perMonth } = D;
  /* days that came from an HR effect, so the daily sheet says so instead of looking like a request the employee filed */
  const fxDays = {}, clearDays = {};
  (d.manual || []).filter(m => m.clearLate).forEach(m => { clearDays[PR.codeKey(m.code) + '|' + m.date] = 1; });
  (d.requests || []).filter(r => /^HE\d+$/.test(String(r.reqId || ''))).forEach(r => {
    const a = r.startDate, b = r.endDate || r.startDate;
    for (let dt = new Date(a + 'T12:00:00'); ; dt.setDate(dt.getDate() + 1)) {
      const k = A.isoDate(dt);
      fxDays[PR.codeKey(r.userId) + '|' + k] = 1;
      if (k >= b) break;
    }
  });
  /* The file is a report, not a dump: a title band, then a section per department, a sub-section per job title
     inside it, a subtotal for each department and one grand total at the end. The daily rows keep their own sheet. */
  const H = {
    sum: [t('col_code'), t('col_name'), t('col_title'), t('col_salary'), t('col_present'), t('col_absent'), t('col_leave'), t('col_late_n'), t('col_late_amt'), t('col_ded_days'), t('col_ded_amt'), t('col_adv'), t('col_adv_left'), t('col_transport'), t('col_adj'), t('col_ot_dur'), t('col_net')],
    det: [t('th_date'), t('th_day'), t('col_code'), t('col_name'), t('col_status'), t('col_first'), t('col_last'), t('col_punches'), t('col_late_min'), t('col_late_dur'), t('col_ot_min'), t('col_ot_dur'), t('th_ded_days'), t('th_ded_amt'), t('col_area'), t('col_link')]
  };
  const W = { sum: [9, 26, 18, 12, 10, 10, 10, 9, 12, 11, 12, 12, 13, 12, 12, 12, 13], det: [12, 12, 9, 24, 15, 10, 10, 24, 12, 13, 12, 13, 11, 11, 24, 38] };
  const NC = H.sum.length;
  /* Figures stay numbers, so the totals still add up, and they carry the Arabic-Egypt number format:
     thousand separators and Arabic-Indic digits. Any figure written inside text is converted the same
     way, so one sheet never mixes ١٢ and 12. The file is written by js/xlsxwrite.js, because the
     bundled SheetJS build cannot write borders or fills and the report has to be a real table. */
  const arD = v => A.State.lang === 'ar' ? String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(v);
  const dur = m => arD(fmtDur(m));
  const SUMF = { 3: 'money', 4: 'count', 5: 'count', 6: 'count', 7: 'count', 8: 'money', 9: 'count', 10: 'money', 11: 'money', 12: 'money', 13: 'money', 14: 'signed', 16: 'money' };
  const DETF = { 8: 'count', 10: 'count', 12: 'count', 13: 'money' };
  const FMT = { money: 164, count: 165, signed: 166 };                                  // a negative settlement prints in red
  const brand = (A.Brand.get() || {}).name || 'JMG';
  const by = (A.Session.get() && (A.Session.get().user.name || A.Session.get().user.id)) || '';
  const sheets = [];
  let any = false;

  perMonth.forEach(({ mo, range, list }) => {
    const detRows = [];
    const rows = [], merges = [], kinds = [], blocks = [];
    let heights = [];
    const tot = { salary: 0, days: 0, aa: 0, la: 0, lv: 0, amt: 0, net: 0, adv: 0, advLeft: 0, tr: 0, adj: 0, otm: 0, ot: 0 };
    if (!list.length) return;
    any = true;
    list.forEach(({ u, S, r }) => {
      tot.salary += S.salary; tot.days += S.deductDays; tot.aa += S.absentAmount; tot.la += S.lateEff; tot.lv += S.leaveAmount; tot.amt += S.deductAmount; tot.net += S.net; tot.adv += S.advanceDed; tot.advLeft += S.advanceLeft; tot.tr += S.transport; tot.adj += S.adjTotal; tot.otm += S.overtimeMin; tot.ot += S.overtimeEff;
      r.rows.filter(x => x.status !== 'off' && x.status !== 'pending').forEach(x => {
        detRows.push([arD(x.date), new Date(x.date + 'T12:00:00').toLocaleDateString(A.locale(), { weekday: 'long' }), u.id, nm(u), t('d_' + x.status) + (clearDays[PR.codeKey(u.id) + '|' + x.date] ? ' (' + t('clear_tag') + ')' : (fxDays[PR.codeKey(u.id) + '|' + x.date] ? ' (HR)' : '')), arD(x.first), arD(x.last), arD(x.times.join(' ')), x.late || '', x.late ? dur(x.late) : '', x.ot || '', x.ot ? dur(x.ot) : '', x.ded || '', x.amount || '', x.info && x.info !== 'beyond' ? x.info : '', x.status === 'mission' ? ((reqsOf(d.requests, u.id).find(q => q.type === 'Mission' && q.startDate === x.date) || {}).mapUrl || '') : '']);
      });
    });

    /* one full-width banner, then a row of cells */
    const band = (text, height, kind) => {
      const r = rows.length;
      rows.push([text].concat(new Array(NC - 1).fill('')));
      merges.push({ r1: r, c1: 0, r2: r, c2: NC - 1 });
      kinds[r] = kind || 'band';
      if (height) heights[r] = height;
    };
    const row = (vals, kind, height) => {
      const r = rows.length;
      rows.push(vals);
      kinds[r] = kind;
      if (height) heights[r] = height;
    };

    /* ---- the title band ---- */
    band(brand, 28, 'title');
    band(t('pay_sheet') + ' — ' + arD(V.periodText(range)), 22, 'title2');
    band(t('col_period') + ': ' + arD(range.from) + ' → ' + arD(range.to) + '   ·   ' + t('fin_export_by') + ': ' + by + '   ·   ' + t('fin_export_at') + ': ' + arD(A.isoDate(new Date())) + ' ' + arD(A.fmtTime(new Date().toTimeString().slice(0, 5))), 17, 'title3');
    row([], '');

    /* ---- one bordered block per department, a sub-section per job title ---- */
    const byDept = {};
    list.forEach(x => { const k = x.u.department || t('fin_no_dept'); (byDept[k] = byDept[k] || []).push(x); });
    Object.keys(byDept).sort((a, b) => a.localeCompare(b)).forEach(dep => {
      const items = byDept[dep];
      const first = rows.length;
      band('▪ ' + t('col_dept') + ': ' + dep + '  (' + arD(items.length) + ')', 22, 'band');
      row(H.sum.slice(), 'hdr', 30);
      const sub = { salary: 0, days: 0, la: 0, amt: 0, net: 0, adv: 0, advLeft: 0, tr: 0, adj: 0, otm: 0, ot: 0 };
      const byTitle = {};
      items.forEach(x => { const k = x.u.jobTitle || t('no_title'); (byTitle[k] = byTitle[k] || []).push(x); });
      Object.keys(byTitle).sort((a, b) => a.localeCompare(b)).forEach(ti => {
        band('   • ' + ti + '  (' + arD(byTitle[ti].length) + ')', 18, 'job');
        byTitle[ti].forEach(x => {
          const S = x.S, u = x.u;
          row([u.id, nm(u), u.jobTitle, A.r2(S.salary), S.present, S.absent, S.leaveDays, S.late, A.r2(S.lateEff), A.r2(S.deductDays), A.r2(S.deductAmount), A.r2(S.advanceDed), A.r2(S.advanceLeft), A.r2(S.transport), A.r2(S.adjTotal), dur(S.overtimeMin), A.r2(S.net)], 'emp');
          sub.salary += S.salary; sub.days += S.deductDays; sub.la += S.lateEff; sub.amt += S.deductAmount; sub.net += S.net; sub.adv += S.advanceDed; sub.advLeft += S.advanceLeft; sub.tr += S.transport; sub.adj += S.adjTotal; sub.otm += S.overtimeMin; sub.ot += S.overtimeEff;
        });
      });
      row([t('fin_dept_total') + ' ' + dep, '', '', A.r2(sub.salary), '', '', '', '', A.r2(sub.la), A.r2(sub.days), A.r2(sub.amt), A.r2(sub.adv), A.r2(sub.advLeft), A.r2(sub.tr), A.r2(sub.adj), dur(sub.otm), A.r2(sub.net)], 'sub', 20);
      merges.push({ r1: rows.length - 1, c1: 0, r2: rows.length - 1, c2: 2 });
      blocks.push({ r1: first, r2: rows.length - 1 });
      row([], '');
    });

    /* ---- the grand total, framed on its own ---- */
    row([t('totals'), '', '', A.r2(tot.salary), '', '', '', '', A.r2(tot.la), A.r2(tot.days), A.r2(tot.amt), A.r2(tot.adv), A.r2(tot.advLeft), A.r2(tot.tr), A.r2(tot.adj), dur(tot.otm), A.r2(tot.net)], 'total', 22);
    merges.push({ r1: rows.length - 1, c1: 0, r2: rows.length - 1, c2: 2 });
    const grand = rows.length - 1;

    /* ---- borders: a frame around every department block and one around the grand total ---- */
    const borderAt = (r, c) => {
      if (kinds[r] === 'total') return { t: 'medium', b: 'medium', l: 'medium', r: 'medium' };
      const blk = blocks.find(b => r >= b.r1 && r <= b.r2);
      if (!blk) return 0;
      const o = { t: 'thin', b: 'thin', l: 'thin', r: 'thin' };
      if (r === blk.r1) o.t = 'medium';
      if (r === blk.r2) o.b = 'medium';
      if (c === 0) o.l = 'medium';
      if (c === NC - 1) o.r = 'medium';
      return o;
    };
    const styleFor = (r, c, fmt) => {
      const k = kinds[r] || '', bd = borderAt(r, c), al = fmt ? 'center' : 'right';
      if (k === 'title') return { font: 't', align: 'right' };
      if (k === 'title2') return { font: 'b', align: 'right' };
      if (k === 'title3') return { font: 's', align: 'right' };
      if (k === 'band') return { font: 'w', fill: '#1E3A2F', border: bd, align: 'right' };
      if (k === 'hdr') return { font: 'b', fill: '#EAE4D2', border: bd, align: 'center', wrap: true };
      if (k === 'job') return { font: 'b', fill: '#F7F5EF', border: bd, align: 'right' };
      if (k === 'sub') return { font: 'b', fill: '#F7F5EF', border: bd, align: al, fmt: FMT[fmt] || 0 };
      if (k === 'total') return { font: 'b', fill: '#F2E6C4', border: bd, align: al, fmt: FMT[fmt] || 0 };
      if (k === 'emp') return { border: bd, align: al, fmt: FMT[fmt] || 0 };
      return null;
    };
    const toCells = (arr, fmtMap, r) => arr.map((v, c) => {
      const s = styleFor(r, c, fmtMap[c]);
      if (v === '' || v === null || v === undefined) return s ? { v: '', s } : null;
      return { v, t: typeof v === 'number' ? 'n' : 's', s };
    });
    sheets.push({ name: t('pay_sheet') + ' ' + mo, cols: W.sum, merges, heights, rows: rows.map((r, i) => toCells(r, SUMF, i)) });

    /* ---- the daily detail, same title band, its own frame ---- */
    const drows = [], dkinds = [], dmerges = [];
    const dband = (text, h, kind) => { const r = drows.length; drows.push([text].concat(new Array(H.det.length - 1).fill(''))); dmerges.push({ r1: r, c1: 0, r2: r, c2: H.det.length - 1 }); dkinds[r] = kind; dheights[r] = h; };
    const dheights = [];
    dband(brand, 26, 'title');
    dband(t('pay_details') + ' — ' + arD(V.periodText(range)), 20, 'title2');
    const dhdr = drows.length;
    drows.push(H.det.slice()); dkinds[dhdr] = 'hdr'; dheights[dhdr] = 30;
    detRows.forEach(r => { drows.push(r); dkinds[drows.length - 1] = 'emp'; });
    const dblocks = [{ r1: dhdr, r2: drows.length - 1 }];
    const dstyle = (r, c, fmt) => {
      const k = dkinds[r] || '';
      if (k === 'title') return { font: 't', align: 'right' };
      if (k === 'title2') return { font: 'b', align: 'right' };
      if (k === 'hdr') return { font: 'b', fill: '#EAE4D2', border: { t: 'medium', b: 'thin', l: c === 0 ? 'medium' : 'thin', r: c === H.det.length - 1 ? 'medium' : 'thin' }, align: 'center', wrap: true };
      if (k === 'emp') {
        const o = { t: 'thin', b: r === dblocks[0].r2 ? 'medium' : 'thin', l: c === 0 ? 'medium' : 'thin', r: c === H.det.length - 1 ? 'medium' : 'thin' };
        return { border: o, align: fmt ? 'center' : 'right', fmt: FMT[fmt] || 0 };
      }
      return null;
    };
    sheets.push({ name: t('pay_details') + ' ' + mo, cols: W.det, merges: dmerges, heights: dheights,
      rows: drows.map((r, i) => r.map((v, c) => {
        const s = dstyle(i, c, DETF[c]);
        if (v === '' || v === null || v === undefined) return s ? { v: '', s } : null;
        return { v, t: typeof v === 'number' ? 'n' : 's', s };
      })) });
  });
  if (!any) { toast(t('pay_empty'), 'err'); return false; }
  const who = emp || (dept ? dept.replace(/[^\w]+/g, '_') : 'All');
  const bytes = XW.build(sheets);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${A.Brand.slug()}-Payroll-${who}-${all ? 'AllData' : from + '_' + to}.xlsx`;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(t('export_done'));
}


/* ---------- printed pay slips ----------
   One slip per employee per month, 20 × 2.5 cm, 2 mm between them, 10 on an A4 page.
   The height is fixed, so anything too long shrinks to fit (fitSlips) instead of being clipped,
   and the same payrollData() that feeds the Excel export feeds the paper. */
const SLIP_PER_PAGE = 10;
const SLIP_W_PX = 200 / 25.4 * 96;                       // 200 mm in CSS pixels, for the preview scale
const slipAr = () => A.State.lang === 'ar';
const slipD = v => slipAr() ? String(v).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : String(v);
function slipMoney(v) {
  const n = Math.round((Number(v) || 0) * 100) / 100, a = Math.abs(n).toFixed(2).split('.');
  return slipD((n < 0 ? '-' : '') + a[0].replace(/\B(?=(\d{3})+(?!\d))/g, slipAr() ? '\u066C' : ',') + (slipAr() ? '\u066B' : '.') + a[1]);
}
function slipSigned(v) { const n = Math.round((Number(v) || 0) * 100) / 100; return n > 0 ? '+' + slipMoney(n) : slipMoney(n); }
const slipCount = v => slipD(String(Math.round(Number(v) || 0)));
const slipDec = v => slipD(String(Math.round((Number(v) || 0) * 100) / 100).replace('.', slipAr() ? '\u066B' : '.'));
const slipMonth = mo => slipD(new Date(mo + '-01T12:00:00').toLocaleDateString(A.locale(), { month: 'long', year: 'numeric' }));
function slipPeriod(range) {
  const f = new Date(range.from + 'T12:00:00'), e = new Date(range.to + 'T12:00:00');
  const md = d => d.toLocaleDateString(A.locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  return range.from.slice(0, 7) === range.to.slice(0, 7) ? slipD(String(f.getDate())) + ' → ' + slipD(md(e)) : slipD(md(f) + ' → ' + md(e));
}
function slipHTML(u, S, range, mo) {
  const brand = (A.Brand.get() || {}).name || 'JMG';
  const cell = (lb, vl, zero) => '<div class="s-fig' + (zero ? ' z' : '') + '"><span class="lb">' + esc(lb) + '</span><span class="vl">' + vl + '</span></div>';
  const figs =
    cell(t('col_salary'), slipMoney(S.salary), !S.salary) +
    cell(t('col_present'), slipCount(S.present), !S.present) +
    cell(t('col_absent'), slipCount(S.absent), !S.absent) +
    cell(t('slip_leave'), slipCount(S.leaveDays), !S.leaveDays) +
    cell(t('col_late_n'), slipCount(S.late), !S.late) +
    cell(t('col_late_amt'), slipMoney(S.lateEff), !S.lateEff) +
    cell(t('col_ded_days'), slipDec(S.deductDays), !S.deductDays) +
    cell(t('col_ded_amt'), slipMoney(S.deductAmount), !S.deductAmount) +
    cell(t('slip_adv'), slipMoney(S.advanceDed), !S.advanceDed) +
    cell(t('slip_adv_left'), slipMoney(S.advanceLeft), !S.advanceLeft) +
    cell(t('slip_transport'), slipMoney(S.transport), !S.transport) +
    cell(t('col_adj'), slipSigned(S.adjTotal), !S.adjTotal);
  const job = [u.jobTitle, u.department ? t('slip_dept') + ' ' + u.department : ''].filter(Boolean).join(' · ');
  return '<div class="slip">' +
    '<div class="s-top"><div class="s-tr"><b>' + esc(brand) + '</b><span class="s-sep">·</span><span>' + esc(t('slip_pay')) + ' ' + slipMonth(mo) + '</span></div>' +
    '<div class="s-tl">' + esc(t('col_code')) + ' <b>' + esc(String(u.id)) + '</b></div></div>' +
    '<div class="s-body">' +
    '<div class="s-who"><div class="s-nm">' + esc(nm(u)) + '</div><div class="s-jb">' + esc(job) + '</div>' +
    '<div class="s-pd">' + esc(t('col_period')) + ': ' + slipPeriod(range) + '</div></div>' +
    '<div class="s-figs">' + figs + '</div>' +
    '<div class="s-net"><div class="s-nl">' + esc(t('col_net')) + '</div><div class="s-nv">' + slipMoney(S.net) + '</div>' +
    '<div class="s-nu">' + esc(t('slip_cur')) + '</div><div class="s-sig">' + esc(t('slip_sign')) + '<span class="s-line"></span></div></div>' +
    '</div></div>';
}
/* Fixed heights mean text can only be made to fit one way: shrink it. Every nowrap line and every
   figure cell is measured against its own box and stepped down until it fits, then the slip records
   how many boxes still do not fit (data-fit) so a test pass can catch a real overflow. */
function fitSlips(root) {
  const shrink = (el, floor) => {
    const base = parseFloat(getComputedStyle(el).fontSize) || 0;
    if (!base) return;
    let fs = base, n = 0;
    el.style.fontSize = base + 'px';
    while (el.scrollWidth > el.clientWidth + 1 && fs > base * floor && n++ < 40) { fs -= base * 0.03; el.style.fontSize = fs + 'px'; }
  };
  $$('.s-nm, .s-jb, .s-pd, .s-nv', root).forEach(el => shrink(el, 0.6));
  $$('.s-fig', root).forEach(fig => {
    const lb = $('.lb', fig), vl = $('.vl', fig);
    if (!lb || !vl) return;
    const a0 = parseFloat(getComputedStyle(lb).fontSize), b0 = parseFloat(getComputedStyle(vl).fontSize);
    let a = a0, b = b0, n = 0;
    while (fig.scrollWidth > fig.clientWidth + 1 && b > b0 * 0.62 && n++ < 40) { a -= a0 * 0.03; b -= b0 * 0.03; lb.style.fontSize = a + 'px'; vl.style.fontSize = b + 'px'; }
  });
  $$('.slip', root).forEach(sl => {
    let bad = 0;
    $$('.s-fig', sl).forEach(f => { if (f.scrollWidth > f.clientWidth + 1 || f.scrollHeight > f.clientHeight + 1) bad++; });
    $$('.s-nm, .s-jb, .s-pd, .s-nv', sl).forEach(el => { if (el.scrollWidth > el.clientWidth + 1) bad++; });
    sl.dataset.fit = String(bad);
  });
}
function openSlipPreview(items) {
  const pages = Math.ceil(items.length / SLIP_PER_PAGE);
  let html = '';
  for (let i = 0; i < items.length; i += SLIP_PER_PAGE) html += '<div class="s-pg">' + items.slice(i, i + SLIP_PER_PAGE).map(x => slipHTML(x.u, x.S, x.range, x.mo)).join('') + '</div>';
  const ov = document.createElement('div');
  ov.className = 's-ov';
  ov.innerHTML = '<div class="s-bar"><h3>' + esc(t('slip_title')) + '</h3>' +
    '<span class="s-info">' + slipD(String(items.length)) + ' ' + esc(t('slip_count')) + ' · ' + slipD(String(pages)) + ' ' + esc(t('slip_pages')) + ' · ' + esc(t('slip_hint')) + '</span>' +
    '<span class="s-tip">' + esc(t('slip_print_tip')) + '</span>' +
    '<span class="s-sp"></span>' +
    '<button class="btn btn-soft" type="button" data-x>' + esc(t('btn_close')) + '</button>' +
    '<button class="btn btn-gold" type="button" data-p>' + esc(t('btn_print')) + '</button></div>' +
    '<div class="s-scroll"><div class="s-zoom">' + html + '</div></div>';
  document.body.appendChild(ov);
  const zoom = $('.s-zoom', ov), scroll = $('.s-scroll', ov);
  fitSlips(zoom);
  const fitZoom = () => {
    const k = Math.max(0.25, Math.min(1, (scroll.clientWidth - 34) / SLIP_W_PX));
    zoom.style.zoom = k < 0.995 ? String(k) : '';
  };
  fitZoom();
  const onKey = e => { if (e.key === 'Escape') close(); };
  const onResize = () => fitZoom();
  function close() {
    document.body.classList.remove('slip-mode');
    window.removeEventListener('resize', onResize); document.removeEventListener('keydown', onKey);
    ov.remove();
  }
  window.addEventListener('resize', onResize);
  document.addEventListener('keydown', onKey);
  $('[data-x]', ov).onclick = close;
  $('[data-p]', ov).onclick = () => {
    document.body.classList.add('slip-mode');                    // only the slips exist in the print stylesheet
    const done = () => { document.body.classList.remove('slip-mode'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 80);
  };
}
async function printSlips(ov) {
  const emp = $('#pEmp', ov).value, dept = $('#pDept', ov).value, all = $('#pMode .on', ov).dataset.m === 'all';
  const from = $('#pFrom', ov).value, to = $('#pTo', ov).value;
  if (!all && (!from || !to || from > to)) { toast(t('err_BAD_RANGE'), 'err'); return false; }
  let D;                                                      // the button shows its own busy state while this runs
  try { D = await payrollData(emp, dept, from, to, all); } catch (e) { toast(errMsg(e), 'err'); return false; }
  if (!D) { toast(t('pay_empty'), 'err'); return false; }
  const items = [];
  D.perMonth.forEach(m => m.list.forEach(x => items.push({ u: x.u, S: x.S, range: m.range, mo: m.mo })));
  if (!items.length) { toast(t('pay_empty'), 'err'); return false; }
  openSlipPreview(items);
}

/* HR wipes one day's lateness and forgotten-punch penalty; the punch times stay exactly as they are. */
async function clearLate(date, on) {
  if (!sel) return;
  const ok = await A.confirmDialog(t(on ? 'clear_confirm' : 'clear_undo_confirm', { d: date }), { danger: !on });
  if (!ok) return;
  try { await call('attClearLate', { code: sel.id, date, on }); }
  catch (ex) { toast(errMsg(ex), 'err'); return; }
  toast(t(on ? 'clear_done' : 'clear_undone'));
  loadEmployee({ soft: true });
}

/* ---------- HR effects ----------
   A leave, permission or mission the employee forgot to submit. It is stored as a request row that is already
   approved and carries an HE id, so attendance, the pay calculation, the export and the printed slips all count
   it exactly like a real approved request. It can be edited and voided, and every day it touches is badged so
   nobody mistakes it for something the employee submitted himself. */
const isFx = r => /^HE\d+$/.test(String((r && r.reqId) || ''));
const FX_TYPES = ['Leave', 'Permission', 'Mission'];
let fxEditing = null, fxRows = {};

function fxDates(r) {
  const out = [], a = r.startDate, b = r.endDate || r.startDate;
  if (r.type !== 'Leave') return [a];
  for (let d = new Date(a + 'T12:00:00'); ; d.setDate(d.getDate() + 1)) {
    const k = A.isoDate(d);
    out.push(k);
    if (k >= b) break;
  }
  return out;
}
function markFxDays(root) {
  const fx = (missions || []).filter(isFx);
  if (!fx.length) return;
  $$('tr', root || $('#dayBody')).forEach(tr => {
    const cell0 = tr.children[0];
    const d = cell0 ? cell0.textContent.trim() : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return;
    const hit = fx.filter(r => d >= r.startDate && d <= (r.endDate || r.startDate));
    if (!hit.length) return;
    tr.classList.add('hr-fx');
    const cell = tr.children[6];
    if (cell && !cell.querySelector('.badge.hr')) cell.insertAdjacentHTML('beforeend',
      ` <span class="badge hr" title="${esc(hit.map(r => t('fx_type_' + r.type) + (r.note ? ' - ' + r.note : '')).join(' / '))}">${esc(t('fx_badge'))}</span>`);
  });
}
function fxRowHTML(r) {
  const when = r.type === 'Leave' ? `${r.startDate} → ${r.endDate}`
    : r.type === 'Permission' ? `${r.startDate} ${r.startTime}-${r.endTime}` : r.startDate;
  return `<div class="fx-row${r.voided ? ' void' : ''}" data-id="${esc(r.id)}">
    <span class="badge fx-${esc(r.type)}">${esc(t('fx_type_' + r.type))}</span>
    <span class="fx-when num">${esc(when)}</span>
    <span class="fx-note">${esc(r.note || r.mission || '')}</span>
    ${r.voided ? `<span class="badge">${esc(t('fx_voided'))}</span>` : ''}
    <span class="sm fx-by">${esc(r.byName || '')}</span>
    <button type="button" class="btn-icon" data-fxedit="${esc(r.id)}" title="${esc(t('fx_edit'))}">${A.icon('edit', 13)}</button>
    <button type="button" class="btn-icon" data-fxvoid="${esc(r.id)}" data-state="${r.voided ? 'approved' : 'cancelled'}" title="${esc(t(r.voided ? 'fx_restore' : 'fx_void'))}">${A.icon(r.voided ? 'check' : 'trash', 13)}</button>
  </div>`;
}
async function fxLoad(ov) {
  const box = $('#fxList', ov), userId = $('#fxEmp', ov).value;
  if (!box) return;
  box.innerHTML = `<div class="sk" style="height:40px"></div>`;
  try {
    const d = await call('hrEffectList', { userId, period: month });
    fxRows = {};
    (d.rows || []).forEach(r => { fxRows[r.id] = r; });
    box.innerHTML = (d.rows || []).length
      ? `<div class="fx-head">${esc(t('fx_list'))} <span class="sm">— ${esc(t('fx_list_hint'))}</span></div>` + d.rows.map(fxRowHTML).join('')
      : `<div class="fx-head">${esc(t('fx_list'))}</div><div class="empty sm">${esc(t('fx_none'))}</div>`;
  } catch (e) { box.innerHTML = `<div class="empty sm">${esc(errMsg(e))}</div>`; }
}
function fxTypeUI(ov) {
  const type = $('#fxType', ov).value;
  $('#fxToWrap', ov).hidden = type !== 'Leave';
  $('#fxTimeWrap', ov).hidden = type !== 'Permission';
  $('#fxNote', ov).placeholder = t(type === 'Mission' ? 'fx_mission_ph' : 'fx_note_ph');
}
function fxReset(ov) {
  fxEditing = null;
  const hint = $('#fxEditHint', ov);
  if (hint) hint.hidden = true;
  $('#fxNote', ov).value = '';
}
async function openEffects() {
  if (lockedNow()) { toast(t('err_MONTH_LOCKED'), 'err'); return; }
  const users = meta.users.slice().sort((a, b) => nm(a).localeCompare(nm(b)));
  const R = PR.periodRange(month, meta.payroll.cycleStartDay);
  const def = (today() >= R.from && today() <= R.to) ? today() : R.from;
  const m = A.modal({
    title: t('fx_title') + ' — ' + slipMonth(month),
    body: `<div class="fx-form">
      <div class="row2">
        <div class="field"><label for="fxEmp">${esc(t('fx_emp'))}</label><select class="input" id="fxEmp">${users.map(u => opt(u.id, `${nm(u)} (${u.id})`, sel && u.id === sel.id)).join('')}</select></div>
        <div class="field"><label for="fxType">${esc(t('fx_type'))}</label><select class="input" id="fxType">${FX_TYPES.map(k => opt(k, t('fx_type_' + k))).join('')}</select></div>
      </div>
      <div class="row2">
        <div class="field"><label for="fxFrom">${esc(t('fx_from'))}</label><input class="input" type="date" id="fxFrom" value="${esc(def)}"></div>
        <div class="field" id="fxToWrap"><label for="fxTo">${esc(t('fx_to'))}</label><input class="input" type="date" id="fxTo" value="${esc(def)}"></div>
      </div>
      <div class="row2" id="fxTimeWrap" hidden>
        <div class="field"><label for="fxT1">${esc(t('fx_time_from'))}</label><input class="input" type="time" id="fxT1" value="09:00"></div>
        <div class="field"><label for="fxT2">${esc(t('fx_time_to'))}</label><input class="input" type="time" id="fxT2" value="11:00"></div>
      </div>
      <div class="field"><label for="fxNote">${esc(t('fx_note'))}</label><input class="input" id="fxNote" maxlength="200" placeholder="${esc(t('fx_note_ph'))}"></div>
      <div class="fx-editing" id="fxEditHint" hidden>${esc(t('fx_editing'))} <button type="button" class="btn btn-soft btn-xs" data-fxcancel>${esc(t('fx_cancel_edit'))}</button></div>
      <p class="note fx-hint">${esc(t('fx_hint'))}</p>
      <div class="fx-list" id="fxList"></div>
    </div>`,
    actions: [
      { label: t('btn_close'), cls: 'btn-soft' },
      { label: t('fx_save'), cls: 'btn-gold', close: false, onClick: ov => fxSave(ov) }
    ]
  });
  const ov = m.el;
  $('#fxType', ov).addEventListener('change', () => fxTypeUI(ov));
  $('#fxEmp', ov).addEventListener('change', () => { fxReset(ov); fxLoad(ov); });
  fxTypeUI(ov);
  fxLoad(ov);
  ov.addEventListener('click', e => {
    if (e.target.closest('[data-fxcancel]')) { fxReset(ov); return; }
    const ed = e.target.closest('[data-fxedit]');
    if (ed) {
      const r = fxRows[ed.dataset.fxedit]; if (!r) return;
      fxEditing = r.id;
      $('#fxType', ov).value = r.type; fxTypeUI(ov);
      $('#fxFrom', ov).value = r.startDate;
      if (r.type === 'Leave') $('#fxTo', ov).value = r.endDate || r.startDate;
      if (r.type === 'Permission') { $('#fxT1', ov).value = r.startTime || '09:00'; $('#fxT2', ov).value = r.endTime || '11:00'; }
      $('#fxNote', ov).value = r.note || (r.type === 'Mission' ? r.mission : '') || '';
      $('#fxEditHint', ov).hidden = false;
      $('#fxNote', ov).focus();
      return;
    }
    const vd = e.target.closest('[data-fxvoid]');
    if (vd) { fxVoid(ov, vd.dataset.fxvoid, vd.dataset.state === 'approved'); }
  });
}
async function fxSave(ov) {
  const userId = $('#fxEmp', ov).value, type = $('#fxType', ov).value;
  const body = { userId, type, note: ($('#fxNote', ov).value || '').trim() };
  if (fxEditing) body.id = fxEditing;
  if (type === 'Leave') { body.startDate = $('#fxFrom', ov).value; body.endDate = $('#fxTo', ov).value; }
  else if (type === 'Permission') { body.startDate = $('#fxFrom', ov).value; body.startTime = $('#fxT1', ov).value; body.endTime = $('#fxT2', ov).value; }
  else { body.startDate = $('#fxFrom', ov).value; body.mission = body.note; }
  const editing = !!fxEditing;
  try { await call('hrEffectSave', body); } catch (e) { toast(errMsg(e), 'err'); return false; }
  toast(t(editing ? 'fx_saved_edit' : 'fx_saved'));
  fxReset(ov);
  fxLoad(ov);
  if (sel && PR.codeKey(sel.id) === PR.codeKey(userId)) loadEmployee({ soft: true });
  return true;
}
async function fxVoid(ov, id, restore) {
  const ok = await A.confirmDialog(t(restore ? 'fx_restore_confirm' : 'fx_void_confirm'));
  if (!ok) return;
  try { await call('hrEffectVoid', { id, state: restore ? 'approved' : 'cancelled' }); }
  catch (e) { toast(errMsg(e), 'err'); return; }
  toast(t(restore ? 'fx_restored' : 'fx_voided_toast'));
  fxLoad(ov);
  if (sel) loadEmployee({ soft: true });
}

/* ---------- boot ---------- */
async function loadMeta() {
  try {
    meta = await call('hrAttendanceData', { metaOnly: true });
    if (!month || arguments[0] === true) month = meta.currentPeriod;
    const mi = $('#month'); mi.value = month; mi.max = meta.currentPeriod;
    renderLockBar();                                   // the month is known now: the bar text and the lock button follow
    if (document.activeElement === $('#q')) showSugg();
  } catch (e) { toast(errMsg(e), 'err'); }
}
function renderStatic() {
  $('#uploadBtn').innerHTML = icon('download', 18) + esc(t('btn_upload_punch'));
  $('#payBtn').innerHTML = icon('wallet', 18) + esc(t('btn_export_payroll'));
  // the rules live on their own page now
  if (view) renderEmployee();
}
A.boot({
  page: 'attendance',
  roles: ['HR'],
  onReady() {
    initSearch();
    $('#dayBody').addEventListener('click', e => {
      const b = e.target.closest('[data-day]'); if (b) { editDay(b.dataset.day); return; }
      const c = e.target.closest('[data-clear]'); if (c) clearLate(c.dataset.clear, c.dataset.on === '1');
    });
    document.addEventListener('click', e => {
      if (e.target.closest('#lockMonth')) { setLock(lockedNow() ? 'open' : 'closed'); return; }
      if (e.target.closest('#fxBtn')) { openEffects(); return; }
      if (e.target.closest('#adjAdd')) { adjAdd(); return; }
      const del = e.target.closest('[data-adjdel]'); if (del) adjDel(del.dataset.adjdel);
    });
    const mEl = $('#month'); if (mEl) mEl.addEventListener('change', () => { if (sel) loadEmployee(); else renderLockBar(); });
    $('#uploadBtn').addEventListener('click', openUpload);
    $('#payBtn').addEventListener('click', () => { if (meta) openPayroll(); });
    renderStatic(); renderLockBar();
    A.onLang(() => { renderStatic(); renderLockBar(); });
    loadMeta();

    /* Live punches: the bridge on the office server writes straight into the sheet, so pull the open
       employee again every 25 seconds while the page is visible and no dialog is open. */
    const stamp = document.createElement('span');
    stamp.id = 'liveStamp';
    stamp.style.cssText = 'font-size:12px;color:#5B6572;margin-inline-start:10px;white-space:nowrap';
    const mHost = $('#month');
    const mField = (mHost && mHost.closest('.field')) || (mHost && mHost.parentNode);
    if (mField) mField.appendChild(stamp);
    const stampNow = () => {
      if (!stamp) return;
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
      stamp.textContent = (A.State.lang === 'ar' ? 'آخر تحديث ' : 'Updated ') + A.fmtTime(hh + ':' + mm);
    };
    setInterval(() => {
      if (document.hidden || !sel) return;
      A.quiet(() => loadEmployee({ soft: true })).then(ok => { if (ok) stampNow(); }).catch(() => {});
    }, 25000);
  }
});
})();
