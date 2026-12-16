// Menyusun file Excel (.xlsx) rekap isian langsung di browser; memakai buatZip dan xml dari docx.js.
const namaKolom = n => (n > 25 ? namaKolom(Math.floor(n / 26) - 1) : "") + String.fromCharCode(65 + n % 26);

// baris: larik sel; angka ditulis sebagai angka, lainnya sebagai teks (NIK, KK, rekening, HP tidak berubah).
function lembarXlsx(baris, lebar, saring) {
  const data = baris.map((sel, r) => `<row r="${r + 1}">${sel.map((v, c) => {
    const ref = namaKolom(c) + (r + 1), gaya = r === 0 ? ' s="1"' : "";
    return typeof v === "number" ? `<c r="${ref}"${gaya}><v>${v}</v></c>`
      : `<c r="${ref}"${gaya} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
  }).join("")}</row>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" state="frozen"/></sheetView></sheetViews>`
    + `<cols>${lebar.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>`
    + `<sheetData>${data}</sheetData>`
    + (saring ? `<autoFilter ref="A1:${namaKolom(baris[0].length - 1)}${baris.length}"/>` : "")
    + `</worksheet>`;
}

function buatXlsx(lembar) { // [{ nama, baris, lebar, saring }]
  const kepala = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`;
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const tipe = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  const file = {
    "[Content_Types].xml": `${kepala}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>`
      + `<Override PartName="/xl/workbook.xml" ContentType="${tipe}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipe}.styles+xml"/>`
      + lembar.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipe}.worksheet+xml"/>`).join("") + `</Types>`,
    "_rels/.rels": `${kepala}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${kepala}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>`
      + lembar.map((l, i) => `<sheet name="${xml(l.nama)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("") + `</sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${kepala}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + lembar.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")
      + `<Relationship Id="rId${lembar.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    // gaya 1 = judul kolom (tebal, latar abu)
    "xl/styles.xml": `${kepala}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
      + `<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>`
      + `<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9E2F3"/></patternFill></fill></fills>`
      + `<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>`
      + `<cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
  };
  lembar.forEach((l, i) => { file[`xl/worksheets/sheet${i + 1}.xml`] = lembarXlsx(l.baris, l.lebar, l.saring); });
  return buatZip(Object.entries(file).map(([nama, isi]) => ({ nama, data: new TextEncoder().encode(isi) })));
}
