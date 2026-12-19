(function () {
  'use strict';

  var root = document.documentElement;
  var themeKey = 'tkb-theme';

  function saveTheme(v) {
    try { localStorage.setItem(themeKey, v); } catch (e) {}
  }

  function readTheme() {
    try { return localStorage.getItem(themeKey) === 'dark' ? 'dark' : 'light'; } catch (e) { return 'light'; }
  }

  function syncThemeColor() {
    var dark = root.getAttribute('data-theme') === 'dark';
    var scrolled = window.scrollY > 28;
    var color = dark ? '#0b0d12' : (scrolled ? '#f8f7f5' : '#140d13');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && meta.getAttribute('content') !== color) meta.setAttribute('content', color);
    var ms = document.querySelector('meta[name="msapplication-navbutton-color"]');
    if (ms && ms.getAttribute('content') !== color) ms.setAttribute('content', color);
  }

  function applyTheme(theme) {
    if (theme === 'dark') root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    syncThemeColor();
    var btn = document.getElementById('themeBtn');
    if (!btn) return;
    var label = theme === 'dark' ? 'حالت روشن' : 'حالت تاریک';
    btn.setAttribute('aria-label', 'رفتن به ' + label);
    btn.setAttribute('aria-pressed', String(theme === 'dark'));
    var span = btn.querySelector('.t-label');
    if (span) span.textContent = label;
  }

  applyTheme(readTheme());
  var themeBtn = document.getElementById('themeBtn');
  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      applyTheme(next);
    });
  }

  var header = document.querySelector('.site-header');
  var toTop = document.querySelector('.to-top');
  function onScroll() {
    var y = window.scrollY;
    if (header) header.classList.toggle('scrolled', y > 28);
    if (toTop) toTop.classList.toggle('show', y > 680);
    syncThemeColor();
  }
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  var menu = document.getElementById('menu');
  var menuBtn = document.getElementById('menuBtn');
  if (menu && menuBtn) {
    menuBtn.addEventListener('click', function () {
      var open = menu.classList.toggle('open');
      menuBtn.setAttribute('aria-expanded', String(open));
    });
    menu.addEventListener('click', function (e) {
      if (e.target.tagName === 'A') {
        menu.classList.remove('open');
        menuBtn.setAttribute('aria-expanded', 'false');
      }
    });
  }

  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var id = a.getAttribute('href').slice(1);
    var target = id && document.getElementById(id);
    if (!target) return;
    e.preventDefault();
    var pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    var tries = 0;
    var settle = function () {
      var off = target.getBoundingClientRect().top - pad;
      if (Math.abs(off) > 3 && tries++ < 6) {
        window.scrollBy(0, off);
        setTimeout(settle, 120);
      }
    };
    target.scrollIntoView({ behavior: 'smooth' });
    var done = false;
    var finish = function () { if (!done) { done = true; settle(); } };
    if ('onscrollend' in window) window.addEventListener('scrollend', finish, { once: true });
    setTimeout(finish, 1000);
    if (history.replaceState) history.replaceState(null, '', '#' + id);
  });

  if (menu && 'IntersectionObserver' in window) {
    var navLinks = menu.querySelectorAll('a[href^="#"]');
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var hash = '#' + entry.target.id;
        navLinks.forEach(function (a) {
          a.classList.toggle('active', a.getAttribute('href') === hash);
        });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll('main section[id]').forEach(function (sec) { spy.observe(sec); });
  }

  var fa = new Intl.NumberFormat('fa-IR');
  var faPlain = new Intl.NumberFormat('fa-IR', { useGrouping: false });
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function animateCount(el) {
    var end = parseInt(el.getAttribute('data-count'), 10) || 0;
    var suffix = el.getAttribute('data-suffix') || '';
    if (reduceMotion) {
      el.textContent = fa.format(end) + suffix;
      return;
    }
    var t0 = null;
    function tick(t) {
      if (!t0) t0 = t;
      var p = Math.min((t - t0) / 1450, 1);
      el.textContent = fa.format(Math.round(end * (1 - Math.pow(1 - p, 3)))) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  if ('IntersectionObserver' in window && !reduceMotion) {
    var revIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('in');
        entry.target.querySelectorAll('[data-count]').forEach(animateCount);
        revIO.unobserve(entry.target);
      });
    }, { threshold: 0.14 });
    document.querySelectorAll('.reveal').forEach(function (el) { revIO.observe(el); });
  } else {
    document.querySelectorAll('.reveal').forEach(function (el) { el.classList.add('in'); });
    document.querySelectorAll('[data-count]').forEach(function (el) {
      el.textContent = fa.format(+el.getAttribute('data-count')) + (el.getAttribute('data-suffix') || '');
    });
  }

  var later = window.requestIdleCallback
    ? function (fn) { requestIdleCallback(fn, { timeout: 1400 }); }
    : function (fn) { setTimeout(fn, 250); };

  var infra = document.querySelector('.infra');
  var stage = infra && infra.querySelector('.infra-sticky');
  var panoBox = infra && infra.querySelector('.infra-media');
  var panoImg = panoBox && panoBox.querySelector('img');
  var panoBar = infra && infra.querySelector('.infra-progress span');
  if (infra && stage && panoBox && panoImg) {
    var room = 0;
    var panoQueued = false;
    var panoMove = function () {
      panoQueued = false;
      if (!room) return;
      var total = infra.offsetHeight - stage.offsetHeight;
      var prog = Math.min(1, Math.max(0, -infra.getBoundingClientRect().top / total));
      panoImg.style.transform = 'translate3d(' + (-prog * room).toFixed(1) + 'px,0,0)';
      if (panoBar) panoBar.style.setProperty('--p', prog.toFixed(4));
      infra.classList.toggle('moved', prog > 0.04);
    };
    var panoLayout = function () {
      var off = reduceMotion || window.innerHeight < 520;
      infra.classList.toggle('static', off);
      if (off) {
        infra.style.height = '';
        room = 0;
        panoImg.style.transform = '';
        return;
      }
      room = Math.max(0, panoImg.offsetWidth - panoBox.offsetWidth);
      infra.style.height = (stage.offsetHeight + room * 1.15) + 'px';
      panoMove();
    };
    window.addEventListener('scroll', function () {
      if (!panoQueued) {
        panoQueued = true;
        requestAnimationFrame(panoMove);
      }
    }, { passive: true });
    window.addEventListener('resize', panoLayout);
    later(panoLayout);
    panoImg.addEventListener('load', panoLayout);

    var loadPanorama = function () {
      var src = panoImg.getAttribute('data-pano-src');
      if (!src) return;
      panoImg.setAttribute('sizes', panoImg.getAttribute('data-pano-sizes'));
      panoImg.setAttribute('srcset', panoImg.getAttribute('data-pano-srcset'));
      panoImg.src = src;
      panoImg.removeAttribute('data-pano-src');
    };
    if ('IntersectionObserver' in window) {
      var panoObserver = new IntersectionObserver(function (entries) {
        if (entries.some(function (en) { return en.isIntersecting; })) {
          panoObserver.disconnect();
          loadPanorama();
        }
      }, { rootMargin: '320px' });
      panoObserver.observe(stage);
    } else {
      later(loadPanorama);
    }
  }

  var galStrip = document.getElementById('galRail');
  var galThumbs = galStrip ? Array.prototype.slice.call(galStrip.querySelectorAll('.g-thumb')) : [];
  var galStageImg = document.getElementById('galStageImg');
  var galStageTag = document.getElementById('galStageTag');
  var galStageTitle = document.getElementById('galStageTitle');
  var galStageDesc = document.getElementById('galStageDesc');
  var galCounter = document.getElementById('galSlideCounter');
  var galProgress = document.getElementById('galProgress');
  var galPop = document.getElementById('galPop');
  var galActive = 0;
  var galDragged = false;

  if (galStrip && galThumbs.length && galStageImg) {
    var openGalleryModal = function (idx) {
      if (!galPop || !galPop.showModal) return;
      var i = (idx + galThumbs.length) % galThumbs.length;
      galActive = i;
      var fig = galThumbs[i];
      var btn = fig.querySelector('.g-open');
      var im = btn.querySelector('img');
      document.getElementById('gpImg').src = btn.getAttribute('data-full');
      document.getElementById('gpImg').alt = im.alt;
      document.getElementById('gpCap').textContent = fig.getAttribute('data-title') || fig.querySelector('figcaption').textContent;
      document.getElementById('gpCount').textContent = fa.format(i + 1) + ' از ' + fa.format(galThumbs.length);
      if (!galPop.open) galPop.showModal();
    };

    var selectGallery = function (idx, scrollThumb) {
      galActive = (idx + galThumbs.length) % galThumbs.length;
      var fig = galThumbs[galActive];
      var btn = fig.querySelector('.g-open');
      var im = btn.querySelector('img');
      var fullSrc = btn.getAttribute('data-full');
      var pos = fig.getAttribute('data-pos') || '50% 50%';

      galThumbs.forEach(function (t, n) {
        var on = n === galActive;
        t.classList.toggle('is-active', on);
        var b = t.querySelector('.g-open');
        if (b) b.setAttribute('aria-current', on ? 'true' : 'false');
      });

      if (!reduceMotion) galStageImg.classList.add('is-switching');
      setTimeout(function () {
        galStageImg.src = fullSrc;
        galStageImg.alt = im.alt;
        galStageImg.style.objectPosition = pos;
        galStageImg.classList.remove('is-switching');
      }, reduceMotion ? 0 : 120);

      if (galStageTag) galStageTag.textContent = fig.getAttribute('data-tag') || '';
      if (galStageTitle) galStageTitle.textContent = fig.getAttribute('data-title') || '';
      if (galStageDesc) galStageDesc.textContent = fig.getAttribute('data-desc') || '';
      if (galCounter) galCounter.textContent = fa.format(galActive + 1) + ' از ' + fa.format(galThumbs.length);
      if (galProgress) galProgress.style.width = (((galActive + 1) / galThumbs.length) * 100).toFixed(1) + '%';

      if (scrollThumb) {
        fig.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', inline: 'center', block: 'nearest' });
      }
    };

    galThumbs.forEach(function (fig, i) {
      var btn = fig.querySelector('.g-open');
      btn.addEventListener('click', function () {
        if (galDragged) return;
        if (i === galActive) openGalleryModal(i);
        else selectGallery(i, true);
      });
    });

    ['galNext', 'galStageNext'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { selectGallery(galActive + 1, true); });
    });
    ['galPrev', 'galStagePrev'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { selectGallery(galActive - 1, true); });
    });
    ['galStageZoom', 'galOpenFull'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener('click', function () { openGalleryModal(galActive); });
    });
    galStageImg.addEventListener('click', function () { openGalleryModal(galActive); });

    galStrip.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); selectGallery(galActive + 1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); selectGallery(galActive - 1, true); }
    });

    var isDown = false;
    var startX = 0;
    var startLeft = 0;
    galStrip.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'touch') return;
      isDown = true;
      galDragged = false;
      startX = e.clientX;
      startLeft = galStrip.scrollLeft;
      galStrip.classList.add('dragging');
    });
    window.addEventListener('pointermove', function (e) {
      if (!isDown) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 6) galDragged = true;
      galStrip.scrollLeft = startLeft - dx;
    });
    var endDrag = function () {
      if (!isDown) return;
      isDown = false;
      galStrip.classList.remove('dragging');
      setTimeout(function () { galDragged = false; }, 60);
    };
    window.addEventListener('pointerup', endDrag);
    window.addEventListener('pointercancel', endDrag);

    if (galPop && galPop.showModal) {
      galPop.querySelector('.bp-close').addEventListener('click', function () { galPop.close(); });
      galPop.querySelector('.bp-prev').addEventListener('click', function () {
        selectGallery(galActive - 1, false);
        openGalleryModal(galActive);
      });
      galPop.querySelector('.bp-next').addEventListener('click', function () {
        selectGallery(galActive + 1, false);
        openGalleryModal(galActive);
      });
      galPop.addEventListener('click', function (e) { if (e.target === galPop) galPop.close(); });
      galPop.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); selectGallery(galActive + 1, false); openGalleryModal(galActive); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); selectGallery(galActive - 1, false); openGalleryModal(galActive); }
      });
      var gx = null;
      galPop.addEventListener('touchstart', function (e) { gx = e.touches[0].clientX; }, { passive: true });
      galPop.addEventListener('touchend', function (e) {
        if (gx === null) return;
        var dx = e.changedTouches[0].clientX - gx;
        gx = null;
        if (Math.abs(dx) > 50) {
          selectGallery(dx > 0 ? galActive + 1 : galActive - 1, false);
          openGalleryModal(galActive);
        }
      });
    }

    selectGallery(0, false);
  }

  function track(kind, target) {
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/__s', new Blob([JSON.stringify({ k: kind, t: target })], { type: 'application/json' }));
      }
    } catch (e) {}
  }

  if ('IntersectionObserver' in window) {
    var seen = {};
    var secObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var id = entry.target.id;
        if (entry.isIntersecting && !seen[id]) {
          seen[id] = 1;
          track('section', id);
          secObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.35 });
    document.querySelectorAll('main section[id]:not(#home)').forEach(function (sec) {
      secObserver.observe(sec);
    });
  }

  var grid = document.getElementById('brandGrid');
  if (grid) {
    var items = Array.prototype.slice.call(grid.querySelectorAll('.bs-item'));
    var filter = 'همه';
    var visible = items;
    var ratio = function (el) { return parseFloat(el.style.getPropertyValue('--r')) || 1.6; };
    var splitRows = function (list, target) {
      if (!list.length) return [];
      var total = list.reduce(function (sum, el) { return sum + ratio(el); }, 0);
      var count = Math.max(1, Math.round(total / target));
      var rows = [];
      var cur = [];
      var acc = 0;
      list.forEach(function (el, i) {
        cur.push(el);
        acc += ratio(el);
        var left = count - rows.length - 1;
        if (left > 0 && (acc >= total / count - 0.6 || list.length - i - 1 === left)) {
          rows.push(cur);
          cur = [];
          acc = 0;
        }
      });
      if (cur.length) rows.push(cur);
      return rows;
    };
    var layoutBrands = function () {
      visible = items.filter(function (el) {
        return filter === 'همه' || el.getAttribute('data-cat') === filter;
      });
      var spotlight = visible.filter(function (el) { return el.hasAttribute('data-spotlight'); });
      var featured = visible.filter(function (el) { return el.hasAttribute('data-featured') && !el.hasAttribute('data-spotlight'); });
      var rest = visible.filter(function (el) { return !el.hasAttribute('data-featured') && !el.hasAttribute('data-spotlight'); });
      visible = spotlight.concat(featured, rest);

      var phone = grid.clientWidth < 640;
      var rows = [];
      if (phone) {
        if (visible.length) rows.push([visible[0]]);
        rows = rows.concat(splitRows(visible.slice(1), 2.6));
      } else if (visible.length <= 2) {
        if (visible.length) rows.push(visible);
      } else if (visible.length === 3) {
        rows.push([visible[0]]);
        rows.push(visible.slice(1));
      } else {
        rows.push(visible.slice(0, 2));
        rows = rows.concat(splitRows(visible.slice(2), 6.4));
      }

      grid.textContent = '';
      rows.forEach(function (group) {
        var row = document.createElement('div');
        row.className = group.length === 1 ? 'bs-row bs-row-solo' : 'bs-row';
        group.forEach(function (el) { row.appendChild(el); });
        grid.appendChild(row);
      });
      grid.classList.add('rows');
    };
    later(layoutBrands);
    var resizeTimer;
    window.addEventListener('resize', function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(layoutBrands, 150);
    });

    var setFilter = function (nextFilter) {
      filter = nextFilter;
      document.querySelectorAll('.bs-tabs button').forEach(function (btn) {
        var on = btn.getAttribute('data-filter') === nextFilter;
        btn.classList.toggle('on', on);
        btn.setAttribute('aria-pressed', String(on));
      });
      layoutBrands();
    };
    document.querySelectorAll('.bs-tabs button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        setFilter(btn.getAttribute('data-filter'));
      });
    });
    document.querySelectorAll('[data-brand-filter]').forEach(function (link) {
      link.addEventListener('click', function () {
        setFilter(link.getAttribute('data-brand-filter'));
      });
    });

    var pop = document.getElementById('brandPop');
    var brandIndex = 0;
    var showBrand = function (i) {
      brandIndex = (i + visible.length) % visible.length;
      var el = visible[brandIndex];
      var img = el.querySelector('img');
      document.getElementById('bpImg').src = img.getAttribute('data-full') || img.currentSrc || img.src;
      document.getElementById('bpImg').alt = img.alt;
      document.getElementById('bpName').textContent = el.querySelector('b').textContent;
      document.getElementById('bpCo').textContent = el.querySelector('small').textContent;
      document.getElementById('bpTag').textContent = el.getAttribute('data-cat');
      document.getElementById('bpCount').textContent = fa.format(brandIndex + 1) + ' از ' + fa.format(visible.length);
    };
    if (pop && pop.showModal) {
      grid.addEventListener('click', function (e) {
        var el = e.target.closest('.bs-item');
        if (!el) return;
        showBrand(visible.indexOf(el));
        pop.showModal();
        track('brand', el.querySelector('b').textContent);
      });
      pop.querySelector('.bp-close').addEventListener('click', function () { pop.close(); });
      pop.querySelector('.bp-prev').addEventListener('click', function () { showBrand(brandIndex - 1); });
      pop.querySelector('.bp-next').addEventListener('click', function () { showBrand(brandIndex + 1); });
      pop.addEventListener('click', function (e) { if (e.target === pop) pop.close(); });
      pop.addEventListener('keydown', function (e) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); showBrand(brandIndex + 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); showBrand(brandIndex - 1); }
      });
      var tx = null;
      pop.addEventListener('touchstart', function (e) { tx = e.touches[0].clientX; }, { passive: true });
      pop.addEventListener('touchend', function (e) {
        if (tx === null) return;
        var dx = e.changedTouches[0].clientX - tx;
        tx = null;
        if (Math.abs(dx) > 50) showBrand(dx > 0 ? brandIndex + 1 : brandIndex - 1);
      });
    }
  }

  var brTabs = Array.prototype.slice.call(document.querySelectorAll('.branch-tabs [role="tab"]'));
  var brMap = document.getElementById('branchMap');
  var pickBranch = function (tab, focus) {
    brTabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    });
    if (brMap && brMap.getAttribute('src') !== tab.getAttribute('data-map')) {
      brMap.src = tab.getAttribute('data-map');
      brMap.title = 'موقعیت شعبه ' + tab.firstChild.textContent.trim() + ' تأمین کالا باختر روی نقشه نشان';
    }
    if (focus) tab.focus();
  };
  brTabs.forEach(function (tab, i) {
    tab.addEventListener('click', function () {
      pickBranch(tab, false);
      if (i) track('section', 'contact-' + tab.id.replace('tab-', ''));
    });
    tab.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowLeft' ? 1 : e.key === 'ArrowRight' ? -1 : 0;
      if (d) {
        e.preventDefault();
        pickBranch(brTabs[(i + d + brTabs.length) % brTabs.length], true);
      }
    });
  });

  var openEl = document.getElementById('openState');
  if (openEl) {
    try {
      var parts = {};
      new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Tehran',
        weekday: 'short',
        hour: 'numeric',
        minute: 'numeric',
        hourCycle: 'h23'
      }).formatToParts(new Date()).forEach(function (p) { parts[p.type] = p.value; });
      var mins = (+parts.hour % 24) * 60 + +parts.minute;
      var isOpen = parts.weekday !== 'Fri' && mins >= 7 * 60 && mins < 17 * 60;
      openEl.textContent = isOpen ? 'الان باز است' : 'الان بسته است';
      openEl.classList.toggle('is-open', isOpen);
      openEl.hidden = false;
    } catch (e) {}
  }

  var ports = { pichak: 8081, bime: 8082 };
  var hosts = {};
  var onDomain = !/^(\d+\.){3}\d+$|^\[|^localhost$/.test(location.hostname);
  var privateHost = /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.)|^localhost$/.test(location.hostname);
  function portalAddr(name, path) {
    var base = onDomain && hosts[name] ? hosts[name] : location.hostname + ':' + ports[name];
    return base + (path && path !== '/' ? path.replace(/\/$/, '') : '');
  }
  function portalUrl(name, path) {
    return location.protocol + '//' + portalAddr(name) + (path || '/');
  }
  function paintPortal() {
    document.querySelectorAll('[data-portal]').forEach(function (a) {
      a.href = portalUrl(a.getAttribute('data-portal'), a.getAttribute('data-path'));
    });
    document.querySelectorAll('[data-addr]').forEach(function (s) {
      s.textContent = portalAddr(s.getAttribute('data-addr'), s.getAttribute('data-path'));
    });
  }
  paintPortal();
  if (!privateHost) {
    document.querySelectorAll('[data-internal]').forEach(function (el) {
      el.hidden = true;
      el.parentNode.classList.add('solo');
    });
  }
  if (window.fetch) {
    fetch('/ports.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg) return;
        ['pichak', 'bime'].forEach(function (k) { if (+cfg[k]) ports[k] = +cfg[k]; });
        if (cfg.pichak_host) hosts.pichak = cfg.pichak_host;
        paintPortal();
      })
      .catch(function () {});
  }
  document.querySelectorAll('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var url = portalUrl(btn.getAttribute('data-copy'), btn.getAttribute('data-path'));
      var span = btn.querySelector('[data-addr]');
      var old = span ? span.textContent : '';
      var done = function () {
        if (!span || span.hidden) {
          btn.classList.add('copied');
          setTimeout(function () { btn.classList.remove('copied'); }, 1500);
          return;
        }
        span.textContent = 'کپی شد';
        setTimeout(function () { span.textContent = old; }, 1500);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(url).then(done, function () { window.prompt('نشانی را کپی کنید:', url); });
      } else {
        window.prompt('نشانی را کپی کنید:', url);
      }
    });
  });

  var yearEl = document.getElementById('year');
  if (yearEl) {
    var startYear = 1405;
    var currentYear = startYear;
    try {
      var raw = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' }).format(new Date());
      var parsed = parseInt(raw.replace(/[^\d]/g, ''), 10);
      if (parsed > startYear) currentYear = parsed;
    } catch (e) {}
    yearEl.textContent = currentYear > startYear
      ? faPlain.format(startYear) + '-' + faPlain.format(currentYear)
      : faPlain.format(startYear);
  }
})();
