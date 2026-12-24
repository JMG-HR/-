/* JMG HR Portal — attview.js
   Shared read-only rendering of one employee's payroll month (My attendance & pay, Team data, HR attendance page, Finance). */
(function () {
'use strict';
const A = window.App, PR = window.Payroll;
const { esc, t, fmtNum, fmtDur } = A;
const money = n => Number(n).toLocaleString(A.locale(), { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const shiftOf = d => (d.shifts || []).find(s => s.id === d.user.shiftId) || (d.shifts || [])[0] || null;
function punchMap(list) { const m = {}; (list || []).forEach(r => { m[r.date] = r.times ? r.times.split(',') : []; }); return m; }
function manualMap(list) { const m = {}; (list || []).forEach(r => { if (r && r.date) m[r.date] = r; }); return m; }   // the days HR typed in by hand
const holName = h => (A.State.lang === 'ar' ? h.name : (h.nameEn || h.name));

// data = payload of myAttendance / teamMember.  showOvertime = false for the employee himself (overtime is never shown to him)
function compute(data, opts) {
  const o = Object.assign({ showOvertime: true }, opts || {});
  const hols = (data.holidays || []).map(h => ({ date: h.date, name: holName(h) }));
  return PR.computeMonth({ user: data.user, month: data.month, punches: punchMap(data.punches), manual: manualMap(data.manual), requests: data.requests, advances: data.advances,
    shift: shiftOf(data), payroll: data.payroll, holidays: hols, permCover: (data.permCover || {})[PR.codeKey((data.user || {}).id)] || {}, weekend: Array.isArray(data.restDays) ? data.restDays : A.restDays(data.deptRest, (data.user || {}).department), today: A.isoDate(new Date()), opts: o });
}
function summaryHTML(S) {
  const c = t('cur');
  const cards = [
    ['sum_salary', `${money(S.salary)} ${c}`, ''], ['sum_rate', `${money(S.rate)} ${c}`, ''], ['sum_present', fmtNum(S.present), 'ok'], ['sum_absent', fmtNum(S.absent), S.absent ? 'bad' : ''],
    ['sum_holidays', fmtNum(S.holidays), ''], ['sum_leave', fmtNum(S.leaveDays), ''], ['sum_late', `${fmtNum(S.late)} (${fmtNum(S.lateDays)} ${t('u_days')})`, S.late ? 'bad' : ''], ['sum_late_dur', fmtDur(S.lateMin), S.lateMin ? 'bad' : ''],
    ['sum_ded', `${money(S.deductAmount)} ${c}`, S.deductAmount ? 'bad' : ''],
    ...(S.forgot ? [['sum_forgot', `${fmtNum(S.forgot)} (${fmtNum(S.forgotDays)} ${t('u_days')}) - ${money(S.forgotAmount)} ${c}`, 'bad']] : []),
    ['sum_adv', `${money(S.advanceDed)} ${c}`, S.advanceDed ? 'bad' : ''],
    ['sum_adv_left', `${money(S.advanceLeft)} ${c}`, ''], ['sum_transport', `${money(S.transport)} ${c}`, S.transport ? 'ok' : '']
  ];
  if (S.showOvertime) cards.push(['sum_ot', `${fmtDur(S.overtimeMin)} - ${money(S.overtimeEff)} ${c}`, S.overtimeMin ? 'ok' : '']);
  if (S.adjCount) cards.push(['sum_adj', `${S.adjTotal < 0 ? '-' : '+'}${money(Math.abs(S.adjTotal))} ${c}`, S.adjTotal < 0 ? 'bad' : 'ok']);
  cards.push(['sum_net', `${money(S.net)} ${c}`, 'ok']);
  return cards.map(([k, v, cl]) => `<div class="stat ${cl}" data-k="${esc(k)}"><span>${esc(t(k))}</span><b>${esc(v)}</b></div>`).join('');
}
function rowsHTML(rows, showOT, editable, lockedReason) {
  return rows.map((r, i) => {
    const day = new Date(r.date + 'T12:00:00').toLocaleDateString(A.locale(), { weekday: 'long' });
    const tag = r.cleared
      ? `<span class="badge hr" title="${esc(t('clear_by', { who: r.clearByName || r.clearBy || '-', at: String(r.clearAt || '').slice(0, 16).replace('T', ' ') }) + (r.clearNote ? ' - ' + r.clearNote : ''))}">${esc(t('clear_badge'))}</span>`
      : r.manual ? `<span class="badge manual" title="${esc(r.note || '')}">${esc(t('att_manual'))}</span>` : '';
    const btn = editable ? `<button type="button" class="btn btn-soft btn-xs" data-day="${esc(r.date)}">${A.icon('edit', 13)}${esc(t('att_edit'))}</button>`
      : (lockedReason ? `<span class="badge locked" title="${esc(lockedReason)}">${esc(t('att_locked'))}</span>` : '');
    /* HR can wipe one day's lateness (and its forgotten-punch penalty) without touching the punch data */
    const canClear = r.late > 0 || r.autoOut || r.pen > 0;
    const clrBtn = !editable ? ''
      : (r.cleared
        ? `<button type="button" class="btn btn-soft btn-xs" data-clear="${esc(r.date)}" data-on="0">${A.icon('check', 13)}${esc(t('clear_undo'))}</button>`
        : `<button type="button" class="btn btn-soft btn-xs" data-clear="${esc(r.date)}" data-on="1"${canClear ? '' : ' disabled title="' + esc(t('clear_none')) + '"'}>${A.icon('clock', 13)}${esc(t('clear_btn'))}</button>`);
    return `<tr data-date="${esc(r.date)}" class="${r.manual ? 'is-manual' : ''}${r.cleared ? ' is-cleared' : ''}" style="--i:${Math.min(i, 14)}"><td class="num">${esc(r.date)}</td><td>${esc(day)}</td><td class="num">${esc(r.first ? A.fmtTime(r.first) : '-')}</td><td class="num">${esc(r.last ? A.fmtTime(r.last) : '-')}${r.autoOut ? ` <span class="badge" title="${esc(t('att_auto_out_tip') + (r.pen ? ' - ' + t('att_pen_badge', { n: fmtNum(r.pen) }) : ''))}">${esc(t('att_auto_out'))}</span>${r.pen ? `<span class="sm" style="color:var(--bad)">${esc(t('att_pen_badge', { n: fmtNum(r.pen) }))}</span>` : ''}` : ''}</td>
      <td class="times">${esc(r.times.map(x => A.fmtTime(x)).join('  '))}</td><td class="num">${r.late ? fmtDur(r.late) : '-'}${r.permCover ? ` <span class="badge ok" title="${esc(t('att_perm_badge_tip'))}">${esc(t('att_perm_badge', { n: r.permCover }))}</span>` : ''}</td>
      <td><span class="badge d-${esc(r.status)}">${esc(t('d_' + r.status))}</span>${r.info && r.info !== 'beyond' ? `<span class="sm">${esc(r.info)}</span>` : ''}${tag}</td>
      ${showOT ? `<td class="num">${r.ot ? fmtDur(r.ot) : '-'}</td>` : ''}<td class="num">${r.ded ? fmtNum(r.ded) : '-'}</td><td class="num">${r.amount ? money(r.amount) : '-'}</td><td class="num cells-act">${clrBtn}${btn}</td></tr>`;
  }).join('');
}
function missionsHTML(requests) {
  const ms = (requests || []).filter(r => r.type === 'Mission').sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  if (!ms.length) return `<tr data-k="none"><td colspan="5"><div class="empty">-</div></td></tr>`;
  return ms.map(r => `<tr data-req="${esc(r.reqId || r.startDate)}"><td class="num">${esc(r.startDate)}</td><td>${esc(r.mission)}</td><td>${r.amount > 0 ? esc(money(r.amount)) + ' ' + esc(t('cur')) : '-'}</td><td>${esc(r.notes || '-')}</td>
    <td>${/^https:\/\/www\.google\.com\/maps/.test(r.mapUrl || '') ? `<a class="maplink" href="${esc(r.mapUrl)}" target="_blank" rel="noopener">${A.icon('pin', 13)}${esc(t('view_location'))}</a>` : '-'}</td></tr>`).join('');
}
const dayHeader = showOT => `<th>${esc(t('th_date'))}</th><th>${esc(t('th_day'))}</th><th>${esc(t('th_in'))}</th><th>${esc(t('th_out'))}</th><th>${esc(t('th_punches'))}</th><th>${esc(t('th_late'))}</th><th>${esc(t('th_status'))}</th>${showOT ? `<th>${esc(t('th_ot'))}</th>` : ''}<th>${esc(t('th_ded_days'))}</th><th>${esc(t('th_ded_amt'))}</th>`;
const periodText = r => t('period_range', { from: r.from, to: r.to });

window.AttView = { compute, summaryHTML, rowsHTML, missionsHTML, dayHeader, shiftOf, punchMap, manualMap, money, periodText, holName };
})();
