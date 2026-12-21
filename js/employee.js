/* JMG HR Portal — employee.js
   «حسابي»: the employee's one page. His leave and permission balances, the request buttons (each one opens
   its own form in a popup) and his list of requests with what he can do with each. There is no separate
   requests page: everything about his own requests lives here. */
(function () {
'use strict';
const A = App;
const { $, esc, t, call, icon, toast, errMsg, setBusy, fmtNum } = A;
const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const opt = (v, l, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(l)}</option>`;

let user, data = null;

/* every request type the buttons offer, in the order they are drawn */
const TYPES = [
  ['Leave', 'calendar'], ['Permission', 'clock'], ['Mission', 'pin'], ['Advance', 'wallet'],
  ['Resignation', 'logout'], ['HrLetter', 'file'], ['Document', 'folder']
];
const LETTERS = ['lk_salary', 'lk_work', 'lk_exp', 'lk_bank'];
const LETTER_TYPES = ['Resignation', 'HrLetter'];

/* ---------- the page ---------- */
function paintButtons() {
  const box = $('#reqActions'); if (!box) return;
  box.innerHTML = TYPES.map(([ty, ic]) =>
    `<button class="btn btn-soft req-btn" type="button" data-req="${ty}">${icon(ic, 21)}<span>${esc(t('t_' + ty))}</span></button>`).join('');
}

/* the leave and permission cards: a ring, the permission segments and three stats each */
function renderCards() {
  if (!data) return;
  const L = data.leave, perm = data.perm;
  A.countUp($('#lvLeft'), L.remaining); A.countUp($('#lvLeft2'), L.remaining);
  $('#lvTotal').textContent = fmtNum(L.total); $('#lvUsed').textContent = fmtNum(L.used);
  $('#lvPend').textContent = L.pending > 0 ? t('c_pending_n', { n: fmtNum(L.pending) }) : '';
  const frac = L.total > 0 ? Math.max(0, Math.min(1, L.remaining / L.total)) : 0;
  requestAnimationFrame(() => { const r = $('#ringVal'); if (r) r.style.strokeDashoffset = String(289 * (1 - frac)); });

  A.countUp($('#pmLeft'), perm.remaining); A.countUp($('#pmLeft2'), perm.remaining);
  $('#pmTotal').textContent = fmtNum(perm.total); $('#pmUsed').textContent = fmtNum(perm.used);
  const N = 8, step = perm.total / N;
  const pendSegs = Math.min(Math.round(perm.pending / step), Math.round(perm.remaining / step));
  const leftSegs = Math.max(0, Math.round(perm.remaining / step) - pendSegs);
  const segs = $('#segs');
  if (segs) segs.innerHTML = Array.from({ length: N }, (_, k) => `<i style="--k:${k}" class="${k < leftSegs ? 'left' : k < leftSegs + pendSegs ? 'pend' : ''}"></i>`).join('');

  const pend = data.requests.filter(r => r.status === 'Pending').length;
  $('#accTitle').textContent = pend ? t('acc_title', { n: pend }) : t('acc_none');
  $('#accText').textContent = pend ? t('acc_p') : t('acc_p0');
}

/* his requests, newest first: status, and the one thing he can still do with each */
function renderTable() {
  if (!data) return;
  const rows = data.requests;
  $('#reqCount').textContent = rows.length ? t('req_count', { n: rows.length }) : '';
  $('#reqBody').innerHTML = rows.length ? rows.map((r, i) => {
    const letterBtn = LETTER_TYPES.indexOf(r.type) > -1 && r.status === 'Approved'
      ? `<button class="btn btn-gold btn-xs" data-letter="${esc(r.reqId)}">${icon('file', 14)}${esc(t('letter_issued'))}</button>` : '';
    const act = r.status === 'Pending'
      ? `<button class="btn btn-bad btn-xs" data-cancel="${esc(r.reqId)}">${icon('x', 14)}${esc(t('btn_cancel_req'))}</button>`
      : (letterBtn || A.lockedCell());
    const note = (r.status === 'Rejected' && r.note ? `<div class="mnote">${esc(t('mgr_note', { note: r.note }))}</div>` : '')
      + (letterBtn ? `<div class="mnote">${esc(t('stamp_hint'))}</div>` : '');
    return `<tr style="--i:${i}"><td><span class="sm" style="font-size:13px;color:var(--muted)">${esc(r.reqId)}</span></td><td>${A.typeCell(r.type)}</td><td class="dt">${A.describe(r)}${note}</td><td>${A.badge(r.status)}</td><td>${act}</td></tr>`;
  }).join('') : `<tr><td colspan="5"><div class="empty">${esc(t('empty_reqs'))}</div></td></tr>`;
}

function renderAll() { renderCards(); renderTable(); }

async function load() {
  const key = 'emp_' + (user && user.id);
  const cached = A.cache.get(key);
  if (cached) { data = cached; renderAll(); }
  try {
    data = await call('dashboard');
    A.cache.set(key, data);
    renderAll();
    A.Session.patch(data.user);
  } catch (e) { toast(errMsg(e), 'err'); }
}

/* ---------- one popup per request type ---------- */
function field(id, label, type, extra) {
  return `<div class="field"><label for="${id}">${esc(label)}</label><input class="input" id="${id}" type="${type || 'text'}" ${extra || ''}></div>`;
}
function formHTML(ty) {
  const today = A.isoDate(new Date());
  const monthStart = (data && data.rules && data.rules.monthStart) || today.slice(0, 8) + '01';
  if (ty === 'Leave') return `<div class="row2">${field('qFrom', t('f_from_date'), 'date', `min="${monthStart}" value="${today}"`)}${field('qTo', t('f_to_date'), 'date', `min="${monthStart}" value="${today}"`)}</div>
    <div class="field"><label for="qNotes">${esc(t('f_notes'))}</label><input class="input" id="qNotes" maxlength="300"></div>`;
  if (ty === 'Permission') return `<div class="field">${field('qDate', t('f_perm_date'), 'date', `min="${monthStart}" value="${today}"`)}</div>
    <div class="row2">${field('qFromT', t('f_from_time'), 'time', 'value="10:00"')}${field('qToT', t('f_to_time'), 'time', 'value="12:00"')}</div>`;
  if (ty === 'Mission') return `<div class="row2">${field('qDate', t('f_mission_date'), 'date', `min="${monthStart}" value="${today}"`)}${field('qDest', t('f_dest'), 'text', 'maxlength="120"')}</div>
    <label class="check"><input type="checkbox" id="qExp"><span class="box">${CHECK}</span><span>${esc(t('f_exp'))}</span></label>
    <div class="field" id="qAmtWrap" hidden><label for="qAmt">${esc(t('adj_amount'))}</label><input class="input" id="qAmt" type="number" min="0" step="1"></div>`;
  if (ty === 'Advance') return `<div class="field"><label for="qAmt">${esc(t('adj_amount'))}</label><input class="input" id="qAmt" type="number" min="0" step="1"></div>
    <div class="field"><label for="qNotes">${esc(t('f_notes'))}</label><input class="input" id="qNotes" maxlength="300"></div>`;
  if (ty === 'Resignation') return `<div class="field">${field('qDate', t('f_last_day'), 'date', `min="${today}" value="${today}"`)}</div>
    <div class="field"><label for="qNotes">${esc(t('f_reason'))}</label><input class="input" id="qNotes" maxlength="300" required></div>
    <p class="hint">${esc(t('resign_hint'))}</p>`;
  if (ty === 'HrLetter') return `<div class="field"><label for="qKind">${esc(t('f_letter_kind'))}</label>
      <select class="input" id="qKind">${LETTERS.map(k => opt(k, t(k))).join('')}${opt('__other', t('lk_other'))}</select></div>
    <div class="field" id="qKindOtherWrap" hidden><label for="qKindOther">${esc(t('lk_other_ph'))}</label><input class="input" id="qKindOther" maxlength="120"></div>
    <div class="field"><label for="qNotes">${esc(t('f_notes'))}</label><input class="input" id="qNotes" maxlength="300"></div>
    <p class="hint">${esc(t('hrletter_hint'))}</p>`;
  return `<div class="field"><label for="qDoc">${esc(t('f_doc_name'))}</label><input class="input" id="qDoc" maxlength="120" required></div>
    <div class="field"><label for="qNotes">${esc(t('f_purpose'))}</label><input class="input" id="qNotes" maxlength="300" required></div>
    <p class="hint">${esc(t('document_hint'))}</p>`;
}

/* the mission form pins where the employee is right now */
function getPosition() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject({ code: 'unavailable' }); return; }
    navigator.geolocation.getCurrentPosition(p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }), er => reject({ code: er && er.code === 1 ? 'denied' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
}

/* The letter is the paper he hands to HR. It is filled from his own record on the server, and only the fields
   this form already asks for (last working day / the subject) are added on top. */
function letterPayload(ty, ov) {
  const val = id => { const e = $('#' + id, ov); return e ? e.value.trim() : ''; };
  const p = { type: ty, mode: 'draft' };
  if (ty === 'Resignation') { p.lastDay = val('qDate'); p.reason = val('qNotes'); }
  else { const k = val('qKind'); p.subject = k === '__other' ? val('qKindOther') : t(k); p.notes = val('qNotes'); }   // the letter carries the name of the letter, not its dictionary key
  return p;
}
function openLetter(p) {
  try { sessionStorage.setItem('jmg_letter', JSON.stringify(p)); } catch (e) { /* private mode */ }
  const w = window.open('letter.html', '_blank');
  if (!w) location.href = 'letter.html';
}

function openForm(ty) {
  const body = `<div class="form">${formHTML(ty)}<div class="err-line" id="qErr" role="alert"></div></div>`;
  const acts = [{ label: t('btn_no'), cls: 'btn-soft' }];
  if (LETTER_TYPES.indexOf(ty) > -1) acts.push({ label: t('btn_letter'), cls: 'btn-line', close: false, onClick: ov => openLetter(letterPayload(ty, ov)) });
  acts.push({ label: t('btn_submit'), cls: 'btn-gold', onClick: ov => submit(ty, ov) });
  const m = A.modal({ title: t('t_' + ty), body, actions: acts });
  const exp = $('#qExp', m.el);
  if (exp) exp.addEventListener('change', () => { $('#qAmtWrap', m.el).hidden = !exp.checked; });
  const kind = $('#qKind', m.el);
  if (kind) kind.addEventListener('change', () => { $('#qKindOtherWrap', m.el).hidden = kind.value !== '__other'; });
}

async function submit(ty, ov) {
  const err = $('#qErr', ov), val = id => { const e = $('#' + id, ov); return e ? e.value.trim() : ''; };
  err.textContent = '';
  const p = { type: ty };
  if (ty === 'Leave') { p.startDate = val('qFrom'); p.endDate = val('qTo'); p.notes = val('qNotes'); if (!p.startDate || !p.endDate) { err.textContent = t('err_MISSING'); return false; } }
  else if (ty === 'Permission') { p.startDate = val('qDate'); p.startTime = val('qFromT'); p.endTime = val('qToT'); if (!p.startDate || !p.startTime || !p.endTime) { err.textContent = t('err_MISSING'); return false; } }
  else if (ty === 'Mission') {
    p.startDate = val('qDate'); p.mission = val('qDest'); p.needsExpenses = $('#qExp', ov).checked; p.amount = p.needsExpenses ? Number(val('qAmt')) : 0;
    if (!p.startDate || !p.mission) { err.textContent = t('err_MISSING'); return false; }
    if (p.needsExpenses && !(p.amount > 0)) { err.textContent = t('err_BAD_AMOUNT'); return false; }
    try { const pos = await getPosition(); p.lat = pos.lat; p.lng = pos.lng; }
    catch (ge) { if (!data || !data.rules || data.rules.requireLocation !== false) { err.textContent = t(ge.code === 'denied' ? 'err_geo_denied' : 'err_geo_unavailable'); return false; } }
  }
  else if (ty === 'Advance') { p.amount = Number(val('qAmt')); p.notes = val('qNotes'); if (!(p.amount > 0)) { err.textContent = t('err_BAD_AMOUNT'); return false; } }
  else if (ty === 'Resignation') { p.startDate = val('qDate'); p.notes = val('qNotes'); if (!p.startDate) { err.textContent = t('err_MISSING'); return false; } if (!p.notes) { err.textContent = t('f_reason'); return false; } }
  else if (ty === 'HrLetter') { const k = val('qKind'); p.subject = k === '__other' ? val('qKindOther') : t(k); p.notes = val('qNotes'); if (!p.subject) { err.textContent = t('err_MISSING'); return false; } }
  else { p.subject = val('qDoc'); p.notes = val('qNotes'); if (!p.subject || !p.notes) { err.textContent = t('err_MISSING'); return false; } }
  try {
    await call('submitRequest', p);
    toast(t('toast_sent'));
    A.bg('flushOutbox'); A.loadNotifs(); load();
    if (LETTER_TYPES.indexOf(ty) > -1) {                       // the request is in; the paper is ready to hand over
      const lp = ty === 'Resignation' ? { type: ty, mode: 'draft', lastDay: p.startDate, reason: p.notes } : { type: ty, mode: 'draft', subject: p.subject, notes: p.notes };
      A.modal({ title: t('letter_ready'), body: `<p>${esc(t('letter_ready_body'))}</p>`,
        actions: [{ label: t('btn_close'), cls: 'btn-soft' }, { label: t('btn_open_letter'), cls: 'btn-gold', close: false, onClick: () => openLetter(lp) }] });
    }
    return true;
  } catch (ex) { err.textContent = errMsg(ex); return false; }
}

/* ---------- boot ---------- */
A.boot({
  page: 'employee',
  roles: ['Employee', 'Manager', 'HR'],
  onReady(u) {
    user = u;
    $('#icoLeave').innerHTML = icon('calendar', 22); $('#icoPerm').innerHTML = icon('clock', 22);
    const own = u.hasEmployee !== false;                                 // the hidden owner account has no employee record: no requests of his own
    if (!own) { const b = $('#reqActions'); if (b) b.hidden = true; const rt = $('#reqTable'); if (rt) rt.hidden = true; }
    paintButtons();
    $('#reqActions').addEventListener('click', e => { const b = e.target.closest('[data-req]'); if (b) openForm(b.dataset.req); });
    $('#reqBody').addEventListener('click', async e => {
      const lb = e.target.closest('[data-letter]');
      if (lb) { const r = data && data.requests.find(x => x.reqId === lb.dataset.letter); if (r) openLetter({ type: r.type, mode: 'issued', subject: r.subject, lastDay: r.startDate }); return; }
      const b = e.target.closest('[data-cancel]'); if (!b) return;
      if (!(await A.confirmDialog(t('confirm_cancel'), { danger: true }))) return;
      try { await call('cancelRequest', { reqId: b.dataset.cancel }); toast(t('toast_cancelled')); load(); } catch (ex) { toast(errMsg(ex), 'err'); }
    });
    A.onLang(() => { paintButtons(); renderAll(); });
    A.watch(load);
    load();
  }
});
})();
