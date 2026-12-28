// Minimal dependency-free .xlsx writer: builds the sheet XML and zips it (uncompressed).
const HEADERS = ['#', 'Company', 'Role', 'Status', 'Date applied', 'Location', 'Job type', 'Job mode', 'Salary', 'Job link'];
const WIDTHS = [6, 24, 30, 13, 15, 22, 14, 12, 18, 50];
const STATUSES = ['Applied', 'Interview', 'Offer', 'Rejected'];
const NS = 'http://schemas.openxmlformats.org';

const esc = (v) => String(v ?? '')
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '')
  .replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Style ids match the order of <cellXfs> below.
const STYLE = { text: 1, head: 2, date: 3, link: 4, title: 5, Applied: 6, Interview: 7, Offer: 8, Rejected: 9 };

// Strings are stored as text, so a value starting with "=" never runs as a formula.
const text = (ref, v, s = STYLE.text) => `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
const num = (ref, v, s = STYLE.text) => `<c r="${ref}" s="${s}"><v>${v}</v></c>`;
const row = (n, cells, height = 22) => `<row r="${n}" ht="${height}" customHeight="1">${cells.join('')}</row>`;
const cols = (widths) => `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`;
const sheet = (body) => `<worksheet xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships">${body}</worksheet>`;

// Excel stores dates as days since 30 Dec 1899.
const serial = (iso) => (Date.parse(`${iso}T00:00:00Z`) - Date.UTC(1899, 11, 30)) / 86400000;

function stylesXml() {
  const font = (color, extra = '', size = 11) => `<font>${extra}<sz val="${size}"/><color rgb="FF${color}"/><name val="Calibri"/></font>`;
  const fill = (color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/></patternFill></fill>`;
  const side = (s) => `<${s} style="thin"><color rgb="FFCBD5DF"/></${s}>`;
  const xf = (f, fl, b = 1, fmt = 0) => `<xf numFmtId="${fmt}" fontId="${f}" fillId="${fl}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center" wrapText="${b}"/></xf>`;
  const fonts = [font('172B3F'), font('FFFFFF', '<b/>'), font('1459B3', '<u/>'), font('172B3F', '<b/>', 16)];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>',
    ...['172B3F', 'DCEAFB', 'FCEBC8', 'D5F0E0', 'F8DADD'].map(fill)];
  const xfs = [xf(0, 0, 0), xf(0, 0), xf(1, 2), xf(0, 0, 1, 15), xf(2, 0), xf(3, 0, 0), xf(0, 3), xf(0, 4), xf(0, 5), xf(0, 6)];
  return `<styleSheet xmlns="${NS}/spreadsheetml/2006/main"><fonts count="4">${fonts.join('')}</fonts><fills count="7">${fills.join('')}</fills><borders count="2"><border/><border>${['left', 'right', 'top', 'bottom'].map(side).join('')}</border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc32 = (bytes) => (bytes.reduce((c, b) => CRC[(c ^ b) & 255] ^ (c >>> 8), 0xffffffff) ^ 0xffffffff) >>> 0;

function zip(files) {
  const encoder = new TextEncoder();
  const u16 = (v) => [v & 255, (v >>> 8) & 255];
  const u32 = (v) => [...u16(v), ...u16(v >>> 16)];
  const parts = [];
  const directory = [];
  let offset = 0;
  for (const [path, content] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(content);
    // version, flags, method (store), time, date (1 Jan 1980), crc, sizes, name length, extra length
    const meta = [...u16(20), ...u16(0), ...u16(0), ...u16(0), ...u16(33), ...u32(crc32(data)),
      ...u32(data.length), ...u32(data.length), ...u16(name.length), ...u16(0)];
    parts.push(new Uint8Array([...u32(0x04034b50), ...meta]), name, data);
    directory.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...meta, ...u16(0), ...u16(0), ...u16(0), ...u32(0), ...u32(offset)]), name);
    offset += 30 + name.length + data.length;
  }
  const size = directory.reduce((n, p) => n + p.length, 0);
  const count = directory.length / 2;
  const end = new Uint8Array([...u32(0x06054b50), ...u32(0), ...u16(count), ...u16(count), ...u32(size), ...u32(offset), ...u16(0)]);
  return [...parts, ...directory, end];
}

/** Returns the .xlsx file as an array of byte chunks, ready for a Blob. */
export function buildXlsx(apps, exportedOn) {
  const sorted = [...apps].sort((a, b) => b.dateApplied.localeCompare(a.dateApplied));
  const letters = 'ABCDEFGHIJ';
  const links = [];
  const last = sorted.length + 2;

  const rows = sorted.map((a, i) => {
    const n = i + 3;
    const linked = /^https?:\/\//i.test(a.url ?? '');
    if (linked) links.push({ ref: `J${n}`, url: a.url });
    return row(n, [
      num(`A${n}`, i + 1), text(`B${n}`, a.company), text(`C${n}`, a.role),
      text(`D${n}`, a.status, STYLE[a.status] ?? STYLE.text),
      a.dateApplied ? num(`E${n}`, serial(a.dateApplied), STYLE.date) : text(`E${n}`, ''),
      text(`F${n}`, a.location), text(`G${n}`, a.jobType), text(`H${n}`, a.jobMode), text(`I${n}`, a.salary),
      text(`J${n}`, a.url, linked ? STYLE.link : STYLE.text),
    ], 30);
  });

  const main = sheet(
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' +
    cols(WIDTHS) +
    `<sheetData>${row(1, [text('A1', `Job applications (exported ${exportedOn})`, STYLE.title)], 30)}${row(2, HEADERS.map((h, i) => text(`${letters[i]}2`, h, STYLE.head)), 24)}${rows.join('')}</sheetData>` +
    `<autoFilter ref="A2:J${last}"/>` +
    (links.length ? `<hyperlinks>${links.map((l, i) => `<hyperlink ref="${l.ref}" r:id="rId${i + 1}"/>`).join('')}</hyperlinks>` : '') +
    '<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" paperSize="9"/>');

  // Summary counts are formulas, so they update if statuses are edited in the sheet.
  const formula = (ref, f, v) => `<c r="${ref}" s="${STYLE.text}"><f>${f}</f><v>${v}</v></c>`;
  const summary = sheet(cols([20, 12]) + `<sheetData>${row(1, [text('A1', 'Status', STYLE.head), text('B1', 'Count', STYLE.head)])}${STATUSES.map((s, i) =>
    row(i + 2, [text(`A${i + 2}`, s, STYLE[s]), formula(`B${i + 2}`, `COUNTIF(Applications!$D$3:$D$${Math.max(last, 3)},"${s}")`, sorted.filter((a) => a.status === s).length)])).join('')}${row(6, [text('A6', 'Total'), formula('B6', 'SUM(B2:B5)', sorted.filter((a) => STATUSES.includes(a.status)).length)])}</sheetData>`);

  const rel = (id, type, target, extra = '') => `<Relationship Id="rId${id}" Type="${NS}/officeDocument/2006/relationships/${type}" Target="${target}"${extra}/>`;
  const rels = (list) => `<Relationships xmlns="${NS}/package/2006/relationships">${list}</Relationships>`;
  const part = (name, type) => `<Override PartName="/xl/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${type}+xml"/>`;

  return zip({
    '[Content_Types].xml': `<Types xmlns="${NS}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${part('workbook', 'sheet.main')}${part('styles', 'styles')}${part('worksheets/sheet1', 'worksheet')}${part('worksheets/sheet2', 'worksheet')}</Types>`,
    '_rels/.rels': rels(rel(1, 'officeDocument', 'xl/workbook.xml')),
    'xl/workbook.xml': `<workbook xmlns="${NS}/spreadsheetml/2006/main" xmlns:r="${NS}/officeDocument/2006/relationships"><sheets><sheet name="Applications" sheetId="1" r:id="rId1"/><sheet name="Summary" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': rels(rel(1, 'worksheet', 'worksheets/sheet1.xml') + rel(2, 'worksheet', 'worksheets/sheet2.xml') + rel(3, 'styles', 'styles.xml')),
    'xl/styles.xml': stylesXml(),
    'xl/worksheets/sheet1.xml': main,
    'xl/worksheets/sheet2.xml': summary,
    'xl/worksheets/_rels/sheet1.xml.rels': rels(links.map((l, i) => rel(i + 1, 'hyperlink', esc(l.url), ' TargetMode="External"')).join('')),
  });
}
