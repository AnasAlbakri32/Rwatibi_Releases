// الاستمارة التقاعدية الموحدة (بلديات نينوى) — نفس تصميم الاستمارة وحساباتها في البرنامج السابق (retire_form.js)
// تُفتح لموظف من «بيانات الموظف» أو «المتقاعدين»، وتُملأ تلقائياً من بياناته، وتُحفظ مسودة لكل موظف
R.views.retireform = (function(){
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const ORD = ['الأولى', 'الثانية', 'الثالثة', 'الرابعة', 'الخامسة', 'السادسة', 'السابعة', 'الثامنة', 'التاسعة', 'العاشرة'];
  const EDU = ['أمي', 'ابتدائية', 'متوسطة', 'إعدادية', 'دبلوم', 'بكالوريوس', 'دبلوم عالي', 'ماجستير', 'دكتوراه'];
  const DEPTS = ['مقر المديرية', 'بلدية الحضر', 'بلدية القيارة', 'بلدية الحمدانية', 'بلدية الشيخان', 'بلدية النمرود', 'بلدية القوش', 'بلدية الشمال', 'بلدية الكوير', 'بلدية العدنانية', 'بلدية القحطانية', 'بلدية البعاج', 'بلدية الشورة', 'بلدية القيروان', 'بلدية المحلبية', 'بلدية العياضية', 'بلدية زيلكان (الفاروق)', 'بلدية التل', 'بلدية برطلة', 'بلدية ربيعة', 'بلدية سنجار', 'بلدية حمام العليل', 'بلدية فايدة', 'بلدية بعشيقة', 'بلدية وانه', 'بلدية قراج', 'بلدية ديبكة', 'بلدية تلكيف', 'بلدية زمار', 'بلدية مخمور'];
  const ALLOW = [['حرفية', 'craft_allowance'], ['مهنية', 'professional_allowance'], ['نقل', ''], ['أطفال', 'children_allowance'], ['زوجية', 'marriage_allowance'], ['شهادة', 'cert_allowance'], ['هندسية', 'engineering_allowance'], ['قانونية', ''], ['اخرى', '*']];

  const CSS = `
  .rf-wrap{--rf-line:#1f2937}
  .rf-bar{display:flex;flex-wrap:wrap;gap:10px;align-items:flex-end;margin-bottom:12px}
  .rf-bar .field{margin:0;min-width:260px;flex:1}
  .rf-legend{font-size:12px;color:var(--ink-2,#64748b);display:flex;gap:14px;align-items:center;margin:6px 2px 12px}
  .rf-legend i{display:inline-block;width:14px;height:14px;border-radius:3px;border:1px solid #888;vertical-align:-3px;margin-inline-end:5px}
  .rf-page{background:#fff;color:#111;width:100%;max-width:1100px;margin:0 auto 18px;border:2px solid #000;padding:22px 24px 34px;position:relative;box-sizing:border-box;border-radius:6px;box-shadow:0 2px 14px rgba(0,0,0,.10);font-family:inherit}
  .rf-page *{box-sizing:border-box}
  .rf-title{text-align:center;font-size:18pt;font-weight:800;margin:0 0 14px;text-decoration:underline}
  .rf-sec{background:#e0e7ff;padding:6px 10px;border-right:4px solid #1e1b4b;font-weight:700;font-size:1rem;color:#1e1b4b;margin:14px 0 10px}
  .rf-sec2{text-align:center;font-weight:800;text-decoration:underline;margin:8px 0 6px;font-size:1.1em}
  .rf-row{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:10px}
  .rf-g{display:flex;flex-direction:column;flex:1;min-width:110px}
  .rf-g>label,.rf-ig>label{font-size:.9rem;font-weight:700;margin-bottom:4px;text-align:center;color:#333}
  .rf-g>label.req::after,.rf-ig>label.req::after{content:" *";color:#d00}
  .rf-grid{display:grid;gap:10px;margin-bottom:10px}
  .rf-c7{grid-template-columns:repeat(7,1fr)}.rf-c5{grid-template-columns:repeat(5,1fr)}.rf-c6{grid-template-columns:repeat(6,1fr)}.rf-c4{grid-template-columns:repeat(4,1fr)}
  .rf-ig{display:flex;flex-direction:column}
  .rf-page input,.rf-page select{border:1px solid #333;padding:4px 6px;text-align:center;background:#fcfcfc!important;color:#111!important;-webkit-text-fill-color:#111!important;box-shadow:none;height:34px;font-size:11pt;font-family:inherit;border-radius:4px;outline:none;width:100%}
  .rf-page input:focus,.rf-page select:focus{border-color:#4338ca;box-shadow:0 0 0 2px rgba(67,56,202,.2)}
  .rf-page input.rf-auto,.rf-page select.rf-auto{background:#e8f7ec!important;border-color:#2f9e57}
  .rf-page input.rf-need,.rf-page select.rf-need{border-color:#d97706;background:#fff8ec!important}
  .rf-page input:disabled,.rf-page select:disabled{background:#eee;color:#888}
  .rf-page table{width:100%;border-collapse:collapse;margin:8px 0}
  .rf-page th,.rf-page td{border:1px solid #000;padding:3px;text-align:center;font-weight:700}
  .rf-page th{background:#f3f4f6;height:32px;font-size:11pt}
  .rf-page td input,.rf-page td select{border:none;height:30px;background:transparent!important;padding:2px}
  .rf-page td input.rf-auto,.rf-page td select.rf-auto{background:#e8f7ec!important}
  .rf-p34 input{background:#d9e2f3!important;font-weight:700}
  .rf-page input::placeholder{color:#888!important;-webkit-text-fill-color:#888!important}
  .rf-page select{appearance:auto;-webkit-appearance:menulist}
  .rf-page td select{min-width:64px;padding:0}
  .rf-box{background:#f5f3ff;border:1px solid #ddd6fe;padding:10px;border-radius:6px;margin:10px 0}
  .rf-disp{border:2px solid #000;height:40px;display:flex;align-items:center;justify-content:center;background:#fdfdfd;font-size:20px;font-weight:800}
  .rf-photo{width:100px;height:130px;border:1.5px solid #000;float:left;display:flex;align-items:center;justify-content:center;font-size:10pt;font-weight:700;text-align:center;cursor:pointer;background:#fafafa;overflow:hidden}
  .rf-photo img{width:100%;height:100%;object-fit:cover}
  .rf-pn{position:absolute;bottom:10px;left:20px;font-weight:700;color:#555;font-size:11.5pt}
  .rf-x{width:38px;padding:0!important}.rf-del{background:#fee2e2;color:#b91c1c;border:1px solid #fca5a5;border-radius:4px;cursor:pointer;width:28px;height:26px;font-size:12px;line-height:1}.rf-del:hover{background:#fecaca}
  .rf-page input.rf-ocr,.rf-page select.rf-ocr{background:#e3efff!important;border-color:#3b82f6!important}
  .rf-add{background:#2563eb;color:#fff;border:none;padding:3px 12px;border-radius:4px;font-size:10pt;cursor:pointer;font-family:inherit}
  .rf-mo{display:block;font-size:10px;color:#666;font-weight:400}
  .rf-sig{margin-top:50px;display:grid;grid-template-columns:repeat(5,1fr);gap:10px;font-weight:700;text-align:center;font-size:11pt}
  .rf-note{margin-top:40px;text-align:center;border-top:1px dashed #000;padding-top:14px;font-weight:700;color:#c0392b;font-size:11pt}
  .rf-v{display:block;min-height:22px;border-bottom:1px solid #999;padding:1px 4px;text-align:center;font-weight:700;font-size:11pt}
  @media(max-width:900px){.rf-c7,.rf-c6,.rf-c5,.rf-c4{grid-template-columns:repeat(2,1fr)}.rf-page{padding:14px 10px 34px}}
  @media print{.rf-page{box-shadow:none!important;max-width:none!important;width:100%!important;margin:0!important;border:2px solid #000!important;page-break-after:always;break-after:page;border-radius:0}.rf-page:last-child{page-break-after:auto}.rf-add,.rf-nopr{display:none!important}}`;

  // ---------- أدوات بيانات ----------
  const dmy = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; };
  const money = n => (Number(n) || 0) ? Math.round(Number(n)).toLocaleString('en-US') : '';
  const digits = s => String(s == null ? '' : s).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  function words(name){
    const out = []; String(name || '').trim().split(/\s+/).filter(Boolean).forEach(w => { if((w === 'الله' || w === 'الدين') && out.length) out[out.length - 1] += ' ' + w; else out.push(w); });
    return out;
  }
  const triple = (nm, parent) => { const w = words(nm); if(w.length >= 3 || !w.length) return String(nm || '').trim(); return [String(nm).trim()].concat(words(parent).slice(0, 3 - w.length)).join(' '); };
  // تقسيم الاسم مع مراعاة الأسماء المركبة (rwbNameWords بالبرنامج السابق)
  function rwbNameWords(name){
    const raw = String(name == null ? '' : name).trim().replace(/\s+/g, ' ').split(' ').filter(Boolean);
    const PRE = new Set(['عبد', 'ابو', 'أبو', 'أبي', 'ابي', 'ام', 'أم']);
    const SUF = /^(الله|الدين|الاسلام|الإسلام|الهادي)$/;
    const out = [];
    for(let i = 0; i < raw.length; i++){
      let w = raw[i];
      if(PRE.has(w) && i + 1 < raw.length){ w += ' ' + raw[++i]; }
      else if(out.length && SUF.test(w)){ out[out.length - 1] += ' ' + w; continue; }
      out.push(w);
    }
    return out;
  }
  const toast = (m, k) => R.toast(m, k);
  let state = {no: '', src: null};
  // ---------- بناء الاستمارة ----------
  function inp(k, o){ o = o || {}; return '<input data-k="' + k + '" type="text"' + (o.req ? ' data-req="1"' : '') + (o.ph ? ' placeholder="' + o.ph + '"' : '') + (o.max ? ' maxlength="' + o.max + '"' : '') + (o.cls ? ' class="' + o.cls + '"' : '') + (o.dir ? ' style="direction:ltr"' : '') + (o.dis ? ' disabled' : '') + (o.list ? ' list="' + o.list + '"' : '') + (o.val ? ' value="' + E(o.val) + '"' : '') + '>'; }
  function sel(k, opts, o){ o = o || {}; return '<select data-k="' + k + '"' + (o.req ? ' data-req="1"' : '') + (o.on ? ' ' + o.on : '') + '><option value="">-- اختر --</option>' + opts.map(x => '<option>' + E(x) + '</option>').join('') + '</select>'; }
  const G = (lb, ctl, req) => '<div class="rf-g"><label' + (req ? ' class="req"' : '') + '>' + lb + '</label>' + ctl + '</div>';
  const IG = (lb, ctl, req) => '<div class="rf-ig"><label' + (req ? ' class="req"' : '') + '>' + lb + '</label>' + ctl + '</div>';
  const DM = 'يوم/شهر/سنة';
  const XB = '<td class="rf-nopr rf-x"><button type="button" class="rf-del" title="حذف السطر">✕</button></td>';
  const famRow = () => '<tr><td>' + inp('f0') + '</td><td><select data-k="f1"><option>ذكر</option><option>أنثى</option></select></td><td>' + inp('f2') + '</td><td>' + inp('f3', {ph: DM}) + '</td><td>' + inp('f4') + '</td><td>' + inp('f5') + '</td>' + XB + '</tr>';
  const sinRow = () => '<tr><td>' + inp('a0') + '</td><td>' + inp('a1', {ph: DM}) + '</td><td>' + inp('a2', {ph: DM}) + '</td><td>' + inp('a3') + '</td><td>' + inp('a4', {ph: DM}) + '</td>' + XB + '</tr>';
  const soutRow = () => '<tr><td>' + inp('o0') + '</td><td>' + inp('o1', {ph: DM}) + '</td><td>' + inp('o2', {ph: DM}) + '</td>' + XB + '</tr>';

  function pagesHtml(){
    const sal = []; for(let r = 0; r < 6; r++){ let h = '', i = ''; for(let c = 0; c < 6; c++){ const n = r * 6 + c; h += '<td style="background:#f1f5f9;font-size:12px">الشهر ' + (n + 1) + '<span class="rf-mo" id="rf-mo' + n + '"></span></td>'; i += '<td><input data-k="s' + n + '" class="rf-sal" type="text" placeholder="0"></td>'; } sal.push('<tr>' + h + '</tr><tr>' + i + '</tr>'); }
    const alw = ALLOW.map(([lb]) => '<tr><td style="width:30%;background:#fafafa;text-align:right;padding:3px 10px">' + lb + '</td><td><input data-k="al_' + lb + '" class="rf-alw" type="text" style="border:1px solid #999"></td></tr>').join('');
    const T34 = (a, b) => '<tr style="font-size:12px"><td>' + a + '</td><td>' + b + '</td></tr>';
    return `
    <div class="rf-page" id="rf-p1">
      <div class="rf-photo" id="rf-photo" title="اضغط لإضافة صورة">الصورة<br>(اختياري)</div><input type="file" id="rf-file" accept="image/*" style="display:none">
      <div class="rf-title">مديرية بلديات محافظة نينوى</div><div class="rf-title">استمارة التقاعد (المعلومات الشخصية للموظف)</div>
      <div class="rf-row">${G('الاسم الأول', inp('first', {req: 1}), 1)}${G('اسم الأب', inp('father', {req: 1}), 1)}${G('الاسم الجد', inp('grand', {req: 1}), 1)}${G('الاسم الرابع', inp('fourth', {req: 1}), 1)}${G('اللقب', inp('sur', {req: 1}), 1)}${G('تاريخ الولادة', inp('birth', {req: 1, ph: DM}), 1)}</div>
      <div class="rf-row">${G('محل الولادة', inp('bplace', {req: 1}), 1)}${G('اسم الأم', inp('mother', {req: 1}), 1)}${G('اسم أب الأم', inp('mfather', {req: 1}), 1)}${G('اسم جد الأم', inp('mgrand', {req: 1}), 1)}${G('الجنس', sel('gender', ['أنثى', 'ذكر'], {req: 1}), 1)}${G('الحالة الزوجية', sel('marital', ['أعزب', 'متزوج', 'مطلق', 'أرمل'], {req: 1}), 1)}</div>
      <div class="rf-row">${G('جنسية المحال', inp('nat', {req: 1, val: 'عراقية'}), 1)}${G('الهوية التعريفية', '<select data-k="idtype" data-req="1"><option value="national">البطاقة الوطنية</option><option value="civil">هوية الأحوال المدنية</option></select>', 1)}${G('الرقم الوطني الموحد', inp('natid', {req: 1, max: 12, dir: 1}), 1)}${G('المحافظة', inp('gov', {req: 1}), 1)}${G('القضاء أو الناحية', inp('qada', {req: 1}), 1)}${G('الحي', inp('hay'))}</div>
      <div class="rf-row">${G('وثيقة الإقامة', inp('resdoc'))}${G('رقم الموبايل', inp('phone', {req: 1, max: 11, dir: 1}), 1)}${G('رقم الهوية', inp('civid'))}${G('السجل', inp('civrec'))}${G('الصحيفة', inp('civpg'))}${G('أقرب نقطة دالة', inp('near'))}</div>
      <table id="rf-fam"><thead><tr><th>الاسم الثلاثي</th><th>الجنس</th><th>صلة القرابة</th><th>تاريخ الميلاد</th><th>المهنة</th><th>الرقم التقاعدي</th><th class="rf-nopr rf-x"></th></tr></thead><tbody>${famRow()}</tbody></table>
      <button type="button" class="rf-add" data-add="fam">+ إضافة فرد عائلة</button>
      <div class="rf-pn">1</div>
    </div>
    <div class="rf-page" id="rf-p2">
      <div style="border-bottom:2px solid #1e1b4b;padding-bottom:5px;margin-bottom:14px"><h2 style="margin:0;color:#1e1b4b;font-size:1.3rem">مديرية بلديات محافظة نينوى</h2><div style="color:#64748b">شعبة التقاعد</div></div>
      <div class="rf-sec">المعلومات الوظيفية للموظف</div>
      <div class="rf-grid rf-c7">${IG('التحصيل العلمي', '<select data-k="edu" data-req="1"><option value="">اختر...</option>' + EDU.map(x => '<option>' + x + '</option>').join('') + '</select>', 1)}${IG('الدرجة الوظيفية', '<select data-k="grade" data-req="1"><option value="">اختر...</option>' + ORD.map(x => '<option>' + x + '</option>').join('') + '</select>', 1)}${IG('المرحلة', '<select data-k="stage" data-req="1"><option value="">اختر...</option>' + Array.from({length: 11}, (_, i) => '<option>' + (i + 1) + '</option>').join('') + '</select>', 1)}${IG('العنوان الوظيفي', inp('title', {req: 1}), 1)}${IG('الرقم الوظيفي', inp('empno', {req: 1}), 1)}${IG('نسبة العجز', inp('disab', {ph: '0%'}))}${IG('الراتب الاسمي الأخير', inp('nominal', {req: 1}), 1)}</div>
      <div class="rf-grid rf-c5">${IG('تاريخ آخر علاوة', inp('lastinc', {req: 1, ph: DM}), 1)}${IG('رقم قرار تثبيت العمر', inp('ageno', {req: 1}), 1)}${IG('تاريخ القرار', inp('agedate', {req: 1, ph: DM}), 1)}${IG('الموظف متقاعد سابقاً', '<select data-k="prevret" data-req="1"><option>كلا</option><option>نعم</option></select>', 1)}${IG('سبب الإحالة', inp('retreason'))}</div>
      <div class="rf-box"><div class="rf-grid" style="grid-template-columns:1fr 3fr;margin:0">${IG('مصرف توطين الراتب الوظيفي', inp('bank', {req: 1, list: 'rf-banks'}) + '<datalist id="rf-banks"><option>الرافدين</option><option>الرشيد</option></datalist>', 1)}${IG('رقم الحساب المصرفي (IBAN)', inp('iban', {req: 1, ph: 'IQ00...', dir: 1}), 1)}</div></div>
      <div class="rf-sec">معلومات دائرة الموظف</div>
      <div class="rf-grid rf-c6">${IG('الوزارة', inp('min', {req: 1, val: 'البلديات والأشغال العامة'}), 1)}${IG('المديرية', inp('dir', {req: 1, val: 'بلديات نينوى'}), 1)}${IG('الدائرة', inp('dept', {req: 1, list: 'rf-depts'}) + '<datalist id="rf-depts">' + DEPTS.map(x => '<option>' + x + '</option>').join('') + '</datalist>', 1)}${IG('المحافظة', inp('dgov', {req: 1, val: 'نينوى'}), 1)}${IG('رقم (مدخل البيانات)', inp('enterno', {req: 1, max: 11, dir: 1}), 1)}${IG('البريد الإلكتروني', inp('email', {dir: 1}))}</div>
      <div class="rf-sec">معلومات تمديد الخدمة</div>
      <div class="rf-grid rf-c4">${IG('هل يوجد تمديد لخدمة الموظف؟', '<select data-k="hasext" data-req="1"><option>كلا</option><option>نعم</option></select>', 1)}${IG('نوع التمديد', inp('exttype', {dis: 1}))}${IG('عدد سنوات التمديد', inp('extyears', {dis: 1}))}${IG('عدد أشهر التمديد', inp('extmonths', {dis: 1}))}</div>
      <div class="rf-pn">2</div>
    </div>
    <div class="rf-page rf-p34" id="rf-p3">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div><div class="rf-sec2">أوامر التعيين والإحالة</div><table>${T34('رقم أمر التعيين', 'تاريخ التعيين')}<tr><td>${inp('appno', {req: 1})}</td><td>${inp('appdate', {req: 1, ph: DM})}</td></tr>${T34('رقم أمر الإحالة', 'تاريخ الإحالة')}<tr><td>${inp('refno', {req: 1})}</td><td>${inp('refdate', {req: 1, ph: DM})}</td></tr></table></div>
        <div><div class="rf-sec2">أوامر المباشرة والانفكاك</div><table><tr style="font-size:12px"><td>تاريخ المباشرة</td><td>رقم أمر المباشرة</td><td>التاريخ الفعلي</td></tr><tr><td>${inp('startdate', {req: 1, ph: DM})}</td><td>${inp('startno', {req: 1})}</td><td>${inp('startact', {ph: DM})}</td></tr><tr style="font-size:12px"><td>تاريخ الانفكاك</td><td>رقم أمر الانفكاك</td><td>التاريخ الفعلي</td></tr><tr><td>${inp('enddate', {req: 1, ph: DM})}</td><td>${inp('endno', {req: 1})}</td><td>${inp('endact', {ph: DM})}</td></tr></table></div>
      </div>
      <div class="rf-sec2" style="margin-top:10px">جدول راتب الموظف لآخر (36) شهراً</div>
      <table><tbody>${sal.join('')}</tbody></table>
      <div style="margin-top:26px;display:flex;justify-content:center"><div style="width:40%"><span style="font-weight:800;display:block;text-align:center">معدل الراتب الاسمي (36 شهراً)</span><div class="rf-disp" id="rf-avg">0</div></div></div>
      <div class="rf-pn">3</div>
    </div>
    <div class="rf-page rf-p34" id="rf-p4">
      <div class="rf-sec2" style="font-size:12.5pt">المخصصات الشهرية</div>
      <table><tbody>${alw}</tbody></table>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:15px;text-align:center;margin-top:12px">
        <div style="border:1px solid #ccc;padding:8px;border-radius:4px"><b>إجمالي المخصصات</b><div class="rf-disp" id="rf-tot" style="color:#1d4ed8">0</div></div>
        <div style="border:1px solid #ccc;padding:8px;border-radius:4px;background:#fffafa"><b style="color:#c00">الصافي النهائي</b><div class="rf-disp" id="rf-grand" style="color:#c00">0</div></div>
      </div>
      <div style="border:1.5px solid #000;padding:8px 12px;font-weight:800;border-radius:4px;display:flex;align-items:center;justify-content:space-between;margin-top:12px"><span>الإجازات المتراكمة أكثر من 180 يوم:</span><input data-k="leave180" type="text" style="width:35%;height:26px"></div>
      <div class="rf-pn">4</div>
    </div>
    <div class="rf-page" id="rf-p5">
      <div style="display:grid;grid-template-columns:1.6fr 1fr;gap:15px;margin-top:6px">
        <div><div class="rf-sec2" style="display:flex;justify-content:space-between;align-items:center"><span>مدد الخدمة المحتسبة لأغراض التقاعد</span><button type="button" class="rf-add" data-add="sin">+ سطر جديد</button></div>
          <table id="rf-sin"><thead><tr style="font-size:11px"><th>النوع</th><th>من</th><th>إلى</th><th>القرار</th><th>تاريخه</th><th class="rf-nopr rf-x"></th></tr></thead><tbody>${sinRow()}</tbody></table></div>
        <div><div class="rf-sec2" style="display:flex;justify-content:space-between;align-items:center"><span>المدة التي لا تحتسب لأغراض التقاعد</span><button type="button" class="rf-add" data-add="sout">+ سطر جديد</button></div>
          <table id="rf-sout"><thead><tr style="font-size:11px"><th>النوع</th><th>من</th><th>إلى</th><th class="rf-nopr rf-x"></th></tr></thead><tbody>${soutRow()}</tbody></table></div>
      </div>
      <div class="rf-sig"><div>اسم وتوقيع مسؤول الموارد البشرية<br><br>..............................</div><div></div><div>اسم وتوقيع موظف الحسابات<br><br>..............................</div><div></div><div>مسؤول التقاعد في المديرية<br><br>......................</div></div>
      <div class="rf-note">⚠ ملاحظة: إرفاق الصور وكافة المستمسكات والأوامر الإدارية المطلوبة.</div>
      <div class="rf-pn">5</div>
    </div>`;
  }

  // ---------- التعبئة والحساب ----------
  function setV(root, k, v, auto){
    const el = root.querySelector('[data-k="' + k + '"]'); if(!el) return;
    if(v == null || v === ''){ return; }
    if(el.tagName === 'SELECT' && ![...el.options].some(o => o.value === String(v) || o.text === String(v))){ const o = document.createElement('option'); o.textContent = v; el.appendChild(o); }
    el.value = v; if(auto) el.classList.add('rf-auto');
  }
  function fillRows(root, tid, rows, rowFn, keys){
    const tb = root.querySelector('#' + tid + ' tbody'); if(!rows.length) return;
    tb.innerHTML = rows.map(() => rowFn()).join('');
    [...tb.rows].forEach((tr, i) => keys.forEach((k, j) => { const el = tr.querySelector('[data-k="' + k + '"]'); if(el && rows[i][j] !== '' && rows[i][j] != null){ el.value = rows[i][j]; el.classList.add('rf-auto'); } }));
  }
  function calc(root){
    const cells = [...root.querySelectorAll('.rf-sal')]; const num = el => Number(digits(el.value)) || 0;
    const filled = cells.filter(c => num(c) > 0); const tot = cells.reduce((s, c) => s + num(c), 0);
    root.querySelector('#rf-avg').textContent = filled.length ? Math.round(tot / 36).toLocaleString('en-US') : '0';
    const ta = [...root.querySelectorAll('.rf-alw')].reduce((s, c) => s + num(c), 0);
    root.querySelector('#rf-tot').textContent = ta.toLocaleString('en-US');
    const lastS = cells.length ? num(cells[cells.length - 1]) : 0;
    root.querySelector('#rf-grand').textContent = Math.round(lastS + ta).toLocaleString('en-US');
  }
  function flagNeeds(root){
    root.querySelectorAll('[data-req]').forEach(el => { if(el.disabled) return; const empty = !String(el.value).trim(); el.classList.toggle('rf-need', empty && !el.classList.contains('rf-auto')); if(!empty) el.classList.remove('rf-need'); });
  }
  function toggles(root){
    const t = root.querySelector('[data-k="idtype"]').value, nat = t === 'national';
    const n = root.querySelector('[data-k="natid"]'); n.disabled = !nat; n.dataset.req = nat ? '1' : ''; if(!nat) n.value = '';
    ['civid', 'civrec', 'civpg'].forEach(k => { const e = root.querySelector('[data-k="' + k + '"]'); e.disabled = nat; if(nat) e.value = ''; });
    const ext = root.querySelector('[data-k="hasext"]').value === 'نعم';
    ['exttype', 'extyears', 'extmonths'].forEach(k => { const e = root.querySelector('[data-k="' + k + '"]'); e.disabled = !ext; if(!ext) e.value = ''; });
  }
  function reset(root){ root.innerHTML = pagesHtml(); bind(root); toggles(root); calc(root); flagNeeds(root); }

  function autofill(root, d){
    reset(root);
    ['first', 'father', 'grand', 'fourth', 'sur', 'gender', 'marital', 'phone'].forEach(k => setV(root, k, d[k], 1));
    setV(root, 'edu', d.edu, 1); setV(root, 'grade', d.grade, 1); setV(root, 'stage', d.stage, 1); setV(root, 'title', d.title, 1); setV(root, 'empno', d.no, 1);
    setV(root, 'nominal', money(d.nominal), 1); setV(root, 'iban', d.iban, 1); setV(root, 'bank', d.bank, 1);
    setV(root, 'appdate', d.appoint, 1); setV(root, 'startdate', d.appoint, 1); setV(root, 'refdate', d.retireDate, 1); setV(root, 'enddate', d.retireDate, 1);
    fillRows(root, 'rf-fam', d.fam, famRow, ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']);
    d.sal.forEach((s, i) => { const mo = root.querySelector('#rf-mo' + i); if(mo) mo.textContent = s.m; if(s.v > 0) setV(root, 's' + i, money(s.v), 1); });
    ALLOW.forEach(([lb]) => { if(d.al[lb] > 0) setV(root, 'al_' + lb, money(d.al[lb]), 1); });
    toggles(root); calc(root); flagNeeds(root);
  }

  function changed(root){ calc(root); if(root._chg) root._chg(); }
  function bind(root){
    if(root._bound) return; root._bound = true;
    root.addEventListener('input', e => {
      const el = e.target, k = el.dataset && el.dataset.k; if(!k) return;
      el.classList.remove('rf-auto');
      if(el.classList.contains('rf-sal') || el.classList.contains('rf-alw') || k === 'nominal'){ const dg = digits(el.value); el.value = dg ? Number(dg).toLocaleString('en-US') : ''; }
      if(k === 'natid') el.value = digits(el.value).slice(0, 12);
      if(k === 'phone' || k === 'enterno') el.value = digits(el.value).slice(0, 11);
      if(el.classList.contains('rf-sal') || el.classList.contains('rf-alw')) calc(root);
      if(el.dataset.req) el.classList.toggle('rf-need', !String(el.value).trim());
      if(root._chg) root._chg();
    });
    root.addEventListener('change', e => { const k = e.target.dataset && e.target.dataset.k; if(k === 'idtype' || k === 'hasext'){ toggles(root); flagNeeds(root); } if(root._chg) root._chg(); });
    root.addEventListener('click', e => {
      const dl = e.target.closest && e.target.closest('.rf-del');
      if(dl){ const tr = dl.closest('tr'), tb = tr.parentNode; if(tb.rows.length > 1) tr.remove(); else { tr.querySelectorAll('[data-k]').forEach(x => { x.value = x.tagName === 'SELECT' ? x.options[0].value : ''; x.classList.remove('rf-auto'); }); } changed(root); return; }
      const add = e.target.closest && e.target.closest('[data-add]'); if(add){ const w = add.dataset.add; const tb = root.querySelector('#rf-' + w + ' tbody'); tb.insertAdjacentHTML('beforeend', ({fam: famRow, sin: sinRow, sout: soutRow})[w]()); changed(root); return; }
      if(e.target.closest && e.target.closest('#rf-photo')) root.querySelector('#rf-file').click();
    });
    root.querySelector('#rf-file').addEventListener('change', ev => { const f = ev.target.files[0]; if(!f) return; const r = new FileReader(); r.onload = () => { root.querySelector('#rf-photo').innerHTML = '<img src="' + r.result + '">'; }; r.readAsDataURL(f); });
  }

  // ---------- حفظ المسودة / الطباعة ----------
  function snapshot(root){
    const o = {f: {}, rows: {}, auto: []}; const inTbl = el => { const t = el.closest('table'); return t && /^(rf-fam|rf-sin|rf-sout)$/.test(t.id); };
    root.querySelectorAll('[data-k]').forEach(el => { if(inTbl(el)) return; o.f[el.dataset.k] = el.value; if(el.classList.contains('rf-auto')) o.auto.push(el.dataset.k); });
    ['rf-fam', 'rf-sin', 'rf-sout'].forEach(id => { o.rows[id] = [...root.querySelectorAll('#' + id + ' tbody tr')].map(tr => [...tr.querySelectorAll('[data-k]')].map(x => x.value)); });
    const ph = root.querySelector('#rf-photo img'); if(ph) o.photo = ph.src; if(root._ignored) o.ignored = root._ignored; return o;
  }
  // الحقول التي بقيت «من البرنامج» ولم يعدّلها المستخدم تأخذ آخر قيمة من البرنامج، والباقي من المسودة
  function restore(root, o){
    const keepAuto = new Set(o.auto || []); root._ignored = o.ignored || '';
    ['rf-fam', 'rf-sin', 'rf-sout'].forEach(id => { const rows = o.rows && o.rows[id]; if(!rows || !rows.length) return; const fn = ({'rf-fam': famRow, 'rf-sin': sinRow, 'rf-sout': soutRow})[id]; const tb = root.querySelector('#' + id + ' tbody'); tb.innerHTML = rows.map(() => fn()).join(''); [...tb.rows].forEach((tr, i) => [...tr.querySelectorAll('[data-k]')].forEach((x, j) => { x.value = rows[i][j] || ''; })); });
    Object.keys(o.f || {}).forEach(k => {
      const el = root.querySelector('[data-k="' + k + '"]'); if(!el) return;
      const v = o.f[k]; if(v && el.tagName === 'SELECT' && ![...el.options].some(x => x.value === v || x.text === v)){ const op = document.createElement('option'); op.textContent = v; el.appendChild(op); }
      el.value = v; el.classList.toggle('rf-auto', keepAuto.has(k));
    });
    if(o.photo) root.querySelector('#rf-photo').innerHTML = '<img src="' + o.photo + '">';
    toggles(root); calc(root); flagNeeds(root);
  }

  // يضبط كل صفحة لتتّسع على ورقة A4 أفقية واحدة (تصغير تلقائي للمحتوى الطويل) — تُستخدم أيضاً داخل الملف المستقل
  function fitPages(host){
    const PH = 620, PW = 1040;
    host.querySelectorAll('.rf-page').forEach(pg => {
      const z = pg.querySelector('.rf-zin'); if(!z) return;
      pg.style.width = PW + 'px'; z.style.zoom = 1; const h = z.offsetHeight || 1;
      z.style.zoom = h > PH ? (PH / h).toFixed(3) : 1;
    });
  }
  const PRINT_CSS = '#print-area .rf-print .rf-page td,#print-area .rf-print .rf-page th{padding:3px!important;font-size:inherit!important;line-height:1.25!important}.rf-print .rf-page{height:186mm;overflow:hidden;padding:7mm 9mm 9mm;margin:0!important;border:2px solid #000;border-radius:0;box-shadow:none;break-after:page;page-break-after:always;break-inside:avoid;width:100%!important;max-width:none!important}.rf-print .rf-page:last-child{break-after:auto;page-break-after:auto}.rf-print .rf-v{min-height:20px;font-size:10.5pt}.rf-print .rf-pn{bottom:4mm}'
  function wrapPages(container){
    container.querySelectorAll('.rf-page').forEach(pg => { if(pg.querySelector(':scope > .rf-zin')) return; const w = document.createElement('div'); w.className = 'rf-zin'; [...pg.childNodes].forEach(n => { if(!(n.classList && n.classList.contains('rf-pn'))) w.appendChild(n); }); pg.insertBefore(w, pg.firstChild); });
  }
  function printHtml(root){
    const clone = root.cloneNode(true);
    const live = root.querySelectorAll('input,select'), cl = clone.querySelectorAll('input,select');
    live.forEach((el, i) => { const c = cl[i]; if(!c) return; if(c.type === 'file'){ c.remove(); return; } const sp = document.createElement('span'); sp.className = 'rf-v'; sp.textContent = (el.tagName === 'SELECT' && el.value ? (el.options[el.selectedIndex] || {}).text : el.value) || ''; c.replaceWith(sp); });
    clone.querySelectorAll('datalist,[data-add],.rf-x,.rf-nopr').forEach(x => x.remove());
    clone.querySelectorAll('.rf-photo').forEach(x => { if(!x.querySelector('img')) x.style.visibility = 'hidden'; });
    ['rf-avg', 'rf-tot', 'rf-grand'].forEach(id => { clone.querySelector('#' + id).textContent = root.querySelector('#' + id).textContent; });
    clone.removeAttribute('id');
    wrapPages(clone);
    // قياس كل صفحة خارج الشاشة بعرض الورقة ثم ضبط التصغير
    const host = document.createElement('div'); host.className = 'rf-wrap rf-print'; host.setAttribute('dir', 'rtl');
    host.style.cssText = 'position:absolute;left:-99999px;top:0;width:1040px;visibility:hidden';
    host.innerHTML = '<style>' + CSS + PRINT_CSS + '</style>'; host.appendChild(clone); document.body.appendChild(host);
    fitPages(clone);
    const zs = [...clone.querySelectorAll('.rf-zin')].map(z => z.style.zoom || 1);
    host.remove();
    clone.querySelectorAll('.rf-page').forEach((pg, i) => { pg.style.width = ''; const z = pg.querySelector('.rf-zin'); z.style.zoom = zs[i]; });
    return '<style>@page{size:A4 landscape;margin:5mm}' + CSS + PRINT_CSS + '</style><div class="rf-wrap rf-print" dir="rtl">' + clone.innerHTML + '</div>';
  }

  // ---------- ملف مستقل لكل موظف (يفتحه الموظف في أي متصفح، يعبّئه على راحته ويطبعه) ----------
  function standaloneScript(){
    return '(' + function(FIT, CHK){
      var root = document.getElementById('rf-root'), KEY = 'rwb_rf_' + document.body.getAttribute('data-no');
      var digits = function(s){ return String(s == null ? '' : s).replace(/[٠-٩]/g, function(d){ return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/\D/g, ''); };
      function sync(){ root.querySelectorAll('input').forEach(function(i){ i.setAttribute('value', i.value); }); root.querySelectorAll('select').forEach(function(s){ Array.prototype.forEach.call(s.options, function(o, n){ if(n === s.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); }); }); }
      function calc(){
        var n = function(el){ return Number(digits(el.value)) || 0; }, cells = [].slice.call(root.querySelectorAll('.rf-sal')), tot = 0, any = false;
        cells.forEach(function(c){ var v = n(c); tot += v; if(v > 0) any = true; });
        root.querySelector('#rf-avg').textContent = any ? Math.round(tot / 36).toLocaleString('en-US') : '0';
        var ta = 0; [].forEach.call(root.querySelectorAll('.rf-alw'), function(c){ ta += n(c); });
        root.querySelector('#rf-tot').textContent = ta.toLocaleString('en-US');
        root.querySelector('#rf-grand').textContent = Math.round((cells.length ? n(cells[cells.length - 1]) : 0) + ta).toLocaleString('en-US');
      }
      function toggles(){
        var q = function(k){ return root.querySelector('[data-k="' + k + '"]'); }, nat = q('idtype').value === 'national';
        q('natid').disabled = !nat; ['civid', 'civrec', 'civpg'].forEach(function(k){ q(k).disabled = nat; });
        var ext = q('hasext').value === 'نعم'; ['exttype', 'extyears', 'extmonths'].forEach(function(k){ q(k).disabled = !ext; });
      }
      function flag(){ root.querySelectorAll('[data-req]').forEach(function(el){ if(el.disabled) return; if(String(el.value).trim()) el.classList.remove('rf-need'); }); }
      var tmr; function save(){ clearTimeout(tmr); tmr = setTimeout(function(){ try{ sync(); localStorage.setItem(KEY, root.innerHTML); document.getElementById('st').textContent = 'حُفظت تلقائياً في هذا المتصفح ' + new Date().toLocaleTimeString('ar-IQ-u-nu-latn'); }catch(e){ document.getElementById('st').textContent = 'تعذّر الحفظ التلقائي (احفظ الصفحة بـ Ctrl+S)'; } }, 600); }
      try{ var sv = localStorage.getItem(KEY); if(sv){ root.innerHTML = sv; } }catch(e){}
      var tpl = {}; ['rf-fam', 'rf-sin', 'rf-sout'].forEach(function(id){ var tr = root.querySelector('#' + id + ' tbody tr'); var c = tr.cloneNode(true); c.querySelectorAll('input').forEach(function(i){ i.value = ''; i.removeAttribute('value'); i.classList.remove('rf-auto'); }); c.querySelectorAll('select').forEach(function(s){ s.selectedIndex = 0; }); tpl[id] = c; });
      root.addEventListener('input', function(e){
        var el = e.target, k = el.getAttribute && el.getAttribute('data-k'); if(!k) return; el.classList.remove('rf-auto');
        if(el.classList.contains('rf-sal') || el.classList.contains('rf-alw') || k === 'nominal'){ var d = digits(el.value); el.value = d ? Number(d).toLocaleString('en-US') : ''; }
        if(k === 'natid') el.value = digits(el.value).slice(0, 12); if(k === 'phone' || k === 'enterno') el.value = digits(el.value).slice(0, 11);
        if(el.getAttribute('data-req')) el.classList.toggle('rf-need', !String(el.value).trim());
        calc(); save();
      });
      root.addEventListener('change', function(e){ toggles(); flag(); save(); });
      root.addEventListener('click', function(e){
        var t = e.target, dl = t.closest('.rf-del'), ad = t.closest('[data-add]');
        if(dl){ var tr = dl.closest('tr'), tb = tr.parentNode; if(tb.rows.length > 1) tr.remove(); else { [].forEach.call(tr.querySelectorAll('input'), function(i){ i.value = ''; }); } save(); }
        else if(ad){ var id = 'rf-' + ad.getAttribute('data-add'); root.querySelector('#' + id + ' tbody').appendChild(tpl[id].cloneNode(true)); save(); }
        else if(t.closest('#rf-photo')) root.querySelector('#rf-file').click();
      });
      root.addEventListener('change', function(e){ if(e.target.id !== 'rf-file') return; var f = e.target.files[0]; if(!f) return; var r = new FileReader(); r.onload = function(){ root.querySelector('#rf-photo').innerHTML = '<img src="' + r.result + '">'; save(); }; r.readAsDataURL(f); });
      document.getElementById('pr').onclick = function(){
        var miss = root.querySelectorAll('[data-req]:not(:disabled)'), c = 0; [].forEach.call(miss, function(el){ if(!String(el.value).trim()) c++; });
        if(c && !confirm('يوجد ' + c + ' حقل إلزامي فارغ. هل تريد الطباعة على أي حال؟')) return; window.print();
      };
      document.getElementById('cl').onclick = function(){ if(confirm('حذف ما حفظه هذا المتصفح من تعديلاتك وإعادة الاستمارة كما أُرسلت؟')){ try{ localStorage.removeItem(KEY); }catch(e){} location.reload(); } };
      window.addEventListener('beforeprint', function(){ root.classList.add('rf-print'); FIT(root); });
      window.addEventListener('afterprint', function(){ root.classList.remove('rf-print'); root.querySelectorAll('.rf-page').forEach(function(p){ p.style.width = ''; }); root.querySelectorAll('.rf-zin').forEach(function(z){ z.style.zoom = 1; }); });
      toggles(); calc();
    }.toString() + ')(' + fitPages.toString() + ')';
  }
  function standaloneHtml(root, d){
    const clone = root.cloneNode(true);
    const live = root.querySelectorAll('input,select'), cl = clone.querySelectorAll('input,select');
    live.forEach((el, i) => { const c = cl[i]; if(!c) return; if(c.tagName === 'INPUT'){ if(c.type !== 'file') c.setAttribute('value', el.value); } else { [...c.options].forEach((o, n) => { if(n === el.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); }); } if(el.disabled) c.setAttribute('disabled', ''); });
    wrapPages(clone);
    const nm = [d.first, d.father, d.grand].filter(Boolean).join(' ');
    const SCSS = 'body{margin:0;padding:16px;background:#eef1f6;font-family:Tahoma,"Segoe UI",Arial,sans-serif}.bar{max-width:1100px;margin:0 auto 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center;background:#1e1b4b;color:#fff;padding:10px 14px;border-radius:8px}.bar b{font-size:15px}.bar button{background:#fff;color:#1e1b4b;border:0;border-radius:6px;padding:8px 16px;font-weight:700;cursor:pointer;font-family:inherit}.bar .pr{background:#22c55e;color:#052e16}.bar small{opacity:.85}#st{opacity:.8;font-size:12px;margin-inline-start:auto}.rf-page{font-family:inherit}@media print{@page{size:A4 landscape;margin:5mm}body{background:#fff;padding:0}.rf-page input.rf-ocr,.rf-page input.rf-auto,.rf-page select.rf-auto,.rf-page select.rf-ocr{background:transparent!important}.bar,.rf-nopr,.rf-add,.rf-x{display:none!important}.rf-page input,.rf-page select{background:transparent!important;border-color:#555!important;appearance:none;-webkit-appearance:none}.rf-page input:disabled,.rf-page select:disabled{color:#111!important}}';
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>الاستمارة التقاعدية — ' + E(nm) + '</title><style>' + CSS + PRINT_CSS + SCSS + '</style></head><body data-no="' + E(d.no) + '">' +
      '<div class="bar"><b>الاستمارة التقاعدية — ' + E(nm) + ' (' + E(d.no) + ')</b><small>عبّئ الحقول الفارغة (البرتقالية) على راحتك؛ يُحفظ ما تكتبه تلقائياً في هذا المتصفح. ثم اضغط طباعة.</small><button class="pr" id="pr">🖨 طباعة</button><button id="cl">إعادة الاستمارة كما أُرسلت</button><span id="st"></span></div>' +
      '<div class="rf-wrap" id="rf-root">' + clone.innerHTML + '</div><script>' + standaloneScript().replace(/<\/script/gi, '<\\/script') + '<\/script></body></html>';
  }
  async function saveFile(name, text){ return !!(await R.saveFile(name, text)); }

  // ---------- تحليل مرفقات الموظف (OCR) واستخراج بيانات الاستمارة منها ----------
  const AR_D = '٠١٢٣٤٥٦٧٨٩', FA_D = '۰۱۲۳۴۵۶۷۸۹';
  const nd = x => String(x || '').replace(/[٠-٩]/g, c => AR_D.indexOf(c)).replace(/[۰-۹]/g, c => FA_D.indexOf(c));
  const norm = x => nd(x).replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
  const MONTHS = {'كانون الثاني': 1, 'شباط': 2, 'اذار': 3, 'نيسان': 4, 'ايار': 5, 'حزيران': 6, 'تموز': 7, 'اب': 8, 'ايلول': 9, 'تشرين الاول': 10, 'تشرين الثاني': 11, 'كانون الاول': 12};
  const DATE_RE = '(\\d{1,4}\\s*[\\/\\-\\.]\\s*\\d{1,2}\\s*[\\/\\-\\.]\\s*\\d{1,4})';
  function toDmy(raw){
    raw = String(raw || '').replace(/\s+/g, ''); const m = /^(\d{1,4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,4})$/.exec(raw); if(!m) return '';
    let d, mo, y; if(m[1].length === 4){ y = m[1]; mo = m[2]; d = m[3]; } else { d = m[1]; mo = m[2]; y = m[3]; }
    if(y.length !== 4 || +mo < 1 || +mo > 12 || +d < 1 || +d > 31) return '';
    return String(d).padStart(2, '0') + '/' + String(mo).padStart(2, '0') + '/' + y;
  }
  function dateAfter(txt, labelRe){
    const m = new RegExp('(?:' + labelRe + ')[^\\d\\n]{0,25}' + DATE_RE).exec(txt); return m ? toDmy(m[1]) : '';
  }
  function anyDate(txt){
    const head = txt.slice(0, 2500);
    let m = new RegExp('(?:التاريخ|بتاريخ|المؤرخ|مؤرخ|في)\\s*[:：]?\\s*' + DATE_RE).exec(head) || new RegExp(DATE_RE).exec(head) || new RegExp(DATE_RE).exec(txt);
    if(m){ const d = toDmy(m[1]); if(d) return d; }
    const names = Object.keys(MONTHS).sort((a, b) => b.length - a.length).join('|');
    m = new RegExp('(\\d{1,2})\\s*(' + names + ')\\s*(\\d{4})').exec(txt);
    return m ? String(m[1]).padStart(2, '0') + '/' + String(MONTHS[m[2]]).padStart(2, '0') + '/' + m[3] : '';
  }
  function bookNo(txt){
    const head = txt.slice(0, 2500);
    const pats = [/(?:رقم\s*الكتاب|ذي\s*العدد|بالعدد|المرقم|مرقم|العدد|عدد|الرقم)\s*[:：\-\.]?\s*([A-Za-z؀-ۿ]{0,3}\s*\/?\s*\d[\dA-Za-z\/\-\.؀-ۿ]{0,22})/, /(?:ع|ز|ب|م|ق)\s*\/\s*(\d[\d\/\-\.]{0,18})/];
    for(const src of [head, txt]) for(const pt of pats){ const m = pt.exec(src); if(m) return m[1].replace(/\s+/g, '').replace(/[\.\-]+$/, ''); }
    return '';
  }
  function docKind(label, txt){
    const L = norm(label), T = norm(txt).slice(0, 1500);
    const t = (re) => re.test(L);
    if(t(/تعيين/)) return 'appoint'; if(t(/مباشر/)) return 'start'; if(t(/انفكاك/)) return 'release'; if(t(/احال|تقاعد/)) return 'refer';
    if(t(/تثبيت.*عمر|عمر/)) return 'age'; if(t(/علاو/)) return 'inc'; if(t(/هويه|بطاقه|وطنيه|احوال|جنسيه|شهاده جنسيه|اثبات/)) return 'id';
    if(/امر اداري|امر ادار/.test(T)){ if(/مباشر/.test(T)) return 'start'; if(/تعيين/.test(T)) return 'appoint'; if(/احال/.test(T)) return 'refer'; }
    if(/البطاقه الوطنيه|هويه الاحوال|دائره الاحوال|جمهوريه العراق.*بطاقه/.test(T)) return 'id';
    return 'other';
  }
  const LBL = {appno: 'رقم أمر التعيين', appdate: 'تاريخ التعيين', startno: 'رقم أمر المباشرة', startdate: 'تاريخ المباشرة', refno: 'رقم أمر الإحالة', refdate: 'تاريخ الإحالة', endno: 'رقم أمر الانفكاك', enddate: 'تاريخ الانفكاك', ageno: 'رقم قرار تثبيت العمر', agedate: 'تاريخ قرار تثبيت العمر', lastinc: 'تاريخ آخر علاوة', natid: 'الرقم الوطني الموحد', birth: 'تاريخ الولادة', bplace: 'محل الولادة', mother: 'اسم الأم', mfather: 'اسم أب الأم', mgrand: 'اسم جد الأم', civid: 'رقم الهوية', civrec: 'السجل', civpg: 'الصحيفة', gov: 'المحافظة', first: 'الاسم الأول'};
  function extract(kind, rawTxt){
    const txt = nd(rawTxt), out = {}; const set = (k, v) => { v = String(v || '').trim(); if(v && !out[k]) out[k] = v; };
    const no = bookNo(txt), dt = anyDate(txt);
    if(kind === 'appoint'){ set('appno', no); set('appdate', dt); }
    if(kind === 'start'){ set('startno', no); set('startdate', dt); }
    if(kind === 'refer'){ set('refno', no); set('refdate', dt); }
    if(kind === 'release'){ set('endno', no); set('enddate', dt); }
    if(kind === 'age'){ set('ageno', no); set('agedate', dt); }
    if(kind === 'inc'){ set('lastinc', dateAfter(txt, 'اعتبارا من|اعتباراً من|من تاريخ|بتاريخ') || dt); }
    // بيانات الهوية/الشخصية — تُفحص في كل المرفقات
    const T = norm(txt);
    const m12 = /(?:^|[^\d])(\d{12})(?!\d)/.exec(txt); if(m12) set('natid', m12[1]);
    const b = dateAfter(T, 'تاريخ الولاده|تاريخ التولد|الولاده|التولد|تولد'); if(b) set('birth', b);
    const bp = /(?:محل|مكان)\s*(?:الولاد[ةه]|التولد)\s*[:：]?\s*([ء-ي ]{2,25})/.exec(txt); if(bp) set('bplace', bp[1].trim().split(/\s{2,}/)[0]);
    const mo = /(?:اسم\s*)?(?:الأم|الام|الإم)\s*[:：]?\s*([ء-ي]+(?:[ \t]+[ء-ي]+){0,3})/.exec(txt);
    if(mo){ const w = rwbNameWords(mo[1]); if(w[0]) set('mother', w[0]); if(w[1]) set('mfather', w[1]); if(w[2]) set('mgrand', w[2]); }
    if(kind === 'id'){ const ci = /رقم\s*(?:الهويه|البطاقه)\s*[:：]?\s*(\d{4,12})/.exec(T), cr = /السجل\s*[:：]?\s*(\d{1,8})/.exec(T), cp = /(?:الصحيفه|الصفحه)\s*[:：]?\s*(\d{1,8})/.exec(T); if(ci) set('civid', ci[1]); if(cr) set('civrec', cr[1]); if(cp) set('civpg', cp[1]); }
    return out;
  }
  // مرفقات الموظف: النص المقروء سابقاً يُستعمل مباشرة، والباقي يُقرأ بقارئ المرفقات (OCR) ويُحفظ نصّه
  async function analyzeAttachments(p, onStatus){
    const docs = await R.api('rf.docs', {no: p.no, ret: p.ret}); if(!docs.length) return {docs: 0, found: []};
    const rels = docs.map(d => d.att.rel).filter(Boolean), map = rels.length ? await R.api('rf.ocrCache', {rels}) : {};
    const found = {}; let read = 0, empty = 0;
    for(let i = 0; i < docs.length; i++){
      const d = docs[i], a = d.att; onStatus && onStatus('قراءة المرفق ' + (i + 1) + ' من ' + docs.length + ' — ' + d.label + '…');
      let txt = '';
      try{
        if(a.rel && map[a.rel] && map[a.rel].text) txt = map[a.rel].text;
        else {
          let b64 = '', mime = a.mime_type || '';
          if(a.rel) b64 = (await R.api('att.read', {rel: a.rel})).b64;
          else if(a.data){ const m = /^data:([^;,]*)[^,]*,(.*)$/.exec(a.data); if(m){ b64 = m[2]; mime = mime || m[1]; } }
          if(b64){
            const r = await R.api('ocr.read', {b64, mime, name: a.filename || d.label}); txt = (r && r.text) || '';
            if(a.rel && txt) R.api('rf.ocrSave', {rel: a.rel, filename: a.filename || d.label, mime, text: txt, pages: r.pages || 1, method: r.method || 'ocr', chars: txt.length, at: new Date().toISOString()}).catch(() => {});
          }
        }
      }catch(e){ console.warn('[RF-OCR]', e); }
      if(!txt.trim()){ empty++; continue; } read++;
      const kind = d.forced || docKind(d.label, txt), ex = extract(kind, txt);
      Object.keys(ex).forEach(k => { if(!found[k]) found[k] = {key: k, val: ex[k], src: d.label}; });
    }
    return {docs: docs.length, read, empty, found: Object.values(found)};
  }
  function ocrDialog(root, p, onApplied){
    const m = R.modal('تحليل مرفقات الموظف', '<div id="rfo-body"><p class="note" id="rfo-st">جارٍ البدء…</p></div>', {wide: true, onClose: () => { dead = true; }});
    let dead = false; const body = R.$('#rfo-body', m), st = R.$('#rfo-st', m);
    analyzeAttachments(p, x => { if(!dead && st) st.textContent = x; }).then(res => {
      if(dead) return;
      if(!res.docs){ body.innerHTML = '<p class="note">لا توجد مرفقات مضافة لهذا الموظف في بياناته الوظيفية أو الاجتماعية.</p>'; return; }
      const cur = k => { const el = root.querySelector('[data-k="' + k + '"]'); return el ? String(el.value || '').trim() : ''; };
      const rows = res.found.filter(f => LBL[f.key]).map(f => { const c = cur(f.key), same = c === f.val; return Object.assign({c, same}, f); });
      if(!rows.length){ body.innerHTML = '<p class="note">قُرئت ' + res.read + ' من ' + res.docs + ' مرفق ولم يُستخرج منها بيانات قابلة للإدخال' + (res.empty ? ' (تعذّرت قراءة ' + res.empty + ' مرفق: صورة غير واضحة أو ملف غير مدعوم)' : '') + '.</p>'; return; }
      body.innerHTML = '<p class="note">قُرئت ' + res.read + ' من ' + res.docs + ' مرفق. القيم أدناه مستخرجة آلياً وقد تحتوي أخطاء، فراجعها وأشِّر ما تريد إدخاله. المؤشَّر مسبقاً هو الحقل الفارغ فقط.</p>' +
        '<div style="max-height:52vh;overflow:auto"><table class="lg-grid"><thead><tr><th></th><th>الحقل</th><th>القيمة المستخرجة</th><th>الحالية</th><th>المصدر</th></tr></thead><tbody>' +
        rows.map((r, i) => '<tr><td><input type="checkbox" class="rfo-c" data-i="' + i + '"' + (!r.c ? ' checked' : '') + '></td><td>' + E(LBL[r.key]) + '</td><td><input class="rfo-v" data-i="' + i + '" value="' + E(r.val) + '" style="width:100%;text-align:center"></td><td>' + (r.same ? '<span style="color:var(--ok,#16a34a)">مطابقة</span>' : E(r.c) || '—') + '</td><td style="font-size:12px">' + E(r.src) + '</td></tr>').join('') +
        '</tbody></table></div><div class="bar" style="margin-top:12px"><button class="btn primary" id="rfo-ok">إدخال المؤشَّر</button></div>';
      R.$('#rfo-ok', m).onclick = () => {
        let n = 0;
        m.querySelectorAll('.rfo-c').forEach(cb => { if(!cb.checked) return; const i = +cb.dataset.i, v = m.querySelector('.rfo-v[data-i="' + i + '"]').value.trim(); if(!v) return; const el = root.querySelector('[data-k="' + rows[i].key + '"]'); if(!el || el.disabled) return; el.value = v; el.classList.remove('rf-need'); el.classList.add('rf-auto'); el.title = 'من مرفق: ' + rows[i].src; n++; });
        toggles(root); calc(root); flagNeeds(root); if(root._chg) root._chg(); m.done(); onApplied && onApplied(n);
      };
    }).catch(e => { if(!dead) body.innerHTML = '<p class="note" style="color:var(--bad)">تعذّر تحليل المرفقات: ' + E(e && e.message || e) + '</p>'; });
  }

  // ---------- مقارنة الاستمارة المحفوظة مع بيانات البرنامج الحالية ----------
  const DL = {first: 'الاسم الأول', father: 'اسم الأب', grand: 'الاسم الجد', fourth: 'الاسم الرابع', sur: 'اللقب', gender: 'الجنس', marital: 'الحالة الزوجية', phone: 'رقم الموبايل', edu: 'التحصيل العلمي', grade: 'الدرجة الوظيفية', stage: 'المرحلة', title: 'العنوان الوظيفي', empno: 'الرقم الوظيفي', nominal: 'الراتب الاسمي الأخير', iban: 'رقم الحساب (IBAN)', bank: 'مصرف التوطين', appdate: 'تاريخ التعيين', startdate: 'تاريخ المباشرة', refdate: 'تاريخ الإحالة', enddate: 'تاريخ الانفكاك'};
  const labelOf = k => DL[k] || (/^s\d+$/.test(k) ? 'راتب الشهر ' + (Number(k.slice(1)) + 1) : /^al_/.test(k) ? 'مخصصات ' + k.slice(3) : k === 'fam' ? 'أفراد العائلة' : k);
  const famKey = rows => JSON.stringify((rows || []).map(r => [r[0], r[1], r[2], r[3], r[4]].map(x => String(x || '').trim())));
  function diffFresh(draft, fresh){
    const out = [];
    (fresh.auto || []).forEach(k => {
      const nv = String(fresh.f[k] == null ? '' : fresh.f[k]).trim(); if(!nv) return;
      const ov = String((draft.f || {})[k] == null ? '' : draft.f[k]).trim();
      if(ov !== nv) out.push({k, label: labelOf(k), oldv: ov, newv: nv});
    });
    const fr = (fresh.rows || {})['rf-fam'] || [], dr = ((draft.rows || {})['rf-fam']) || [];
    const frNonEmpty = fr.some(r => String(r[0] || '').trim());
    if(frNonEmpty && famKey(fr) !== famKey(dr.filter(r => String(r[0] || '').trim()))) out.push({k: 'fam', label: 'أفراد العائلة', oldv: dr.filter(r => String(r[0] || '').trim()).length + ' فرد', newv: fr.length + ' فرد (' + fr.map(r => r[0]).join('، ') + ')'});
    return out;
  }
  function showUpdateNotice(content, root, diffs, fresh, afterChange){
    let box = content.querySelector('#rf-upd'); if(box) box.remove(); if(!diffs.length) return;
    box = document.createElement('div'); box.id = 'rf-upd'; box.className = 'rf-nopr';
    box.style.cssText = 'background:#fff7e6;border:1px solid #f59e0b;color:#7c4a03;border-radius:8px;padding:10px 14px;margin:0 0 12px;display:flex;flex-wrap:wrap;gap:10px;align-items:center';
    box.innerHTML = '<i data-ic="bell"></i><b>توجد بيانات محدَّثة في البرنامج (' + diffs.length + ' حقل) تختلف عمّا في هذه الاستمارة.</b><span style="flex:1"></span><button class="btn primary sm" id="rf-upd-r" type="button">مراجعة وتحديث</button><button class="btn sm" id="rf-upd-i" type="button">تجاهل (إبقاء الاستمارة كما هي)</button>';
    root.parentNode.insertBefore(box, root);
    box.querySelector('#rf-upd-i').onclick = () => { root._ignored = JSON.stringify(diffs.map(d => [d.k, d.newv])); box.remove(); afterChange(); };
    box.querySelector('#rf-upd-r').onclick = () => {
      const ov = R.modal('بيانات محدَّثة في البرنامج', '<p class="note">أشِّر ما تريد تحديثه في الاستمارة. غير المؤشَّر يبقى كما هو في الاستمارة.</p><div style="max-height:52vh;overflow:auto"><table class="lg-grid"><thead><tr><th><input type="checkbox" id="rfu-all" checked></th><th>الحقل</th><th>في الاستمارة</th><th>في البرنامج الآن</th></tr></thead><tbody>' +
        diffs.map((d, i) => '<tr><td><input type="checkbox" class="rfu-c" data-i="' + i + '" checked></td><td>' + E(d.label) + '</td><td>' + (E(d.oldv) || '—') + '</td><td><b>' + E(d.newv) + '</b></td></tr>').join('') + '</tbody></table></div>',
        {wide: true, foot: '<button class="btn" data-x>إلغاء</button><button class="btn primary" id="rfu-ok">تحديث المؤشَّر</button>'});
      R.$('#rfu-all', ov).onchange = e => ov.querySelectorAll('.rfu-c').forEach(c => { c.checked = e.target.checked; });
      R.$('#rfu-ok', ov).onclick = () => {
        let n = 0, left = [];
        ov.querySelectorAll('.rfu-c').forEach(cb => {
          const d = diffs[+cb.dataset.i]; if(!cb.checked){ left.push(d); return; } n++;
          if(d.k === 'fam'){
            const old = {}; [...root.querySelectorAll('#rf-fam tbody tr')].forEach(tr => { const v = [...tr.querySelectorAll('[data-k]')].map(x => x.value); if(v[0]) old[v[0]] = v[5]; });
            const rows = (fresh.rows['rf-fam'] || []).map(r => { const c = r.slice(); if(!c[5] && old[c[0]]) c[5] = old[c[0]]; return c; });
            fillRows(root, 'rf-fam', rows, famRow, ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']);
          } else { const el = root.querySelector('[data-k="' + d.k + '"]'); if(el){ if(el.tagName === 'SELECT' && ![...el.options].some(o => o.value === d.newv || o.text === d.newv)){ const o = document.createElement('option'); o.textContent = d.newv; el.appendChild(o); } el.value = d.newv; el.classList.add('rf-auto'); } }
        });
        root._ignored = left.length ? JSON.stringify(left.map(d => [d.k, d.newv])) : '';
        toggles(root); calc(root); flagNeeds(root); ov.done(); afterChange();
        if(left.length) showUpdateNotice(content, root, left, fresh, afterChange); else box.remove();
        toast('حُدّثت ' + n + ' بيانات في الاستمارة', 'ok');
      };
    };
  }

  // ---------- الشاشة ----------
  return {
    async mount(content, ctx){
      state = {no: '', src: null};
      const back = () => window.__rwbGo && window.__rwbGo(ctx.from || 'employee_data');
      const fromTitle = {employee_data: 'بيانات الموظف', retirees: R.program === 'contract' ? 'المنتهية عقودهم' : 'المتقاعدين', payroll_financial: 'إدارة الرواتب'}[ctx.from || 'employee_data'] || '';
      const {arr, rr} = await R.api('rf.people');
      content.innerHTML = '<style>' + CSS + '</style>' +
        '<div class="page rf-wrap"><div class="rf-bar rf-nopr">' +
        '<label class="sel" style="flex:1;min-width:280px">الموظف (لكل موظف استمارة مستقلة تُحفظ تلقائياً)<select id="rf-emp" style="width:100%;margin:4px 0 0"><option value="">— اختر موظفاً لتعبئة الاستمارة من بياناته —</option>' +
        '<optgroup label="الموظفون">' + arr.map(p => '<option value="a:' + E(p.no) + '">' + E(p.name) + ' — ' + E(p.no) + '</option>').join('') + '</optgroup>' +
        (rr.length ? '<optgroup label="المحالون للتقاعد">' + rr.map(p => '<option value="r:' + E(p.no) + '">' + E(p.name) + ' — ' + E(p.no) + '</option>').join('') + '</optgroup>' : '') + '</select></label>' +
        '<button class="btn" id="rf-back" type="button"><i data-ic="arrow-right"></i> رجوع' + (fromTitle ? ' إلى ' + E(fromTitle) : '') + '</button>' +
        '<button class="btn" id="rf-refill" type="button"><i data-ic="refresh-cw"></i> إعادة التعبئة من البرنامج</button>' +
        '<button class="btn" id="rf-ocr" type="button"><i data-ic="scan-text"></i> تحليل المرفقات</button>' +
        '<button class="btn" id="rf-file-btn" type="button"><i data-ic="file-down"></i> ملف مستقل للموظف</button>' +
        '<button class="btn" id="rf-clear" type="button"><i data-ic="eraser"></i> مسح</button>' +
        '<button class="btn primary" id="rf-print" type="button"><i data-ic="printer"></i> طباعة / PDF</button></div>' +
        '<div class="rf-legend rf-nopr"><span><i style="background:#e8f7ec;border-color:#2f9e57"></i>مأخوذ من البرنامج</span><span><i style="background:#e3efff;border-color:#3b82f6"></i>من مرفق (راجعه)</span><span><i style="background:#fff8ec;border-color:#d97706"></i>إلزامي وغير متوفر — يُدخل يدوياً</span><span id="rf-st" style="margin-inline-start:auto"></span></div>' +
        '<div id="rf-root"></div></div>';
      const root = content.querySelector('#rf-root'); reset(root);
      const sel = content.querySelector('#rf-emp'), st = content.querySelector('#rf-st');
      const findP = v => { const [t, no] = [v.slice(0, 1), v.slice(2)]; const x = (t === 'r' ? rr : arr).find(y => y.no === no); return x ? Object.assign({ret: t === 'r'}, x) : null; };
      let loading = false, tmr = null, cur = null, runTok = 0, alive = true;
      async function autoAttach(p, tok, hadDraft){
        try{
          const res = await analyzeAttachments(p, x => { if(alive && tok === runTok && !loading) st.textContent = x; });
          if(!alive || tok !== runTok) return;
          if(!res.docs){ if(!hadDraft) st.textContent = ''; return; }
          let n = 0;
          (res.found || []).forEach(f => { if(!LBL[f.key]) return; const el = root.querySelector('[data-k="' + f.key + '"]'); if(!el || el.disabled || String(el.value).trim()) return; el.value = f.val; el.classList.remove('rf-need'); el.classList.add('rf-auto', 'rf-ocr'); el.title = 'مأخوذ تلقائياً من مرفق: ' + f.src + ' — يُرجى المراجعة'; n++; });
          if(n){ toggles(root); calc(root); flagNeeds(root); if(root._chg) root._chg(); }
          st.textContent = 'حُلّلت المرفقات (' + (res.read || 0) + '/' + res.docs + ')' + (n ? ' وأُدخلت ' + n + ' قيمة في الحقول الفارغة (الأزرق = من مرفق، راجعها)' : ' — لا جديد لإدخاله');
        }catch(e){ console.warn('[RF-auto]', e); }
      }
      const doSave = async () => { if(!state.no || loading) return; try{ await R.api('rf.saveDraft', {no: state.no, value: snapshot(root)}); if(alive) st.textContent = 'حُفظت تلقائياً ' + new Date().toLocaleTimeString('ar-IQ-u-nu-latn'); }catch(e){ if(alive) st.textContent = 'تعذّر الحفظ'; } };
      root._chg = () => { if(!state.no || loading) return; clearTimeout(tmr); st.textContent = '…'; tmr = setTimeout(doSave, 700); };
      async function load(v, forceAuto){
        clearTimeout(tmr); if(state.no && !loading && !forceAuto) await doSave();
        loading = true;
        try{
          if(!v){ state = {no: '', src: null}; cur = null; reset(root); st.textContent = ''; return; }
          const p = findP(v); if(!p) return; state = {no: p.no, src: v}; cur = await R.api('rf.gather', {no: p.no, ret: p.ret, name: p.name}); const tok = ++runTok;
          const oldBox = content.querySelector('#rf-upd'); if(oldBox) oldBox.remove(); root._ignored = '';
          autofill(root, cur);
          let hadDraft = false;
          if(!forceAuto){
            try{
              const d = await R.api('rf.draft', {no: p.no});
              if(d){
                hadDraft = true; const fresh = snapshot(root); restore(root, d); st.textContent = 'استُرجعت المسودة المحفوظة لهذا الموظف';
                const diffs = diffFresh(d, fresh), sig = JSON.stringify(diffs.map(x => [x.k, x.newv]));
                if(diffs.length && sig !== (d.ignored || '')) showUpdateNotice(content, root, diffs, fresh, () => { if(root._chg) root._chg(); });
              } else st.textContent = '';
            }catch(e){}
          } else st.textContent = '';
          // خانة الصورة: إن لم تكن في المسودة صورة تُجلب صورة الموظف من بياناته
          try{ const ph = root.querySelector('#rf-photo'); if(ph && !ph.querySelector('img')){ const r = await R.api('rf.photo', {no: p.no, ret: p.ret}); if(r && r.src && tok === runTok && state.no === p.no) ph.innerHTML = '<img src="' + r.src + '">'; } }catch(e){}
          autoAttach(p, tok, hadDraft);
        } finally { loading = false; }
      }
      sel.onchange = () => load(sel.value, false);
      content.querySelector('#rf-back').onclick = async () => { clearTimeout(tmr); try{ if(state.no) await doSave(); }catch(e){} back(); };
      content.querySelector('#rf-refill').onclick = async () => { if(!state.src) return toast('اختر موظفاً أولاً'); if(await R.confirm('إعادة التعبئة من البرنامج ستستبدل ما أدخلته يدوياً في هذه الاستمارة. متابعة؟', 'إعادة التعبئة')){ await load(state.src, true); await doSave(); } };
      content.querySelector('#rf-clear').onclick = async () => { if(!state.no) return; if(await R.confirm('مسح كل بيانات الاستمارة (وحذف المسودة المحفوظة لهذا الموظف)؟', 'مسح')){ clearTimeout(tmr); try{ await R.api('rf.delDraft', {no: state.no}); }catch(e){} state = {no: '', src: null}; sel.value = ''; reset(root); st.textContent = ''; } };
      content.querySelector('#rf-ocr').onclick = () => { if(!state.src) return toast('اختر موظفاً أولاً'); const p = findP(state.src); if(p) ocrDialog(root, p, n => toast(n ? 'أُدخلت ' + n + ' قيمة من المرفقات' : 'لم يُدخل شيء', n ? 'ok' : '')); };
      content.querySelector('#rf-file-btn').onclick = async () => { if(!state.no || !cur) return toast('اختر موظفاً أولاً'); await doSave(); const d = Object.assign({}, cur); const nm = [cur.first, cur.father, cur.grand].filter(Boolean).join(' ') || state.no; await saveFile('استمارة-تقاعد-' + nm.replace(/\s+/g, '-') + '-' + state.no + '.html', standaloneHtml(root, d)); };
      content.querySelector('#rf-print').onclick = async () => {
        flagNeeds(root); const miss = root.querySelectorAll('.rf-need').length;
        if(miss && !await R.confirm('يوجد ' + miss + ' حقل إلزامي فارغ (ملوّن بالبرتقالي). هل تريد الطباعة على أي حال؟', 'طباعة')) return;
        R.try(() => R.print(printHtml(root), 'الاستمارة التقاعدية'));
      };
      // Esc يرجع للشاشة السابقة (إن لم تكن هناك نافذة مفتوحة)
      const onKey = e => { if(e.key !== 'Escape' || document.querySelector('.ov')) return; const t = e.target; if(t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && t.type !== 'checkbox') return; content.querySelector('#rf-back').click(); };
      document.addEventListener('keydown', onKey);
      if(ctx.no){ const v = (arr.some(x => x.no === ctx.no) ? 'a:' : 'r:') + ctx.no; if([...sel.options].some(o => o.value === v)){ sel.value = v; await load(v, false); } }
      return () => { alive = false; document.removeEventListener('keydown', onKey); clearTimeout(tmr); if(state.no && !loading) R.api('rf.saveDraft', {no: state.no, value: snapshot(root)}).catch(() => {}); };
    },
  };
})();
