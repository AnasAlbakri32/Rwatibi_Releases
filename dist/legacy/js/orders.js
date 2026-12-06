// أوامر الشهر الرسمية: أمر قيد الاستحقاق، أمر صرف الرواتب، أمر تسديد الاستقطاعات، أمر تسديد السلف
// المستند يعرض قيود الشهر المحتسبة كما هي (لا يغيّر الحسابات ولا المبالغ)، بنفس إطار سند القيد الرسمي وتفقيطه
// يعتمد على entrydoc.js (rwbAmountWords) وqr.js (QR)، ويُحمَّل عند الطلب فقط
(function(){
  const B = '1px solid #222';
  const E = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const N = n => Math.round(Number(n) || 0).toLocaleString('en-US');
  const D = iso => { const m = String(iso || '').slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[1]}/${m[2]}/${m[3]}` : (iso || ''); };
  const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  const ML = m => { const [y, mo] = String(m || '').split('-'); return mo ? `${NAMES[Number(mo) - 1]} ${y}` : ''; };

  const TITLES = { accrual: 'أمر قيد استحقاق الرواتب', saldisb: 'أمر صرف الرواتب', deddisb: 'أمر تسديد الاستقطاعات', repay: 'أمر تسديد السلف' };
  const SIGS = { accrual: ['المنظم', 'المحاسب', 'المدقق', 'مدير الحسابات', 'رئيس الدائرة'], saldisb: ['المنظم', 'المحاسب', 'المدقق', 'مدير الحسابات', 'الآمر بالصرف'],
    deddisb: ['المنظم', 'المحاسب', 'المدقق', 'مدير الحسابات', 'الآمر بالصرف'], repay: ['المنظم', 'المحاسب', 'المدقق', 'مدير الحسابات', 'رئيس الدائرة'] };

  function qrSvg(text, px){
    if(typeof QR === 'undefined') return '';
    for(let i = 0; i < 4; i++){
      try{ const { size } = QR.generate(text, 'L'); return QR.toSVG(text, { moduleSize: Math.max(1, Math.floor(px / (size + 8))), border: 4, dark: '#1E2A5E', light: '#FFFFFF', ecLevel: 'L' }); }
      catch(_){ text = text.slice(0, Math.floor(text.length * 0.7)); }
    }
    return '';
  }
  const th = 'border:' + B + ';padding:6px;font-size:12px;font-weight:800;background:#e9e9e9;text-align:center';
  const td = 'border:' + B + ';padding:5px 7px;font-size:12px';
  function table(head, body, foot){
    return '<table style="width:100%;border-collapse:collapse;margin-bottom:8px"><thead><tr>' + head.map(h => '<th style="' + th + '">' + h + '</th>').join('') + '</tr></thead><tbody>' +
      body.map(r => '<tr>' + r.map(c => '<td style="' + td + ';' + (c && c.n ? 'text-align:center" dir="ltr' : '') + '">' + (c && c.v !== undefined ? c.v : (c == null ? '' : c)) + '</td>').join('') + '</tr>').join('') +
      (foot ? '<tr style="background:#f1f1f1">' + foot.map(c => '<td style="' + td + ';font-weight:900;text-align:center"' + (c && c.span ? ' colspan="' + c.span + '"' : '') + (c && c.n ? ' dir="ltr"' : '') + '>' + (c && c.v !== undefined ? c.v : c) + '</td>').join('') + '</tr>' : '') + '</tbody></table>';
  }
  const n = v => ({ v: N(v), n: true });
  const c = v => ({ v: E(v), n: true });

  // o: { kind, month, no, date, org:{org,region,directorate,logo}, accName(code), lines:[{account,side,amount}], count, detail:{head, rows, foot}, summary:[[label, value]], note }
  window.rwbOrderHtml = function(o){
    const k = o.kind, title = TITLES[k] || 'أمر', org = o.org || {};
    const deb = o.lines.filter(l => l.side === 'debit').reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const cre = o.lines.filter(l => l.side === 'credit').reduce((s, l) => s + (Number(l.amount) || 0), 0);
    const total = o.total != null ? o.total : deb;
    const words = typeof window.rwbAmountWords === 'function' ? window.rwbAmountWords(total) : '';
    const qr = qrSvg(['RWB1', 'ORD', k, o.month, o.no || '', o.date || '', N(total), o.lines.map(l => l.account + (l.side === 'debit' ? 'D' : 'C') + Math.round(l.amount)).join(';')].join('|'), 70);
    const logo = org.logo ? '<img src="' + org.logo + '" style="width:66px;height:66px;object-fit:contain;display:block;margin:0 auto">' : '';
    const box = (a, b) => '<tr><td style="border:' + B + ';padding:3px 8px;font-weight:700;font-size:11.5px;background:#f1f1f1;white-space:nowrap">' + a + '</td><td style="border:' + B + ';padding:3px 10px;font-weight:700;font-size:12.5px;min-width:96px;text-align:center" dir="ltr">' + (b || '&nbsp;') + '</td></tr>';
    const head = '<div style="display:grid;grid-template-columns:1fr 90px 1fr;align-items:start;column-gap:10px">' +
      '<div style="line-height:1.85;font-size:13px"><div style="font-weight:800">جمهورية العراق</div><div style="font-weight:700">' + E(org.org || 'رواتبي') + '</div>' + (org.directorate ? '<div>' + E(org.directorate) + '</div>' : '') + (org.region ? '<div>' + E(org.region) + '</div>' : '') + '<div>قسم الحسابات</div></div>' +
      '<div>' + logo + '</div>' +
      '<div style="display:flex;justify-content:flex-end;align-items:flex-start;gap:10px"><table style="border-collapse:collapse">' + box('رقم الأمر', E(o.no || '')) + box('التاريخ', D(o.date)) + box('شهر الرواتب', E(ML(o.month))) + '</table>' +
      '<div style="line-height:0;border:' + B + ';padding:2px">' + qr + '</div></div></div>' +
      '<div style="text-align:center;margin:12px 0 10px"><span style="display:inline-block;border:3px double #222;padding:5px 48px;font-size:22px;font-weight:900;background:#f3f3f3">' + title + '</span></div>';
    const body = '<p style="font-size:13.5px;line-height:2;margin:4px 2px 10px;text-align:justify">' + o.text.replace('{T}', '<b dir="ltr">' + N(total) + '</b>').replace('{W}', '<b>' + E(words) + '</b>') + '</p>';
    const summary = o.summary && o.summary.length ? '<table style="width:100%;border-collapse:collapse;margin-bottom:8px;table-layout:fixed"><tr>' + o.summary.map(s => '<td style="border:' + B + ';padding:5px 8px;text-align:center"><div style="font-size:11px;font-weight:700;color:#444">' + s[0] + '</div><div style="font-size:14px;font-weight:900" dir="ltr">' + s[1] + '</div></td>').join('') + '</tr></table>' : '';
    const detail = o.detail && o.detail.rows.length ? '<div style="font-weight:900;font-size:12.5px;margin:6px 2px 4px">' + o.detail.title + '</div>' + table(o.detail.head, o.detail.rows, o.detail.foot) : '';
    let acc;
    if(o.merged){
      acc = table(['ت', 'رمز الحساب', 'اسم الحساب', 'المبلغ'], o.lines.map((l, i) => [c(i + 1), c(l.account), E(o.accName(l.account)), n(l.amount)]), [{ v: 'المجموع', span: 3 }, { v: N(total), n: true }]);
    } else {
      acc = table(['ت', 'رمز الحساب', 'اسم الحساب', 'مدين', 'دائن'], o.lines.map((l, i) => [c(i + 1), c(l.account), E(o.accName(l.account)), l.side === 'debit' ? n(l.amount) : '', l.side === 'credit' ? n(l.amount) : '']),
        [{ v: 'المجموع', span: 3 }, { v: N(deb), n: true }, { v: N(cre), n: true }]);
    }
    const accBlock = '<div style="font-weight:900;font-size:12.5px;margin:6px 2px 4px">' + (o.merged ? 'الحسابات الدائنة (مقيّدة ضمن قيد استحقاق رواتب الشهر)' : 'التوجيه المحاسبي') + '</div>' + acc +
      '<div style="border:' + B + ';padding:6px 10px;font-size:12.5px;font-weight:800;margin-bottom:6px"><span style="font-weight:900">المبلغ كتابة:</span> ' + E(words) + '</div>' +
      (o.note ? '<div style="font-size:11.5px;color:#333;margin:2px 2px 6px;white-space:pre-line">' + E(o.note) + '</div>' : '');
    // التواقيع بلا حدود، وبمسافة واسعة عن آخر سطر في الأمر
    const sig = '<table style="width:100%;border-collapse:collapse;margin-top:56px;table-layout:fixed"><tr>' + (SIGS[k] || SIGS.accrual).map(s => '<td style="border:0;height:80px;vertical-align:top;text-align:center;padding:4px;font-weight:800;font-size:12.5px">' + s + '<div style="font-weight:400;font-size:10.5px;color:#666;margin-top:48px">الاسم والتوقيع</div></td>').join('') +
      '<td style="width:86px;border:0;text-align:center;vertical-align:middle"><div style="width:62px;height:62px;border:1.5px dashed #888;border-radius:50%;margin:0 auto;font-size:10px;color:#888;display:flex;align-items:center;justify-content:center">موضع الختم</div></td></tr></table>';
    return '<div style="max-width:790px;margin:0 auto;color:#111;font-size:13px;border:4px double #222;padding:5px;background:#fff"><div style="border:' + B + ';padding:14px 16px 12px;position:relative">' +
      head + body + summary + detail + accBlock + sig + '</div></div>';
  };
  window.rwbOrderTitles = TITLES;
  window.rwbOrderMonth = ML;
})();
