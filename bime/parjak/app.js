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
  const fmt = (n, max = 2) => cleanFloat(n).toLocaleString('fa-IR', { maximumFractionDigits: max });
  const fmtInt = n => Math.round(cleanFloat(n)).toLocaleString('fa-IR');
  const fmtPct = (sales, target) => {
    if (!target || target <= 0) return null;
    return (sales / target) * 100;
  };

  function pctBadge(sales, target) {
    const p = fmtPct(sales, target);
    if (p === null) return '<span class="pct zero">—</span>';
    const cls = p >= 100 ? 'hi' : p >= 70 ? 'mid' : p >= 40 ? 'warn' : 'low';
    return `<span class="pct ${cls}">${fmt(p, 0)}٪</span>`;
  }

  let salesRows = null;
  let salesFileName = '';
  let goalsRows = null;
  let goalsFileName = '';
  let merges = { ...DEFAULT_MERGES };
  let activeSupervisor = '';
  let computed = null;
  let toastTimer = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({
        merges,
        goalsRows,
        goalsFileName
      }));
    } catch (e) {}
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.merges && typeof s.merges === 'object') merges = s.merges;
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
      let covTotal = 0;
      for (const c of s.cust.values()) if (c.total > 1e-9) covTotal++;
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
    let globalCovTotal = 0;
    for (const c of globalCust.values()) if (c.total > 1e-9) globalCovTotal++;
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
    renderSettings();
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

    $('kpis').innerHTML = `
      <div class="kpi" style="--accent:#cf1725">
        <span>فروش کل (کارتن معادل)</span>
        <strong class="num">${fmt(tot.totalSales, 1)}</strong>
        <small>${tot.totalTarget > 0 ? `تحقق کل: ${fmt(pct, 1)}٪` : 'بدون فایل اهداف'}</small>
        ${tot.totalTarget > 0 ? `<div class="kpi-bar"><i style="width:${Math.min(100, Math.max(0, pct))}%"></i></div>` : ''}
      </div>
      <div class="kpi" style="--accent:#0f131a">
        <span>هدف کل ماه (کارتن)</span>
        <strong class="num">${tot.totalTarget > 0 ? fmt(tot.totalTarget, 0) : '—'}</strong>
        <small>${tot.totalTarget > 0 ? `باقی‌مانده تا هدف: ${fmt(remain, 1)} کارتن` : 'فایل اهداف را بارگذاری کنید'}</small>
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

  function dsrCells(salesObj, targetObj, totalSales, totalTarget) {
    return CATS.map(c => {
      const sv = salesObj[c.key];
      const tv = targetObj[c.key];
      return `
        <td class="val-target"><span class="num">${tv ? fmt(tv, 1) : '—'}</span></td>
        <td class="val-sales ${sv < 0 ? 'val-neg' : ''}"><span class="num">${fmt(sv, 2)}</span></td>
        <td>${pctBadge(sv, tv)}</td>
      `;
    }).join('') + `
      <td class="val-target col-total-bg"><span class="num">${totalTarget ? fmt(totalTarget, 1) : '—'}</span></td>
      <td class="val-sales col-total-bg ${totalSales < 0 ? 'val-neg' : ''}"><span class="num">${fmt(totalSales, 2)}</span></td>
      <td class="col-total-bg">${pctBadge(totalSales, totalTarget)}</td>
    `;
  }

  function renderDsrTable() {
    const arr = getFilteredSortedList();
    const head1 = `<th class="name-col" rowspan="2">نام فروشنده</th>` +
      CATS.map(c => `<th colspan="3" class="${c.cls}">${c.label}</th>`).join('') +
      `<th colspan="3" class="grp-tt">مجموع کل</th>`;
    const head2 = [...CATS, { key: 'total' }].map(() => '<th>تارگت</th><th>فروش</th><th>درصد</th>').join('');

    const bodyRows = arr.map(s => `
      <tr>
        <td class="name-col"><b>${esc(s.name)}</b><span class="seller-sub">${esc(s.sup)}</span></td>
        ${dsrCells(s.sales, s.targets, s.totalSales, s.totalTarget)}
      </tr>
    `).join('');

    const tot = sumGroup(arr);
    const totalRow = `
      <tr class="row-total">
        <td class="name-col">${activeSupervisor ? 'جمع ' + esc(activeSupervisor) : 'مجموع کل'}</td>
        ${dsrCells(tot.sales, tot.targets, tot.totalSales, tot.totalTarget)}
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
            ${dsrCells(g.sales, g.targets, g.totalSales, g.totalTarget)}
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
              <td class="val-target"><span class="num">${s.targets['مایع دست'] ? fmt(s.targets['مایع دست'], 1) : '—'}</span></td>
              <td>${pctBadge(s.sales['مایع دست'], s.targets['مایع دست'])}</td>
            </tr>
          `).join('')}
          <tr class="row-total">
            <td class="name-col">مجموع کل</td>
            <td><span class="num">${fmt(tot.hand450, 2)}</span></td>
            <td><span class="num">${fmt(tot.hand450 / 4, 2)}</span></td>
            <td><span class="num">${fmt(tot.hand2700, 2)}</span></td>
            <td><span class="num">${fmt(tot.sales['مایع دست'], 2)}</span></td>
            <td><span class="num">${tot.targets['مایع دست'] ? fmt(tot.targets['مایع دست'], 1) : '—'}</span></td>
            <td>${pctBadge(tot.sales['مایع دست'], tot.targets['مایع دست'])}</td>
          </tr>
        </tbody>
      </table>
    `;
  }

  function renderCoverageTable() {
    const arr = [...computed.list].sort((a, b) => b.cov.total - a.cov.total);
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
    const head = ['نام فروشنده', 'سرپرست'];
    for (const c of CATS) head.push(`${c.label} - تارگت`, `${c.label} - فروش`, `${c.label} - درصد`);
    head.push('مجموع - تارگت', 'مجموع - فروش', 'مجموع - درصد');

    const rowFor = (name, sup, salesObj, targetObj, ts, tt) => {
      const r = [name, sup];
      for (const c of CATS) {
        const sv = cleanFloat(salesObj[c.key]);
        const tv = cleanFloat(targetObj[c.key]);
        r.push(tv, sv, tv > 0 ? Number(((sv / tv) * 100).toFixed(1)) + '%' : '');
      }
      r.push(cleanFloat(tt), cleanFloat(ts), tt > 0 ? Number(((ts / tt) * 100).toFixed(1)) + '%' : '');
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

  function exportCoverage() {
    if (!computed) return;
    const rows = [['نام فروشنده', 'سرپرست', ...COV_COLS.map(c => c.label), 'پوشش کل']];
    for (const s of computed.list) {
      rows.push([s.name, s.sup, ...COV_COLS.map(c => s.cov[c.key]), s.cov.total]);
    }
    rows.push(['مجموع یکتای شرکت', '', ...COV_COLS.map(c => computed.globalCov[c.key]), computed.globalCov.total]);
    downloadCsv(rows, 'parjak-coverage.csv');
  }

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
  $('btnExportDsr').addEventListener('click', exportDsr);
  $('btnExportHand').addEventListener('click', exportHandwash);
  $('btnExportCov').addEventListener('click', exportCoverage);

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
  updateFilePills();
})();
