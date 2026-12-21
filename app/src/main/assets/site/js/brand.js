/* JMG HR Portal — brand.js
   Loaded in <head>, before anything is painted: applies the company identity (colours, gradient, name, logo).
   The identity is stored on the server and edited from the "Company identity" page (hidden owner account only).
   Defaults can also be set in js/config.js:  BRAND: { name: 'My Company', primary: '#3FA9F5', base: '#0A1020' } */
(function () {
'use strict';
// Neutral defaults only: a company that has not saved an identity yet must never see another company's name or colours.
// logo = one logo for everything (kept working); logoOnLight / logoOnDark = the artwork for each background.
// The slots are named by where the logo is drawn, not by the colour of the artwork, so a white logo on a white
// e-mail and a dark logo on the dark portal can both be set once and every surface picks the right one itself.
const DEF = { name: '', nameAr: '', tagline: '', primary: '#4FA3FF', base: '#0A1020', heroFrom: '', heroMid: '', heroTo: '', logo: '', logoOnLight: '', logoOnDark: '', logoUrl: '', logoUrlOnLight: '', logoUrlOnDark: '', v: 0 };
const NEUTRAL = { ar: 'شركتك', en: 'Your company' };
const cfg = (window.JMG_CONFIG && window.JMG_CONFIG.BRAND) || {};
const parse = h => { h = String(h).replace('#', ''); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)); };
const toHex = a => '#' + a.map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (a, b, t) => { const x = parse(a), y = parse(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
const rgb = h => parse(h).join(', ');
const lum = h => { const [r, g, b] = parse(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const bestOn = (bg, c) => c.reduce((a, b) => (cr(b, bg) > cr(a, bg) ? b : a));
const firstLegible = (bg, c) => c.find(x => cr(x, bg) >= 4.5) || bestOn(bg, c);
const valid = h => /^#[0-9a-fA-F]{6}$/.test(String(h || ''));

// every colour of the interface is derived from two choices (main colour + dark base) and, optionally, three gradient colours
function palette(b) {
  const p = valid(b.primary) ? b.primary : DEF.primary, base = valid(b.base) ? b.base : DEF.base;
  const h0 = valid(b.heroFrom) ? b.heroFrom : mix(base, '#000000', 0.45);
  const h2 = valid(b.heroMid) ? b.heroMid : mix(base, p, 0.33);
  const h4 = valid(b.heroTo) ? b.heroTo : mix(p, base, 0.4);
  const solid = mix(base, p, 0.08);
  // neutral layer (text, muted, hairlines, tints) derived from the base so no warm
  // cream from the original gold design survives a white-label change
  const dk = lum(base) < 0.35;
  const txt = dk ? mix(base, '#FFFFFF', 0.93) : mix(base, '#000000', 0.86);
  const mut = dk ? mix(base, '#FFFFFF', 0.62) : mix(base, '#000000', 0.62);
  const trgb = rgb(txt);
  return {
    '--gold': p, '--gold-2': mix(p, '#000000', 0.2), '--gold-3': mix(p, '#FFFFFF', 0.45), '--gold-rgb': rgb(p), '--base-rgb': rgb(base), '--gold-light-rgb': rgb(mix(p, '#FFFFFF', 0.5)),
    '--ink': dk ? base : mix(base, '#000000', 0.85), '--on-gold': firstLegible(p, [base, '#FFFFFF', mix(base, '#000000', 0.88)]), '--ink-2': mix(base, '#000000', 0.15),
    '--bg': mix(base, '#000000', 0.25), '--surface-solid': solid, '--surface': 'rgba(' + rgb(solid) + ', .86)',
    '--warn': dk ? mix(p, '#FFFFFF', 0.18) : mix(p, '#000000', 0.55), '--warn-rgb': rgb(p),
    '--warn-bg': 'rgba(' + rgb(p) + ', .16)',
    '--text': txt, '--muted': mut, '--line': 'rgba(' + trgb + ', .12)', '--card-edge': 'rgba(' + trgb + ', .12)',
    '--surface-2': 'rgba(' + trgb + ', .055)', '--surface-3': 'rgba(' + trgb + ', .10)',
    '--hero-0': h0, '--hero-1': mix(h0, h2, 0.3), '--hero-2': h2, '--hero-3': mix(h2, h4, 0.62), '--hero-4': h4, '--hero-end': h4,
    '--accent-0': mix(base, '#000000', 0.3), '--accent-1': mix(base, p, 0.18), '--accent-2': mix(p, base, 0.4),
    '--side-0': mix(base, p, 0.07), '--side-1': mix(base, '#000000', 0.35)
  };
}
let cur = Object.assign({}, DEF, cfg);
try { const c = JSON.parse(localStorage.getItem('jmg_brand')); if (c && c.name) cur = Object.assign({}, DEF, cfg, c); } catch (e) { /* first visit: defaults */ }
const listeners = [];

function applyVars(b) {
  const root = document.documentElement, pal = palette(b);
  Object.keys(pal).forEach(k => root.style.setProperty(k, pal[k]));
}
// The tab icon is a square box: the artwork is fitted inside it with its proportions kept, never stretched.
// logo-icon.png stays the fallback when no artwork is saved; it is already square.
let favDone = '';
function applyFavicon(b) {
  const art = b.logoOnDark || b.logo;
  if (!art || art.indexOf('data:image') !== 0) return;              // nothing saved: keep the shipped square icon
  if (favDone === art) return;
  favDone = art;
  const img = new Image();
  img.onload = function () {
    const S = 64, c = document.createElement('canvas');
    c.width = c.height = S;
    const x = c.getContext('2d');
    if (b.logoOnDark) {                                              // the tab bar is light or dark: a white mark needs a
      x.fillStyle = valid(b.base) ? b.base : '#0A1020';              // surface behind it, so the icon sits on the base colour
      x.fillRect(0, 0, S, S);
    }
    const r = Math.min(S / img.width, S / img.height);              // contain, never cover
    const w = Math.max(1, Math.round(img.width * r)), h = Math.max(1, Math.round(img.height * r));
    x.drawImage(img, Math.round((S - w) / 2), Math.round((S - h) / 2), w, h);
    let l = document.querySelector('link[rel="icon"]');
    if (!l) { l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
    l.type = 'image/png';
    l.href = c.toDataURL('image/png');
  };
  img.onerror = function () { favDone = ''; };                       // unreadable artwork: keep the shipped icon
  img.src = art;
}
function applyTitle(b) {
  const h = document.documentElement;
  const ar = h.getAttribute('lang') !== 'en';
  const name = (ar ? (b.nameAr || b.name) : (b.name || b.nameAr)) || NEUTRAL[ar ? 'ar' : 'en'];
  /* The tab shows the page's own name first: "قاعدة بيانات الموظفين | JMG", not just the company. */
  const pg = (document.body && document.body.dataset.page) || '';
  let label = '';
  try { if (pg && pg !== 'login' && window.App && window.App.t) label = window.App.t('nav_' + pg) || ''; } catch (e) { label = ''; }
  document.title = label ? label + ' | ' + name : name;
}
const Brand = {
  DEF, palette, mix, valid,
  get: () => cur,
  apply(b, persist) {                                            // persist = remember it in this browser (fast start next time)
    cur = Object.assign({}, DEF, cfg, b);
    applyVars(cur); applyFavicon(cur); applyTitle(cur);
    if (persist) { try { localStorage.setItem('jmg_brand', JSON.stringify(cur)); } catch (e) { /* storage full: logo too big to cache */ try { const c = Object.assign({}, cur, { logo: '' }); localStorage.setItem('jmg_brand', JSON.stringify(c)); } catch (e2) { /* ignore */ } } }
    listeners.forEach(f => f(cur));
  },
  name: lang => (lang === 'ar' && cur.nameAr ? cur.nameAr : cur.name) || NEUTRAL[lang === 'en' ? 'en' : 'ar'],
  // the artwork for the background we are drawing on: light surfaces (e-mails, printed files) or dark chrome
  // (portal, login, app). Each slot falls back to the single logo, then to the caller's default.
  logoSrc: (bg, fallback) => (bg === 'light' ? (cur.logoOnLight || cur.logo) : (cur.logoOnDark || cur.logo)) || fallback || '',
  slug: () => (String(cur.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'company').slice(0, 24),
  rgbs: () => { const p = valid(cur.primary) ? cur.primary : DEF.primary; return { gold: rgb(p), light: rgb(mix(p, '#FFFFFF', 0.4)) }; },
  onChange: f => listeners.push(f)
};
window.Brand = Brand;
applyVars(cur);
document.addEventListener('DOMContentLoaded', () => { applyFavicon(cur); applyTitle(cur); });
})();
