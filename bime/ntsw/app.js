(function () {
  'use strict';

  const SCHEMAS = {
    trade: ['شماره سند', 'شماره صورتحساب', 'تاریخ سند', 'فروشنده', 'مقصد', 'شرح سند', 'وضعیت', 'شناسه کالا', 'شرح کالا', 'واحداندازه گیری', 'تعداد / مقدار کالا', 'مبلغ نهایی'],
    docs: ['شماره سند', 'شماره صورتحساب', 'تاریخ سند', 'فروشنده', 'وضعیت', 'مبلغ کل'],
    items: ['کد', 'نام', 'تامین کننده', 'واحد کل', 'واحد جز', 'مبنا', 'وزن', 'سامانه جامع تجارت', 'ضریب'],
    suppliers: ['کد', 'نام', 'شناسه ملی'],
    headers: ['نوع', 'شعبه', 'شماره فاکتور', 'فاکتور تامین کننده', 'تاریخ', 'کد تامین کننده', 'نام تامین کننده', 'مبلغ کل', 'توضیحات', 'تاریخ سند', 'شناسه', 'شماره سند'],
    buy: ['نوع فاکتور', 'سال مالی', 'تاریخ فاکتور', 'شماره فاکتور', 'نام شعبه', 'کد تامین کننده', 'نام تامین کننده', 'کد کالا', 'نام کالا', 'مبنا', 'واحد کل کالا', 'واحد جز کالا', 'تعداد کارتن', 'تعداد جز', 'مجموع تعداد', 'قابل پرداخت']
  };

  const FILE_META = [
    { key: 'trade', title: 'جامع تجارت — تفکیک کالا', desc: 'خروجی ریز اقلام اسناد از سامانه جامع تجارت', required: true },
    { key: 'items', title: 'اطلاعات پایه کالا', desc: 'خروجی کالاهای کارآمد شامل ستون‌های شناسه تجارت و ضریب', required: true },
    { key: 'suppliers', title: 'اطلاعات تأمین‌کنندگان', desc: 'فهرست تأمین‌کنندگان کارآمد و شناسه ملی آن‌ها', required: true },
    { key: 'headers', title: 'فاکتور خرید کارآمد', desc: 'سربرگ فاکتورهای خرید به تفکیک شعبه و وضعیت سند', required: true },
    { key: 'buy', title: 'گزارش تجمیعی خرید', desc: 'ریز اقلام و تعداد خریدهای ثبت‌شده در کارآمد', required: true },
    { key: 'docs', title: 'جامع تجارت — تفکیک سند', desc: 'اختیاری؛ برای کنترل جمع مبلغ اسناد تجارت', required: false }
  ];

  const REQUIRED = ['trade', 'items', 'suppliers', 'headers', 'buy'];
  const SEEDS = {
    '14007334673': ['402007', '402011'],
    '10100373846': ['401024'],
    '10101699066': ['402009'],
    '10861985899': ['401005'],
    '10570016773': ['401057']
  };
  const NAME_STOP = new Set([
    'شرکت', 'تولیدی', 'صنایع', 'غذایی', 'پخش', 'بین', 'المللی', 'بینالمللی',
    'توسعه', 'سهامی', 'خاص', 'عام', 'منطقه', 'آزاد', 'تجاری', 'بازرگانی',
    'گروه', 'کارخانجات', 'تعاونی', 'موسسه', 'صنعتی', 'بهداشتی', 'شیمیایی',
    'تهران', 'ایران', 'نوین', 'گستر', 'آریان', 'چابهار'
  ]);

  const STATUS_TEXT = {
    ok: 'تطبیق کامل',
    money: 'اختلاف ریالی',
    diff: 'اختلاف مقدار / ضریب',
    partial: 'پوشش ناقص فاکتور',
    unposted: 'در انتظار سند حسابداری',
    unmatched: 'فاقد فاکتور متناظر'
  };

  const STATUS_TONE = {
    ok: 'green',
    money: 'blue',
    diff: 'red',
    partial: 'amber',
    unposted: 'amber',
    unmatched: 'red'
  };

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

  const numVal = s => {
    if (s === null || s === undefined) return NaN;
    const t = norm(s);
    if (!t) return NaN;
    return Number(t.replace(/[,٬]/g, '').replace(/٫/g, '.'));
  };

  const cleanFloat = n => (Number.isFinite(n) ? Number(n.toPrecision(10)) : NaN);
  const fmt = (n, max = 4) => (Number.isFinite(n) ? cleanFloat(n).toLocaleString('fa-IR', { maximumFractionDigits: max }) : '—');
  const fmtFactor = n => (Number.isFinite(n) ? cleanFloat(n).toLocaleString('fa-IR', { maximumFractionDigits: 6 }) : '—');
  const numHtml = (n, max = 4) => `<span class="num">${fmt(n, max)}</span>`;
  const tag = s => `<span class="tag ${STATUS_TONE[s] || ''}">${STATUS_TEXT[s] || esc(s)}</span>`;
  const good = n => Number.isFinite(n) && n > 0;
  const validId = x => /^\d{13}$/.test(norm(x)) && !/^0+$/.test(norm(x));
  const sellerId = s => norm(s).match(/\((\d{10,11})\)/)?.[1] || norm(s);
  const sellerName = s => norm(s).split(' (')[0];
  const invKey = (branch, no, sc) => [norm(branch), norm(no), norm(sc)].join('|');
  const sum = (arr, fn) => arr.reduce((acc, x) => acc + fn(x), 0);
  const groupBy = (arr, fn) => {
    const m = new Map();
    for (const x of arr) {
      const k = fn(x);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(x);
    }
    return m;
  };

  let data = {};
  let fileNames = {};
  let results = [];
  let overrides = {};
  let supplierMaps = {};
  let manualLinks = {};
  let logs = [];
  let itemFixes = [];
  let quality = {};
  let openRows = new Set();
  let toastTimer = null;

  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function switchTab(t) {
    for (const x of ['import', 'results', 'quality', 'settings']) {
      $(x).classList.toggle('hide', x !== t);
    }
    document.querySelectorAll('#nav button[data-tab]').forEach(b => {
      const on = b.dataset.tab === t;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', String(on));
    });
    if (t === 'results') renderResults();
    if (t === 'quality') renderQuality();
    if (t === 'settings') renderSettings();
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
          : (val.length >= 15 && /^\d+$/.test(val)) ? val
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
    const missing = schema.filter((col, idx) => {
      if (indexes[idx] >= 0) return false;
      if (kind === 'headers' && idx >= 9) return false;
      return true;
    });
    if (missing.length) {
      throw new Error('ستون‌های لازم یافت نشد: ' + missing.join('، '));
    }
    const rowKey = { trade: 0, docs: 0, items: 0, suppliers: 0, headers: 2, buy: 3 }[kind];
    const out = rows.slice(1)
      .map(r => indexes.map(i => (i >= 0 ? (r[i] ?? null) : null)))
      .filter(r => norm(r[rowKey]) !== '');
    if (!out.length) throw new Error('ردیف معتبری در فایل یافت نشد');
    return out;
  }

  async function ingestFiles(fileList, forcedKind) {
    const files = Array.from(fileList || []).filter(Boolean);
    if (!files.length) return;
    let okCount = 0;

    for (const f of files) {
      try {
        const rows = await readXlsx(f);
        if (!rows.length) throw new Error('فایل خالی است');
        const kind = forcedKind || detectFileType(rows[0]);
        if (!kind) throw new Error('نوع فایل از روی سرستون‌ها تشخیص داده نشد');
        const parsed = parseTable(kind, rows);
        data[kind] = parsed;
        fileNames[kind] = f.name;
        manualLinks = {};
        const label = FILE_META.find(m => m.key === kind)?.title || kind;
        logs.unshift({ ok: true, text: `${f.name} ← ${label} (${fmt(parsed.length)} ردیف)` });
        okCount++;
      } catch (e) {
        logs.unshift({ ok: false, text: `خطا در ${f.name}: ${e.message}` });
      }
    }

    refreshUploads();
    const ready = run();
    if (okCount > 0) {
      showToast(ready ? 'همه فایل‌های اصلی آماده شدند؛ نتایج مغایرت‌گیری محاسبه شد.' : `${fmt(okCount)} فایل با موفقیت بارگذاری شد.`);
    }
  }

  function refreshUploads() {
    const loadedReq = REQUIRED.filter(k => data[k]?.length).length;
    $('filesBadge').textContent = `${fmt(loadedReq)} از ۵`;
    $('btnRun').disabled = loadedReq < REQUIRED.length;

    $('uploads').innerHTML = FILE_META.map(m => {
      const rows = data[m.key];
      const loaded = !!(rows && rows.length);
      const statusBadge = loaded
        ? `<span class="tag green">${fmt(rows.length)} ردیف</span>`
        : m.required
          ? '<span class="tag">ضروری</span>'
          : '<span class="tag">اختیاری</span>';
      return `
        <div class="upload-card ${loaded ? 'loaded' : ''} ${m.required ? '' : 'optional'}">
          <div class="uc-top">
            <h3>${esc(m.title)}</h3>
            ${statusBadge}
          </div>
          <p class="uc-desc">${esc(m.desc)}</p>
          <div class="uc-foot">
            <span class="uc-meta" title="${esc(fileNames[m.key] || '')}">${loaded ? esc(fileNames[m.key] || 'بارگذاری شده') : 'بارگذاری نشده'}</span>
            <label class="uc-pick">${loaded ? 'جایگزینی' : 'انتخاب فایل'}<input type="file" accept=".xlsx" data-kind="${m.key}"></label>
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

    $('logPanel').hidden = !logs.length;
    $('importLog').innerHTML = logs.slice(0, 12).map(l =>
      `<div class="log-item ${l.ok ? 'ok' : 'err'}">${l.ok ? '✓ ' : '✕ '}${esc(l.text)}</div>`
    ).join('');
  }

  const stripZeros = v => norm(v).replace(/^0+(?=\d)/, '');

  function jalaliToDayNum(s) {
    const m = norm(s).match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (!m) return NaN;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    return y * 365 + (mo <= 6 ? (mo - 1) * 31 : 186 + (mo - 7) * 30) + d;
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

  function getSupplierCodes(s, suppliers, sname, headers) {
    if (supplierMaps[s] && supplierMaps[s].length) return supplierMaps[s];
    const exact = (suppliers || []).filter(r => norm(r[2]) === s).map(r => norm(r[0]));
    if (exact.length) return exact;
    if (SEEDS[s] && SEEDS[s].length) return SEEDS[s];
    if (sname) {
      const dir = new Map();
      for (const r of (suppliers || [])) {
        const c = norm(r[0]);
        if (c) dir.set(c, norm(r[1]));
      }
      for (const h of (headers || [])) {
        const c = norm(h[5]);
        if (c && !dir.has(c)) dir.set(c, norm(h[6]));
      }
      let best = [];
      let bestScore = 0;
      let secondScore = 0;
      for (const [code, name] of dir) {
        const sc = nameOverlapScore(sname, name);
        if (sc > bestScore + 1e-6) {
          secondScore = bestScore;
          bestScore = sc;
          best = [code];
        } else if (sc > 0 && Math.abs(sc - bestScore) <= 1e-6) {
          best.push(code);
        } else if (sc > secondScore) {
          secondScore = sc;
        }
      }
      if (best.length && (bestScore >= 1.5 || (bestScore >= 1 && secondScore === 0))) {
        return best;
      }
    }
    return [];
  }

  function orderTrade(t) {
    return norm(t[5]).match(/DS_OR_0*(\d+)/i)?.[1] || '';
  }

  function orderBuy(h) {
    return norm(h[8]).match(/(?:^|\s)س\s*0*(\d+)/)?.[1] || '';
  }

  function addRefToken(set, raw) {
    const v = norm(raw);
    if (!v || v.length < 2) return;
    set.add(v);
    const sz = stripZeros(v);
    if (sz.length >= 2) set.add(sz);
  }

  function extractTradeRefs(rows) {
    const refs = new Set();
    for (const t of rows) {
      const inv = norm(t[1]);
      if (inv) {
        addRefToken(refs, inv);
        const baseDot = inv.split('.')[0].trim();
        if (baseDot && baseDot !== inv) addRefToken(refs, baseDot);
        const parts = inv.split(/[\/\-–]/).map(x => x.trim()).filter(Boolean);
        if (parts.length > 1) {
          const last = parts[parts.length - 1];
          if (/^\d{2,}$/.test(last)) addRefToken(refs, last);
        }
        const datePref = inv.match(/^(?:20\d{6}|14\d{6})(\d{4,})$/);
        if (datePref) addRefToken(refs, datePref[1]);
      }
      const desc = norm(t[5]);
      const dsOr = desc.match(/DS_OR_0*(\d+)/i);
      if (dsOr) refs.add('ORD:' + dsOr[1]);
      const pars = desc.match(/[-–]\s*0*(\d{2,})\s*(?:,|،|$)/);
      if (pars) addRefToken(refs, pars[1]);
      const shF1 = desc.match(/(?:^|\s|[:])0*(\d{2,})\s*ش\s*ف(?:\s|$|[,،])/);
      if (shF1) addRefToken(refs, shF1[1]);
      const shF2 = desc.match(/ش\s*ف\s*[:\-]?\s*0*(\d{2,})/);
      if (shF2) addRefToken(refs, shF2[1]);
    }
    return refs;
  }

  function extractHeaderRefs(h) {
    const refs = new Set();
    const supInv = norm(h[3]);
    if (supInv) {
      addRefToken(refs, supInv);
      const noSub = supInv.replace(/\s*sub$/i, '').trim();
      if (noSub && noSub !== supInv) addRefToken(refs, noSub);
      const noPref = supInv.replace(/^(?:سند|فاکتور|ح)\s*/i, '').trim();
      if (noPref && noPref !== supInv) addRefToken(refs, noPref);
      const parts = supInv.split(/[\/\-–]/).map(x => x.trim()).filter(Boolean);
      if (parts.length > 1) {
        const last = parts[parts.length - 1];
        if (/^\d{2,}$/.test(last)) addRefToken(refs, last);
      }
    }
    const ord = orderBuy(h);
    if (ord) refs.add('ORD:' + ord);
    return refs;
  }

  function tradeRef(t) {
    const s = sellerId(t[3]);
    if (s === '10100756864') return norm(t[1]).split('.')[0];
    if (s === '14007334673') return orderTrade(t);
    if (s === '10100373846') return norm(t[5]).match(/[-–]\s*(\d+)\s*(?:,|،|$)/)?.[1] || norm(t[1]);
    return norm(t[1]);
  }

  function postingIssue(h) {
    const date = norm(h[9]);
    const no = norm(h[11]);
    const m = date.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
    const validDate = !!m && Number(m[1]) > 0 && Number(m[2]) >= 1 && Number(m[2]) <= 12 && Number(m[3]) >= 1 && Number(m[3]) <= 31;
    const validNo = /^\d+$/.test(no) && Number(no) > 0;
    return [!validDate ? 'تاریخ سند ثبت نشده' : '', !validNo ? 'شماره سند ثبت نشده' : ''].filter(Boolean).join('؛ ');
  }

  function nearAmount(a, b) {
    return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 && Math.abs(a - b) <= Math.max(50, Math.abs(a) * 0.0005);
  }

  function isRoundedWeightMatch(bq, tq) {
    return Number.isFinite(bq) && Number.isFinite(tq) && Number.isInteger(tq) && tq >= 10
      && Math.abs(bq - tq) <= 0.5 && Math.round(bq) === tq
      && (Math.abs(bq - tq) / tq) <= 0.005;
  }

  function effectiveItemInfo(code, it) {
    const ov = overrides[code];
    const baseTradeId = norm(it?.[7]);
    const baseFactor = numVal(it?.[8]);
    const tradeId = ov && ov.tradeId !== undefined && ov.tradeId !== '' ? norm(ov.tradeId) : baseTradeId;
    const factor = ov && good(numVal(ov.factor)) ? numVal(ov.factor) : baseFactor;
    const overridden = !!(ov && ((ov.tradeId && norm(ov.tradeId) !== baseTradeId) || (good(numVal(ov.factor)) && Math.abs(numVal(ov.factor) - baseFactor) > 1e-9)));
    return { baseTradeId, baseFactor, tradeId, factor, overridden };
  }

  function compareGroup(g, h, bu, items) {
    const bs = bu.get(invKey(h[1], h[2], h[5])) || [];
    const tr = g.rows;
    const trGroups = groupBy(tr, t => norm(t[7]) + '|' + norm(t[9]));
    const consumed = new Set();
    const details = [];
    let hasDiff = false;
    let hasExtra = false;

    const exactByGroup = new Map();
    const exactOwner = new Map();
    const tradeUnits = new Map();

    for (const [k, ts] of trGroups) {
      const [tid] = k.split('|');
      if (!tradeUnits.has(tid)) tradeUnits.set(tid, []);
      tradeUnits.get(tid).push(k);
      const exact = validId(tid) ? bs.filter(b => {
        const code = norm(b[7]);
        const info = effectiveItemInfo(code, items.get(code));
        return info.tradeId === tid;
      }) : [];
      exactByGroup.set(k, exact);
      for (const b of exact) {
        if (!exactOwner.has(b)) exactOwner.set(b, []);
        exactOwner.get(b).push(k);
      }
    }

    const reserved = new Set(exactOwner.keys());
    const unreservedBuy = bs.filter(b => !reserved.has(b));

    for (const [k, ts] of trGroups) {
      const [tid, unit] = k.split('|');
      const tq = sum(ts, t => numVal(t[10]));
      const ta = sum(ts, t => numVal(t[11]));
      const tname = ts[0][8];
      const candidates = exactByGroup.get(k) || [];
      const diag = [];
      const raw = [];
      let bq = 0;
      let ba = 0;
      let factorMissing = false;
      let multiUnit = (tradeUnits.get(tid) || []).length > 1;

      if (!validId(tid)) {
        hasDiff = true;
        diag.push(['red', 'شناسه کالا در سند جامع تجارت خالی یا نامعتبر است.']);
      }
      if (multiUnit) {
        hasDiff = true;
        diag.push(['amber', 'این شناسه در سند با چند واحد مختلف آمده است و نیازمند بررسی است.']);
      }

      for (const b of candidates) {
        if (consumed.has(b) || (exactOwner.get(b) || []).length > 1) {
          hasDiff = true;
          diag.push(['amber', `کد ${norm(b[7])} بین چند ردیف با واحدهای متفاوت مشترک است.`]);
          continue;
        }
        consumed.add(b);
        const code = norm(b[7]);
        const it = items.get(code);
        const info = effectiveItemInfo(code, it);
        const q = numVal(b[14]);
        const amt = numVal(b[15]);
        const factor = info.factor;
        const converted = good(factor) && Number.isFinite(q) ? q * factor : NaN;
        const docRatio = candidates.length === 1 && good(q) && good(tq) ? tq / q : NaN;

        if (!it) {
          hasDiff = true;
          diag.push(['red', `کد ${code} در فایل اطلاعات پایه کالا یافت نشد.`]);
        } else if (!good(factor)) {
          factorMissing = true;
          hasDiff = true;
          diag.push(['red', `ضریب کالا (${code}) در اطلاعات پایه صفر یا خالی است.`]);
          itemFixes.push({
            type: 'missing_factor',
            code,
            name: b[8],
            tradeId: tid,
            unit,
            current: fmtFactor(info.baseFactor),
            suggested: good(docRatio) ? fmtFactor(docRatio) : '—',
            note: 'ستون ضریب در اطلاعات پایه کالا صفر یا خالی است',
            docs: g.docs.join('، ')
          });
        } else if (info.overridden) {
          diag.push(['blue', `برای کد ${code} اصلاح موقت اعمال شده است (ضریب پایه: ${fmtFactor(info.baseFactor)}).`]);
        }

        raw.push({
          code,
          name: b[8],
          baseId: info.baseTradeId || 'ثبت‌نشده',
          qty: q,
          unit: b[11],
          carton: numVal(b[12]),
          base: numVal(b[9]),
          part: numVal(b[13]),
          factor,
          baseFactor: info.baseFactor,
          docRatio,
          converted,
          amount: amt
        });

        ba += Number.isFinite(amt) ? amt : 0;
        if (Number.isFinite(converted)) bq += converted;
        else factorMissing = true;
      }

      if (!raw.length) {
        hasDiff = true;
        bq = NaN;
        ba = NaN;

        const singleHint = unreservedBuy.filter(b => nearAmount(ta, numVal(b[15])));
        const dupSharedHint = !singleHint.length
          ? bs.filter(b => {
              const owners = exactOwner.get(b) || [];
              if (owners.length !== 1) return false;
              const siblings = exactByGroup.get(owners[0]) || [];
              return siblings.length > 1 && nearAmount(ta, numVal(b[15]));
            })
          : [];
        const pickedHint = singleHint.length === 1 ? singleHint[0] : (dupSharedHint.length === 1 ? dupSharedHint[0] : null);
        let hintText = '';
        if (pickedHint) {
          const b = pickedHint;
          const code = norm(b[7]);
          const it = items.get(code);
          const curId = norm(it?.[7]);
          const curFac = numVal(it?.[8]);
          const q = numVal(b[14]);
          const ratio = good(q) && good(tq) ? tq / q : NaN;
          hintText = curId
            ? `احتمالاً متناظر با کد ${code} (${b[8]}) است که شناسه آن در کارآمد اشتباهاً ${curId} ثبت شده.`
            : `احتمالاً متناظر با کد ${code} (${b[8]}) است که فاقد شناسه جامع تجارت در کارآمد است.`;
          itemFixes.push({
            type: 'missing_id',
            code,
            name: b[8],
            tradeId: tid,
            unit,
            current: curId || 'خالی',
            suggested: tid,
            suggestedFactor: good(ratio) && (!good(curFac) || Math.abs(curFac - ratio) > 1e-6) ? fmtFactor(ratio) : '',
            note: curId ? 'شناسه جامع تجارت در کارآمد متفاوت است' : 'شناسه جامع تجارت در کارآمد ثبت نشده',
            docs: g.docs.join('، ')
          });
        } else {
          const byWrongId = groupBy(unreservedBuy, b => norm(items.get(norm(b[7]))?.[7]) || ('__none__' + norm(b[7])));
          for (const [wid, arr] of byWrongId) {
            if (arr.length > 1 && nearAmount(ta, sum(arr, x => numVal(x[15])))) {
              const codeList = arr.map(x => norm(x[7])).join(' و ');
              hintText = `احتمالاً متناظر با کدهای ${codeList} است که شناسه ${wid.startsWith('__none__') ? 'ثبت‌نشده' : wid} دارند.`;
              for (const b of arr) {
                const code = norm(b[7]);
                itemFixes.push({
                  type: 'missing_id',
                  code,
                  name: b[8],
                  tradeId: tid,
                  unit,
                  current: wid.startsWith('__none__') ? 'خالی' : wid,
                  suggested: tid,
                  note: 'شناسه جامع تجارت در کارآمد با سند متفاوت است',
                  docs: g.docs.join('، ')
                });
              }
              break;
            }
          }
        }

        diag.push(['red', 'کالای متناظر با این شناسه در فاکتور کارآمد یافت نشد.']);
        if (hintText) diag.push(['amber', hintText]);
      } else if (!factorMissing) {
        const diff = cleanFloat(bq - tq);
        if (Math.abs(diff) <= 1e-4) {
          diag.push(['green', 'مقدار با ضریب کارآمد کاملاً منطبق است.']);
        } else if (isRoundedWeightMatch(bq, tq)) {
          diag.push(['green', `مقدار با گردشدن عدد صحیح در سند تجارت منطبق است (${fmt(bq)} ← ${fmt(tq)} ${unit}).`]);
        } else {
          hasDiff = true;
          const totalBuyQty = sum(raw, x => x.qty);
          const groupRatio = good(totalBuyQty) && good(tq) ? tq / totalBuyQty : NaN;
          diag.push(['red', `اختلاف مقدار: ${fmt(diff)} ${unit}`]);
          if (good(groupRatio)) {
            const baseFactorsTxt = [...new Set(raw.map(x => fmtFactor(x.baseFactor)))].join(' / ');
            diag.push(['amber', `ضریب فعلی اطلاعات پایه: ${baseFactorsTxt} — نسبت سند: ${fmt(tq)} ${unit} ÷ ${fmt(totalBuyQty)} = ${fmtFactor(groupRatio)}`]);
          }
          for (const x of raw) {
            const sug = raw.length === 1 ? x.docRatio : groupRatio;
            if (good(sug) && Math.abs(x.baseFactor - sug) > 1e-6) {
              itemFixes.push({
                type: 'wrong_factor',
                code: x.code,
                name: x.name,
                tradeId: tid,
                unit,
                current: fmtFactor(x.baseFactor),
                suggested: fmtFactor(sug),
                note: `در اطلاعات پایه ضریب ${fmtFactor(x.baseFactor)} است (${fmt(totalBuyQty)} × ${fmtFactor(x.baseFactor)} = ${fmt(bq)})، ولی در سند ${fmt(tq)} ${unit} ثبت شده`,
                docs: g.docs.join('، ')
              });
            }
          }
        }
      }

      if (Number.isFinite(ba) && Number.isFinite(ta) && Math.abs(ba - ta) > 1) {
        diag.push(['blue', `اختلاف ریالی قلم: ${fmt(ba - ta, 2)} ریال`]);
      }

      const diffVal = factorMissing || !raw.length ? NaN : cleanFloat(bq - tq);
      details.push({ tid, unit, name: tname, tq, bq: factorMissing ? NaN : bq, diff: diffVal, ta, ba, raw, diag });
    }

    const leftover = bs.filter(b => !consumed.has(b));
    for (const b of leftover) {
      hasExtra = true;
      const code = norm(b[7]);
      const it = items.get(code);
      const baseId = norm(it?.[7]);
      const fac = numVal(it?.[8]);
      const diag = [];
      if (!validId(baseId)) {
        diag.push(['red', 'فاقد شناسه معتبر جامع تجارت در اطلاعات پایه کالا.']);
      } else {
        diag.push(['amber', `شناسه ${baseId} در اسناد این گروه تجارت وجود ندارد.`]);
      }
      details.push({
        tid: '—',
        unit: '—',
        name: b[8],
        tq: NaN,
        bq: NaN,
        diff: NaN,
        ta: NaN,
        ba: numVal(b[15]),
        raw: [{
          code,
          name: b[8],
          baseId: baseId || 'ثبت‌نشده',
          qty: numVal(b[14]),
          unit: b[11],
          carton: numVal(b[12]),
          base: numVal(b[9]),
          part: numVal(b[13]),
          factor: fac,
          baseFactor: fac,
          docRatio: NaN,
          converted: NaN,
          amount: numVal(b[15])
        }],
        diag,
        isExtra: true
      });
    }

    if (!bs.length) hasDiff = true;
    const buyAmount = numVal(h[7]);
    const delta = cleanFloat(buyAmount - g.amount);
    const tol = Math.max(0, numVal($('tol').value) || 0);

    let status = 'ok';
    if (hasDiff) status = 'diff';
    else if (hasExtra) status = 'partial';
    else if (!Number.isFinite(delta) || Math.abs(delta) > tol) status = 'money';

    return { details, delta, status, buyAmount, bs };
  }

  function run() {
    const missing = REQUIRED.filter(k => !data[k]?.length);
    $('readiness').hidden = !missing.length;
    $('readiness').textContent = missing.length
      ? 'برای اجرای مغایرت‌گیری، ابتدا فایل‌های ضروری را بارگذاری کنید: ' + missing.map(k => FILE_META.find(m => m.key === k).title).join('، ')
      : '';
    $('resultsBody').hidden = !!missing.length;

    if (missing.length) {
      results = [];
      itemFixes = [];
      quality = {};
      openRows.clear();
      $('resultsBadge').hidden = true;
      $('fixBadge').hidden = true;
      $('btnExportFixes').disabled = true;
      renderQuality();
      renderSettings();
      return false;
    }

    itemFixes = [];
    const trade = data.trade || [];
    const allHeaders = (data.headers || []).filter(h => norm(h[0]) === 'فاکتور عادی');
    const buy = data.buy || [];
    const items = new Map((data.items || []).map(r => [norm(r[0]), r]));
    const bu = groupBy(buy.filter(b => norm(b[0]) === 'خرید'), b => invKey(b[4], b[3], b[5]));

    const groups = groupBy(trade, t => {
      const s = sellerId(t[3]);
      const ref = tradeRef(t);
      return s + '|' + (s === '10100756864' && ref ? ref : norm(t[0]));
    });

    const headerMeta = new Map();
    for (const h of allHeaders) {
      const hKey = invKey(h[1], h[2], h[5]);
      const lines = bu.get(hKey) || [];
      const tids = new Set();
      const tidQty = new Map();
      for (const b of lines) {
        const code = norm(b[7]);
        const info = effectiveItemInfo(code, items.get(code));
        if (validId(info.tradeId)) {
          tids.add(info.tradeId);
          const q = numVal(b[14]);
          if (good(info.factor) && Number.isFinite(q)) {
            tidQty.set(info.tradeId, (tidQty.get(info.tradeId) || 0) + q * info.factor);
          }
        }
      }
      headerMeta.set(hKey, {
        h,
        hKey,
        branch: norm(h[1]),
        invNoNum: Number(norm(h[2]).replace(/\D/g, '')) || 0,
        supInvNum: Number(norm(h[3]).replace(/\D/g, '')) || 0,
        amt: numVal(h[7]),
        dayNum: jalaliToDayNum(h[4]),
        refs: extractHeaderRefs(h),
        tids,
        tidQty
      });
    }

    const work = [];
    for (const [gid, rows] of groups) {
      const t0 = rows[0];
      const s = sellerId(t0[3]);
      const sname = sellerName(t0[3]);
      const ref = tradeRef(t0);
      const codes = getSupplierCodes(s, data.suppliers, sname, allHeaders);
      const docs = [...new Set(rows.map(r => norm(r[0])))];
      const tRefs = extractTradeRefs(rows);
      const tDay = jalaliToDayNum(t0[2]);
      const destRaw = norm(t0[4]);
      const destBranch = destRaw.includes('اردبیل') ? 'اردبیل' : (destRaw.includes('تبریز') ? 'تبریز' : '');
      const tidQty = new Map();
      for (const r of rows) {
        const tid = norm(r[7]);
        if (validId(tid)) {
          const q = numVal(r[10]);
          tidQty.set(tid, (tidQty.get(tid) || 0) + (Number.isFinite(q) ? q : 0));
        }
      }
      const tidSet = new Set(tidQty.keys());
      const g = {
        gid,
        rows,
        s,
        sname,
        ref,
        docs,
        invoice: [...new Set(rows.map(r => norm(r[1])))].filter(Boolean).join('، '),
        date: t0[2],
        dayNum: tDay,
        docNum: Number(docs[0]?.replace(/\D/g, '')) || 0,
        amount: sum(rows, r => numVal(r[11])),
        refs: tRefs,
        tidSet,
        tidQty,
        destBranch
      };

      const pool = allHeaders.filter(h => codes.includes(norm(h[5])));
      const ordRefs = [...tRefs].filter(x => x.startsWith('ORD:'));
      const nonOrdRefs = [...tRefs].filter(x => !x.startsWith('ORD:'));

      const evals = pool.map(h => {
        const m = headerMeta.get(invKey(h[1], h[2], h[5]));
        let refHit = false;
        if (s === '14007334673' && ordRefs.length) {
          refHit = ordRefs.some(tok => m.refs.has(tok));
        } else {
          refHit = ordRefs.some(tok => m.refs.has(tok)) || nonOrdRefs.some(tok => m.refs.has(tok));
        }
        let tidOverlap = 0;
        for (const tid of tidSet) if (m.tids.has(tid)) tidOverlap++;
        const overlapRatio = tidSet.size ? tidOverlap / tidSet.size : 0;
        const matchCount = rows.filter(t => m.tids.has(norm(t[7]))).length;
        let qtyExact = tidSet.size > 0 && m.tids.size === tidSet.size;
        if (qtyExact) {
          for (const [tid, tq] of tidQty) {
            const bq = m.tidQty.get(tid);
            if (!Number.isFinite(bq) || (Math.abs(bq - tq) > 1e-3 && !isRoundedWeightMatch(bq, tq))) {
              qtyExact = false;
              break;
            }
          }
        }
        const amtDiff = Number.isFinite(m.amt) && Number.isFinite(g.amount) ? Math.abs(m.amt - g.amount) : Infinity;
        const rel = amtDiff / Math.max(1, Math.abs(g.amount));
        const amtClose = good(g.amount) && good(m.amt) && (amtDiff <= 50 || rel <= 0.0005);
        const exactAmt = good(g.amount) && good(m.amt) && amtDiff <= 10;
        const dayDiff = Number.isFinite(m.dayNum) && Number.isFinite(tDay) ? Math.abs(m.dayNum - tDay) : 999;
        const branchBonus = destBranch && m.branch === destBranch ? 1 : 0;
        const autoEligible = amtClose && dayDiff <= 15 && (overlapRatio >= 0.5 || (tidSet.size === 0 && exactAmt));
        const score = (refHit ? 10 : 0) + (qtyExact ? 5 : 0) + overlapRatio * 4 + (amtClose ? 3 : Math.max(0, 1 - rel) * 2) + (dayDiff <= 3 ? 1.5 : dayDiff <= 7 ? 0.7 : 0) + branchBonus * 0.5;
        return { h, m, refHit, tidOverlap, overlapRatio, matchCount, qtyExact, amtDiff, rel, amtClose, exactAmt, dayDiff, branchBonus, autoEligible, score };
      });

      const direct = evals.filter(x => x.refHit).sort((a, b) =>
        Number(b.amtClose) - Number(a.amtClose) ||
        Number(b.qtyExact) - Number(a.qtyExact) ||
        a.dayDiff - b.dayDiff ||
        a.amtDiff - b.amtDiff
      );
      const ranked = evals
        .filter(x => x.refHit || x.matchCount > 0 || x.rel < 0.03 || x.amtClose)
        .sort((a, b) => Number(b.refHit) - Number(a.refHit) || Number(b.autoEligible) - Number(a.autoEligible) || b.score - a.score || a.dayDiff - b.dayDiff || a.amtDiff - b.amtDiff);

      work.push({ g, pool, evals, direct, ranked, chosen: null, matchType: '' });
    }

    const usedHeaders = new Set();

    // مرحله ۱: اتصالات دستی کاربر
    for (const w of work) {
      if (manualLinks[w.g.gid] !== undefined) {
        const found = w.pool.find(h => invKey(h[1], h[2], h[5]) === manualLinks[w.g.gid]);
        if (found) {
          w.chosen = found;
          w.matchType = 'دستی';
          usedHeaders.add(invKey(found[1], found[2], found[5]));
        }
      }
    }

    // مرحله ۲: تطبیق مستقیم بر اساس شماره فاکتور / کد سفارش (ابتدا موارد یکتا)
    const refQueue = work
      .filter(w => !w.chosen && w.direct.length > 0)
      .sort((a, b) => a.direct.length - b.direct.length || (a.g.dayNum || 0) - (b.g.dayNum || 0) || a.g.docNum - b.g.docNum);
    for (const w of refQueue) {
      const avail = w.direct.filter(x => !usedHeaders.has(x.m.hKey));
      const pick = avail[0] || (w.direct.length === 1 ? w.direct[0] : null);
      if (pick) {
        w.chosen = pick.h;
        w.matchType = 'شماره فاکتور';
        usedHeaders.add(pick.m.hKey);
      }
    }

    // مرحله ۳: تطبیق هوشمند یک‌به‌یک با مبلغ، اقلام و تاریخ (برای اسناد با شماره مالیاتی یا شماره‌گذاری متفاوت)
    let progress = true;
    while (progress) {
      progress = false;
      for (const w of work) {
        if (w.chosen) continue;
        const avail = w.evals.filter(x => x.autoEligible && !usedHeaders.has(x.m.hKey));
        if (avail.length === 1) {
          w.chosen = avail[0].h;
          w.matchType = 'مبلغ و اقلام';
          usedHeaders.add(avail[0].m.hKey);
          progress = true;
        }
      }
    }

    // حل موارد هم‌مبلغ و هم‌قلم به‌ترتیب زمانی و شماره سند (تضمین تطبیق یک‌به‌یک)
    const tieQueue = work
      .filter(w => !w.chosen && w.evals.some(x => x.autoEligible && !usedHeaders.has(x.m.hKey)))
      .sort((a, b) => (a.g.dayNum || 0) - (b.g.dayNum || 0) || a.g.docNum - b.g.docNum);
    for (const w of tieQueue) {
      const avail = w.evals
        .filter(x => x.autoEligible && !usedHeaders.has(x.m.hKey))
        .sort((a, b) =>
          Number(b.qtyExact) - Number(a.qtyExact) ||
          b.overlapRatio - a.overlapRatio ||
          a.dayDiff - b.dayDiff ||
          a.amtDiff - b.amtDiff ||
          b.branchBonus - a.branchBonus ||
          (a.m.dayNum || 0) - (b.m.dayNum || 0) ||
          a.m.supInvNum - b.m.supInvNum ||
          a.m.invNoNum - b.m.invNoNum
        );
      if (avail.length) {
        w.chosen = avail[0].h;
        w.matchType = 'مبلغ و اقلام';
        usedHeaders.add(avail[0].m.hKey);
      }
    }

    results = [];
    for (const w of work) {
      const r = {
        ...w.g,
        candidates: w.ranked.slice(0, 6),
        direct: w.direct.map(x => x.h),
        chosen: w.chosen,
        matchType: w.matchType,
        manual: manualLinks[w.g.gid] !== undefined,
        status: 'unmatched',
        delta: NaN,
        buyAmount: NaN
      };

      if (w.chosen) {
        Object.assign(r, compareGroup(w.g, w.chosen, bu, items));
        r.accountingIssue = postingIssue(w.chosen);
        if (r.accountingIssue) {
          r.innerStatus = r.status;
          r.status = 'unposted';
        }
      }
      results.push(r);
    }

    const reuse = groupBy(results.filter(r => r.chosen), r => invKey(r.chosen[1], r.chosen[2], r.chosen[5]));
    for (const arr of reuse.values()) {
      if (arr.length > 1) {
        for (const r of arr) {
          r.reuseConflict = true;
          if (!r.accountingIssue) r.status = 'unmatched';
        }
      }
    }

    const fixMap = new Map();
    for (const f of itemFixes) {
      const k = `${f.code}|${f.tradeId}|${f.type}`;
      if (!fixMap.has(k)) fixMap.set(k, { ...f, docsSet: new Set([f.docs]) });
      else fixMap.get(k).docsSet.add(f.docs);
    }
    itemFixes = [...fixMap.values()].map(f => ({ ...f, docs: [...f.docsSet].join('، ') }));

    const pendingHeaders = allHeaders.filter(h => postingIssue(h));
    quality = { items, bu, trade, headers: allHeaders, buy, pendingHeaders };

    const totalDocs = sum(results, r => r.docs.length);
    $('resultsBadge').textContent = fmt(totalDocs);
    $('resultsBadge').hidden = false;

    const totalIssues = itemFixes.length + pendingHeaders.length;
    $('fixBadge').textContent = fmt(totalIssues);
    $('fixBadge').hidden = !totalIssues;
    $('btnExportFixes').disabled = !itemFixes.length;

    renderResults();
    renderQuality();
    renderSettings();
    return true;
  }

  function tableHtml(head, rows) {
    if (!rows.length) return '<div class="empty">موردی برای نمایش وجود ندارد.</div>';
    return `<table><thead><tr>${head.map(x => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  function fillOptions(el, pairs) {
    const old = el.value;
    el.innerHTML = '<option value="">همه</option>' + pairs.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('');
    el.value = old;
  }

  function filteredResults() {
    const q = norm($('search').value);
    const s = $('supplierFilter').value;
    const st = $('statusFilter').value;
    return results.filter(r =>
      (!s || r.s === s) &&
      (!st || r.status === st) &&
      (!q || norm([
        r.sname, r.docs.join(' '), r.invoice, r.ref,
        r.chosen?.[1], r.chosen?.[2], r.chosen?.[3], r.chosen?.[4], r.chosen?.[8], r.chosen?.[10], r.chosen?.[11]
      ].join(' ')).includes(q))
    );
  }

  function renderResults() {
    if (!results.length) return;

    const countDocs = st => sum(results.filter(r => r.status === st), r => r.docs.length);
    const countGroups = st => results.filter(r => r.status === st).length;
    const totalDocs = sum(results, r => r.docs.length);
    const curFilter = $('statusFilter').value;

    const kpis = [
      { key: '', label: 'کل اسناد تجارت', val: totalDocs, sub: `${fmt(results.length)} گروه فاکتور`, accent: '#0f131a' },
      { key: 'ok', label: 'تطبیق کامل', val: countDocs('ok'), sub: `${fmt(countGroups('ok'))} فاکتور`, accent: '#0b8764' },
      { key: 'money', label: 'اختلاف ریالی', val: countDocs('money'), sub: `${fmt(countGroups('money'))} فاکتور`, accent: '#1b5e9a' },
      { key: 'diff', label: 'اختلاف مقدار / ضریب', val: countDocs('diff'), sub: `${fmt(countGroups('diff'))} فاکتور`, accent: '#c0282f' },
      { key: 'partial', label: 'پوشش ناقص فاکتور', val: countDocs('partial'), sub: `${fmt(countGroups('partial'))} فاکتور`, accent: '#a86207' },
      { key: 'unmatched', label: 'بدون فاکتور / سندنشده', val: countDocs('unmatched') + countDocs('unposted'), sub: `${fmt(countGroups('unmatched') + countGroups('unposted'))} مورد`, accent: '#cf1725' }
    ];

    $('metrics').innerHTML = kpis.map(k => `
      <div class="kpi ${curFilter === k.key && k.key !== '' ? 'active' : ''}" style="--accent:${k.accent}" data-st="${k.key}">
        <span>${k.label}</span>
        <strong>${fmt(k.val)}</strong>
        <small>${k.sub}</small>
      </div>
    `).join('');

    $('metrics').querySelectorAll('.kpi').forEach(el => {
      el.addEventListener('click', () => {
        const st = el.dataset.st;
        $('statusFilter').value = $('statusFilter').value === st ? '' : st;
        renderResults();
      });
    });

    const pendingCount = (quality.pendingHeaders || []).length;
    const unpostedGroups = countGroups('unposted');
    if (pendingCount || unpostedGroups) {
      $('pendingAlert').hidden = false;
      $('pendingAlert').innerHTML = `در فایل فاکتور خرید کارآمد <b>${fmt(pendingCount)}</b> فاکتور سندنشده وجود دارد${unpostedGroups ? ` (از جمله <b>${fmt(unpostedGroups)}</b> مورد مرتبط با اسناد فعلی تجارت)` : ''}. <button type="button" class="btn alt sm" id="goPending">مشاهده فهرست اصلاحات و سندنشده‌ها</button>`;
      $('goPending').onclick = () => switchTab('quality');
    } else {
      $('pendingAlert').hidden = true;
    }

    const bySup = groupBy(results, r => r.s);
    $('supplierCountNote').textContent = `${fmt(bySup.size)} تأمین‌کننده`;
    $('supplierSummary').innerHTML = tableHtml(
      ['تأمین‌کننده', 'اسناد تجارت', 'گروه فاکتور', 'تطبیق کامل', 'اختلاف ریالی', 'نیازمند بررسی / اصلاح'],
      [...bySup.values()].map(arr => {
        const ok = sum(arr.filter(r => r.status === 'ok'), r => r.docs.length);
        const mon = sum(arr.filter(r => r.status === 'money'), r => r.docs.length);
        const tot = sum(arr, r => r.docs.length);
        return [
          `<b>${esc(arr[0].sname)}</b>`,
          numHtml(tot),
          numHtml(arr.length),
          `<span class="tag green">${fmt(ok)}</span>`,
          mon ? `<span class="tag blue">${fmt(mon)}</span>` : '۰',
          (tot - ok - mon) ? `<span class="tag red">${fmt(tot - ok - mon)}</span>` : '۰'
        ];
      })
    );

    fillOptions($('supplierFilter'), [...new Map(results.map(r => [r.s, r.sname]))]);
    fillOptions($('statusFilter'), Object.entries(STATUS_TEXT));

    $('quickStatus').innerHTML = [
      ['', 'همه', results.length],
      ...Object.entries(STATUS_TEXT).map(([k, l]) => [k, l, countGroups(k)]).filter(x => x[2] > 0)
    ].map(([k, l, c]) =>
      `<button type="button" class="pill-btn ${$('statusFilter').value === k ? 'on' : ''}" data-qst="${k}">${esc(l)} <b>${fmt(c)}</b></button>`
    ).join('');

    $('quickStatus').querySelectorAll('.pill-btn').forEach(b => {
      b.addEventListener('click', () => {
        $('statusFilter').value = b.dataset.qst;
        renderResults();
      });
    });

    const list = filteredResults();
    $('resultInfo').textContent = `نمایش ${fmt(list.length)} فاکتور (${fmt(sum(list, r => r.docs.length))} سند تجارت)`;

    if (!list.length) {
      $('resultTable').innerHTML = '<div class="empty">نتیجه‌ای با این فیلتر پیدا نشد.</div>';
      return;
    }

    $('resultTable').innerHTML = `
      <table>
        <thead>
          <tr>
            <th>تأمین‌کننده و مرجع</th>
            <th>تعداد سند</th>
            <th>فاکتور خرید کارآمد</th>
            <th>مبلغ تجارت (ریال)</th>
            <th>اختلاف ریالی</th>
            <th>وضعیت</th>
            <th class="no-print">جزئیات</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(r => {
            const idx = results.indexOf(r);
            const isOpen = openRows.has(idx);
            const invCell = r.chosen
              ? `<b>${esc(r.chosen[1])} / <span class="num">${esc(r.chosen[2])}</span></b><br><span class="muted small">تاریخ: ${esc(r.chosen[4])}${r.matchType ? ` · ${esc(r.matchType)}` : ''}</span>`
              : '<span class="muted">—</span>';
            const deltaHtml = Number.isFinite(r.delta)
              ? `<span class="num" style="color:${Math.abs(r.delta) > Math.max(0, numVal($('tol').value) || 0) ? 'var(--bad)' : 'var(--green)'};font-weight:800">${fmt(r.delta, 2)}</span>`
              : '—';
            return `
              <tr>
                <td><b>${esc(r.sname)}</b><br><span class="muted small num">${esc(r.ref || r.invoice || r.docs[0])}</span></td>
                <td>${numHtml(r.docs.length)}</td>
                <td>${invCell}</td>
                <td>${numHtml(r.amount, 2)}</td>
                <td>${deltaHtml}</td>
                <td>${tag(r.status)}</td>
                <td class="no-print"><button type="button" class="btn alt sm" data-toggle="${idx}">${isOpen ? 'بستن' : 'جزئیات'}</button></td>
              </tr>
              ${isOpen ? `<tr><td colspan="7" class="details">${detailHTML(r, idx)}</td></tr>` : ''}
            `;
          }).join('')}
        </tbody>
      </table>
    `;

    $('resultTable').querySelectorAll('button[data-toggle]').forEach(b => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.toggle);
        if (openRows.has(i)) openRows.delete(i);
        else openRows.add(i);
        renderResults();
      });
    });

    $('resultTable').querySelectorAll('button[data-choose]').forEach(b => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.choose);
        const val = $('candidate' + i)?.value;
        if (!val) return;
        manualLinks[results[i].gid] = val;
        run();
      });
    });

    $('resultTable').querySelectorAll('button[data-auto]').forEach(b => {
      b.addEventListener('click', () => {
        const i = Number(b.dataset.auto);
        delete manualLinks[results[i].gid];
        run();
      });
    });

    $('resultTable').querySelectorAll('button[data-edit-item]').forEach(b => {
      b.addEventListener('click', () => {
        $('ruleSearch').value = b.dataset.editItem;
        switchTab('settings');
      });
    });
  }

  function metaItem(label, val, wide) {
    return `<div class="meta-item ${wide ? 'wide' : ''}"><small>${label}</small><b>${esc(val ?? '') || '—'}</b></div>`;
  }

  function detailHTML(r, idx) {
    const h = r.chosen;
    const opts = [...new Map([...r.direct, ...r.candidates.map(x => x.h), ...(h ? [h] : [])].map(x => [invKey(x[1], x[2], x[5]), x]))];

    let warn = '';
    if (r.accountingIssue) {
      warn += `<div class="note warn"><b>در انتظار سند حسابداری:</b> ${esc(r.accountingIssue)} — وضعیت مقایسه اقلام: <b>${esc(STATUS_TEXT[r.innerStatus] || '')}</b></div>`;
    }
    if (r.reuseConflict) {
      warn += '<div class="note warn">این فاکتور کارآمد به بیش از یک گروه سند تجارت متصل شده است؛ لطفاً بررسی کنید.</div>';
    }

    const cards = `
      <div class="detail-cards">
        <div class="detail-card">
          <h4>سند جامع تجارت</h4>
          <div class="meta-list">
            ${metaItem('شماره سند', r.docs.join('، '))}
            ${metaItem('شماره صورتحساب', r.invoice || '—')}
            ${metaItem('تاریخ سند', [...new Set(r.rows.map(t => t[2]))].join('، '))}
            ${metaItem('وضعیت', r.rows[0][6])}
            ${metaItem('مبلغ کل تجارت (ریال)', fmt(r.amount, 2))}
            ${metaItem('مقصد', r.rows[0][4])}
            ${metaItem('شرح سند', [...new Set(r.rows.map(t => t[5]))].join(' / '), true)}
          </div>
        </div>
        <div class="detail-card">
          <h4>فاکتور خرید کارآمد</h4>
          ${h ? `
            <div class="meta-list">
              ${metaItem('شعبه و شماره فاکتور', `${h[1]} / ${h[2]}`)}
              ${metaItem('تاریخ فاکتور', h[4])}
              ${metaItem('فاکتور تأمین‌کننده', h[3])}
              ${metaItem('شماره و تاریخ سند حسابداری', h[11] ? `${h[11]} (${h[9] || '—'})` : 'سند نشده')}
              ${metaItem('مبلغ کل کارآمد (ریال)', fmt(numVal(h[7]), 2))}
              ${metaItem('شناسه فاکتور', h[10])}
              ${metaItem('توضیحات', h[8], true)}
            </div>
          ` : '<div class="empty">فاکتور متناظری به‌صورت خودکار پیدا نشد. از فهرست پایین می‌توانید فاکتور مربوطه را انتخاب کنید.</div>'}
        </div>
      </div>
    `;

    const linkBar = `
      <div class="detail-toolbar no-print">
        <select id="candidate${idx}" aria-label="انتخاب فاکتور خرید">
          <option value="">انتخاب دستی فاکتور کارآمد...</option>
          ${opts.map(([k, x]) => `<option value="${esc(k)}" ${h && invKey(h[1], h[2], h[5]) === k ? 'selected' : ''}>${esc(x[1])} / ${esc(x[2])} — فاکتور تأمین‌کننده: ${esc(x[3] || '—')} — ${esc(x[4])} — ${fmt(numVal(x[7]))} ریال ${postingIssue(x) ? '(سندنشده)' : ''}</option>`).join('')}
        </select>
        <button type="button" class="btn alt sm" data-choose="${idx}">اعمال فاکتور انتخابی</button>
        ${r.manual ? `<button type="button" class="btn alt sm" data-auto="${idx}">بازگشت به خودکار</button>` : ''}
      </div>
    `;

    if (!r.details) {
      const candTable = r.candidates.length
        ? `<div class="scroll">${tableHtml(
            ['شعبه / فاکتور', 'فاکتور تأمین‌کننده', 'تاریخ', 'مبلغ کارآمد', 'اقلام مشترک', 'اختلاف مبلغ'],
            r.candidates.map(c => [
              `${esc(c.h[1])} / <b>${esc(c.h[2])}</b>`,
              esc(c.h[3] || '—'),
              esc(c.h[4]),
              numHtml(numVal(c.h[7])),
              `${fmt(c.matchCount)} از ${fmt(r.rows.length)}`,
              numHtml(numVal(c.h[7]) - r.amount)
            ])
          )}</div>`
        : '';
      return warn + cards + linkBar + candTable;
    }

    const compareRows = r.details.map(d => {
      const karamadCell = d.raw.length
        ? d.raw.map(b => `
            <div style="margin-bottom:6px">
              <b><span class="num">${esc(b.code)}</span> — ${esc(b.name)}</b>
              <div class="muted small">شناسه پایه: <span class="num">${esc(b.baseId)}</span></div>
            </div>
          `).join('')
        : '<span class="muted">—</span>';

      const calcCell = d.raw.length
        ? d.raw.map(b => `
            <div style="margin-bottom:6px">
              <span class="calc-line">${numHtml(b.qty)} ${esc(b.unit)} × <b>${fmtFactor(b.factor)}</b> <span class="muted small">(ضریب پایه)</span></span>
              <span class="muted small">${fmt(b.carton)} کل × ${fmt(b.base)}${b.part ? ` + ${fmt(b.part)} جز` : ''}</span>
              ${good(b.docRatio) && (!good(b.factor) || Math.abs(b.factor - b.docRatio) > 1e-4)
                ? `<div><span class="ratio-hint">نسبت سند: ${fmtFactor(b.docRatio)}</span></div>`
                : ''}
            </div>
          `).join('')
        : '—';

      const diffCell = Number.isFinite(d.diff)
        ? `<span class="num" style="font-weight:800;color:${Math.abs(d.diff) > 1e-4 ? 'var(--bad)' : 'var(--green)'}">${fmt(d.diff)}</span>`
        : '—';

      const diagHtml = `
        <div class="diag-list">
          ${d.diag.map(([t, m]) => `<div class="diag-row"><span class="diag-dot ${t}"></span><span>${esc(m)}</span></div>`).join('')}
          ${d.raw.length === 1 && !d.isExtra && (Math.abs(d.diff) > 1e-4 || !Number.isFinite(d.diff))
            ? `<div style="margin-top:4px"><button type="button" class="btn alt sm no-print" data-edit-item="${esc(d.raw[0].code)}">اصلاح موقت ضریب / شناسه</button></div>`
            : ''}
        </div>
      `;

      return [
        `<div class="col-item"><b class="num">${esc(d.tid)}</b><div class="muted small">${esc(d.name)}</div></div>`,
        `<div class="col-item">${karamadCell}</div>`,
        `${numHtml(d.tq)} <span class="muted small">${esc(d.unit)}</span>`,
        calcCell,
        `${numHtml(d.bq)}${d.unit !== '—' && Number.isFinite(d.bq) ? ` <span class="muted small">${esc(d.unit)}</span>` : ''}`,
        diffCell,
        `${numHtml(d.ta, 2)}<br><span class="muted small">${numHtml(d.ba, 2)}</span>`,
        `<div class="col-diag">${diagHtml}</div>`
      ];
    });

    const compareHtml = `
      <div class="scroll compare-table">
        ${tableHtml(
          ['کالا در جامع تجارت', 'کالا در کارآمد', 'مقدار تجارت', 'تعداد کارآمد × ضریب', 'تبدیل‌شده', 'اختلاف', 'مبلغ تجارت / کارآمد', 'تشخیص'],
          compareRows
        )}
      </div>
    `;

    return warn + cards + linkBar + compareHtml;
  }

  function renderQuality() {
    const box = $('qualityContent');
    if (!quality.items) {
      box.innerHTML = '<div class="panel"><div class="empty">پس از بارگذاری فایل‌ها، فهرست اصلاحات و کنترل سلامت اینجا نمایش داده می‌شود.</div></div>';
      return;
    }

    const { items, bu, trade, headers, buy, pendingHeaders } = quality;
    const qtyBad = buy.filter(b => !Number.isFinite(numVal(b[14])) || Math.abs(numVal(b[12]) * numVal(b[9]) + (Number.isFinite(numVal(b[13])) ? numVal(b[13]) : 0) - numVal(b[14])) > 1e-4);
    const orphans = headers.filter(h => !bu.has(invKey(h[1], h[2], h[5])));
    const docMap = new Map((data.docs || []).map(r => [norm(r[0]), r]));
    const docDiff = data.docs ? [...groupBy(trade, t => norm(t[0]))].filter(([i, arr]) => !docMap.has(i) || Math.abs(sum(arr, t => numVal(t[11])) - numVal(docMap.get(i)[5])) > 1) : [];

    const fixLabel = {
      wrong_factor: '<span class="tag red">مغایرت ضریب</span>',
      missing_factor: '<span class="tag red">ضریب ثبت‌نشده</span>',
      missing_id: '<span class="tag amber">شناسه کالا</span>'
    };

    box.innerHTML = `
      <div class="kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr))">
        <div class="kpi" style="--accent:#c0282f"><span>اقلام نیازمند اصلاح در کارآمد</span><strong>${fmt(itemFixes.length)}</strong><small>ضریب یا شناسه کالا</small></div>
        <div class="kpi" style="--accent:#a86207"><span>فاکتورهای سندنشده</span><strong>${fmt(pendingHeaders.length)}</strong><small>از ${fmt(headers.length)} فاکتور خرید</small></div>
        <div class="kpi" style="--accent:#0b8764"><span>کالاهای پایه بارگذاری‌شده</span><strong>${fmt(items.size)}</strong><small>در اطلاعات پایه کالا</small></div>
        <div class="kpi" style="--accent:#1b5e9a"><span>خطای ساختاری فایل‌ها</span><strong>${fmt(qtyBad.length + orphans.length + docDiff.length)}</strong><small>فرمول، سربرگ یا جمع اسناد</small></div>
      </div>

      <div class="panel">
        <div class="panel-top">
          <div>
            <h3>فهرست اصلاحات اطلاعات پایه کالا در کارآمد</h3>
            <p class="muted small">کالاهایی که ضریب یا شناسه جامع تجارت آن‌ها با اسناد فعلی هم‌خوانی ندارد.</p>
          </div>
          <span class="tag ${itemFixes.length ? 'red' : 'green'}">${itemFixes.length ? fmt(itemFixes.length) + ' مورد' : 'بدون مغایرت'}</span>
        </div>
        <div class="scroll">
          ${tableHtml(
            ['نوع اصلاح', 'کد و نام کالا در کارآمد', 'شناسه در سند تجارت', 'واحد تجارت', 'ضریب/شناسه فعلی در اطلاعات پایه', 'پیشنهاد از روی سند', 'شماره سند', 'توضیح'],
            itemFixes.map(f => [
              fixLabel[f.type] || esc(f.type),
              `<b class="num">${esc(f.code)}</b> — ${esc(f.name)}`,
              `<span class="num">${esc(f.tradeId)}</span>`,
              esc(f.unit),
              `<span class="num">${esc(f.current)}</span>`,
              `<b class="num" style="color:var(--green)">${esc(f.suggested)}</b>${f.suggestedFactor ? `<div class="small" style="color:var(--green)">ضریب: <b class="num">${esc(f.suggestedFactor)}</b></div>` : ''}`,
              `<span class="num">${esc(f.docs)}</span>`,
              esc(f.note)
            ])
          )}
        </div>
      </div>

      <div class="panel">
        <div class="panel-top">
          <div>
            <h3>فاکتورهای خرید سندنشده در کارآمد</h3>
            <p class="muted small">فاکتورهایی که هنوز تاریخ یا شماره سند حسابداری برای آن‌ها ثبت نشده است.</p>
          </div>
          <span class="tag ${pendingHeaders.length ? 'amber' : 'green'}">${fmt(pendingHeaders.length)} فاکتور</span>
        </div>
        <div class="scroll">
          ${tableHtml(
            ['شعبه', 'شماره فاکتور', 'تأمین‌کننده', 'تاریخ خرید', 'فاکتور تأمین‌کننده', 'مبلغ (ریال)', 'علت'],
            pendingHeaders.map(h => [
              esc(h[1]),
              `<b class="num">${esc(h[2])}</b>`,
              esc(h[6]),
              esc(h[4]),
              `<span class="num">${esc(h[3] || '—')}</span>`,
              numHtml(numVal(h[7])),
              `<span class="tag amber">${esc(postingIssue(h))}</span>`
            ])
          )}
        </div>
      </div>
    `;
  }

  function renderSettings() {
    const sellers = [...new Map(results.map(r => [r.s, r.sname]))];
    $('supplierRules').innerHTML = sellers.length
      ? tableHtml(
          ['تأمین‌کننده', 'شناسه ملی', 'کدهای کارآمد'],
          sellers.map(([s, n]) => {
            const codes = getSupplierCodes(s, data.suppliers, n, quality.headers || data.headers);
            return [
              `<b>${esc(n)}</b>`,
              `<span class="num">${esc(s)}</span>`,
              `<input type="text" dir="ltr" style="width:220px" value="${esc(codes.join(', '))}" data-seller="${esc(s)}">`
            ];
          })
        )
      : '<div class="empty">پس از بارگذاری فایل‌ها، فهرست تأمین‌کنندگان اینجا نمایش داده می‌شود.</div>';

    $('supplierRules').querySelectorAll('input[data-seller]').forEach(inp => {
      inp.addEventListener('change', () => {
        const s = inp.dataset.seller;
        const vals = inp.value.split(/[,،;\s]+/).map(norm).filter(Boolean);
        if (vals.length) supplierMaps[s] = vals;
        else delete supplierMaps[s];
        run();
      });
    });

    const q = norm($('ruleSearch').value);
    const items = quality.items || new Map();
    const relevantCodes = new Set([
      ...Object.keys(overrides),
      ...itemFixes.map(f => f.code)
    ]);

    let list = [...relevantCodes].map(code => {
      const it = items.get(code);
      const fix = itemFixes.find(f => f.code === code);
      const ov = overrides[code] || {};
      return {
        code,
        name: it?.[1] || fix?.name || '—',
        baseId: norm(it?.[7]),
        baseFactor: numVal(it?.[8]),
        ovId: ov.tradeId || '',
        ovFactor: ov.factor ?? '',
        suggested: fix?.suggested || '—'
      };
    });

    if (q) {
      const extraFromItems = [...items.values()]
        .filter(r => !relevantCodes.has(norm(r[0])) && norm([r[0], r[1], r[7]].join(' ')).includes(q))
        .slice(0, 30)
        .map(r => ({
          code: norm(r[0]),
          name: r[1],
          baseId: norm(r[7]),
          baseFactor: numVal(r[8]),
          ovId: overrides[norm(r[0])]?.tradeId || '',
          ovFactor: overrides[norm(r[0])]?.factor ?? '',
          suggested: '—'
        }));
      list = list.filter(x => norm([x.code, x.name, x.baseId, x.ovId].join(' ')).includes(q)).concat(extraFromItems);
    }

    $('ruleTable').innerHTML = list.length
      ? tableHtml(
          ['کد و نام کالا', 'شناسه پایه کارآمد', 'ضریب پایه کارآمد', 'پیشنهاد سند', 'شناسه موقت', 'ضریب موقت'],
          list.map(x => [
            `<b class="num">${esc(x.code)}</b> — ${esc(x.name)}`,
            `<span class="num">${esc(x.baseId || 'خالی')}</span>`,
            `<span class="num">${fmtFactor(x.baseFactor)}</span>`,
            `<span class="num" style="color:var(--green);font-weight:700">${esc(x.suggested)}</span>`,
            `<input type="text" dir="ltr" style="width:155px" placeholder="${esc(x.baseId || '۱۳ رقم')}" value="${esc(x.ovId)}" data-ov-id="${esc(x.code)}">`,
            `<input type="number" step="any" min="0" dir="ltr" style="width:110px" placeholder="${fmtFactor(x.baseFactor)}" value="${x.ovFactor !== '' && good(numVal(x.ovFactor)) ? cleanFloat(numVal(x.ovFactor)) : ''}" data-ov-fac="${esc(x.code)}">`
          ])
        )
      : '<div class="empty">در حال حاضر کالای نیازمند اصلاح موقت وجود ندارد. برای جستجوی هر کالا، کد یا نام آن را در کادر بالا وارد کنید.</div>';

    $('ruleTable').querySelectorAll('input[data-ov-id]').forEach(inp => {
      inp.addEventListener('change', () => {
        const code = inp.dataset.ovId;
        const val = norm(inp.value);
        overrides[code] = { ...(overrides[code] || {}), tradeId: val };
        if (!overrides[code].tradeId && !good(numVal(overrides[code].factor))) delete overrides[code];
        run();
      });
    });

    $('ruleTable').querySelectorAll('input[data-ov-fac]').forEach(inp => {
      inp.addEventListener('change', () => {
        const code = inp.dataset.ovFac;
        const val = numVal(inp.value);
        overrides[code] = { ...(overrides[code] || {}), factor: good(val) ? val : '' };
        if (!overrides[code].tradeId && !good(numVal(overrides[code].factor))) delete overrides[code];
        run();
      });
    });
  }

  function downloadFile(content, filename, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function csvCell(v) {
    let s = String(typeof v === 'number' && !Number.isFinite(v) ? '' : v ?? '');
    if (/^[\s]*[=+@\-]/.test(s) && !/^[-+]?\d+(\.\d+)?$/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function exportResultsCsv() {
    const rows = [
      ['تأمین‌کننده', 'اسناد تجارت', 'صورتحساب', 'مرجع', 'روش تطبیق', 'شعبه', 'شماره فاکتور کارآمد', 'تاریخ خرید', 'فاکتور تأمین‌کننده', 'مبلغ تجارت', 'مبلغ کارآمد', 'اختلاف ریالی', 'وضعیت', 'وضعیت سند حسابداری'],
      ...filteredResults().map(r => [
        r.sname, r.docs.join(' '), r.invoice, r.ref, r.matchType || '—',
        r.chosen?.[1], r.chosen?.[2], r.chosen?.[4], r.chosen?.[3],
        r.amount, r.buyAmount, r.delta,
        STATUS_TEXT[r.status] || r.status,
        r.chosen ? (r.accountingIssue || 'سندشده') : 'نامشخص'
      ])
    ];
    downloadFile('\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'ntsw-reconciliation.csv', 'text/csv;charset=utf-8');
  }

  function exportFixesCsv() {
    const rows = [
      ['نوع اصلاح', 'کد کالا', 'نام کالا', 'شناسه جامع تجارت', 'واحد تجارت', 'مقدار فعلی کارآمد', 'مقدار پیشنهادی', 'شماره سند', 'توضیح'],
      ...itemFixes.map(f => [
        f.type === 'wrong_factor' ? 'مغایرت ضریب' : f.type === 'missing_factor' ? 'ضریب ثبت‌نشده' : 'شناسه کالا',
        f.code, f.name, f.tradeId, f.unit, f.current,
        f.suggested + (f.suggestedFactor ? ` | ضریب: ${f.suggestedFactor}` : ''),
        f.docs, f.note
      ])
    ];
    downloadFile('\ufeff' + rows.map(r => r.map(csvCell).join(',')).join('\r\n'), 'ntsw-item-fixes.csv', 'text/csv;charset=utf-8');
  }

  function loadSavedSettings() {
    try {
      const raw = localStorage.getItem('taminkala-ntsw-v2');
      if (!raw) return;
      const s = JSON.parse(raw);
      overrides = s.overrides || {};
      supplierMaps = s.supplierMaps || {};
      if (s.tol !== undefined) $('tol').value = s.tol;
    } catch (e) {}
  }

  function saveSettings() {
    try {
      localStorage.setItem('taminkala-ntsw-v2', JSON.stringify({
        overrides,
        supplierMaps,
        tol: $('tol').value
      }));
      showToast('تنظیمات با موفقیت ذخیره شد.');
    } catch (e) {
      showToast('ذخیره‌سازی انجام نشد؛ می‌توانید خروجی JSON بگیرید.');
    }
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
  ['dragenter', 'dragover'].forEach(ev => dz.addEventListener(ev, e => {
    e.preventDefault();
    dz.classList.add('drag');
  }));
  ['dragleave', 'drop'].forEach(ev => dz.addEventListener(ev, e => {
    e.preventDefault();
    dz.classList.remove('drag');
  }));
  dz.addEventListener('drop', e => {
    if (e.dataTransfer?.files?.length) ingestFiles(e.dataTransfer.files);
  });

  $('btnRun').addEventListener('click', () => {
    if (run()) switchTab('results');
  });

  $('btnClear').addEventListener('click', () => {
    if (!Object.keys(data).length) return;
    if (!confirm('فایل‌های بارگذاری‌شده پاک شوند؟')) return;
    data = {};
    fileNames = {};
    manualLinks = {};
    logs = [];
    refreshUploads();
    run();
  });

  $('btnClearLog').addEventListener('click', () => {
    logs = [];
    refreshUploads();
  });

  $('search').addEventListener('input', renderResults);
  $('supplierFilter').addEventListener('change', renderResults);
  $('statusFilter').addEventListener('change', renderResults);
  $('tol').addEventListener('change', () => run());
  $('btnExport').addEventListener('click', exportResultsCsv);
  $('btnExportFixes').addEventListener('click', exportFixesCsv);
  $('ruleSearch').addEventListener('input', renderSettings);

  $('btnResetOverrides').addEventListener('click', () => {
    if (!Object.keys(overrides).length) return;
    overrides = {};
    run();
    showToast('اصلاحات موقت پاک شدند.');
  });

  $('btnSaveSettings').addEventListener('click', saveSettings);
  $('btnDownloadSettings').addEventListener('click', () => {
    downloadFile(JSON.stringify({ overrides, supplierMaps, tol: $('tol').value }, null, 2), 'ntsw-settings.json', 'application/json');
  });
  $('settingsFile').addEventListener('change', async e => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const s = JSON.parse(await f.text());
      overrides = s.overrides || {};
      supplierMaps = s.supplierMaps || {};
      if (s.tol !== undefined) $('tol').value = s.tol;
      run();
      showToast('تنظیمات بارگذاری شد.');
    } catch (err) {
      showToast('فایل تنظیمات معتبر نیست.');
    }
    e.target.value = '';
  });

  loadSavedSettings();
  refreshUploads();
  run();
})();
