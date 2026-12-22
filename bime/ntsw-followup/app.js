(function () {
  'use strict';

  const STORAGE_KEY = 'taminkala-ntsw-followup-v1';
  const SEEDS = {
    '402007': '14007334673',
    '402011': '14007334673',
    '401024': '10100373846',
    '401005': '10861985899',
    '401057': '10570016773',
    '402009': '10101699066'
  };

  const SCHEMAS = {
    headers: ['نوع', 'شعبه', 'شماره فاکتور', 'فاکتور تامین کننده', 'تاریخ', 'کد تامین کننده', 'نام تامین کننده', 'مبلغ کل', 'توضیحات', 'تاریخ سند', 'شناسه', 'شماره سند'],
    buy: ['نوع فاکتور', 'سال مالی', 'تاریخ فاکتور', 'شماره فاکتور', 'نام شعبه', 'کد تامین کننده', 'نام تامین کننده', 'کد کالا', 'نام کالا', 'مبنا', 'واحد کل کالا', 'واحد جز کالا', 'تعداد کارتن', 'تعداد جز', 'مجموع تعداد', 'قابل پرداخت'],
    trade: ['شماره سند', 'شماره صورتحساب', 'تاریخ سند', 'فروشنده', 'مقصد', 'شرح سند', 'وضعیت', 'شناسه کالا', 'شرح کالا', 'واحداندازه گیری', 'تعداد / مقدار کالا', 'مبلغ نهایی', 'شماره بارنامه'],
    docs: ['شماره سند', 'شماره صورتحساب', 'تاریخ سند', 'فروشنده', 'مقصد', 'شرح سند', 'وضعیت', 'مبلغ کل', 'شماره بارنامه'],
    items: ['کد', 'نام', 'سامانه جامع تجارت', 'ضریب'],
    suppliers: ['کد', 'نام', 'شناسه ملی']
  };

  const FILE_META = [
    { key: 'headers', title: 'فاکتور خرید کارآمد (از اول سال)', desc: 'سربرگ کل فاکتورهای خرید کارآمد به تفکیک شعبه و تأمین‌کننده', required: true },
    { key: 'buy', title: 'گزارش تجمیعی خرید', desc: 'ریز اقلام خرید فاکتورها برای تشخیص ردیف‌های ارسال‌نشده', required: true },
    { key: 'trade', title: 'جامع تجارت — تفکیک کالا', desc: 'خروجی ریز کالاهای اسناد جامع تجارت (شامل تأیید، انتظار، رد و ابطال)', required: true },
    { key: 'docs', title: 'جامع تجارت — تفکیک سند', desc: 'توصیه‌شده؛ برای تکمیل فهرست اسناد و کنترل وضعیت و جمع مبالغ', required: false },
    { key: 'items', title: 'اطلاعات پایه کالا', desc: 'توصیه‌شده؛ برای تشخیص ۱۰۰٪ دقیق ردیف‌های جاافتاده (در مرورگر ذخیره می‌شود)', required: false },
    { key: 'suppliers', title: 'اطلاعات تأمین‌کنندگان', desc: 'توصیه‌شده؛ برای اتصال دقیق شناسه ملی شرکت‌ها (در مرورگر ذخیره می‌شود)', required: false }
  ];

  const STATUS_META = {
    missing: { label: 'کل فاکتور ارسال‌نشده', tone: 'red', needsAction: true },
    rejected: { label: 'رد / ابطال‌شده بدون جایگزین', tone: 'red', needsAction: true },
    partial: { label: 'کسری ردیف / اقلام جاافتاده', tone: 'amber', needsAction: true },
    pending: { label: 'ارسال‌شده (در انتظار تأیید ما)', tone: 'blue', needsAction: false },
    complete: { label: 'تکمیل و تأییدشده', tone: 'green', needsAction: false }
  };

  const NTSW_STATUS_LABEL = {
    approved: 'تأییدشده',
    pending: 'در انتظار تأیید',
    rejected: 'ردشده / عدم تأیید',
    canceled: 'ابطال‌شده'
  };

  const NAME_STOP = new Set([
    'شرکت', 'تولیدی', 'صنایع', 'غذایی', 'پخش', 'بین', 'المللی', 'بینالمللی',
    'توسعه', 'سهامی', 'خاص', 'عام', 'منطقه', 'آزاد', 'تجاری', 'بازرگانی',
    'گروه', 'کارخانجات', 'تعاونی', 'موسسه', 'صنعتی', 'بهداشتی', 'شیمیایی',
    'تهران', 'ایران', 'نوین', 'گستر', 'آریان', 'چابهار'
  ]);

  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s ?? '')
    .replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c))
    .replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c))
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/أ|إ|آ/g, 'آ')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const numVal = s => {
    if (s === null || s === undefined) return NaN;
    const t = norm(s);
    if (!t) return NaN;
    return Number(t.replace(/[,٬]/g, '').replace(/٫/g, '.'));
  };

  const cleanFloat = n => (Number.isFinite(n) ? (Math.abs(n) < 1e-9 ? 0 : Number(n.toPrecision(10))) : 0);
  const fmt = (n, max = 2) => (Number.isFinite(n) ? cleanFloat(n).toLocaleString('fa-IR', { maximumFractionDigits: max }) : '—');
  const fmtInt = n => (Number.isFinite(n) ? Math.round(cleanFloat(n)).toLocaleString('fa-IR') : '—');
  const good = n => Number.isFinite(n) && n > 0;
  const validTid = x => /^\d{13}$/.test(norm(x)) && !/^0+$/.test(norm(x));
  const sellerIdOf = s => norm(s).match(/\((\d{10,11})\)/)?.[1] || '';
  const sellerNameOf = s => norm(s).split(' (')[0].trim();
  const invKey = (br, no, sc) => [norm(br), norm(no), norm(sc)].join('|');
  const stripZeros = s => norm(s).replace(/^0+(?=\d)/, '');

  function todayJalali() {
    try {
      return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(new Date());
    } catch (e) {
      return '';
    }
  }

  function jalaliToDayNum(s) {
    const m = norm(s).match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (!m) return NaN;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    return y * 365 + (mo <= 6 ? (mo - 1) * 31 : 186 + (mo - 7) * 30) + d;
  }

  function classifyNtswStatus(raw) {
    const s = norm(raw);
    if (!s) return 'pending';
    if (/ابطال|باطل|لغو|حذف|منقضی/.test(s)) return 'canceled';
    if (/عدم\s*تایید|رد\s*شد|ردشد|تایید\s*نشد|غیر\s*قابل\s*تایید/.test(s)) return 'rejected';
    if (/در\s*انتظار|منتظر|موقت|پیش\s*نویس/.test(s)) return 'pending';
    if (/تایید|تأیید|قطعی|نهایی/.test(s)) return 'approved';
    return 'pending';
  }

  function tokenizeName(s) {
    return norm(s)
      .replace(/[()\-_.,/\\«»]/g, ' ')
      .split(/\s+/)
      .filter(w => w.length >= 2 && !NAME_STOP.has(w) && !/^\d+$/.test(w));
  }

  function nameOverlapScore(a, b) {
    const ta = new Set(tokenizeName(a));
    const tb = new Set(tokenizeName(b));
    if (!ta.size || !tb.size) return 0;
    let hits = 0;
    for (const w of ta) {
      if (tb.has(w)) hits++;
      else {
        for (const u of tb) {
          if (w.length >= 4 && u.length >= 4 && (w.includes(u) || u.includes(w))) {
            hits += 0.8;
            break;
          }
        }
      }
    }
    return hits;
  }

  function nearAmount(a, b, tol) {
    if (!Number.isFinite(a) || !Number.isFinite(b) || a <= 0 || b <= 0) return false;
    const t = Math.max(tol || 10000, Math.abs(a) * 0.005);
    return Math.abs(a - b) <= t;
  }

  let data = {};
  let fileNames = {};
  let logs = [];
  let cachedItems = null;
  let cachedItemsMeta = '';
  let cachedSuppliers = null;
  let cachedSuppliersMeta = '';
  let supplierOverrides = {};
  let excludedSuppliers = {};
  let tolAmount = 10000;
  let pdfPrefs = {
    mode: 'letterhead-a4',
    marginTop: 56,
    marginBottom: 34,
    signer: 'مدیرعامل شرکت — سجاد هاشم‌پور'
  };

  let analysis = null;
  let openInvoices = new Set();
  let pdfTargetCodes = [];
  let toastTimer = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
  }

  function saveState() {
    try {
      const payload = {
        supplierOverrides,
        excludedSuppliers,
        tolAmount,
        pdfPrefs,
        cachedSuppliers,
        cachedSuppliersMeta,
        cachedItems,
        cachedItemsMeta
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          supplierOverrides,
          excludedSuppliers,
          tolAmount,
          pdfPrefs,
          cachedSuppliers,
          cachedSuppliersMeta
        }));
      } catch (err) {}
    }
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const s = JSON.parse(raw);
      if (s.supplierOverrides && typeof s.supplierOverrides === 'object') supplierOverrides = s.supplierOverrides;
      if (s.excludedSuppliers && typeof s.excludedSuppliers === 'object') excludedSuppliers = s.excludedSuppliers;
      if (Number.isFinite(Number(s.tolAmount))) tolAmount = Number(s.tolAmount);
      if (s.pdfPrefs && typeof s.pdfPrefs === 'object') pdfPrefs = { ...pdfPrefs, ...s.pdfPrefs };
      if (s.cachedSuppliers && typeof s.cachedSuppliers === 'object') {
        cachedSuppliers = s.cachedSuppliers;
        cachedSuppliersMeta = s.cachedSuppliersMeta || 'ذخیره‌شده در مرورگر';
      }
      if (s.cachedItems && typeof s.cachedItems === 'object') {
        cachedItems = s.cachedItems;
        cachedItemsMeta = s.cachedItemsMeta || 'ذخیره‌شده در مرورگر';
      }
      if ($('tolAmount')) $('tolAmount').value = String(tolAmount);
      if ($('optPdfMode')) $('optPdfMode').value = pdfPrefs.mode;
      if ($('optMarginTop')) $('optMarginTop').value = String(pdfPrefs.marginTop);
      if ($('optMarginBottom')) $('optMarginBottom').value = String(pdfPrefs.marginBottom);
      if ($('optPdfSigner')) $('optPdfSigner').value = pdfPrefs.signer;
    } catch (e) {}
  }

  function switchTab(t) {
    for (const x of ['import', 'suppliers', 'invoices', 'settings']) {
      $(x).classList.toggle('hide', x !== t);
    }
    document.querySelectorAll('#nav button[data-tab]').forEach(b => {
      const on = b.dataset.tab === t;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (t === 'suppliers') renderSuppliersTab();
    if (t === 'invoices') renderInvoicesTab();
    if (t === 'settings') renderSettingsTab();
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

  function detectFileType(headerRow) {
    const h = new Set(headerRow.map(norm));
    if (h.has('شماره سند') && h.has('شناسه کالا') && h.has('تعداد / مقدار کالا')) return 'trade';
    if (h.has('شماره سند') && h.has('فروشنده') && h.has('مبلغ کل') && !h.has('شناسه کالا')) return 'docs';
    if (h.has('کد') && h.has('سامانه جامع تجارت')) return 'items';
    if (h.has('کد') && h.has('شناسه ملی') && !h.has('سامانه جامع تجارت')) return 'suppliers';
    if (h.has('شماره فاکتور') && h.has('فاکتور تامین کننده') && h.has('مبلغ کل')) return 'headers';
    if (h.has('نوع فاکتور') && h.has('کد کالا') && h.has('مجموع تعداد') && h.has('قابل پرداخت')) return 'buy';
    return null;
  }

  function parseTable(kind, rows) {
    const header = rows[0].map(norm);
    const schema = SCHEMAS[kind];
    const indexes = schema.map(col => header.indexOf(norm(col)));
    const optionalCols = {
      headers: new Set([9, 10, 11]),
      trade: new Set([4, 5, 12]),
      docs: new Set([4, 5, 8]),
      items: new Set([3])
    }[kind] || new Set();

    const missing = schema.filter((col, idx) => indexes[idx] < 0 && !optionalCols.has(idx));
    if (missing.length) {
      throw new Error('ستون‌های لازم یافت نشد: ' + missing.join('، '));
    }
    const rowKey = { headers: 2, buy: 3, trade: 0, docs: 0, items: 0, suppliers: 0 }[kind];
    const out = rows.slice(1)
      .map(r => indexes.map(i => (i >= 0 ? (r[i] ?? null) : null)))
      .filter(r => norm(r[rowKey]) !== '');
    if (!out.length) throw new Error('ردیف معتبری در فایل یافت نشد');
    return out;
  }

  function dedupeTrade(rows) {
    const seen = new Set();
    const out = [];
    for (const r of rows) {
      const k = [norm(r[0]), norm(r[1]), norm(r[7]), norm(r[9]), norm(r[10]), norm(r[11]), norm(r[6])].join('|');
      if (!seen.has(k)) {
        seen.add(k);
        out.push(r);
      }
    }
    return out;
  }

  function dedupeDocs(rows) {
    const seen = new Set();
    const out = [];
    for (const r of rows) {
      const k = norm(r[0]) + '|' + norm(r[6]);
      if (!seen.has(k)) {
        seen.add(k);
        out.push(r);
      }
    }
    return out;
  }

  async function ingestFiles(fileList, forcedKind) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;

    const batchCounts = {};
    let okCount = 0;

    for (const f of files) {
      try {
        const rows = await readXlsx(f);
        if (!rows.length) throw new Error('فایل خالی است');
        const kind = forcedKind || detectFileType(rows[0]);
        if (!kind) throw new Error('نوع فایل از روی سرستون‌ها تشخیص داده نشد');
        const parsed = parseTable(kind, rows);

        if ((kind === 'trade' || kind === 'docs') && batchCounts[kind] > 0 && data[kind]?.length) {
          const merged = data[kind].concat(parsed);
          data[kind] = kind === 'trade' ? dedupeTrade(merged) : dedupeDocs(merged);
          fileNames[kind] = `${fileNames[kind]} + ${f.name}`;
        } else {
          data[kind] = kind === 'trade' ? dedupeTrade(parsed) : kind === 'docs' ? dedupeDocs(parsed) : parsed;
          fileNames[kind] = f.name;
        }
        batchCounts[kind] = (batchCounts[kind] || 0) + 1;

        if (kind === 'items') {
          const compact = {};
          for (const r of parsed) {
            const c = norm(r[0]);
            if (c) compact[c] = [norm(r[2]), numVal(r[3])];
          }
          cachedItems = compact;
          cachedItemsMeta = `${f.name} (${fmtInt(Object.keys(compact).length)} کالا)`;
          saveState();
        }
        if (kind === 'suppliers') {
          const compact = {};
          for (const r of parsed) {
            const c = norm(r[0]);
            if (c) compact[c] = [norm(r[1]), norm(r[2])];
          }
          cachedSuppliers = compact;
          cachedSuppliersMeta = `${f.name} (${fmtInt(Object.keys(compact).length)} شرکت)`;
          saveState();
        }

        const label = FILE_META.find(m => m.key === kind)?.title || kind;
        logs.unshift({ ok: true, text: `${f.name} ← ${label} (${fmtInt(parsed.length)} ردیف)` });
        okCount++;
      } catch (e) {
        logs.unshift({ ok: false, text: `خطا در ${f.name}: ${e.message}` });
      }
    }

    refreshUploads();
    const ready = analyze();
    if (okCount > 0) {
      showToast(ready ? 'تحلیل فاکتورها و اسناد جامع تجارت آماده شد.' : `${fmtInt(okCount)} فایل با موفقیت بارگذاری شد.`);
    }
  }

  function hasCoreFiles() {
    return !!(data.headers?.length && data.buy?.length && (data.trade?.length || data.docs?.length));
  }

  function refreshUploads() {
    const coreCount = (data.headers?.length ? 1 : 0) + (data.buy?.length ? 1 : 0) + ((data.trade?.length || data.docs?.length) ? 1 : 0);
    $('filesBadge').textContent = `${fmtInt(coreCount)} از ۳`;
    $('btnRun').disabled = !hasCoreFiles();

    $('uploads').innerHTML = FILE_META.map(m => {
      let loaded = !!(data[m.key]?.length);
      let metaText = loaded ? `${fileNames[m.key]} (${fmtInt(data[m.key].length)} ردیف)` : 'بارگذاری نشده';
      let badgeText = loaded ? `${fmtInt(data[m.key].length)} ردیف` : (m.required ? 'ضروری' : 'اختیاری');
      let canClear = false;

      if (!loaded && m.key === 'items' && cachedItems) {
        loaded = true;
        metaText = cachedItemsMeta;
        badgeText = 'ذخیره‌شده';
        canClear = true;
      }
      if (!loaded && m.key === 'suppliers' && cachedSuppliers) {
        loaded = true;
        metaText = cachedSuppliersMeta;
        badgeText = 'ذخیره‌شده';
        canClear = true;
      }

      const badgeCls = loaded ? 'green' : '';
      return `
        <div class="upload-card ${loaded ? 'loaded' : ''} ${m.required ? '' : 'optional'}">
          <div class="uc-top">
            <h3>${esc(m.title)}</h3>
            <span class="tag ${badgeCls}">${esc(badgeText)}</span>
          </div>
          <p class="uc-desc">${esc(m.desc)}</p>
          <div class="uc-foot">
            <span class="uc-meta" title="${esc(metaText)}">${esc(metaText)}</span>
            <div class="uc-actions">
              <label class="uc-pick">${loaded ? 'جایگزینی' : 'انتخاب'}<input type="file" accept=".xlsx" data-kind="${m.key}" ${m.key === 'trade' || m.key === 'docs' ? 'multiple' : ''}></label>
              ${canClear ? `<button type="button" class="uc-clear" data-clear-cache="${m.key}" title="پاک‌کردن نسخه ذخیره‌شده">×</button>` : ''}
            </div>
          </div>
        </div>
      `;
    }).join('');

    $('uploads').querySelectorAll('input[data-kind]').forEach(inp => {
      inp.addEventListener('change', e => {
        ingestFiles(e.target.files, inp.dataset.kind);
        inp.value = '';
      });
    });

    $('uploads').querySelectorAll('button[data-clear-cache]').forEach(btn => {
      btn.addEventListener('click', () => {
        if (btn.dataset.clearCache === 'items') {
          cachedItems = null;
          cachedItemsMeta = '';
        } else {
          cachedSuppliers = null;
          cachedSuppliersMeta = '';
        }
        saveState();
        refreshUploads();
        analyze();
        showToast('فایل پایه ذخیره‌شده پاک شد.');
      });
    });

    $('logPanel').hidden = !logs.length;
    $('importLog').innerHTML = logs.slice(0, 12).map(l =>
      `<div class="log-item ${l.ok ? 'ok' : 'err'}">${l.ok ? '✓ ' : '✕ '}${esc(l.text)}</div>`
    ).join('');
  }

  function extractInvoiceRefs(h) {
    const refs = new Set();
    const rawSi = norm(h[3]);
    if (rawSi) {
      refs.add(rawSi);
      refs.add(stripZeros(rawSi));
      const baseDot = rawSi.split('.')[0].trim();
      if (baseDot) {
        refs.add(baseDot);
        refs.add(stripZeros(baseDot));
      }
      const parts = rawSi.split(/[\/\-]/).map(x => x.trim()).filter(Boolean);
      if (parts.length > 1) {
        const last = parts[parts.length - 1];
        if (last.length >= 2) {
          refs.add(last);
          refs.add(stripZeros(last));
        }
      }
    }
    const desc = norm(h[8]);
    const ord = desc.match(/(?:^|\s)س\s*0*(\d+)/);
    if (ord) refs.add('ORD:' + ord[1]);
    const bol = desc.match(/بارنامه\s*0*(\d{4,})/);
    const driver = desc.match(/کد\s*ملی\s*[:\-]?\s*(\d{10})/);
    return {
      refs,
      bol: bol ? bol[1] : '',
      driverId: driver ? driver[1] : ''
    };
  }

  function extractDocRefs(d) {
    const refs = new Set();
    const inv = norm(d.invoice);
    if (inv) {
      refs.add(inv);
      refs.add(stripZeros(inv));
      const baseDot = inv.split('.')[0].trim();
      if (baseDot) {
        refs.add(baseDot);
        refs.add(stripZeros(baseDot));
      }
      const parts = inv.split(/[\/\-]/).map(x => x.trim()).filter(Boolean);
      if (parts.length > 1) {
        const last = parts[parts.length - 1];
        if (last.length >= 2) {
          refs.add(last);
          refs.add(stripZeros(last));
        }
      }
    }
    const desc = norm(d.desc);
    const dsOr = desc.match(/DS_OR_0*(\d+)/i);
    if (dsOr) refs.add('ORD:' + dsOr[1]);
    const pars = desc.match(/[-–]\s*0*(\d+)\s*(?:,|،|$)/);
    if (pars) {
      refs.add(pars[1]);
      refs.add(stripZeros(pars[1]));
    }
    const shF1 = desc.match(/(?:^|\s|[:])0*(\d{2,})\s*ش\s*ف(?:\s|$|[,،])/);
    if (shF1) {
      refs.add(shF1[1]);
      refs.add(stripZeros(shF1[1]));
    }
    const shF2 = desc.match(/ش\s*ف\s*[:\-]?\s*0*(\d{2,})/);
    if (shF2) {
      refs.add(shF2[1]);
      refs.add(stripZeros(shF2[1]));
    }
    const bol = norm(d.bol).replace(/^0+(?=\d)/, '');
    const driver = desc.match(/کد\s*ملی\s*حمل\s*کننده\s*[:\-]?\s*(\d{10})/);
    return {
      refs,
      bol: /^\d{4,}$/.test(bol) ? bol : '',
      driverId: driver ? driver[1] : ''
    };
  }

  function buildNtswDocuments() {
    const docMap = new Map();
    const ensureDoc = docNo => {
      if (!docMap.has(docNo)) {
        docMap.set(docNo, {
          docNo,
          invoice: '',
          date: '',
          dayNum: NaN,
          sellerRaw: '',
          sellerId: '',
          sellerName: '',
          dest: '',
          desc: '',
          statusRaw: '',
          statusKind: 'pending',
          docAmount: NaN,
          bol: '',
          items: []
        });
      }
      return docMap.get(docNo);
    };

    for (const r of (data.docs || [])) {
      const docNo = norm(r[0]);
      if (!docNo) continue;
      const d = ensureDoc(docNo);
      d.invoice = norm(r[1]) || d.invoice;
      d.date = norm(r[2]) || d.date;
      d.dayNum = jalaliToDayNum(d.date);
      d.sellerRaw = norm(r[3]) || d.sellerRaw;
      d.sellerId = sellerIdOf(d.sellerRaw) || d.sellerId;
      d.sellerName = sellerNameOf(d.sellerRaw) || d.sellerName;
      d.dest = norm(r[4]) || d.dest;
      d.desc = norm(r[5]) || d.desc;
      d.statusRaw = norm(r[6]) || d.statusRaw;
      d.statusKind = classifyNtswStatus(d.statusRaw);
      const amt = numVal(r[7]);
      if (Number.isFinite(amt)) d.docAmount = amt;
      d.bol = norm(r[8]) || d.bol;
    }

    for (const r of (data.trade || [])) {
      const docNo = norm(r[0]);
      if (!docNo) continue;
      const d = ensureDoc(docNo);
      if (!d.invoice) d.invoice = norm(r[1]);
      if (!d.date) {
        d.date = norm(r[2]);
        d.dayNum = jalaliToDayNum(d.date);
      }
      if (!d.sellerRaw) {
        d.sellerRaw = norm(r[3]);
        d.sellerId = sellerIdOf(d.sellerRaw);
        d.sellerName = sellerNameOf(d.sellerRaw);
      }
      if (!d.dest) d.dest = norm(r[4]);
      if (!d.desc) d.desc = norm(r[5]);
      if (!d.statusRaw) {
        d.statusRaw = norm(r[6]);
        d.statusKind = classifyNtswStatus(d.statusRaw);
      }
      if (!d.bol) d.bol = norm(r[12]);
      d.items.push({
        docNo,
        tid: norm(r[7]),
        name: norm(r[8]),
        unit: norm(r[9]),
        qty: numVal(r[10]),
        amount: numVal(r[11])
      });
    }

    for (const d of docMap.values()) {
      if (!Number.isFinite(d.docAmount) && d.items.length) {
        d.docAmount = d.items.reduce((acc, it) => acc + (Number.isFinite(it.amount) ? it.amount : 0), 0);
      }
      const ex = extractDocRefs(d);
      d.refs = ex.refs;
      d.bolClean = ex.bol;
      d.driverId = ex.driverId;
      d.tidSet = new Set(d.items.map(it => it.tid).filter(validTid));
    }

    return [...docMap.values()];
  }

  function getItemMap() {
    const map = new Map();
    if (cachedItems) {
      for (const [k, v] of Object.entries(cachedItems)) {
        map.set(k, { tid: norm(v[0]), factor: numVal(v[1]) });
      }
    }
    for (const r of (data.items || [])) {
      const code = norm(r[0]);
      if (code) map.set(code, { tid: norm(r[2]), factor: numVal(r[3]) });
    }
    return map;
  }

  function getSupplierDirectory() {
    const map = new Map();
    if (cachedSuppliers) {
      for (const [k, v] of Object.entries(cachedSuppliers)) {
        map.set(k, { name: norm(v[0]), nid: norm(v[1]) });
      }
    }
    for (const r of (data.suppliers || [])) {
      const code = norm(r[0]);
      if (code) map.set(code, { name: norm(r[1]), nid: norm(r[2]) });
    }
    return map;
  }

  function resolveSellerMapping(kSuppliers, ntswDocs, supDir) {
    const ntswSellers = new Map();
    for (const d of ntswDocs) {
      if (!d.sellerId) continue;
      if (!ntswSellers.has(d.sellerId)) {
        ntswSellers.set(d.sellerId, { id: d.sellerId, name: d.sellerName });
      }
    }

    const mapping = new Map();
    for (const [code, name] of kSuppliers) {
      if (supplierOverrides[code]) {
        mapping.set(code, { nid: norm(supplierOverrides[code]), source: 'دستی' });
        continue;
      }
      const dir = supDir.get(code);
      if (dir && dir.nid) {
        mapping.set(code, { nid: dir.nid, source: 'اطلاعات تأمین‌کنندگان' });
        continue;
      }
      if (SEEDS[code]) {
        mapping.set(code, { nid: SEEDS[code], source: 'نگاشت داخلی' });
        continue;
      }

      let bestId = '';
      let bestScore = 0;
      let secondScore = 0;
      for (const ns of ntswSellers.values()) {
        const sc = nameOverlapScore(name, ns.name);
        if (sc > bestScore) {
          secondScore = bestScore;
          bestScore = sc;
          bestId = ns.id;
        } else if (sc > secondScore) {
          secondScore = sc;
        }
      }
      if (bestScore >= 1.5 || (bestScore >= 1 && secondScore === 0)) {
        mapping.set(code, { nid: bestId, source: 'تطبیق نام' });
      } else {
        mapping.set(code, { nid: '', source: '' });
      }
    }
    return { mapping, ntswSellers };
  }

  function analyze() {
    if (!hasCoreFiles()) {
      analysis = null;
      $('supBadge').hidden = true;
      $('invBadge').hidden = true;
      renderSuppliersTab();
      renderInvoicesTab();
      renderSettingsTab();
      return false;
    }

    const tol = Math.max(0, Number($('tolAmount')?.value) || tolAmount || 10000);
    const ntswDocs = buildNtswDocuments();
    const itemMap = getItemMap();
    const supDir = getSupplierDirectory();
    const hasItemsBase = itemMap.size > 0;

    const statusCounts = { approved: 0, pending: 0, rejected: 0, canceled: 0 };
    for (const d of ntswDocs) statusCounts[d.statusKind] = (statusCounts[d.statusKind] || 0) + 1;

    const headers = (data.headers || [])
      .filter(h => norm(h[0]) === 'فاکتور عادی')
      .map(h => ({
        branch: norm(h[1]),
        invNo: norm(h[2]),
        supInv: norm(h[3]),
        date: norm(h[4]),
        dayNum: jalaliToDayNum(h[4]),
        supCode: norm(h[5]),
        supName: norm(h[6]),
        amount: numVal(h[7]),
        desc: norm(h[8]),
        docDate: norm(h[9]),
        docNo: norm(h[11]),
        raw: h
      }));

    const buyMap = new Map();
    for (const b of (data.buy || [])) {
      const bType = norm(b[0]);
      if (bType !== 'خرید' && !bType.includes('برگشت')) continue;
      const k = invKey(b[4], b[3], b[5]);
      if (!buyMap.has(k)) buyMap.set(k, []);
      const sign = bType.includes('برگشت') ? -1 : 1;
      buyMap.get(k).push({
        code: norm(b[7]),
        name: norm(b[8]),
        base: numVal(b[9]),
        unitMain: norm(b[10]),
        unitSub: norm(b[11]),
        carton: numVal(b[12]) * sign,
        part: (Number.isFinite(numVal(b[13])) ? numVal(b[13]) : 0) * sign,
        qty: numVal(b[14]) * sign,
        amount: numVal(b[15]) * sign,
        isReturn: sign < 0
      });
    }

    const kSuppliers = new Map();
    for (const h of headers) {
      if (!kSuppliers.has(h.supCode)) kSuppliers.set(h.supCode, h.supName || supDir.get(h.supCode)?.name || h.supCode);
    }

    const { mapping, ntswSellers } = resolveSellerMapping(kSuppliers, ntswDocs, supDir);

    const validDocsBySeller = new Map();
    const invalidDocsBySeller = new Map();
    for (const d of ntswDocs) {
      const target = (d.statusKind === 'approved' || d.statusKind === 'pending') ? validDocsBySeller : invalidDocsBySeller;
      const key = d.sellerId || ('NAME:' + d.sellerName);
      if (!target.has(key)) target.set(key, []);
      target.get(key).push(d);
    }

    const consumedValidDocNos = new Set();

    const prepared = headers.map((h, idx) => {
      const mapInfo = mapping.get(h.supCode) || { nid: '', source: '' };
      const sellerKey = mapInfo.nid || '';
      const invRefs = extractInvoiceRefs(h.raw);
      const rawLines = buyMap.get(invKey(h.branch, h.invNo, h.supCode)) || [];

      const byItemCode = new Map();
      for (const ln of rawLines) {
        if (!byItemCode.has(ln.code)) {
          byItemCode.set(ln.code, { ...ln });
        } else {
          const cur = byItemCode.get(ln.code);
          cur.carton += ln.carton;
          cur.part += ln.part;
          cur.qty += ln.qty;
          cur.amount += ln.amount;
        }
      }
      const buyLines = [...byItemCode.values()].filter(ln => {
        if (!(ln.qty > 1e-6 || ln.amount > 1)) return false;
        const meta = itemMap.get(ln.code);
        const hasTid = !!(meta && validTid(meta.tid));
        if (ln.amount <= 0 && (!hasTid || /تبلیغاتی|تقویم|استند|بروشور|کاتالوگ|پوستر|جایزه/.test(ln.name))) return false;
        return true;
      });
      const buyTidSet = new Set(buyLines.map(ln => itemMap.get(ln.code)?.tid).filter(validTid));

      return {
        idx,
        h,
        mapInfo,
        sellerKey,
        invRefs,
        buyLines,
        buyTidSet,
        matchedDocs: [],
        rejectedDocs: [],
        matchMode: ''
      };
    });

    function refMatches(pool, invRefs) {
      if (!pool || !pool.length || !invRefs.refs.size) return [];
      return pool.filter(d => {
        for (const r of invRefs.refs) {
          if (d.refs.has(r)) return true;
        }
        return false;
      });
    }

    for (const p of prepared) {
      if (!p.sellerKey) continue;
      const validPool = validDocsBySeller.get(p.sellerKey) || [];
      const hits = refMatches(validPool, p.invRefs);
      if (hits.length) {
        p.matchedDocs = hits;
        p.matchMode = 'شماره فاکتور / سفارش';
        for (const d of hits) consumedValidDocNos.add(d.docNo);
      }
    }

    for (const p of prepared) {
      if (p.matchedDocs.length || !p.sellerKey) continue;
      if (!p.invRefs.bol || p.invRefs.bol.length < 5) continue;
      const validPool = (validDocsBySeller.get(p.sellerKey) || []).filter(d => !consumedValidDocNos.has(d.docNo));
      const bolHits = validPool.filter(d => d.bolClean && d.bolClean === p.invRefs.bol);
      if (!bolHits.length) continue;

      if (bolHits.length === 1) {
        p.matchedDocs = bolHits;
        p.matchMode = 'شماره بارنامه';
        consumedValidDocNos.add(bolHits[0].docNo);
      } else {
        const singleAmt = bolHits.filter(d => nearAmount(p.h.amount, d.docAmount, Math.max(tol, p.h.amount * 0.01)));
        if (singleAmt.length === 1) {
          p.matchedDocs = singleAmt;
          p.matchMode = 'شماره بارنامه و مبلغ';
          consumedValidDocNos.add(singleAmt[0].docNo);
        } else {
          const sumAll = bolHits.reduce((a, d) => a + (Number.isFinite(d.docAmount) ? d.docAmount : 0), 0);
          if (nearAmount(p.h.amount, sumAll, Math.max(tol, p.h.amount * 0.02))) {
            p.matchedDocs = bolHits;
            p.matchMode = 'شماره بارنامه';
            for (const d of bolHits) consumedValidDocNos.add(d.docNo);
          } else {
            const ranked = bolHits
              .filter(d => Number.isFinite(d.docAmount))
              .sort((a, b) => Math.abs(a.docAmount - p.h.amount) - Math.abs(b.docAmount - p.h.amount));
            if (ranked.length && Math.abs(ranked[0].docAmount - p.h.amount) <= Math.max(tol, p.h.amount * 0.03)) {
              p.matchedDocs = [ranked[0]];
              p.matchMode = 'شماره بارنامه و مبلغ';
              consumedValidDocNos.add(ranked[0].docNo);
            }
          }
        }
      }
    }

    const amtPairs = [];
    for (const p of prepared) {
      if (p.matchedDocs.length || !p.sellerKey || !good(p.h.amount)) continue;
      const validPool = (validDocsBySeller.get(p.sellerKey) || []).filter(d => !consumedValidDocNos.has(d.docNo));
      for (const d of validPool) {
        if (!good(d.docAmount)) continue;
        const dayGap = (Number.isFinite(p.h.dayNum) && Number.isFinite(d.dayNum)) ? Math.abs(p.h.dayNum - d.dayNum) : 0;
        if (dayGap > 45) continue;
        const absErr = Math.abs(p.h.amount - d.docAmount);
        const relErr = absErr / Math.max(1, p.h.amount);
        if (absErr <= tol || relErr <= 0.015) {
          amtPairs.push({ p, d, relErr, dayGap });
        }
      }
    }
    amtPairs.sort((a, b) => a.relErr - b.relErr || a.dayGap - b.dayGap);
    for (const pair of amtPairs) {
      if (pair.p.matchedDocs.length || consumedValidDocNos.has(pair.d.docNo)) continue;
      pair.p.matchedDocs = [pair.d];
      pair.p.matchMode = 'مبلغ و تاریخ';
      consumedValidDocNos.add(pair.d.docNo);
    }

    for (const p of prepared) {
      if (p.matchedDocs.length || !p.sellerKey) continue;
      const validPool = (validDocsBySeller.get(p.sellerKey) || []).filter(d => !consumedValidDocNos.has(d.docNo));
      if (!validPool.length) continue;

      if (p.invRefs.driverId) {
        const drvHits = validPool.filter(d =>
          d.driverId && d.driverId === p.invRefs.driverId &&
          (!Number.isFinite(p.h.dayNum) || !Number.isFinite(d.dayNum) || Math.abs(p.h.dayNum - d.dayNum) <= 15)
        );
        if (drvHits.length === 1) {
          p.matchedDocs = drvHits;
          p.matchMode = 'کد ملی راننده و تاریخ';
          consumedValidDocNos.add(drvHits[0].docNo);
          continue;
        }
      }

      if (p.buyTidSet.size > 0 && Number.isFinite(p.h.dayNum)) {
        let bestDoc = null;
        let bestScore = 0;
        for (const d of validPool) {
          if (!Number.isFinite(d.dayNum) || Math.abs(p.h.dayNum - d.dayNum) > 10 || !d.tidSet.size) continue;
          let common = 0;
          for (const t of p.buyTidSet) if (d.tidSet.has(t)) common++;
          const covBuy = common / p.buyTidSet.size;
          const covDoc = common / d.tidSet.size;
          if (covBuy >= 0.7 && covDoc >= 0.5) {
            const sc = covBuy + covDoc - Math.abs(p.h.dayNum - d.dayNum) * 0.02;
            if (sc > bestScore) {
              bestScore = sc;
              bestDoc = d;
            }
          }
        }
        if (bestDoc) {
          p.matchedDocs = [bestDoc];
          p.matchMode = 'اقلام کالا و تاریخ';
          consumedValidDocNos.add(bestDoc.docNo);
        }
      }
    }

    for (const p of prepared) {
      if (p.matchedDocs.length || !p.sellerKey) continue;
      const invalidPool = invalidDocsBySeller.get(p.sellerKey) || [];
      if (!invalidPool.length) continue;
      let hits = refMatches(invalidPool, p.invRefs);
      if (!hits.length && p.invRefs.bol && p.invRefs.bol.length >= 5) {
        hits = invalidPool.filter(d => d.bolClean && d.bolClean === p.invRefs.bol);
      }
      if (!hits.length && good(p.h.amount)) {
        hits = invalidPool.filter(d =>
          nearAmount(p.h.amount, d.docAmount, Math.max(tol, p.h.amount * 0.015)) &&
          (!Number.isFinite(p.h.dayNum) || !Number.isFinite(d.dayNum) || Math.abs(p.h.dayNum - d.dayNum) <= 30)
        );
      }
      if (hits.length) {
        p.rejectedDocs = hits;
        p.matchMode = 'سند رد / ابطال‌شده';
      }
    }

    const evaluated = prepared.map(p => {
      const { h, mapInfo, buyLines, matchedDocs, rejectedDocs, matchMode } = p;
      const matchedNtswAmt = matchedDocs.reduce((acc, d) => acc + (Number.isFinite(d.docAmount) ? d.docAmount : 0), 0);
      const tradeItems = matchedDocs.flatMap(d => d.items);

      let status = 'missing';
      const missingLines = [];
      const coveredLines = [];

      if (!matchedDocs.length) {
        status = rejectedDocs.length ? 'rejected' : 'missing';
      } else if (!tradeItems.length) {
        if (good(h.amount) && matchedNtswAmt < h.amount - Math.max(tol, h.amount * 0.02)) {
          status = 'partial';
        } else {
          status = matchedDocs.some(d => d.statusKind === 'pending') ? 'pending' : 'complete';
        }
      } else {
        const consumedTrade = new Set();
        const tradeByTid = new Map();
        for (const ti of tradeItems) {
          if (!validTid(ti.tid)) continue;
          if (!tradeByTid.has(ti.tid)) tradeByTid.set(ti.tid, []);
          tradeByTid.get(ti.tid).push(ti);
        }

        const buyGroupsByTid = new Map();
        const buyNoTid = [];
        for (const ln of buyLines) {
          const meta = itemMap.get(ln.code);
          const tid = meta && validTid(meta.tid) ? meta.tid : '';
          const factor = meta && good(meta.factor) ? meta.factor : NaN;
          const enriched = { ...ln, tid, factor };
          if (tid) {
            if (!buyGroupsByTid.has(tid)) buyGroupsByTid.set(tid, []);
            buyGroupsByTid.get(tid).push(enriched);
          } else {
            buyNoTid.push(enriched);
          }
        }

        for (const [tid, grp] of buyGroupsByTid) {
          const tRows = (tradeByTid.get(tid) || []).filter(x => !consumedTrade.has(x));
          if (tRows.length) {
            for (const x of tRows) consumedTrade.add(x);
            const tQty = tRows.reduce((a, x) => a + (Number.isFinite(x.qty) ? x.qty : 0), 0);
            const tAmt = tRows.reduce((a, x) => a + (Number.isFinite(x.amount) ? x.amount : 0), 0);
            const tUnit = tRows[0].unit || '';
            const gAmt = grp.reduce((a, x) => a + x.amount, 0);
            const allHaveFac = grp.every(x => good(x.factor));
            const expQty = allHaveFac ? grp.reduce((a, x) => a + x.qty * x.factor, 0) : NaN;

            if (allHaveFac && tQty < expQty - 1e-3 && tQty < expQty * 0.995 && tAmt < gAmt - tol) {
              for (const ln of grp) {
                const lnExp = ln.qty * ln.factor;
                missingLines.push({
                  ...ln,
                  sentQty: grp.length === 1 ? tQty : NaN,
                  expectedQty: lnExp,
                  shortQty: grp.length === 1 ? Math.max(0, lnExp - tQty) : NaN,
                  ntswUnit: tUnit,
                  reason: `کسری مقدار ارسال‌شده (در سند: ${fmt(tQty)} ${tUnit} از ${fmt(expQty)})`
                });
              }
            } else {
              for (const ln of grp) coveredLines.push({ ...ln, ntswQty: tQty, ntswUnit: tUnit });
            }
          } else {
            for (const ln of grp) {
              const amtMatch = tradeItems.find(ti => !consumedTrade.has(ti) && nearAmount(ln.amount, ti.amount, tol));
              if (amtMatch) {
                consumedTrade.add(amtMatch);
                coveredLines.push({ ...ln, ntswQty: amtMatch.qty, ntswUnit: amtMatch.unit, note: 'تطبیق مبلغی' });
              } else {
                missingLines.push({
                  ...ln,
                  sentQty: 0,
                  expectedQty: good(ln.factor) ? ln.qty * ln.factor : ln.qty,
                  shortQty: good(ln.factor) ? ln.qty * ln.factor : ln.qty,
                  ntswUnit: ln.unitSub,
                  reason: 'این قلم در اسناد جامع تجارت ارسال نشده است'
                });
              }
            }
          }
        }

        const totalShortfall = good(h.amount) && matchedNtswAmt < h.amount - tol;
        for (const ln of buyNoTid) {
          let hit = tradeItems.find(ti => !consumedTrade.has(ti) && nearAmount(ln.amount, ti.amount, tol));
          if (!hit) {
            let best = null;
            let bestSc = 0;
            for (const ti of tradeItems) {
              if (consumedTrade.has(ti)) continue;
              const sc = nameOverlapScore(ln.name, ti.name);
              if (sc > bestSc) {
                bestSc = sc;
                best = ti;
              }
            }
            if (best && bestSc >= 2) hit = best;
          }
          if (hit) {
            consumedTrade.add(hit);
            coveredLines.push({ ...ln, ntswQty: hit.qty, ntswUnit: hit.unit });
          } else if (totalShortfall || !hasItemsBase) {
            if (totalShortfall) {
              missingLines.push({
                ...ln,
                sentQty: 0,
                expectedQty: ln.qty,
                shortQty: ln.qty,
                ntswUnit: ln.unitSub,
                reason: 'این قلم در اسناد جامع تجارت یافت نشد'
              });
            } else {
              coveredLines.push({ ...ln, ntswQty: NaN, ntswUnit: '', note: 'مبلغ کل فاکتور پوشش دارد' });
            }
          } else {
            missingLines.push({
              ...ln,
              sentQty: 0,
              expectedQty: ln.qty,
              shortQty: ln.qty,
              ntswUnit: ln.unitSub,
              reason: 'این قلم (فاقد شناسه پایه) در اسناد جامع تجارت یافت نشد'
            });
          }
        }

        if (missingLines.length > 0) {
          status = 'partial';
        } else if (good(h.amount) && matchedNtswAmt < h.amount - Math.max(tol, h.amount * 0.02)) {
          status = 'partial';
        } else {
          status = matchedDocs.some(d => d.statusKind === 'pending') ? 'pending' : 'complete';
        }
      }

      const missingAmount = status === 'missing' || status === 'rejected'
        ? (Number.isFinite(h.amount) ? h.amount : 0)
        : status === 'partial'
          ? (missingLines.length
            ? missingLines.reduce((a, x) => a + (Number.isFinite(x.amount) ? x.amount : 0), 0)
            : Math.max(0, (Number.isFinite(h.amount) ? h.amount : 0) - matchedNtswAmt))
          : 0;

      return {
        ...h,
        id: invKey(h.branch, h.invNo, h.supCode),
        nid: mapInfo.nid,
        nidSource: mapInfo.source,
        matchMode,
        matchedDocs,
        rejectedDocs,
        matchedNtswAmt,
        buyLines,
        missingLines,
        coveredLines,
        missingAmount,
        status
      };
    });

    const dates = evaluated.map(x => x.date).filter(Boolean).sort();
    analysis = {
      invoices: evaluated,
      kSuppliers,
      mapping,
      ntswSellers,
      statusCounts,
      totalNtswDocs: ntswDocs.length,
      hasItemsBase,
      dateMin: dates[0] || '',
      dateMax: dates[dates.length - 1] || ''
    };

    const actionSupCount = getSupplierStats().filter(s => !s.excluded && s.actionCount > 0).length;
    $('supBadge').textContent = fmtInt(actionSupCount);
    $('supBadge').hidden = false;
    $('invBadge').textContent = fmtInt(evaluated.length);
    $('invBadge').hidden = false;

    renderSuppliersTab();
    renderInvoicesTab();
    renderSettingsTab();
    return true;
  }

  function getFilteredInvoicesBase() {
    if (!analysis) return [];
    const br = $('branchFilter')?.value || '';
    const dFrom = norm($('dateFrom')?.value || '');
    const dTo = norm($('dateTo')?.value || '');
    return analysis.invoices.filter(inv =>
      (!br || inv.branch === br) &&
      (!dFrom || !inv.date || inv.date >= dFrom) &&
      (!dTo || !inv.date || inv.date <= dTo)
    );
  }

  function getSupplierStats() {
    if (!analysis) return [];
    const base = getFilteredInvoicesBase();
    const map = new Map();
    for (const inv of base) {
      if (!map.has(inv.supCode)) {
        map.set(inv.supCode, {
          code: inv.supCode,
          name: inv.supName,
          nid: inv.nid,
          excluded: !!excludedSuppliers[inv.supCode],
          total: 0,
          complete: 0,
          pending: 0,
          missing: 0,
          rejected: 0,
          partial: 0,
          missingLinesCount: 0,
          actionCount: 0,
          actionAmount: 0,
          invoices: []
        });
      }
      const s = map.get(inv.supCode);
      s.total++;
      s[inv.status]++;
      s.missingLinesCount += inv.missingLines.length;
      if (STATUS_META[inv.status].needsAction) {
        s.actionCount++;
        s.actionAmount += inv.missingAmount;
      }
      s.invoices.push(inv);
    }
    return [...map.values()].sort((a, b) =>
      Number(a.excluded) - Number(b.excluded) ||
      b.actionCount - a.actionCount ||
      b.actionAmount - a.actionAmount ||
      a.name.localeCompare(b.name, 'fa')
    );
  }

  function renderSuppliersTab() {
    if (!analysis) {
      $('supEmpty').hidden = false;
      $('supEmpty').innerHTML = 'برای مشاهده وضعیت ارسال اسناد شرکت‌ها، ابتدا در تب «بارگذاری فایل‌ها» فایل‌های خرید کارآمد و جامع تجارت را بارگذاری کنید.';
      $('supBody').hidden = true;
      $('btnPdfAll').disabled = true;
      $('btnExportSupCsv').disabled = true;
      return;
    }

    $('supEmpty').hidden = true;
    $('supBody').hidden = false;

    const sc = analysis.statusCounts;
    $('ntswStatusStrip').innerHTML = `
      <div><b>اسناد جامع تجارت بارگذاری‌شده:</b> ${fmtInt(analysis.totalNtswDocs)} سند ${!analysis.hasItemsBase ? '<span class="tag amber" style="margin-right:6px">بدون فایل اطلاعات پایه کالا (تطبیق اقلام مبلغی/نامی)</span>' : '<span class="tag green" style="margin-right:6px">تطبیق دقیق ردیف‌ها با اطلاعات پایه کالا فعال است</span>'}</div>
      <div class="strip-pills">
        <span class="tag green">تأییدشده: ${fmtInt(sc.approved)}</span>
        <span class="tag blue">در انتظار تأیید: ${fmtInt(sc.pending)}</span>
        <span class="tag red">ردشده: ${fmtInt(sc.rejected)}</span>
        <span class="tag red">ابطال‌شده: ${fmtInt(sc.canceled)}</span>
      </div>
    `;

    const stats = getSupplierStats();
    const activeStats = stats.filter(s => !s.excluded);
    const activeInvs = activeStats.flatMap(s => s.invoices);
    const cnt = st => activeInvs.filter(x => x.status === st).length;
    const sumAmt = st => activeInvs.filter(x => x.status === st).reduce((a, x) => a + x.missingAmount, 0);

    const kpis = [
      { key: '', label: 'کل فاکتورهای خرید', val: activeInvs.length, sub: `${fmtInt(activeStats.length)} تأمین‌کننده فعال`, accent: '#0f131a' },
      { key: 'missing', label: 'کل فاکتور ارسال‌نشده', val: cnt('missing'), sub: `${fmtInt(sumAmt('missing') / 1e7)} م‌تومان`, accent: '#cf1725' },
      { key: 'rejected', label: 'رد / ابطال بدون جایگزین', val: cnt('rejected'), sub: `${fmtInt(sumAmt('rejected') / 1e7)} م‌تومان`, accent: '#c0282f' },
      { key: 'partial', label: 'کسری ردیف / قلم', val: cnt('partial'), sub: `${fmtInt(activeInvs.reduce((a, x) => a + x.missingLines.length, 0))} قلم جاافتاده`, accent: '#a86207' },
      { key: 'pending', label: 'در انتظار تأیید ما', val: cnt('pending'), sub: 'ارسال شده توسط شرکت', accent: '#1b5e9a' },
      { key: 'complete', label: 'تکمیل و تأییدشده', val: cnt('complete'), sub: 'پوشش کامل در جامع تجارت', accent: '#0b8764' }
    ];

    $('kpis').innerHTML = kpis.map(k => `
      <div class="kpi" style="--accent:${k.accent}" data-kpi-st="${k.key}">
        <span>${k.label}</span>
        <strong class="num">${fmtInt(k.val)}</strong>
        <small>${k.sub}</small>
      </div>
    `).join('');

    $('kpis').querySelectorAll('.kpi').forEach(el => {
      el.addEventListener('click', () => {
        $('invSupFilter').value = '';
        $('invStatusFilter').value = el.dataset.kpiSt;
        switchTab('invoices');
      });
    });

    const q = norm($('supSearch').value);
    const onlyIssues = $('chkOnlyIssues').checked;
    const shown = activeStats.filter(s =>
      (!onlyIssues || s.actionCount > 0) &&
      (!q || norm(s.name + ' ' + s.code + ' ' + s.nid).includes(q))
    );

    const actionableSups = activeStats.filter(s => s.actionCount > 0);
    $('btnPdfAll').disabled = !actionableSups.length;
    $('btnExportSupCsv').disabled = !shown.length;
    $('supSummaryInfo').textContent = `نمایش ${fmtInt(shown.length)} شرکت (${fmtInt(actionableSups.length)} شرکت نیازمند پیگیری)`;

    if (!shown.length) {
      $('supplierTable').innerHTML = '<div class="empty-hero">شرکتی با این فیلتر پیدا نشد.</div>';
      return;
    }

    $('supplierTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>شرکت تأمین‌کننده</th>
            <th class="center">کل فاکتورها</th>
            <th class="center">تکمیل / در انتظار</th>
            <th class="center">فاکتور ارسال‌نشده</th>
            <th class="center">رد / ابطال‌شده</th>
            <th class="center">کسری ردیف</th>
            <th class="center">جمع ریالی پیگیری</th>
            <th class="center">اقدام</th>
          </tr>
        </thead>
        <tbody>
          ${shown.map(s => `
            <tr>
              <td>
                <b>${esc(s.name)}</b>
                <div class="muted small">کد: <span class="num">${esc(s.code)}</span>${s.nid ? ` · شناسه ملی: <span class="num">${esc(s.nid)}</span>` : ' · <span style="color:var(--amber)">بدون شناسه ملی</span>'}</div>
              </td>
              <td class="center"><b class="num">${fmtInt(s.total)}</b></td>
              <td class="center">
                <span class="tag green">${fmtInt(s.complete)}</span>
                ${s.pending ? `<span class="tag blue">${fmtInt(s.pending)} انتظار</span>` : ''}
              </td>
              <td class="center">${s.missing ? `<span class="tag red">${fmtInt(s.missing)}</span>` : '<span class="muted">۰</span>'}</td>
              <td class="center">${s.rejected ? `<span class="tag red">${fmtInt(s.rejected)}</span>` : '<span class="muted">۰</span>'}</td>
              <td class="center">${s.partial ? `<span class="tag amber">${fmtInt(s.partial)} (${fmtInt(s.missingLinesCount)} قلم)</span>` : '<span class="muted">۰</span>'}</td>
              <td class="center"><b class="num">${s.actionAmount ? fmtInt(s.actionAmount) : '۰'}</b></td>
              <td class="center">
                <div class="row-actions" style="justify-content:center">
                  ${s.actionCount > 0 ? `<button type="button" class="btn btn-primary sm" data-pdf-sup="${esc(s.code)}">صدور PDF</button>` : '<span class="tag green">تکمیل</span>'}
                  <button type="button" class="btn alt sm" data-view-sup="${esc(s.code)}">فاکتورها</button>
                </div>
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;

    $('supplierTable').querySelectorAll('button[data-pdf-sup]').forEach(b => {
      b.addEventListener('click', () => openPdfModal([b.dataset.pdfSup]));
    });
    $('supplierTable').querySelectorAll('button[data-view-sup]').forEach(b => {
      b.addEventListener('click', () => {
        $('invSupFilter').value = b.dataset.viewSup;
        $('invStatusFilter').value = '';
        switchTab('invoices');
      });
    });
  }

  function getFilteredInvoices() {
    const base = getFilteredInvoicesBase().filter(inv => !excludedSuppliers[inv.supCode]);
    const sup = $('invSupFilter').value;
    const st = $('invStatusFilter').value;
    const q = norm($('invSearch').value);
    return base.filter(inv =>
      (!sup || inv.supCode === sup) &&
      (!st || inv.status === st) &&
      (!q || norm([
        inv.supName, inv.supCode, inv.branch, inv.invNo, inv.supInv, inv.date, inv.desc,
        ...inv.matchedDocs.map(d => d.docNo + ' ' + d.invoice),
        ...inv.rejectedDocs.map(d => d.docNo + ' ' + d.invoice),
        ...inv.missingLines.map(l => l.code + ' ' + l.name)
      ].join(' ')).includes(q))
    );
  }

  function renderInvoicesTab() {
    if (!analysis) {
      $('invEmpty').hidden = false;
      $('invEmpty').innerHTML = 'ابتدا فایل‌های خرید کارآمد و جامع تجارت را بارگذاری کنید.';
      $('invBody').hidden = true;
      return;
    }
    $('invEmpty').hidden = true;
    $('invBody').hidden = false;

    const stats = getSupplierStats().filter(s => !s.excluded);
    const oldSup = $('invSupFilter').value;
    $('invSupFilter').innerHTML = '<option value="">همه شرکت‌ها</option>' +
      stats.map(s => `<option value="${esc(s.code)}">${esc(s.name)} (${fmtInt(s.actionCount)} پیگیری از ${fmtInt(s.total)})</option>`).join('');
    $('invSupFilter').value = oldSup;

    const oldSt = $('invStatusFilter').value;
    $('invStatusFilter').innerHTML = '<option value="">همه وضعیت‌ها</option>' +
      Object.entries(STATUS_META).map(([k, m]) => `<option value="${k}">${esc(m.label)}</option>`).join('');
    $('invStatusFilter').value = oldSt;

    const selectedSup = $('invSupFilter').value;
    const supStat = stats.find(s => s.code === selectedSup);
    $('btnPdfFiltered').hidden = !(supStat && supStat.actionCount > 0);

    const baseForPills = getFilteredInvoicesBase().filter(inv => !excludedSuppliers[inv.supCode] && (!selectedSup || inv.supCode === selectedSup));
    $('quickPills').innerHTML = [
      ['', 'همه', baseForPills.length],
      ...Object.entries(STATUS_META).map(([k, m]) => [k, m.label, baseForPills.filter(x => x.status === k).length]).filter(x => x[2] > 0)
    ].map(([k, l, c]) =>
      `<button type="button" class="pill-btn ${$('invStatusFilter').value === k ? 'on' : ''}" data-qst="${k}">${esc(l)} <b>${fmtInt(c)}</b></button>`
    ).join('');

    $('quickPills').querySelectorAll('button').forEach(b => {
      b.addEventListener('click', () => {
        $('invStatusFilter').value = b.dataset.qst;
        renderInvoicesTab();
      });
    });

    const list = getFilteredInvoices();
    $('invCountInfo').textContent = `نمایش ${fmtInt(list.length)} فاکتور`;

    if (!list.length) {
      $('invoiceTable').innerHTML = '<div class="empty-hero">فاکتوری با این فیلتر پیدا نشد.</div>';
      return;
    }

    const capped = list.slice(0, 300);
    $('invoiceTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>تأمین‌کننده</th>
            <th>شعبه / فاکتور کارآمد</th>
            <th>فاکتور تأمین‌کننده</th>
            <th>تاریخ</th>
            <th>مبلغ کارآمد (ریال)</th>
            <th>اسناد جامع تجارت</th>
            <th>وضعیت</th>
            <th class="center">جزئیات</th>
          </tr>
        </thead>
        <tbody>
          ${capped.map(inv => {
            const isOpen = openInvoices.has(inv.id);
            const meta = STATUS_META[inv.status];
            const docsText = inv.matchedDocs.length
              ? inv.matchedDocs.map(d => `<span class="tag ${d.statusKind === 'approved' ? 'green' : 'blue'}">${esc(d.docNo)} (${esc(NTSW_STATUS_LABEL[d.statusKind])})</span>`).join(' ')
              : inv.rejectedDocs.length
                ? inv.rejectedDocs.map(d => `<span class="tag red">${esc(d.docNo)} (${esc(d.statusRaw || NTSW_STATUS_LABEL[d.statusKind])})</span>`).join(' ')
                : '<span class="muted">ثبت نشده</span>';
            return `
              <tr>
                <td><b>${esc(inv.supName)}</b></td>
                <td>${esc(inv.branch)} / <b class="num">${esc(inv.invNo)}</b></td>
                <td><span class="num">${esc(inv.supInv || '—')}</span></td>
                <td><span class="num">${esc(inv.date)}</span></td>
                <td><span class="num">${fmtInt(inv.amount)}</span></td>
                <td>${docsText}</td>
                <td><span class="tag ${meta.tone}">${esc(meta.label)}</span>${inv.missingLines.length ? `<div class="muted small">${fmtInt(inv.missingLines.length)} قلم جاافتاده</div>` : ''}</td>
                <td class="center"><button type="button" class="btn alt sm" data-inv-toggle="${esc(inv.id)}">${isOpen ? 'بستن' : 'جزئیات'}</button></td>
              </tr>
              ${isOpen ? `<tr><td colspan="8" class="details-cell">${invoiceDetailHtml(inv)}</td></tr>` : ''}
            `;
          }).join('')}
        </tbody>
      </table>
      ${list.length > 300 ? `<div class="muted small" style="padding:10px 14px">برای سرعت نمایش، ۳۰۰ ردیف اول نشان داده شده است (از فیلتر شرکت یا جستجو استفاده کنید؛ خروجی PDF و CSV شامل کل ردیف‌ها است).</div>` : ''}
    `;

    $('invoiceTable').querySelectorAll('button[data-inv-toggle]').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.invToggle;
        if (openInvoices.has(id)) openInvoices.delete(id);
        else openInvoices.add(id);
        renderInvoicesTab();
      });
    });
  }

  function invoiceDetailHtml(inv) {
    const cards = `
      <div class="detail-grid">
        <div class="detail-card">
          <h4>اطلاعات فاکتور خرید کارآمد</h4>
          <div class="meta-kv">
            <div><small>شعبه و شماره فاکتور</small><b>${esc(inv.branch)} / ${esc(inv.invNo)}</b></div>
            <div><small>فاکتور تأمین‌کننده</small><b class="num">${esc(inv.supInv || '—')}</b></div>
            <div><small>تاریخ فاکتور</small><b class="num">${esc(inv.date)}</b></div>
            <div><small>مبلغ کارآمد (ریال)</small><b class="num">${fmtInt(inv.amount)}</b></div>
            <div style="grid-column:1/-1"><small>توضیحات</small><b>${esc(inv.desc || '—')}</b></div>
          </div>
        </div>
        <div class="detail-card">
          <h4>وضعیت در سامانه جامع تجارت</h4>
          <div class="meta-kv">
            <div><small>نحوه تطبیق</small><b>${esc(inv.matchMode || 'سند معتبری یافت نشد')}</b></div>
            <div><small>جمع مبلغ اسناد معتبر</small><b class="num">${inv.matchedDocs.length ? fmtInt(inv.matchedNtswAmt) + ' ریال' : '۰'}</b></div>
            <div style="grid-column:1/-1"><small>اسناد شناسایی‌شده</small><b>${
              inv.matchedDocs.length
                ? inv.matchedDocs.map(d => `${d.docNo} (${d.invoice || '—'} — ${d.statusRaw || NTSW_STATUS_LABEL[d.statusKind]})`).join(' | ')
                : inv.rejectedDocs.length
                  ? inv.rejectedDocs.map(d => `${d.docNo} (${d.invoice || '—'} — ${d.statusRaw || NTSW_STATUS_LABEL[d.statusKind]})`).join(' | ')
                  : 'هیچ سندی در خروجی جامع تجارت برای این فاکتور ثبت نشده است.'
            }</b></div>
          </div>
        </div>
      </div>
    `;

    let linesHtml = '';
    if (inv.missingLines.length) {
      linesHtml += `
        <h4 style="margin:8px 0 6px;color:var(--bad)">اقلام ارسال‌نشده یا دارای کسری (${fmtInt(inv.missingLines.length)} قلم)</h4>
        <div class="scroll">
          <table>
            <thead><tr><th>کد کالا</th><th>نام کالا</th><th>شناسه تجارت</th><th>تعداد در کارآمد</th><th>مقدار ارسال‌شده</th><th>مبلغ ردیف (ریال)</th><th>علت</th></tr></thead>
            <tbody>
              ${inv.missingLines.map(l => `
                <tr>
                  <td><b class="num">${esc(l.code)}</b></td>
                  <td>${esc(l.name)}</td>
                  <td><span class="num">${esc(l.tid || '—')}</span></td>
                  <td><span class="num">${fmt(l.qty)}</span> ${esc(l.unitSub)}</td>
                  <td><span class="num">${Number.isFinite(l.sentQty) ? fmt(l.sentQty) : '—'}</span></td>
                  <td><span class="num">${fmtInt(l.amount)}</span></td>
                  <td><span class="tag red">${esc(l.reason)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } else if (inv.status === 'missing' || inv.status === 'rejected') {
      linesHtml += inv.buyLines.length ? `
        <h4 style="margin:8px 0 6px">ریز اقلام این فاکتور (${fmtInt(inv.buyLines.length)} قلم)</h4>
        <div class="scroll">
          <table>
            <thead><tr><th>کد کالا</th><th>نام کالا</th><th>تعداد کارتن</th><th>مجموع تعداد</th><th>مبلغ (ریال)</th></tr></thead>
            <tbody>
              ${inv.buyLines.map(l => `
                <tr>
                  <td><b class="num">${esc(l.code)}</b></td>
                  <td>${esc(l.name)}</td>
                  <td><span class="num">${fmt(l.carton)}</span> ${esc(l.unitMain)}</td>
                  <td><span class="num">${fmt(l.qty)}</span> ${esc(l.unitSub)}</td>
                  <td><span class="num">${fmtInt(l.amount)}</span></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : '';
    }

    return cards + linesHtml;
  }

  function renderSettingsTab() {
    if (!analysis) {
      $('settingsTable').innerHTML = '<div class="empty-hero">پس از بارگذاری فایل‌ها، فهرست شرکت‌های تأمین‌کننده اینجا قابل مدیریت خواهد بود.</div>';
      return;
    }

    const q = norm($('setSearch').value);
    const ntswList = [...analysis.ntswSellers.values()];
    const entries = [...analysis.kSuppliers.entries()]
      .filter(([code, name]) => !q || norm(code + ' ' + name + ' ' + (analysis.mapping.get(code)?.nid || '')).includes(q));

    $('settingsTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>کد کارآمد</th>
            <th>نام تأمین‌کننده در کارآمد</th>
            <th>شناسه ملی متصل‌شده</th>
            <th>منبع تطبیق</th>
            <th>انتخاب از فروشندگان جامع تجارت</th>
            <th class="center">غیرمشمول جامع تجارت</th>
          </tr>
        </thead>
        <tbody>
          ${entries.map(([code, name]) => {
            const m = analysis.mapping.get(code) || { nid: '', source: '' };
            const ex = !!excludedSuppliers[code];
            return `
              <tr>
                <td><b class="num">${esc(code)}</b></td>
                <td><b>${esc(name)}</b></td>
                <td><input type="text" dir="ltr" style="width:140px" value="${esc(supplierOverrides[code] ?? m.nid)}" placeholder="شناسه ملی" data-set-nid="${esc(code)}"></td>
                <td><span class="tag ${m.nid ? 'green' : 'amber'}">${esc(m.source || 'تطبیق‌نشده')}</span></td>
                <td>
                  <select data-pick-ntsw="${esc(code)}" style="max-width:240px">
                    <option value="">— انتخاب فروشنده —</option>
                    ${ntswList.map(ns => `<option value="${esc(ns.id)}" ${m.nid === ns.id ? 'selected' : ''}>${esc(ns.name)} (${esc(ns.id)})</option>`).join('')}
                  </select>
                </td>
                <td class="center">
                  <input type="checkbox" data-ex-sup="${esc(code)}" ${ex ? 'checked' : ''} style="width:16px;height:16px;accent-color:var(--red)">
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    $('settingsTable').querySelectorAll('input[data-set-nid]').forEach(inp => {
      inp.addEventListener('change', () => {
        const code = inp.dataset.setNid;
        const v = norm(inp.value);
        if (v) supplierOverrides[code] = v;
        else delete supplierOverrides[code];
        analyze();
      });
    });

    $('settingsTable').querySelectorAll('select[data-pick-ntsw]').forEach(sel => {
      sel.addEventListener('change', () => {
        const code = sel.dataset.pickNtsw;
        if (sel.value) supplierOverrides[code] = sel.value;
        else delete supplierOverrides[code];
        analyze();
      });
    });

    $('settingsTable').querySelectorAll('input[data-ex-sup]').forEach(chk => {
      chk.addEventListener('change', () => {
        const code = chk.dataset.exSup;
        if (chk.checked) excludedSuppliers[code] = true;
        else delete excludedSuppliers[code];
        saveState();
        renderSuppliersTab();
        renderInvoicesTab();
      });
    });
  }

  function buildSupplierLetterHtml(stat, opts) {
    const missingInvs = stat.invoices
      .filter(inv => inv.status === 'missing' || (opts.includeRejected && inv.status === 'rejected'))
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.invNo.localeCompare(b.invNo, 'fa'));

    const partialInvs = stat.invoices
      .filter(inv => inv.status === 'partial')
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.invNo.localeCompare(b.invNo, 'fa'));

    const allDates = stat.invoices.map(x => x.date).filter(Boolean).sort();
    const rangeFrom = norm($('dateFrom').value) || allDates[0] || analysis.dateMin || '—';
    const rangeTo = norm($('dateTo').value) || allDates[allDates.length - 1] || analysis.dateMax || '—';
    const rangeHtml = `از <span class="num">${esc(rangeFrom)}</span> تا <span class="num">${esc(rangeTo)}</span>`;
    const bodyRangeHtml = `از تاریخ <span class="num">${esc(rangeFrom)}</span> تا <span class="num">${esc(rangeTo)}</span>`;

    const isPaper = opts.mode === 'letterhead-a4' || opts.mode === 'letterhead-a5';
    const isA5 = opts.mode === 'letterhead-a5';
    const hasMissing = missingInvs.length > 0;
    const hasPartial = partialInvs.length > 0;
    const hasRejected = missingInvs.some(inv => inv.status === 'rejected');
    const bothSections = hasMissing && hasPartial;

    const totalMissingFullAmt = missingInvs.reduce((a, x) => a + (Number.isFinite(x.amount) ? x.amount : 0), 0);
    const partialItemsFlat = partialInvs.flatMap(inv =>
      inv.missingLines.length
        ? inv.missingLines.map(ln => ({ inv, ln }))
        : [{ inv, ln: null }]
    );
    const totalPartialAmt = partialInvs.reduce((a, x) => a + x.missingAmount, 0);
    const grandActionAmt = totalMissingFullAmt + totalPartialAmt;

    let missingSection = '';
    if (hasMissing) {
      const missingHeading = hasRejected
        ? 'فاکتورهای ارسال‌نشده، ردشده یا ابطال‌شده در سامانه جامع تجارت'
        : 'فاکتورهای ارسال‌نشده در سامانه جامع تجارت';
      missingSection = `
        <div class="pl-sec-title">
          <span>${bothSections ? `بخش اول: ${missingHeading}` : `فهرست ${missingHeading}`}</span>
          <span><span class="num">${fmtInt(missingInvs.length)}</span> فاکتور</span>
        </div>
        <table class="pl-table">
          <thead>
            <tr>
              <th class="tc" style="width:5%">ردیف</th>
              <th style="width:9%">شعبه</th>
              <th class="tc" style="width:12%">تاریخ خرید</th>
              <th class="tc" style="width:15%">فاکتور تأمین‌کننده</th>
              <th class="tc" style="width:10%">فاکتور کارآمد</th>
              <th class="tc" style="width:18%">مبلغ فاکتور (ریال)</th>
              <th style="width:31%">وضعیت در جامع تجارت</th>
            </tr>
          </thead>
          <tbody>
            ${missingInvs.map((inv, idx) => {
              const statusDesc = inv.status === 'rejected'
                ? `رد یا ابطال‌شده بدون سند جایگزین (${inv.rejectedDocs.map(d => d.docNo + ' — ' + (d.statusRaw || NTSW_STATUS_LABEL[d.statusKind])).join('، ')})`
                : 'فاقد سند در سامانه جامع تجارت';
              const subItems = opts.includeItems && inv.buyLines.length
                ? `<div class="pl-subitems">${inv.buyLines.map(l => `• ${esc(l.name)} (<span class="num">${fmt(l.qty)}</span> ${esc(l.unitSub)} — <span class="num">${fmtInt(l.amount)}</span> ریال)`).join('<br>')}</div>`
                : '';
              return `
                <tr>
                  <td class="tc"><span class="num">${fmtInt(idx + 1)}</span></td>
                  <td>${esc(inv.branch)}</td>
                  <td class="tc"><span class="num">${esc(inv.date)}</span></td>
                  <td class="tc"><b><span class="num">${esc(inv.supInv || '—')}</span></b></td>
                  <td class="tc"><span class="num">${esc(inv.invNo)}</span></td>
                  <td class="tc"><b><span class="num">${fmtInt(inv.amount)}</span></b></td>
                  <td>${esc(statusDesc)}${subItems}</td>
                </tr>
              `;
            }).join('')}
            <tr class="pl-total">
              <td colspan="5">جمع فاکتورهای ارسال‌نشده</td>
              <td class="tc"><span class="num">${fmtInt(totalMissingFullAmt)}</span></td>
              <td><span class="num">${fmtInt(missingInvs.length)}</span> فاکتور</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    let partialSection = '';
    if (hasPartial) {
      const partialHeading = 'اقلام جاافتاده در فاکتورهای ارسال‌شده به سامانه جامع تجارت';
      partialSection = `
        <div class="pl-sec-title">
          <span>${bothSections ? `بخش دوم: ${partialHeading}` : `فهرست ${partialHeading}`}</span>
          <span><span class="num">${fmtInt(partialInvs.length)}</span> فاکتور (<span class="num">${fmtInt(partialItemsFlat.length)}</span> قلم)</span>
        </div>
        <table class="pl-table">
          <thead>
            <tr>
              <th class="tc" style="width:5%">ردیف</th>
              <th class="tc" style="width:12%">فاکتور تأمین‌کننده</th>
              <th class="tc" style="width:11%">تاریخ</th>
              <th style="width:26%">شرح کالا و شناسه جامع تجارت</th>
              <th class="tc" style="width:10%">تعداد فاکتور</th>
              <th class="tc" style="width:14%">مبلغ قلم (ریال)</th>
              <th style="width:22%">مغایرت و اسناد فعلی</th>
            </tr>
          </thead>
          <tbody>
            ${partialItemsFlat.map(({ inv, ln }, idx) => {
              const docNos = inv.matchedDocs.map(d => d.docNo).join('، ');
              if (!ln) {
                return `
                  <tr>
                    <td class="tc"><span class="num">${fmtInt(idx + 1)}</span></td>
                    <td class="tc"><b><span class="num">${esc(inv.supInv || inv.invNo)}</span></b><div style="font-size:9.5px;color:#525b6a">${esc(inv.branch)}</div></td>
                    <td class="tc"><span class="num">${esc(inv.date)}</span></td>
                    <td>کسری مبلغ سند نسبت به فاکتور خرید (اسناد: <span class="num">${esc(docNos)}</span>)</td>
                    <td class="tc">—</td>
                    <td class="tc"><b><span class="num">${fmtInt(inv.missingAmount)}</span></b></td>
                    <td>ثبت‌شده: <span class="num">${fmtInt(inv.matchedNtswAmt)}</span> از <span class="num">${fmtInt(inv.amount)}</span> ریال</td>
                  </tr>
                `;
              }
              return `
                <tr>
                  <td class="tc"><span class="num">${fmtInt(idx + 1)}</span></td>
                  <td class="tc"><b><span class="num">${esc(inv.supInv || inv.invNo)}</span></b><div style="font-size:9.5px;color:#525b6a">${esc(inv.branch)} / <span class="num">${esc(inv.invNo)}</span></div></td>
                  <td class="tc"><span class="num">${esc(inv.date)}</span></td>
                  <td><b>${esc(ln.name)}</b>${ln.tid ? `<div style="font-size:9.5px;color:#525b6a">شناسه: <span class="num">${esc(ln.tid)}</span></div>` : ''}</td>
                  <td class="tc"><span class="num">${fmt(ln.qty)}</span> ${esc(ln.unitSub)}</td>
                  <td class="tc"><b><span class="num">${fmtInt(ln.amount)}</span></b></td>
                  <td>${esc(ln.reason)}<div style="font-size:9.5px;color:#525b6a">اسناد فعلی: <span class="num">${esc(docNos)}</span></div></td>
                </tr>
              `;
            }).join('')}
            <tr class="pl-total">
              <td colspan="5">جمع ریالی اقلام جاافتاده و کسری</td>
              <td class="tc"><span class="num">${fmtInt(totalPartialAmt)}</span></td>
              <td><span class="num">${fmtInt(partialItemsFlat.length)}</span> قلم</td>
            </tr>
          </tbody>
        </table>
      `;
    }

    if (!missingSection && !partialSection) return '';

    const subjectText = bothSections
      ? 'درخواست ثبت و ارسال فاکتورها و اقلام جامانده در سامانه جامع تجارت'
      : hasMissing
        ? 'درخواست ثبت و ارسال فاکتورهای جامانده در سامانه جامع تجارت'
        : 'درخواست تکمیل و ارسال اقلام جامانده در سامانه جامع تجارت';

    const scopeClause = bothSections
      ? (hasRejected
          ? 'فهرست فاکتورها و اقلامی که تا این تاریخ سند معتبر آن‌ها برای این شرکت ارسال نشده، به‌صورت ناقص ثبت شده یا به علت رد و ابطال نیازمند ارسال مجدد است'
          : 'فهرست فاکتورها و اقلامی که تا این تاریخ سند معتبر آن‌ها برای این شرکت ارسال نشده یا به‌صورت ناقص ثبت شده است')
      : hasMissing
        ? (hasRejected
            ? 'فهرست فاکتورهایی که تا این تاریخ سند معتبر آن‌ها برای این شرکت ارسال نشده یا به علت رد و ابطال نیازمند ارسال مجدد است'
            : 'فهرست فاکتورهایی که تا این تاریخ سند آن‌ها برای این شرکت ارسال نشده است')
        : 'فهرست اقلامی که در اسناد ارسال‌شده برای این شرکت به‌صورت ناقص ثبت شده یا از قلم افتاده‌اند';
    const tableWord = bothSections ? 'جداول' : 'جدول';

    const signerParts = (opts.signer || '').split(/[—\-|]/).map(x => x.trim()).filter(Boolean);
    const signerLine1 = signerParts.length ? `با تشکر — ${signerParts[0]}` : 'با تشکر';
    const signerLine2 = signerParts.slice(1).join(' — ');

    const paperStyle = isPaper
      ? `style="--lh-top:${opts.marginTop}mm;--lh-bottom:${opts.marginBottom}mm;--lh-right:${isA5 ? 16 : 22}mm;--lh-left:${isA5 ? 14 : 20}mm"`
      : '';
    const articleCls = `pdf-letter ${isPaper ? 'mode-paper' : ''} ${isA5 ? 'mode-a5' : ''}`.trim();

    const guideTop = isPaper
      ? `<div class="lh-guide-top"><span class="lh-guide-badge">فضای سربرگ چاپی کاغذ (${fmtInt(opts.marginTop)} میلی‌متر — در چاپ خالی می‌ماند)</span><span>تاریخ / شماره / پیوست روی سربرگ</span></div>`
      : '';
    const guideBottom = isPaper
      ? `<div class="lh-guide-bottom"><span class="lh-guide-badge">فضای آدرس و تلفن پایین کاغذ (${fmtInt(opts.marginBottom)} میلی‌متر — در چاپ خالی می‌ماند)</span><span>سربرگ رسمی تأمین کالا باختر</span></div>`
      : '';

    const digitalHeader = !isPaper ? `
      <div class="pl-header">
        <div class="pl-brand">
          <img src="/assets/img/logo-192.webp" alt="لوگوی تأمین کالا باختر">
          <div>
            <strong>شرکت تأمین کالا باختر</strong>
            <span>شناسه ملی: <span class="num">۱۴۰۰۵۷۳۶۸۰۲</span> &nbsp;|&nbsp; شماره ثبت: <span class="num">۲۸۹۵۸۱</span></span>
          </div>
        </div>
        <div class="pl-meta">
          <div>تاریخ نامه: <b><span class="num">${esc(todayJalali())}</span></b></div>
          ${opts.letterNo ? `<div>شماره نامه: <b><span class="num">${esc(opts.letterNo)}</span></b></div>` : ''}
          <div>بازه بررسی: <b>${rangeHtml}</b></div>
        </div>
      </div>
    ` : '';

    const recipientBlock = isPaper
      ? `
        <div class="pl-to">مدیریت محترم ${esc(stat.name)}</div>
      `
      : `
        <div class="pl-subject">
          <div><strong>مخاطب:</strong> مدیریت محترم <b>${esc(stat.name)}</b></div>
          <div><strong>موضوع:</strong> ${subjectText}</div>
        </div>
      `;

    const bottomBlock = isPaper
      ? `
        <div class="pl-sign-wrap">
          <div class="pl-sign">
            <strong>${esc(signerLine1)}</strong>
            ${signerLine2 ? `<span>${esc(signerLine2)}</span>` : ''}
          </div>
        </div>
      `
      : `
        <div class="pl-footer">
          <div>
            <div><b>دفتر مرکزی تبریز:</b> جاده آذرشهر، شهرک صنعتی غرب تبریز | تلفن: <span class="num">۰۴۱-۳۲۴۵۹۰۷۱</span></div>
            <div><b>شعبه اردبیل:</b> شهرک صنعتی شماره ۱ اردبیل | تلفن: <span class="num">۰۴۵-۳۳۶۴۴۰۰۸</span></div>
          </div>
          <div class="pl-sign">
            <strong>${esc(signerLine1)}</strong>
            ${signerLine2 ? `<span>${esc(signerLine2)}</span>` : '<span>شرکت تأمین کالا باختر</span>'}
          </div>
        </div>
      `;

    return `
      <article class="${articleCls}" ${paperStyle}>
        ${guideTop}
        ${digitalHeader}
        ${recipientBlock}

        <div class="pl-body">
          <p class="pl-salute">با سلام و احترام،</p>
          <p>به استحضار می‌رساند پیرو تطبیق فاکتورهای خرید شرکت تأمین کالا باختر ${bodyRangeHtml} با اسناد ثبت‌شده در سامانه جامع تجارت، ${scopeClause}، به شرح ${tableWord} زیر تقدیم می‌گردد.</p>
          <p>عدم بارگذاری کامل این اسناد موجب نمایش موجودی صفر در سامانه، بروز خطای «عدم موجودی» و ایجاد اختلال در ثبت و تأیید فاکتورهای فروش این شرکت می‌شود.</p>
          <p>لذا خواهشمند است دستور فرمایید در اسرع وقت نسبت به ثبت و ارسال اسناد مذکور در سامانه جامع تجارت اقدام لازم صورت پذیرد.</p>
        </div>

        <div class="pl-kpis">
          <div class="pl-kpi bad"><small>فاکتور ارسال‌نشده یا ابطال‌شده</small><b><span class="num">${fmtInt(missingInvs.length)}</span></b></div>
          <div class="pl-kpi bad"><small>فاکتور دارای کسری ردیف</small><b><span class="num">${fmtInt(partialInvs.length)}</span></b></div>
          <div class="pl-kpi"><small>اقلام جاافتاده</small><b><span class="num">${fmtInt(partialItemsFlat.length)}</span></b></div>
          <div class="pl-kpi bad"><small>جمع ریالی پیگیری</small><b><span class="num">${fmtInt(grandActionAmt)}</span> ریال</b></div>
        </div>

        ${missingSection}
        ${partialSection}

        ${opts.note ? `<div class="pl-note"><b>توضیح تکمیلی:</b> ${esc(opts.note)}</div>` : ''}

        ${bottomBlock}
        ${guideBottom}
      </article>
    `;
  }

  function applyDynamicPageCss(opts) {
    let st = document.getElementById('dynamicPageStyle');
    if (!st) {
      st = document.createElement('style');
      st.id = 'dynamicPageStyle';
      document.head.appendChild(st);
    }
    if (opts.mode === 'letterhead-a4') {
      st.textContent = `@page { size: A4 portrait; margin: ${opts.marginTop}mm 22mm ${opts.marginBottom}mm 20mm; }`;
    } else if (opts.mode === 'letterhead-a5') {
      st.textContent = `@page { size: A5 portrait; margin: ${opts.marginTop}mm 16mm ${opts.marginBottom}mm 14mm; }`;
    } else {
      st.textContent = `@page { size: A4 portrait; margin: 11mm 12mm; }`;
    }
  }

  function renderPdfPreview() {
    if (!analysis || !pdfTargetCodes.length) return;
    const statsMap = new Map(getSupplierStats().map(s => [s.code, s]));
    const mode = $('optPdfMode').value || 'letterhead-a4';
    const isPaper = mode !== 'digital-a4';
    $('letterheadCalib').hidden = !isPaper;
    $('optPdfLetterNo').hidden = isPaper;

    const opts = {
      mode,
      marginTop: Math.max(15, Math.min(95, Number($('optMarginTop').value) || 56)),
      marginBottom: Math.max(12, Math.min(75, Number($('optMarginBottom').value) || 34)),
      includeItems: $('optPdfIncludeItems').checked,
      includeRejected: $('optPdfIncludeRejected').checked,
      letterNo: norm($('optPdfLetterNo').value),
      signer: $('optPdfSigner').value.trim(),
      note: $('optPdfNote').value.trim()
    };

    pdfPrefs = { mode: opts.mode, marginTop: opts.marginTop, marginBottom: opts.marginBottom, signer: opts.signer };
    saveState();
    applyDynamicPageCss(opts);

    const html = pdfTargetCodes
      .map(code => statsMap.get(code))
      .filter(Boolean)
      .map(st => buildSupplierLetterHtml(st, opts))
      .filter(Boolean)
      .join('');

    $('pdfPreviewHost').innerHTML = html || '<div class="panel empty-hero">موردی برای درج در نامه PDF با گزینه‌های فعلی وجود ندارد.</div>';
    $('pdfPrintRoot').innerHTML = html;
  }

  function openPdfModal(codes) {
    if (!analysis || !codes.length) return;
    pdfTargetCodes = codes;
    const statsMap = new Map(getSupplierStats().map(s => [s.code, s]));
    if (codes.length === 1) {
      const st = statsMap.get(codes[0]);
      $('pdfModalTitle').textContent = `نامه PDF پیگیری — ${st ? st.name : codes[0]}`;
      $('pdfModalSub').textContent = 'در حالت «سربرگ کاغذی»، هنگام چاپ حاشیه بالا و پایین دقیقاً برای سربرگ رسمی شرکت خالی می‌ماند (در تنظیمات چاپ مرورگر، گزینه Headers and footers خاموش و Margins روی Default باشد).';
    } else {
      $('pdfModalTitle').textContent = `نامه‌های PDF پیگیری — ${fmtInt(codes.length)} شرکت`;
      $('pdfModalSub').textContent = 'نامه هر شرکت به‌طور خودکار در صفحه جدید چاپ می‌شود.';
    }
    renderPdfPreview();
    $('pdfModal').hidden = false;
  }

  function printPdfLetters() {
    if (!$('pdfPrintRoot').innerHTML.trim()) {
      showToast('محتوایی برای چاپ وجود ندارد.');
      return;
    }
    const prevTitle = document.title;
    if (pdfTargetCodes.length === 1) {
      const st = getSupplierStats().find(s => s.code === pdfTargetCodes[0]);
      if (st) document.title = `پیگیری جامع تجارت - ${st.name}`;
    } else {
      document.title = `پیگیری جامع تجارت - همه شرکت‌ها`;
    }
    window.print();
    setTimeout(() => { document.title = prevTitle; }, 600);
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
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  }

  function exportSuppliersCsv() {
    const stats = getSupplierStats().filter(s => !s.excluded);
    const rows = [
      ['کد کارآمد', 'نام شرکت', 'شناسه ملی', 'کل فاکتورها', 'تکمیل و تأییدشده', 'در انتظار تأیید', 'کل فاکتور ارسال‌نشده', 'رد/ابطال بدون جایگزین', 'کسری ردیف', 'تعداد اقلام جاافتاده', 'مبلغ پیگیری (ریال)'],
      ...stats.map(s => [s.code, s.name, s.nid, s.total, s.complete, s.pending, s.missing, s.rejected, s.partial, s.missingLinesCount, Math.round(s.actionAmount)])
    ];
    downloadCsv(rows, 'ntsw-followup-suppliers.csv');
  }

  function exportInvoicesCsv() {
    const list = getFilteredInvoices();
    const rows = [
      ['کد شرکت', 'نام شرکت', 'شعبه', 'شماره فاکتور کارآمد', 'فاکتور تأمین‌کننده', 'تاریخ', 'مبلغ کارآمد', 'اسناد جامع تجارت', 'وضعیت', 'تعداد قلم جاافتاده', 'مبلغ پیگیری', 'جزئیات اقلام جاافتاده'],
      ...list.map(inv => [
        inv.supCode, inv.supName, inv.branch, inv.invNo, inv.supInv, inv.date,
        Math.round(inv.amount || 0),
        (inv.matchedDocs.length ? inv.matchedDocs : inv.rejectedDocs).map(d => `${d.docNo}(${d.statusRaw || NTSW_STATUS_LABEL[d.statusKind]})`).join(' | '),
        STATUS_META[inv.status].label,
        inv.missingLines.length,
        Math.round(inv.missingAmount || 0),
        inv.missingLines.map(l => `${l.code} ${l.name} (${l.qty} ${l.unitSub})`).join(' ; ')
      ])
    ];
    downloadCsv(rows, 'ntsw-followup-invoices.csv');
  }

  $('nav').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (b) switchTab(b.dataset.tab);
  });

  $('multiInput').addEventListener('change', e => {
    ingestFiles(e.target.files);
    e.target.value = '';
  });

  const dz = $('dropzone');
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add('drag'); }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove('drag'); }));
  dz.addEventListener('drop', e => { if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files); });

  $('btnRun').addEventListener('click', () => {
    if (analyze()) switchTab('suppliers');
  });

  $('btnClear').addEventListener('click', () => {
    if (!Object.keys(data).length) return;
    if (!confirm('فایل‌های بارگذاری‌شده پاک شوند؟')) return;
    data = {};
    fileNames = {};
    logs = [];
    openInvoices.clear();
    refreshUploads();
    analyze();
  });

  $('btnClearLog').addEventListener('click', () => {
    logs = [];
    refreshUploads();
  });

  ['supSearch', 'branchFilter', 'dateFrom', 'dateTo', 'chkOnlyIssues'].forEach(id => {
    $(id).addEventListener(id === 'supSearch' || id === 'dateFrom' || id === 'dateTo' ? 'input' : 'change', () => {
      if (analysis) {
        renderSuppliersTab();
        renderInvoicesTab();
      }
    });
  });

  ['invSupFilter', 'invStatusFilter', 'invSearch'].forEach(id => {
    $(id).addEventListener(id === 'invSearch' ? 'input' : 'change', () => {
      if (analysis) renderInvoicesTab();
    });
  });

  $('setSearch').addEventListener('input', () => { if (analysis) renderSettingsTab(); });
  $('tolAmount').addEventListener('change', () => {
    tolAmount = Math.max(0, Number($('tolAmount').value) || 0);
    saveState();
    if (analysis) analyze();
  });

  $('btnSaveSettings').addEventListener('click', () => {
    tolAmount = Math.max(0, Number($('tolAmount').value) || 0);
    saveState();
    showToast('تنظیمات و نگاشت شرکت‌ها ذخیره شد.');
  });

  $('btnResetSettings').addEventListener('click', () => {
    supplierOverrides = {};
    excludedSuppliers = {};
    tolAmount = 10000;
    $('tolAmount').value = '10000';
    saveState();
    analyze();
    showToast('تنظیمات به حالت پیش‌فرض بازگشت.');
  });

  $('btnPdfAll').addEventListener('click', () => {
    const codes = getSupplierStats().filter(s => !s.excluded && s.actionCount > 0).map(s => s.code);
    if (codes.length) openPdfModal(codes);
  });

  $('btnPdfFiltered').addEventListener('click', () => {
    const sup = $('invSupFilter').value;
    if (sup) openPdfModal([sup]);
  });

  $('btnExportSupCsv').addEventListener('click', exportSuppliersCsv);
  $('btnExportInvCsv').addEventListener('click', exportInvoicesCsv);

  $('btnClosePdf').addEventListener('click', () => { $('pdfModal').hidden = true; });
  $('pdfModal').addEventListener('click', e => { if (e.target === $('pdfModal')) $('pdfModal').hidden = true; });
  $('optPdfMode').addEventListener('change', () => {
    const m = $('optPdfMode').value;
    if (m === 'letterhead-a4') {
      $('optMarginTop').value = '56';
      $('optMarginBottom').value = '34';
    } else if (m === 'letterhead-a5') {
      $('optMarginTop').value = '42';
      $('optMarginBottom').value = '26';
    }
    renderPdfPreview();
  });
  ['optPdfIncludeItems', 'optPdfIncludeRejected', 'optMarginTop', 'optMarginBottom', 'optPdfLetterNo', 'optPdfSigner', 'optPdfNote'].forEach(id => {
    $(id).addEventListener(id.startsWith('optPdfInclude') ? 'change' : 'input', renderPdfPreview);
  });
  $('btnDoPrint').addEventListener('click', printPdfLetters);

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('pdfModal').hidden) $('pdfModal').hidden = true;
  });

  loadState();
  refreshUploads();
  analyze();
})();
