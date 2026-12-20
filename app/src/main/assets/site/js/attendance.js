/* JMG HR Portal — attendance.js */
(function () {
'use strict';
const A = App, PR = window.Payroll;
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
async function loadEmployee() {
  if (!sel || !meta) return;
  const R = PR.periodRange(month, meta.payroll.cycleStartDay);
  $('#pick').hidden = true; $('#empView').hidden = false;
  $('#dayBody').innerHTML = `<tr><td colspan="10"><div class="sk" style="height:44px"></div></td></tr>`;
  let d;
  try { d = await call('hrAttendanceData', { from: R.from, to: R.to, codes: [sel.id] }); } catch (e) { toast(errMsg(e), 'err'); return; }
  const uu = d.users.find(u => u.id === sel.id) || sel;
  if (d.locks) locks = d.locks;
  adj = (d.adjustments || []).filter(a => a.code === sel.id && a.period === month);
  view = PR.computeMonth({ user: uu, month, punches: punchMap(d.punches, sel.id), manual: V.manualMap(d.manual), adjustments: adj, permCover: (d.permCover || {})[PR.codeKey(sel.id)] || {}, locked: lockedNow(), requests: reqsOf(d.requests, sel.id), advances: reqsOf(d.advances || [], sel.id), shift: shiftFor(sel), payroll: meta.payroll,
    holidays: (d.holidays || []).map(h => ({ date: h.date, name: V.holName(h) })), weekend: A.restDays(d.deptRest, uu.department), today: today(), opts: { showOvertime: true } });
  missions = reqsOf(d.requests, sel.id);
  renderEmployee();
}
function renderEmployee() {
  if (!view || !sel) return;
  const S = view.summary, sh = shiftFor(sel);
  $('#empName').textContent = `${nm(sel)} (${sel.id})`;
  $('#empMeta').textContent = [sel.jobTitle, sel.department, sh ? `${sh.name} ${A.fmtTime(sh.start)} - ${A.fmtTime(sh.end)}` : '', V.periodText(S.range)].filter(Boolean).join(' - ');
  $('#sum').innerHTML = V.summaryHTML(S);
  $('#noData').hidden = S.hasData;
  const lk = lockedNow();
  $('#dayBody').innerHTML = V.rowsHTML(view.rows, true, !lk, lk ? t('att_locked_row') : '');   // no edit buttons on a closed month
  $('#msnBody').innerHTML = V.missionsHTML(missions);
  renderLockBar(); renderAdj();
}

/* ---------- closing a month that has been paid ---------- */
const lockOf = () => locks[month] || null;
const lockedNow = () => { const l = lockOf(); return !!l && l.state === 'closed'; };
function renderLockBar() {
  const bar = $('#lockBar'); if (!bar) return;
  const l = lockOf(), closed = lockedNow();
  bar.className = 'lock-bar' + (closed ? ' closed' : '');
  bar.innerHTML = `<div class="lock-state">${A.icon(closed ? 'lock' : 'edit', 16)}<b>${esc(t(closed ? 'lock_closed' : 'lock_open', { m: month || '' }))}</b>
      ${l && l.at ? `<span class="sm">${esc(t('lock_by', { who: l.by || '-', at: String(l.at).slice(0, 16).replace('T', ' ') }))}</span>` : ''}</div>
    <button type="button" class="btn ${closed ? 'btn-soft' : 'btn-gold'} btn-xs" id="lockBtn">${esc(t(closed ? 'lock_reopen_btn' : 'lock_close_btn'))}</button>`;
}
async function setLock(state) {
  const closed = state === 'closed';
  const ok = await A.confirmDialog(t(closed ? 'lock_confirm_close' : 'lock_confirm_open', { m: month || '' }), { danger: closed });
  if (!ok) return;
  try { const d = await call('payLock', { period: month, state: state }); locks = d.locks || locks; toast(t(closed ? 'lock_done_closed' : 'lock_done_open')); }
  catch (ex) { toast(errMsg(ex), 'err'); return; }
  renderLockBar();
  if (sel) loadEmployee();
}

/* ---------- named adjustments: how a closed month still gets corrected ---------- */
function renderAdj() {
  const box = $('#adjBox'); if (!box) return;
  const rows = (view && view.summary.adjList) || [];
  const body = rows.length ? rows.map(a => `<div class="adj-row"><span class="badge adj-${esc(a.type)}">${esc(t('adj_' + a.type))}</span>
      <b class="num">${esc(money(a.amount))} ${esc(t('cur'))}</b><span class="adj-why">${esc(a.reason || '')}</span>
      <span class="sm">${esc(a.by || '')}</span><button type="button" class="btn-icon" data-adjdel="${esc(a.id)}" title="${esc(t('att_delete'))}">${A.icon('x', 13)}</button></div>`).join('')
    : `<div class="empty sm">${esc(t('adj_empty'))}</div>`;
  box.innerHTML = `<div class="adj-head"><span class="hint">${esc(t('adj_hint'))}</span><button type="button" class="btn btn-soft btn-xs" id="adjAdd">${esc(t('adj_add'))}</button></div>${body}`;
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
        try { await call('payAdjust', { code: sel.id, period: month, type: $('#adjType', ov).value, amount: Number(amount), reason: reason }); toast(t('adj_saved')); await loadEmployee(); return true; }
        catch (ex) { err.textContent = errMsg(ex); return false; }
      } }
    ]
  });
}
async function adjDel(id) {
  const ok = await A.confirmDialog(t('adj_delete_confirm'), { danger: true });
  if (!ok) return;
  try { await call('payAdjustDelete', { id: id }); toast(t('adj_deleted')); await loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); }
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
        try { await call('attCorrect', body); toast(t('att_saved')); await loadEmployee(); return true; }
        catch (ex) { err.textContent = errMsg(ex); return false; }
      } }
    ].filter(Boolean)
  });
}
async function delDay(date) {
  if (!(await A.confirmDialog(t('att_delete_confirm'), { danger: true }))) return false;
  try { await call('attCorrectDelete', { code: sel.id, date: date }); toast(t('att_deleted')); await loadEmployee(); return true; }
  catch (ex) { toast(errMsg(ex), 'err'); return false; }
}

/* ---------- lateness rules ---------- */
const DED = [[0.25, 'ded_025'], [0.5, 'ded_05'], [0.75, 'ded_075'], [1, 'ded_1'], [1.5, 'ded_15'], [2, 'ded_2']];
function tierRow(tr) {
  const sel2 = DED.some(d => d[0] === tr.days) ? DED : DED.concat([[tr.days, 'ded_1']]);
  return `<div class="tier-row"><span>${esc(t('tier_after'))}</span><input class="input" type="number" min="1" max="1440" value="${esc(tr.after)}" data-after aria-label="${esc(t('tier_min'))}"><span>${esc(t('tier_min'))}</span><span>${esc(t('tier_deduct'))}</span>
    <select class="input" data-days>${sel2.map(d => opt(d[0], DED.some(x => x[0] === d[0]) ? t(d[1]) : `${d[0]} ${t('u_days')}`, d[0] === tr.days)).join('')}</select>
    <button class="btn btn-bad btn-xs" type="button" data-rm aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></div>`;
}
function renderRules() {
  const P = meta.payroll;
  $('#tiers').innerHTML = P.lateTiers.map(tierRow).join('');
  $('#basis').value = P.dayBasis; $('#dedLeave').checked = P.deductApprovedLeave; $('#reqLoc').checked = P.requireLocation !== false;
  const AO = P.autoOut || {}; $('#aoOn').checked = AO.on !== false; $('#aoTime').value = AO.time || '00:00';
  $('#cycleDay').value = P.cycleStartDay || 1; $('#absDays').value = P.absentNoExcuseDays === undefined ? 1 : P.absentNoExcuseDays; $('#beyondDays').value = P.leaveBeyondBalanceDays === undefined ? 1 : P.leaveBeyondBalanceDays; $('#allowBeyond').checked = P.allowBeyondBalance !== false;
  const OT = P.overtime || {}; $('#otMin').value = OT.minMinutes || 0; $('#otNormal').value = OT.multNormal === undefined ? 1 : OT.multNormal; $('#otOff').value = OT.multOff === undefined ? 1 : OT.multOff; $('#otHol').value = OT.multHoliday === undefined ? 1 : OT.multHoliday; $('#otInclude').checked = OT.includeInPayroll !== false; $('#otOffset').checked = !!OT.offsetLate;
  const AD = P.advance || { maxPercent: 50, maxAmount: 0, perMonth: 1, installments: 1 };
  $('#advPct').value = AD.maxPercent; $('#advMax').value = AD.maxAmount; $('#advPer').value = AD.perMonth; $('#advInst').value = AD.installments;
  $('#addTier').innerHTML = icon('plus', 14) + esc(t('btn_add_tier'));
}
function collectTiers() {
  return $$('#tiers .tier-row').map(r => ({ after: Math.round(Number($('[data-after]', r).value) || 0), days: Number($('[data-days]', r).value) }));
}
function initRules() {
  $('#addTier').addEventListener('click', () => {
    const cur = collectTiers(), last = cur[cur.length - 1];
    meta.payroll.lateTiers = cur.concat([{ after: last ? last.after + 30 : 15, days: 0.25 }]); renderRules();
  });
  $('#tiers').addEventListener('click', e => {
    const b = e.target.closest('[data-rm]'); if (!b) return;
    const rows = $$('#tiers .tier-row'), i = rows.indexOf(b.closest('.tier-row'));
    const cur = collectTiers(); cur.splice(i, 1); meta.payroll.lateTiers = cur; renderRules();
  });
  $('#saveRules').addEventListener('click', async e => {
    const btn = e.currentTarget; setBusy(btn, true);
    try {
      const d = await call('hrSaveSettings', { payroll: { lateTiers: collectTiers(), dayBasis: $('#basis').value, deductApprovedLeave: $('#dedLeave').checked, requireLocation: $('#reqLoc').checked, cycleStartDay: Number($('#cycleDay').value) || 1, absentNoExcuseDays: Number($('#absDays').value), leaveBeyondBalanceDays: Number($('#beyondDays').value), allowBeyondBalance: $('#allowBeyond').checked,
        overtime: { minMinutes: Number($('#otMin').value) || 0, multNormal: Number($('#otNormal').value), multOff: Number($('#otOff').value), multHoliday: Number($('#otHol').value), includeInPayroll: $('#otInclude').checked, offsetLate: $('#otOffset').checked },
        autoOut: { on: $('#aoOn').checked, time: $('#aoTime').value || '00:00' },
        advance: { maxPercent: Number($('#advPct').value) || 0, maxAmount: Number($('#advMax').value) || 0, perMonth: Number($('#advPer').value) || 1, installments: Number($('#advInst').value) || 1 } } });
      const periodChanged = meta.payroll.cycleStartDay !== d.payroll.cycleStartDay;
      meta.payroll = d.payroll; renderRules(); toast(t('toast_rules'));
      if (periodChanged) await loadMeta(true);
      if (sel) loadEmployee();
    } catch (ex) { toast(errMsg(ex), 'err'); }
    setBusy(btn, false);
  });
}

/* ---------- official holidays ---------- */
function renderHolidays() {
  const y = Number($('#holYear').value) || new Date().getFullYear();
  $('#holYear').value = y;
  $('#genHol').textContent = t('btn_gen_holidays', { y });
  const list = meta.holidays.filter(h => h.date.slice(0, 4) === String(y)).sort((a, b) => (a.date < b.date ? -1 : 1));
  const est = new Set(PR.egyptHolidays(y).filter(h => h.approx).map(h => h.date));
  $('#holList').innerHTML = list.length ? list.map(h => `<div class="hol-row"><span><b>${esc(V.holName(h))}</b>${est.has(h.date) ? `<span class="est">${esc(t('hol_est'))}</span>` : ''}</span><span class="dt">${esc(h.date)} <button class="btn btn-bad btn-xs" type="button" data-hdel="${esc(h.date)}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></span></div>`).join('') : `<div class="empty">${esc(t('hol_empty'))}</div>`;
}
function initHolidays() {
  $('#holYear').value = new Date().getFullYear();
  $('#holYear').addEventListener('change', renderHolidays);
  $('#genHol').addEventListener('click', async e => {
    const y = Number($('#holYear').value), btn = e.currentTarget; setBusy(btn, true);
    try { const d = await call('hrSaveHolidays', { rows: PR.egyptHolidays(y), overwrite: false }); meta.holidays = d.holidays; renderHolidays(); toast(t('toast_hol_added', { n: d.added })); if (sel) loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); }
    setBusy(btn, false);
  });
  $('#holForm').addEventListener('submit', async e => {
    e.preventDefault();
    const row = { date: $('#holDate').value, name: $('#holName').value.trim() }; if (!row.date || !row.name) return;
    try { const d = await call('hrSaveHolidays', { rows: [row] }); meta.holidays = d.holidays; $('#holName').value = ''; renderHolidays(); toast(t('toast_hol_added', { n: Math.max(1, d.added + d.updated) })); if (sel) loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); }
  });
  $('#holList').addEventListener('click', async e => {
    const b = e.target.closest('[data-hdel]'); if (!b) return;
    try { const d = await call('hrDeleteHoliday', { date: b.dataset.hdel }); meta.holidays = d.holidays; renderHolidays(); toast(t('toast_hol_deleted')); if (sel) loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); }
  });
}

/* ---------- shifts ---------- */
function renderShifts() {
  $('#shifts').innerHTML = meta.shifts.map((s, i) => `<div class="shift-row"><div><b>${esc(s.name)}</b>${i === 0 ? ` <span class="hint">(${esc(t('no_shift'))})</span>` : ''}<div class="tm">${esc(A.fmtTime(s.start))} - ${esc(A.fmtTime(s.end))}</div></div>
    <div class="acts"><button class="btn btn-soft btn-xs" type="button" data-sedit="${esc(s.id)}" aria-label="${esc(t('edit_shift_title'))}">${icon('edit', 14)}${esc(t('edit_shift_title'))}</button><button class="btn btn-bad btn-xs" type="button" data-sdel="${esc(s.id)}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></div></div>`).join('');
  $('#addShift').innerHTML = icon('plus', 14) + esc(t('btn_add_shift'));
}
function shiftModal(s) {
  A.modal({
    title: t('edit_shift_title'),
    body: `<div class="form"><div class="field"><label for="shName">${esc(t('f_shift_name'))}</label><input class="input" id="shName" maxlength="40" value="${esc(s ? s.name : '')}"></div>
      <div class="row2"><div class="field"><label for="shStart">${esc(t('f_shift_start'))}</label><input class="input" id="shStart" type="time" value="${esc(s ? s.start : '09:00')}"></div>
      <div class="field"><label for="shEnd">${esc(t('f_shift_end'))}</label><input class="input" id="shEnd" type="time" value="${esc(s ? s.end : '17:00')}"></div></div></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const p = { id: s ? s.id : '', name: $('#shName', ov).value.trim(), start: $('#shStart', ov).value, end: $('#shEnd', ov).value };
        if (!p.name || !p.start || !p.end) { toast(t('err_MISSING'), 'err'); return false; }
        try { const d = await call('hrSaveShift', p); meta.shifts = d.overview.shifts; renderShifts(); toast(t('toast_shift_saved')); if (sel) loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
}
function initShifts() {
  $('#addShift').addEventListener('click', () => shiftModal(null));
  $('#shifts').addEventListener('click', async e => {
    const ed = e.target.closest('[data-sedit]'), del = e.target.closest('[data-sdel]');
    if (ed) shiftModal(meta.shifts.find(s => s.id === ed.dataset.sedit));
    else if (del) {
      const s = meta.shifts.find(x => x.id === del.dataset.sdel);
      if (!(await A.confirmDialog(t('confirm_del_shift', { name: s.name }), { danger: true }))) return;
      try { const d = await call('hrDeleteShift', { id: s.id }); meta.shifts = d.overview.shifts; renderShifts(); toast(t('toast_shift_deleted')); if (sel) loadEmployee(); } catch (ex) { toast(errMsg(ex), 'err'); }
    }
  });
}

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
    if (sel) loadEmployee();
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
      <label class="check"><input type="checkbox" id="pOtInc"${(meta.payroll.overtime || {}).includeInPayroll !== false ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t('f_ot_include'))}</span></label>
      <label class="check"><input type="checkbox" id="pOtOff"${(meta.payroll.overtime || {}).offsetLate ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t('f_ot_offset'))}</span></label></div>`,
    actions: [{ label: t('btn_no'), cls: 'btn-soft' }, { label: t('btn_download'), cls: 'btn-gold', onClick: ov => exportPayroll(ov) }]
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
async function exportPayroll(ov) {
  const emp = $('#pEmp', ov).value, dept = $('#pDept', ov).value, all = $('#pMode .on', ov).dataset.m === 'all';
  const incOT = $('#pOtInc', ov).checked, offLate = $('#pOtOff', ov).checked;
  let from = $('#pFrom', ov).value, to = $('#pTo', ov).value;
  if (!all && (!from || !to || from > to)) { toast(t('err_BAD_RANGE'), 'err'); return false; }
  const sd = meta.payroll.cycleStartDay, cur = meta.currentPeriod;
  const R1 = all ? '2000-01-01' : PR.periodRange(from, sd).from, R2 = all ? today() : PR.periodRange(to, sd).to;
  let d;
  try { d = await call('hrAttendanceData', { from: R1, to: R2 }); } catch (e) { toast(errMsg(e), 'err'); return false; }
  const users = d.users.filter(u => (!emp || u.id === emp) && (!dept || u.department === dept));
  if (!users.length) { toast(t('pay_empty'), 'err'); return false; }
  let months;
  if (all) {
    const seen = d.punches.map(p => PR.periodKey(p.date, sd)).concat(d.requests.map(r => PR.periodKey(r.startDate, sd))).sort();
    months = seen.length ? monthsBetween(seen[0], cur) : [cur];
  } else months = monthsBetween(from, to);
  const shiftOf = u => d.shifts.find(s => s.id === u.shiftId) || d.shifts[0] || null;
  const pm = {}; users.forEach(u => { pm[u.id] = punchMap(d.punches, u.id); });
  const hols = (d.holidays || []).map(h => ({ date: h.date, name: V.holName(h) }));
  const H = {
    sum: [t('col_code'), t('col_name'), t('col_dept'), t('col_title'), t('col_salary'), t('col_rate'), t('col_present'), t('col_absent'), t('sum_holidays'), t('col_leave'), t('col_late_n'), t('col_ded_days'), t('col_absent_amt'), t('col_late_amt'), t('col_leave_amt'), t('col_ded_amt'), t('col_adv'), t('col_adv_left'), t('col_transport'), t('col_ot_min'), t('col_ot_dur'), t('col_ot_amt'), t('col_net')],
    det: [t('th_date'), t('th_day'), t('col_code'), t('col_name'), t('col_status'), t('col_first'), t('col_last'), t('col_punches'), t('col_late_min'), t('col_late_dur'), t('col_ot_min'), t('col_ot_dur'), t('th_ded_days'), t('th_ded_amt'), t('col_area'), t('col_link')]
  };
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: A.State.lang === 'ar' }] };
  let any = false;
  months.forEach(mo => {
    const sumRows = [], detRows = [], tot = { salary: 0, days: 0, aa: 0, la: 0, lv: 0, amt: 0, net: 0, adv: 0, advLeft: 0, tr: 0, otm: 0, ot: 0 };
    users.forEach(u => {
      const r = PR.computeMonth({ user: u, month: mo, punches: pm[u.id], manual: V.manualMap(d.manual), requests: reqsOf(d.requests, u.id), advances: reqsOf(d.advances || [], u.id), shift: shiftOf(u), payroll: d.payroll, holidays: hols,
        weekend: A.restDays(d.deptRest, u.department), today: today(), opts: { showOvertime: true, includeOvertime: incOT, offsetLate: offLate } });
      const S = r.summary;
      if (!S.hasData && !S.leaveDays && !S.salary && !S.advanceDed && !S.transport) return;
      any = true;
      sumRows.push([u.id, nm(u), u.department, u.jobTitle, S.salary, S.rate, S.present, S.absent, S.holidays, S.leaveDays, S.late, S.deductDays, S.absentAmount, S.lateEff, S.leaveAmount, S.deductAmount, S.advanceDed, S.advanceLeft, S.transport, S.overtimeMin, fmtDur(S.overtimeMin), S.overtimeEff, S.net]);
      tot.salary += S.salary; tot.days += S.deductDays; tot.aa += S.absentAmount; tot.la += S.lateEff; tot.lv += S.leaveAmount; tot.amt += S.deductAmount; tot.net += S.net; tot.adv += S.advanceDed; tot.advLeft += S.advanceLeft; tot.tr += S.transport; tot.otm += S.overtimeMin; tot.ot += S.overtimeEff;
      r.rows.filter(x => x.status !== 'off' && x.status !== 'pending').forEach(x => {
        detRows.push([x.date, new Date(x.date + 'T12:00:00').toLocaleDateString(A.locale(), { weekday: 'long' }), u.id, nm(u), t('d_' + x.status), x.first, x.last, x.times.join(' '), x.late || '', x.late ? fmtDur(x.late) : '', x.ot || '', x.ot ? fmtDur(x.ot) : '', x.ded || '', x.amount || '', x.info && x.info !== 'beyond' ? x.info : '', x.status === 'mission' ? ((reqsOf(d.requests, u.id).find(q => q.type === 'Mission' && q.startDate === x.date) || {}).mapUrl || '') : '']);
      });
    });
    if (!sumRows.length) return;
    sumRows.push([t('totals'), '', '', '', A.r2(tot.salary), '', '', '', '', '', '', A.r2(tot.days), A.r2(tot.aa), A.r2(tot.la), A.r2(tot.lv), A.r2(tot.amt), A.r2(tot.adv), A.r2(tot.advLeft), A.r2(tot.tr), tot.otm, fmtDur(tot.otm), A.r2(tot.ot), A.r2(tot.net)]);
    const ws1 = XLSX.utils.aoa_to_sheet([H.sum, ...sumRows]); ws1['!cols'] = [10, 24, 16, 18, 12, 10, 10, 10, 10, 12, 10, 14, 12, 12, 12, 14, 12, 12, 12, 12, 14, 12, 14].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws1, `${t('pay_sheet')} ${mo}`);
    const ws2 = XLSX.utils.aoa_to_sheet([H.det, ...detRows]); ws2['!cols'] = [12, 12, 10, 24, 16, 10, 10, 26, 12, 14, 12, 14, 12, 12, 24, 40].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws2, `${t('pay_details')} ${mo}`);
  });
  if (!any) { toast(t('pay_empty'), 'err'); return false; }
  const who = emp || (dept ? dept.replace(/[^\w]+/g, '_') : 'All');
  XLSX.writeFile(wb, `${A.Brand.slug()}-Payroll-${who}-${all ? 'AllData' : from + '_' + to}.xlsx`);
  toast(t('export_done'));
}

/* ---------- boot ---------- */
async function loadMeta() {
  try {
    meta = await call('hrAttendanceData', { metaOnly: true });
    if (!month || arguments[0] === true) month = meta.currentPeriod;
    const mi = $('#month'); mi.value = month; mi.max = meta.currentPeriod;
    renderRules(); renderShifts(); renderHolidays(); if (document.activeElement === $('#q')) showSugg();
  } catch (e) { toast(errMsg(e), 'err'); }
}
function renderStatic() {
  $('#uploadBtn').innerHTML = icon('download', 18) + esc(t('btn_upload_punch'));
  $('#payBtn').innerHTML = icon('wallet', 18) + esc(t('btn_export_payroll'));
  if (meta) { renderRules(); renderShifts(); }
  if (view) renderEmployee();
}
A.boot({
  page: 'attendance',
  roles: ['HR'],
  onReady() {
    initSearch(); initRules(); initShifts(); initHolidays();
    $('#dayBody').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) { editDay(b.dataset.day); } });
    document.addEventListener('click', e => {
      if (e.target.closest('#lockBtn')) { setLock(lockedNow() ? 'open' : 'closed'); return; }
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
    if (mHost && mHost.parentNode) mHost.parentNode.appendChild(stamp);
    const stampNow = () => {
      if (!stamp) return;
      const d = new Date();
      const hh = String(d.getHours()).padStart(2, '0'), mm = String(d.getMinutes()).padStart(2, '0');
      stamp.textContent = (A.State.lang === 'ar' ? 'آخر تحديث ' : 'Updated ') + A.fmtTime(hh + ':' + mm);
    };
    setInterval(() => {
      if (document.hidden || !sel || document.querySelector('.overlay')) return;
      Promise.resolve(loadEmployee()).then(stampNow).catch(() => {});
    }, 25000);
  }
});
})();
