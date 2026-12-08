// تقرير الرواتب (الدائمون: القوالب والتخصيص — العقود: حسب نوع العقد) وملف Excel لقائمة الرواتب.
// منقول حرفياً من البرنامج السابق (payroll_report.js / contract.js / exportPayrollXlsx) مع بيئة تحاكي متغيّراته العامة،
// ليطابق ناتج HTML والأرقام تماماً. يُولَّد في العملية الرئيسية ويُرسل للطباعة.
/* eslint-disable */
module.exports = function make(G) {
  const { t, fmt, fmtDate, monthLabel, rwbHeadNames, sealInnerHtml, isContractMode, computeEmployeeCalc, getEffectiveEntitlementValues,
    ENTITLEMENT_FIELDS, DEDUCTION_FIELDS, contractTypeOf, ctHiddenOf, contractTypesCache, employeesCache, activePayrollMonth, toast, XLSXLite } = G;
  const window = { rwbSigHtml: G.rwbSigHtml, __orgName: G.orgName, __accountingRegion: G.region };
  const rwbSigHtml = G.rwbSigHtml, G_sigItems = G.sigItems || (() => []);
  const localStorage = { getItem: () => G.optsJson || null, setItem() {} };
  const document = { documentElement: { dir: 'rtl' } };
  const currentLang = 'ar';
  // photos.js بالبرنامج السابق: عرض الآيبان مقسّماً كل 4 خانات
  const rwbIbanHtml = s => { const v = String(s == null ? '' : s).replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x6F0)).replace(/[^A-Za-z0-9]/g, '').toUpperCase().replace(/(.{4})(?=.)/g, '$1 '); return v ? '<bdi dir="ltr" data-no-digits style="unicode-bidi:isolate;letter-spacing:.5px">' + v + '</bdi>' : '—'; };
  const pc = () => ({ primary: '#1E2A5E', primary2: '#33418F', accent: '#9B2C4E', positive: '#1F8A5F', negative: '#B23A52' });
  const KEY = 'rwb_payroll_report_opts';
  const L = (ar, en, ku) => ({ar, en, ku: ku || en})[(typeof currentLang !== 'undefined' && currentLang) || 'ar'] || ar;
  const esc2 = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function catalog(){
    // الترتيب الافتراضي المعتمد للتقرير وملف Excel (lay:3)
    const I = (key, label, w, off) => ({key, label, cat:'info', w, off});
    const E = (key, label) => ({key, label, cat:'ent', num:true, w:1});
    const D = (key, label) => ({key, label, cat:'ded', num:true, w:1});
    const LB = {location_allowance:'مخصصات الموقع الجغرافي', university_allowance:'مخصصات بحثية', retirement_15_entitlement:'المساهمة التقاعدية 15٪ (استحقاق)',
      retirement_15_deduction:'المساهمة التقاعدية 15٪ (استقطاع)', other_deduction:'استقطاعات اخرى'};
    const ef = k => { const f = ENTITLEMENT_FIELDS.find(x => x.key === k); return f ? E(k, LB[k] || f.label) : null; };
    const df = k => { const f = DEDUCTION_FIELDS.find(x => x.key === k); return f ? D(k, LB[k] || f.label) : null; };
    const ents = ['base_salary','cert_allowance','craft_allowance','position_allowance','engineering_allowance','professional_allowance','hazard_allowance','location_allowance','marriage_allowance','children_allowance','retirement_15_entitlement','university_allowance'];
    const deds = ['income_tax','social_care','retirement_15_deduction','retirement_withholding_10','advance_deduction','other_deduction'];
    // أي حقل غير مذكور أعلاه يبقى في مكانه ضمن مجموعته حتى لا يضيع من المجاميع
    const rest = (all, used) => all.map(f => f.key).filter(k => !used.includes(k));
    return [
      I('employee_no', t('employee_no'), 1.1), I('full_name', t('employee_full_name'), 2.4), I('job_title', t('job_title_field'), 1.7),
      I('job_grade', t('job_grade'), .9), I('job_stage', t('job_stage'), .9), I('education_level', t('education_level'), 1.2),
      ...[...ents, ...rest(ENTITLEMENT_FIELDS, ents)].map(ef).filter(Boolean),
      {key:'totalEntitlements', label:t('total_entitlements'), cat:'ent', num:true, total:true, w:1.1},
      ...[...deds, ...rest(DEDUCTION_FIELDS, deds)].map(df).filter(Boolean),
      {key:'totalDeductions', label:t('total_deductions'), cat:'ded', num:true, total:true, w:1.1},
      {key:'netSalary', label:t('net_salary'), cat:'net', num:true, total:true, w:1.2},
      I('iban', t('iban_label'), 2.2, true), I('notes', t('booklet_notes'), 1.6, true),
    ];
  }
  const SORT_KEYS = () => [
    ['full_name', t('employee_full_name')], ['employee_no', t('employee_no')], ['job_title', t('job_title_field')],
    ['education_level', t('education_level')], ['job_grade', t('job_grade')], ['job_stage', t('job_stage')],
    ['netSalary', t('net_salary')], ['totalEntitlements', t('total_entitlements')], ['totalDeductions', t('total_deductions')],
  ];

  // ── نماذج تصميم تقرير الرواتب (قابلة للتخصيص: الألوان، الخط، الحجم) ──
  const TEMPLATES = {
    modern:  {name:'عصري ملوّن', P:'#4338ca', E:'#2563eb', D:'#e11d48', N:'#059669', grad:true,  hdr:'band', zebra:true,  radius:14,
              gr:{P:['#4338ca','#6d28d9'], E:['#0ea5e9','#2563eb'], D:['#fb7185','#e11d48'], N:['#34d399','#059669']}, band:'linear-gradient(120deg,#4338ca,#7c3aed 55%,#db2777)'},
    classic: {name:'رسمي كلاسيكي', P:'#1f3a5f', E:'#2c5282', D:'#9b2c2c', N:'#276749', grad:false, hdr:'band', zebra:true,  radius:4},
    green:   {name:'أخضر حكومي', P:'#166534', E:'#15803d', D:'#b45309', N:'#0f766e', grad:true,  hdr:'band', zebra:true,  radius:10},
    elegant: {name:'أنيق داكن', P:'#292524', E:'#a16207', D:'#9f1239', N:'#3f6212', grad:false, hdr:'band', zebra:true,  radius:8},
    minimal: {name:'بسيط فاتح', P:'#0f172a', E:'#334155', D:'#334155', N:'#0f172a', grad:false, hdr:'light', zebra:false, radius:0},
    ocean:   {name:'محيطي أزرق', P:'#075985', E:'#0284c7', D:'#0e7490', N:'#0d9488', grad:true,  hdr:'band', zebra:true,  radius:10},
    sunset:  {name:'غروب برتقالي', P:'#9a3412', E:'#ea580c', D:'#be123c', N:'#ca8a04', grad:true,  hdr:'band', zebra:true,  radius:12},
    royal:   {name:'ملكي بنفسجي', P:'#581c87', E:'#7e22ce', D:'#be185d', N:'#4338ca', grad:true,  hdr:'band', zebra:true,  radius:12},
    rose:    {name:'وردي أنيق', P:'#9d174d', E:'#db2777', D:'#7c3aed', N:'#0f766e', grad:true,  hdr:'band', zebra:true,  radius:14},
    forest:  {name:'غابة خضراء', P:'#14532d', E:'#16a34a', D:'#a16207', N:'#0f766e', grad:false, hdr:'band', zebra:true,  radius:8},
    gold:    {name:'ذهبي فاخر', P:'#713f12', E:'#b45309', D:'#9f1239', N:'#4d7c0f', grad:true,  hdr:'band', zebra:true,  radius:10},
    graphite:{name:'رمادي جرافيت', P:'#1f2937', E:'#475569', D:'#6b7280', N:'#111827', grad:false, hdr:'band', zebra:true,  radius:6},
    sky:     {name:'سماوي فاتح', P:'#0369a1', E:'#0ea5e9', D:'#f97316', N:'#10b981', grad:true,  hdr:'light', zebra:true,  radius:10},
    coral:   {name:'مرجاني', P:'#be123c', E:'#f43f5e', D:'#f59e0b', N:'#14b8a6', grad:true,  hdr:'band', zebra:true,  radius:12},
    midnight:{name:'ليلي كحلي', P:'#0b1437', E:'#1d4ed8', D:'#b91c1c', N:'#047857', grad:false, hdr:'band', zebra:true,  radius:6},
    mint:    {name:'نعناعي هادئ', P:'#115e59', E:'#14b8a6', D:'#f97316', N:'#0891b2', grad:true,  hdr:'light', zebra:true,  radius:10},
    mono:    {name:'أبيض وأسود (توفير حبر)', P:'#000000', E:'#404040', D:'#404040', N:'#000000', grad:false, hdr:'light', zebra:true, radius:0},
  };
  const hex2 = h => { h = String(h || '#000').replace('#', ''); if(h.length === 3) h = h.split('').map(x => x + x).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (c, w, r) => { const a = hex2(c), b = hex2(w); return toHex(a.map((v, i) => v * (1 - r) + b[i] * r)); };   // r = نسبة اللون الثاني
  function tokens(o){
    const base = TEMPLATES[o.tpl] || TEMPLATES.modern, cc = o.cc || {};
    const P = cc.P || base.P, E = cc.E || base.E, D = cc.D || base.D, N = cc.N || base.N;
    const gen = c => [mix(c, '#ffffff', .22), c];
    const pair = (k, c) => (cc[k] ? gen(c) : ((base.gr && base.gr[k]) || gen(c)));
    const bg = (k, c) => { const g = pair(k, c); return base.grad ? 'linear-gradient(135deg,' + g[0] + ',' + g[1] + ')' : c; };
    const light = base.hdr === 'light';
    const zebra = cc.zebra == null ? base.zebra : !!cc.zebra;
    const tint = c => [mix(c, '#ffffff', .955), zebra ? mix(c, '#ffffff', .9) : mix(c, '#ffffff', .955)];
    const bandGrad = base.band && !cc.P ? base.band : 'linear-gradient(120deg,' + P + ',' + mix(P, '#7c3aed', .45) + ' 60%,' + mix(P, '#db2777', .35) + ')';
    // رأس التقرير: بلا لون (الافتراضي) | حسب القالب | لون مخصص
    const hm = cc.hdr === 'tpl' || cc.hdr === 'custom' ? cc.hdr : 'none';
    const hc = /^#[0-9a-f]{6}$/i.test(cc.hdrC || '') ? cc.hdrC : P;
    const lum = c => { const a = hex2(c); return (0.299 * a[0] + 0.587 * a[1] + 0.114 * a[2]) / 255; };
    const hv = hm === 'none' ? {band:'#ffffff', fg:'#111111', sub:'#555555', pill:'#f1f3f6', box:'#f6f7f9', shadow:'none', border:'1.5px solid #c9ced8'}
      : hm === 'custom' ? (lum(hc) > .62 ? {band:hc, fg:'#111111', sub:'#444444', pill:'rgba(0,0,0,.08)', box:'rgba(0,0,0,.07)', shadow:'none', border:'none'} : {band:hc, fg:'#ffffff', sub:'rgba(255,255,255,.85)', pill:'rgba(255,255,255,.2)', box:'rgba(255,255,255,.18)', shadow:'0 4px 14px rgba(0,0,0,.18)', border:'none'})
      : null;
    const fgc = k => /^#[0-9a-f]{6}$/i.test(cc[k] || '') ? cc[k] : '';
    const out = {
      scale: Number(cc.scale) > 0 ? Number(cc.scale) : DEF_SCALE, font: cc.font || '', radius: base.radius,
      cat: {info: bg('P', P), ent: bg('E', E), ded: bg('D', D), net: bg('N', N)},
      catSolid: {info: P, ent: E, ded: D, net: N},
      tint: {info: ['#FFFFFF', zebra ? mix(P, '#ffffff', .94) : '#FFFFFF'], ent: tint(E), ded: tint(D), net: tint(N)},
      colbg: {ent: mix(E, '#ffffff', .975), ded: mix(D, '#ffffff', .975), net: mix(N, '#ffffff', .96)},
      border: mix(P, '#ffffff', .8), ink: '#1f2340', nameFg: mix(P, '#000000', .35), seqFg: P, netFg: mix(N, '#000000', .2),
      thBorder: 'rgba(255,255,255,.55)',
      band: light ? '#ffffff' : (base.grad ? bandGrad : P),
      bandFg: light ? P : '#ffffff', bandSub: light ? '#555555' : 'rgba(255,255,255,.82)', bandPill: light ? mix(P, '#ffffff', .9) : 'rgba(255,255,255,.2)', bandBox: light ? mix(P, '#ffffff', .92) : 'rgba(255,255,255,.18)',
      bandShadow: light ? 'none' : '0 4px 14px rgba(0,0,0,.18)', bandBorder: light ? '2px solid ' + P : 'none',
      totBg: base.grad ? 'linear-gradient(135deg,' + mix(P, '#ffffff', .86) + ',' + mix(P, '#ffffff', .93) + ')' : mix(P, '#ffffff', .9), totFg: mix(P, '#000000', .25), totBorder: mix(P, '#ffffff', .7),
      grandBg: base.grad ? bandGrad : P, grandFg: '#ffffff',
      fg: {info: fgc('fgI'), ent: fgc('fgE'), ded: fgc('fgD'), net: fgc('fgN')},
      hf: {info: fgc('hfI') || '#ffffff', ent: fgc('hfE') || '#ffffff', ded: fgc('hfD') || '#ffffff', net: fgc('hfN') || '#ffffff'},
    };
    if(hv){ out.band = hv.band; out.bandFg = hv.fg; out.bandSub = hv.sub; out.bandPill = hv.pill; out.bandBox = hv.box; out.bandShadow = hv.shadow; out.bandBorder = hv.border; }
    return out;
  }
  const DEF_SCALE = .75, DEF_PER = 22;
  const rwbReportTemplates = () => Object.keys(TEMPLATES).map(k => Object.assign({key: k}, TEMPLATES[k]));
  
  function defaults(){
    return {title:'', cols: catalog().map(c => ({key:c.key, on: !c.off})), sorts:[], filters:{name:'', no:'', education:'', grade:'', stage:'', title:''}, recalc:true, perPage:DEF_PER, signatures:true, tpl:'modern', cc:{}, hideZero:true, hideDate:true, lay:3, v:2};
  }
  function load(){
    let o = null; try{ o = JSON.parse(localStorage.getItem(KEY) || 'null'); }catch(e){}
    const d = defaults(); if(!o) return d;
    if(o.v !== 2){ delete o.perPage; if(o.cc) delete o.cc.scale; o.v = 2; }   // القيم الافتراضية الجديدة: 22 صفاً وخط 75%
    const known = new Set(d.cols.map(c => c.key));
    const cols = (o.cols || []).filter(c => known.has(c.key));
    d.cols.forEach(c => { if(!cols.some(x => x.key === c.key)) cols.push(c); });
    return Object.assign(d, o, {cols, filters: Object.assign(d.filters, o.filters || {}), sorts: (o.sorts || []).filter(s => s && s.key)});
  }
  function save(o){ try{ localStorage.setItem(KEY, JSON.stringify(o)); }catch(e){} }
  

  function rowValues(emp){
    const calc = computeEmployeeCalc(emp), v = {}, eff = getEffectiveEntitlementValues(emp);
    ENTITLEMENT_FIELDS.forEach(f => v[f.key] = Number(eff[f.key]) || 0);   // القيم الفعلية (أثر الغياب والإجازة) كما في الشاشة والإكسل
    v.totalEntitlements = calc.totalEntitlements;
    DEDUCTION_FIELDS.forEach(f => v[f.key] = calc.effectiveDebtFields[f.key] !== undefined ? calc.effectiveDebtFields[f.key] : (Number(emp[f.key]) || 0));
    v.totalDeductions = calc.totalDeductions; v.netSalary = calc.netSalary;
    return v;
  }
  function applyFilters(list, f){
    const q = s => String(s || '').trim().toLowerCase();
    return list.filter(e => {
      if(f.name && !q(e.full_name).includes(q(f.name))) return false;
      if(f.no && !q(e.employee_no).includes(q(f.no))) return false;
      if(f.education && (e.education_level || '') !== f.education) return false;
      if(f.grade && String(e.job_grade || '') !== f.grade) return false;
      if(f.stage && String(e.job_stage || '') !== f.stage) return false;
      if(f.title && (e.job_title || '') !== f.title) return false;
      return true;
    });
  }
  function applySort(list, sorts, order){
    if(!sorts.length){   // بلا فرز صريح: ترتيب جدول البرنامج (معرّفات الصفوف كما تظهر) إن وصل، والباقي في نهايته
      if(!Array.isArray(order) || !order.length) return list;
      const pos = new Map(order.map((id, i) => [id, i])), at = e => pos.has(e.id) ? pos.get(e.id) : order.length;
      return list.slice().sort((a, b) => at(a) - at(b));
    }
    const NUMK = new Set(['netSalary', 'totalEntitlements', 'totalDeductions']);
    const cache = new Map(list.map(e => [e, NUMK.size ? rowValues(e) : null]));
    return list.slice().sort((a, b) => {
      for(const s of sorts){
        let x, y;
        if(NUMK.has(s.key)){ x = cache.get(a)[s.key]; y = cache.get(b)[s.key]; }
        else { x = String(a[s.key] == null ? '' : a[s.key]); y = String(b[s.key] == null ? '' : b[s.key]); }
        const c = NUMK.has(s.key) ? (x - y) : x.localeCompare(y, 'ar', {numeric:true, sensitivity:'base'});
        if(c) return s.dir === 'desc' ? -c : c;
      }
      return 0;
    });
  }

  const payrollReportHtml = function(opts){
    if(isContractMode()) return ctReportsHtml('__all');
    const o = opts || load();
    const T = tokens(o), S = T.scale, fz = n => Math.round(n * S * 100) / 100;
    const cat = Object.fromEntries(catalog().map(c => [c.key, c]));
    let cols = o.cols.filter(c => c.on && cat[c.key]).map(c => cat[c.key]);
    const _hn = rwbHeadNames(), org = _hn.main, region = '', directorate = _hn.sub;
    const printDate = fmtDate(new Date().toISOString().slice(0, 10));
    const NAVY = '#1E2A5E';
    let list = employeesCache.filter(e => e.payroll_month === activePayrollMonth);
    list = applySort(applyFilters(list, o.filters), o.sorts);
    if(o.hideZero && list.length){ const vs = list.map(rowValues); cols = cols.filter(c => !(c.num && !c.total && vs.every(v => !v[c.key]))); }
    const per = Math.max(5, Math.min(40, Number(o.perPage) || DEF_PER));
    const pages = []; for(let i = 0; i < list.length; i += per) pages.push(list.slice(i, i + per)); if(!pages.length) pages.push([]);
    const title = (o.title || '').trim() || t('payroll_report_title');
    const visEnt = cols.filter(c => c.cat === 'ent' && !c.total).map(c => c.key), visDed = cols.filter(c => c.cat === 'ded' && !c.total).map(c => c.key);
    const adjust = v => {
      if(!o.recalc) return v;
      const w = Object.assign({}, v);
      w.totalEntitlements = visEnt.reduce((s, k) => s + (v[k] || 0), 0);
      w.totalDeductions = visDed.reduce((s, k) => s + (v[k] || 0), 0);
      w.netSalary = w.totalEntitlements - w.totalDeductions;
      return w;
    };
    const sumW = cols.reduce((s, c) => s + c.w, 0) + .5;
    const colgroup = '<colgroup><col style="width:' + (.5 / sumW * 100).toFixed(2) + '%">' + cols.map(c => '<col style="width:' + (c.w / sumW * 100).toFixed(2) + '%' + (c.cat === 'ent' ? ';background:' + T.colbg.ent : c.cat === 'ded' ? ';background:' + T.colbg.ded : c.cat === 'net' ? ';background:' + T.colbg.net : '') + '">').join('') + '</colgroup>';
    // سكن عصري بألوان زاهية: كل فئة أعمدة بتدرّج خاص (استحقاقات: أزرق/تركوازي، استقطاعات: برتقالي/وردي، صافي: أخضر)
    const PX = 'print-color-adjust:exact;-webkit-print-color-adjust:exact;';
    const CATSTYLE = {
      info:[T.cat.info, T.catSolid.info, '#fff', ''],
      ent:[T.cat.ent, T.catSolid.ent, '#fff', t('entitlements_side')],
      ded:[T.cat.ded, T.catSolid.ded, '#fff', t('deductions_side')],
      net:[T.cat.net, T.catSolid.net, '#fff', t('net_salary')]};
    const TINT = T.tint;
    let catRow = '<tr><td style="background:#fff;border:none;height:2px"></td>';
    for(let i = 0; i < cols.length;){
      let j = i; while(j < cols.length && cols[j].cat === cols[i].cat) j++;
      const k = cols[i].cat, n = j - i;
      catRow += k === 'info' ? '<td colspan="' + n + '" style="background:#fff;border:none"></td>' :
        '<td colspan="' + n + '" style="' + PX + 'background:' + CATSTYLE[k][0] + ';border:1px solid #fff;border-radius:' + Math.min(6, T.radius) + 'px ' + Math.min(6, T.radius) + 'px 0 0;color:' + T.hf[k] + ';font-size:' + fz(9) + 'px;font-weight:800;text-align:center;padding:3px;letter-spacing:.2px">' + CATSTYLE[k][3] + '</td>';
      i = j;
    }
    catRow += '</tr>';
    // ملاءمة الخط تلقائياً لعرض العمود ولأطول كلمة/رقم فيه (التفاف على الكلمات ثم تصغير عند الحاجة)
    const PAGE_PX = 277 * 3.78, sumWc = cols.reduce((a, c) => a + c.w, 0) + .5;
    const allVals = list.map(e => adjust(rowValues(e)));
    const fitFs = (c, text, base, minFs, factor) => {
      const colPx = PAGE_PX * c.w / sumWc - 5;
      const longest = Math.max(...String(text).split(/\s+/).map(w => w.length), 1);
      return Math.max(minFs, Math.min(base, Math.round(colPx / (longest * factor) * 10) / 10));
    };
    const tdFs = {};
    cols.forEach(c => {
      let longestTxt = '';
      allVals.forEach((v, i) => { const x = c.num ? fmt(Math.max(Math.abs(v[c.key] || 0), 0)) : String(list[i][c.key] == null ? '' : list[i][c.key]); if(x.split(/\s+/).sort((a, b) => b.length - a.length)[0].length > longestTxt.length) longestTxt = x.split(/\s+/).sort((a, b) => b.length - a.length)[0]; });
      if(c.num){ const g = fmt(allVals.reduce((a, v) => a + (v[c.key] || 0), 0)); if(g.length > longestTxt.length) longestTxt = g; }
      tdFs[c.key] = fitFs(c, longestTxt || '0', fz(8.6), Math.min(5.6, fz(5.6)), c.num ? .6 : .62);
    });
    const thStyle = (c, fs) => PX + 'padding:5px 2px;border:1px solid ' + T.thBorder + ';font-size:' + fs + 'px;line-height:1.25;font-weight:800;white-space:normal!important;word-break:normal!important;overflow-wrap:normal!important;hyphens:none;background:' + CATSTYLE[c][0] + ';color:' + T.hf[c] + ' !important;text-align:center;vertical-align:middle';
    const head = '<tr><th style="' + thStyle('info', fz(8)) + '">ت</th>' + cols.map(c => '<th style="' + thStyle(c.cat, fitFs(c, c.label, fz(8.6), Math.min(5.2, fz(5.2)), .66)) + '">' + esc2(c.label) + '</th>').join('') + '</tr>';
    const nInfo = cols.filter(c => c.cat === 'info').length;
    // رأس جدول مجاميع الصفحات: أعمدة البيانات تُستبدل بخانة واحدة «اسم الورقة»
    const headSum = '<tr><th colspan="' + (nInfo + 1) + '" style="' + thStyle('info', fz(9)) + '">' + L('اسم الورقة', 'Sheet name', 'ناوی لاپەڕە') + '</th>' + cols.filter(c => c.cat !== 'info').map(c => '<th style="' + thStyle(c.cat, fitFs(c, c.label, fz(8.6), Math.min(5.2, fz(5.2)), .66)) + '">' + esc2(c.label) + '</th>').join('') + '</tr>';
    const numCols = cols.filter(c => c.num);
    const grand = {}; numCols.forEach(c => grand[c.key] = 0);
    const td = (v, ex, fs, num) => '<td style="padding:3px 2px;border:1px solid ' + T.border + ';font-size:' + fs + 'px;text-align:center;vertical-align:middle;line-height:1.3;color:' + T.ink + ';' + (num ? 'white-space:nowrap;font-weight:600;' : 'word-break:normal;overflow-wrap:anywhere;') + PX + (ex || '') + '">' + v + '</td>';
    const fmtVal = c => c.key === 'iban' ? (typeof rwbIbanHtml === 'function' ? rwbIbanHtml(c.v) : esc2(c.v)) : (c.num ? fmt(c.v) : esc2(c.v));
    const totalsRow = (label, vals, strong) => {
      const st = strong ? PX + 'padding:5px 2px;border:1px solid ' + T.catSolid.info + ';font-size:' + fz(8.6) + 'px;text-align:center;font-weight:900;color:' + T.grandFg + ';background:' + T.grandBg + ';white-space:nowrap'
        : PX + 'padding:4px 2px;border:1px solid ' + T.totBorder + ';font-size:' + fz(8.2) + 'px;text-align:center;font-weight:800;color:' + T.totFg + ';background:' + T.totBg + ';white-space:nowrap';
      const lead = nInfo + 1;
      return '<tr><td colspan="' + lead + '" style="' + st + ';white-space:normal">' + label + '</td>' + cols.filter(c => c.cat !== 'info').map(c => '<td style="' + st + ';font-size:' + Math.min(fz(8.6), tdFs[c.key]) + 'px">' + (c.num ? fmt(vals[c.key]) : '') + '</td>').join('') + '</tr>';
    };
    const bandHtml = pn => '<div style="' + PX + 'display:flex;align-items:center;gap:12px;padding:10px 14px;border-radius:' + T.radius + 'px;margin-bottom:10px;color:' + T.bandFg + ';background:' + T.band + ';box-shadow:' + T.bandShadow + ';border:' + T.bandBorder + '">' +
        '<div class="seal" style="width:48px;height:48px;flex:none;background:#fff;border-radius:50%;overflow:hidden;border:1.5px solid rgba(0,0,0,.12)">' + sealInnerHtml() + '</div>' +
        '<div style="flex:1;text-align:center"><div style="font-weight:900;font-size:' + fz(16) + 'px;color:' + T.bandFg + ';letter-spacing:.3px">' + org + '</div>' +
        ((directorate || region) ? '<div style="font-weight:700;font-size:' + fz(11.5) + 'px;margin-top:2px;color:' + T.bandSub + '">' + [directorate, region].filter(Boolean).join(' — ') + '</div>' : '') +
        '<div style="display:inline-block;margin-top:5px;padding:2px 14px;border-radius:999px;background:' + T.bandPill + ';font-weight:900;font-size:' + fz(13.5) + 'px;color:' + T.bandFg + '">' + esc2(title) + '</div>' +
        '<div style="font-size:' + fz(9.5) + 'px;color:' + T.bandSub + ';margin-top:4px">' + t('payroll_month_label') + ': <b style="color:' + T.bandFg + '">' + monthLabel(activePayrollMonth) + '</b> — ' + t('report_print_date') + ': ' + printDate + '</div></div>' +
        '<div style="flex:none;text-align:center;font-size:9px;min-width:80px;border-radius:10px;padding:5px 8px;background:' + T.bandBox + ';color:' + T.bandFg + '"><div style="font-weight:800">' + t('page_label') + '</div><div dir="ltr" style="font-weight:900;font-size:12px;unicode-bidi:isolate">' + pn + '</div><div style="font-size:8.5px;color:' + T.bandSub + '">' + list.length + '</div></div></div>';
    const totalPages = pages.length + (pages.length > 1 && numCols.length ? 1 : 0);
    let seq = 0;
    const pts = [], spacerRow = '<tr><td colspan="' + (cols.length + 1) + '" style="height:16px;border:none !important;background:#fff !important;padding:0"></td></tr>';
    const pagesHtml = pages.map((pageRows, pi) => {
      const last = pi === pages.length - 1, pt = {}; numCols.forEach(c => pt[c.key] = 0); pts.push(pt);
      const rows = pageRows.map((emp, idx) => {
        const v = adjust(rowValues(emp)); numCols.forEach(c => { pt[c.key] += v[c.key] || 0; grand[c.key] += v[c.key] || 0; });
        const z = idx % 2;
        seq++;
        return '<tr>' + td(seq, 'background:' + TINT.info[z] + ';color:' + (T.fg.info || T.seqFg) + ';font-weight:800', fz(8), true) + cols.map(c => td(fmtVal({key:c.key, num:c.num, v: c.num ? v[c.key] : (emp[c.key] == null ? '' : emp[c.key])}), 'background:' + TINT[c.cat][z] + (c.key === 'netSalary' ? ';color:' + T.netFg + ';font-weight:800' : '') + (c.cat === 'info' && c.key === 'full_name' ? ';font-weight:700;color:' + T.nameFg : '') + (T.fg[c.cat] ? ';color:' + T.fg[c.cat] + ' !important' : ''), tdFs[c.key], c.num)).join('') + '</tr>';
      }).join('');
      const sumPage = pages.length > 1;
      const sig = last && !sumPage && o.signatures !== false ? '<div style="height:70px"></div>' + ((window.rwbSigHtml && rwbSigHtml('payroll_report')) || '<div style="display:flex;justify-content:space-between;margin-top:46px;text-align:center;font-size:10px">' +
        [t('sig_preparer'), t('signature_auditor_sig'), t('signature_manager')].map(s => '<div style="flex:1"><div style="border-top:1.2px solid #333;padding-top:5px;margin:0 10px;font-weight:700">' + s + '</div></div>').join('') + '</div>') : '';
      return '<div style="' + (last && !sumPage ? '' : 'page-break-after:always') + '">' +
        bandHtml((pi + 1) + ' / ' + totalPages) +
        '<table style="width:100%;border-collapse:collapse;table-layout:fixed">' + colgroup + '<thead>' + catRow + head + '</thead><tbody>' + rows +
        (numCols.length ? totalsRow(t('page_total_label'), pt, false) + (last && !sumPage ? totalsRow(t('grand_total_label'), grand, true) : '') : '') + '</tbody></table>' + sig + '</div>';
    }).join('');
    // ورقة مستقلة: مجاميع الأوراق + المجموع النهائي + التواقيع
    let summaryHtml = '';
    if(pages.length > 1 && numCols.length){
      const sigS = o.signatures !== false ? '<div style="height:70px"></div>' + ((window.rwbSigHtml && rwbSigHtml('payroll_report')) || '<div style="display:flex;justify-content:space-between;margin-top:46px;text-align:center;font-size:10px">' +
        [t('sig_preparer'), t('signature_auditor_sig'), t('signature_manager')].map(s => '<div style="flex:1"><div style="border-top:1.2px solid #333;padding-top:5px;margin:0 10px;font-weight:700">' + s + '</div></div>').join('') + '</div>') : '';
      summaryHtml = '<div>' + bandHtml(totalPages + ' / ' + totalPages) + '<table style="width:100%;border-collapse:collapse;table-layout:fixed">' + colgroup + '<thead>' + catRow + headSum + '</thead><tbody>' +
        pts.map((x, i) => totalsRow(t('page_total_label') + ' (' + (i + 1) + ')', x, false)).join('') + spacerRow + totalsRow(t('grand_total_label'), grand, true) + '</tbody></table>' + sigS + '</div>';
    }
    const fq = T.font ? '<style>html body #print-area .rpt-wrap,html body #print-area .rpt-wrap *{font-family:"' + String(T.font).replace(/["\\<>]/g, '') + '",Cairo,Tahoma,sans-serif !important}</style>' : '';
    return '<style>@page{size:A4 landscape;margin:9mm}</style>' + fq + '<div class="rpt-wrap">' + pagesHtml + summaryHtml + '</div>';
  };

function ctVisibleFields(typeName){
  const hid = ctHiddenOf(typeName);
  return {ent: ENTITLEMENT_FIELDS.filter(f => !hid.includes(f.key)), ded: DEDUCTION_FIELDS.filter(f => !hid.includes(f.key))};
}
function ctTypesInMonth(){
  const set = new Set(employeesCache.filter(e => e.payroll_month === activePayrollMonth).map(contractTypeOf));
  const order = contractTypesCache.map(c => c.name).filter(n => set.has(n));
  set.forEach(n => { if(!order.includes(n)) order.push(n); });
  return order;
}
function ctReportModel(typeName){
  const recs = employeesCache.filter(e => e.payroll_month === activePayrollMonth && contractTypeOf(e) === typeName);
  const vis = ctVisibleFields(typeName);
  const head = ['ت', t('employee_no'), t('employee_full_name'), t('job_title_field'), t('education_level'),
    ...vis.ent.map(f => f.label), t('total_entitlements'), ...vis.ded.map(f => f.label), t('total_deductions'), t('net_salary'),
    t('absence_days'), t('booklet_notes')];
  const nNum = vis.ent.length + 1 + vis.ded.length + 1 + 1;
  const totals = Array(nNum).fill(0); let absSum = 0;
  const rows = recs.map((e, i) => {
    const c = computeEmployeeCalc(e);
    const nums = [...vis.ent.map(f => c.effectiveFields[f.key] || 0), c.totalEntitlements,
      ...vis.ded.map(f => c.effectiveDebtFields[f.key] !== undefined ? c.effectiveDebtFields[f.key] : (Number(e[f.key]) || 0)),
      c.totalDeductions, c.netSalary];
    nums.forEach((v, k) => { totals[k] += v; });
    const abs = Number(e.absence_days) || 0; absSum += abs;
    return {text: [i + 1, e.employee_no || '', e.full_name || '', e.job_title || '', e.education_level || ''], nums, abs, notes: e.notes || ''};
  });
  return {type: typeName, head, rows, totals, absSum, nNum, vis};
}
function ctReportSectionHtml(m, first){
  const c = pc(), org = rwbHeadNames().main;
  const th = `border:1px solid #444;padding:3px 2px;background:#E8E8E8;color:#000;font-size:8px;line-height:1.2;word-break:break-word`;
  const td = `border:1px solid #666;padding:3px 2px;color:#000;font-size:7.5px;text-align:center;word-break:break-word`;
  const total = `${td};background:#D9D9D9;font-weight:800`;
  const body = m.rows.map(r => `<tr>${r.text.map((v, k) => `<td style="${td}${k === 2 ? ';text-align:start' : ''}">${v}</td>`).join('')}${r.nums.map((v, k) => `<td style="${td}${k === r.nums.length - 1 ? ';font-weight:700' : ''}">${fmt(v)}</td>`).join('')}<td style="${td}">${r.abs || ''}</td><td style="${td};text-align:start">${r.notes}</td></tr>`).join('');
  const sig = (window.rwbSigHtml && rwbSigHtml('contract')) || `<div style="display:flex;justify-content:space-around;margin-top:26px;font-size:10px;color:#000"><div>${t('signature_preparer')}<br><br>............</div><div>${t('signature_auditor_sig')}<br><br>............</div><div>${t('signature_manager')}<br><br>............</div></div>`;
  return `<div dir="${document.documentElement.dir || 'rtl'}" style="color:#000;background:#fff;padding:6px;font-family:inherit;${first ? '' : 'page-break-before:always;'}">
    <div style="text-align:center;border-bottom:2px solid #000;padding-bottom:6px;margin-bottom:8px"><div style="font-weight:800;font-size:15px">${org}</div>
    <div style="font-weight:700;font-size:13px;margin-top:3px">${t('ct_report_title')} — ${monthLabel(activePayrollMonth)}</div>
    <div style="font-weight:800;font-size:12px;margin-top:3px">${t('contract_type')}: ${m.type || t('ct_unspecified')} (${m.rows.length})</div></div>
    <table style="width:100%;border-collapse:collapse;table-layout:auto"><thead><tr>${m.head.map(h => `<th style="${th}">${h}</th>`).join('')}</tr></thead>
    <tbody>${body}<tr><td colspan="5" style="${total}">${t('ct_grand_total')}</td>${m.totals.map(v => `<td style="${total}">${fmt(v)}</td>`).join('')}<td style="${total}">${m.absSum || ''}</td><td style="${total}"></td></tr></tbody></table>
    ${sig}<div style="text-align:end;font-size:9px;color:#333;margin-top:8px">${t('report_print_date')}: ${fmtDate(new Date().toISOString().slice(0, 10))}</div></div>`;
}
function ctReportsHtml(typeFilter){
  const types = (typeFilter && typeFilter !== '__all') ? [typeFilter] : ctTypesInMonth();
  const models = types.map(ctReportModel).filter(m => m.rows.length);
  return '<style>@page{size:A4 landscape;margin:9mm}</style>' + models.map((m, i) => ctReportSectionHtml(m, i === 0)).join('');
}
function ctExportXlsx(typeFilter){
  const types = (typeFilter && typeFilter !== '__all') ? [typeFilter] : ctTypesInMonth();
  const models = types.map(ctReportModel).filter(m => m.rows.length);
  if(!models.length){ toast(t('no_data')); return; }
  const out = [[`${window.__orgName || t('app_title')} — ${t('ct_report_title')} — ${monthLabel(activePayrollMonth)}`], []];
  models.forEach(m => {
    out.push([`${t('contract_type')}: ${m.type || t('ct_unspecified')} (${m.rows.length})`]);
    out.push(m.head);
    m.rows.forEach(r => out.push([...r.text, ...r.nums, r.abs || '', r.notes]));
    out.push(['', '', '', '', t('ct_grand_total'), ...m.totals, m.absSum || '', '']);
    out.push([]);
  });
  XLSXLite.downloadWorkbook(`${t('ct_report_title')}_${activePayrollMonth}.xlsx`, t('ct_report_title'), out);
}
const XL_PAPER = {A4: 9, A3: 8, A5: 11, Legal: 5, Letter: 1};
function xlDefaults(){
  return {title:'', sheetName:'', cols: catalog().map(c => ({key:c.key, on: !c.off})), sorts:[], filters:{name:'', no:'', education:'', grade:'', stage:'', title:''}, recalc:true,
    serial:true, grand:true, hideZero:true, hideDate:true, sub:{region:true, month:true, date:true, count:true}, note:'', signatures:true,
    st:{hdrI:'#5B4BDB', hdrE:'#0E9F8E', hdrD:'#E8590C', hdrN:'#2F9E44', hdrFg:'#FFFFFF', titleFg:'#5B4BDB', zebra:true, zebraC:'#F3F0FF', border:'#C6CCDD', grandBg:'#FFF3BF', grandFg:'#5B4BDB', font:'Calibri', size:11, hdrSize:10, hdrH:40, rowH:0, numFmt:'#,##0', nameAlign:'center', netBold:true, boldTotals:true, widthScale:1},
    sh:{zoom:90, freezeHdr:true, freezeCols:2, filter:false, rtl:true, grid:true, tabColor:'', orient:'landscape', paper:'A4', fit:true, repeatHdr:true, marginTop:.5, marginBottom:.5, marginLeft:.3, marginRight:.3, header:true}, lay:3, v:1};
}
function exportPayrollXlsx(o0){
  if(isContractMode()){ ctExportXlsx('__all'); return; }
  const d = xlDefaults(), o = Object.assign(d, o0 || {}, {cols: (o0 && Array.isArray(o0.cols) && o0.cols.length) ? o0.cols : d.cols}, {st: Object.assign(d.st, (o0 && o0.st) || {}), sh: Object.assign(d.sh, (o0 && o0.sh) || {}), sub: Object.assign(d.sub, (o0 && o0.sub) || {}), filters: Object.assign(d.filters, (o0 && o0.filters) || {})});
  const cat = Object.fromEntries(catalog().map(c => [c.key, c]));
  const cols = (o.cols || []).filter(c => c.on && cat[c.key]).map(c => cat[c.key]);
  let list = employeesCache.filter(e => e.payroll_month === activePayrollMonth);
  list = applySort(applyFilters(list, o.filters), o.sorts || [], o.order);
  if(!list.length){ toast(t('no_data')); return; }
  const st = o.st, sh = o.sh, numK = cols.filter(c => c.num).map(c => c.key);
  const visEnt = cols.filter(c => c.cat === 'ent' && !c.total).map(c => c.key), visDed = cols.filter(c => c.cat === 'ded' && !c.total).map(c => c.key);
  const adj = v => { if(!o.recalc) return v; const w = Object.assign({}, v); w.totalEntitlements = visEnt.reduce((q, k) => q + (v[k] || 0), 0); w.totalDeductions = visDed.reduce((q, k) => q + (v[k] || 0), 0); w.netSalary = w.totalEntitlements - w.totalDeductions; return w; };
  const vals = list.map(e => adj(rowValues(e)));
  let keep = cols;
  if(o.hideZero){ const zero = new Set(cols.filter(c => c.num && !c.total && vals.every(v => !(v[c.key]))).map(c => c.key)); keep = cols.filter(c => !zero.has(c.key)); }
  const C = (o.serial ? [{key:'__n', label:'ت', cat:'info', w:5}] : []).concat(keep.map(c => ({key:c.key, label:c.label, cat:c.cat, num:c.num, total:c.total})));
  const totalCols = C.length, lastCol = XLSXLite.colLetter(totalCols - 1);
  if(!totalCols){ toast(t('no_data')); return; }
  const hex = (v, def) => /^#[0-9a-fA-F]{6}$/.test(v || '') ? v : def;
  const font = st.font || 'Calibri', sz = Math.max(8, Math.min(18, Number(st.size) || 11)), hsz = Math.max(8, Math.min(18, Number(st.hdrSize) || 10));
  const BORDER = hex(st.border, '#C6CCDD'), HF = hex(st.hdrFg, '#FFFFFF');
  const styles = [], cache = {};
  const S = x => { const k = JSON.stringify(x); if(cache[k] === undefined){ cache[k] = styles.length; styles.push(x); } return cache[k]; };
  const sTitle = S({font:{bold:true, size:15, color:hex(st.titleFg, '#1E2A5E'), name:font}, align:{h:'center', v:'center'}});
  const sSub = S({font:{size:10, color:'#5B6285', name:font}, align:{h:'center'}});
  const hdrBg = {info: hex(st.hdrI, '#1E2A5E'), ent: hex(st.hdrE, '#1E2A5E'), ded: hex(st.hdrD, '#1E2A5E'), net: hex(st.hdrN, '#1E2A5E')};
  const sHdr = k => S({font:{bold:true, size:hsz, color:HF, name:font}, fill:hdrBg[k], border:{color:BORDER}, align:{h:'center', v:'center', wrap:true}});
  const nf = ['#,##0', '0', '#,##0.00', '0.00'].includes(st.numFmt) ? st.numFmt : '#,##0';
  const zb = st.zebra ? hex(st.zebraC, '#F6F8FD') : null;
  const body = (c, alt) => { const x = {font:{size:sz, name:font, bold: (c.total && st.boldTotals) || (c.cat === 'net' && st.netBold) || undefined}, border:{color:BORDER}, align:{h: c.num ? 'center' : (c.key === 'full_name' || c.key === 'notes' || c.key === 'job_title') && st.nameAlign !== 'center' ? st.nameAlign : 'center', v:'center', wrap:true}}; if(alt && zb) x.fill = zb; if(c.num) x.numFmt = nf; return S(x); };
  const GB = hex(st.grandBg, '#EDF0FA'), GF = hex(st.grandFg, '#1E2A5E');
  const sGrand = c => { const x = {font:{bold:true, size:sz, color:GF, name:font}, fill:GB, border:{style:'medium', color:GF}, align:{h:'center', v:'center'}}; if(c.num) x.numFmt = nf; return S(x); };
  const sSigL = S({font:{bold:true, size:12, color:GF, name:font}, align:{h:'center', v:'center', wrap:true}}), sSigN = S({font:{size:11, name:font}, align:{h:'center', v:'center', wrap:true}}), sSigLine = S({align:{h:'center'}, border:{color:'#AAB2CC', only:['bottom']}}), sPlain = S({});
  const r3 = v => Math.round(v * 1000) / 1000;
  const sums = {}; numK.forEach(k => sums[k] = 0); vals.forEach(v => numK.forEach(k => { sums[k] += v[k] || 0; }));
  const info = (e, k) => k === 'full_name' ? e.full_name : k === 'job_title' ? e.job_title : k === 'iban' ? e.iban : k === 'notes' ? e.notes : e[k];
  const dataRows = list.map((emp, idx) => { const v = vals[idx], alt = idx % 2 === 1;
    return C.map(c => ({v: c.key === '__n' ? idx + 1 : c.num ? r3(v[c.key] || 0) : (info(emp, c.key) == null ? '' : info(emp, c.key)), s: body(c, alt)})); });
  const grandRow = C.map((c, ci) => ({v: c.key === '__n' ? '' : c.num ? r3(sums[c.key]) : (ci === (o.serial ? 1 : 0) ? t('grand_total_label') : ''), s: sGrand(c)}));
  const org = window.__orgName || t('app_title');
  const subLine = [o.sub.region ? (window.__accountingRegion || '') : '', o.sub.month ? `${t('payroll_month_label')}: ${monthLabel(activePayrollMonth)}` : '', (o.sub.date && !o.hideDate) ? `${t('report_print_date')}: ${fmtDate(new Date().toISOString().slice(0,10))}` : '', o.sub.count ? `${t('employees_count')} : ${list.length}` : ''].filter(Boolean).join('    |    ');
  const ttl = (o.title || '').trim() || t('payroll_report_title');
  const fill = (n, s) => Array(totalCols).fill({v:'', s});
  const pre = [], merges = [], heights = {};
  const put = (row, h) => { pre.push(row); if(h) heights[pre.length] = h; return pre.length; };
  const r1 = put(Object.assign(fill(0, sTitle), {0: {v:`${org} — ${ttl}`, s:sTitle}}), 28); merges.push(['A' + r1, lastCol + r1]);
  if(subLine){ const r = put(Object.assign(fill(0, sSub), {0: {v:subLine, s:sSub}}), 20); merges.push(['A' + r, lastCol + r]); }
  if((o.note || '').trim()){ const r = put(Object.assign(fill(0, sSub), {0: {v:String(o.note).trim(), s:sSub}}), 20); merges.push(['A' + r, lastCol + r]); }
  const hdrNo = pre.length + 1;
  const headerRow = C.map(c => ({v:c.label, s:sHdr(c.cat)}));
  heights[hdrNo] = Math.max(16, Number(st.hdrH) || 40);
  if(Number(st.rowH) > 0) for(let i = 0; i < list.length; i++) heights[hdrNo + 1 + i] = Number(st.rowH);
  const rows = [...pre, headerRow, ...dataRows];
  if(o.grand){
    rows.push(grandRow);
    // دمج خلية «المجموع النهائي» عبر أعمدة بيانات الموظف (قبل أول عمود مبالغ)
    const firstNum = C.findIndex(c => c.num); const gr = rows.length;
    if(firstNum > 1){ const lab = grandRow[o.serial ? 1 : 0]; grandRow[0] = {v: lab.v, s: lab.s}; for(let i = 1; i < firstNum; i++) grandRow[i] = {v:'', s: lab.s}; merges.push(['A' + gr, XLSXLite.colLetter(firstNum - 1) + gr]); }
  }
  if(o.signatures){
    const items = (G_sigItems() || []).filter(x => x && (x.label || x.name)).slice(0, 8);
    const sg = items.length ? items : [{label:t('signature_preparer')}, {label:t('signature_auditor_sig')}, {label:t('signature_manager')}];
    // لكل توقيع نطاق أعمدة مدموج خاص به حتى يظهر النص كاملاً دون تداخل
    const span = sg.map((_, i) => [Math.floor(i * totalCols / sg.length), Math.max(Math.floor(i * totalCols / sg.length), Math.floor((i + 1) * totalCols / sg.length) - 1)]);
    const blank = () => Array(totalCols).fill({v:'', s:sPlain});
    const sigRow = (fn, h, line) => {
      const r = blank(); rows.push(r); const n = rows.length; if(h) heights[n] = h;
      sg.forEach((it, i) => { let [a, z] = span[i]; if(line && z - a >= 2){ a++; z--; }
        r[a] = fn(it); for(let c = a + 1; c <= z; c++) r[c] = {v:'', s: r[a].s};
        if(z > a) merges.push([XLSXLite.colLetter(a) + n, XLSXLite.colLetter(z) + n]); });
    };
    rows.push(blank()); rows.push(blank());
    sigRow(it => ({v: it.label || '', s: sSigL}), 22);
    if(sg.some(x => x.name)) sigRow(it => ({v: it.name || '', s: sSigN}), 20);
    sigRow(() => ({v:'', s: sSigLine}), 30, true);
  }
  const W = {employee_no:12, full_name:28, job_title:20, education_level:14, job_grade:8, job_stage:8, iban:26, notes:24, totalEntitlements:14, totalDeductions:14, netSalary:15, __n:5};
  const ws = Math.max(.6, Math.min(2, Number(st.widthScale) || 1));
  const colWidths = C.map((c, i) => ({index:i, width: Math.round((W[c.key] || 13) * ws * 10) / 10}));
  const nm = String(o.sheetName || t('payroll_financial')).replace(/[\\\/\?\*\[\]:]/g, ' ').slice(0, 31) || t('payroll_financial');
  const lastData = hdrNo + list.length;
  XLSXLite.downloadWorkbook(`${ttl}_${activePayrollMonth}.xlsx`, nm, rows, {
    styles, colWidths, rowHeights: heights, merges,
    freezeRow: sh.freezeHdr ? hdrNo : 0, freezeCol: Math.max(0, Math.min(6, Number(sh.freezeCols) || 0)), autoFilter: sh.filter ? `A${hdrNo}:${lastCol}${lastData}` : '',
    zoom: Math.max(40, Math.min(200, Number(sh.zoom) || 90)), rtl: sh.rtl !== false, grid: sh.grid !== false, tabColor: /^#[0-9a-fA-F]{6}$/.test(sh.tabColor || '') ? sh.tabColor : '',
    print: { orientation: sh.orient === 'portrait' ? 'portrait' : 'landscape', fitToWidth: sh.fit !== false, repeatRows: sh.repeatHdr ? `${hdrNo}:${hdrNo}` : '', paperSize: XL_PAPER[sh.paper] || 9,
      marginTop: +sh.marginTop || .5, marginBottom: +sh.marginBottom || .5, marginLeft: +sh.marginLeft || .3, marginRight: +sh.marginRight || .3 },
    headerFooter: sh.header === false ? '' : `${xmlEscapeForXls(org)} — ${xmlEscapeForXls(ttl)}`,
  });
}

function xmlEscapeForXls(s){
  return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}


  return { payrollReportHtml, ctReportsHtml, ctTypesInMonth, exportPayrollXlsx, xlDefaults, ctExportXlsx, catalog, defaults, load, TEMPLATES, tokens, SORT_KEYS, applyFilters };
};
