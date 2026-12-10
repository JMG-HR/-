/* JMG HR Portal — brandadmin.js : company identity (name, logo, colours). Hidden owner account only. */
(function () {
'use strict';
const A = window.App, B = window.Brand;
const { $, $$, esc, t, call, icon, toast, errMsg, setBusy } = A;
const PRESETS = [['#E8B754', '#0E0C09'], ['#4FA3FF', '#0A1020'], ['#3DD6A0', '#07140F'], ['#B28CFF', '#120C1F'], ['#FF6B6B', '#160A0A'], ['#E58F5B', '#140D09'], ['#2EC4B6', '#071417'], ['#FF7EB6', '#1A0B14']];
let saved = null, draft = null;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const norm = b => ({ name: b.name || '', nameAr: b.nameAr || '', tagline: b.tagline || '', primary: (b.primary || '').toUpperCase(), base: (b.base || '').toUpperCase(),
  heroFrom: (b.heroFrom || '').toUpperCase(), heroMid: (b.heroMid || '').toUpperCase(), heroTo: (b.heroTo || '').toUpperCase(), logo: b.logo || '', logoOnLight: b.logoOnLight || '', logoOnDark: b.logoOnDark || '', logoUrl: b.logoUrl || '', logoUrlOnLight: b.logoUrlOnLight || '', logoOnWhite: b.logoOnWhite !== false, logoOnDarkOK: b.logoOnDarkOK !== false });

function readForm() {
  const g = (id, auto) => (auto && $('#' + auto).checked ? '' : $('#' + id).value.toUpperCase());
  return { name: $('#bName').value.trim(), nameAr: $('#bNameAr').value.trim(), tagline: $('#bTag').value.trim(), logoUrl: $('#bLogoUrl').value.trim(), logoUrlOnLight: (($('#bLogoUrlLight') || {}).value || '').trim(), logo: draft.logo, logoOnLight: draft.logoOnLight || '', logoOnDark: draft.logoOnDark || '', logoOnWhite: draft.logoOnWhite !== false, logoOnDarkOK: draft.logoOnDarkOK !== false,
    primary: $('#tPrimary').value.trim().toUpperCase(), base: $('#tBase').value.trim().toUpperCase(), heroFrom: g('cFrom', 'aFrom'), heroMid: g('cMid', 'aMid'), heroTo: g('cTo', 'aTo') };
}
function fillForm(b) {
  $('#bName').value = b.name; $('#bNameAr').value = b.nameAr; $('#bTag').value = b.tagline; $('#bLogoUrl').value = b.logoUrl; if ($('#bLogoUrlLight')) $('#bLogoUrlLight').value = b.logoUrlOnLight || '';
  $('#tPrimary').value = b.primary; $('#cPrimary').value = b.primary.toLowerCase(); $('#tBase').value = b.base; $('#cBase').value = b.base.toLowerCase();
  const pal = B.palette(b);
  [['From', 'heroFrom', '--hero-0'], ['Mid', 'heroMid', '--hero-2'], ['To', 'heroTo', '--hero-4']].forEach(([k, f, v]) => { $('#a' + k).checked = !b[f]; $('#c' + k).value = (b[f] || pal[v]).toLowerCase(); });
  paintLogo();
}
/* Measure the artwork once, at upload: how bright its visible pixels are, and whether it fills its own box.
   A white logo disappears on the white e-mail; a near-black one disappears on the dark portal. We never let a
   surface draw an empty header: the verdict travels with the identity and each surface falls back to the name. */
function measureLogo(src) {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => {
      const n = 64, c = document.createElement('canvas'); c.width = c.height = n;
      const x = c.getContext('2d'); x.clearRect(0, 0, n, n); x.drawImage(img, 0, 0, n, n);
      const d = x.getImageData(0, 0, n, n).data;
      let sum = 0, opaque = 0;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 32) continue;
        opaque++;
        sum += (0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]) / 255;
      }
      if (!opaque) return resolve({ logoOnWhite: true, logoOnDark: true, empty: true });
      const fill = opaque / (n * n), mean = sum / opaque;
      if (fill > 0.9) return resolve({ logoOnWhite: true, logoOnDark: true, filled: true });
      resolve({ logoOnWhite: mean < 0.78, logoOnDark: mean > 0.22, mean: Math.round(mean * 100) / 100 });
    };
    img.onerror = () => resolve({ logoOnWhite: true, logoOnDark: true });
    img.src = src;
  });
}
function paintLogoWarn() {
  const el = $('#logoWarn'); if (!el) return;
  const msgs = [];
  if (draft.logoOnLight && draft.logoOnWhite === false) msgs.push(t('logo_fails_white'));
  if (draft.logoOnDark && draft.logoOnDarkOK === false) msgs.push(t('logo_fails_dark'));
  el.textContent = msgs.join(' ');
}
function paintLogo() {
  const name = esc(draft.name || B.get().name);
  [['prevLight', draft.logoOnLight || draft.logo], ['prevDark', draft.logoOnDark || draft.logo], ['prevOne', draft.logo]].forEach(([id, src]) => {
    const el = $('#' + id); if (!el) return;
    el.innerHTML = src ? `<img src="${esc(src)}" alt="">` : `<span class="logo-text" style="display:block">${name}</span>`;
  });
  $('#delLight').disabled = !draft.logoOnLight; $('#delDark').disabled = !draft.logoOnDark; $('#delOne').disabled = !draft.logo;
  paintLogoWarn();
}
// every change is shown on the page itself immediately; nothing is saved until the button is pressed
function live() {
  draft = Object.assign(draft, readForm());
  const ok = v => !v || B.valid(v);
  if (!ok(draft.primary) || !ok(draft.base) || !ok(draft.heroFrom) || !ok(draft.heroMid) || !ok(draft.heroTo)) return;
  B.apply(Object.assign({}, draft, { primary: draft.primary || B.DEF.primary, base: draft.base || B.DEF.base }));
  $('#bpName').textContent = draft.name || B.DEF.name;
  const pal = B.palette(draft);
  [['From', '--hero-0', 'heroFrom'], ['Mid', '--hero-2', 'heroMid'], ['To', '--hero-4', 'heroTo']].forEach(([k, v, f]) => { if ($('#a' + k).checked) $('#c' + k).value = pal[v].toLowerCase(); });
  paintLogo(); dirty();
}
function dirty() {
  const d = !same(norm(readForm()), norm(saved)), bar = $('#dirtyBar'); bar.hidden = !d;
  if (d) bar.innerHTML = icon('bell', 18) + '<span>' + esc(t('dirty_msg')) + '</span>';
}

// small images are kept as they are; big ones are scaled down (the logo is stored on the sheet, so it has to stay light)
function fileToLogo(file) {
  return new Promise((resolve, reject) => {
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { reject('type'); return; }
    const fr = new FileReader();
    fr.onerror = () => reject('type');
    fr.onload = () => {
      const url = String(fr.result);
      if (file.type === 'image/svg+xml' || file.size < 120000) { url.length <= 260000 ? resolve(url) : reject('big'); return; }
      const img = new Image();
      img.onerror = () => reject('type');
      img.onload = () => {
        let w = Math.min(640, img.width), h = Math.round(img.height * w / img.width);
        if (h > 220) { h = 220; w = Math.round(img.width * h / img.height); }
        for (let i = 0; i < 4; i++) {
          const cv = document.createElement('canvas'); cv.width = w; cv.height = h; cv.getContext('2d').drawImage(img, 0, 0, w, h);
          const out = cv.toDataURL('image/png');
          if (out.length <= 260000) { resolve(out); return; }
          w = Math.round(w * 0.75); h = Math.round(h * 0.75);
        }
        reject('big');
      };
      img.src = url;
    };
    fr.readAsDataURL(file);
  });
}

async function save() {
  const err = $('#bErr'), btn = $('#bSave'); err.textContent = '';
  const f = readForm();
  if (!f.name) { err.textContent = t('err_MISSING'); return; }
  setBusy(btn, true);
  try {
    const r = await call('brandSave', f);
    saved = norm(r); draft = Object.assign({}, saved); B.apply(r, true); A.paintBrand(); fillForm(saved); dirty();
    toast(t('toast_brand_saved'));
  } catch (ex) { err.textContent = errMsg(ex); }
  setBusy(btn, false);
}
async function reset() {
  if (!(await A.confirmDialog(t('confirm_reset_brand'), { danger: true }))) return;
  try { const r = await call('brandSave', { reset: true }); saved = norm(r); draft = Object.assign({}, saved); B.apply(r, true); A.paintBrand(); fillForm(saved); dirty(); toast(t('toast_brand_saved')); } catch (ex) { toast(errMsg(ex), 'err'); }
}

A.boot({
  page: 'brand',
  roles: ['HR'],
  async onReady(u) {
    if (!u.owner) { toast(t('brand_owner_only'), 'err'); location.replace('./'); return; }
    ['Light', 'Dark', 'One'].forEach(k => {
      $('#btn' + k).innerHTML = icon('plus', 14) + esc(t('btn_upload_logo'));
      $('#del' + k).innerHTML = icon('trash', 14) + esc(t('btn_remove_logo'));
    });
    $('#presets').innerHTML = PRESETS.map(([p, b], i) => `<button type="button" class="swatch" data-i="${i}" style="--p:${p};--b:${b}" aria-label="${esc(p)}"></button>`).join('');
    try { saved = norm(await call('brand')); } catch (ex) { saved = norm(B.get()); }
    draft = Object.assign({}, saved); fillForm(saved);
    ['#bName', '#bNameAr', '#bTag', '#bLogoUrl'].forEach(s => $(s).addEventListener('input', live));
    $('#tPrimary').addEventListener('input', () => { if (B.valid($('#tPrimary').value)) $('#cPrimary').value = $('#tPrimary').value.toLowerCase(); live(); });
    $('#tBase').addEventListener('input', () => { if (B.valid($('#tBase').value)) $('#cBase').value = $('#tBase').value.toLowerCase(); live(); });
    $('#cPrimary').addEventListener('input', () => { $('#tPrimary').value = $('#cPrimary').value.toUpperCase(); live(); });
    $('#cBase').addEventListener('input', () => { $('#tBase').value = $('#cBase').value.toUpperCase(); live(); });
    [['From', 'cFrom'], ['Mid', 'cMid'], ['To', 'cTo']].forEach(([k, c]) => { $('#' + c).addEventListener('input', () => { $('#a' + k).checked = false; live(); }); $('#a' + k).addEventListener('change', live); });
    $('#presets').addEventListener('click', e => { const b = e.target.closest('.swatch'); if (!b) return; const [p, base] = PRESETS[+b.dataset.i]; $('#tPrimary').value = p; $('#cPrimary').value = p.toLowerCase(); $('#tBase').value = base; $('#cBase').value = base.toLowerCase(); ['aFrom', 'aMid', 'aTo'].forEach(id => { $('#' + id).checked = true; }); live(); });
    const FIELDS = { Light: 'logoOnLight', Dark: 'logoOnDark', One: 'logo' };
    Object.keys(FIELDS).forEach(k => {
      $('#btn' + k).addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); $('#file' + k).click(); } });
      $('#del' + k).addEventListener('click', () => {
        draft[FIELDS[k]] = '';
        if (k !== 'Dark') draft.logoOnWhite = true;
        if (k !== 'Light') draft.logoOnDarkOK = true;
        live();
      });
    });
    // each slot uploads its own artwork and keeps the verdict for the background it will be drawn on
    const SLOT_FIELD = { Light: 'logoOnLight', Dark: 'logoOnDark', One: 'logo' };
    const SLOT_VERDICT = { Light: 'logoOnWhite', Dark: 'logoOnDarkOK', One: '' };
    Object.keys(SLOT_FIELD).forEach(k => {
      $('#file' + k).addEventListener('change', async e => {
        const f = e.target.files[0]; $('#logoErr').textContent = ''; if (!f) return;
        try {
          const data = await fileToLogo(f);
          draft[SLOT_FIELD[k]] = data;
          const v = await measureLogo(data);
          if (k === 'Light') draft.logoOnWhite = v.logoOnWhite !== false;
          else if (k === 'Dark') draft.logoOnDarkOK = v.logoOnDark !== false;
          else { draft.logoOnWhite = v.logoOnWhite !== false; draft.logoOnDarkOK = v.logoOnDark !== false; }
          live();
        } catch (code) { $('#logoErr').textContent = t(code === 'big' ? 'logo_too_big' : 'logo_bad_type'); }
        e.target.value = '';
      });
    });
    $('#bSave').addEventListener('click', save); $('#bReset').addEventListener('click', reset);
    window.addEventListener('beforeunload', e => { if (!$('#dirtyBar').hidden) { e.preventDefault(); e.returnValue = ''; } });
    A.onLang(() => { ['Light', 'Dark', 'One'].forEach(k => { $('#btn' + k).innerHTML = icon('plus', 14) + esc(t('btn_upload_logo')); $('#del' + k).innerHTML = icon('trash', 14) + esc(t('btn_remove_logo')); }); dirty(); });
    live(); $('#dirtyBar').hidden = true;
  }
});
})();
