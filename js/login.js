/* JMG HR Portal — login.js */
(function () {
'use strict';
const { $, t, call, Session, errMsg, setBusy, homeFor, boot, CFG, Brand, applyI18n, onLang } = App;

/* The sign-in screen is the first thing a company sees, so it draws the saved identity: logo if there is one,
   otherwise the company name as a wordmark, and the heading/tab title through t('login_h') which fills in the name. */
function paintIdentity() {
  const box = $('#loginLogo'); if (!box) return;
  const name = Brand.name(document.documentElement.lang === 'en' ? 'en' : 'ar');
  const logo = Brand.get().logo;
  box.innerHTML = logo
    ? `<img src="${logo}" alt="${name.replace(/"/g, '&quot;')}" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="logo-text">${name}</span>`
    : `<span class="logo-text" style="display:block">${name}</span>`;
  const tag = Brand.get().tagline;
  const tagEl = $('#tagline');
  if (tagEl) { tagEl.textContent = tag || ''; tagEl.hidden = !tag; }
  if (typeof applyI18n === 'function') applyI18n();
  if (typeof onLang === 'function') onLang(paintIdentity);
}

boot({
  page: 'login',
  onReady() {
    const form = $('#loginForm'), err = $('#err'), btn = $('#goBtn');

    form.addEventListener('submit', async e => {
      e.preventDefault();
      err.textContent = '';
      const login = $('#login').value.trim(), password = $('#password').value;
      if (!login || !password) { err.textContent = t('err_MISSING'); return; }
      setBusy(btn, true);
      try {
        const d = await call('login', { login, password });
        Session.set(d.token, d.user);
        location.replace(homeFor(d.user.role));
      } catch (ex) {
        err.textContent = errMsg(ex);
        setBusy(btn, false);
      }
    });

    paintIdentity();                                            // cached identity first, then the saved one
    if (CFG.API_URL) call('brand').then(b => { if (b) { Brand.apply(b, true); paintIdentity(); } }).catch(() => { /* offline: keep the cached look */ });
    else err.textContent = t('err_NO_API');
  }
});
})();
