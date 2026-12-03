(function () {
  'use strict';
  document.documentElement.classList.add('js');
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var STEMS = window.STEMS, EL = window.ELEMENTS, ORDER = window.STEM_ORDER;
  var GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';

  /* ---------------- 表單 ---------------- */
  var state = { cal: 'solar', place: '香港', tz: 'Asia/Hong_Kong', dst: false, dstManual: false };
  var ySel = $('#y'), mSel = $('#m'), dSel = $('#d'), hSel = $('#hh'), miSel = $('#mm');
  var LUNAR_M = ['正月', '二月', '三月', '四月', '五月', '六月', '七月', '八月', '九月', '十月', '十一月', '十二月'];
  var LUNAR_D = ['初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十', '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十', '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十'];

  function opt(sel, ph, items, keep) {
    var cur = keep ? sel.value : '';
    sel.innerHTML = '';
    var o = new Option(ph, ''); o.disabled = true; o.hidden = true; sel.add(o);
    items.forEach(function (it) { sel.add(new Option(it[1], it[0])); });
    sel.value = cur && items.some(function (it) { return String(it[0]) === cur; }) ? cur : '';
    sel.classList.toggle('is-empty', !sel.value);
  }
  var thisYear = new Date().getFullYear();
  var years = []; for (var yy = thisYear; yy >= 1930; yy--) years.push([yy, yy + ' 年']);
  opt(ySel, '年', years);
  function fillMonths() {
    var items = [];
    for (var i = 1; i <= 12; i++) items.push([i, state.cal === 'lunar' ? LUNAR_M[i - 1] : i + ' 月']);
    opt(mSel, '月', items, false);
  }
  function fillDays(keep) {
    var n = 31;
    if (state.cal === 'solar' && ySel.value && mSel.value) n = new Date(+ySel.value, +mSel.value, 0).getDate();
    if (state.cal === 'lunar') n = 30;
    var items = [];
    for (var i = 1; i <= n; i++) items.push([i, state.cal === 'lunar' ? LUNAR_D[i - 1] : i + ' 日']);
    opt(dSel, '日', items, keep);
  }
  var hours = [], mins = [];
  for (var h = 0; h < 24; h++) hours.push([h, (h < 10 ? '0' : '') + h]);
  for (var mm = 0; mm < 60; mm++) mins.push([mm, (mm < 10 ? '0' : '') + mm]);
  opt(hSel, '時', hours); opt(miSel, '分', mins);
  fillMonths(); fillDays();

  [ySel, mSel, dSel, hSel, miSel].forEach(function (s) {
    s.addEventListener('change', function () {
      s.classList.remove('is-empty');
      if (s === ySel || s === mSel) fillDays(true);
      clearErr(); autoDst();
    });
  });

  // 曆法切換
  var tabLine = $('.tab-line');
  function moveTabLine() {
    var on = $('.tab.is-on');
    tabLine.style.width = on.offsetWidth + 'px';
    tabLine.style.transform = 'translateX(' + on.offsetLeft + 'px)';
  }
  $$('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      if (t.classList.contains('is-on')) return;
      $$('.tab').forEach(function (x) { x.classList.toggle('is-on', x === t); x.setAttribute('aria-selected', x === t); });
      state.cal = t.dataset.cal;
      $('#leap-wrap').hidden = state.cal !== 'lunar';
      fillMonths(); fillDays(); clearErr(); moveTabLine(); autoDst();
    });
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(moveTabLine);
  window.addEventListener('resize', moveTabLine); moveTabLine();
  $('#leap').addEventListener('change', autoDst);

  // 不知道時間
  $('#notime').addEventListener('change', function () {
    var off = this.checked;
    hSel.disabled = miSel.disabled = off;
    $('#f-time').classList.toggle('is-disabled', off);
    autoDst();
  });

  /* ---------------- 出生地面板 ---------------- */
  var PLACES = [
    ['香港', 'Asia/Hong_Kong'], ['澳門', 'Asia/Macau'], ['中國內地', 'Asia/Shanghai'], ['台灣', 'Asia/Taipei'],
    ['新加坡', 'Asia/Singapore'], ['馬來西亞', 'Asia/Kuala_Lumpur'], ['英國', 'Europe/London'],
    ['美國東岸', 'America/New_York'], ['美國西岸', 'America/Los_Angeles'],
    ['加拿大（多倫多）', 'America/Toronto'], ['加拿大（溫哥華）', 'America/Vancouver'],
    ['澳洲（悉尼）', 'Australia/Sydney'], ['澳洲（墨爾本）', 'Australia/Melbourne'], ['其他地區', '']
  ];
  var sheet = $('#sheet'), list = $('#place-list'), dstBtn = $('#dst-toggle'), tzOther = $('#tz-other');
  PLACES.forEach(function (p) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'place fb'; b.textContent = p[0]; b.dataset.name = p[0]; b.dataset.tz = p[1];
    b.addEventListener('click', function () { pickPlace(p[0], p[1]); });
    list.appendChild(b);
  });
  try {
    var zones = Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : [];
    zones.forEach(function (z) { tzOther.add(new Option(z.replace(/_/g, ' '), z)); });
    tzOther.value = 'Asia/Hong_Kong';
  } catch (e) { }
  tzOther.addEventListener('change', function () { state.tz = tzOther.value; $('#place-name').textContent = tzOther.value.replace(/_/g, ' '); });

  function pickPlace(name, tz) {
    state.place = name;
    $$('.place', list).forEach(function (x) { x.classList.toggle('is-on', x.dataset.name === name); });
    $('#other-wrap').hidden = name !== '其他地區';
    if (name === '其他地區') { state.tz = tzOther.value || 'UTC'; $('#place-name').textContent = state.tz.replace(/_/g, ' '); }
    else { state.tz = tz; $('#place-name').textContent = name; }
    state.dstManual = false;
    if (name !== '香港') setDst(false);
    autoDst();
  }
  function setDst(on) { state.dst = on; dstBtn.setAttribute('aria-checked', on ? 'true' : 'false'); }
  dstBtn.addEventListener('click', function () { state.dstManual = true; setDst(!state.dst); });
  function autoDst() {
    if (state.place !== '香港' || state.dstManual || !window.Engine) return;
    var y = +ySel.value, m = +mSel.value, d = +dSel.value;
    if (!y || !m || !d) return setDst(false);
    var s = Engine.toSolar(state.cal, y, m, d, $('#leap').checked);
    setDst(!!(s && !$('#notime').checked && Engine.isHKDst(s.y, s.m, s.d)));
  }
  pickPlace('香港', 'Asia/Hong_Kong');

  var lastFocus = null;
  function openSheet() {
    lastFocus = document.activeElement;
    sheet.hidden = false;
    requestAnimationFrame(function () { requestAnimationFrame(function () { sheet.classList.add('is-open'); }); });
    setTimeout(function () { var on = $('.place.is-on', list) || $('.place', list); on && on.focus(); }, 60);
  }
  function closeSheet() {
    sheet.classList.remove('is-open');
    setTimeout(function () { sheet.hidden = true; lastFocus && lastFocus.focus(); }, reduce ? 0 : 320);
  }
  $('#place-btn').addEventListener('click', openSheet);
  $$('[data-close]', sheet).forEach(function (x) { x.addEventListener('click', closeSheet); });
  sheet.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  /* ---------------- 驗證及提交 ---------------- */
  function clearErr() { $('#err-date').textContent = ''; }
  function shake(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
  $('#form').addEventListener('submit', function (e) {
    e.preventDefault();
    var miss = [ySel, mSel, dSel].filter(function (s) { return !s.value; });
    var noTime = $('#notime').checked;
    var missT = noTime ? [] : [hSel, miSel].filter(function (s) { return !s.value; });
    if (miss.length) { $('#err-date').textContent = '請選擇出生日期'; shake($('#f-date')); return; }
    if (missT.length) { shake($('#f-time')); toast('請選擇出生時間，或剔選「不知道」'); return; }
    var go = $('#go');
    go.classList.add('is-busy'); go.querySelector('.go-text').textContent = '排盤中';
    whenReady(function () {
      var res = Engine.compute({
        cal: state.cal, y: +ySel.value, m: +mSel.value, d: +dSel.value, leap: $('#leap').checked,
        timeKnown: !noTime, h: +hSel.value, mi: +miSel.value, tz: state.tz, dst: state.dst
      });
      setTimeout(function () {
        go.classList.remove('is-busy'); go.querySelector('.go-text').textContent = '查看我的日干';
        if (res.error) {
          $('#err-date').textContent = state.cal === 'lunar' ? '這一年的農曆沒有這一日，請再檢查（閏月要另外剔選）' : '沒有這一日，請再檢查';
          shake($('#f-date')); return;
        }
        runReveal(res);
      }, reduce ? 0 : 500);
    });
  });
  function whenReady(cb) {
    if (window.Engine && window.Solar) return cb();
    var t = setInterval(function () { if (window.Engine && window.Solar) { clearInterval(t); cb(); } }, 50);
  }

  /* ---------------- 排盤揭曉 ---------------- */
  var current = null;
  function applyElement(stem) {
    var e = EL[STEMS[stem].el], r = document.documentElement.style;
    r.setProperty('--el', e.color); r.setProperty('--el-dark', e.dark); r.setProperty('--el-ink', e.ink);
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = e.color;
  }
  function runReveal(res) {
    current = res;
    applyElement(res.stem);
    renderResult(res);
    if (reduce) { showResult(); return; }
    var rv = $('#reveal');
    rv.classList.remove('is-wash', 'is-out');
    var cols = $$('.pc', rv);
    var vals = [res.year, res.month, res.day, res.time || '？？'];
    cols.forEach(function (c) { c.classList.remove('is-locked', 'is-hero'); c.classList.add('is-rolling'); });
    rv.hidden = false;
    var timers = cols.map(function (c) {
      return setInterval(function () {
        $('.pg', c).textContent = GAN[Math.floor(Math.random() * 10)];
        $('.pz', c).textContent = ZHI[Math.floor(Math.random() * 12)];
      }, 70);
    });
    cols.forEach(function (c, i) {
      setTimeout(function () {
        clearInterval(timers[i]);
        var v = vals[i];
        $('.pg', c).textContent = v.charAt(0); $('.pz', c).textContent = v.charAt(1);
        c.classList.remove('is-rolling'); c.classList.add('is-locked');
      }, 520 + i * 240);
    });
    setTimeout(function () {
      var day = $('.is-day .pg', rv).getBoundingClientRect();
      rv.style.setProperty('--cx', (day.left + day.width / 2) + 'px');
      rv.style.setProperty('--cy', (day.top + day.height / 2) + 'px');
      $('.is-day', rv).classList.add('is-hero');
      rv.classList.add('is-wash');
    }, 520 + 4 * 240 + 260);
    setTimeout(function () {
      showResult();
      rv.classList.add('is-out');
      setTimeout(function () { rv.hidden = true; }, 380);
    }, 520 + 4 * 240 + 260 + 900);
  }
  function showResult() {
    $('#intro').hidden = true; $('#result').hidden = false;
    window.scrollTo(0, 0);
    $('#cue').classList.remove('is-gone');
    observeSections();
  }

  /* ---------------- 結果頁 ---------------- */
  function cropBox(stem) {
    var cx = (window.ILLUS_CX[stem] || 202), size = 300;
    var x = Math.max(0, Math.min(405 - size, cx - size / 2));
    return x + ' 60 ' + size + ' ' + size;
  }
  function svgFor(stem, vb, label) {
    return '<svg viewBox="' + (vb || '0 0 405 400') + '" xmlns="http://www.w3.org/2000/svg"' +
      (label ? ' role="img" aria-label="' + label + '"' : ' aria-hidden="true"') + '>' + window.ILLUS[stem] + '</svg>';
  }
  function thumb(stem) { return '<span class="thumb">' + svgFor(stem, cropBox(stem)) + '</span>'; }

  function renderResult(res) {
    var s = STEMS[res.stem];
    $('#r-stem').textContent = res.stem;
    $('#r-name').textContent = res.stem + s.el;
    $('#r-title').textContent = s.yy + '．' + s.title;
    $('#r-kw').textContent = s.kw;
    $('#r-art').innerHTML = svgFor(res.stem, '0 30 405 330', res.stem + s.el + '的插畫角色');
    var cols = [['年', res.year], ['月', res.month], ['日．你', res.day], ['時', res.time || '？？']];
    $('#r-pillars').innerHTML = cols.map(function (c, i) {
      return '<div class="pc' + (i === 2 ? ' is-day' : '') + '"><span class="pl">' + c[0] + '</span><span class="pg">' + c[1].charAt(0) + '</span><span class="pz">' + c[1].charAt(1) + '</span></div>';
    }).join('');
    $('#r-you').textContent = res.stem + s.el + '的你';
    $('#r-lines').innerHTML = s.lines.map(function (l) {
      return '<div class="line-item"><div class="line-k">' + l[0] + '</div><p class="line-v">' + l[1] + '</p></div>';
    }).join('');
    var m = STEMS[s.mate];
    $('#r-mate').innerHTML = thumb(s.mate) + '<span><span class="mate-name">' + s.mate + m.el + '．' + m.title + '</span><span class="mate-q" style="display:block">你身邊有' + s.mate + m.el + '的朋友嗎？</span></span>';
    $('#r-mate').onclick = function () { openDex(s.mate, true); };
    renderDex(res.stem);
  }

  function renderDex(open) {
    var groups = ['木', '火', '土', '金', '水'];
    $('#dex-list').innerHTML = groups.map(function (g) {
      var stems = ORDER.filter(function (k) { return STEMS[k].el === g; });
      return '<div class="dex-group" data-g="' + g + '"><div class="dex-gname"><i style="background:' + EL[g].color + '"></i>' + g + '行</div>' +
        '<div class="dex-row">' + stems.map(function (k) {
          return '<button type="button" class="dex-item fb" data-k="' + k + '" aria-expanded="false" style="--c:' + EL[g].color + '">' + thumb(k) +
            '<span><span class="dex-n">' + k + g + '</span><span class="dex-t">' + STEMS[k].title + '</span></span></button>';
        }).join('') + '</div><div class="dex-more"><div><div class="dex-body"></div></div></div></div>';
    }).join('');
    $$('.dex-item').forEach(function (b) { b.addEventListener('click', function () { openDex(b.dataset.k); }); });
    openDex(open, false, true);
  }
  function openDex(k, scroll, force) {
    var btn = $('.dex-item[data-k="' + k + '"]');
    var wasOn = btn.classList.contains('is-on');
    $$('.dex-item').forEach(function (b) { b.classList.remove('is-on'); b.setAttribute('aria-expanded', 'false'); });
    $$('.dex-more').forEach(function (m) { m.classList.remove('is-open'); });
    if (wasOn && !force && !scroll) return;
    var s = STEMS[k], grp = btn.closest('.dex-group');
    $('.dex-body', grp).innerHTML = '<div class="dex-kw">' + s.kw + '</div>' + s.lines.map(function (l) {
      return '<div class="dex-line"><span>' + l[0] + '</span><span>' + l[2] + '</span></div>';
    }).join('');
    btn.classList.add('is-on'); btn.setAttribute('aria-expanded', 'true');
    $('.dex-more', grp).classList.add('is-open');
    if (scroll) {
      var dex = $('#dex'); dex.classList.add('is-in');
      setTimeout(function () { grp.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); }, 60);
    }
  }

  window.addEventListener('scroll', function () {
    if (window.scrollY > 40) $('#cue').classList.add('is-gone');
  }, { passive: true });
  $('#cue').addEventListener('click', function () {
    var t = $('#hero').nextElementSibling;
    t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  });

  var io = null;
  function observeSections() {
    var secs = $$('.reveal-sec');
    if (!('IntersectionObserver' in window) || reduce) { secs.forEach(function (s) { s.classList.add('is-in'); }); return; }
    if (io) io.disconnect();
    secs.forEach(function (s) { s.classList.remove('is-in'); });
    io = new IntersectionObserver(function (ents) {
      ents.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); } });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    secs.forEach(function (s) { io.observe(s); });
  }

  $('#again').addEventListener('click', function () {
    $('#result').hidden = true; $('#intro').hidden = false;
    var r = document.documentElement.style; ['--el', '--el-dark', '--el-ink'].forEach(function (p) { r.removeProperty(p); });
    var meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = '#FBF8F1';
    window.scrollTo(0, 0); moveTabLine();
  });

  /* ---------------- 分享圖 ---------------- */
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('is-on');
    clearTimeout(toast._t); toast._t = setTimeout(function () { t.classList.remove('is-on'); }, 2200);
  }
  function loadSvgImage(stem) {
    return new Promise(function (ok, bad) {
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="987" viewBox="0 30 405 370">' + window.ILLUS[stem] + '</svg>';
      var img = new Image();
      img.onload = function () { ok(img); };
      img.onerror = bad;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    });
  }
  function makeImage() {
    var res = current, s = STEMS[res.stem], e = EL[s.el], m = STEMS[s.mate];
    var fontsReady = document.fonts ? Promise.all([
      document.fonts.load('900 100px "Noto Serif TC"', res.stem + s.el + s.kw + s.mate + m.el + '最合拍人你又是哪一個字我的日干是'),
      document.fonts.load('700 40px "Noto Serif TC"', s.title + s.yy + '妙禧堂我的日干是最合拍你又是哪一個字＠heymiu.studio')
    ]) : Promise.resolve();
    return Promise.all([loadSvgImage(res.stem), fontsReady]).then(function (r) {
      var img = r[0];
      var c = document.createElement('canvas'); c.width = 1080; c.height = 1920;
      var x = c.getContext('2d');
      x.fillStyle = e.color; x.fillRect(0, 0, 1080, 1920);
      x.drawImage(img, 0, 720, 1080, 987);
      x.drawImage(c, 0, 1700, 1080, 6, 0, 1706, 1080, 214);
      var ink = e.ink, F = '"Noto Serif TC", "Noto Serif CJK TC", "Songti TC", "PMingLiU", serif';
      x.strokeStyle = ink; x.globalAlpha = 0.7; x.lineWidth = 2; x.strokeRect(27, 27, 1026, 1866);
      x.globalAlpha = 0.35; x.strokeRect(38, 38, 1004, 1844); x.globalAlpha = 1;
      x.fillStyle = ink; x.textBaseline = 'alphabetic';
      x.font = '700 44px ' + F; x.textAlign = 'left'; x.fillText('我的日干是', 96, 290);
      x.font = '700 34px ' + F; x.textAlign = 'right'; x.fillText('妙 禧 堂', 984, 288);
      x.textAlign = 'left';
      x.font = '900 190px ' + F; x.fillText(res.stem, 90, 490);
      x.font = '900 76px ' + F; x.fillText(res.stem + s.el, 300, 410);
      x.font = '700 46px ' + F; x.fillText(s.title, 300, 480);
      x.font = '900 54px ' + F; x.fillText(s.kw, 96, 584);
      x.font = '700 42px ' + F; x.fillText('最合拍：' + s.mate + m.el + '人', 96, 646);
      x.globalAlpha = 0.9; x.font = '700 34px ' + F; x.fillText('你又是哪一個字？＠heymiu.studio', 96, 698); x.globalAlpha = 1;
      return new Promise(function (ok) { c.toBlob(function (b) { ok(b); }, 'image/png'); });
    });
  }
  function showShot(blob) {
    var url = URL.createObjectURL(blob);
    $('#shot-img').src = url; $('#shot-dl').href = url;
    $('#shot').hidden = false;
  }
  $('[data-shot-close]').addEventListener('click', function () { $('#shot').hidden = true; });

  function busy(btn, on, label) {
    btn.classList.toggle('is-busy', on);
    var sp = btn.querySelector('span') || btn;
    if (on) { btn.dataset.label = sp.textContent; sp.textContent = label; } else if (btn.dataset.label) sp.textContent = btn.dataset.label;
  }
  $('#share').addEventListener('click', function () {
    var btn = this; busy(btn, true, '生成圖片中');
    makeImage().then(function (blob) {
      busy(btn, false);
      var file = new File([blob], '我的日干.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file] }).catch(function (err) { if (err && err.name !== 'AbortError') showShot(blob); });
      } else { showShot(blob); }
    }).catch(function () { busy(btn, false); toast('圖片生成失敗，請再試一次'); });
  });
  $('#save').addEventListener('click', function () {
    var btn = this; busy(btn, true, '生成圖片中');
    makeImage().then(function (blob) { busy(btn, false); showShot(blob); toast('圖片已生成'); })
      .catch(function () { busy(btn, false); toast('圖片生成失敗，請再試一次'); });
  });
})();
