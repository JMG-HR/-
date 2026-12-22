/* JMG HR Portal — archive.js
   «الأرشيف»: الموظف اللي مشي بيتأرشف، مش بيتمسح. حسابه بيتقفل، وبيختفي من كل القوايم والحضور والمرتبات
   والطلبات والداتا بيس، وبياناته وملفاته وسجل الدرايف بتاعه بيفضلوا زي ما هم. من هنا تقرأ سجله وتعدّله وترجّعه. */
(function () {
'use strict';
const A = App;
const { $, $$, esc, t, call, icon, toast, errMsg } = A;
const nm = A.nm;

let me = null, data = null;
const f = { q: '', dept: '' };
const CHECK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const opt = (v, l, sel) => `<option value="${esc(v)}"${sel ? ' selected' : ''}>${esc(l)}</option>`;
const ENUM = { gender: ['male', 'female'], religion: ['muslim', 'christian', 'other'], marital: ['single', 'married', 'divorced', 'widowed'], military: ['done', 'exempt', 'postponed', 'na'] };
const PREF = { gender: 'g_', religion: 'r_', marital: 'm_', military: 'mil_' };
const enumOpts = (k, v) => ENUM[k].map(x => opt(x, t(PREF[k] + x), x === v)).join('');
const dateTxt = v => (v ? String(v).slice(0, 10) : '');

function field(id, label, value, o) {
  o = o || {};
  return `<div class="field"><label for="${id}">${esc(label)}</label><input class="input" id="${id}" type="${o.type || 'text'}" value="${esc(value || '')}"${o.dir ? ` dir="${o.dir}"` : ''}${o.list ? ` list="${o.list}" autocomplete="off"` : ''}${o.max ? ` maxlength="${o.max}"` : ''}></div>`;
}
function selField(id, label, html) {
  return `<div class="field"><label for="${id}">${esc(label)}</label><select class="input" id="${id}">${html}</select></div>`;
}

const EQ = [['sim', 'eq_sim', 'Sim'], ['laptop', 'eq_laptop', 'Laptop'], ['pc', 'eq_pc', 'Pc']];
const eqRow = (key, lab, on, note) => `<div class="eq-row">
  <label class="check"><input type="checkbox" id="a${key}"${on ? ' checked' : ''}><span class="box">${CHECK}</span><span>${esc(t(lab))}</span></label>
  <input class="input" id="a${key}Note" maxlength="200" placeholder="${esc(t('eq_note_ph'))}" value="${esc(note || '')}">
</div>`;
function rows() {
  const q = f.q.trim().toLowerCase(), qk = q.replace(/\s+/g, '');
  const rank = c => { if (!qk) return 0; const x = String(c || '').toLowerCase().replace(/\s+/g, ''); return x === qk ? 0 : x.indexOf(qk) === 0 ? 1 : 2; };
  return (data.rows || []).filter(r => {
    if (f.dept && (r.department || '') !== f.dept) return false;
    if (!q) return true;
    return [r.name, r.nameAr, r.nameEn, r.code, r.department, r.jobTitle].some(x => String(x || '').toLowerCase().indexOf(q) > -1);
  }).sort((a, b) => rank(a.code) - rank(b.code) || String(a.name).localeCompare(String(b.name)));
}

function renderStats() {
  const all = data.rows || [];
  $('#aAll').textContent = A.fmtNum(all.length);
  $('#aDocs').textContent = A.fmtNum(all.reduce((n, r) => n + (r.docs || 0), 0));
}

const picked = new Set();                          // archived people ticked for a group restore

function renderList() {
  const list = rows(), box = $('#aList');
  Array.from(picked).forEach(c => { if (!list.some(r => r.code === c)) picked.delete(c); });
  if (!list.length) { box.innerHTML = `<section class="card reveal"><div class="empty">${esc(t(data.rows && data.rows.length ? 'archive_no_match' : 'archive_empty'))}</div></section>`; return; }
  box.innerHTML = `<section class="card reveal">
    <div class="tbl-wrap"><table class="tbl tbl-wide tbl-card">
      <thead><tr><th style="width:34px"><input type="checkbox" class="rowchk" id="aSelAll" title="${esc(t('sel_all'))}" aria-label="${esc(t('sel_all'))}"></th><th data-i18n="db_col_name">الموظف</th><th data-i18n="db_col_department">القسم</th><th data-i18n="archive_col_at">اتأرشف في</th><th data-i18n="archive_col_by">بواسطة</th><th data-i18n="db_col_docs">الملفات</th><th data-i18n="th_action">تعمل إيه</th></tr></thead>
      <tbody>${list.map((r, i) => `<tr style="--i:${Math.min(i, 10)}">
        <td><input type="checkbox" class="rowchk" data-pick="${esc(r.code)}"${picked.has(r.code) ? ' checked' : ''} aria-label="${esc(r.name || r.code)}"></td>
        <td><span class="nm">${esc(r.name || r.code)}</span><span class="sm">${esc(r.code)}${r.jobTitle ? ' - ' + esc(r.jobTitle) : ''}${r.hasAccount ? '' : ' - ' + esc(t('archive_no_account'))}</span></td>
        <td>${esc(r.department || '-')}</td>
        <td class="num">${esc(dateTxt(r.at).replace('T', ' '))}</td>
        <td>${esc(r.by || '-')}</td>
        <td>${r.docs ? `<span class="db-files">${icon('file', 14)}${esc(r.docs)}</span>` : '<span class="sm">-</span>'}</td>
        <td><div class="row-acts">
          <button class="btn btn-soft btn-xs" data-open="${esc(r.code)}" title="${esc(t('archive_open'))}" aria-label="${esc(t('archive_open'))}">${icon('edit', 14)}</button>
          <button class="btn btn-gold btn-xs" data-restore="${esc(r.code)}">${icon('play', 14)}${esc(t('btn_restore'))}</button>
        </div></td>
      </tr>`).join('')}</tbody>
    </table></div>
  </section>`;
  renderBulkRestore(list);
}

/* the bar that appears once rows are ticked: how many, and one «رجّع» that puts them all back */
function renderBulkRestore(list) {
  const bar = $('#aBulk'); if (!bar) return;
  const n = picked.size;
  bar.hidden = n === 0;
  if (!n) { bar.innerHTML = ''; return; }
  bar.innerHTML = `<b>${esc(t('bulk_selected', { n: n, total: list.length }))}</b>
    <button class="btn btn-gold btn-xs" data-bulkrestore="1">${icon('play', 14)}${esc(t('btn_bulk_restore'))}</button>
    <button class="btn btn-soft btn-xs" data-bulkclear="1">${icon('x', 14)}${esc(t('btn_clear_sel'))}</button>`;
}

function renderAll() { renderStats(); renderList(); }

/* ---------- the archived employee's own record: read it and edit it here, no restore needed ---------- */
function openRecord(code) {
  const r = (data.rows || []).filter(x => x.code === code)[0];
  if (!r) return;
  const d = r.data || {};
  const body = `<div class="form">
    <p class="hint">${esc(t('archive_record_hint', { code: r.code }))}</p>
    <div class="row2">${field('aNameAr', t('f_name_ar'), d.nameAr || r.nameAr || '')}${field('aNameEn', t('f_name_en'), d.nameEn || r.nameEn || '', { dir: 'ltr' })}</div>
    <div class="row2">${field('aTitle', t('f_jobtitle'), d.jobTitle || r.jobTitle || '', { list: 'dlTitles', max: 60 })}${field('aDept', t('f_dept'), d.department || r.department || '', { list: 'dlDepts', max: 40 })}</div>
    <div class="row2">${field('aHire', t('f_hire'), d.hireDate, { type: 'date' })}${field('aEmail', t('f_email'), d.email, { type: 'email', dir: 'ltr' })}</div>
    <div class="row2">${field('aMob', t('f_mobile'), d.mobile, { type: 'tel', dir: 'ltr' })}${field('aMob2', t('f_mobile2'), d.mobile2, { type: 'tel', dir: 'ltr' })}</div>
    <div class="row2">${field('aEmg', t('f_emergency'), d.emergency, { type: 'tel', dir: 'ltr' })}${field('aAddr', t('f_address'), d.address, { max: 240 })}</div>
    <div class="row2">${field('aAddr2', t('f_address2'), d.address2, { max: 240 })}${field('aNid', t('f_nid'), d.nationalId, { dir: 'ltr', max: 14 })}</div>
    <div class="row2">${field('aIssue', t('f_id_issue'), d.idIssue, { type: 'date' })}${field('aExpiry', t('f_id_expiry'), d.idExpiry, { type: 'date' })}</div>
    <div class="row2">${field('aBirth', t('f_birth'), d.birthDate, { type: 'date' })}${field('aQual', t('f_qual'), d.qualification, { max: 120 })}</div>
    <div class="row2">${selField('aGender', t('f_gender'), enumOpts('gender', d.gender))}${selField('aMarital', t('f_marital'), enumOpts('marital', d.marital))}</div>
    <div class="row2">${selField('aRelig', t('f_religion'), enumOpts('religion', d.religion))}${selField('aMil', t('f_military'), enumOpts('military', d.military))}</div>
    <div class="card-h" style="margin:6px 0 0"><div><h3>${esc(t('eq_sec'))}</h3><div class="sub">${esc(t('eq_hint'))}</div></div></div>
    <div class="eq-grid">
      ${eqRow('Sim', 'eq_sim', d.sim, d.simNote)}
      ${eqRow('Laptop', 'eq_laptop', d.laptop, d.laptopNote)}
      ${eqRow('Pc', 'eq_pc', d.pc, d.pcNote)}
    </div>
    <div class="field"><label for="aEqNotes">${esc(t('eq_more'))}</label><textarea class="input" id="aEqNotes" rows="2" maxlength="500">${esc(d.equipNotes || '')}</textarea></div>
    <p class="hint">${esc(t('archive_docs_line', { n: r.docs || 0 }))}</p>
  </div>`;
  const m = A.modal({
    title: (r.name || r.code) + ' - ' + r.code, body,
    actions: [
      { label: t('btn_close'), cls: 'btn-soft' },
      { label: t('btn_restore'), cls: 'btn-line', close: false, onClick: () => { m.close(); restore(r.code); } },
      { label: t('btn_save'), cls: 'btn-gold', onClick: async ov => {
        const p = {
          code: r.code,
          nameAr: $('#aNameAr', ov).value.trim(), nameEn: $('#aNameEn', ov).value.trim(),
          jobTitle: $('#aTitle', ov).value.trim(), department: $('#aDept', ov).value.trim(),
          hireDate: $('#aHire', ov).value, email: $('#aEmail', ov).value.trim(),
          mobile: $('#aMob', ov).value.trim(), mobile2: $('#aMob2', ov).value.trim(),
          emergency: $('#aEmg', ov).value.trim(), address: $('#aAddr', ov).value.trim(), address2: $('#aAddr2', ov).value.trim(),
          nationalId: $('#aNid', ov).value.trim(), idIssue: $('#aIssue', ov).value, idExpiry: $('#aExpiry', ov).value, birthDate: $('#aBirth', ov).value,
          qualification: $('#aQual', ov).value.trim(),
          gender: $('#aGender', ov).value, marital: $('#aMarital', ov).value, religion: $('#aRelig', ov).value, military: $('#aMil', ov).value,
          sim: $('#aSim', ov).checked, laptop: $('#aLaptop', ov).checked, pc: $('#aPc', ov).checked,
          simNote: $('#aSimNote', ov).value.trim(), laptopNote: $('#aLaptopNote', ov).value.trim(), pcNote: $('#aPcNote', ov).value.trim(),
          equipNotes: $('#aEqNotes', ov).value.trim()
        };
        if (!p.nameAr && !p.nameEn) { toast(t('db_need_name'), 'err'); return false; }
        if (p.nationalId && p.nationalId.replace(/\D/g, '').length !== 14) { toast(t('db_nid_bad'), 'err'); return false; }
        try {
          const out = await call('archiveSave', p);
          r.data = out.record;
          if (out.record.nameAr || out.record.nameEn) r.name = out.record.nameAr || out.record.nameEn;
          renderList(); toast(t('db_saved'));
        } catch (ex) { toast(errMsg(ex), 'err'); return false; }
      } }
    ]
  });
  m.el.querySelector('.modal').classList.add('wide');
}

async function restore(code) {
  const r = (data.rows || []).filter(x => x.code === code)[0] || { code: code, name: code };
  if (!(await A.confirmDialog(t('archive_restore_confirm', { name: r.name || r.code, code: r.code })))) return;
  try {
    await call('archiveRestore', { code: r.code });
    data.rows = data.rows.filter(x => x.code !== r.code);
    renderAll(); toast(t('toast_restored'));
  } catch (ex) { toast(errMsg(ex), 'err'); }
}

/* The archive as a sheet: what HR hands over when somebody asks who left and when. */
async function exportArchive() {
  if (!data) return;
  const list = rows();
  if (!list.length) { toast(t('arch_exp_empty'), 'err'); return; }
  let XLSX;
  try { XLSX = await A.loadXLSX(); } catch (e) { toast(errMsg(e), 'err'); return; }
  const ar = A.State.lang === 'ar';
  const H = [t('col_code'), t('col_name'), t('col_dept'), t('col_title'), t('archive_col_at'), t('archive_col_by'), t('archive_stat_files'), t('archive_col_note')];
  const body = list.map(r => [r.code, r.name || r.nameAr || r.nameEn || '', r.department || '', r.jobTitle || '', String(r.at || '').slice(0, 10), r.by || '', Number(r.docs) || 0, r.note || '']);
  const ws = XLSX.utils.aoa_to_sheet([H].concat(body));
  ws['!cols'] = [12, 26, 18, 20, 14, 20, 10, 30].map(w => ({ wch: w }));
  const wb = XLSX.utils.book_new();
  wb.Workbook = { Views: [{ RTL: ar }] };
  XLSX.utils.book_append_sheet(wb, ws, t('nav_archive'));
  XLSX.writeFile(wb, A.Brand.slug() + '-archive-' + A.isoDate(new Date()) + '.xlsx');
  toast(t('arch_exp_done', { n: list.length }));
}

async function load() {
  try {
    data = await call('archiveList', {});
    const ds = Array.from(new Set((data.rows || []).map(r => r.department).filter(Boolean))).sort(), cur = f.dept;
    $('#aDept').innerHTML = `<option value="">${esc(t('flt_all_depts'))}</option>` + ds.map(d => `<option value="${esc(d)}"${d === cur ? ' selected' : ''}>${esc(d)}</option>`).join('');
    $('#dlDepts').innerHTML = (data.departments || []).map(d => `<option value="${esc(d)}">`).join('');
    $('#dlTitles').innerHTML = (data.titles || []).map(d => `<option value="${esc(d)}">`).join('');
    renderAll();
  } catch (e) { toast(errMsg(e), 'err'); }
}

A.boot({
  page: 'archive',
  roles: ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'],
  onReady(u) {
    me = u;
    if (!u.canArchive) { location.replace('./'); return; }
    if ($('#archExp')) {
      $('#archExp').innerHTML = icon('download', 16) + '<span>' + esc(t('btn_export')) + '</span>';
      $('#archExp').addEventListener('click', exportArchive);
    }
    $('#aQ').addEventListener('input', e => { f.q = e.target.value; renderList(); });
    $('#aDept').addEventListener('change', e => { f.dept = e.target.value; renderList(); });
    $('#aList').addEventListener('change', e => {
      if (e.target && e.target.id === 'aSelAll') {                       // «حدد الكل» on the filtered list
        rows().forEach(r => { if (e.target.checked) picked.add(r.code); else picked.delete(r.code); });
        renderList();
        return;
      }
      const c = e.target.closest('[data-pick]'); if (!c) return;
      if (c.checked) picked.add(c.dataset.pick); else picked.delete(c.dataset.pick);
      renderList();
    });
    if ($('#aBulk')) $('#aBulk').addEventListener('click', async e => {
      const go = e.target.closest('[data-bulkrestore]'), cl = e.target.closest('[data-bulkclear]');
      if (cl) { picked.clear(); renderList(); return; }
      if (!go) return;
      const codes = Array.from(picked), n = codes.length;
      if (!(await A.confirmDialog(t('confirm_bulk_restore', { n: n })))) return;
      try { const d = await call('archiveBulk', { codes: codes, restore: true }); picked.clear(); toast(t('toast_bulk_restore', { n: d.done, skip: d.skipped })); load(); }
      catch (ex) { toast(errMsg(ex), 'err'); }
    });
    $('#aList').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.open) openRecord(b.dataset.open);
      else if (b.dataset.restore) restore(b.dataset.restore);
    });
    A.onLang(() => { if (data) renderAll(); });
    A.watch(load);
    load();
  }
});
})();
