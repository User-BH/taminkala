(function () {
  var site = location.protocol + '//' + location.hostname + '/#portal';
  var bimeHeader = document.querySelector('body.sys-bime .header');
  if (bimeHeader && !bimeHeader.querySelector('.sys-back')) {
    var tools = document.createElement('div');
    var tag = bimeHeader.querySelector('.top-tag');
    tools.className = 'sys-tools';
    if (tag) tools.appendChild(tag);
    tools.insertAdjacentHTML(
      'beforeend',
      '<a class="sys-back" href="/" title="بازگشت به فهرست سامانه‌ها"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span>سامانه‌ها</span></a>'
    );
    bimeHeader.appendChild(tools);
  }
  document.querySelectorAll('.sys-back').forEach(function (a) { a.href = site; });

  if (!document.querySelector('meta[name="theme-color"]')) {
    var meta = document.createElement('meta');
    meta.name = 'theme-color';
    meta.content = '#140d13';
    document.head.appendChild(meta);
  }

  if (!document.querySelector('.sys-footer')) {
    var faPlain = new Intl.NumberFormat('fa-IR', { useGrouping: false });
    var startYear = 1405;
    var currentYear = startYear;
    try {
      var raw = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric' }).format(new Date());
      var parsed = parseInt(raw.replace(/[^\d]/g, ''), 10);
      if (parsed > startYear) currentYear = parsed;
    } catch (e) {}
    var yearText = currentYear > startYear
      ? faPlain.format(startYear) + '-' + faPlain.format(currentYear)
      : faPlain.format(startYear);

    var footer = document.createElement('footer');
    footer.className = 'sys-footer';
    footer.innerHTML =
      '<div class="sys-footer-in">' +
        '<span>© <span class="ltr" dir="ltr">' + yearText + '</span> — تمامی حقوق برای شرکت تأمین کالا باختر محفوظ است.</span>' +
        '<span class="sys-credit">طراحی و توسعه: <a href="https://rahvarpeyvand.ir" target="_blank" rel="noopener"><b>شرکت رهوار پیوند داده</b></a></span>' +
      '</div>';
    document.body.appendChild(footer);
  }
})();
