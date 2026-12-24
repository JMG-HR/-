/* JMG HR Portal — rules.js
   The work rules on their own page: the lateness and deduction levels, the payroll month, the day that closes
   itself, the forgotten-punch penalty, absence and leave, advances and missions, overtime, the shifts and the
   official holidays. HR only, and the only place these are set. */
(function () {
'use strict';
const A = App, PR = window.Payroll;
const { $, $$, esc, t, call, icon, toast, errMsg, setBusy } = A;
const nm = A.nm;
const V = window.AttView;
const opt = (v, l, s) => `<option value="${esc(v)}"${s ? ' selected' : ''}>${esc(l)}</option>`;
let meta = null;

/* Defaults for a new employee: what a person gets the moment he is created, kept with the other rules. */
function initDefaults() {
  if ($('#icoDef')) $('#icoDef').innerHTML = icon('sliders', 22);
  const err = $('#defErr'), btn = $('#defBtn');
  const paint = d => {
    $('#defBal').value = d.defaults.annualBalance;
    $('#defShift').innerHTML = d.shifts.map(s => `<option value="${esc(s.id)}"${s.id === d.defaults.shiftId ? ' selected' : ''}>${esc(s.name)} (${esc(A.fmtTime(s.start))} - ${esc(A.fmtTime(s.end))})</option>`).join('');
    $('#defPerm').value = d.permHours;
  };
  call('hrDefaults').then(paint).catch(ex => toast(errMsg(ex), 'err'));
  $('#defForm').addEventListener('submit', async e => {
    e.preventDefault(); err.textContent = '';
    setBusy(btn, true);
    try {
      paint(await call('hrSaveDefaults', { annualBalance: Number($('#defBal').value), shiftId: $('#defShift').value, permHours: Number($('#defPerm').value) }));
      toast(t('toast_def'));
    } catch (ex) { err.textContent = errMsg(ex); }
    setBusy(btn, false);
  });
}

async function loadMeta() {
  try {
    meta = await call('hrAttendanceData', { metaOnly: true });
    renderRules(); renderShifts(); renderHolidays();
  } catch (e) { toast(errMsg(e), 'err'); }
}
function renderStatic() {
  if (meta) { renderRules(); renderShifts(); }
}

const DED = [[0.25, 'ded_025'], [0.5, 'ded_05'], [0.75, 'ded_075'], [1, 'ded_1'], [1.5, 'ded_15'], [2, 'ded_2']];
function tierRow(tr) {
  const sel2 = DED.some(d => d[0] === tr.days) ? DED : DED.concat([[tr.days, 'ded_1']]);
  return `<div class="tier-row">
    <div class="field"><label>${esc(t('tier_after_l'))}</label><input class="input" type="number" min="1" max="1440" value="${esc(tr.after)}" data-after aria-label="${esc(t('tier_after_l'))}"></div>
    <div class="field"><label>${esc(t('tier_deduct_l'))}</label><select class="input" data-days>${sel2.map(d => opt(d[0], DED.some(x => x[0] === d[0]) ? t(d[1]) : `${d[0]} ${t('u_days')}`, d[0] === tr.days)).join('')}</select></div>
    <button class="btn btn-bad tier-del" type="button" data-rm aria-label="${esc(t('btn_delete'))}">${icon('trash', 15)}</button></div>`;
}
const PEN_DED = [[0.25, 'ded_025'], [0.5, 'ded_05'], [0.75, 'ded_075'], [1, 'ded_1'], [1.5, 'ded_15'], [2, 'ded_2']];
function penRow(tr) {
  const sel2 = PEN_DED.some(d => d[0] === tr.days) ? PEN_DED : PEN_DED.concat([[tr.days, 'ded_1']]);
  return `<div class="tier-row">
    <div class="field"><label>${esc(t('pen_after_l'))}</label><input class="input" type="number" min="1" max="31" value="${esc(tr.after)}" data-pafter aria-label="${esc(t('pen_after_l'))}"></div>
    <div class="field"><label>${esc(t('tier_deduct_l'))}</label><select class="input" data-pdays>${sel2.map(d => opt(d[0], PEN_DED.some(x => x[0] === d[0]) ? t(d[1]) : `${d[0]} ${t('u_days')}`, d[0] === tr.days)).join('')}</select></div>
    <button class="btn btn-bad tier-del" type="button" data-prm aria-label="${esc(t('btn_delete'))}">${icon('trash', 15)}</button></div>`;
}
function collectPen() {
  return $$('#aoPenTiers .tier-row').map(r => ({ after: Math.round(Number($('[data-pafter]', r).value) || 0), days: Number($('[data-pdays]', r).value) }));
}
function renderRules() {
  const P = meta.payroll;
  $('#tiers').innerHTML = P.lateTiers.map(tierRow).join('');
  const AOP = (P.autoOut || {}).penalty || {};
  $('#aoPenOn').checked = AOP.on !== false;
  $('#aoPenTiers').innerHTML = (AOP.tiers || []).map(penRow).join('');
  $('#aoPenAdd').innerHTML = icon('plus', 14) + esc(t('btn_add_tier'));
  $('#basis').value = P.dayBasis; $('#dedLeave').checked = P.deductApprovedLeave; $('#reqLoc').checked = P.requireLocation !== false;
  const AO = P.autoOut || {}; $('#aoOn').checked = AO.on !== false; $('#aoTime').value = AO.time || '00:00';
  if ($('#graceFrom')) $('#graceFrom').value = P.graceFrom || '';
  $('#cycleDay').value = P.cycleStartDay || 1; $('#absDays').value = P.absentNoExcuseDays === undefined ? 1 : P.absentNoExcuseDays; $('#beyondDays').value = P.leaveBeyondBalanceDays === undefined ? 1 : P.leaveBeyondBalanceDays; $('#allowBeyond').checked = P.allowBeyondBalance !== false;
  const OT = P.overtime || {}; $('#otMin').value = OT.minMinutes || 0; $('#otNormal').value = OT.multNormal === undefined ? 1 : OT.multNormal; $('#otOff').value = OT.multOff === undefined ? 1 : OT.multOff; $('#otHol').value = OT.multHoliday === undefined ? 1 : OT.multHoliday; $('#otInclude').checked = OT.includeInPayroll !== false; $('#otOffset').checked = !!OT.offsetLate;
  const AD = P.advance || { maxPercent: 50, maxAmount: 0, perMonth: 1, installments: 1, maxMonths: 12 };
  $('#advPct').value = AD.maxPercent; $('#advMax').value = AD.maxAmount; $('#advPer').value = AD.perMonth; $('#advInst').value = AD.installments;
  if ($('#advMonths')) $('#advMonths').value = AD.maxMonths || 12;
  $('#addTier').innerHTML = icon('plus', 14) + esc(t('btn_add_tier'));
}
function collectTiers() {
  return $$('#tiers .tier-row').map(r => ({ after: Math.round(Number($('[data-after]', r).value) || 0), days: Number($('[data-days]', r).value) }));
}
function initPen() {
  $('#aoPenAdd').addEventListener('click', () => { $('#aoPenTiers').insertAdjacentHTML('beforeend', penRow({ after: ($('#aoPenTiers').children.length + 1), days: 0.25 })); });
  $('#aoPenTiers').addEventListener('click', e => { const b = e.target.closest('[data-prm]'); if (b) b.closest('.tier-row').remove(); });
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
  /* Each block saves its own fields and nothing else: the server folds the slice into what is stored (merge),
     so saving overtime can never rewrite the lateness levels, the leave rules or the advance limits. */
  $$('[data-save]').forEach(b => b.addEventListener('click', () => saveBlock(b.dataset.save, b)));
}
const BLOCK_FIELDS = {
  ded: () => ({ lateTiers: collectTiers(), dayBasis: $('#basis').value, cycleStartDay: Number($('#cycleDay').value) || 1, graceFrom: ($('#graceFrom') ? $('#graceFrom').value : '') }),
  auto: () => ({ autoOut: { on: $('#aoOn').checked, time: $('#aoTime').value || '00:00', penalty: { on: $('#aoPenOn').checked, tiers: collectPen() } } }),
  leave: () => ({ deductApprovedLeave: $('#dedLeave').checked, requireLocation: $('#reqLoc').checked, absentNoExcuseDays: Number($('#absDays').value), leaveBeyondBalanceDays: Number($('#beyondDays').value), allowBeyondBalance: $('#allowBeyond').checked }),
  adv: () => ({ advance: { maxPercent: Number($('#advPct').value) || 0, maxAmount: Number($('#advMax').value) || 0, perMonth: Number($('#advPer').value) || 1, installments: Number($('#advInst').value) || 1, maxMonths: Number($('#advMonths') ? $('#advMonths').value : 12) || 12 } }),
  ot: () => ({ overtime: { minMinutes: Number($('#otMin').value) || 0, multNormal: Number($('#otNormal').value), multOff: Number($('#otOff').value), multHoliday: Number($('#otHol').value), includeInPayroll: $('#otInclude').checked, offsetLate: $('#otOffset').checked } })
};
const BLOCK_TITLE = { ded: 'rules_title', auto: 'autoclose_title', leave: 'abs_title', adv: 'adv_rules_title', ot: 'ot_title' };
/* Only the block that was saved is redrawn, and only its generated rows. The other blocks keep exactly what is
   on screen, including anything half-typed in them: saving one block must never look like the page reloaded. */
function applyBlock(key) {
  const P = meta.payroll;
  if (key === 'ded') { const html = P.lateTiers.map(tierRow).join(''); if ($('#tiers').innerHTML !== html) $('#tiers').innerHTML = html; }
  if (key === 'auto') { const html = ((P.autoOut || {}).penalty || {}).tiers || []; const out = html.map(penRow).join(''); if ($('#aoPenTiers').innerHTML !== out) $('#aoPenTiers').innerHTML = out; }
}
async function saveBlock(key, btn) {
  const fields = BLOCK_FIELDS[key];
  if (!fields) return;
  setBusy(btn, true);
  try {
    const d = await call('hrSaveSettings', { payroll: fields(), merge: true });
    const periodChanged = meta.payroll.cycleStartDay !== d.payroll.cycleStartDay;
    meta.payroll = d.payroll; applyBlock(key);
    toast(t('saved_block', { b: t(BLOCK_TITLE[key]) }));
    if (key === 'ded' && periodChanged) await loadMeta(true);
  } catch (ex) { toast(errMsg(ex), 'err'); }
  setBusy(btn, false);
}

/* ---------- fingerprint bridge pairing (HR, or a department that was given the fingerprint permission) ----------
   Moved here from the personal settings page, with the same permission check and the same behaviour. */
function initFingerprint(user) {
  if (!(user.canFingerprint || user.role === 'HR')) return false;
  const card = $('#fpCard');
  if (!card) return false;
  card.hidden = false;
  if ($('#icoFp')) $('#icoFp').innerHTML = icon('key', 20);
  let fp = null;
  const paintFp = data => {
    fp = data;
    $('#fpCode').value = data.code || '';
    $('#fpMeta').textContent = t('fp_meta', { site: data.site || '' }) + ' · ' + (data.url || '');
  };
  const loadFp = async rotate => {
    try { paintFp(await call(rotate ? 'pushLinkRotate' : 'pushLink')); }
    catch (ex) { toast(errMsg(ex), 'err'); }
  };
  loadFp(false);
  $('#fpCopy').addEventListener('click', async () => {
    const code = ($('#fpCode').value || '').trim();
    if (!code) return;
    try { await navigator.clipboard.writeText(code); toast(t('fp_copied')); }
    catch (e) { $('#fpCode').select(); document.execCommand('copy'); toast(t('fp_copied')); }
  });
  $('#fpFile').addEventListener('click', () => {
    if (!fp) return;
    const payload = JSON.stringify({ v: 1, site: fp.site, url: fp.url, token: fp.token }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'jmg-link-' + String(fp.site || 'site').replace(/[^\w\u0600-\u06FF-]+/g, '_') + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });
  $('#fpNew').addEventListener('click', async () => {
    if (!confirm(t('fp_new') + '?')) return;
    await loadFp(true);
    toast(t('fp_new_ok'));
  });
  return true;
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
    try { const d = await call('hrSaveHolidays', { rows: PR.egyptHolidays(y), overwrite: false }); meta.holidays = d.holidays; renderHolidays(); toast(t('toast_hol_added', { n: d.added }));  } catch (ex) { toast(errMsg(ex), 'err'); }
    setBusy(btn, false);
  });
  $('#holForm').addEventListener('submit', async e => {
    e.preventDefault();
    const row = { date: $('#holDate').value, name: $('#holName').value.trim() }; if (!row.date || !row.name) return;
    try { const d = await call('hrSaveHolidays', { rows: [row] }); meta.holidays = d.holidays; $('#holName').value = ''; renderHolidays(); toast(t('toast_hol_added', { n: Math.max(1, d.added + d.updated) }));  } catch (ex) { toast(errMsg(ex), 'err'); }
  });
  $('#holList').addEventListener('click', async e => {
    const b = e.target.closest('[data-hdel]'); if (!b) return;
    try { const d = await call('hrDeleteHoliday', { date: b.dataset.hdel }); meta.holidays = d.holidays; renderHolidays(); toast(t('toast_hol_deleted'));  } catch (ex) { toast(errMsg(ex), 'err'); }
  });
}

/* ---------- shifts ---------- */
function renderShifts() {
  $('#shifts').innerHTML = meta.shifts.map((s, i) => `<div class="shift-row"><div><b>${esc(s.name)}</b>${i === 0 ? ` <span class="hint">(${esc(t('no_shift'))})</span>` : ''}<div class="tm">${esc(A.fmtTime(s.start))} - ${esc(A.fmtTime(s.end))}${s.grace ? ` · ${esc(t('shift_grace_chip', { n: s.grace }))}` : ''}</div></div>
    <div class="acts"><button class="btn btn-soft btn-xs" type="button" data-sedit="${esc(s.id)}" aria-label="${esc(t('edit_shift_title'))}">${icon('edit', 14)}${esc(t('edit_shift_title'))}</button><button class="btn btn-bad btn-xs" type="button" data-sdel="${esc(s.id)}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></div></div>`).join('');
  $('#addShift').innerHTML = icon('plus', 14) + esc(t('btn_add_shift'));
}
function shiftModal(s) {
  A.modal({
    title: t('edit_shift_title'),
    body: `<div class="form"><div class="field"><label for="shName">${esc(t('f_shift_name'))}</label><input class="input" id="shName" maxlength="40" value="${esc(s ? s.name : '')}"></div>
      <div class="row2"><div class="field"><label for="shStart">${esc(t('f_shift_start'))}</label><input class="input" id="shStart" type="time" value="${esc(s ? s.start : '09:00')}"></div>
      <div class="field"><label for="shEnd">${esc(t('f_shift_end'))}</label><input class="input" id="shEnd" type="time" value="${esc(s ? s.end : '17:00')}"></div></div>
      <div class="field"><label for="shGrace">${esc(t('f_shift_grace'))}</label><input class="input" id="shGrace" type="number" min="0" max="120" step="1" value="${esc(s ? s.grace : 15)}">
        <span class="hint">${esc(t('shift_grace_hint'))}</span></div></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const p = { id: s ? s.id : '', name: $('#shName', ov).value.trim(), start: $('#shStart', ov).value, end: $('#shEnd', ov).value, grace: Number($('#shGrace', ov).value) };
        if (!p.name || !p.start || !p.end) { toast(t('err_MISSING'), 'err'); return false; }
        try { const d = await call('hrSaveShift', p); meta.shifts = d.overview.shifts; renderShifts(); toast(t('toast_shift_saved'));  } catch (ex) { toast(errMsg(ex), 'err'); return false; }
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
      try { const d = await call('hrDeleteShift', { id: s.id }); meta.shifts = d.overview.shifts; renderShifts(); toast(t('toast_shift_deleted'));  } catch (ex) { toast(errMsg(ex), 'err'); }
    }
  });
}


A.boot({
  page: 'rules',
  roles: ['HR'],
  allow: u => !!u.canFingerprint,                 // a department with the fingerprint permission reaches the pairing block only
  onReady() {
    $$('[data-ico]').forEach(el => { if (!el.firstChild) el.innerHTML = icon(el.dataset.ico, 20); });
    const user = (A.Session.get() || {}).user || {};
    initFingerprint(user);
    if (user.role !== 'HR') {                     // not HR: the pairing block is the only thing on this page for him
      $$('.rules-card').forEach(c => { if (c.id !== 'fpCard') c.hidden = true; });
      $$('[data-save]').forEach(e => { e.hidden = true; });
      return;
    }
    initRules(); initPen(); initShifts(); initHolidays(); initDefaults();
    renderStatic();
    A.onLang(() => { if (meta) renderStatic(); });
    loadMeta();
  }
});
})();
