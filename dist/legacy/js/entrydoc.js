// سند القيد بالصيغة الرسمية (استحقاق / صرف رواتب / صرف استقطاعات / استرداد سلف / يومية): منقول حرفياً من entrydoc.js بالبرنامج السابق
// إطار مزدوج، ترويسة (جمهورية العراق + الجهة + الشعار + رقم وتاريخ المستند + QR)، عنوان، بيانات القيد، جدول الحسابات، المجاميع بالأرقام والكتابة (تفقيط)، خمس تواقيع وموضع الختم.
// البيئة (الدوال العامة بالبرنامج السابق) تُهيّأ هنا، والقيم المتغيرة (الجهة، الشعار، الدليل المحاسبي) تُمرَّر عبر window.__rwbVoucherEnv
(function(){
  const currentLang = 'ar';
  const T = { app_title: 'رواتبي', sig_preparer: 'المنظم', sig_accountant: 'المحاسب', sig_auditor: 'المدقق', sig_accounts_manager: 'مدير الحسابات', sig_general_manager: 'المدير العام',
    party_name: 'اسم الجهة (الدافعة/المستفيدة)', entry_notes: 'الملاحظات' };
  const t = k => T[k] || k;
  const fmtDate = iso => { if(!iso) return ''; const s = String(iso).slice(0,10); const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/); return m ? `${m[3]}/${m[2]}/${m[1]}` : s; };
  const fmt3 = n => (n||0).toLocaleString('en-US', {minimumFractionDigits:3, maximumFractionDigits:3});
  const entryTotal = (e, side) => e.lines.filter(l => l.side === side).reduce((s, l) => s + (Number(l.amount)||0), 0);
  const accountName = acc => !acc ? '' : (acc['name_' + currentLang] && acc['name_' + currentLang].trim() ? acc['name_' + currentLang] : (acc.name_ar || ''));
  const NAMES = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
  const monthLabel = m => { if(!m) return ''; const [y, mo] = m.split('-'); const n = Number(mo); return `${n} - ${NAMES[n - 1]} ${y}`; };
  const pc = () => ({primary:'#1E2A5E'});
  function documentQrSvg(payloadText, sizePx){
    sizePx = sizePx || 84; let text = payloadText;
    for(let attempt = 0; attempt < 4; attempt++){
      try{ const {size} = QR.generate(text, 'L'); const moduleSize = Math.max(1, Math.floor(sizePx / (size + 8)));
        return QR.toSVG(text, {moduleSize, border:4, dark:pc().primary, light:'#FFFFFF', ecLevel:'L'});
      }catch(e){ text = text.slice(0, Math.floor(text.length * 0.7)); }
    }
    return '';
  }
  const env = () => window.__rwbVoucherEnv || {};
  Object.defineProperty(window, '__rwbVoucherAccounts', { configurable: true, get: () => env().accounts || [] });

  const lg = () => (typeof currentLang !== 'undefined' && currentLang) || 'ar';
  const L = (a, e) => lg() === 'en' ? e : a;
  const B = '1px solid #222';
  const E = v => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  // ---------- التفقيط ----------
  const AO = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة', 'عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const AT = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const AH = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
  function ar999(n){
    const p = [], h = Math.floor(n / 100), r = n % 100;
    if(h) p.push(AH[h]);
    if(r){ if(r < 20) p.push(AO[r]); else { const o = r % 10; if(o) p.push(AO[o]); p.push(AT[Math.floor(r / 10)]); } }
    return p.join(' و');
  }
  function arScale(n, one, two, few, many){
    if(n === 1) return one; if(n === 2) return two;
    const w = ar999(n);
    return w + ' ' + (n >= 3 && n <= 10 ? few : many);
  }
  function arInt(n){
    if(n === 0) return 'صفر';
    const parts = [], bil = Math.floor(n / 1e9), mil = Math.floor(n / 1e6) % 1000, th = Math.floor(n / 1e3) % 1000, rest = n % 1000;
    if(bil) parts.push(arScale(bil, 'مليار', 'ملياران', 'مليارات', 'مليار'));
    if(mil) parts.push(arScale(mil, 'مليون', 'مليونان', 'ملايين', 'مليون'));
    if(th) parts.push(arScale(th, 'ألف', 'ألفان', 'آلاف', 'ألف'));
    if(rest) parts.push(ar999(rest));
    return parts.join(' و');
  }
  const EO = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
  const ET = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
  function en999(n){ const p = [], h = Math.floor(n / 100), r = n % 100; if(h) p.push(EO[h] + ' hundred'); if(r){ if(r < 20) p.push(EO[r]); else p.push(ET[Math.floor(r / 10)] + (r % 10 ? '-' + EO[r % 10] : '')); } return p.join(' '); }
  function enInt(n){
    if(n === 0) return 'zero';
    const S = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']], p = [];
    S.forEach(([v, nm]) => { const q = Math.floor(n / v) % 1000; if(q) p.push(en999(q) + ' ' + nm); });
    if(n % 1000) p.push(en999(n % 1000));
    return p.join(' ');
  }
  window.rwbAmountWords = function(v){
    v = Math.round((Number(v) || 0) * 1000) / 1000;
    const iq = Math.floor(v), fils = Math.round((v - iq) * 1000);
    if(lg() === 'en') return 'Only ' + enInt(iq) + ' Iraqi Dinars' + (fils ? ' and ' + enInt(fils) + ' fils' : '') + ' only';
    return 'فقط ' + arInt(iq) + ' دينار عراقي' + (fils ? ' و' + arInt(fils) + ' فلس' : '') + ' لا غير';
  };

  const KINDS = {
    accrual: ['قيد استحقاق رواتب', 'Salary Accrual Entry'],
    saldisb: ['قيد صرف رواتب', 'Salary Disbursement Entry'],
    deddisb: ['قيد صرف استقطاعات', 'Deductions Disbursement Entry'],
    repay: ['قيد استرداد سلف', 'Advance Repayment Entry'],
    daily: ['قيد يومية', 'Journal Entry']
  };
  function kindOf(e){ return e.entry_kind || (e.accrual_month ? 'accrual' : 'daily'); }

  function frame(inner){
    return '<div style="max-width:790px;margin:0 auto;color:#111;font-size:13px;border:4px double #222;padding:5px;background:#fff"><div style="border:' + B + ';padding:14px 16px 12px;position:relative">' + inner + '</div></div>';
  }
  function header(entry, title, sub, qr){
    const org = window.__orgName || t('app_title'), region = window.__accountingRegion || '', dir = window.__directorateName || '';
    const logo = window.__logoBase64 ? '<img src="' + window.__logoBase64 + '" style="width:66px;height:66px;object-fit:contain;display:block;margin:0 auto">' : '';
    const box = (k, v) => '<tr><td style="border:' + B + ';padding:3px 8px;font-weight:700;font-size:11.5px;background:#f1f1f1;white-space:nowrap">' + k + '</td><td style="border:' + B + ';padding:3px 10px;font-weight:700;font-size:12.5px;min-width:96px;text-align:center" dir="ltr">' + (v || '&nbsp;') + '</td></tr>';
    return '<div style="display:grid;grid-template-columns:1fr 90px 1fr;align-items:start;column-gap:10px">' +
      '<div style="line-height:1.85;font-size:13px"><div style="font-weight:800">' + L('جمهورية العراق', 'Republic of Iraq') + '</div><div style="font-weight:700">' + E(org) + '</div>' + (dir ? '<div>' + E(dir) + '</div>' : '') + (region ? '<div>' + E(region) + '</div>' : '') + '</div>' +
      '<div>' + logo + '</div>' +
      '<div style="display:flex;justify-content:flex-end;align-items:flex-start;gap:10px"><table style="border-collapse:collapse">' + box(L('رقم المستند', 'Doc. No.'), entry.entry_no || ('#' + (entry.id || ''))) + box(L('التاريخ', 'Date'), fmtDate(entry.date)) + (entry.doc_no ? box(L('رقم الوثيقة', 'Ref. No.'), E(entry.doc_no)) : '') + '</table>' +
      '<div style="line-height:0;border:' + B + ';padding:2px">' + qr + '</div></div></div>' +
      '<div style="text-align:center;margin:12px 0 12px"><span style="display:inline-block;border:3px double #222;padding:5px 48px;font-size:22px;font-weight:900;background:#f3f3f3">' + title + '</span>' + (sub ? '<div style="margin-top:5px;font-weight:700;font-size:13px">' + sub + '</div>' : '') + '</div>';
  }
  function rows(list){
    return '<table style="width:100%;border-collapse:collapse;margin-bottom:8px">' + list.filter(Boolean).map(r => '<tr><td style="border:' + B + ';padding:6px 10px;font-weight:800;font-size:12px;background:#f1f1f1;width:22%;white-space:nowrap">' + r[0] + '</td><td style="border:' + B + ';padding:6px 10px;font-size:12.5px;' + (r[2] ? 'font-weight:700' : '') + '">' + (r[1] || '&nbsp;') + '</td></tr>').join('') + '</table>';
  }
  function accounts(entry, td, tc, words){
    const th = 'border:' + B + ';padding:6px;font-size:12px;font-weight:800;background:#e9e9e9;text-align:center';
    const cell = 'border:' + B + ';padding:6px 7px;font-size:12px';
    const nm = l => { const a = window.__rwbVoucherAccounts.find(x => x.code === l.account); return a ? accountName(a) : ''; };
    const body = entry.lines.map((l, i) => '<tr><td style="' + cell + ';text-align:center;width:30px">' + (i + 1) + '</td><td style="' + cell + '">' + E(l.details || '') + '</td><td style="' + cell + '">' + E(nm(l)) + '</td><td style="' + cell + ';text-align:center;width:90px" dir="ltr">' + E(l.account) + '</td><td style="' + cell + ';text-align:center;width:110px" dir="ltr">' + (l.side === 'credit' ? fmt3(l.amount) : '') + '</td><td style="' + cell + ';text-align:center;width:110px" dir="ltr">' + (l.side === 'debit' ? fmt3(l.amount) : '') + '</td></tr>').join('');
    return '<table style="width:100%;border-collapse:collapse"><thead><tr><th style="' + th + '">#</th><th style="' + th + '">' + L('التفاصيل', 'Details') + '</th><th style="' + th + '">' + L('اسم الحساب', 'Account name') + '</th><th style="' + th + '">' + L('رقم الدليل المحاسبي', 'Account code') + '</th><th style="' + th + '">' + L('مبلغ الدائن', 'Credit') + '</th><th style="' + th + '">' + L('مبلغ المدين', 'Debit') + '</th></tr></thead><tbody>' + body +
      '<tr style="background:#f1f1f1"><td colspan="4" style="' + cell + ';font-weight:900;text-align:center">' + L('المجموع', 'Total') + '</td><td style="' + cell + ';text-align:center;font-weight:900" dir="ltr">' + fmt3(tc) + '</td><td style="' + cell + ';text-align:center;font-weight:900" dir="ltr">' + fmt3(td) + '</td></tr>' +
      '<tr><td colspan="6" style="' + cell + ';font-weight:800"><span style="font-weight:900">' + L('المجموع كتابة', 'Total in words') + ':</span> ' + words + '</td></tr></tbody></table>';
  }
  function signatures(){
    const cell = l => '<td style="border:' + B + ';height:74px;vertical-align:top;text-align:center;padding:5px 4px;font-weight:800;font-size:12px">' + l + '<div style="font-weight:400;font-size:10.5px;color:#666;margin-top:46px">' + L('الاسم والتوقيع', 'Name & signature') + '</div></td>';
    return '<table style="width:100%;border-collapse:collapse;margin-top:8px;table-layout:fixed"><tr>' + [t('sig_preparer'), t('sig_accountant'), t('sig_auditor'), t('sig_accounts_manager'), t('sig_general_manager')].map(cell).join('') +
      '<td style="width:86px;border:' + B + ';text-align:center;vertical-align:middle"><div style="width:62px;height:62px;border:1.5px dashed #888;border-radius:50%;margin:0 auto;font-size:10px;color:#888;display:flex;align-items:center;justify-content:center">' + L('موضع الختم', 'Stamp here') + '</div></td></tr></table>';
  }

  window.journalVoucherHtml = function(entry){
    const td = entryTotal(entry, 'debit'), tc = entryTotal(entry, 'credit');
    const k = kindOf(entry), kl = (KINDS[k] || KINDS.daily)[lg() === 'en' ? 1 : 0];
    const org = window.__orgName || t('app_title'), region = window.__accountingRegion || '';
    const qrText = [org, region, entry.entry_no || ('#' + entry.id), kl, entry.date, entry.doc_no || '', (entry.description || '').slice(0, 60), 'D:' + fmt3(td), 'C:' + fmt3(tc),
      entry.lines.slice(0, 10).map(l => l.account + (l.side === 'debit' ? 'D' : 'C') + fmt3(l.amount)).join(';')].filter(Boolean).join('\n');
    const qr = typeof documentQrSvg === 'function' ? documentQrSvg(qrText, 70) : '';
    return frame(
      header(entry, L('سند قيد', 'Journal Voucher'), kl, qr) +
      rows([[L('البيان', 'Statement'), E(entry.description || '')], entry.party_name ? [t('party_name'), E(entry.party_name)] : null,
        entry.accrual_month ? [L('شهر الرواتب', 'Payroll month'), typeof monthLabel === 'function' ? monthLabel(entry.accrual_month) : E(entry.accrual_month), true] : null,
        entry.notes ? [t('entry_notes'), '<span style="white-space:pre-line">' + E(entry.notes) + '</span>'] : null]) +
      accounts(entry, td, tc, window.rwbAmountWords(td)) + signatures());
  };

})();
