/* =========================================================
   JMG HR Portal — xlsxwrite.js
   A small XLSX writer with real styling.
   The bundled SheetJS community build cannot write styles, and the payroll report needs
   borders, fills and bold headers, so this writes the OOXML package itself.
   Values stay numeric (so totals still add up); text carries whatever digits it was given.
   ========================================================= */
(function (root) {
'use strict';

/* ---------------- zip (stored entries) ---------------- */
const CRCT = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); t[n] = c >>> 0; }
  return t;
})();
const crc32 = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRCT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
const enc = s => new TextEncoder().encode(s);

function zip(files) {
  const parts = [], central = [];
  let offset = 0;
  const dt = new Date(), dosTime = ((dt.getHours() << 11) | (dt.getMinutes() << 5) | (dt.getSeconds() / 2)) & 0xFFFF;
  const dosDate = (((dt.getFullYear() - 1980) << 9) | ((dt.getMonth() + 1) << 5) | dt.getDate()) & 0xFFFF;
  files.forEach(f => {
    const name = enc(f.name), data = f.data, crc = crc32(data);
    const lh = new Uint8Array(30 + name.length), dv = new DataView(lh.buffer);
    dv.setUint32(0, 0x04034b50, true); dv.setUint16(4, 20, true); dv.setUint16(6, 0x0800, true);
    dv.setUint16(8, 0, true); dv.setUint16(10, dosTime, true); dv.setUint16(12, dosDate, true);
    dv.setUint32(14, crc, true); dv.setUint32(18, data.length, true); dv.setUint32(22, data.length, true);
    dv.setUint16(26, name.length, true); dv.setUint16(28, 0, true);
    lh.set(name, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true); cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  });
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true);
  ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  const all = parts.concat(central, [end]);
  const total = all.reduce((a, b) => a + b.length, 0), out = new Uint8Array(total);
  let p = 0; all.forEach(a => { out.set(a, p); p += a.length; });
  return out;
}

/* ---------------- xml helpers ---------------- */
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c]));
const colName = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const A1 = (r, c) => colName(c) + (r + 1);
const clean = n => String(n || 'Sheet').replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || 'Sheet';

/* ---------------- styles ---------------- */
/* A cell style is a plain object; identical objects are interned into one cellXfs entry. */
function styleTable(specs) {
  const key = s => JSON.stringify(s || {});
  const uniq = [], index = {};
  specs.forEach(s => { const k = key(s); if (!(k in index)) { index[k] = uniq.length; uniq.push(s || {}); } });
  const fonts = [], fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const fontIdx = {}, fillIdx = { '#F2E6C4': 2, '#1E3A2F': 3, '#F7F5EF': 4, '#EAE4D2': 5 }, borderIdx = {};
  const FONTS = { n: '<font><sz val="11"/><name val="Calibri"/></font>', b: '<font><b/><sz val="11"/><name val="Calibri"/></font>', w: '<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>', t: '<font><b/><sz val="15"/><color rgb="FF1E3A2F"/><name val="Calibri"/></font>', s: '<font><sz val="10"/><color rgb="FF555555"/><name val="Calibri"/></font>' };
  const xfs = uniq.map(s => {
    const f = s.font || 'n'; if (!(f in fontIdx)) { fontIdx[f] = fonts.length; fonts.push(FONTS[f] || FONTS.n); }
    let fill = 0; if (s.fill && fillIdx[s.fill]) fill = fillIdx[s.fill];
    let bd = 0;
    if (s.border) {
      let b = s.border;
      if (b === 1) b = { t: 'thin', b: 'thin', l: 'thin', r: 'thin' };
      else if (b === 2) b = { t: 'medium', b: 'medium', l: 'medium', r: 'medium' };
      const k = 'b' + JSON.stringify(b);
      if (!(k in borderIdx)) {
        const side = (n, key) => b[key] ? `<${n} style="${b[key]}"><color rgb="${b[key] === 'medium' ? 'FF1E3A2F' : 'FFB9B2A0'}"/></${n}>` : `<${n}/>`;
        borderIdx[k] = borders.length;
        borders.push(`<border>${side('left', 'l')}${side('right', 'r')}${side('top', 't')}${side('bottom', 'b')}<diagonal/></border>`);
      }
      bd = borderIdx[k];
    }
    const al = s.align ? `<alignment horizontal="${s.align}" vertical="center" readingOrder="2"${s.wrap ? ' wrapText="1"' : ''}/>` : (s.wrap ? '<alignment wrapText="1" vertical="center" readingOrder="2"/>' : '');
    return `<xf numFmtId="${s.fmt || 0}" fontId="${fontIdx[f]}" fillId="${fill}" borderId="${bd}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${al}</xf>`;
  });
  const fillsXml = fills.concat(['<fill><patternFill patternType="solid"><fgColor rgb="FFF2E6C4"/><bgColor indexed="64"/></patternFill></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FF1E3A2F"/><bgColor indexed="64"/></patternFill></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FFF7F5EF"/><bgColor indexed="64"/></patternFill></fill>', '<fill><patternFill patternType="solid"><fgColor rgb="FFEAE4D2"/><bgColor indexed="64"/></patternFill></fill>']).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="3"><numFmt numFmtId="164" formatCode="[$-2010401]#,##0.00"/><numFmt numFmtId="165" formatCode="[$-2010401]#,##0"/><numFmt numFmtId="166" formatCode="[$-2010401]#,##0.00;[$-2010401]-#,##0.00"/></numFmts>
<fonts count="${fonts.length}">${fonts.join('')}</fonts>
<fills count="${fills.length}">${fillsXml}</fills>
<borders count="${borders.length}">${borders.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
  return { xml, id: s => index[key(s)] };
}

/* ---------------- sheet ---------------- */
function sheetXml(sh, idOf) {
  const rows = sh.rows || [], cols = sh.cols || [], merges = sh.merges || [];
  const body = rows.map((cells, r) => {
    const h = sh.heights && sh.heights[r];
    const attrs = ` r="${r + 1}"` + (h ? ` ht="${h}" customHeight="1"` : '');
    const cs = cells.map((cell, c) => {
      if (cell == null) return '';
      const v = cell.v;
      if (v === '' || v == null) { return cell.s ? `<c r="${A1(r, c)}" s="${idOf(cell.s)}"/>` : ''; }
      if (cell.t === 'n') return `<c r="${A1(r, c)}" s="${idOf(cell.s)}"><v>${Number(v)}</v></c>`;
      return `<c r="${A1(r, c)}" s="${idOf(cell.s)}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
    }).join('');
    return `<row${attrs}>${cs}</row>`;
  }).join('');
  const colsXml = cols.length ? '<cols>' + cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('') + '</cols>' : '';
  const mg = merges.length ? `<mergeCells count="${merges.length}">` + merges.map(m => `<mergeCell ref="${A1(m.r1, m.c1)}:${A1(m.r2, m.c2)}"/>`).join('') + '</mergeCells>' : '';
  const lastR = Math.max(0, rows.length - 1), lastC = Math.max(0, (rows.reduce((a, r) => Math.max(a, r.length), 1)) - 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${A1(lastR, lastC)}"/>
<sheetViews><sheetView rightToLeft="1" workbookViewId="0"/></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
${colsXml}
<sheetData>${body}</sheetData>
${mg}
<printOptions horizontalCentered="1"/>
<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
}

/* ---------------- package ---------------- */
function build(sheets) {
  const specs = [];
  sheets.forEach(sh => (sh.rows || []).forEach(r => (r || []).forEach(c => { if (c && c.s) specs.push(c.s); })));
  const st = styleTable(specs);
  const files = [];
  const n = sheets.length;
  files.push({ name: '[Content_Types].xml', data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
</Types>`) });
  files.push({ name: '_rels/.rels', data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`) });
  files.push({ name: 'xl/workbook.xml', data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<bookViews><workbookView rightToLeft="1"/></bookViews>
<sheets>${sheets.map((s, i) => `<sheet name="${esc(clean(s.name))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`) });
  files.push({ name: 'xl/_rels/workbook.xml.rels', data: enc(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheets.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`) });
  files.push({ name: 'xl/styles.xml', data: enc(st.xml) });
  sheets.forEach((s, i) => files.push({ name: `xl/worksheets/sheet${i + 1}.xml`, data: enc(sheetXml(s, st.id)) }));
  return zip(files);
}

const api = { build, zip, styleTable };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.XlsxWrite = api;
})(typeof window !== 'undefined' ? window : this);
