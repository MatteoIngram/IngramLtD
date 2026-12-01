/* Ingram Terminal: historical data for the BDC² index and its constituents.
   Data: data/bdc2.js (index) and data/funds.js (funds), both written by export_data.py. */
(function () {
  "use strict";

  var IX = window.BDC2, FD = window.BDC2_FUNDS;
  var $ = function (id) { return document.getElementById(id); };

  /* ---------- Build securities ---------- */
  var SECS = {};
  var ORDER = ["INDEX"];
  SECS.INDEX = {
    code: "INDEX", ticker: "BDC2 INDEX", name: "Ingram US Non-Traded BDC Index", sponsor: "Ingram Ltd", isIndex: true,
    rows: IX.series.map(function (s) {
      return { date: s.date, px: s.level, dist: null, ret: s.ret, tr: s.level / 10, ds: s.desmoothed };
    })
  };
  FD.funds.forEach(function (f) {
    var cons = (IX.constituents || []).filter(function (c) { return c.code === f.code; })[0] || {};
    SECS[f.code] = {
      code: f.code, ticker: f.code + " US Equity", name: f.fund, sponsor: f.sponsor, isIndex: false, yieldModel: cons.yield,
      rows: f.history.map(function (h) { return { date: h.date, px: h.nav, dist: h.dist, ret: h.ret, tr: h.tr }; })
    };
    ORDER.push(f.code);
  });

  /* ---------- Formatting ---------- */
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function fDate(d) { var p = d.split("-"); return p[2] + " " + MON[+p[1] - 1] + " " + p[0]; }
  function fMon(d) { var p = d.split("-"); return MON[+p[1] - 1] + " " + p[0]; }
  function pct(x, dp) { return x == null || isNaN(x) ? "–" : (x * 100).toFixed(dp == null ? 2 : dp) + "%"; }
  function sPct(x, dp) { return x == null || isNaN(x) ? "–" : (x > 0 ? "+" : "") + pct(x, dp); }
  function num(x, dp) { return x == null || isNaN(x) ? "–" : x.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp }); }
  function cls(x) { return x == null ? "" : x < 0 ? "neg" : x > 0 ? "pos" : ""; }

  /* ---------- Analytics ---------- */
  function totalRet(rows) { // compounded from monthly returns, skipping the first row's return
    var t = 1; for (var i = 1; i < rows.length; i++) if (rows[i].ret != null) t *= 1 + rows[i].ret; return t - 1;
  }
  function window_(sec, endIdx, months) {
    var s = Math.max(0, endIdx - months); return sec.rows.slice(s, endIdx + 1);
  }
  function stats(sec) {
    var r = sec.rows, n = r.length - 1, last = r[n];
    var rets = r.slice(1).map(function (x) { return x.ret; }).filter(function (x) { return x != null; });
    var mean = rets.reduce(function (a, b) { return a + b; }, 0) / rets.length;
    var sd = Math.sqrt(rets.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / (rets.length - 1));
    var peak = -Infinity, mdd = 0;
    r.forEach(function (x) { peak = Math.max(peak, x.tr); mdd = Math.min(mdd, x.tr / peak - 1); });
    var yEnd = r.filter(function (x) { return x.date.slice(0, 4) === String(+last.date.slice(0, 4) - 1) && x.date.slice(5, 7) === "12"; })[0];
    var ytdRows = yEnd ? r.slice(r.indexOf(yEnd)) : r;
    var cum = totalRet(r);
    return {
      last: last, prev: r[n - 1],
      m1: last.ret, ytd: totalRet(ytdRows), y1: totalRet(window_(sec, n, 12)),
      cum: cum, ann: Math.pow(1 + cum, 12 / rets.length) - 1, vol: sd * Math.sqrt(12),
      mdd: mdd, months: rets.length,
      pos: rets.filter(function (x) { return x > 0; }).length,
      yld: last.dist != null ? last.dist * 12 / last.px : null
    };
  }

  /* ---------- State ---------- */
  var state = { sec: "INDEX", fn: "DES", from: null, to: null };
  var allDates = SECS.INDEX.rows.map(function (r) { return r.date; });
  function rowsInRange(sec) {
    var f = state.from, t = state.to;
    return SECS[sec].rows.filter(function (r) { var m = r.date.slice(0, 7); return (!f || m >= f) && (!t || m <= t); });
  }

  /* ---------- Monitor ---------- */
  function renderMonitor() {
    $("monitor").innerHTML = ORDER.map(function (c) {
      var s = SECS[c], st = stats(s);
      return '<button type="button" class="sec' + (c === state.sec ? " is-active" : "") + '" data-sec="' + c + '">' +
        '<span class="sec__code">' + (s.isIndex ? "BDC² INDEX" : c) + '</span>' +
        '<span class="sec__val">' + num(st.last.px, 2) + '</span>' +
        '<span class="sec__name">' + s.name + '</span>' +
        '<span class="sec__chg ' + cls(st.m1) + '">' + sPct(st.m1) + '</span></button>';
    }).join("");
    Array.prototype.forEach.call(document.querySelectorAll(".sec"), function (b) {
      b.addEventListener("click", function () { go(b.dataset.sec, state.fn); });
    });
    var adsLast = SECS.ADS ? SECS.ADS.rows[SECS.ADS.rows.length - 1].date : null;
    $("monNote").textContent = "Data as of " + fDate(IX.asOf) + ". Monthly figures; 1-month total return shown." +
      (adsLast && adsLast < IX.asOf ? " ADS last reported " + fMon(adsLast) + "." : "");
  }

  /* ---------- Header ---------- */
  function renderHeader() {
    var s = SECS[state.sec], st = stats(s);
    $("pTicker").textContent = s.ticker + "  ·  " + s.sponsor;
    $("pTitle").textContent = s.name;
    $("pLast").innerHTML = "<strong>" + num(st.last.px, 2) + "</strong>" +
      '<span class="' + cls(st.m1) + '">' + sPct(st.m1) + " 1M</span> · <span>" + (s.isIndex ? "Level" : "NAV") + ", " + fDate(st.last.date) + "</span>";
    Array.prototype.forEach.call($("fnTabs").children, function (b) {
      var on = b.dataset.fn === state.fn; b.classList.toggle("is-active", on); b.setAttribute("aria-selected", on);
    });
    $("cmpWrap").hidden = state.fn !== "GP" || s.isIndex;
    $("controls").hidden = state.fn === "DES";
    $("pSrc").textContent = s.isIndex
      ? "Source: Ingram Ltd. Equal-weighted total return of the five constituents' Class I shares, base 1,000 at 30 April 2023."
      : "Source: " + s.name + " SEC filings (Class I), compiled by Ingram Ltd. Distributions by record month, including supplemental and special payments.";
  }

  /* ---------- Views ---------- */
  var current = { sheet: "", head: [], body: [] }; // what "Export this view" downloads

  function table(head, body, compact) {
    current.head = head;
    current.body = body.map(function (r) { return r.map(function (c) { return c.v; }); });
    return '<div class="table-wrap table-scroll"><table class="data-table' + (compact ? " data-table--compact" : "") + '"><thead><tr>' +
      head.map(function (h) { return "<th scope=\"col\">" + h + "</th>"; }).join("") + "</tr></thead><tbody>" +
      body.map(function (r) {
        return "<tr>" + r.map(function (c, i) {
          return (i === 0 ? "<th scope=\"row\"" : "<td") + (c.c ? ' class="' + c.c + '"' : "") + ">" + c.t + (i === 0 ? "</th>" : "</td>");
        }).join("") + "</tr>";
      }).join("") + "</tbody></table></div>";
  }

  function viewDES() {
    var s = SECS[state.sec], st = stats(s), ixStats = IX.stats || {};
    var kv = [
      [s.isIndex ? "Index level" : "NAV per share", num(st.last.px, 2)],
      ["1 month", sPct(st.m1)], ["Year to date", sPct(st.ytd)], ["1 year", sPct(st.y1)],
      ["Since " + fMon(s.rows[0].date), sPct(st.cum)], ["Annualised return", pct(st.ann)],
      ["Volatility (annualised)", pct(st.vol)], ["Max drawdown", pct(st.mdd)],
      ["Positive months", st.pos + " of " + st.months],
      s.isIndex ? ["De-smoothed volatility", pct(ixStats["Annualised volatility (de-smoothed)"])]
        : ["Distribution yield", pct(st.yld)],
      s.isIndex ? ["Constituents", "5, equal weight"] : ["Last distribution", "$" + num(st.last.dist, 4)],
      ["Share class", s.isIndex ? "Class I, total return" : "Class I"]
    ];
    current.sheet = s.code + " DES";
    current.head = ["Field", "Value"];
    current.body = kv.map(function (x) { return [x[0], x[1]]; });
    var desc = s.isIndex
      ? "Tracks the total return of five of the largest US non-traded business development companies, equal-weighted and rebuilt monthly from month-end NAVs and distributions in SEC filings."
      : s.name + " is a US non-traded business development company managed by " + s.sponsor + ". It lends mainly to private middle-market companies and offers monthly subscriptions with limited quarterly repurchases. Figures are for Class I shares.";
    return "<p>" + desc + "</p>" +
      '<dl class="kv">' + kv.map(function (x) { return "<div><dt>" + x[0] + "</dt><dd>" + x[1] + "</dd></div>"; }).join("") + "</dl>" +
      '<p class="panel__src">Distribution yield = latest monthly distribution × 12 ÷ NAV. Volatility uses reported monthly returns, which are smoothed by monthly NAV pricing.</p>';
  }

  function viewHP() {
    var s = SECS[state.sec], rows = rowsInRange(state.sec).slice().reverse();
    current.sheet = s.code + " HP";
    if (s.isIndex) {
      return table(["Date", "Index level", "Total return (1M)", "De-smoothed level"], rows.map(function (r) {
        return [{ t: fDate(r.date), v: r.date }, { t: num(r.px, 2), v: r.px }, { t: sPct(r.ret), c: cls(r.ret), v: r.ret }, { t: num(r.ds, 2), v: r.ds }];
      }), true);
    }
    return table(["Date", "NAV", "Distribution", "Total return (1M)", "TR index (100 = Apr 2023)"], rows.map(function (r) {
      return [{ t: fDate(r.date), v: r.date }, { t: num(r.px, 2), v: r.px }, { t: num(r.dist, 4), v: r.dist },
        { t: sPct(r.ret), c: cls(r.ret), v: r.ret }, { t: num(r.tr, 2), v: r.tr }];
    }), true);
  }

  function viewDVD() {
    var s = SECS[state.sec];
    if (s.isIndex) {
      current.sheet = "INDEX DVD"; current.head = ["Fund", "Distribution yield"];
      var rows = ORDER.slice(1).map(function (c) { var st = stats(SECS[c]); return [c, st.yld]; });
      current.body = rows;
      return "<p>The index reinvests distributions. Current distribution yields of the constituents:</p>" +
        table(["Fund", "Distribution yield"], rows.map(function (r) {
          return [{ t: r[0], v: r[0] }, { t: pct(r[1]), v: r[1] }];
        }));
    }
    var rr = rowsInRange(state.sec), byYear = {};
    rr.forEach(function (r) { var y = r.date.slice(0, 4); byYear[y] = (byYear[y] || 0) + (r.dist || 0); });
    var yearLine = Object.keys(byYear).map(function (y) { return y + ": $" + num(byYear[y], 4); }).join(" · ");
    var body = rr.slice().reverse().map(function (r, i, a) {
      var prev = a[i + 1], chg = prev && prev.dist ? r.dist / prev.dist - 1 : null;
      return [{ t: fMon(r.date), v: r.date.slice(0, 7) }, { t: "$" + num(r.dist, 4), v: r.dist },
        { t: chg == null ? "–" : sPct(chg, 1), c: cls(chg), v: chg }, { t: pct(r.dist * 12 / r.px), v: r.dist * 12 / r.px }];
    });
    current.sheet = s.code + " DVD";
    return '<p class="panel__src" style="margin:0 0 10px">Total paid per share in range: ' + yearLine + "</p>" +
      table(["Record month", "Distribution per share", "Change", "Annualised rate"], body, true);
  }

  function viewGP() {
    var s = SECS[state.sec], rows = rowsInRange(state.sec);
    if (rows.length < 2) return "<p>Not enough data in this range.</p>";
    var cmp = !s.isIndex && $("cmp").checked;
    var ixRows = cmp ? rowsInRange("INDEX") : [];
    var base = rows[0].tr, ibase = ixRows.length ? ixRows[0].tr : 1;
    var a = rows.map(function (r) { return { d: r.date, y: r.tr / base * 100 }; });
    var b = ixRows.map(function (r) { return { d: r.date, y: r.tr / ibase * 100 }; });
    var all = a.concat(b).map(function (p) { return p.y; });
    var lo = Math.floor(Math.min.apply(null, all) / 2) * 2, hi = Math.ceil(Math.max.apply(null, all) / 2) * 2;
    if (hi - lo < 4) hi = lo + 4;
    var W = 860, H = 380, L = 48, R = 16, T = 16, B = 34;
    var dates = rows.map(function (r) { return r.date; });
    var x = function (d) { var i = dates.indexOf(d); return L + (i < 0 ? 0 : i) / (dates.length - 1) * (W - L - R); };
    var y = function (v) { return T + (hi - v) / (hi - lo) * (H - T - B); };
    var path = function (pts) { return pts.filter(function (p) { return dates.indexOf(p.d) >= 0; }).map(function (p, i) { return (i ? "L" : "M") + x(p.d).toFixed(1) + " " + y(p.y).toFixed(1); }).join(""); };
    var step = Math.max(1, Math.round((hi - lo) / 5)), g = "";
    for (var v = lo; v <= hi; v += step) g += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + y(v) + '" y2="' + y(v) + '"/><text x="' + (L - 8) + '" y="' + (y(v) + 4) + '" text-anchor="end">' + v + "</text>";
    var every = Math.ceil(dates.length / 8), xl = "";
    dates.forEach(function (d, i) { if (i % every === 0 || i === dates.length - 1) xl += '<text x="' + x(d) + '" y="' + (H - 10) + '" text-anchor="' + (i === dates.length - 1 ? "end" : i === 0 ? "start" : "middle") + '">' + fMon(d) + "</text>"; });
    current.sheet = s.code + " GP";
    current.head = ["Date", s.code + " (rebased 100)"].concat(cmp ? ["BDC2 Index (rebased 100)"] : []);
    current.body = a.map(function (p) {
      var m = b.filter(function (q) { return q.d === p.d; })[0];
      return [p.d, +p.y.toFixed(4)].concat(cmp ? [m ? +m.y.toFixed(4) : null] : []);
    });
    var lastA = a[a.length - 1].y, lastB = b.length ? b[b.length - 1].y : null;
    return '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Total return of ' + s.code + ', rebased to 100">' + g +
      '<line class="axis" x1="' + L + '" x2="' + (W - R) + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/>' + xl +
      (cmp ? '<path class="l2" d="' + path(b) + '"/>' : "") + '<path class="l1" d="' + path(a) + '"/></svg>' +
      '<div class="legend"><span><i></i>' + (s.isIndex ? "BDC² Index" : s.code) + " " + num(lastA, 2) + "</span>" +
      (cmp ? '<span><i class="dash"></i>BDC² Index ' + num(lastB, 2) + "</span>" : "") +
      "<span>Total return, rebased to 100 at " + fMon(rows[0].date) + "</span></div>";
  }

  function render() {
    renderMonitor(); renderHeader();
    var v = { DES: viewDES, HP: viewHP, DVD: viewDVD, GP: viewGP }[state.fn];
    $("view").innerHTML = v();
    try { history.replaceState(null, "", "#" + state.sec + "-" + state.fn); } catch (e) { /* file:// */ }
  }

  function go(sec, fn) { if (SECS[sec]) state.sec = sec; if (fn) state.fn = fn; render(); }

  /* ---------- Range controls ---------- */
  function setRange(v) {
    var last = allDates[allDates.length - 1].slice(0, 7), first = allDates[0].slice(0, 7);
    var to = last, from = first;
    if (v === "ytd") from = last.slice(0, 4) + "-01";
    else if (v !== "all") { var i = Math.max(0, allDates.length - 1 - (+v)); from = allDates[i].slice(0, 7); }
    state.from = from; state.to = to; $("from").value = from; $("to").value = to;
  }
  $("range").addEventListener("change", function () { setRange(this.value); render(); });
  $("from").addEventListener("change", function () { state.from = this.value || null; render(); });
  $("to").addEventListener("change", function () { state.to = this.value || null; render(); });
  $("cmp").addEventListener("change", render);
  Array.prototype.forEach.call($("fnTabs").children, function (b) { b.addEventListener("click", function () { go(null, b.dataset.fn); }); });

  /* ---------- Excel export ---------- */
  function stamp() { return IX.asOf.replace(/-/g, ""); }
  function saveBook(sheets, fname) {
    if (window.XLSX) {
      var wb = XLSX.utils.book_new();
      sheets.forEach(function (s) {
        var body = s.body.map(function (r) { return r.map(function (c) {
          return typeof c === "string" && /^\d{4}-\d{2}-\d{2}$/.test(c) ? new Date(+c.slice(0, 4), +c.slice(5, 7) - 1, +c.slice(8, 10)) : c; }); });
        var ws = XLSX.utils.aoa_to_sheet([s.head].concat(body), { cellDates: true, dateNF: "dd mmm yyyy" });
        ws["!cols"] = s.head.map(function (h, i) { return { wch: i === 0 ? 14 : Math.max(12, String(h).length + 2) }; });
        XLSX.utils.book_append_sheet(wb, ws, s.name.slice(0, 31));
      });
      XLSX.writeFile(wb, fname + ".xlsx");
    } else { // fallback: CSV of the first sheet
      var csv = [sheets[0].head].concat(sheets[0].body).map(function (r) {
        return r.map(function (c) { c = c == null ? "" : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(",");
      }).join("\n");
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" })); a.download = fname + ".csv"; a.click();
    }
  }
  function exportView() {
    saveBook([{ name: current.sheet, head: current.head, body: current.body.concat([[], ["Source: Ingram Ltd, BDC\u00b2 Index. \u00a9 Ingram Ltd. Use subject to https://ingramltd.com/terms.html"]]) }], "Ingram_" + current.sheet.replace(/\s+/g, "_") + "_" + stamp());
  }
  function exportAll() {
    var sheets = [{
      name: "README", head: ["Ingram Terminal export", ""],
      body: [["Data as of", IX.asOf], ["Generated", FD.generated], ["Source", "SEC filings (Class I shares), compiled by Ingram Ltd"],
        ["Index", "Equal-weighted total return of five US non-traded BDCs, base 1,000 at 30 Apr 2023"],
        ["Distributions", "By record month, including supplemental and special payments"],
        ["Disclaimer", "For information only. Not an offer or investment recommendation. Past performance is not a reliable indicator of future results."],
        ["Copyright", "\u00a9 " + new Date().getFullYear() + " Ingram Ltd. Index values and data are protected by copyright and database rights."],
        ["Licence", "Personal and internal research use only, with attribution: Source: Ingram Ltd, BDC\u00b2 Index. Use in financial products, as a benchmark, or redistribution requires a written licence."],
        ["Terms", "https://ingramltd.com/terms.html"]]
    }, {
      name: "BDC2 Index", head: ["Date", "Index level", "Total return (1M)", "De-smoothed level"],
      body: SECS.INDEX.rows.map(function (r) { return [r.date, r.px, r.ret, r.ds]; })
    }];
    ORDER.slice(1).forEach(function (c) {
      sheets.push({ name: c, head: ["Date", "NAV", "Distribution", "Total return (1M)", "TR index (100 = Apr 2023)"],
        body: SECS[c].rows.map(function (r) { return [r.date, r.px, r.dist, r.ret, r.tr]; }) });
    });
    saveBook(sheets, "Ingram_BDC2_full_dataset_" + stamp());
  }
  $("dlView").addEventListener("click", exportView);
  $("dlAll").addEventListener("click", exportAll);

  /* ---------- Command line ---------- */
  var FNS = ["DES", "GP", "HP", "DVD"];
  $("cmdForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var t = $("cmdInput").value.toUpperCase().replace(/<?GO>?/g, " ").split(/\s+/).filter(Boolean);
    var sec = null, fn = null, xls = false, bad = [];
    t.forEach(function (w) {
      if (w === "BDC2" || w === "BDC²") w = "INDEX";
      if (SECS[w]) sec = w; else if (FNS.indexOf(w) >= 0) fn = w; else if (w === "XLS" || w === "EXCEL") xls = true;
      else if (w !== "US" && w !== "EQUITY") bad.push(w);
    });
    $("cmdMsg").textContent = bad.length ? "Unknown: " + bad.join(" ") + ". Try e.g. BCRED HP." : "";
    if (sec || fn) go(sec, fn);
    if (xls) exportView();
    $("cmdInput").value = "";
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); $("cmdInput").focus(); }
  });

  /* ---------- Init ---------- */
  var y = $("year"); if (y) y.textContent = new Date().getFullYear();
  var h = (location.hash || "").replace("#", "").split("-");
  if (SECS[h[0]]) state.sec = h[0];
  if (FNS.indexOf(h[1]) >= 0) state.fn = h[1];
  $("from").min = $("to").min = allDates[0].slice(0, 7);
  $("from").max = $("to").max = allDates[allDates.length - 1].slice(0, 7);
  setRange("all");
  render();
})();
