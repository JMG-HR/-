/* JMG HR Portal — settings.js */
(function () {
'use strict';
const A = App;
const { $, t, call, icon, toast, errMsg, setBusy, esc } = A;

A.boot({
  page: 'settings',
  roles: ['Employee', 'TeamLead', 'SubManager', 'Manager', 'HR'],
  async onReady(user) {
    $('#icoPw').innerHTML = icon('lock', 22);
    $('#icoMail').innerHTML = icon('bell', 22);
    $('#mgrDesc').hidden = !A.isMgrRole(user.role);

    /* ----- change password ----- */
    $('#pwForm').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#pErr'), btn = $('#pBtn'); err.textContent = '';
      const cur = $('#pCur').value, nw = $('#pNew').value, conf = $('#pConf').value;
      if (!cur || !nw || !conf) { err.textContent = t('err_MISSING'); return; }
      if (nw.length < 8) { err.textContent = t('err_WEAK_PASSWORD'); return; }
      if (nw !== conf) { err.textContent = t('pw_mismatch'); return; }
      setBusy(btn, true);
      try {
        await call('changePassword', { current: cur, next: nw });
        $('#pwForm').reset(); refreshDirty();
        toast(t('toast_pw'));
      } catch (ex) { err.textContent = errMsg(ex); }
      setBusy(btn, false);
    });

    /* ----- unsaved-changes reminder (email / alerts / password) ----- */
    const saved = { email: '', optIn: false };
    const isDirty = () => $('#mAddr').value.trim() !== saved.email || $('#mOn').checked !== saved.optIn || !!($('#pCur').value || $('#pNew').value || $('#pConf').value);
    const bar = $('#dirtyBar');
    const refreshDirty = () => { const d = isDirty(); bar.hidden = !d; if (d) bar.innerHTML = icon('bell', 18) + '<span>' + t('dirty_msg').replace(/</g, '&lt;') + '</span>'; };
    ['#mAddr', '#mOn', '#pCur', '#pNew', '#pConf'].forEach(sel => { $(sel).addEventListener('input', refreshDirty); $(sel).addEventListener('change', refreshDirty); });
    window.addEventListener('beforeunload', e => { if (isDirty()) { e.preventDefault(); e.returnValue = ''; } });
    A.onLang(refreshDirty);

    /* ----- fingerprint bridge pairing (HR only) ----- */
    if (user.canFingerprint || user.role === 'HR') {
      const fpCard = $('#fpCard');
      if (fpCard) {
        fpCard.hidden = false;
        if ($('#icoFp')) $('#icoFp').innerHTML = icon('key', 22);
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
      }
    }

    /* ----- defaults for a new employee (HR only) ----- */
    if (user.role === 'HR') {
      const card = $('#defCard');
      if (card) {
        card.hidden = false;
        if ($('#icoDef')) $('#icoDef').innerHTML = icon('sliders', 22);
        const err = $('#defErr'), btn = $('#defBtn');
        const paint = d => {
          $('#defBal').value = d.defaults.annualBalance;
          $('#defShift').innerHTML = d.shifts.map(s => `<option value="${esc(s.id)}"${s.id === d.defaults.shiftId ? ' selected' : ''}>${esc(s.name)} (${esc(A.fmtTime(s.start))} - ${esc(A.fmtTime(s.end))})</option>`).join('');
          $('#defPerm').value = d.permHours;
        };
        try { paint(await call('hrDefaults')); } catch (ex) { toast(errMsg(ex), 'err'); }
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
    }

    /* ----- letters: the language each letter is issued in ----- */
    if (user.role === 'HR') {
      const lc = $('#letCard');
      if (lc) {
        lc.hidden = false;
        if ($('#icoLet')) $('#icoLet').innerHTML = icon('file', 22);
        const lerr = $('#letErr'), lbtn = $('#letBtn');
        const paintL = L => { $('#letRes').value = L.Resignation; $('#letAcc').value = L.Acceptance; $('#letHr').value = L.HrLetter; };
        try { paintL(await call('letterLang')); } catch (ex) { toast(errMsg(ex), 'err'); }
        $('#letForm').addEventListener('submit', async e => {
          e.preventDefault(); lerr.textContent = '';
          setBusy(lbtn, true);
          try {
            paintL(await call('letterLangSave', { Resignation: $('#letRes').value, Acceptance: $('#letAcc').value, HrLetter: $('#letHr').value }));
            toast(t('toast_let_lang'));
          } catch (ex) { lerr.textContent = errMsg(ex); }
          setBusy(lbtn, false);
        });
      }
    }

    /* ----- email opt-in ----- */
    try {
      const me = await call('me');
      $('#mAddr').value = me.email || ''; $('#mOn').checked = !!me.emailOptIn;
      saved.email = (me.email || '').trim(); saved.optIn = !!me.emailOptIn;
    } catch (ex) { toast(errMsg(ex), 'err'); }

    $('#testBtn').addEventListener('click', async e => {
      if (!saved.email) { toast(t('test_need_email'), 'err'); return; }
      const btn = e.currentTarget; setBusy(btn, true);
      try {
        const r = await call('sendTestMail');
        if (r.ok) toast(t('toast_test_ok', { email: r.email })); else toast(t('test_fail', { err: r.error }), 'err');
      } catch (ex) { toast(errMsg(ex), 'err'); }
      setBusy(btn, false);
    });

    $('#mailForm').addEventListener('submit', async e => {
      e.preventDefault();
      const err = $('#mErr'), btn = $('#mBtn'); err.textContent = '';
      const email = $('#mAddr').value.trim(), optIn = $('#mOn').checked;
      if (optIn && !email) { err.textContent = t('err_BAD_EMAIL'); return; }
      setBusy(btn, true);
      try {
        const u = await call('saveEmail', { email, optIn });
        A.Session.patch({ email: u.email, emailOptIn: u.emailOptIn });
        $('#mOn').checked = !!u.emailOptIn; saved.email = (u.email || '').trim(); saved.optIn = !!u.emailOptIn; refreshDirty();
        toast(t('toast_mail'));
      } catch (ex) { err.textContent = errMsg(ex); }
      setBusy(btn, false);
    });
  }
});
})();
