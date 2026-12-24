/* JMG HR Portal — audit.js : the change log page. The rows come from the auditLog action, which checks the
   permission on the server; this file only filters and draws them. Nothing done by the machine account is
   ever written to the log, so nothing of it can appear here. */
(function () {
'use strict';
const A = window.App;
const { $, esc, t, call, toast, errMsg, fmtNum, State } = A;
const ACT = {
  ar: {
    financeExport: 'تصدير ملخص المالية', userAdd: 'إضافة موظف', userEdit: 'تغيير كود موظف', userSalary: 'تعديل مرتب',
    userRole: 'تغيير دور', userStatus: 'إيقاف / تفعيل حساب', userDelete: 'حذف موظف', passwordReset: 'تصفير كلمة سر',
    auditAccess: 'صلاحية سجل التعديلات', deptFeature: 'صلاحيات قسم', deptAdd: 'إضافة قسم', deptRename: 'تعديل قسم',
    deptDelete: 'حذف قسم', shiftSave: 'حفظ شيفت', shiftDelete: 'حذف شيفت', empDefaults: 'افتراضيات الموظفين', deviceBind: 'ربط تليفون بالبصمة', deviceUnbind: 'إلغاء ربط تليفون',
    empDbAdd: 'إضافة موظف من الداتا بيس', empDbLink: 'ربط سجل موظف بحسابه', empDbSave: 'تعديل بيانات موظف', empDbImport: 'رفع بيانات من إكسل', empDbDoc: 'رفع ملف لموظف', empDbDocDelete: 'حذف ملف موظف', empDbExport: 'تصدير تقرير الموظفين', mailRetry: 'إعادة إرسال إيميلات فاشلة'
  },
  en: {
    financeExport: 'Finance export', userAdd: 'Employee added', userEdit: 'Employee code changed', userSalary: 'Salary changed',
    userRole: 'Role changed', userStatus: 'Account frozen / active', userDelete: 'Employee deleted', passwordReset: 'Password reset',
    auditAccess: 'Audit log access', deptFeature: 'Department permissions', deptAdd: 'Department added', deptRename: 'Department renamed',
    deptDelete: 'Department deleted', shiftSave: 'Shift saved', shiftDelete: 'Shift deleted', empDefaults: 'Employee defaults', deviceBind: 'Phone bound for fingerprint', deviceUnbind: 'Phone binding removed',
    empDbAdd: 'Employee added from the database', empDbLink: 'Employee record linked to its account', empDbSave: 'Employee record edited', empDbImport: 'Records imported from Excel', empDbDoc: 'Employee file uploaded', empDbDocDelete: 'Employee file deleted', empDbExport: 'Employee report exported', mailRetry: 'Failed e-mails retried'
  }
};
let rows = [], act = '', q = '', timer = null;
const actName = a => (ACT[State.lang] || ACT.ar)[a] || a;
const when = s => { const d = String(s || ''); if (!d) return '-'; const tm = A.fmtTime(d.slice(11, 16)); return d.slice(0, 10) + (tm ? ' ' + tm : ''); };

function head() {
  $('#audHead').innerHTML = '<tr>' + ['audit_when', 'audit_action', 'audit_who', 'audit_target', 'audit_detail'].map(k => `<th>${esc(t(k))}</th>`).join('') + '</tr>';
}
function detailText(r) {
  const bits = [];
  if (r.action === 'financeExport') { if (r.from && r.to) bits.push(`${r.from} → ${r.to}`); if (r.rows) bits.push(t('audit_rows', { n: fmtNum(r.rows) })); }
  if (r.detail) bits.push(r.detail);
  if (r.department && r.action !== 'financeExport') bits.push(r.department);
  return bits.join(' • ') || '-';
}
function render() {
  $('#audCount').textContent = t('audit_count', { n: fmtNum(rows.length) });
  $('#audBody').innerHTML = rows.map(r => `<tr>
      <td class="num" dir="ltr">${esc(when(r.at))}</td>
      <td>${esc(actName(r.action))}</td>
      <td class="nm">${esc(r.name || r.userId)} <span class="hint">${esc(t('role_' + r.role))}</span></td>
      <td>${esc(r.target || '-')}</td>
      <td>${esc(detailText(r))}</td>
    </tr>`).join('') || `<tr><td colspan="5"><div class="empty">${esc(t('audit_none'))}</div></td></tr>`;
  const head = $('#audHead'); if (head) head.hidden = !rows.length;   // an empty log reads as a message, not as a broken table
  if (A.labelCards) A.labelCards();
}
async function load() {
  try {
    const d = await call('auditLog', { q: q, action: act, limit: 500 });
    rows = d.rows || [];
    const sel = $('#aAct'), cur = sel.value;
    sel.innerHTML = `<option value="">${esc(t('audit_all'))}</option>` + (d.actions || []).map(a => `<option value="${esc(a)}"${a === cur ? ' selected' : ''}>${esc(actName(a))}</option>`).join('');
    render();
  } catch (e) { toast(errMsg(e), 'err'); }
}

A.boot({
  page: 'audit',
  roles: ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'],
  onReady(u) {
    if (!u.canAudit) { A.refusePage(); return; }
    head();
    $('#aAct').addEventListener('change', e => { act = e.target.value; load(); });
    $('#aQ').addEventListener('input', e => { q = e.target.value.trim(); clearTimeout(timer); timer = setTimeout(load, 350); });
    A.onLang(() => { head(); load(); });
    load();
  }
});
})();
