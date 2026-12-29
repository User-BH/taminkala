(function () {
  'use strict';

  const STORAGE_KEY = 'taminkala-parjak-dsr-v1';
  const DEFAULT_MERGES = { '225': '233', '101': '103' };

  const CATS = [
    { key: 'شامپو', label: 'شامپو', cls: 'grp-sh' },
    { key: 'نرم کننده', label: 'نرم‌کننده', cls: 'grp-cd' },
    { key: 'مایع ظرف', label: 'مایع ظرف', cls: 'grp-ds' },
    { key: 'مایع لباس', label: 'مایع لباس', cls: 'grp-ws' },
    { key: 'مایع دست', label: 'مایع دست', cls: 'grp-hd' }
  ];

  const COV_COLS = [
    { key: 'شامپو', label: 'شامپو' },
    { key: 'نرم کننده', label: 'نرم‌کننده' },
    { key: 'مایع ظرف', label: 'مایع ظرف' },
    { key: 'مایع لباس', label: 'مایع لباس' },
    { key: 'دست450', label: 'مایع دست ۴۵۰' },
    { key: 'دست2700', label: 'مایع دست ۲۷۰۰' }
  ];

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '')
    .replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const cleanSellerName = s => norm(s).replace(/\s*0?9\d{9}\s*$/, '').trim();
  const numVal = s => {
    if (s === null || s === undefined) return 0;
    const t = norm(s);
    if (!t) return 0;
    const n = Number(t.replace(/[,٬]/g, '').replace(/٫/g, '.'));
    return Number.isFinite(n) ? n : 0;
  };

  const cleanFloat = n => (Number.isFinite(n) ? (Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(10))) : 0);
  const roundInt = n => {
    const v = cleanFloat(n);
    const r = Math.sign(v) * Math.round(Math.abs(v));
    return Object.is(r, -0) ? 0 : r;
  };
  const fmt = (n, max = 2) => {
    const v = cleanFloat(n);
    return (Object.is(v, -0) ? 0 : v).toLocaleString('fa-IR', { maximumFractionDigits: max });
  };
  const fmtInt = n => roundInt(n).toLocaleString('fa-IR');
  const fmtPct = (sales, target) => {
    if (!target || target <= 0) return null;
    return (sales / target) * 100;
  };

  function getTotalWorkDays() {
    const el = $('totalWorkDays');
    if (!el) return 0;
    const raw = norm(el.value);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n <= 31 ? n : 0;
  }

  function getRemainingDays() {
    const el = $('remainingDays');
    if (!el) return 0;
    const raw = norm(el.value);
    if (!raw) return 0;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 && n <= 31 ? n : 0;
  }

  function getExpectedPct(totalDays, remDays) {
    if (!totalDays || !remDays || remDays > totalDays) return null;
    return ((totalDays - remDays) / totalDays) * 100;
  }

  function expectedPctInfo(sales, target, expectedPct) {
    if (expectedPct === null) return null;
    const expRounded = roundInt(expectedPct);
    const actual = fmtPct(sales, target);
    if (actual === null) {
      return { text: '—', status: 'zero', empty: true, num: '', expRounded, diff: 0, tip: '' };
    }
    const actRounded = roundInt(actual);
    const diff = actRounded - expRounded;
    const onTrack = diff >= 0;
    const diffTxt = diff > 0
      ? `${fmtInt(diff)}٪ جلوتر از ماه تا روز`
      : diff === 0
        ? 'مطابق ماه تا روز'
        : `${fmtInt(Math.abs(diff))}٪ عقب‌تر از ماه تا روز`;
    return {
      text: `${expRounded.toLocaleString('fa-IR')}٪`,
      status: onTrack ? 'ok' : 'behind',
      empty: false,
      num: expRounded,
      expRounded,
      diff,
      tip: `تحقق فعلی: ${actRounded.toLocaleString('fa-IR')}٪ | ماه تا روز: ${expRounded.toLocaleString('fa-IR')}٪ (${diffTxt})`
    };
  }

  function dailyTargetInfo(sales, target, days) {
    if (!days || !target || target <= 0) return { text: '—', done: false, empty: true, num: '', remain: 0 };
    const remain = target - sales;
    if (remain <= 1e-9) return { text: '۰', done: true, empty: false, num: 0, remain: 0 };
    const daily = remain / days;
    const rounded = roundInt(daily);
    return { text: rounded.toLocaleString('fa-IR'), done: false, empty: false, num: rounded, remain };
  }

  function pctBadge(sales, target) {
    const p = fmtPct(sales, target);
    if (p === null) return '<span class="pct zero">—</span>';
    const cls = p >= 100 ? 'hi' : p >= 70 ? 'mid' : p >= 40 ? 'warn' : 'low';
    return `<span class="pct ${cls}">${fmtInt(p)}٪</span>`;
  }

  let salesRows = null;
  let salesFileName = '';
  let goalsRows = null;
  let goalsFileName = '';
  let merges = { ...DEFAULT_MERGES };
  let activeSupervisor = '';
  let hideSupSub = true;
  let totalWorkDays = '';
  let computed = null;
  let toastTimer = null;
  let cachedLogoImg = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function applyHideSupSub() {
    const chk = $('chkHideSup');
    if (chk) chk.checked = hideSupSub;
    const wrap = $('reportWrap');
    if (wrap) wrap.classList.toggle('hide-sup-sub', hideSupSub);
  }

  function updateDaysFieldStyles() {
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const invalid = totalDays > 0 && days > 0 && days > totalDays;
    const wrapTotal = $('totalDaysFieldWrap');
    const wrapRem = $('daysFieldWrap');
    if (wrapTotal) {
      wrapTotal.classList.toggle('active', totalDays > 0 && !invalid);
      wrapTotal.classList.toggle('invalid', invalid);
    }
    if (wrapRem) {
      wrapRem.classList.toggle('active', days > 0 && !invalid);
      wrapRem.classList.toggle('invalid', invalid);
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        merges,
        goalsRows,
        goalsFileName,
        hideSupSub,
        totalWorkDays
      }));
    } catch (e) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.merges && typeof s.merges === 'object') merges = s.merges;
      if (typeof s.hideSupSub === 'boolean') hideSupSub = s.hideSupSub;
      if (s.totalWorkDays !== undefined && s.totalWorkDays !== null) {
        const cleaned = norm(s.totalWorkDays);
        const n = Number(cleaned);
        if (cleaned && Number.isFinite(n) && n > 0 && n <= 31) {
          totalWorkDays = String(n);
          const el = $('totalWorkDays');
          if (el) el.value = totalWorkDays;
        }
      }
      if (Array.isArray(s.goalsRows) && s.goalsRows.length) {
        goalsRows = s.goalsRows;
        goalsFileName = s.goalsFileName || 'اهداف ذخیره‌شده';
      }
    } catch (e) {}
  }

  async function readXlsx(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const v = new DataView(bytes.buffer);
    const u16 = o => v.getUint16(o, true);
    const u32 = o => v.getUint32(o, true);
    const dec = new TextDecoder();

    let end = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (u32(i) === 0x06054b50) { end = i; break; }
    }
    if (end < 0) throw new Error('فایل اکسل (.xlsx) معتبر نیست');

    let p = u32(end + 16);
    const entries = {};
    for (let i = 0; i < u16(end + 10); i++) {
      if (u32(p) !== 0x02014b50) throw new Error('ساختار فایل اکسل پشتیبانی نمی‌شود');
      const len = u16(p + 28);
      const extra = u16(p + 30);
      const comment = u16(p + 32);
      const fname = dec.decode(bytes.slice(p + 46, p + 46 + len));
      entries[fname] = { method: u16(p + 10), size: u32(p + 20), offset: u32(p + 42) };
      p += 46 + len + extra + comment;
    }

    async function get(path) {
      const e = entries[path];
      if (!e) return null;
      const off = e.offset + 30 + u16(e.offset + 26) + u16(e.offset + 28);
      const b = bytes.slice(off, off + e.size);
      if (e.method === 0) return dec.decode(b);
      if (e.method !== 8) throw new Error('روش فشرده‌سازی فایل پشتیبانی نمی‌شود');
      if (!window.DecompressionStream) throw new Error('مرورگر نیاز به به‌روزرسانی دارد');
      return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
    }

    const parse = s => new DOMParser().parseFromString(s, 'application/xml');
    const els = (x, n) => Array.from(x.getElementsByTagNameNS('*', n));

    let shared = [];
    const st = await get('xl/sharedStrings.xml');
    if (st) shared = els(parse(st), 'si').map(x => els(x, 't').map(y => y.textContent).join(''));

    let sheetPath = 'xl/worksheets/sheet1.xml';
    const wb = await get('xl/workbook.xml');
    const rel = await get('xl/_rels/workbook.xml.rels');
    if (wb && rel) {
      const s = els(parse(wb), 'sheet')[0];
      const rid = s?.getAttribute('r:id');
      const r = els(parse(rel), 'Relationship').find(x => x.getAttribute('Id') === rid);
      if (r) {
        const tgt = r.getAttribute('Target').replace(/^\/+/, '');
        sheetPath = tgt.startsWith('xl/') ? tgt : 'xl/' + tgt;
      }
    }

    const xml = await get(sheetPath);
    if (!xml) throw new Error('برگه اول فایل اکسل پیدا نشد');

    return els(parse(xml), 'row').map(r => {
      const a = [];
      for (const c of els(r, 'c')) {
        const ref = c.getAttribute('r') || 'A';
        let i = 0;
        for (const ch of ref.match(/^[A-Z]+/)[0]) i = i * 26 + ch.charCodeAt(0) - 64;
        i--;
        const t = c.getAttribute('t');
        const val = els(c, 'v')[0]?.textContent ?? '';
        a[i] = t === 's' ? shared[Number(val)]
          : t === 'inlineStr' ? els(c, 't').map(x => x.textContent).join('')
          : t === 'b' ? val === '1'
          : (t === 'str' || t === 'e') ? val
          : val === '' ? ''
          : Number.isFinite(Number(val)) ? Number(val) : val;
      }
      return a;
    });
  }

  function detectType(header) {
    const h = new Set(header.map(norm));
    if (h.has('کد فروشنده') && h.has('مجموع تعداد') && h.has('مبنا') && h.has('کد کالا')) return 'sales';
    if (h.has('کد فروشنده') && h.has('هدف کارتنی') && h.has('نام')) return 'goals';
    return null;
  }

  function parseSales(rows) {
    const h = rows[0].map(norm);
    const need = ['کد فروشنده', 'نام فروشنده', 'کد کالا', 'نام کالا', 'نام برند', 'مبنا', 'مجموع تعداد'];
    const idx = {};
    h.forEach((col, i) => { if (col && idx[col] === undefined) idx[col] = i; });
    const miss = need.filter(c => idx[c] === undefined);
    if (miss.length) throw new Error('ستون‌های ضروری در گزارش فروش یافت نشد: ' + miss.join('، '));

    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const scode = norm(r[idx['کد فروشنده']]);
      const icode = norm(r[idx['کد کالا']]);
      if (!scode || !icode) continue;
      out.push({
        scode,
        sname: cleanSellerName(r[idx['نام فروشنده']]),
        sup: idx['نام سرپرست'] !== undefined ? norm(r[idx['نام سرپرست']]) : '',
        icode,
        iname: norm(r[idx['نام کالا']]),
        brand: norm(r[idx['نام برند']]),
        type: idx['نوع فاکتور'] !== undefined ? norm(r[idx['نوع فاکتور']]) : 'فروش',
        base: numVal(r[idx['مبنا']]),
        totalQty: numVal(r[idx['مجموع تعداد']]),
        amount: idx['قابل پرداخت'] !== undefined ? numVal(r[idx['قابل پرداخت']]) : 0,
        cid: idx['کد مشتری'] !== undefined ? norm(r[idx['کد مشتری']]) : '',
        date: idx['تاریخ'] !== undefined ? norm(r[idx['تاریخ']]) : ''
      });
    }
    if (!out.length) throw new Error('ردیف معتبری در گزارش فروش یافت نشد');
    return out;
  }

  function parseGoals(rows) {
    const h = rows[0].map(norm);
    const need = ['کد فروشنده', 'نام فروشنده', 'نام', 'هدف کارتنی'];
    const idx = {};
    h.forEach((col, i) => { if (col && idx[col] === undefined) idx[col] = i; });
    const miss = need.filter(c => idx[c] === undefined);
    if (miss.length) throw new Error('ستون‌های ضروری در گزارش اهداف یافت نشد: ' + miss.join('، '));

    const out = [];
    for (let i = 1; i < rows.length; i++) {
      const r = rows[i];
      const scode = norm(r[idx['کد فروشنده']]);
      const cat = norm(r[idx['نام']]);
      if (!scode || !cat) continue;
      out.push({
        scode,
        sname: cleanSellerName(r[idx['نام فروشنده']]),
        cat,
        target: numVal(r[idx['هدف کارتنی']]),
        sup: idx['سرپرست'] !== undefined ? norm(r[idx['سرپرست']]) : ''
      });
    }
    if (!out.length) throw new Error('ردیف معتبری در گزارش اهداف یافت نشد');
    return out;
  }

  async function ingestFiles(fileList, forced) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    let loaded = 0;

    for (const f of files) {
      try {
        const raw = await readXlsx(f);
        if (!raw.length) throw new Error('فایل خالی است');
        const kind = forced || detectType(raw[0]);
        if (!kind) throw new Error('نوع فایل از روی ستون‌ها تشخیص داده نشد');
        if (kind === 'sales') {
          salesRows = parseSales(raw);
          salesFileName = f.name;
        } else {
          goalsRows = parseGoals(raw);
          goalsFileName = f.name;
          saveState();
        }
        loaded++;
      } catch (e) {
        showToast(`خطا در ${f.name}: ${e.message}`);
      }
    }

    updateFilePills();
    if (loaded > 0) {
      recompute();
      showToast(salesRows && goalsRows ? 'گزارش DSR با موفقیت به‌روزرسانی شد.' : 'فایل با موفقیت بارگذاری شد.');
    }
  }

  function updateFilePills() {
    $('pillSales').classList.toggle('loaded', !!(salesRows && salesRows.length));
    $('salesMeta').textContent = salesRows ? `${salesFileName} (${fmtInt(salesRows.length)} ردیف)` : 'بارگذاری نشده';

    $('pillGoals').classList.toggle('loaded', !!(goalsRows && goalsRows.length));
    $('goalsMeta').textContent = goalsRows ? `${goalsFileName} (${fmtInt(goalsRows.length)} ردیف)` : 'بارگذاری نشده (اختیاری برای مشاهده فروش)';
    $('btnClearGoals').hidden = !goalsRows;
  }

  function normalizeCategory(brand) {
    const b = norm(brand);
    if (b.includes('شامپو')) return 'شامپو';
    if (b.includes('نرم کننده')) return 'نرم کننده';
    if (b.includes('ظرف')) return 'مایع ظرف';
    if (b.includes('لباس')) return 'مایع لباس';
    if (b.includes('دست')) return 'مایع دست';
    return '';
  }

  function recompute() {
    if (!salesRows || !salesRows.length) {
      computed = null;
      $('emptyState').hidden = false;
      $('reportWrap').hidden = true;
      $('sellersBadge').hidden = true;
      $('covBadge').hidden = true;
      return;
    }

    $('emptyState').hidden = true;
    $('reportWrap').hidden = false;

    const sellers = new Map();
    const rawNames = new Map();
    const ensureSeller = (code, name, sup) => {
      if (!sellers.has(code)) {
        sellers.set(code, {
          code,
          name: name || `فروشنده ${code}`,
          sup: sup || '',
          sales: { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'مایع دست': 0 },
          targets: { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'مایع دست': 0 },
          hand450: 0,
          hand2700: 0,
          netAmount: 0,
          returnRows: 0,
          cust: new Map()
        });
      }
      const s = sellers.get(code);
      if (name && (!s.name || s.name.startsWith('فروشنده '))) s.name = name;
      if (sup && !s.sup) s.sup = sup;
      return s;
    };

    if (goalsRows) {
      for (const g of goalsRows) {
        const eff = merges[g.scode] || g.scode;
        rawNames.set(g.scode, g.sname);
        const cat = normalizeCategory(g.cat);
        const s = ensureSeller(eff, g.scode === eff ? g.sname : '', g.sup);
        if (g.sup) s.sup = g.sup;
        if (g.scode === eff && g.sname) s.name = g.sname;
        if (cat) s.targets[cat] += g.target;
      }
    }

    const dates = [];
    const ignoredItems = [];
    const mergeLog = new Map();
    const globalCust = new Map();
    let returnCount = 0;
    let totalNetAmount = 0;

    for (const r of salesRows) {
      rawNames.set(r.scode, r.sname);
      const eff = merges[r.scode] || r.scode;
      if (eff !== r.scode) {
        mergeLog.set(r.scode, (mergeLog.get(r.scode) || 0) + 1);
      }
      const s = ensureSeller(eff, r.scode === eff ? r.sname : '', r.sup);
      if (r.date) dates.push(r.date);
      if (r.type.includes('برگشت')) {
        returnCount++;
        s.returnRows++;
      }

      const cat = normalizeCategory(r.brand);
      if (!cat) {
        ignoredItems.push({ code: r.icode, name: r.iname, brand: r.brand || 'متفرقه', seller: s.name });
        continue;
      }
      if (!r.base) continue;

      const cartons = r.totalQty / r.base;
      s.netAmount += r.amount;
      totalNetAmount += r.amount;

      let covKey = cat;
      if (cat === 'مایع دست') {
        const is2700 = r.iname.includes('2700') || r.iname.includes('2.7') || Math.abs(r.base - 4) < 1e-6;
        if (is2700) {
          s.hand2700 += cartons;
          s.sales['مایع دست'] += cartons;
          covKey = 'دست2700';
        } else {
          s.hand450 += cartons;
          s.sales['مایع دست'] += cartons / 4;
          covKey = 'دست450';
        }
      } else {
        s.sales[cat] += cartons;
      }

      if (r.cid) {
        if (!s.cust.has(r.cid)) {
          s.cust.set(r.cid, { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'دست450': 0, 'دست2700': 0, total: 0 });
        }
        const c = s.cust.get(r.cid);
        c[covKey] += cartons;
        c.total += cartons;

        if (!globalCust.has(r.cid)) {
          globalCust.set(r.cid, { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'دست450': 0, 'دست2700': 0, total: 0 });
        }
        const gc = globalCust.get(r.cid);
        gc[covKey] += cartons;
        gc.total += cartons;
      }
    }

    const list = [...sellers.values()].map(s => {
      const totalSales = CATS.reduce((acc, c) => acc + s.sales[c.key], 0);
      const totalTarget = CATS.reduce((acc, c) => acc + s.targets[c.key], 0);
      const cov = {};
      for (const col of COV_COLS) {
        let n = 0;
        for (const c of s.cust.values()) if (c[col.key] > 1e-9) n++;
        cov[col.key] = n;
      }
      let covParjak = 0;
      let covDorto = 0;
      let covTotal = 0;
      for (const c of s.cust.values()) {
        if ((c['شامپو'] + c['نرم کننده']) > 1e-9) covParjak++;
        if ((c['مایع ظرف'] + c['مایع لباس'] + c['دست450'] + c['دست2700']) > 1e-9) covDorto++;
        if (c.total > 1e-9) covTotal++;
      }
      cov.parjak = covParjak;
      cov.dorto = covDorto;
      cov.total = covTotal;
      return {
        ...s,
        sup: s.sup || 'سایر / فروش شرکت',
        totalSales,
        totalTarget,
        totalPct: totalTarget > 0 ? (totalSales / totalTarget) * 100 : -1,
        cov
      };
    });

    const globalCov = {};
    for (const col of COV_COLS) {
      let n = 0;
      for (const c of globalCust.values()) if (c[col.key] > 1e-9) n++;
      globalCov[col.key] = n;
    }
    let globalCovParjak = 0;
    let globalCovDorto = 0;
    let globalCovTotal = 0;
    for (const c of globalCust.values()) {
      if ((c['شامپو'] + c['نرم کننده']) > 1e-9) globalCovParjak++;
      if ((c['مایع ظرف'] + c['مایع لباس'] + c['دست450'] + c['دست2700']) > 1e-9) globalCovDorto++;
      if (c.total > 1e-9) globalCovTotal++;
    }
    globalCov.parjak = globalCovParjak;
    globalCov.dorto = globalCovDorto;
    globalCov.total = globalCovTotal;

    const supOrder = [...new Set(list.map(s => s.sup))];
    dates.sort();
    const dateRange = dates.length ? `${dates[0]} تا ${dates[dates.length - 1]}` : '—';

    computed = {
      list,
      supOrder,
      rawNames,
      dateRange,
      ignoredItems,
      mergeLog,
      returnCount,
      totalNetAmount,
      globalCov
    };

    $('sellersBadge').textContent = fmtInt(list.length);
    $('sellersBadge').hidden = false;
    $('covBadge').textContent = fmtInt(globalCovTotal);
    $('covBadge').hidden = false;
    $('printMeta').textContent = `بازه فروش: ${dateRange} | تعداد فروشندگان: ${fmtInt(list.length)} | پوشش کل: ${fmtInt(globalCovTotal)} مشتری`;
    $('dateRangeLabel').textContent = `بازه تاریخ فایل فروش: ${dateRange}`;

    if (activeSupervisor && !supOrder.includes(activeSupervisor)) activeSupervisor = '';

    renderKpis();
    renderSupTabs();
    renderDsrTable();
    renderHandwashTable();
    renderCoverageTable();
    renderCoverageBrandTable();
    renderSettings();
    applyHideSupSub();
  }

  function sumGroup(arr) {
    const out = {
      sales: { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'مایع دست': 0 },
      targets: { 'شامپو': 0, 'نرم کننده': 0, 'مایع ظرف': 0, 'مایع لباس': 0, 'مایع دست': 0 },
      hand450: 0,
      hand2700: 0,
      totalSales: 0,
      totalTarget: 0,
      netAmount: 0
    };
    for (const s of arr) {
      for (const c of CATS) {
        out.sales[c.key] += s.sales[c.key];
        out.targets[c.key] += s.targets[c.key];
      }
      out.hand450 += s.hand450;
      out.hand2700 += s.hand2700;
      out.totalSales += s.totalSales;
      out.totalTarget += s.totalTarget;
      out.netAmount += s.netAmount;
    }
    return out;
  }

  function renderKpis() {
    const tot = sumGroup(computed.list);
    const pct = tot.totalTarget > 0 ? (tot.totalSales / tot.totalTarget) * 100 : 0;
    const remain = Math.max(0, tot.totalTarget - tot.totalSales);
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const expectedPct = getExpectedPct(totalDays, days);
    const dailyTot = days > 0 ? dailyTargetInfo(tot.totalSales, tot.totalTarget, days) : null;
    const targetSub = tot.totalTarget > 0
      ? (dailyTot && !dailyTot.empty
          ? `مانده: ${fmtInt(remain)} کارتن | تارگت روزانه: ${dailyTot.text} کارتن`
          : `باقی‌مانده تا هدف: ${fmtInt(remain)} کارتن`)
      : 'فایل اهداف را بارگذاری کنید';
    const salesSub = tot.totalTarget > 0
      ? (expectedPct !== null
          ? `تحقق کل: ${fmtInt(pct)}٪ | ماه تا روز: ${fmtInt(expectedPct)}٪`
          : `تحقق کل: ${fmtInt(pct)}٪`)
      : 'بدون فایل اهداف';
    const normMark = expectedPct !== null
      ? `<b class="kpi-norm-mark" style="right:${Math.min(100, Math.max(0, expectedPct))}%" title="ماه تا روز: ${fmtInt(expectedPct)}٪"></b>`
      : '';

    $('kpis').innerHTML = `
      <div class="kpi" style="--accent:#cf1725">
        <span>فروش کل (کارتن معادل)</span>
        <strong class="num">${fmtInt(tot.totalSales)}</strong>
        <small>${salesSub}</small>
        ${tot.totalTarget > 0 ? `<div class="kpi-bar"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i>${normMark}</div>` : ''}
      </div>
      <div class="kpi" style="--accent:#0f131a">
        <span>هدف کل ماه (کارتن)</span>
        <strong class="num">${tot.totalTarget > 0 ? fmtInt(tot.totalTarget) : '—'}</strong>
        <small>${targetSub}</small>
      </div>
      <div class="kpi" style="--accent:#0b8764">
        <span>پوشش کل مشتریان فعال</span>
        <strong class="num">${fmtInt(computed.globalCov.total)}</strong>
        <small>مشتری با خرید خالص مثبت</small>
      </div>
      <div class="kpi" style="--accent:#1b5e9a">
        <span>فروش خالص ریالی</span>
        <strong class="num">${fmtInt(computed.totalNetAmount / 1e7)}</strong>
        <small>میلیون تومان (قابل پرداخت)</small>
      </div>
      <div class="kpi" style="--accent:#a86207">
        <span>فروشندگان فعال / سرپرستان</span>
        <strong>${fmtInt(computed.list.length)} <small style="display:inline;font-weight:700">فروشنده</small></strong>
        <small>بازه: ${esc(computed.dateRange)}</small>
      </div>
    `;
  }

  function renderSupTabs() {
    const sups = computed.supOrder;
    $('supTabs').innerHTML = [
      `<button type="button" class="${activeSupervisor === '' ? 'on' : ''}" data-sup="">همه (${fmtInt(computed.list.length)})</button>`,
      ...sups.map(sp => {
        const cnt = computed.list.filter(s => s.sup === sp).length;
        return `<button type="button" class="${activeSupervisor === sp ? 'on' : ''}" data-sup="${esc(sp)}">${esc(sp)} (${fmtInt(cnt)})</button>`;
      })
    ].join('');

    $('supTabs').querySelectorAll('button').forEach(b => {
      b.addEventListener('click', () => {
        activeSupervisor = b.dataset.sup;
        renderSupTabs();
        renderDsrTable();
      });
    });
  }

  function getFilteredSortedList() {
    const q = norm($('searchSeller').value);
    const sort = $('sortBy').value;
    let arr = computed.list.filter(s =>
      (!activeSupervisor || s.sup === activeSupervisor) &&
      (!q || norm(s.name + ' ' + s.code + ' ' + s.sup).includes(q))
    );

    if (sort === 'pct_desc') arr.sort((a, b) => b.totalPct - a.totalPct || b.totalSales - a.totalSales);
    else if (sort === 'sales_desc') arr.sort((a, b) => b.totalSales - a.totalSales);
    else if (sort === 'target_desc') arr.sort((a, b) => b.totalTarget - a.totalTarget);
    else if (sort === 'name') arr.sort((a, b) => a.name.localeCompare(b.name, 'fa'));
    else arr.sort((a, b) => a.sup.localeCompare(b.sup, 'fa') || b.totalSales - a.totalSales);
    return arr;
  }

  function dsrCells(salesObj, targetObj, totalSales, totalTarget, days, expectedPct) {
    let normTd = '';
    if (expectedPct !== null) {
      const e = expectedPctInfo(totalSales, totalTarget, expectedPct);
      normTd = `<td class="val-norm" title="${esc(e.tip)}"><span class="norm-badge ${e.status}">${e.text}</span></td>`;
    }
    let dailyTd = '';
    if (days > 0) {
      const d = dailyTargetInfo(totalSales, totalTarget, days);
      const tip = d.empty
        ? ''
        : (d.done
            ? 'هدف کل ماه تکمیل شده است'
            : `مانده هدف: ${fmtInt(d.remain)} کارتن ÷ ${fmt(days, 1)} روز کاری`);
      dailyTd = `<td class="val-daily ${d.done ? 'val-done' : ''}" title="${esc(tip)}"><span class="num">${d.text}</span></td>`;
    }
    return CATS.map(c => {
      const sv = salesObj[c.key];
      const tv = targetObj[c.key];
      return `
        <td class="val-target"><span class="num">${tv ? fmtInt(tv) : '—'}</span></td>
        <td class="val-sales ${roundInt(sv) < 0 ? 'val-neg' : ''}"><span class="num">${fmtInt(sv)}</span></td>
        <td>${pctBadge(sv, tv)}</td>
      `;
    }).join('') + `
      <td class="val-target col-total-bg"><span class="num">${totalTarget ? fmtInt(totalTarget) : '—'}</span></td>
      <td class="val-sales col-total-bg ${roundInt(totalSales) < 0 ? 'val-neg' : ''}"><span class="num">${fmtInt(totalSales)}</span></td>
      <td class="col-total-bg">${pctBadge(totalSales, totalTarget)}</td>
      ${normTd}
      ${dailyTd}
    `;
  }

  function renderDsrTable() {
    const arr = getFilteredSortedList();
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const expectedPct = getExpectedPct(totalDays, days);
    const hasExpected = expectedPct !== null;
    const invalidDays = totalDays > 0 && days > 0 && days > totalDays;
    updateDaysFieldStyles();

    const unitLbl = $('dsrUnitLabel');
    if (unitLbl) {
      unitLbl.classList.toggle('warn-text', invalidDays);
      if (invalidDays) {
        unitLbl.textContent = 'روز کاری باقی‌مانده نمی‌تواند بیشتر از کل روز کاری ماه باشد (ستون ماه تا روز مخفی شد).';
      } else if (hasExpected) {
        unitLbl.textContent = `واحد اعداد: کارتن | ماه تا روز: ${fmtInt(expectedPct)}٪ (${fmt(totalDays - days, 1)} از ${fmt(totalDays, 1)} روز کاری) | تارگت روزانه (کارتن) = مانده ÷ ${fmt(days, 1)} روز`;
      } else if (days > 0) {
        unitLbl.textContent = `واحد اعداد: کارتن | تارگت روزانه (کارتن) = مانده کل تارگت ÷ ${fmt(days, 1)} روز کاری باقی‌مانده (برای ستون ماه تا روز، کل روز کاری ماه را وارد کنید)`;
      } else {
        unitLbl.textContent = 'واحد اعداد: کارتن (مایع دست معادل ۲۷۰۰ گرمی: کارتن ۴۵۰ ÷ ۴ + کارتن ۲۷۰۰)';
      }
    }

    const totalColspan = 3 + (hasExpected ? 1 : 0) + (days > 0 ? 1 : 0);
    const head1 = `<th class="name-col" rowspan="2">نام فروشنده</th>` +
      CATS.map(c => `<th colspan="3" class="${c.cls}">${c.label}</th>`).join('') +
      `<th colspan="${totalColspan}" class="grp-tt">مجموع کل</th>`;
    const head2 = CATS.map(() => '<th>تارگت</th><th>فروش</th><th>درصد</th>').join('') +
      '<th>تارگت</th><th>فروش</th><th>درصد</th>' +
      (hasExpected ? '<th class="col-norm">ماه تا روز</th>' : '') +
      (days > 0 ? '<th class="col-daily">تارگت روزانه<span class="th-unit">(کارتن)</span></th>' : '');

    const bodyRows = arr.map(s => `
      <tr>
        <td class="name-col"><b>${esc(s.name)}</b><span class="seller-sub">${esc(s.sup)}</span></td>
        ${dsrCells(s.sales, s.targets, s.totalSales, s.totalTarget, days, expectedPct)}
      </tr>
    `).join('');

    const tot = sumGroup(arr);
    const totalRow = `
      <tr class="row-total">
        <td class="name-col">${activeSupervisor ? 'جمع ' + esc(activeSupervisor) : 'مجموع کل'}</td>
        ${dsrCells(tot.sales, tot.targets, tot.totalSales, tot.totalTarget, days, expectedPct)}
      </tr>
    `;

    let supRows = '';
    if (!activeSupervisor && !norm($('searchSeller').value)) {
      const multiSups = computed.supOrder.filter(sp => computed.list.filter(s => s.sup === sp).length > 1);
      supRows = multiSups.map(sp => {
        const g = sumGroup(computed.list.filter(s => s.sup === sp));
        return `
          <tr class="row-sup">
            <td class="name-col">جمع سرپرست: ${esc(sp)}</td>
            ${dsrCells(g.sales, g.targets, g.totalSales, g.totalTarget, days, expectedPct)}
          </tr>
        `;
      }).join('');
    }

    $('dsrTable').innerHTML = `
      <table>
        <thead>
          <tr>${head1}</tr>
          <tr class="subhead">${head2}</tr>
        </thead>
        <tbody>
          ${bodyRows}
          ${totalRow}
          ${supRows}
        </tbody>
      </table>
    `;
  }

  function renderHandwashTable() {
    const arr = [...computed.list].sort((a, b) => b.sales['مایع دست'] - a.sales['مایع دست']);
    const tot = sumGroup(arr);
    $('handwashTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th class="name-col">نام فروشنده</th>
            <th>مایع دست ۴۵۰ گرمی (کارتن)</th>
            <th>معادل ۴۵۰ گرمی (÷ ۴)</th>
            <th>مایع دست ۲۷۰۰ گرمی (کارتن)</th>
            <th>فروش معادل کل</th>
            <th>تارگت مایع دست</th>
            <th>درصد تحقق</th>
          </tr>
        </thead>
        <tbody>
          ${arr.map(s => `
            <tr>
              <td class="name-col"><b>${esc(s.name)}</b><span class="seller-sub">${esc(s.sup)}</span></td>
              <td><span class="num">${fmt(s.hand450, 2)}</span></td>
              <td class="muted"><span class="num">${fmt(s.hand450 / 4, 2)}</span></td>
              <td><span class="num">${fmt(s.hand2700, 2)}</span></td>
              <td class="val-sales"><span class="num">${fmt(s.sales['مایع دست'], 2)}</span></td>
              <td class="val-target"><span class="num">${s.targets['مایع دست'] ? fmtInt(s.targets['مایع دست']) : '—'}</span></td>
              <td>${pctBadge(s.sales['مایع دست'], s.targets['مایع دست'])}</td>
            </tr>
          `).join('')}
          <tr class="row-total">
            <td class="name-col">مجموع کل</td>
            <td><span class="num">${fmt(tot.hand450, 2)}</span></td>
            <td><span class="num">${fmt(tot.hand450 / 4, 2)}</span></td>
            <td><span class="num">${fmt(tot.hand2700, 2)}</span></td>
            <td><span class="num">${fmt(tot.sales['مایع دست'], 2)}</span></td>
            <td><span class="num">${tot.targets['مایع دست'] ? fmtInt(tot.targets['مایع دست']) : '—'}</span></td>
            <td>${pctBadge(tot.sales['مایع دست'], tot.targets['مایع دست'])}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  function renderCoverageTable() {
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);
    $('coverageTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th class="name-col">نام فروشنده</th>
            ${COV_COLS.map(c => `<th>${c.label}</th>`).join('')}
            <th class="grp-tt">پوشش کل (مشتری یکتا)</th>
          </tr>
        </thead>
        <tbody>
          ${arr.map(s => `
            <tr>
              <td class="name-col"><b>${esc(s.name)}</b><span class="seller-sub">${esc(s.sup)}</span></td>
              ${COV_COLS.map(c => `<td><span class="num">${fmtInt(s.cov[c.key])}</span></td>`).join('')}
              <td class="val-sales col-total-bg"><span class="num">${fmtInt(s.cov.total)}</span></td>
            </tr>
          `).join('')}
          <tr class="row-total">
            <td class="name-col">مجموع یکتای شرکت</td>
            ${COV_COLS.map(c => `<td><span class="num">${fmtInt(computed.globalCov[c.key])}</span></td>`).join('')}
            <td><span class="num">${fmtInt(computed.globalCov.total)}</span></td>
          </tr>
        </tbody>
      </table>
    `;
  }

  function renderCoverageBrandTable() {
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);
    $('coverageBrandTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th class="name-col">نام فروشنده</th>
            <th class="grp-pj">پرژک (شامپو و نرم‌کننده)</th>
            <th class="grp-dr">دورتو (شوینده‌های مایع)</th>
            <th class="grp-tt">پوشش کل (مشتری یکتا)</th>
          </tr>
        </thead>
        <tbody>
          ${arr.map(s => `
            <tr>
              <td class="name-col"><b>${esc(s.name)}</b><span class="seller-sub">${esc(s.sup)}</span></td>
              <td class="val-sales"><span class="num">${fmtInt(s.cov.parjak)}</span></td>
              <td class="val-sales"><span class="num">${fmtInt(s.cov.dorto)}</span></td>
              <td class="val-sales col-total-bg"><span class="num">${fmtInt(s.cov.total)}</span></td>
            </tr>
          `).join('')}
          <tr class="row-total">
            <td class="name-col">مجموع یکتای شرکت</td>
            <td><span class="num">${fmtInt(computed.globalCov.parjak)}</span></td>
            <td><span class="num">${fmtInt(computed.globalCov.dorto)}</span></td>
            <td><span class="num">${fmtInt(computed.globalCov.total)}</span></td>
          </tr>
        </tbody>
      </table>
    `;
  }

  function renderSettings() {
    const entries = Object.entries(merges);
    $('mergeTable').innerHTML = entries.length
      ? `<table><thead><tr><th>کد مبدأ</th><th>نام مبدأ</th><th>کد مقصد</th><th>نام مقصد</th><th>ردیف ادغام‌شده</th><th>حذف</th></tr></thead><tbody>${entries.map(([from, to]) => `
          <tr>
            <td><b class="num">${esc(from)}</b></td>
            <td>${esc(computed.rawNames.get(from) || '—')}</td>
            <td><b class="num">${esc(to)}</b></td>
            <td>${esc(computed.rawNames.get(to) || '—')}</td>
            <td><span class="num">${fmtInt(computed.mergeLog.get(from) || 0)}</span></td>
            <td><button type="button" class="btn alt sm" data-del-merge="${esc(from)}">حذف</button></td>
          </tr>
        `).join('')}</tbody></table>`
      : '<div style="padding:18px;text-align:center" class="muted">هیچ قانون ادغامی تعریف نشده است.</div>';

    $('mergeTable').querySelectorAll('button[data-del-merge]').forEach(b => {
      b.addEventListener('click', () => {
        delete merges[b.dataset.delMerge];
        saveState();
        recompute();
        showToast('قانون ادغام حذف شد.');
      });
    });

    const noTarget = computed.list.filter(s => s.totalTarget <= 0 && s.totalSales !== 0);
    const items = [
      { cls: 'good', label: 'تعداد ردیف‌های فروش پردازش‌شده', val: `${fmtInt(salesRows.length)} ردیف` },
      { cls: '', label: 'ردیف‌های برگشت از فروش (به‌صورت خودکار کسر شد)', val: `${fmtInt(computed.returnCount)} ردیف` },
      { cls: computed.ignoredItems.length ? 'warn' : 'good', label: 'اقلام تبلیغاتی / متفرقه خارج از ۵ سبد اصلی', val: computed.ignoredItems.length ? `${fmtInt(computed.ignoredItems.length)} ردیف (${computed.ignoredItems.slice(0, 2).map(x => x.name).join('، ')})` : '۰ مورد' },
      { cls: noTarget.length && goalsRows ? 'warn' : 'good', label: 'فروشندگان دارای فروش بدون هدف ثبت‌شده', val: noTarget.length ? noTarget.map(s => s.name).join('، ') : '۰ مورد' }
    ];

    $('auditBox').innerHTML = `<div class="audit-list">${items.map(i =>
      `<div class="audit-item ${i.cls}"><span>${esc(i.label)}</span><b>${esc(i.val)}</b></div>`
    ).join('')}</div>`;
  }

  function downloadCsv(rows, filename) {
    const cell = v => {
      let s = String(typeof v === 'number' && !Number.isFinite(v) ? '' : v ?? '');
      if (/^[\s]*[=+@\-]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const content = '\ufeff' + rows.map(r => r.map(cell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function exportDsr() {
    if (!computed) return;
    const arr = getFilteredSortedList();
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const expectedPct = getExpectedPct(totalDays, days);
    const hasExpected = expectedPct !== null;
    const head = ['نام فروشنده', 'سرپرست'];
    for (const c of CATS) head.push(`${c.label} - تارگت`, `${c.label} - فروش`, `${c.label} - درصد`);
    head.push('مجموع - تارگت', 'مجموع - فروش', 'مجموع - درصد');
    if (hasExpected) head.push('مجموع - ماه تا روز');
    if (days > 0) head.push('مجموع - تارگت روزانه (کارتن)');

    const rowFor = (name, sup, salesObj, targetObj, ts, tt) => {
      const r = [name, sup];
      for (const c of CATS) {
        const sv = cleanFloat(salesObj[c.key]);
        const tv = cleanFloat(targetObj[c.key]);
        r.push(roundInt(tv), roundInt(sv), tv > 0 ? roundInt((sv / tv) * 100) + '%' : '');
      }
      r.push(roundInt(tt), roundInt(ts), tt > 0 ? roundInt((ts / tt) * 100) + '%' : '');
      if (hasExpected) {
        const e = expectedPctInfo(ts, tt, expectedPct);
        r.push(e.empty ? '' : e.num + '%');
      }
      if (days > 0) {
        const d = dailyTargetInfo(ts, tt, days);
        r.push(d.empty ? '' : d.num);
      }
      return r;
    };

    const rows = [head];
    for (const s of arr) rows.push(rowFor(s.name, s.sup, s.sales, s.targets, s.totalSales, s.totalTarget));
    const tot = sumGroup(arr);
    rows.push(rowFor('مجموع کل', '', tot.sales, tot.targets, tot.totalSales, tot.totalTarget));
    if (!activeSupervisor) {
      for (const sp of computed.supOrder) {
        const sub = computed.list.filter(s => s.sup === sp);
        if (sub.length > 1) {
          const g = sumGroup(sub);
          rows.push(rowFor('جمع سرپرست: ' + sp, sp, g.sales, g.targets, g.totalSales, g.totalTarget));
        }
      }
    }
    downloadCsv(rows, 'parjak-dsr.csv');
  }

  function exportHandwash() {
    if (!computed) return;
    const rows = [['نام فروشنده', 'سرپرست', 'مایع دست ۴۵۰ (کارتن)', 'معادل ۴۵۰ (÷۴)', 'مایع دست ۲۷۰۰ (کارتن)', 'فروش معادل کل', 'تارگت', 'درصد']];
    for (const s of computed.list) {
      const sv = cleanFloat(s.sales['مایع دست']);
      const tv = cleanFloat(s.targets['مایع دست']);
      rows.push([s.name, s.sup, cleanFloat(s.hand450), cleanFloat(s.hand450 / 4), cleanFloat(s.hand2700), sv, tv, tv > 0 ? Number(((sv / tv) * 100).toFixed(1)) + '%' : '']);
    }
    downloadCsv(rows, 'parjak-handwash.csv');
  }

  function exportCoverageCat() {
    if (!computed) return;
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);
    const rows = [['نام فروشنده', 'سرپرست', ...COV_COLS.map(c => c.label), 'پوشش کل']];
    for (const s of arr) {
      rows.push([s.name, s.sup, ...COV_COLS.map(c => s.cov[c.key]), s.cov.total]);
    }
    rows.push(['مجموع یکتای شرکت', '', ...COV_COLS.map(c => computed.globalCov[c.key]), computed.globalCov.total]);
    downloadCsv(rows, 'parjak-coverage-category.csv');
  }

  function exportCoverageBrand() {
    if (!computed) return;
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);
    const rows = [['نام فروشنده', 'سرپرست', 'پرژک', 'دورتو', 'پوشش کل']];
    for (const s of arr) {
      rows.push([s.name, s.sup, s.cov.parjak, s.cov.dorto, s.cov.total]);
    }
    rows.push(['مجموع یکتای شرکت', '', computed.globalCov.parjak, computed.globalCov.dorto, computed.globalCov.total]);
    downloadCsv(rows, 'parjak-coverage-brand.csv');
  }

  function loadLogoImage() {
    if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => { cachedLogoImg = img; resolve(img); };
      img.onerror = () => resolve(null);
      img.src = '/assets/img/logo-192.webp';
    });
  }

  function fillRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function pctBadgeMeta(sales, target) {
    const p = fmtPct(sales, target);
    if (p === null) return { text: '—', level: 'zero' };
    const level = p >= 100 ? 'hi' : p >= 70 ? 'mid' : p >= 40 ? 'warn' : 'low';
    return { text: `${fmtInt(p)}٪`, level };
  }

  const BADGE_PALETTE = {
    hi: { bg: '#e3f5ee', fg: '#0b8764' },
    mid: { bg: '#e7f2fc', fg: '#1b5e9a' },
    warn: { bg: '#fff4df', fg: '#a86207' },
    low: { bg: '#fdebec', fg: '#c0282f' },
    zero: { bg: '#f1efe9', fg: '#525b6a' }
  };

  async function renderTableToPng(spec) {
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    const logo = await loadLogoImage();
    const fontFamily = '"Vazirmatn", Tahoma, "Segoe UI", sans-serif';

    const probe = document.createElement('canvas').getContext('2d');
    const cols = spec.columns.map(c => ({ ...c }));

    probe.font = `800 13px ${fontFamily}`;
    let maxNameW = cols[0].w;
    for (const r of spec.rows) {
      const cell = r.cells[0];
      if (!cell) continue;
      const w1 = probe.measureText(String(cell.text || '')).width + 30;
      if (w1 > maxNameW) maxNameW = w1;
      if (cell.sub) {
        probe.font = `600 10.5px ${fontFamily}`;
        const w2 = probe.measureText(String(cell.sub)).width + 30;
        if (w2 > maxNameW) maxNameW = w2;
        probe.font = `800 13px ${fontFamily}`;
      }
    }
    cols[0].w = Math.ceil(Math.min(260, Math.max(cols[0].w, maxNameW)));

    const padX = 24;
    const padTop = 22;
    const padBottom = 22;
    const headerBannerH = 82;
    const gapAfterBanner = 14;
    const footerH = 34;

    const naturalTableW = cols.reduce((s, c) => s + c.w, 0);
    const minTableW = (spec.minWidth || 680) - padX * 2;
    if (naturalTableW < minTableW) {
      const extra = minTableW - naturalTableW;
      const perCol = extra / cols.length;
      for (const c of cols) c.w += perCol;
    }

    const tableW = Math.round(cols.reduce((s, c) => s + c.w, 0));
    const canvasW = tableW + padX * 2;

    const theadHeights = spec.headerRows.map(hr => hr.h || 38);
    const theadTotalH = theadHeights.reduce((a, b) => a + b, 0);
    const hasSubLine = !hideSupSub;
    const dataRowH = hasSubLine ? 44 : 36;
    const summaryRowH = 40;
    const rowHeights = spec.rows.map(r => (r.type === 'data' ? dataRowH : summaryRowH));
    const tbodyTotalH = rowHeights.reduce((a, b) => a + b, 0);

    const tableH = theadTotalH + tbodyTotalH;
    const canvasH = padTop + headerBannerH + gapAfterBanner + tableH + footerH + padBottom;

    const maxDim = 12000;
    let scale = spec.scale || 2;
    if (canvasW * scale > maxDim) scale = maxDim / canvasW;
    if (canvasH * scale > maxDim) scale = Math.min(scale, maxDim / canvasH);

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(canvasW * scale);
    canvas.height = Math.round(canvasH * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    ctx.fillStyle = '#f6f4f0';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const bx = padX;
    const by = padTop;
    ctx.save();
    fillRoundRect(ctx, bx, by, tableW, headerBannerH, 16);
    const grad = ctx.createLinearGradient(bx + tableW, by, bx, by + headerBannerH);
    grad.addColorStop(0, '#230d13');
    grad.addColorStop(0.55, '#151822');
    grad.addColorStop(1, '#10141d');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#cf1725';
    ctx.fillRect(bx, by, tableW, 4);
    ctx.restore();

    let titleRightX = bx + tableW - 20;
    if (logo) {
      const boxS = 50;
      const lx = bx + tableW - 18 - boxS;
      const ly = by + (headerBannerH - boxS) / 2 + 1;
      ctx.save();
      fillRoundRect(ctx, lx, ly, boxS, boxS, 12);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(logo, lx + 4, ly + 4, boxS - 8, boxS - 8);
      ctx.restore();
      titleRightX = lx - 14;
    }

    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 17px ${fontFamily}`;
    ctx.fillText(spec.title, titleRightX, by + 33);
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `600 12px ${fontFamily}`;
    ctx.fillText(spec.subtitle || '', titleRightX, by + 58);

    const pillText = 'شرکت تأمین کالا باختر';
    ctx.font = `800 11.5px ${fontFamily}`;
    const pillW = Math.ceil(ctx.measureText(pillText).width) + 24;
    const pillH = 28;
    const px = bx + 18;
    const py = by + (headerBannerH - pillH) / 2 + 1;
    fillRoundRect(ctx, px, py, pillW, pillH, 999);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(pillText, px + pillW / 2, py + pillH / 2 + 0.5);
    ctx.restore();

    const colX = [];
    let cursor = bx + tableW;
    for (let i = 0; i < cols.length; i++) {
      cursor -= cols[i].w;
      colX.push(cursor);
    }

    const tx = bx;
    const ty = by + headerBannerH + gapAfterBanner;

    ctx.save();
    fillRoundRect(ctx, tx, ty, tableW, tableH, 14);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.clip();

    let curY = ty;
    for (let rIdx = 0; rIdx < spec.headerRows.length; rIdx++) {
      const hr = spec.headerRows[rIdx];
      const rh = theadHeights[rIdx];
      for (const hc of hr.cells) {
        const span = hc.colspan || 1;
        const rspan = hc.rowspan || 1;
        const cellH = rspan === 2 && theadHeights[rIdx + 1] ? rh + theadHeights[rIdx + 1] : rh;
        const leftIdx = hc.col + span - 1;
        const cx = colX[leftIdx];
        let cw = 0;
        for (let k = hc.col; k < hc.col + span; k++) cw += cols[k].w;

        ctx.fillStyle = hc.bg || (rIdx === 0 ? '#f4f2ee' : '#faf9f7');
        ctx.fillRect(cx, curY, cw, cellH);

        ctx.strokeStyle = hc.dark ? 'rgba(255,255,255,0.14)' : '#e2e5ea';
        ctx.lineWidth = 1;
        ctx.strokeRect(cx + 0.5, curY + 0.5, cw - 1, cellH - 1);

        ctx.save();
        ctx.direction = 'rtl';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = hc.fg || (rIdx === 0 ? '#0f131a' : '#525b6a');
        ctx.font = `${rIdx === 0 ? '900 12.5px' : '800 11px'} ${fontFamily}`;
        if (hc.align === 'right') {
          ctx.textAlign = 'right';
          ctx.fillText(hc.text, cx + cw - 14, curY + cellH / 2 + 0.5);
        } else if (hc.sub) {
          ctx.textAlign = 'center';
          ctx.fillText(hc.text, cx + cw / 2, curY + cellH * 0.36);
          ctx.font = `700 9.5px ${fontFamily}`;
          ctx.globalAlpha = 0.82;
          ctx.fillText(hc.sub, cx + cw / 2, curY + cellH * 0.74);
        } else {
          ctx.textAlign = 'center';
          ctx.fillText(hc.text, cx + cw / 2, curY + cellH / 2 + 0.5);
        }
        ctx.restore();
      }
      curY += rh;
    }

    for (let i = 0; i < spec.rows.length; i++) {
      const row = spec.rows[i];
      const rh = rowHeights[i];
      const isTotal = row.type === 'total';
      const isSup = row.type === 'sup';
      const rowBg = isTotal ? '#141822' : isSup ? '#f5f1ea' : (i % 2 === 1 ? '#faf9f7' : '#ffffff');

      ctx.fillStyle = rowBg;
      ctx.fillRect(tx, curY, tableW, rh);

      for (let cIdx = 0; cIdx < cols.length; cIdx++) {
        const col = cols[cIdx];
        const cell = row.cells[cIdx] || {};
        const cx = colX[cIdx];
        const cw = col.w;

        if (!isTotal && !isSup && col.colBg) {
          ctx.fillStyle = col.colBg;
          ctx.fillRect(cx, curY, cw, rh);
        }

        if (cIdx > 0) {
          ctx.beginPath();
          ctx.moveTo(cx + cw, curY);
          ctx.lineTo(cx + cw, curY + rh);
          ctx.strokeStyle = isTotal ? 'rgba(255,255,255,0.12)' : (col.groupStart ? '#cbd1da' : '#e9ecef');
          ctx.lineWidth = col.groupStart ? 1.5 : 1;
          ctx.stroke();
        }

        if (cell.badge) {
          const pal = isTotal
            ? { bg: cell.badge.darkBg || 'rgba(255,255,255,0.16)', fg: cell.badge.darkFg || '#ffffff' }
            : (BADGE_PALETTE[cell.badge.level] || BADGE_PALETTE.zero);
          const bw = Math.min(cw - 8, 48);
          const bh = 22;
          const bxPill = cx + (cw - bw) / 2;
          const byPill = curY + (rh - bh) / 2;
          fillRoundRect(ctx, bxPill, byPill, bw, bh, 999);
          ctx.fillStyle = pal.bg;
          ctx.fill();

          ctx.save();
          ctx.direction = 'ltr';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = pal.fg;
          ctx.font = `900 11.5px ${fontFamily}`;
          ctx.fillText(cell.badge.text, cx + cw / 2, curY + rh / 2 + 0.5);
          ctx.restore();
        } else if (col.align === 'right') {
          ctx.save();
          ctx.direction = 'rtl';
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          const rx = cx + cw - 14;
          if (cell.sub && !hideSupSub) {
            ctx.fillStyle = isTotal ? '#ffffff' : isSup ? '#960f1b' : '#0f131a';
            ctx.font = `800 12.5px ${fontFamily}`;
            ctx.fillText(String(cell.text || ''), rx, curY + rh * 0.36);
            ctx.fillStyle = isTotal ? 'rgba(255,255,255,0.72)' : '#646e7d';
            ctx.font = `600 10.5px ${fontFamily}`;
            ctx.fillText(String(cell.sub), rx, curY + rh * 0.72);
          } else {
            ctx.fillStyle = isTotal ? '#ffffff' : isSup ? '#960f1b' : '#0f131a';
            ctx.font = `${isTotal || isSup ? '900' : '800'} 12.5px ${fontFamily}`;
            ctx.fillText(String(cell.text || ''), rx, curY + rh / 2 + 0.5);
          }
          ctx.restore();
        } else {
          ctx.save();
          ctx.direction = cell.dir || 'ltr';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = isTotal
            ? (cell.colorDark || '#ffffff')
            : cell.neg
              ? '#c0282f'
              : cell.color
                ? cell.color
                : cell.muted
                  ? '#646e7d'
                  : '#0f131a';
          ctx.font = `${isTotal || isSup || cell.bold ? '800' : '600'} 12px ${fontFamily}`;
          ctx.fillText(String(cell.text ?? ''), cx + cw / 2, curY + rh / 2 + 0.5);
          ctx.restore();
        }
      }

      ctx.beginPath();
      ctx.moveTo(tx, curY + rh - 0.5);
      ctx.lineTo(tx + tableW, curY + rh - 0.5);
      ctx.strokeStyle = isTotal ? '#141822' : isSup ? '#d5d0c7' : '#eceef2';
      ctx.lineWidth = isTotal ? 1.5 : 1;
      ctx.stroke();

      curY += rh;
    }

    ctx.restore();

    ctx.save();
    fillRoundRect(ctx, tx + 0.5, ty + 0.5, tableW - 1, tableH - 1, 14);
    ctx.strokeStyle = '#d8dce3';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    const fy = ty + tableH + 20;
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#525b6a';
    ctx.font = `600 11px ${fontFamily}`;
    ctx.textAlign = 'right';
    ctx.fillText(spec.footnote || '', tx + tableW - 4, fy);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#737d8c';
    ctx.fillText('سامانه گزارش فروش پرژک و دورتو (DSR)', tx + 4, fy);
    ctx.restore();

    const blob = await new Promise(res => canvas.toBlob(res, 'image/png'));
    if (!blob) throw new Error('ساخت تصویر با خطا مواجه شد');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = spec.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('خروجی عکس با کیفیت بالا ذخیره شد.');
  }

  function dsrPngRowCells(name, sub, salesObj, targetObj, ts, tt, days, expectedPct) {
    const cells = [{ text: name, sub }];
    for (const c of CATS) {
      const sv = salesObj[c.key];
      const tv = targetObj[c.key];
      cells.push(
        { text: tv ? fmtInt(tv) : '—', muted: true },
        { text: fmtInt(sv), bold: true, neg: roundInt(sv) < 0 },
        { badge: pctBadgeMeta(sv, tv) }
      );
    }
    cells.push(
      { text: tt ? fmtInt(tt) : '—', muted: true },
      { text: fmtInt(ts), bold: true, neg: roundInt(ts) < 0 },
      { badge: pctBadgeMeta(ts, tt) }
    );
    if (expectedPct !== null) {
      const e = expectedPctInfo(ts, tt, expectedPct);
      cells.push({
        badge: {
          text: e.text,
          level: e.status === 'ok' ? 'hi' : e.status === 'behind' ? 'low' : 'zero',
          darkBg: e.status === 'ok' ? 'rgba(11, 135, 100, 0.34)' : e.status === 'behind' ? 'rgba(207, 23, 37, 0.38)' : 'rgba(255,255,255,0.14)',
          darkFg: e.status === 'ok' ? '#7ef0cb' : e.status === 'behind' ? '#ffb4bb' : '#ffffff'
        }
      });
    }
    if (days > 0) {
      const d = dailyTargetInfo(ts, tt, days);
      cells.push({
        text: d.text,
        bold: !d.empty,
        muted: d.empty,
        color: d.done ? '#0b8764' : (d.empty ? '#646e7d' : '#960f1b'),
        colorDark: d.done ? '#7ef0cb' : '#ffd4d8'
      });
    }
    return cells;
  }

  async function exportDsrPng() {
    if (!computed) return;
    const arr = getFilteredSortedList();
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const expectedPct = getExpectedPct(totalDays, days);
    const hasExpected = expectedPct !== null;
    const grpColors = [
      { bg: '#fdf0f1', fg: '#8c121e' },
      { bg: '#f2f5fb', fg: '#1b4b7a' },
      { bg: '#eef8f4', fg: '#0a684d' },
      { bg: '#f5f2fc', fg: '#4c328a' },
      { bg: '#fef7ea', fg: '#875006' }
    ];

    const columns = [{ w: 165, align: 'right' }];
    for (let i = 0; i < CATS.length; i++) {
      columns.push(
        { w: 62, align: 'center', groupStart: true },
        { w: 68, align: 'center' },
        { w: 58, align: 'center' }
      );
    }
    columns.push(
      { w: 68, align: 'center', groupStart: true, colBg: 'rgba(15, 19, 26, 0.03)' },
      { w: 74, align: 'center', colBg: 'rgba(15, 19, 26, 0.03)' },
      { w: 62, align: 'center', colBg: 'rgba(15, 19, 26, 0.03)' }
    );
    if (hasExpected) {
      columns.push({ w: 68, align: 'center', colBg: 'rgba(27, 94, 154, 0.035)' });
    }
    if (days > 0) {
      columns.push({ w: 76, align: 'center', colBg: 'rgba(207, 23, 37, 0.045)' });
    }

    const subCells = Array.from({ length: CATS.length + 1 }).flatMap((_, g) => [
      { col: 1 + g * 3, text: 'تارگت' },
      { col: 2 + g * 3, text: 'فروش' },
      { col: 3 + g * 3, text: 'درصد' }
    ]);
    let nextSubCol = 4 + CATS.length * 3;
    if (hasExpected) {
      subCells.push({ col: nextSubCol++, text: 'ماه تا روز', bg: '#edf4fb', fg: '#1b4b7a' });
    }
    if (days > 0) {
      subCells.push({ col: nextSubCol++, text: 'تارگت روزانه', sub: '(کارتن)', bg: '#fdf0f1', fg: '#8c121e' });
    }

    const totalColspan = 3 + (hasExpected ? 1 : 0) + (days > 0 ? 1 : 0);
    const headerRows = [
      {
        h: 36,
        cells: [
          { col: 0, rowspan: 2, text: 'نام فروشنده', align: 'right', bg: '#f4f2ee', fg: '#0f131a' },
          ...CATS.map((c, idx) => ({
            col: 1 + idx * 3,
            colspan: 3,
            text: c.label,
            bg: grpColors[idx].bg,
            fg: grpColors[idx].fg
          })),
          { col: 1 + CATS.length * 3, colspan: totalColspan, text: 'مجموع کل', bg: '#141822', fg: '#ffffff', dark: true }
        ]
      },
      {
        h: days > 0 ? 36 : 30,
        cells: subCells
      }
    ];

    const rows = arr.map(s => ({
      type: 'data',
      cells: dsrPngRowCells(s.name, s.sup, s.sales, s.targets, s.totalSales, s.totalTarget, days, expectedPct)
    }));

    const tot = sumGroup(arr);
    rows.push({
      type: 'total',
      cells: dsrPngRowCells(activeSupervisor ? 'جمع ' + activeSupervisor : 'مجموع کل', '', tot.sales, tot.targets, tot.totalSales, tot.totalTarget, days, expectedPct)
    });

    if (!activeSupervisor && !norm($('searchSeller').value)) {
      const multiSups = computed.supOrder.filter(sp => computed.list.filter(s => s.sup === sp).length > 1);
      for (const sp of multiSups) {
        const g = sumGroup(computed.list.filter(s => s.sup === sp));
        rows.push({
          type: 'sup',
          cells: dsrPngRowCells('جمع سرپرست: ' + sp, '', g.sales, g.targets, g.totalSales, g.totalTarget, days, expectedPct)
        });
      }
    }

    const filterTxt = activeSupervisor ? `سرپرست: ${activeSupervisor}` : `همه فروشندگان (${fmtInt(arr.length)} نفر)`;
    const daysSub = hasExpected
      ? `  |  ماه تا روز: ${fmtInt(expectedPct)}٪ (${fmt(totalDays - days, 1)} از ${fmt(totalDays, 1)} روز کاری)  |  باقی‌مانده: ${fmt(days, 1)} روز`
      : (days > 0 ? `  |  روز کاری باقی‌مانده: ${fmt(days, 1)} روز` : '');
    const footTxt = hasExpected
      ? 'واحد اعداد: کارتن  |  ماه تا روز = (کل − باقی‌مانده) ÷ کل (سبز: همگام/جلوتر، قرمز: عقب‌تر)  |  تارگت روزانه (کارتن) = مانده ÷ باقی‌مانده'
      : (days > 0
          ? 'واحد اعداد: کارتن  |  تارگت روزانه (کارتن) = مانده کل تارگت ÷ روز کاری باقی‌مانده'
          : 'واحد اعداد: کارتن (مایع دست معادل ۲۷۰۰ گرمی: کارتن ۴۵۰ ÷ ۴ + کارتن ۲۷۰۰)');
    await renderTableToPng({
      filename: activeSupervisor ? `parjak-dsr-${activeSupervisor.replace(/\s+/g, '-')}.png` : 'parjak-dsr.png',
      title: 'گزارش عملکرد فروش و تحقق اهداف پرژک و دورتو (DSR)',
      subtitle: `بازه فروش: ${computed.dateRange}  |  ${filterTxt}${daysSub}`,
      footnote: footTxt,
      scale: 2,
      minWidth: 1320 + (hasExpected ? 75 : 0) + (days > 0 ? 80 : 0),
      headerRows,
      columns,
      rows
    });
  }

  async function exportHandwashPng() {
    if (!computed) return;
    const arr = [...computed.list].sort((a, b) => b.sales['مایع دست'] - a.sales['مایع دست']);
    const tot = sumGroup(arr);

    const columns = [
      { w: 175, align: 'right' },
      { w: 130, align: 'center', groupStart: true },
      { w: 120, align: 'center' },
      { w: 130, align: 'center' },
      { w: 115, align: 'center', colBg: 'rgba(15, 19, 26, 0.025)' },
      { w: 110, align: 'center' },
      { w: 92, align: 'center' }
    ];

    const headerRows = [{
      h: 42,
      cells: [
        { col: 0, text: 'نام فروشنده', align: 'right' },
        { col: 1, text: 'مایع دست ۴۵۰ (کارتن)', bg: '#fef7ea', fg: '#875006' },
        { col: 2, text: 'معادل ۴۵۰ (÷ ۴)', bg: '#fef7ea', fg: '#875006' },
        { col: 3, text: 'مایع دست ۲۷۰۰ (کارتن)', bg: '#fef7ea', fg: '#875006' },
        { col: 4, text: 'فروش معادل کل', bg: '#141822', fg: '#ffffff', dark: true },
        { col: 5, text: 'تارگت مایع دست' },
        { col: 6, text: 'درصد تحقق' }
      ]
    }];

    const rows = arr.map(s => ({
      type: 'data',
      cells: [
        { text: s.name, sub: s.sup },
        { text: fmt(s.hand450, 2) },
        { text: fmt(s.hand450 / 4, 2), muted: true },
        { text: fmt(s.hand2700, 2) },
        { text: fmt(s.sales['مایع دست'], 2), bold: true },
        { text: s.targets['مایع دست'] ? fmtInt(s.targets['مایع دست']) : '—', muted: true },
        { badge: pctBadgeMeta(s.sales['مایع دست'], s.targets['مایع دست']) }
      ]
    }));

    rows.push({
      type: 'total',
      cells: [
        { text: 'مجموع کل' },
        { text: fmt(tot.hand450, 2) },
        { text: fmt(tot.hand450 / 4, 2) },
        { text: fmt(tot.hand2700, 2) },
        { text: fmt(tot.sales['مایع دست'], 2) },
        { text: tot.targets['مایع دست'] ? fmtInt(tot.targets['مایع دست']) : '—' },
        { badge: pctBadgeMeta(tot.sales['مایع دست'], tot.targets['مایع دست']) }
      ]
    });

    await renderTableToPng({
      filename: 'parjak-handwash.png',
      title: 'تفکیک فروش مایع دستشویی دورتو (۴۵۰ گرمی و ۲۷۰۰ گرمی)',
      subtitle: `بازه فروش: ${computed.dateRange}  |  تعداد فروشندگان: ${fmtInt(arr.length)} نفر`,
      footnote: 'هر ۴ کارتن مایع دست ۴۵۰ گرمی معادل ۱ کارتن گالن ۲۷۰۰ گرمی محاسبه شده است.',
      scale: 2.5,
      minWidth: 920,
      headerRows,
      columns,
      rows
    });
  }

  async function exportCoverageCatPng() {
    if (!computed) return;
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);
    const colTints = [
      { bg: '#fdf0f1', fg: '#8c121e' },
      { bg: '#f2f5fb', fg: '#1b4b7a' },
      { bg: '#eef8f4', fg: '#0a684d' },
      { bg: '#f5f2fc', fg: '#4c328a' },
      { bg: '#fef7ea', fg: '#875006' },
      { bg: '#fef7ea', fg: '#875006' }
    ];

    const columns = [
      { w: 180, align: 'right' },
      ...COV_COLS.map((_, idx) => ({ w: 105, align: 'center', groupStart: idx === 0 })),
      { w: 120, align: 'center', groupStart: true, colBg: 'rgba(15, 19, 26, 0.03)' }
    ];

    const headerRows = [{
      h: 42,
      cells: [
        { col: 0, text: 'نام فروشنده', align: 'right' },
        ...COV_COLS.map((c, idx) => ({ col: idx + 1, text: c.label, bg: colTints[idx].bg, fg: colTints[idx].fg })),
        { col: COV_COLS.length + 1, text: 'پوشش کل', bg: '#141822', fg: '#ffffff', dark: true }
      ]
    }];

    const rows = arr.map(s => ({
      type: 'data',
      cells: [
        { text: s.name, sub: s.sup },
        ...COV_COLS.map(c => ({ text: fmtInt(s.cov[c.key]) })),
        { text: fmtInt(s.cov.total), bold: true }
      ]
    }));

    rows.push({
      type: 'total',
      cells: [
        { text: 'مجموع یکتای شرکت' },
        ...COV_COLS.map(c => ({ text: fmtInt(computed.globalCov[c.key]) })),
        { text: fmtInt(computed.globalCov.total) }
      ]
    });

    await renderTableToPng({
      filename: 'parjak-coverage-category.png',
      title: 'گزارش پوشش مشتریان فعال به تفکیک سبد کالا',
      subtitle: `بازه فروش: ${computed.dateRange}  |  پوشش کل یکتا: ${fmtInt(computed.globalCov.total)} مشتری`,
      footnote: 'تعداد مشتریان یکتا با خرید خالص مثبت (پس از کسر برگشتی) در هر سبد کالا.',
      scale: 2.5,
      minWidth: 960,
      headerRows,
      columns,
      rows
    });
  }

  async function exportCoverageBrandPng() {
    if (!computed) return;
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total || b.cov.parjak - a.cov.parjak);

    const columns = [
      { w: 205, align: 'right' },
      { w: 165, align: 'center', groupStart: true },
      { w: 165, align: 'center' },
      { w: 145, align: 'center', groupStart: true, colBg: 'rgba(15, 19, 26, 0.03)' }
    ];

    const headerRows = [{
      h: 44,
      cells: [
        { col: 0, text: 'نام فروشنده', align: 'right' },
        { col: 1, text: 'پرژک (شامپو و نرم‌کننده)', bg: '#fdf0f1', fg: '#8c121e' },
        { col: 2, text: 'دورتو (شوینده‌های مایع)', bg: '#eef8f4', fg: '#0a684d' },
        { col: 3, text: 'پوشش کل', bg: '#141822', fg: '#ffffff', dark: true }
      ]
    }];

    const rows = arr.map(s => ({
      type: 'data',
      cells: [
        { text: s.name, sub: s.sup },
        { text: fmtInt(s.cov.parjak), bold: true },
        { text: fmtInt(s.cov.dorto), bold: true },
        { text: fmtInt(s.cov.total), bold: true }
      ]
    }));

    rows.push({
      type: 'total',
      cells: [
        { text: 'مجموع یکتای شرکت' },
        { text: fmtInt(computed.globalCov.parjak) },
        { text: fmtInt(computed.globalCov.dorto) },
        { text: fmtInt(computed.globalCov.total) }
      ]
    });

    await renderTableToPng({
      filename: 'parjak-coverage-brand.png',
      title: 'گزارش پوشش مشتریان فعال به تفکیک برند (پرژک و دورتو)',
      subtitle: `بازه فروش: ${computed.dateRange}  |  پوشش کل یکتا: ${fmtInt(computed.globalCov.total)} مشتری`,
      footnote: 'پرژک: شامپو و نرم‌کننده  |  دورتو: مایع ظرف، لباس و دست (۴۵۰ و ۲۷۰۰).',
      scale: 2.5,
      minWidth: 720,
      headerRows,
      columns,
      rows
    });
  }

  function setPrintPageStyle(orientation, marginMm) {
    let styleEl = $('parjakPrintPage');
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'parjakPrintPage';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `@page { size: A4 ${orientation}; margin: ${marginMm}mm; }`;
  }

  function preparePrintTarget(target) {
    if (!computed) return false;
    const totalDays = getTotalWorkDays();
    const days = getRemainingDays();
    const expectedPct = getExpectedPct(totalDays, days);
    const daysMeta = expectedPct !== null
      ? ` | ماه تا روز: ${fmtInt(expectedPct)}٪ (${fmt(totalDays - days, 1)} از ${fmt(totalDays, 1)} روز کاری) | باقی‌مانده: ${fmt(days, 1)} روز`
      : (days > 0 ? ` | روز کاری باقی‌مانده: ${fmt(days, 1)} روز` : '');
    const specs = {
      dsr: {
        orientation: 'landscape',
        margin: 6,
        title: 'شرکت تأمین کالا باختر — گزارش عملکرد فروش پرژک و دورتو (DSR)',
        docTitle: 'گزارش DSR پرژک و دورتو',
        meta: `بازه فروش: ${computed.dateRange} | تعداد فروشندگان: ${fmtInt(computed.list.length)} | پوشش کل: ${fmtInt(computed.globalCov.total)} مشتری${daysMeta}`
      },
      handwash: {
        orientation: 'portrait',
        margin: 8,
        title: 'شرکت تأمین کالا باختر — تفکیک فروش مایع دستشویی دورتو (۴۵۰ و ۲۷۰۰ گرمی)',
        docTitle: 'گزارش تفکیک مایع دست پرژک و دورتو',
        meta: `بازه فروش: ${computed.dateRange} | تعداد فروشندگان: ${fmtInt(computed.list.length)} نفر`
      },
      'cov-cat': {
        orientation: 'portrait',
        margin: 8,
        title: 'شرکت تأمین کالا باختر — گزارش پوشش مشتریان فعال به تفکیک سبد کالا',
        docTitle: 'گزارش پوشش مشتریان به تفکیک سبد کالا',
        meta: `بازه فروش: ${computed.dateRange} | پوشش کل یکتا: ${fmtInt(computed.globalCov.total)} مشتری`
      },
      'cov-brand': {
        orientation: 'portrait',
        margin: 8,
        title: 'شرکت تأمین کالا باختر — گزارش پوشش مشتریان فعال به تفکیک برند (پرژک و دورتو)',
        docTitle: 'گزارش پوشش مشتریان به تفکیک برند',
        meta: `بازه فروش: ${computed.dateRange} | پوشش کل یکتا: ${fmtInt(computed.globalCov.total)} مشتری`
      }
    };
    const spec = specs[target] || specs.dsr;
    document.body.dataset.printTarget = target in specs ? target : 'dsr';
    setPrintPageStyle(spec.orientation, spec.margin);
    if ($('printTitle')) $('printTitle').textContent = spec.title;
    if ($('printMeta')) $('printMeta').textContent = spec.meta;
    return spec;
  }

  let explicitPrintActive = false;
  function printReport(target) {
    const spec = preparePrintTarget(target);
    if (!spec) {
      showToast('ابتدا فایل گزارش فروش را بارگذاری کنید.');
      return;
    }
    const prevTitle = document.title;
    document.title = spec.docTitle;
    explicitPrintActive = true;
    const restore = () => {
      document.title = prevTitle;
      explicitPrintActive = false;
      window.removeEventListener('afterprint', restore);
    };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 1500);
  }

  window.addEventListener('beforeprint', () => {
    if (explicitPrintActive || !computed) return;
    const activeTab = document.querySelector('#nav button[data-tab].active')?.dataset.tab || 'dsr';
    const fallback = activeTab === 'handwash' ? 'handwash' : activeTab === 'coverage' ? 'cov-cat' : 'dsr';
    preparePrintTarget(fallback);
  });

  $('nav').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const t = b.dataset.tab;
    for (const x of ['dsr', 'handwash', 'coverage', 'settings']) {
      $('tab-' + x).classList.toggle('hide', x !== t);
    }
    document.querySelectorAll('#nav button[data-tab]').forEach(btn => {
      const on = btn.dataset.tab === t;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-selected', String(on));
    });
  });

  $('multiInput').addEventListener('change', e => { ingestFiles(e.target.files); e.target.value = ''; });
  $('salesInput').addEventListener('change', e => { ingestFiles(e.target.files, 'sales'); e.target.value = ''; });
  $('goalsInput').addEventListener('change', e => { ingestFiles(e.target.files, 'goals'); e.target.value = ''; });

  const dz = $('dropzone');
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files); });

  $('btnClearGoals').addEventListener('click', () => {
    goalsRows = null;
    goalsFileName = '';
    saveState();
    updateFilePills();
    recompute();
    showToast('اهداف ذخیره‌شده پاک شدند.');
  });

  $('searchSeller').addEventListener('input', () => { if (computed) renderDsrTable(); });
  $('sortBy').addEventListener('change', () => { if (computed) renderDsrTable(); });
  $('totalWorkDays')?.addEventListener('input', () => {
    const t = getTotalWorkDays();
    totalWorkDays = t > 0 ? String(t) : '';
    saveState();
    updateDaysFieldStyles();
    if (computed) {
      renderKpis();
      renderDsrTable();
    }
  });
  $('remainingDays')?.addEventListener('input', () => {
    updateDaysFieldStyles();
    if (computed) {
      renderKpis();
      renderDsrTable();
    }
  });
  $('chkHideSup').addEventListener('change', e => {
    hideSupSub = !!e.target.checked;
    applyHideSupSub();
    saveState();
  });
  $('btnExportDsr').addEventListener('click', exportDsr);
  $('btnExportHand').addEventListener('click', exportHandwash);
  $('btnExportCovCat').addEventListener('click', exportCoverageCat);
  $('btnExportCovBrand').addEventListener('click', exportCoverageBrand);
  $('btnPdfDsr').addEventListener('click', () => printReport('dsr'));
  $('btnPdfHand').addEventListener('click', () => printReport('handwash'));
  $('btnPdfCovCat').addEventListener('click', () => printReport('cov-cat'));
  $('btnPdfCovBrand').addEventListener('click', () => printReport('cov-brand'));
  $('btnImgDsr').addEventListener('click', () => exportDsrPng().catch(e => showToast(e.message)));
  $('btnImgHand').addEventListener('click', () => exportHandwashPng().catch(e => showToast(e.message)));
  $('btnImgCovCat').addEventListener('click', () => exportCoverageCatPng().catch(e => showToast(e.message)));
  $('btnImgCovBrand').addEventListener('click', () => exportCoverageBrandPng().catch(e => showToast(e.message)));

  $('btnAddMerge').addEventListener('click', () => {
    const from = norm($('mergeFrom').value);
    const to = norm($('mergeTo').value);
    if (!from || !to || from === to) {
      showToast('کد مبدأ و مقصد معتبر وارد کنید.');
      return;
    }
    merges[from] = to;
    $('mergeFrom').value = '';
    $('mergeTo').value = '';
    saveState();
    recompute();
    showToast(`فروش کد ${from} به کد ${to} متصل شد.`);
  });

  $('btnResetMerge').addEventListener('click', () => {
    merges = { ...DEFAULT_MERGES };
    saveState();
    recompute();
    showToast('قواعد ادغام به حالت پیش‌فرض برگشت.');
  });

  loadState();
  applyHideSupSub();
  updateDaysFieldStyles();
  updateFilePills();
})();
