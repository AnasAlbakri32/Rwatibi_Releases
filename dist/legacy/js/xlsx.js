// ============================================================
// XLSXLite — قراءة وكتابة ملفات Excel (.xlsx) حقيقية بدون أي مكتبة خارجية
// (ملف XLSX هو أرشيف ZIP يحتوي ملفات XML - نبنيه ونقرأه مباشرة)
// ============================================================
const XLSXLite = (function(){

  // ---------------- CRC32 ----------------
  const CRC_TABLE = (function(){
    const table = new Uint32Array(256);
    for(let n = 0; n < 256; n++){
      let c = n;
      for(let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[n] = c >>> 0;
    }
    return table;
  })();
  function crc32(bytes){
    let c = 0xFFFFFFFF;
    for(let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function strToBytes(str){ return new TextEncoder().encode(str); }

  // ---------------- كاتب ZIP (طريقة STORED بدون ضغط - بسيط وموثوق دائماً) ----------------
  function dosDateTime(){
    // تاريخ/وقت DOS ثابت (لا يؤثر على صحة الملف، Excel يتجاهله عملياً)
    return {time: 0, date: 0x21}; // 1/1/1980 تقريباً، صيغة مبسطة صالحة
  }

  function buildZip(files){
    // files: [{name, data: Uint8Array}]
    const localParts = [];
    const centralParts = [];
    let offset = 0;
    const {time, date} = dosDateTime();

    files.forEach(f => {
      const nameBytes = strToBytes(f.name);
      const data = f.data;
      const crc = crc32(data);
      const size = data.length;

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);   // version needed
      lv.setUint16(6, 0, true);    // flags
      lv.setUint16(8, 0, true);    // method = stored
      lv.setUint16(10, time, true);
      lv.setUint16(12, date, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true); // compressed size
      lv.setUint32(22, size, true); // uncompressed size
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);   // extra length
      local.set(nameBytes, 30);
      localParts.push(local, data);

      const central = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(central.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, time, true);
      cv.setUint16(14, date, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      central.set(nameBytes, 46);
      centralParts.push(central);

      offset += local.length + data.length;
    });

    const centralStart = offset;
    let centralSize = 0;
    centralParts.forEach(p => centralSize += p.length);

    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, centralStart, true);
    ev.setUint16(20, 0, true);

    const allParts = [...localParts, ...centralParts, end];
    let totalLen = 0;
    allParts.forEach(p => totalLen += p.length);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    allParts.forEach(p => { out.set(p, pos); pos += p.length; });
    return out;
  }

  function xmlEscape(s){
    return String(s===undefined||s===null?'':s)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  function colLetter(n){
    // 0-indexed عمود -> حرف عمود Excel (A, B, ..., Z, AA, ...)
    let s = '';
    n = n + 1;
    while(n > 0){
      const rem = (n - 1) % 26;
      s = String.fromCharCode(65 + rem) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  // ---------------- أنماط الخلايا ----------------
  const XL_DEFAULT_FONT = '<sz val="11"/><name val="Calibri"/>';

  function colLetterX(n){ let r = ''; n++; while(n > 0){ const m = (n - 1) % 26; r = String.fromCharCode(65 + m) + r; n = Math.floor((n - 1) / 26); } return r; }
  function styleFontXml(font){
    let s = '<font>';
    if(font && font.bold) s += '<b/>';
    if(font && font.italic) s += '<i/>';
    if(font && font.underline) s += '<u/>';
    if(font && font.size) s += `<sz val="${font.size}"/>`;
    if(font && font.color) s += `<color rgb="${String(font.color).replace(/^#/,'FF')}"/>`;
    s += `<name val="${font && font.name ? font.name : 'Calibri'}"/>`;
    return s + '</font>';
  }

  function styleFillXml(fillColor){
    if(!fillColor) return null;
    const rgb = String(fillColor).replace(/^#/,'FF');
    return `<fill><patternFill patternType="solid"><fgColor rgb="${rgb}"/><bgColor indexed="64"/></patternFill></fill>`;
  }

  function styleBorderXml(border){
    if(!border) return null;
    const style = border.style || 'thin';
    const color = (border.color || '#999999').replace(/^#/,'FF');
    const sides = border.only || ['left','right','top','bottom'];
    const el = (side) => sides.includes(side)
      ? `<${side} style="${style}"><color rgb="${color}"/></${side}>`
      : `<${side}/>`;
    return `<border>${el('left')}${el('right')}${el('top')}${el('bottom')}<diagonal/></border>`;
  }

  function styleAlignmentXml(align){
    if(!align) return '<alignment vertical="center"/>';
    const h = align.h || 'center';
    const wrap = align.wrap ? ' wrapText="1"' : '';
    return `<alignment horizontal="${h}" vertical="center"${wrap}/>`;
  }

  function buildStylesXml(styles){
    styles = styles || [];
    const fonts = ['<font><sz val="11"/><color rgb="FF000000"/><name val="Calibri"/></font>'];
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
    const cellXfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];

    const fontIndex = {};
    const fillIndex = {};
    const borderIndex = {};
    const styleIndex = {};
    const numFmts = [];

    styles.forEach((st, i) => {
      const key = i + 1;
      const fontKey = JSON.stringify(st.font || null);
      if(fontIndex[fontKey] === undefined){
        fontIndex[fontKey] = fonts.length;
        fonts.push(styleFontXml(st.font));
      }
      const fillKey = JSON.stringify(st.fill || null);
      if(fillIndex[fillKey] === undefined){
        fillIndex[fillKey] = fills.length;
        const f = styleFillXml(st.fill);
        if(f){ fills.push(f); } else { fillIndex[fillKey] = 0; }
      }
      const borderKey = JSON.stringify(st.border || null);
      if(borderIndex[borderKey] === undefined){
        borderIndex[borderKey] = borders.length;
        const b = styleBorderXml(st.border);
        if(b){ borders.push(b); } else { borderIndex[borderKey] = 0; }
      }
      let nfId = 0; if(st.numFmt){ let k = numFmts.indexOf(st.numFmt); if(k < 0){ numFmts.push(st.numFmt); k = numFmts.length - 1; } nfId = 164 + k; }
      cellXfs.push(`<xf numFmtId="${nfId}" fontId="${fontIndex[fontKey]}" fillId="${fillIndex[fillKey]}" borderId="${borderIndex[borderKey]}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${nfId ? ' applyNumberFormat="1"' : ''}>${styleAlignmentXml(st.align)}</xf>`);
      styleIndex[key] = cellXfs.length - 1;
    });

    return {
      xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
${numFmts.length ? `<numFmts count="${numFmts.length}">${numFmts.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${f.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"/>`).join('')}</numFmts>` : ''}
<fonts count="${fonts.length}">${fonts.join('')}</fonts>
<fills count="${fills.length}">${fills.join('')}</fills>
<borders count="${borders.length}">${borders.join('')}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${cellXfs.length}">${cellXfs.join('')}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`,
      styleIndex,
      hasStyles: styles.length > 0,
    };
  }

  // ---------------- الكتابة: مصفوفة صفوف (كل صف مصفوفة قيم) -> ملف xlsx ----------------
  function writeWorkbook(sheetName, rows, opts){
    opts = opts || {};
    const stylesData = typeof opts.styles !== 'undefined'
      ? buildStylesXml(opts.styles)
      : buildStylesXml([]);
    const styleIdOf = (val) => {
      if(val && typeof val === 'object' && !Array.isArray(val) && ('s' in val)) return val.s;
      return 0;
    };
    const rawValue = (val) => (val && typeof val === 'object' && !Array.isArray(val) && ('v' in val)) ? val.v : val;

    let maxCols = 0;
    const rowsXml = rows.map((row, rIdx) => {
      const r = rIdx + 1;
      if(row.length > maxCols) maxCols = row.length;
      const cells = row.map((val, cIdx) => {
        const ref = colLetter(cIdx) + r;
        const s = styleIdOf(val);
        const v = rawValue(val);
        const styleAttr = s ? ` s="${stylesData.styleIndex[s]}"` : '';
        if(typeof v === 'number' && isFinite(v)){
          return `<c r="${ref}"${styleAttr}><v>${v}</v></c>`;
        }
        const text = xmlEscape(v);
        return `<c r="${ref}" t="inlineStr"${styleAttr}><is><t xml:space="preserve">${text}</t></is></c>`;
      }).join('');
      const numAttr = (opts.rowHeights && opts.rowHeights[r])
        ? ` ht="${opts.rowHeights[r]}" customHeight="1"` : '';
      return `<row r="${r}"${numAttr}>${cells}</row>`;
    }).join('');

    const totalRows = rows.length;
    const lastCol = maxCols ? colLetter(maxCols - 1) : 'A';
    const colsXml = (opts.colWidths && opts.colWidths.length)
      ? '<cols>' + opts.colWidths.map(c => `<col min="${c.index+1}" max="${c.index+1}" width="${c.width}" customWidth="1"/>`).join('') + '</cols>'
      : '';

    const mergesXml = (opts.merges && opts.merges.length)
      ? `<mergeCells count="${opts.merges.length}">${opts.merges.map(m => `<mergeCell ref="${m[0]}:${m[1]}"/>`).join('')}</mergeCells>`
      : '';

    const printXml = (opts.print ? `
  <printOptions horizontalCentered="1" verticalCentered="1"/>
  <pageMargins left="${opts.print.marginLeft||0.25}" right="${opts.print.marginRight||0.25}" top="${opts.print.marginTop||0.5}" bottom="${opts.print.marginBottom||0.5}" header="${opts.print.marginHeader||0.3}" footer="${opts.print.marginFooter||0.3}"/>
  <pageSetup paperSize="${opts.print.paperSize||9}"${opts.print.orientation==='landscape'?' orientation="landscape"':''}${opts.print.fitToWidth?' fitToWidth="1" fitToHeight="0"':' scale="100" fitToWidth="0" fitToHeight="0"'}/>` : '') + (opts.headerFooter ? `
  <headerFooter><oddHeader>&amp;C&amp;${xmlEscape(opts.headerFooter)}&amp;L&amp;&amp;R &amp;P / &amp;N</oddHeader><oddFooter>&amp;Rصفحة &amp;P من &amp;N</oddFooter></headerFooter>` : '');

    const printRepeatRows = (opts.print && opts.print.repeatRows && totalRows > 1)
      ? `<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">'${xmlEscape(sheetName)}'!$${opts.print.repeatRows}</definedName></definedNames>`
      : '';
    const sheetViewZoom = opts.zoom ? ` zoomScale="${opts.zoom}"` : '';
    const fR = (opts.freezeRow && opts.freezeRow > 0) ? opts.freezeRow : 0, fC = (opts.freezeCol && opts.freezeCol > 0) ? opts.freezeCol : 0;
    const topLeft = colLetterX(fC) + (fR + 1);
    const freezePane = (fR || fC) ? `<pane${fC ? ` xSplit="${fC}"` : ''}${fR ? ` ySplit="${fR}"` : ''} topLeftCell="${topLeft}" activePane="${fR && fC ? 'bottomRight' : fR ? 'bottomLeft' : 'topRight'}" state="frozen"/><selection pane="${fR && fC ? 'bottomRight' : fR ? 'bottomLeft' : 'topRight'}" activeCell="${topLeft}" sqref="${topLeft}"/>` : '';
    const filterXml = opts.autoFilter ? `<autoFilter ref="${opts.autoFilter}"/>` : '';
    const sheetPrXml = (opts.tabColor || (opts.print && opts.print.fitToWidth)) ? `<sheetPr>${opts.tabColor ? `<tabColor rgb="${String(opts.tabColor).replace(/^#/, 'FF')}"/>` : ''}${(opts.print && opts.print.fitToWidth) ? '<pageSetUpPr fitToPage="1"/>' : ''}</sheetPr>` : '';
    const dimension = `<dimension ref="A1:${lastCol}${totalRows}"/>`;

    const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${sheetPrXml}${dimension}
<sheetViews><sheetView${opts.rtl === false ? '' : ' rightToLeft="1"'}${opts.grid === false ? ' showGridLines="0"' : ''} workbookViewId="0"${sheetViewZoom}>${freezePane}</sheetView></sheetViews>
${colsXml}
<sheetData>${rowsXml}</sheetData>
${filterXml}${mergesXml}${printXml}
</worksheet>`;

    const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets>${printRepeatRows}</workbook>`;

    const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
${stylesData.hasStyles ? '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' : ''}
</Types>`;

    const rootRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

    const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
${stylesData.hasStyles ? '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' : ''}
</Relationships>`;

    const files = [
      {name:'[Content_Types].xml', data: strToBytes(contentTypes)},
      {name:'_rels/.rels', data: strToBytes(rootRels)},
      {name:'xl/workbook.xml', data: strToBytes(workbookXml)},
      {name:'xl/_rels/workbook.xml.rels', data: strToBytes(workbookRels)},
      {name:'xl/worksheets/sheet1.xml', data: strToBytes(sheetXml)},
    ];
    if(stylesData.hasStyles) files.push({name:'xl/styles.xml', data: strToBytes(stylesData.xml)});
    return buildZip(files);
  }

  function downloadWorkbook(filename, sheetName, rows, opts){
    const bytes = writeWorkbook(sheetName, rows, opts);
    const blob = new Blob([bytes], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    if(typeof saveFileAs === 'function'){ saveFileAs(filename, blob); return; }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---------------- قارئ ZIP ----------------
  async function inflateRaw(bytes){
    if(typeof DecompressionStream === 'undefined'){
      throw new Error('browser_no_decompression_support');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([bytes]).stream().pipeThrough(ds);
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function readZip(arrayBuffer){
    const bytes = new Uint8Array(arrayBuffer);
    const dv = new DataView(arrayBuffer);
    // ابحث عن نهاية السجل المركزي (End Of Central Directory) من آخر الملف
    let eocdOffset = -1;
    for(let i = bytes.length - 22; i >= 0 && i >= bytes.length - 22 - 65536; i--){
      if(dv.getUint32(i, true) === 0x06054b50){ eocdOffset = i; break; }
    }
    if(eocdOffset === -1) throw new Error('not_a_valid_zip');
    const entryCount = dv.getUint16(eocdOffset + 10, true);
    const centralDirOffset = dv.getUint32(eocdOffset + 16, true);

    const files = {};
    let pos = centralDirOffset;
    for(let i = 0; i < entryCount; i++){
      if(dv.getUint32(pos, true) !== 0x02014b50) break;
      const method = dv.getUint16(pos + 10, true);
      const compSize = dv.getUint32(pos + 20, true);
      const nameLen = dv.getUint16(pos + 28, true);
      const extraLen = dv.getUint16(pos + 30, true);
      const commentLen = dv.getUint16(pos + 32, true);
      const localHeaderOffset = dv.getUint32(pos + 42, true);
      const name = new TextDecoder().decode(bytes.slice(pos + 46, pos + 46 + nameLen));

      // اقرأ رأس محلي لمعرفة موقع البيانات الفعلية (قد يختلف طول الحقول الإضافية)
      const lNameLen = dv.getUint16(localHeaderOffset + 26, true);
      const lExtraLen = dv.getUint16(localHeaderOffset + 28, true);
      const dataStart = localHeaderOffset + 30 + lNameLen + lExtraLen;
      const raw = bytes.slice(dataStart, dataStart + compSize);
      files[name] = {method, raw};

      pos += 46 + nameLen + extraLen + commentLen;
    }
    // فك الضغط عند الحاجة (يُنجز لاحقاً بشكل كسول عند الطلب لتفادي فك كل الملفات دفعة واحدة)
    return {
      async getText(name){
        const f = files[name];
        if(!f) return null;
        const data = f.method === 0 ? f.raw : await inflateRaw(f.raw);
        return new TextDecoder('utf-8').decode(data);
      },
      hasFile(name){ return !!files[name]; },
      fileNames(){ return Object.keys(files); },
    };
  }

  function parseSharedStrings(xml){
    if(!xml) return [];
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const siNodes = doc.getElementsByTagName('si');
    const result = [];
    for(let i = 0; i < siNodes.length; i++){
      const tNodes = siNodes[i].getElementsByTagName('t');
      let text = '';
      for(let j = 0; j < tNodes.length; j++) text += tNodes[j].textContent;
      result.push(text);
    }
    return result;
  }

  function colLetterToIndex(ref){
    // "C7" -> 2 (فهرس العمود صفري المحور)
    const m = ref.match(/^([A-Z]+)/);
    if(!m) return 0;
    let n = 0;
    for(const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
    return n - 1;
  }

  function parseSheetRows(xml, sharedStrings){
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const rowNodes = doc.getElementsByTagName('row');
    const rows = [];
    rows.hidden = new Set();   // فهارس الصفوف المخفية في Excel (قد تكون موظفين محذوفين أُخفيت صفوفهم)
    for(let i = 0; i < rowNodes.length; i++){
      const hv = rowNodes[i].getAttribute('hidden');
      if(hv === '1' || hv === 'true') rows.hidden.add(rows.length);
      const cellNodes = rowNodes[i].getElementsByTagName('c');
      const row = [];
      for(let j = 0; j < cellNodes.length; j++){
        const cell = cellNodes[j];
        const ref = cell.getAttribute('r') || '';
        const idx = ref ? colLetterToIndex(ref) : j;
        const type = cell.getAttribute('t');
        let value = '';
        if(type === 's'){
          const vNode = cell.getElementsByTagName('v')[0];
          const sIdx = vNode ? Number(vNode.textContent) : -1;
          value = sharedStrings[sIdx] !== undefined ? sharedStrings[sIdx] : '';
        } else if(type === 'inlineStr'){
          const tNode = cell.getElementsByTagName('t')[0];
          value = tNode ? tNode.textContent : '';
        } else {
          const vNode = cell.getElementsByTagName('v')[0];
          value = vNode ? vNode.textContent : '';
          if(value !== '' && !isNaN(Number(value))) value = Number(value);
        }
        while(row.length < idx) row.push('');
        row[idx] = value;
      }
      rows.push(row);
    }
    return rows;
  }

  // ---------------- الواجهة العامة للقراءة: ملف xlsx -> مصفوفة صفوف (أول ورقة) ----------------
  // أوراق المصنف بترتيبها الظاهر في Excel (وليس بأسماء ملفاتها الداخلية)
  async function _sheetsOf(zip){
    const out = [];
    try{
      const wb = await zip.getText('xl/workbook.xml'), rel = zip.hasFile('xl/_rels/workbook.xml.rels') ? await zip.getText('xl/_rels/workbook.xml.rels') : '';
      const rmap = {};
      if(rel){ const rd = new DOMParser().parseFromString(rel, 'application/xml'); const rs = rd.getElementsByTagName('Relationship'); for(let i = 0; i < rs.length; i++) rmap[rs[i].getAttribute('Id')] = rs[i].getAttribute('Target') || ''; }
      if(wb){
        const d = new DOMParser().parseFromString(wb, 'application/xml'), sh = d.getElementsByTagName('sheet');
        for(let i = 0; i < sh.length; i++){
          const rid = sh[i].getAttribute('r:id') || sh[i].getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
          let tg = rmap[rid] || ''; if(!tg) continue;
          tg = tg.replace(/^\//, ''); if(!tg.startsWith('xl/')) tg = 'xl/' + tg;
          if(zip.hasFile(tg)) out.push({name: sh[i].getAttribute('name') || ('Sheet' + (i + 1)), path: tg, hidden: !!sh[i].getAttribute('state') && sh[i].getAttribute('state') !== 'visible'});
        }
      }
    }catch(_){}
    if(!out.length){
      zip.fileNames().filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/(\d+)\.xml$/)[1]) - Number(b.match(/(\d+)\.xml$/)[1]))
        .forEach((n, i) => out.push({name: 'Sheet' + (i + 1), path: n, hidden: false}));
    }
    return out;
  }
  // opts.pickSheet(sheets) → فهرس الورقة المختارة (أو null للإلغاء) حين يحوي المصنف أكثر من ورقة
  async function readWorkbookFile(file, opts){
    opts = opts || {};
    const buf = await file.arrayBuffer();
    const zip = await readZip(buf);
    const sharedStringsXml = zip.hasFile('xl/sharedStrings.xml') ? await zip.getText('xl/sharedStrings.xml') : null;
    const sharedStrings = parseSharedStrings(sharedStringsXml);
    const sheets = await _sheetsOf(zip);
    if(!sheets.length) throw new Error('no_sheet_found');
    let idx = 0;
    const vis = sheets.filter(x => !x.hidden);
    if(typeof opts.sheetIndex === 'number' && vis[opts.sheetIndex]) idx = sheets.indexOf(vis[opts.sheetIndex]);
    else if(vis.length > 1 && typeof opts.pickSheet === 'function'){
      const r = await opts.pickSheet(vis.map(x => x.name));
      if(r === null || r === undefined) return null;
      idx = sheets.indexOf(vis[r]);
    } else if(vis.length) idx = sheets.indexOf(vis[0]);
    const sheetXml = await zip.getText(sheets[idx].path);
    if(!sheetXml) throw new Error('no_sheet_found');
    const rows = parseSheetRows(sheetXml, sharedStrings);
    rows.sheetName = sheets[idx].name;
    return rows;
  }

  // أسماء الأوراق الظاهرة بترتيبها في Excel (لشاشة الاستيراد)
  async function listSheets(file){
    const zip = await readZip(await file.arrayBuffer());
    return (await _sheetsOf(zip)).filter(x => !x.hidden).map(x => x.name);
  }
  return { writeWorkbook, downloadWorkbook, crc32, buildZip, colLetter, readWorkbookFile, listSheets, readZip };
})();
window.XLSXLite = XLSXLite;
