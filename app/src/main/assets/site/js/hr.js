/* JMG HR Portal — hr.js */
(function () {
'use strict';
const A = App;
const { $, $$, esc, t, call, icon, toast, errMsg, setBusy, fmtNum } = A;
const nm = A.nm, PR = window.Payroll;

let me, data = null;
const selected = new Set();                         // employees ticked for a bulk action
const uf = { q: '', dept: '', role: '' };            // users filter
const rf = { emp: '', dept: '', status: '' };        // requests filter

const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
const deptOpts = (sel, label) => opt('', label, !sel) + data.departments.map(d => opt(d, d, d === sel)).join('');
// Only managers who run the chosen department (their own department or one added to "departments they manage")
function managersFor(dept, exclude, keep, title) {
  const tm = (data.titleManagers || {})[title || ''];
  const pool = (data.managers || []).slice();
  if (tm && !pool.some(m => m.id === tm)) { const u = (data.users || []).find(x => x.id === tm); if (u) pool.push(u); }   // the position's manager is always choosable
  return pool.filter(m => m.id !== exclude && (!dept || m.id === tm || m.department === dept || (m.approvalDepts || []).indexOf(dept) > -1 || m.id === keep));
}
const leadOpts = (sel, dept, exclude) => {
  const leads = ((data.deptRoles || {})[dept] || {}).lead || [];
  const pool = (data.users || []).filter(u => u.status === 'Active' && (leads.indexOf(u.id) > -1 || u.id === sel) && u.id !== exclude);
  return opt('', t('team_lead_none'), !sel) + pool.map(u => opt(u.id, nm(u), u.id === sel)).join('');
};
const mgrOpts = (sel, dept, exclude, title) => opt('', t('none_opt'), !sel) + managersFor(dept, exclude, sel, title).map(m => opt(m.id, nm(m), m.id === sel)).join('');
const titleOpts = sel => opt('', t('no_title'), !sel) + data.titles.map(x => opt(x, x, x === sel)).join('');
const shiftOpts = sel => opt('', t('no_shift'), !sel) + data.shifts.map(s => opt(s.id, `${s.name} (${A.fmtTime(s.start)} - ${A.fmtTime(s.end)})`, s.id === sel)).join('');
// rebuild the two manager lists for a department, keeping the current choice only if it is still allowed
function fillManagers(root, p1, p2, dept, exclude, title) {
  const s1 = $(p1, root), s2 = $(p2, root), v1 = s1.value, v2 = s2.value;
  const allowed = managersFor(dept, exclude, '', title).map(m => m.id);
  s1.innerHTML = mgrOpts(allowed.indexOf(v1) > -1 ? v1 : '', dept, exclude, title);
  s2.innerHTML = mgrOpts(allowed.indexOf(v2) > -1 ? v2 : '', dept, exclude, title);
  return !dept || allowed.length > 0;
}
const roleOpts = (sel, withAll) => (withAll ? opt('', t('flt_all_roles'), !sel) : '') + ['Employee', 'Manager', 'HR'].map(r => opt(r, t('role_' + r), r === sel)).join('');
const apprChecks = sel => data.departments.map(d => `<label class="check chk-sm"><input type="checkbox" value="${esc(d)}"${sel.indexOf(d) > -1 ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(d)}</span></label>`).join('');
const checkBox = (id, label, on) => `<label class="check"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(label)}</span></label>`;
function keepSel(el, html) { const v = el.value; el.innerHTML = html; if (Array.from(el.options).some(o => o.value === v)) el.value = v; }

/* ---------- render ---------- */
function renderStats() {
  const u = data.users;
  A.countUp($('#hTotal'), u.length);
  A.countUp($('#hActive'), u.filter(x => x.status === 'Active').length);
  A.countUp($('#hFrozen'), u.filter(x => x.status === 'Frozen').length);
  A.countUp($('#hPend'), data.requests.filter(r => r.status === 'Pending').length);
}

function renderSelects() {
  $('#dlDepts').innerHTML = data.departments.map(d => `<option value="${esc(d)}">`).join('');
  $('#dlTitles').innerHTML = data.titles.map(d => `<option value="${esc(d)}">`).join('');
  keepSel($('#uDept'), deptOpts('', t('flt_all_depts')));
  keepSel($('#uRole'), roleOpts('', true));
  keepSel($('#rDept'), deptOpts('', t('flt_all_depts')));
  keepSel($('#rEmp'), opt('', t('flt_all_emps'), true) + data.users.slice().sort((a, b) => nm(a).localeCompare(nm(b))).map(u => opt(u.id, nm(u))).join(''));
  keepSel($('#rStat'), opt('', t('flt_all_status'), true) + ['Pending', 'Approved', 'Rejected', 'Cancelled'].map(s => opt(s, t('st_' + s))).join(''));
  uf.dept = $('#uDept').value; uf.role = $('#uRole').value; rf.emp = $('#rEmp').value; rf.dept = $('#rDept').value; rf.status = $('#rStat').value;
}

const deptRestOf = name => { const m = data.deptRest || {}; return Object.prototype.hasOwnProperty.call(m, name) ? m[name] : null; };
const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
const dayList = days => days.map(i => A.dayName(i, 'short')).join(A.State.lang === 'ar' ? '، ' : ', ');
const restText = days => (days.length ? dayList(days) : t('dept_rest_none'));
function deptChip(d) {
  const feats = data.deptFeatures || {}, rd = deptRestOf(d);
  const roles = (data.deptRoles || {})[d] || {};
  const main = roles.main ? (data.users || []).find(u => u.id === roles.main) : null;
  const tags = [
    `<span class="finlabel">${esc(main ? t('dept_main_chip', { name: nm(main) }) : t('dept_no_main'))}</span>`,
    (feats[d] || []).indexOf('finance') > -1 ? `<span class="finlabel">${esc(t('dept_fin'))}</span>` : '',
    (feats[d] || []).indexOf('database') > -1 ? `<span class="finlabel">${esc(t('dept_db'))}</span>` : '',
    (feats[d] || []).indexOf('fingerprint') > -1 ? `<span class="finlabel">${esc(t('dept_fp'))}</span>` : '',
    rd ? `<span class="finlabel">${esc(t('dept_rest_chip', { days: restText(rd) }))}</span>` : ''
  ].join('');
  return `<span class="chip">${esc(d)}${tags}<button type="button" data-ded="${esc(d)}" title="${esc(t('dept_settings_title'))}" aria-label="${esc(t('dept_settings_title'))}">${icon('edit', 14)}</button><button type="button" class="del" data-ddel="${esc(d)}" title="${esc(t('btn_delete'))}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></span>`;
}
function renderDepts() {
  const el = $('#deptList'); if (!el) return;
  el.innerHTML = data.departments.map(deptChip).join('');
}
/* One dialog for adding and for editing a department. The working days are ticked here and the weekly rest days
   are whatever is left over. Nothing ticked means "no setting": the department keeps the general one, exactly
   as it behaved before this existed. A department that already has a setting opens with its working days ticked. */
function deptDialog(name) {
  const isNew = !name, stored = isNew ? null : deptRestOf(name);
  const work = stored ? ALL_DAYS.filter(i => stored.indexOf(i) < 0) : null;
  const general = restText(A.CFG.WEEKEND);
  const paint = ov => {
    const picked = $$('#dpDays input:checked', ov).map(i => Number(i.value));
    const rest = picked.length ? ALL_DAYS.filter(i => picked.indexOf(i) < 0) : null;
    const line = $('#dpRest', ov);
    line.textContent = rest === null ? t('dept_days_unset', { days: general }) : t('dept_days_rest', { days: restText(rest) });
    line.classList.toggle('pend', rest === null);
  };
  const curFeats = isNew ? [] : ((data.deptFeatures || {})[name] || []);
  const roles = isNew ? {} : ((data.deptRoles || {})[name] || {});
  const curMain = roles.main || '', curSubs = roles.sub || [], curLeads = roles.lead || [];
  const mgrPool = (data.users || []).filter(u => u.role === 'Manager' || u.role === 'HR' || u.id === curMain);
  const leadPool = (data.users || []).filter(u => u.status === 'Active' && (!name || u.department === name || curLeads.indexOf(u.id) > -1));   // a team leader runs a team inside his own department
  const tick = (id, label, on, cls) => `<label class="check chk-sm"><input type="checkbox" value="${esc(id)}"${on ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(label)}</span></label>`;
  const featBox = (k, label) => `<label class="check chk-sm"><input type="checkbox" value="${k}"${curFeats.indexOf(k) > -1 ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(label)}</span></label>`;
  const m = A.modal({
    title: t(isNew ? 'dept_add_title' : 'dept_settings_title'),
    body: `<div class="form">
        <div class="field"><label for="dpName">${esc(t('f_dept_name'))}</label><input class="input" id="dpName" maxlength="40" value="${esc(isNew ? '' : name)}" autocomplete="off"></div>
        <div class="field"><label for="dpNameEn">${esc(t('f_name_en'))}</label><input class="input" id="dpNameEn" maxlength="40" dir="ltr" value="${esc(isNew ? '' : ((data.deptEn || {})[name] || ''))}" autocomplete="off" placeholder="${esc(t('ph_name_en'))}"></div>
        <div class="field"><label>${esc(t('dept_work_days'))}</label>
          <div class="rest-days" id="dpDays">${ALL_DAYS.map(i => `<label class="check chk-sm"><input type="checkbox" value="${i}"${work && work.indexOf(i) > -1 ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(A.dayName(i, 'short'))}</span></label>`).join('')}</div>
          <div class="hint" id="dpRest"></div>
        </div>
        <div class="field"><label for="dpMain">${esc(t('f_dept_main'))}</label>
          <select class="input" id="dpMain">${opt('', t('dept_no_main'), !curMain)}${mgrPool.map(u => opt(u.id, nm(u) + (u.department ? ' - ' + u.department : ''), u.id === curMain)).join('')}</select>
        </div>
        <div class="field"><label>${esc(t('f_dept_subs'))}</label>
          <div class="chk-grid" id="dpSubs">${mgrPool.filter(u => u.id !== curMain).map(u => tick(u.id, nm(u), curSubs.indexOf(u.id) > -1)).join('')}</div>
        </div>
        <div class="field"><label>${esc(t('f_dept_leads'))}</label>
          <div class="chk-grid" id="dpLeads">${leadPool.map(u => tick(u.id, nm(u), curLeads.indexOf(u.id) > -1)).join('')}</div>
          <span class="hint">${esc(t('dept_roles_hint'))}</span>
        </div>
        <div class="field"><label>${esc(t('f_dept_features'))}</label>
          <div class="chk-grid" id="dpFeat">${featBox('finance', t('dept_fin'))}${featBox('database', t('dept_db'))}${featBox('fingerprint', t('dept_fp'))}</div>
        </div></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const nm2 = $('#dpName', ov).value.trim(), nmEn = $('#dpNameEn', ov).value.trim();
        if (!nm2) { toast(t('err_MISSING'), 'err'); return false; }
        const picked = $$('#dpDays input:checked', ov).map(i => Number(i.value));
        const workDays = picked.length ? picked : null;
        const features = $$('#dpFeat input:checked', ov).map(i => i.value);
        const managerId = $('#dpMain', ov) ? $('#dpMain', ov).value : '';
        const subIds = $$('#dpSubs input:checked', ov).map(i => i.value);
        const leadIds = $$('#dpLeads input:checked', ov).map(i => i.value);
        try {
          applyOv(await call('hrSaveDept', { old: isNew ? '' : name, name: nm2, nameEn: nmEn, features, workDays, managerId, subIds, leadIds }));
          toast(t(isNew ? 'toast_dept_added' : 'toast_dept_saved'));
        } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
  paint(m.el);
  $('#dpDays', m.el).addEventListener('change', () => paint(m.el));
}

/* The departments are a dialog now, not a card on the page: the same chips, with add, rename and delete inside it. */
function deptListDialog() {
  const m = A.modal({
    title: t('dept_title'),
    body: `<div class="hint" style="margin-bottom:12px">${esc(t('dept_hint'))}</div><div class="chips" id="deptList"></div>`,
    actions: [
      { label: t('btn_add_dept'), cls: 'btn-gold', close: false, onClick: () => { deptDialog(null); } },
      { label: t('btn_close'), cls: 'btn-soft' }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
  bindDeptChips($('#deptList', m.el));
  renderDepts();
}

function renderTitles() {
  const el = $('#titleList'); if (!el) return;
  const tm = data.titleManagers || {};
  el.innerHTML = data.titles.map(d => {
    const m = tm[d] ? (data.users || []).find(u => u.id === tm[d]) : null;
    return `<span class="chip">${esc(d)}<span class="finlabel">${esc(m ? t('title_mgr_chip', { name: nm(m) }) : t('title_no_mgr'))}</span><button type="button" data-tren="${esc(d)}" title="${esc(t('title_settings_title'))}" aria-label="${esc(t('title_settings_title'))}">${icon('edit', 14)}</button><button type="button" class="del" data-tdel="${esc(d)}" title="${esc(t('btn_delete'))}" aria-label="${esc(t('btn_delete'))}">${icon('trash', 14)}</button></span>`;
  }).join('');
}
let mailLog = null;
function renderMailLog() {
  if (!mailLog) return;
  $('#mlQuota').textContent = mailLog.quota != null ? t('quota_left', { n: mailLog.quota }) : '';
  $('#mlBody').innerHTML = mailLog.rows.length ? mailLog.rows.map((r, i) => {
    const when = new Date(r.sentAt || r.createdAt).toLocaleDateString(A.locale(), { dateStyle: 'short' }) + ' ' + A.fmtTime(new Date(r.sentAt || r.createdAt));
    return `<tr style="--i:${Math.min(i, 12)}"><td class="num">${esc(when)}</td><td style="direction:ltr;text-align:start">${esc(r.to)}</td><td>${esc(r.subject)}${r.error ? `<div class="mnote">${esc(r.error)}</div>` : ''}</td><td><span class="badge ml${esc(String(r.status).toLowerCase())}">${esc(t('ml_' + r.status))}</span></td></tr>`;
  }).join('') : `<tr><td colspan="4"><div class="empty">${esc(t('no_mail_log'))}</div></td></tr>`;
}
async function loadMailLog() { try { mailLog = await call('hrMailLog'); renderMailLog(); } catch (e) { /* not critical */ } }

const mgrName = id => { const x = data.users.find(u => u.id === id); return x ? nm(x) : ''; };
function visibleUsers() {
  const q = uf.q.trim().toLowerCase(), qk = q.replace(/\s+/g, '');
  const rank = id => { if (!qk) return 0; const c = String(id || '').toLowerCase().replace(/\s+/g, ''); return c === qk ? 0 : c.indexOf(qk) === 0 ? 1 : 2; };
  return data.users.filter(u => (!uf.dept || u.department === uf.dept) && (!uf.role || u.role === uf.role) && (!q || [u.name, u.nameAr, u.nameEn, u.id].some(x => String(x || '').toLowerCase().indexOf(q) > -1)))
    .sort((a, b) => rank(a.id) - rank(b.id));
}
const U_PAGE = 10;                                    // rows per batch: the next ten load as you scroll
let uShown = U_PAGE, uIO = null, uIORoot;

function userRowHTML(u, i) {
    const self = u.id === me.id, frozen = u.status === 'Frozen';
    const acts = `<div class="acts">
      <button class="btn btn-soft btn-xs" data-edit="${esc(u.id)}">${icon('edit', 14)}${esc(t('btn_edit_emp'))}</button>
      <button class="btn btn-soft btn-xs" data-bal="${esc(u.id)}" title="${esc(t('btn_edit_bal'))}" aria-label="${esc(t('btn_edit_bal'))}">${icon('wallet', 14)}</button>
      ${self ? '' : `<button class="btn ${frozen ? 'btn-ok' : 'btn-soft'} btn-xs" data-freeze="${esc(u.id)}">${icon(frozen ? 'play' : 'snow', 14)}${esc(t(frozen ? 'btn_unfreeze' : 'btn_freeze'))}</button>`}
      ${self ? '' : `<button class="btn btn-soft btn-xs" data-arch="${esc(u.id)}" title="${esc(t('btn_archive'))}" aria-label="${esc(t('btn_archive'))}">${icon('archive', 14)}</button>`}
      <button class="btn btn-soft btn-xs" data-pw="${esc(u.id)}" title="${esc(t('btn_reset_pw'))}" aria-label="${esc(t('btn_reset_pw'))}">${icon('key', 14)}</button>
    </div>`;
    const appr = u.approvalDepts && u.approvalDepts.length ? `<span class="sm">${esc(t('appr_label', { list: u.approvalDepts.join(', ') }))}</span>` : '';
    const mailState = !u.email ? ['moff', 'mail_none'] : u.emailOptIn ? ['mon', 'mail_on'] : ['moff', 'mail_off'];
    return `<tr style="--i:${Math.min(i, 9)}">
      <td><input type="checkbox" class="rowchk" data-sel="${esc(u.id)}"${self ? ' disabled' : ''}${selected.has(u.id) ? ' checked' : ''} aria-label="${esc(nm(u))}"></td>
      <td><span class="nm">${esc(nm(u))}</span><span class="sm">${esc(u.jobTitle || t('role_' + u.role))} - ${esc(u.id)}</span>${appr}</td>
      <td>${esc(u.department || '-')}</td>
      <td>${esc(mgrName(u.manager) || '-')}${u.manager2 ? `<span class="sm">+ ${esc(mgrName(u.manager2))}</span>` : ''}</td>
      <td>${esc(t('left_of', { r: fmtNum(u.leaveRemaining), t: fmtNum(u.annualBalance) }))}</td>
      <td>${A.badge(u.status)}<div style="margin-top:6px"><span class="badge ${mailState[0]}">${esc(t(mailState[1]))}</span></div></td>
      <td>${acts}</td></tr>`;
}
function moreRowHTML(left) {
  return `<tr class="u-more" id="uMore"><td colspan="7"><span class="u-more-t">${esc(t('u_more', { n: left }))}</span></td></tr>`;
}
function renderUsers() {                              // full rebuild from the first row: a filter, the language, a reload
  const all = visibleUsers(), rows = all.slice(0, uShown);
  $('#uBody').innerHTML = rows.length
    ? rows.map(userRowHTML).join('') + (all.length > rows.length ? moreRowHTML(all.length - rows.length) : '')
    : `<tr><td colspan="7"><div class="empty">${esc(data.users.length ? t('flt_none') : t('empty_users'))}</div></td></tr>`;
  const vis = new Set(all.map(u => u.id)); Array.from(selected).forEach(id => { if (!vis.has(id)) selected.delete(id); });   // a ticked row survives scrolling, not filtering
  renderBulk(rows, all.length);
  watchMore();
}
function resetUsers() { uShown = U_PAGE; renderUsers(); }                 // a new search or filter starts from the first ten again
function growUsers() {                                                    // append the next ten and leave what is on screen alone
  const all = visibleUsers();
  if (uShown >= all.length) return;
  const from = uShown;
  uShown = Math.min(uShown + U_PAGE, all.length);
  const more = document.getElementById('uMore');
  const html = all.slice(from, uShown).map((u, k) => userRowHTML(u, k)).join('');
  if (more) more.insertAdjacentHTML('beforebegin', html); else $('#uBody').insertAdjacentHTML('beforeend', html);
  const left = all.length - uShown;
  if (more) { if (left > 0) more.querySelector('.u-more-t').textContent = t('u_more', { n: left }); else more.remove(); }
  renderBulk(all.slice(0, uShown), all.length);
  watchMore();
}
function scrollRootOf(el) {                          // whichever element actually scrolls around the sentinel
  for (let n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
    const st = getComputedStyle(n);
    if (/(auto|scroll|overlay)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 1) return n;
  }
  return null;                                       // null = the page itself
}
function watchMore() {
  const el = document.getElementById('uMore');
  if (!el || typeof IntersectionObserver === 'undefined') return;         // no observer: the scroll listener in onReady does it
  const root = scrollRootOf(el);
  if (!uIO || uIORoot !== root) {                    // the scroller changed (a filter, a resize): rebuild the observer on it
    if (uIO) uIO.disconnect();
    uIO = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) growUsers(); }); }, { root: root, rootMargin: '240px 0px' });
    uIORoot = root;
  }
  uIO.disconnect();
  uIO.observe(el);
}
function renderBulk(rows, total) {
  const bar = $('#bulkBar'), n = selected.size, selectable = (rows || []).filter(u => u.id !== me.id);
  $('#selAll').checked = n > 0 && n === selectable.length; $('#selAll').indeterminate = n > 0 && n < selectable.length;
  bar.hidden = n === 0;
  if (!n) { bar.innerHTML = ''; return; }
  const label = t('bulk_selected', { n, total: total == null ? n : total });
  const count = bar.querySelector('b');                      // one more tick only changes the number: no rebuild, so nothing blinks
  if (count && bar.querySelector('[data-bulk]')) { count.textContent = label; return; }
  bar.innerHTML = `<b>${esc(label)}</b><button class="btn btn-soft btn-xs" data-bulk="freeze">${icon('snow', 14)}${esc(t('btn_bulk_freeze'))}</button><button class="btn btn-ok btn-xs" data-bulk="unfreeze">${icon('play', 14)}${esc(t('btn_bulk_unfreeze'))}</button><button class="btn btn-soft btn-xs" data-bulk="archive">${icon('archive', 14)}${esc(t('btn_bulk_archive'))}</button><button class="btn btn-soft btn-xs" data-bulk="clear">${icon('x', 14)}${esc(t('btn_clear_sel'))}</button>`;
}
async function bulkAction(action) {
  if (action === 'clear') { selected.clear(); renderUsers(); return; }
  const ids = Array.from(selected), n = ids.length;
  if (action === 'archive') { await bulkArchive(ids); return; }                                                    // one door, same as the single archive
  if (!(await A.confirmDialog(t(action === 'freeze' ? 'confirm_bulk_freeze' : 'confirm_bulk_unfreeze', { n })))) return;
  data.users.forEach(u => { if (selected.has(u.id)) u.status = action === 'freeze' ? 'Frozen' : 'Active'; });
  selected.clear(); renderUsers(); renderStats();
  try { const d = await call('hrBulk', { ids, action }); applyOv(d); toast(t('toast_bulk', { n: d.done })); } catch (ex) { toast(errMsg(ex), 'err'); load(); }
}

/* A group leaves together: the note is asked once and goes on every record, the confirmation says how many,
   and each person still gets his own archive entry and his own audit line. */
async function bulkArchive(ids) {
  const n = ids.length;
  A.modal({
    title: t('bulk_archive_title', { n: n }),
    body: `<p class="hint">${esc(t('bulk_archive_hint', { n: n }))}</p>
      <div class="field"><label for="baNote">${esc(t('archive_note'))}</label><input class="input" id="baNote" maxlength="200" placeholder="${esc(t('archive_note_ph'))}"></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_bulk_archive'), cls: 'btn-gold', onClick: async ov => {
        const note = $('#baNote', ov).value.trim();
        if (!(await A.confirmDialog(t('confirm_bulk_archive', { n: n }), { danger: true }))) return false;
        try {
          const d = await call('archiveBulk', { codes: ids, note: note });
          selected.clear();
          toast(t('toast_bulk_archive', { n: d.done, skip: d.skipped }));
          load();
        } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
}

function renderRequests() {
  const rows = data.requests.filter(r => (!rf.emp || r.userId === rf.emp) && (!rf.dept || r.department === rf.dept) && (!rf.status || r.status === rf.status)).slice(0, 150);
  $('#rBody').innerHTML = rows.length ? rows.map((r, i) => {
    /* An advance takes two approvals, so its buttons appear only for the approver whose stage is open — HR
       decides it only where HR is one of the two (an employee with no manager or no account manager set). */
    const mine = A.canDecideNow(r, me);
    const act = r.status === 'Pending'
      ? (mine
        ? `<div class="acts"><button class="btn btn-ok btn-xs" data-ok="${esc(r.reqId)}">${icon('check', 14)}${esc(t('btn_approve'))}</button><button class="btn btn-bad btn-xs" data-no="${esc(r.reqId)}">${icon('x', 14)}${esc(t('btn_reject'))}</button></div>`
        : `<span class="locked">${icon('clock', 14)}${esc(A.advStateText(r) || t('adv_stage_other'))}</span>`)
      : A.lockedCell();
    const note = r.status === 'Rejected' && r.note ? `<div class="mnote">${esc(t('mgr_note', { note: r.note }))}</div>` : '';
    return `<tr style="--i:${Math.min(i, 12)}"><td><span class="nm">${esc(nm(r, 'userName'))}</span><span class="sm">${esc(r.reqId)}${r.department ? ' - ' + esc(r.department) : ''}</span></td><td>${A.typeCell(r.type)}</td><td class="dt">${A.describe(r)}${note}</td><td>${A.badge(r.status)}</td><td>${act}</td></tr>`;
  }).join('') : `<tr><td colspan="5"><div class="empty">${esc(t('flt_none'))}</div></td></tr>`;
}

function renderAll() {
  if (!data) return;
  renderStats(); renderSelects(); renderDepts(); renderTitles(); renderUsers(); renderRequests(); renderMailLog();
  $('#exportBtn').innerHTML = icon('download', 18) + esc(t('btn_export'));
  $('#importBtn').innerHTML = icon('plus', 18) + esc(t('btn_import_emps'));
}

async function load() {
  const key = 'hr_' + me.id, cached = A.cache.get(key);
  if (cached && cached.departments && cached.titles && cached.shifts) { data = cached; renderAll(); }
  try { data = await call('hrOverview'); A.cache.set(key, data); renderAll(); } catch (e) { toast(errMsg(e), 'err'); }
  loadMailLog();
}

// HR write actions return the fresh overview, so the page updates from the same response (no second request)
function applyOv(d) {
  if (d && d.overview) { data = d.overview; A.cache.set('hr_' + me.id, data); renderAll(); } else load();
}

/* ---------- employees ---------- */
const findUser = id => data.users.find(u => u.id === id);

function showCreds(title, id, password) {
  A.modal({
    title,
    body: `<p>${esc(t('emp_created_body'))}</p><div class="cred">${id ? `<div><span>${esc(t('cred_id'))}</span><code>${esc(id)}</code></div>` : ''}<div><span>${esc(t('cred_pass'))}</span><code>${esc(password)}</code></div></div>`,
    actions: [
      { label: t('btn_copy'), cls: 'btn-soft', close: false, onClick: async () => { try { await navigator.clipboard.writeText(password); toast(t('copied')); } catch (e) { /* clipboard blocked */ } return false; } },
      { label: t('btn_close'), cls: 'btn-gold' }
    ]
  });
}

/* the department filter of the team picker: every department, then «all departments» */
function teamDeptOpts(sel) {
  return `<option value="*"${sel === '*' ? ' selected' : ''}>${esc(t('team_all_depts'))}</option>` +
    (data.departments || []).map(d => `<option value="${esc(d)}"${d === sel ? ' selected' : ''}>${esc(d)}</option>`).join('');
}
function editEmp(u) {
  const body = `<div class="form">
    <div class="field"><label for="eName">${esc(t('f_name'))}</label><input class="input" id="eName" maxlength="80" value="${esc(u.name)}"></div>
    <div class="row2">
      <div class="field"><label for="eNameAr">${esc(t('f_name_ar'))}</label><input class="input" id="eNameAr" maxlength="80" value="${esc(u.nameAr || '')}"></div>
      <div class="field"><label for="eNameEn">${esc(t('f_name_en'))}</label><input class="input" id="eNameEn" maxlength="80" dir="ltr" value="${esc(u.nameEn || '')}"></div>
    </div>
    <span class="hint">${esc(t('name_auto_hint'))}</span>
    <div class="row2">
      <div class="field"><label for="eTitle">${esc(t('f_jobtitle'))}</label><input class="input" id="eTitle" list="dlTitles" maxlength="40" autocomplete="off" value="${esc(u.jobTitle || '')}"></div>
      <div class="field"><label for="eCode">${esc(t('f_code_edit'))}</label><input class="input" id="eCode" dir="ltr" maxlength="20" value="${esc(u.id)}" autocomplete="off"></div>
    </div>
    <span class="hint">${esc(t('code_hint'))}</span>
    <div class="field"><label for="eEmail">${esc(t('f_email'))}</label><input class="input" id="eEmail" type="email" dir="ltr" value="${esc(u.email)}"></div>
    ${checkBox('eOpt', t('f_email_optin'), u.emailOptIn)}
    <div class="row2">
      <div class="field"><label for="eSalary">${esc(t('f_salary'))}</label><input class="input" id="eSalary" type="number" min="0" step="0.01" value="${esc(u.salary || 0)}"></div>
      <div class="field"><label for="eBal">${esc(t('f_balance'))}</label><input class="input" id="eBal" type="number" min="0" max="365" step="0.5" value="${esc(u.annualBalance)}"></div>
    </div>
    <div class="row2">
      <div class="field"><label for="eDept">${esc(t('f_dept'))}</label><input class="input" id="eDept" list="dlDepts" maxlength="40" autocomplete="off" value="${esc(u.department || '')}"></div>
      <div class="field"><label for="eShift">${esc(t('f_shift'))}</label><select class="input" id="eShift">${shiftOpts(u.shiftId)}</select></div>
    </div>
    <div class="row2">
      <div class="field"><label for="eMgr">${esc(t('f_manager'))}</label><select class="input" id="eMgr">${mgrOpts(u.manager, u.department, u.id, u.jobTitle)}</select></div>
      <div class="field"><label for="eMgr2">${esc(t('f_manager2'))}</label><select class="input" id="eMgr2">${mgrOpts(u.manager2, u.department, u.id, u.jobTitle)}</select></div>
      <div class="field"><label for="eLead">${esc(t('f_team_lead'))}</label><select class="input" id="eLead">${leadOpts(u.teamLead, u.department, u.id)}</select><span class="hint">${esc(t('team_lead_hint'))}</span></div>
    </div>
    <span class="hint" id="eMgrHint" hidden>${esc(t('mgr_dept_none'))}</span>
    <div class="field"><label for="eRole">${esc(t('f_role'))}</label><select class="input" id="eRole"${u.id === me.id ? ' disabled' : ''}>${roleOpts(u.role, false)}</select></div>
    ${u.id === me.id ? '' : checkBox('eFrozen', t('f_frozen'), u.status === 'Frozen')}
    ${u.id === me.id ? '' : checkBox('eAudit', t('f_audit_access'), !!u.auditAccess)}
    ${u.id === me.id ? '' : checkBox('eArchivePerm', t('f_archive_access'), !!u.archiveAccess)}
    ${u.id === me.id ? '' : `<span class="hint">${esc(t('audit_access_hint'))}</span>`}
    <div class="field" id="eApprWrap"${u.role === 'Manager' ? '' : ' hidden'}>
      <label>${esc(t('f_approval_depts'))}</label>
      <div class="chk-grid" id="eAppr">${apprChecks(u.approvalDepts || [])}</div>
      <span class="hint">${esc(t('approval_hint'))}</span>
    </div>
    <div class="field" id="eTeamWrap"${u.role === 'Manager' ? '' : ' hidden'}>
      <label>${esc(t('f_team'))}</label>
      <select class="input" id="eTeamDept">${teamDeptOpts('*')}</select>
      <div class="chk-grid" id="eTeamList" style="margin-top:8px"></div>
      <span class="hint">${esc(t('team_hint'))}</span>
    </div></div>`;
  const m = A.modal({
    title: t('edit_emp_title', { name: nm(u) }), body,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const p = {
          id: u.id, newCode: $('#eCode', ov).value.trim(), name: $('#eName', ov).value.trim(), nameAr: $('#eNameAr', ov).value.trim(), nameEn: $('#eNameEn', ov).value.trim(), jobTitle: $('#eTitle', ov).value.trim(), email: $('#eEmail', ov).value.trim(), emailOptIn: $('#eOpt', ov).checked,
          salary: Number($('#eSalary', ov).value) || 0, annualBalance: Number($('#eBal', ov).value), department: $('#eDept', ov).value.trim(), shiftId: $('#eShift', ov).value, status: $('#eFrozen', ov) && $('#eFrozen', ov).checked ? 'Frozen' : 'Active',
          manager: $('#eMgr', ov).value, manager2: $('#eMgr2', ov).value, teamLead: $('#eLead', ov).value, role: $('#eRole', ov).value, approvalDepts: $$('#eAppr input:checked', ov).map(i => i.value),
          auditAccess: $('#eAudit', ov) ? $('#eAudit', ov).checked : u.auditAccess,
          archiveAccess: $('#eArchivePerm', ov) ? $('#eArchivePerm', ov).checked : !!u.archiveAccess
        };
        if (!p.name) { toast(t('err_MISSING'), 'err'); return false; }
        try {
          applyOv(await call('hrUpdateUser', p));
          if (p.role === 'Manager') {                                  // the people he picked become his team straight away
            const t2 = await call('hrSetTeam', { managerId: p.newCode || p.id, codes: [...team] });
            if (t2 && (t2.added || t2.removed)) toast(t('toast_team', { add: t2.added, del: t2.removed }));
            load();                                                    // the page's copy of who reports to whom is stale now
          }
          toast(t('toast_emp_saved'));
        } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
  /* his team: the people who already report to him stay ticked, the department select only filters the list, so
     ticking a few in one department and a few in another keeps both sets */
  const team = new Set(data.users.filter(x => x.id !== u.id && x.manager === u.id).map(x => x.id));
  const renderTeam = () => {
    const dep = $('#eTeamDept', m.el).value, box = $('#eTeamList', m.el);
    const list = data.users.filter(x => x.status === 'Active' && x.id !== u.id && (dep === '*' || x.department === dep))
      .sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
    box.innerHTML = list.length
      ? list.map(x => `<label class="check"><input type="checkbox" value="${esc(x.id)}"${team.has(x.id) ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(nm(x))}<span class="mnote">${esc(x.department || '')}</span></span></label>`).join('')
      : `<p class="note">${esc(t('team_empty'))}</p>`;
    $$('#eTeamList input', m.el).forEach(i => i.addEventListener('change', () => { if (i.checked) team.add(i.value); else team.delete(i.value); }));
  };
  $('#eTeamDept', m.el).addEventListener('change', renderTeam);
  renderTeam();
  $('#eRole', m.el).addEventListener('change', e => {
    const isMgr = e.target.value === 'Manager';
    $('#eApprWrap', m.el).hidden = !isMgr;
    $('#eTeamWrap', m.el).hidden = !isMgr;
  });
  const onDept = () => {                                           // the managers of the chosen department or position
    const ok = fillManagers(m.el, '#eMgr', '#eMgr2', $('#eDept', m.el).value.trim(), u.id, $('#eTitle', m.el).value.trim());
    $('#eMgrHint', m.el).hidden = ok;
  };
  $('#eDept', m.el).addEventListener('input', onDept); $('#eDept', m.el).addEventListener('change', onDept);
  $('#eTitle', m.el).addEventListener('input', onDept); $('#eTitle', m.el).addEventListener('change', onDept);
  $('#eName', m.el).addEventListener('input', () => { $('#eNameAr', m.el).value = ''; $('#eNameEn', m.el).value = ''; });   // renaming => translate again
}

async function onUserClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  const id = b.dataset.edit || b.dataset.bal || b.dataset.freeze || b.dataset.arch || b.dataset.del || b.dataset.pw;
  const u = id && findUser(id); if (!u) return;

  if (b.dataset.edit) editEmp(u);
  else if (b.dataset.bal) {
    A.modal({
      title: t('edit_bal_title', { name: nm(u) }),
      body: `<div class="field"><label for="nBal">${esc(t('f_new_balance'))}</label><input class="input" id="nBal" type="number" min="0" max="365" step="0.5" value="${esc(u.annualBalance)}"></div>`,
      actions: [
        { label: t('btn_no'), cls: 'btn-soft' },
        { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
          try { applyOv(await call('hrUpdateBalance', { id: u.id, annualBalance: Number($('#nBal', ov).value) })); toast(t('toast_saved')); } catch (ex) { toast(errMsg(ex), 'err'); return false; }
        } }
      ]
    });
  } else if (b.dataset.freeze) {
    const frozen = u.status === 'Frozen';
    if (!(await A.confirmDialog(t(frozen ? 'confirm_unfreeze' : 'confirm_freeze', { name: nm(u) })))) return;
    u.status = frozen ? 'Active' : 'Frozen'; renderUsers(); renderStats();
    try { applyOv(await call('hrSetStatus', { id: u.id, status: frozen ? 'Active' : 'Frozen' })); toast(t(frozen ? 'toast_unfrozen' : 'toast_frozen')); } catch (ex) { toast(errMsg(ex), 'err'); load(); }
  } else if (b.dataset.arch) {                                   // leaving the company is an archive, never a delete
    if (!(await A.confirmDialog(t('confirm_archive', { name: nm(u), code: u.id }), { danger: true }))) return;
    try { await call('archiveAdd', { code: u.id }); toast(t('toast_archived')); load(); } catch (ex) { toast(errMsg(ex), 'err'); }
  } else if (b.dataset.del) {
    if (!(await A.confirmDialog(t('confirm_delete', { name: nm(u) }), { danger: true }))) return;
    data.users = data.users.filter(x => x.id !== u.id); renderUsers(); renderStats();
    try { applyOv(await call('hrDeleteUser', { id: u.id })); toast(t('toast_deleted')); } catch (ex) { toast(errMsg(ex), 'err'); load(); }
  } else if (b.dataset.pw) {
    try { const d = await call('hrResetPassword', { id: u.id }); showCreds(t('reset_done_title'), u.id, d.password); } catch (ex) { toast(errMsg(ex), 'err'); }
  }
}

/* Adding an employee is a dialog now, opened from the button at the top of the page. The form is the same
   one that used to sit in a card: same fields, same rules, same server call. */
function addUserDialog() {
  const m = A.modal({
    title: t('add_title'),
    body: `<form class="form" id="addForm" novalidate>
        <div class="field"><label for="aName">${esc(t('f_name'))}</label><input class="input" id="aName" maxlength="80" autocomplete="off"></div>
        <div class="field"><label for="aTitle">${esc(t('f_jobtitle'))}</label><input class="input" id="aTitle" list="dlTitles" maxlength="40" autocomplete="off"><span class="hint">${esc(t('new_value_hint'))}</span></div>
        <div class="row2">
          <div class="field"><label for="aCode">${esc(t('f_code'))}</label><input class="input" id="aCode" maxlength="20" dir="ltr" autocomplete="off" placeholder="${esc(t('ph_code'))}"><span class="hint">${esc(t('code_auto_hint'))}</span></div>
          <div class="field"><label for="aEmail">${esc(t('f_email'))}</label><input class="input" id="aEmail" type="email" dir="ltr" autocomplete="off"></div>
        </div>
        <label class="check"><input type="checkbox" id="aOptIn" checked><span class="box">${CHECK}</span><span>${esc(t('f_email_optin'))}</span></label>
        <div class="row2">
          <div class="field"><label for="aSalary">${esc(t('f_salary'))}</label><input class="input" id="aSalary" type="number" min="0" step="0.01" value="0"></div>
          <div class="field"><label for="aBal">${esc(t('f_balance'))}</label><input class="input" id="aBal" type="number" min="0" max="365" step="0.5" value="${esc(data.defaults ? data.defaults.annualBalance : 21)}"></div>
        </div>
        <div class="row2">
          <div class="field"><label for="aDept">${esc(t('f_dept'))}</label><input class="input" id="aDept" list="dlDepts" maxlength="40" autocomplete="off"></div>
        <div class="field"><label for="aLead">${esc(t('f_team_lead'))}</label><select class="input" id="aLead">${leadOpts('', '', '')}</select><span class="hint">${esc(t('team_lead_hint'))}</span></div>
          <div class="field"><label for="aShift">${esc(t('f_shift'))}</label><select class="input" id="aShift"></select></div>
        </div>
        <div class="row2">
          <div class="field"><label for="aMgr">${esc(t('f_manager'))}</label><select class="input" id="aMgr"></select></div>
          <div class="field"><label for="aMgr2">${esc(t('f_manager2'))}</label><select class="input" id="aMgr2"></select></div>
        </div>
        <span class="hint" id="aMgrHint" hidden></span>
        <label class="check" id="aDeptFinWrap" hidden><input type="checkbox" id="aDeptFin"><span class="box">${CHECK}</span><span>${esc(t('f_dept_finance'))}</span></label>
        <div class="field"><label for="aRole">${esc(t('f_role'))}</label><select class="input" id="aRole">${['Employee', 'Manager', 'HR'].map(r => `<option value="${r}">${esc(t('role_' + r))}</option>`).join('')}</select></div>
        <div class="field" id="aApprWrap" hidden><label>${esc(t('f_approval_depts'))}</label><div class="chk-grid" id="aAppr"></div><span class="hint">${esc(t('approval_hint'))}</span></div>
        <div class="field"><label for="aPass">${esc(t('f_temp_pass'))}</label><input class="input" id="aPass" dir="ltr" autocomplete="new-password" placeholder="${esc(t('ph_temp'))}"></div>
        <div class="err-line" id="aErr" role="alert"></div>
      </form>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save_emp'), cls: 'btn-gold', onClick: ov => saveUser(ov, m) }
    ]
  });
  const ov = m.el;
  $('#aShift', ov).innerHTML = shiftOpts(data.defaults ? data.defaults.shiftId : '');
  fillManagers(ov, '#aMgr', '#aMgr2', '', '', $('#aTitle', ov).value.trim());
  $('#aAppr', ov).innerHTML = apprChecks([]);
  $('#aRole', ov).addEventListener('change', () => { $('#aApprWrap', ov).hidden = $('#aRole', ov).value !== 'Manager'; });
  const onADept = () => {
    const typed = $('#aDept', ov).value.trim();
    $('#aDeptFinWrap', ov).hidden = !typed || data.departments.some(d => d.toLowerCase() === typed.toLowerCase());
    const ok = fillManagers(ov, '#aMgr', '#aMgr2', typed, '', $('#aTitle', ov).value.trim());
    $('#aMgrHint', ov).hidden = ok; $('#aMgrHint', ov).textContent = t('mgr_dept_none');
    if ($('#aLead', ov)) { const cur = $('#aLead', ov).value; $('#aLead', ov).innerHTML = leadOpts(cur, typed, ''); }
  };
  $('#aDept', ov).addEventListener('input', onADept); $('#aDept', ov).addEventListener('change', onADept);
  $('#aTitle', ov).addEventListener('input', onADept); $('#aTitle', ov).addEventListener('change', onADept);
  $('#addForm', ov).addEventListener('submit', e => { e.preventDefault(); saveUser(ov, m); });
}
async function saveUser(ov, m) {
  const err = $('#aErr', ov); err.textContent = '';
  const p = {
    name: $('#aName', ov).value.trim(), jobTitle: $('#aTitle', ov).value.trim(), code: $('#aCode', ov).value.trim(), teamLead: $('#aLead', ov) ? $('#aLead', ov).value : '', email: $('#aEmail', ov).value.trim(), emailOptIn: $('#aOptIn', ov).checked,
    salary: Number($('#aSalary', ov).value) || 0, annualBalance: Number($('#aBal', ov).value), shiftId: $('#aShift', ov).value,
    department: $('#aDept', ov).value.trim(), deptFinance: !$('#aDeptFinWrap', ov).hidden && $('#aDeptFin', ov).checked, manager: $('#aMgr', ov).value, manager2: $('#aMgr2', ov).value, role: $('#aRole', ov).value,
    approvalDepts: $$('#aAppr input:checked', ov).map(i => i.value), password: $('#aPass', ov).value
  };
  if (!p.name) { err.textContent = t('err_MISSING'); return false; }
  try {
    const d = await call('hrAddUser', p);
    m.close(); applyOv(d); showCreds(t('emp_created_title'), d.id, d.password);
  } catch (ex) { err.textContent = errMsg(ex); return false; }
}
function initAddUser() {
  $('#addEmpBtn').addEventListener('click', () => addUserDialog());
}

/* ---------- departments ---------- */
function initDepts() {
  $('#deptsBtn').addEventListener('click', () => deptListDialog());
}
function bindDeptChips(el) {
  el.addEventListener('click', async e => {
    const r = e.target.closest('[data-ded]'), d = e.target.closest('[data-ddel]');
    if (r) {
      deptDialog(r.dataset.ded);
    } else if (d) {
      const name = d.dataset.ddel;
      if (!(await A.confirmDialog(t('confirm_del_dept', { name }), { danger: true }))) return;
      data.departments = data.departments.filter(x => x !== name); renderAll();                       // instant
      try { applyOv(await call('hrDeleteDept', { name })); toast(t('toast_dept_deleted')); } catch (ex) { toast(errMsg(ex), 'err'); load(); }
    }
  });
}

/* ---------- job titles ---------- */
/* Adding a job title is a dialog too, opened from the button at the top of the page. */
/* The pencil on a position opens its settings: the name, the English name, and who runs that position.
   Everyone holding the position inherits that manager, so it is set once here instead of per employee. */
function titleDialog(name) {
  const isNew = !name;
  const curMgr = isNew ? '' : ((data.titleManagers || {})[name] || '');
  const mgrPool = (data.users || []).filter(u => u.role === 'Manager' || u.role === 'HR' || u.id === curMgr);
  A.modal({
    title: t(isNew ? 'btn_add_job' : 'title_settings_title'),
    body: `<div class="field"><label for="tName">${esc(t('f_jobtitle'))}</label><input class="input" id="tName" maxlength="40" placeholder="${esc(t('ph_title_new'))}" autocomplete="off" value="${esc(isNew ? '' : name)}"></div>
      <div class="field"><label for="tNameEn">${esc(t('f_name_en'))}</label><input class="input" id="tNameEn" maxlength="40" dir="ltr" placeholder="${esc(t('ph_name_en'))}" autocomplete="off" value="${esc(isNew ? '' : ((data.titleEn || {})[name] || ''))}"></div>
      <div class="field"><label for="tMgr">${esc(t('f_title_manager'))}</label>
        <select class="input" id="tMgr">${opt('', t('title_mgr_none'), !curMgr)}${mgrPool.map(u => opt(u.id, nm(u) + (u.department ? ' - ' + u.department : ''), u.id === curMgr)).join('')}</select>
        <span class="hint">${esc(t('title_mgr_hint'))}</span>
      </div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const nm2 = $('#tName', ov).value.trim(), nmEn = $('#tNameEn', ov).value.trim();
        if (!nm2) { toast(t('err_MISSING'), 'err'); return false; }
        try { applyOv(await call('hrSaveTitle', { old: isNew ? '' : name, name: nm2, nameEn: nmEn, managerId: $('#tMgr', ov).value })); toast(t(isNew ? 'toast_title_added' : 'toast_title_saved')); } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
}
/* The job titles are a dialog too, opened from the button at the top of the page. */
function titleListDialog() {
  const m = A.modal({
    title: t('title_title'),
    body: `<div class="hint" style="margin-bottom:12px">${esc(t('title_hint'))}</div><div class="chips" id="titleList"></div>`,
    actions: [
      { label: t('btn_add_job'), cls: 'btn-gold', close: false, onClick: () => { titleDialog(); } },
      { label: t('btn_close'), cls: 'btn-soft' }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
  bindTitleChips($('#titleList', m.el));
  renderTitles();
}
function initTitles() {
  $('#titlesBtn').addEventListener('click', () => titleListDialog());
}
function bindTitleChips(el) {
  el.addEventListener('click', async e => {
    const r = e.target.closest('[data-tren]'), d = e.target.closest('[data-tdel]');
    if (r) {
      titleDialog(r.dataset.tren);
    } else if (d) {
      const name = d.dataset.tdel;
      if (!(await A.confirmDialog(t('confirm_del_title', { name }), { danger: true }))) return;
      data.titles = data.titles.filter(x => x !== name); renderAll();
      try { applyOv(await call('hrDeleteTitle', { name })); toast(t('toast_title_deleted')); } catch (ex) { toast(errMsg(ex), 'err'); load(); }
    }
  });
}

/* ---------- requests ---------- */
async function decideReq(reqId, decision, note) {
  const r = data.requests.find(x => x.reqId === reqId); if (!r) return;
  const prev = { status: r.status, note: r.note };
  r.status = decision; r.note = note || ''; renderRequests(); renderStats();      // instant feedback
  try { await call('decide', { reqId, decision, note }); toast(t(decision === 'Approved' ? 'toast_approved' : 'toast_rejected')); A.bg('flushOutbox'); A.loadNotifs(); load(); }
  catch (ex) { r.status = prev.status; r.note = prev.note; renderRequests(); renderStats(); toast(errMsg(ex), 'err'); return false; }
}
const isLetterReq = r => r && (r.type === 'Resignation' || r.type === 'HrLetter');
const CHECK_MARK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';

/* خطاب HR: HR chooses what the issued letter states, and adds a note that prints in it. */
function approveHrLetter(r) {
  /* the note prints in the letter as HR leaves it, so it starts with the standard sentence written in the letter's
     own language — the same sentence the letter would print on its own when HR clears the box */
  const STD_NOTE = { ar: 'وقد أُعطي هذا الخطاب بناءً على طلبه، ودون أدنى مسؤولية على الشركة تجاه الغرض المذكور.',
    en: 'This letter is issued at his request and the company bears no responsibility towards the stated purpose.' };
  const letterLang = ((data.letterLangs || {}).HrLetter) === 'en' ? 'en' : 'ar';
  const chk = (id, label, on) => `<label class="check"><input type="checkbox" id="${id}"${on ? ' checked' : ''}><span class="box">${CHECK_MARK}</span><span>${esc(label)}</span></label>`;
  A.modal({
    title: t('approve_hr_title'),
    body: `<p class="hint">${esc(t('approve_hr_hint', { name: A.nm(r) || r.userId, subject: r.mission || '' }))}</p>
      <div class="field"><label>${esc(t('letter_states'))}</label><div class="chk-grid">
        ${chk('lgSalary', t('letter_salary'), true)}${chk('lgService', t('letter_service'), true)}
        ${chk('lgPurpose', t('letter_purpose'), true)}${chk('lgNid', t('letter_nid'), false)}
      </div></div>
      <div class="field"><label for="lgNote">${esc(t('letter_hr_note'))}</label><textarea class="input" id="lgNote" maxlength="400" placeholder="${esc(t('letter_hr_note_ph'))}">${esc(STD_NOTE[letterLang])}</textarea>
        <span class="hint">${esc(t('letter_hr_note_lang', { lang: letterLang === 'ar' ? t('opt_ar') : t('opt_en') }))}</span></div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_approve_issue'), cls: 'btn-gold', onClick: async ov => {
        const opts = { salary: $('#lgSalary', ov).checked, service: $('#lgService', ov).checked, purpose: $('#lgPurpose', ov).checked, nid: $('#lgNid', ov).checked, note: $('#lgNote', ov).value.trim() };
        const prev = { status: r.status };
        r.status = 'Approved'; renderRequests(); renderStats();
        try { await call('decide', { reqId: r.reqId, decision: 'Approved', letterOpts: opts }); toast(t('toast_approved')); A.bg('flushOutbox'); A.loadNotifs(); load(); }
        catch (ex) { r.status = prev.status; renderRequests(); renderStats(); toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
}

function onReqClick(e) {
  const ok = e.target.closest('[data-ok]'), no = e.target.closest('[data-no]');
  if (ok) {
    const r = data.requests.find(x => x.reqId === ok.dataset.ok);
    if (r && r.type === 'HrLetter') approveHrLetter(r);          // the letter needs HR's choices first
    else decideReq(ok.dataset.ok, 'Approved');
  } else if (no) {
    const r = data.requests.find(x => x.reqId === no.dataset.no);
    const must = isLetterReq(r);
    A.modal({
      title: t('reject_title'),
      body: `<p>${esc(t('reject_hint'))}</p>${must ? `<p class="hint" style="color:var(--bad)">${esc(t('reject_need_reason'))}</p>` : ''}
        <div class="field"><textarea class="input" id="rejNote" maxlength="300" placeholder="${esc(t('reject_ph'))}" aria-label="${esc(t('reject_ph'))}"></textarea></div>`,
      actions: [
        { label: t('btn_no'), cls: 'btn-soft' },
        { label: t('btn_confirm_reject'), cls: 'btn-bad', onClick: ov => {
          const v = $('#rejNote', ov).value.trim();
          if (must && !v) { toast(t('reject_need_reason'), 'err'); return false; }
          return decideReq(no.dataset.no, 'Rejected', v);
        } }
      ]
    });
  }
}

/* ---------- Excel export (SheetJS): filter by employee / department / period, one sheet per month ---------- */
const HDR = {
  ar: {
    users: ['الكود', 'الاسم', 'الإيميل', 'نوع الحساب', 'القسم', 'المدير', 'الرصيد السنوي', 'اللي استخدمه', 'الباقي', 'الحالة'],
    reqs: ['رقم الطلب', 'الموظف', 'القسم', 'النوع', 'من تاريخ', 'إلى تاريخ', 'من ساعة', 'إلى ساعة', 'جهة المأمورية', 'سلفة / بدل', 'الحالة', 'المدة', 'ملاحظة المدير', 'تاريخ التقديم', 'المبلغ', 'ملاحظات الموظف', 'رابط الموقع'],
    perms: ['كود الموظف', 'الاسم', 'الشهر', 'الساعات المستهلكة', 'الساعات المتبقية'],
    att: ['التاريخ', 'كود الموظف', 'الموظف', 'القسم', 'النوع', 'التفاصيل']
  },
  en: {
    users: ['ID', 'Name', 'Email', 'Role', 'Department', 'Manager', 'Annual balance', 'Used', 'Remaining', 'Status'],
    reqs: ['Request #', 'Employee', 'Department', 'Type', 'Start date', 'End date', 'Start time', 'End time', 'Mission destination', 'Needs expenses', 'Status', 'Duration', 'Manager note', 'Submitted', 'Amount', 'Employee notes', 'Location link'],
    perms: ['User ID', 'Name', 'Month', 'Used hours', 'Remaining hours'],
    att: ['Date', 'User ID', 'Employee', 'Department', 'Type', 'Details']
  }
};
const ym = s => String(s).slice(0, 7);
const inRange = (r, from, to) => (!to || r.startDate <= to) && (!from || (r.endDate || r.startDate) >= from);

function attendanceRows(reqs, from, to) {
  const out = [];
  reqs.filter(r => r.status === 'Approved').forEach(r => {
    const base = [r.userId, nm(r, 'userName'), r.department || '', t('t_' + r.type)];
    if (r.type === 'Leave') {
      const a = A.parseD(r.startDate), b = A.parseD(r.endDate);
      for (const x = new Date(a); x <= b; x.setDate(x.getDate() + 1)) {
        const day = A.isoDate(x);
        if (A.restDays(data && data.deptRest, r.department).indexOf(x.getDay()) > -1 || (from && day < from) || (to && day > to)) continue;
        out.push([day, ...base, `1 ${t('u_days')}`]);
      }
    } else {
      if ((from && r.startDate < from) || (to && r.startDate > to)) return;
      out.push([r.startDate, ...base, r.type === 'Permission' ? `${r.startTime} - ${r.endTime} (${fmtNum(r.duration)} ${t('u_hours')})` : r.mission + (r.needsExpenses ? ` (${t('exp_yes')})` : '')]);
    }
  });
  return out.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0));
}
function groupByMonth(rows, getMonth) {
  const g = {};
  rows.forEach(r => { const m = getMonth(r); (g[m] = g[m] || []).push(r); });
  return Object.keys(g).sort().map(m => [m, g[m]]);
}
function sheetFrom(headers, rows, widths) {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  ws['!cols'] = widths.map(w => ({ wch: w }));
  return ws;
}

function openExport() {
  const emps = data.users.slice().sort((a, b) => nm(a).localeCompare(nm(b)));
  const m = A.modal({
    title: t('export_title'),
    body: `<div class="form">
      <div class="field"><label for="exEmp">${esc(t('f_ex_emp'))}</label><select class="input" id="exEmp">${opt('', t('flt_all_emps'), true)}${emps.map(u => opt(u.id, `${nm(u)} (${u.id})`)).join('')}</select></div>
      <div class="field"><label for="exDept">${esc(t('f_ex_dept'))}</label><select class="input" id="exDept">${deptOpts('', t('flt_all_depts'))}</select></div>
      <div class="field"><label>${esc(t('f_ex_period'))}</label>
        <div class="tabs" id="exMode"><button type="button" class="on" data-m="all">${esc(t('ex_all'))}</button><button type="button" data-m="range">${esc(t('ex_range'))}</button></div></div>
      <div class="row2" id="exRange" hidden>
        <div class="field"><label for="exFrom">${esc(t('f_from'))}</label><input class="input" type="date" id="exFrom"></div>
        <div class="field"><label for="exTo">${esc(t('f_to'))}</label><input class="input" type="date" id="exTo"></div>
      </div>
      ${checkBox('exSplit', t('ex_split'), true)}
    </div>`,
    actions: [
      { label: t('btn_no'), cls: 'btn-soft' },
      { label: t('btn_download'), cls: 'btn-gold', onClick: ov => exportExcel(ov) }
    ]
  });
  $$('#exMode button', m.el).forEach(b => b.addEventListener('click', () => {
    $$('#exMode button', m.el).forEach(x => x.classList.toggle('on', x === b));
    $('#exRange', m.el).hidden = b.dataset.m !== 'range';
  }));
}

async function exportExcel(ov) {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return false; }
  const emp = $('#exEmp', ov).value, dept = $('#exDept', ov).value, split = $('#exSplit', ov).checked;
  const range = $('#exMode .on', ov).dataset.m === 'range';
  const from = range ? $('#exFrom', ov).value : '', to = range ? $('#exTo', ov).value : '';
  if (from && to && from > to) { toast(t('err_BAD_RANGE'), 'err'); return false; }
  let d;
  try { d = await call('hrExport'); } catch (e) { toast(errMsg(e), 'err'); return false; }

  const users = d.users.filter(u => (!emp || u.id === emp) && (!dept || u.department === dept));
  const ids = new Set(users.map(u => u.id));
  const reqs = d.requests.filter(r => ids.has(r.userId) && inRange(r, from, to)).sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
  if (!users.length && !reqs.length) { toast(t('ex_empty'), 'err'); return false; }

  const H = HDR[A.State.lang], yes = A.State.lang === 'ar' ? 'نعم' : 'Yes', no = A.State.lang === 'ar' ? 'لا' : 'No';
  const reqRow = r => [r.reqId, nm(r, 'userName'), r.department || '', t('t_' + r.type), r.startDate, r.endDate, r.startTime, r.endTime, r.mission, r.type === 'Mission' ? (r.needsExpenses ? yes : no) : '', t('st_' + r.status), r.duration, r.note, String(r.createdAt || '').slice(0, 16).replace('T', ' '), r.amount || '', r.notes || '', r.mapUrl || ''];
  const reqW = [10, 22, 14, 12, 12, 12, 9, 9, 22, 12, 14, 8, 28, 18, 10, 28, 44], attW = [12, 12, 24, 14, 12, 44];

  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: A.State.lang === 'ar' }] };
  XLSX.utils.book_append_sheet(wb, sheetFrom(H.users, users.map(u => [u.id, nm(u), u.email, t('role_' + u.role), u.department, u.manager, u.annualBalance, u.leaveUsed, u.leaveRemaining, t('st_' + u.status)]), [10, 24, 28, 14, 16, 22, 14, 10, 10, 12]), t('sheet_users'));

  const agg = {};
  reqs.filter(r => r.type === 'Permission' && r.status === 'Approved').forEach(r => { const k = ym(r.startDate) + '|' + r.userId; agg[k] = (agg[k] || 0) + r.duration; });
  const permRows = Object.keys(agg).sort().map(k => { const [m, uid] = k.split('|'), u = d.users.find(x => x.id === uid), used = A.r2(agg[k]); return [uid, u ? nm(u) : uid, m, used, A.r2(Math.max(0, A.CFG.PERMISSION_HOURS - used))]; });
  XLSX.utils.book_append_sheet(wb, sheetFrom(H.perms, permRows, [12, 24, 10, 18, 18]), t('sheet_perms'));

  const att = attendanceRows(reqs, from, to);
  if (split) {
    groupByMonth(reqs, r => ym(r.startDate)).forEach(([m, rows]) => XLSX.utils.book_append_sheet(wb, sheetFrom(H.reqs, rows.map(reqRow), reqW), `${t('sheet_reqs')} ${m}`));
    groupByMonth(att, r => ym(r[0])).forEach(([m, rows]) => XLSX.utils.book_append_sheet(wb, sheetFrom(H.att, rows, attW), `${t('sheet_att')} ${m}`));
  } else {
    XLSX.utils.book_append_sheet(wb, sheetFrom(H.reqs, reqs.map(reqRow), reqW), t('sheet_reqs'));
    XLSX.utils.book_append_sheet(wb, sheetFrom(H.att, att, attW), t('sheet_att'));
  }
  const who = emp || (dept ? dept.replace(/[^\w]+/g, '_') : 'All');
  XLSX.writeFile(wb, `${A.Brand.slug()}-HR-${who}-${from || to ? (from || 'start') + '_' + (to || 'now') : 'AllData'}.xlsx`);
  toast(t('export_done'));
}

/* ---------- import employees from Excel / CSV (the downloadable form or the fingerprint file) ---------- */
async function downloadTemplate() {
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  const ar = A.State.lang === 'ar';
  const H = [t('col_code'), t('col_name'), t('col_title'), t('col_dept'), t('imp_col_email'), t('col_salary'), t('imp_col_balance'), t('imp_col_shift'), t('imp_col_manager'), t('imp_col_role')];
  const sh = data && data.shifts[0] ? data.shifts[0].name : '';
  const mgrName = ar ? 'أحمد حسن' : 'Ahmed Hassan';                       // code column left empty on purpose: 0001, 0002... are generated
  const rows = [['', mgrName, ar ? 'محاسب' : 'Accountant', ar ? 'المالية' : 'Finance', 'ahmed@company.com', 9000, 21, sh, '', ar ? 'مدير' : 'Manager'],
                ['', ar ? 'سارة علي' : 'Sara Ali', ar ? 'مسؤول مبيعات' : 'Sales Executive', ar ? 'المبيعات' : 'Sales', '', 7000, 21, sh, mgrName, ar ? 'موظف' : 'Employee']];
  const ws = XLSX.utils.aoa_to_sheet([H, ...rows]); ws['!cols'] = [10, 24, 20, 16, 26, 10, 14, 16, 22, 26].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new(); wb.Workbook = { Views: [{ RTL: ar }] };
  XLSX.utils.book_append_sheet(wb, ws, t('imp_sheet'));
  XLSX.writeFile(wb, A.Brand.slug() + '-employees-form.xlsx');
}

async function openImport() {
  if (!PR) { toast(t('err_NETWORK'), 'err'); return; }
  try { await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  let book = null, aoa = null, hdrRow = 0, rows = [];
  const FIELDS = [['code', 'f_col_code'], ['name', 'f_col_name_req'], ['jobTitle', 'f_col_title'], ['department', 'f_col_dept'], ['email', 'f_col_email'], ['salary', 'f_col_salary'],
                  ['annualBalance', 'f_col_balance'], ['shift', 'f_col_shift'], ['manager', 'f_col_manager'], ['accountRole', 'f_col_role']];
  const m = A.modal({
    title: t('imp_title'),
    body: `<p>${esc(t('imp_hint'))}</p>
      <button class="btn btn-soft btn-xs" id="tplBtn" type="button">${icon('download', 14)}${esc(t('btn_dl_template'))}</button>
      <div class="field" style="margin-top:14px"><label for="imFile">${esc(t('f_file'))}</label><input class="input" id="imFile" type="file" accept=".xlsx,.xls,.csv" style="height:auto;padding:10px"></div>
      <div id="imSheetWrap" class="field" hidden><label for="imSheet">${esc(t('up_sheet'))}</label><select class="input" id="imSheet"></select></div>
      <div id="imMap" hidden></div>
      <div class="field" id="imModeWrap" hidden><label for="imMode">${esc(t('f_imp_mode'))}</label><select class="input" id="imMode"><option value="skip">${esc(t('imp_skip'))}</option><option value="update">${esc(t('imp_update'))}</option></select></div>
      <div id="imInfo" class="note"></div><div class="pre" id="imPre" hidden></div><div class="progress" id="imProg" hidden><i></i></div>`,
    actions: [{ label: t('btn_no'), cls: 'btn-soft' }, { label: t('btn_import'), cls: 'btn-gold', onClick: ov => doImport(ov) }]
  });
  m.el.querySelector('.modal').classList.add('wide');
  const ov = m.el;
  $('#tplBtn', ov).addEventListener('click', downloadTemplate);

  function readSheet(name) {
    aoa = XLSX.utils.sheet_to_json(book.Sheets[name], { header: 1, raw: true, defval: '' });
    hdrRow = PR.findHeaderRow(aoa);
    const headers = (aoa[hdrRow] || []).map(String), det = PR.detectUserColumns(headers);
    $('#imMap', ov).innerHTML = `<div class="map-grid">${FIELDS.map(([f, lab]) => `<div class="field"><label for="im_${f}">${esc(t(lab))}</label><select class="input" id="im_${f}">${opt(-1, t('up_none'), det[f] < 0)}${headers.map((h, i) => opt(i, String(h || `#${i + 1}`), i === det[f])).join('')}</select></div>`).join('')}</div>`;
    $('#imMap', ov).hidden = false; $('#imModeWrap', ov).hidden = false;
    $$('#imMap select', ov).forEach(el => el.addEventListener('change', recalc));
    recalc();
  }
  function currentMap() { const mp = {}; FIELDS.forEach(([f]) => { mp[f] = Number($('#im_' + f, ov).value); }); return mp; }
  function recalc() {
    const mp = currentMap(), pre = $('#imPre', ov);
    if (mp.name < 0 && mp.code < 0) { rows = []; $('#imInfo', ov).textContent = t('err_imp_cols'); pre.hidden = true; return; }
    rows = PR.buildUserRows(aoa, hdrRow, mp);
    $('#imInfo', ov).textContent = t('imp_rows_found', { n: rows.length, t: Math.max(0, aoa.length - hdrRow - 1) });
    pre.hidden = !rows.length;
    pre.innerHTML = `<table><thead><tr><th>${esc(t('col_code'))}</th><th>${esc(t('col_name'))}</th><th>${esc(t('col_title'))}</th><th>${esc(t('col_dept'))}</th><th>${esc(t('col_salary'))}</th></tr></thead><tbody>${rows.slice(0, 6).map(r => `<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.jobTitle)}</td><td>${esc(r.department)}</td><td>${esc(r.salary)}</td></tr>`).join('')}</tbody></table>`;
  }
  $('#imFile', ov).addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      book = XLSX.read(await f.arrayBuffer(), { type: 'array' });
      const names = book.SheetNames;
      $('#imSheet', ov).innerHTML = names.map((n, i) => opt(n, n, i === 0)).join('');
      $('#imSheetWrap', ov).hidden = names.length < 2;
      $('#imSheet', ov).onchange = ev => readSheet(ev.target.value);
      readSheet(names[0]);
    } catch (ex) { $('#imInfo', ov).textContent = t('err_up_file'); }
  });

  async function doImport(box) {
    if (!rows.length) { toast(t('err_imp_cols'), 'err'); return false; }
    const prog = $('#imProg', box), bar = $('i', prog), mode = $('#imMode', box).value; prog.hidden = false;
    const reserved = rows.map(r => r.code).filter(Boolean);                  // codes typed in the file are never given to somebody else
    const tot = { created: [], updated: 0, skipped: 0, warnings: [], newDepts: [], newTitles: [] };
    try {
      for (let i = 0; i < rows.length; i += 40) {
        const d = await call('hrImportUsers', { rows: rows.slice(i, i + 40), mode, noOverview: true, reserved });
        tot.created = tot.created.concat(d.created); tot.updated += d.updated; tot.skipped += d.skipped;
        tot.warnings = tot.warnings.concat(d.warnings); tot.newDepts = tot.newDepts.concat(d.newDepts); tot.newTitles = tot.newTitles.concat(d.newTitles);
        bar.style.width = Math.min(100, Math.round((i + 40) / rows.length * 100)) + '%';
      }
    } catch (ex) { toast(errMsg(ex), 'err'); prog.hidden = true; if (tot.created.length) { A.showImportResult(tot); load(); } return false; }
    A.showImportResult(tot);
    load();
  }
}

/* ---------- boot ---------- */
A.boot({
  page: 'hr',
  roles: ['HR'],
  onReady(u) {
    me = u;
    initAddUser(); initDepts(); initTitles();
    $('#exportBtn').addEventListener('click', () => { if (data) openExport(); });
    $('#importBtn').addEventListener('click', () => { if (data) openImport(); });
    $('#uBody').addEventListener('click', onUserClick);
    $('#uBody').addEventListener('change', e => {              // one tick = one Set update + the counter. The list is not rebuilt.
      const c = e.target.closest('[data-sel]'); if (!c) return;
      if (c.checked) selected.add(c.dataset.sel); else selected.delete(c.dataset.sel);
      renderBulk(visibleUsers().slice(0, uShown), visibleUsers().length);
    });
    $('#selAll').addEventListener('change', e => {
      const rows = visibleUsers().filter(u => u.id !== me.id);
      selected.clear(); if (e.target.checked) rows.forEach(u => selected.add(u.id));
      $$('#uBody .rowchk').forEach(c => { if (!c.disabled) c.checked = e.target.checked; });   // flip the boxes in place, no redraw (the signed-in user's own row is disabled)
      renderBulk(visibleUsers().slice(0, uShown), visibleUsers().length);
    });
    $('#bulkBar').addEventListener('click', e => { const b = e.target.closest('[data-bulk]'); if (b) bulkAction(b.dataset.bulk); });
    $('#rBody').addEventListener('click', onReqClick);
    $('#uQ').addEventListener('input', e => { uf.q = e.target.value; resetUsers(); });
    $('#uDept').addEventListener('change', e => { uf.dept = e.target.value; resetUsers(); });
    $('#uRole').addEventListener('change', e => { uf.role = e.target.value; resetUsers(); });
    // Every scroller on the page, not just the window: the event is captured at the document, so a scroll
    // inside any container counts too, and the sentinel is measured against the viewport either way.
    document.addEventListener('scroll', () => {
      const el = document.getElementById('uMore');
      if (el && el.getBoundingClientRect().top < (window.innerHeight || 0) + 240) growUsers();
    }, { passive: true, capture: true });
    $('#rEmp').addEventListener('change', e => { rf.emp = e.target.value; renderRequests(); });
    $('#rDept').addEventListener('change', e => { rf.dept = e.target.value; renderRequests(); });
    $('#rStat').addEventListener('change', e => { rf.status = e.target.value; renderRequests(); });
    A.onLang(renderAll);
    A.watch(load);
    load();
  }
});
})();
