/* 排盤引擎：依賴 lunar.js（6tail lunar-javascript，MIT）
   規則：23:00 換日（晚子時日柱算翌日）；香港夏令時間按天文台記錄自動扣除；
   年柱、月柱按交節時刻（換算為東八區時間）計算；日柱、時柱用出生地當地標準時間。 */
(function (root) {
  var L = (typeof module !== 'undefined' && module.exports) ? require('./lunar.js') : root;

  // 香港天文台夏令時間記錄（日期，含頭尾）
  var HK_DST = [
    ['1941-06-15', '1941-09-30'], ['1942-01-01', '1945-12-31'],
    ['1946-04-20', '1946-12-01'], ['1947-04-13', '1947-11-30'], ['1948-05-02', '1948-10-31'],
    ['1949-04-03', '1949-10-30'], ['1950-04-02', '1950-10-29'], ['1951-04-01', '1951-10-28'],
    ['1952-04-06', '1952-11-02'], ['1953-04-05', '1953-11-01'], ['1954-03-21', '1954-10-31'],
    ['1955-03-20', '1955-11-06'], ['1956-03-18', '1956-11-04'], ['1957-03-24', '1957-11-03'],
    ['1958-03-23', '1958-11-02'], ['1959-03-22', '1959-11-01'], ['1960-03-20', '1960-11-06'],
    ['1961-03-19', '1961-11-05'], ['1962-03-18', '1962-11-04'], ['1963-03-24', '1963-11-03'],
    ['1964-03-22', '1964-11-01'], ['1965-04-18', '1965-10-17'], ['1966-04-17', '1966-10-16'],
    ['1967-04-16', '1967-10-22'], ['1968-04-21', '1968-10-20'], ['1969-04-20', '1969-10-19'],
    ['1970-04-19', '1970-10-18'], ['1971-04-18', '1971-10-17'], ['1972-04-16', '1972-10-22'],
    ['1973-04-22', '1973-10-21'], ['1973-12-30', '1974-10-20'], ['1975-04-20', '1975-10-19'],
    ['1976-04-18', '1976-10-17'], ['1979-05-13', '1979-10-21']
  ];
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function isHKDst(y, m, d) {
    var k = y + '-' + pad(m) + '-' + pad(d);
    for (var i = 0; i < HK_DST.length; i++) if (k >= HK_DST[i][0] && k <= HK_DST[i][1]) return true;
    return false;
  }

  // 由農曆或公曆輸入取得公曆日期；不存在的日期回傳 null
  function toSolar(cal, y, m, d, leap) {
    try {
      if (cal === 'lunar') {
        var lm = leap ? -m : m;
        var lunar = L.Lunar.fromYmd(y, lm, d);
        if (lunar.getYear() !== y || lunar.getMonth() !== lm || lunar.getDay() !== d) return null;
        var s = lunar.getSolar();
        return { y: s.getYear(), m: s.getMonth(), d: s.getDay() };
      }
      var dt = new Date(Date.UTC(y, m - 1, d));
      if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
      return { y: y, m: m, d: d };
    } catch (e) { return null; }
  }

  function shift(y, m, d, h, mi, minutes) {
    var t = new Date(Date.UTC(y, m - 1, d, h, mi) + minutes * 60000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), mi: t.getUTCMinutes() };
  }

  // 該時區某年的標準時差（分鐘），取一月與七月較小者
  function stdOffset(tz, y) {
    if (!tz || typeof Intl === 'undefined') return 480;
    function off(date) {
      try {
        var p = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(date);
        var g = {}; p.forEach(function (x) { g[x.type] = +x.value; });
        return Math.round((Date.UTC(g.year, g.month - 1, g.day, g.hour, g.minute) - date.getTime()) / 60000);
      } catch (e) { return 480; }
    }
    return Math.min(off(new Date(Date.UTC(y, 0, 15, 12))), off(new Date(Date.UTC(y, 6, 15, 12))));
  }

  function eightChar(t) {
    var ec = L.Solar.fromYmdHms(t.y, t.m, t.d, t.h, t.mi, 0).getLunar().getEightChar();
    ec.setSect(1); // 晚子時（23:00 後）日柱算翌日
    return ec;
  }

  /* input: { cal:'solar'|'lunar', y, m, d, leap, timeKnown, h, mi, tz, dst } */
  function compute(input) {
    var sol = toSolar(input.cal, input.y, input.m, input.d, input.leap);
    if (!sol) return { error: 'date' };
    var h = input.timeKnown ? input.h : 12, mi = input.timeKnown ? input.mi : 0;
    var local = shift(sol.y, sol.m, sol.d, h, mi, input.dst ? -60 : 0); // 當地標準時間
    var tz = input.tz || 'Asia/Hong_Kong';
    var off = (tz === 'Asia/Hong_Kong' || tz === 'Asia/Macau' || tz === 'Asia/Shanghai' || tz === 'Asia/Taipei') ? 480 : stdOffset(tz, local.y);
    var east8 = shift(local.y, local.m, local.d, local.h, local.mi, 480 - off);
    var ecLocal = eightChar(local);
    var ec8 = eightChar(east8);
    var day = ecLocal.getDay();
    return {
      solar: sol,
      year: ec8.getYear(), month: ec8.getMonth(), day: day,
      time: input.timeKnown ? ecLocal.getTime() : null,
      stem: day.charAt(0)
    };
  }

  var api = { compute: compute, isHKDst: isHKDst, toSolar: toSolar };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Engine = api;
})(this);
