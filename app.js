"use strict";
/* Die Groot Trek: interaktiewe kaart (PWA). Data: data.json (uitgevoer uit make_great_trek_af.py). */
var MIN_D = 1835.62, MAX_D = 1840.35, EPI_D = 1845.6;
var RATE = 0.006 / 0.08; // jaar per sekonde by 1x (halwe van die eerste weergawe)
var MONTHS = ["Januarie", "Februarie", "Maart", "April", "Mei", "Junie", "Julie", "Augustus", "September", "Oktober", "November", "Desember"];
var MAIN = ["tre", "vrb", "pot", "mar", "ret", "uys", "pre"];
var RNAME = { tre: "Tregardt", vrb: "Van Rensburg", pot: "Potgieter", mar: "Maritz", ret: "Retief", uys: "Uys", pre: "Pretorius" };
var PARTIES = [
  { id: "tre", label: "Tregardt 1835–38", keys: ["tre"], col: "#d6781e" },
  { id: "vrb", label: "Van Rensburg 1836", keys: ["vrb"], col: "#966e3c" },
  { id: "pot", label: "Potgieter 1836–38 (1845)", keys: ["pot"], col: "#28783c" },
  { id: "mar", label: "Maritz 1836–38", keys: ["mar"], col: "#783c96" },
  { id: "ret", label: "Retief 1837–38", keys: ["ret"], col: "#2350aa" },
  { id: "uys", label: "Uys 1837–38", keys: ["uys"], col: "#148c96" },
  { id: "pre", label: "Pretorius 1838–40", keys: ["pre", "cma"], col: "#b4231e" },
  { id: "ander", label: "Ndebeles noord, Dingaan se vlug", keys: ["nde", "cdd"], col: "#6e503c" }
];
var KINDS = [
  { id: "battle", label: "Slag" }, { id: "killing", label: "Moord op geselskap / kamp" },
  { id: "death", label: "Dood" }, { id: "event", label: "Ander gebeurtenis" }
];
var KIND_LABEL = { battle: "Slag", killing: "Moord op geselskap / kamp", death: "Dood", event: "Ander gebeurtenis" };
var PRESETS = [["alles", "Alles"], ["hoeveld", "Hoëveld"], ["natal", "Natal"], ["noorde", "Noorde"]];
var PRESET_W = { alles: 610, hoeveld: 360, natal: 150, noorde: 330 };
var SPEEDS = [[0.25, "0,25×"], [0.5, "0,5×"], [1, "1×"], [2, "2×"], [4, "4×"]];
var SEA = "#76929c", INK = "#2a1d10", HALO = "rgba(240,228,198,0.92)";

var DATA, VW, VH;
var S = { D: MIN_D, playing: false, speed: 1, view: null, preset: "alles", partyOn: {}, kindOn: {}, kmdOn: true, sel: null, tab: "filters" };
var KMD_COL = "#9a3412";
var KMD_EV = { cmo: "Mosega", cka: "eGabeni / Kapain" };
var KMD_LBL = { cmo: "Mosega", cka: "Kapain" };
var APPROX_NOTE = "* Alle roetes is benaderd: dagboeke gee kampe en stadiums, nie presiese spore nie.";
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function dateLabel(D) { var y = Math.floor(D + 1e-9); return MONTHS[Math.min(11, Math.floor((D - y) * 12 + 1e-6))] + " " + y; }
function capAt(D) { var t = DATA.caps[0].t; DATA.caps.forEach(function (c) { if (D >= c.d) t = c.t; }); return t; }
function clampView(v) {
  var h = Math.max(60, Math.min(VH, v.h));
  return { h: h, cx: Math.max(0, Math.min(VW, v.cx)), cy: Math.max(h / 2 - 40, Math.min(VH - h / 2 + 40, v.cy)) };
}
function mapAspect() { var el = $("#map"); return el.clientWidth / Math.max(1, el.clientHeight); }
function fitView(name, aspect) { var p = DATA.presets[name]; return clampView({ cx: p.cx, cy: p.cy, h: Math.max(p.h, PRESET_W[name] / aspect) }); }
function niceKm(km) { var st = [10, 20, 25, 50, 100, 200, 250, 300, 500], b = st[0]; st.forEach(function (s) { if (s <= km) b = s; }); return b; }
function routeOn(k) { if (k === "cmo" || k === "cka") return S.kmdOn; return PARTIES.some(function (p) { return p.keys.indexOf(k) >= 0 && S.partyOn[p.id]; }); }
/* Pylpunte langs 'n kommandoroete, een per been (heen / terug), in die rigting van die beweging. */
function kmArrows(vis, u) {
  var out = [], legs = [], i, k;
  for (i = 0; i < vis.length - 1; i++) {
    var last = legs[legs.length - 1];
    if (last && last[0][3] === vis[i][3]) last.push(vis[i + 1]); else legs.push([vis[i], vis[i + 1]]);
  }
  var spacing = u(64);
  legs.forEach(function (leg) {
    var total = 0, j;
    for (j = 0; j < leg.length - 1; j++) total += Math.hypot(leg[j + 1][0] - leg[j][0], leg[j + 1][1] - leg[j][1]);
    if (total < u(26)) return;
    var n = Math.max(1, Math.round(total / spacing));
    for (k = 1; k <= n; k++) {
      var target = total * k / (n + 1), acc = 0;
      for (j = 0; j < leg.length - 1; j++) {
        var seg = Math.hypot(leg[j + 1][0] - leg[j][0], leg[j + 1][1] - leg[j][1]);
        if (acc + seg >= target || j === leg.length - 2) {
          var f = seg > 0 ? (target - acc) / seg : 0;
          out.push({ x: leg[j][0] + (leg[j + 1][0] - leg[j][0]) * f, y: leg[j][1] + (leg[j + 1][1] - leg[j][1]) * f, a: Math.atan2(leg[j + 1][1] - leg[j][1], leg[j + 1][0] - leg[j][0]) });
          break;
        }
        acc += seg;
      }
    }
  });
  return out;
}
function kmArrowPoly(x, y, a, r) {
  var tip = [x + Math.cos(a) * r * 1.5, y + Math.sin(a) * r * 1.5];
  var l = [x - Math.cos(a) * r * 0.9 - Math.sin(a) * r, y - Math.sin(a) * r * 0.9 + Math.cos(a) * r];
  var rr = [x - Math.cos(a) * r * 0.9 + Math.sin(a) * r, y - Math.sin(a) * r * 0.9 - Math.cos(a) * r];
  return tip + " " + l + " " + rr;
}
function upto(r, D) {
  if (D <= r.d0) return null;
  var out = [], i, p, q, f;
  for (i = 0; i < r.pts.length; i++) {
    p = r.pts[i];
    if (p[2] <= D) { out.push(p); continue; }
    q = out[out.length - 1];
    if (q) { var span = p[2] - q[2]; f = span > 0 ? (D - q[2]) / span : 1; out.push([q[0] + (p[0] - q[0]) * f, q[1] + (p[1] - q[1]) * f, D, q[3]]); }
    break;
  }
  return out.length > 1 ? out : null;
}
function f1(n) { return Math.round(n * 10) / 10; }

function marker(kind, x, y, r, glow) {
  var k = r * 0.5, ring = glow ? '<circle cx="' + x + '" cy="' + y + '" r="' + r * 1.9 + '" fill="none" stroke="#ffd27a" stroke-width="' + r * 0.35 + '"/>' : "";
  if (kind === "battle") return "<g>" + ring + '<circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="#c4281e" stroke="#ffebc8" stroke-width="' + r * 0.18 + '"/>' +
    '<path d="M' + (x - k) + " " + (y - k) + "L" + (x + k) + " " + (y + k) + "M" + (x - k) + " " + (y + k) + "L" + (x + k) + " " + (y - k) + '" stroke="#fff5e1" stroke-width="' + r * 0.24 + '" stroke-linecap="round"/></g>';
  if (kind === "killing") { var s = r * 0.85, q = r * 0.45; return "<g>" + ring + '<rect x="' + (x - s) + '" y="' + (y - s) + '" width="' + 2 * s + '" height="' + 2 * s + '" fill="#1e1612" stroke="#e63c32" stroke-width="' + r * 0.18 + '"/>' +
    '<path d="M' + (x - q) + " " + (y - q) + "L" + (x + q) + " " + (y + q) + "M" + (x - q) + " " + (y + q) + "L" + (x + q) + " " + (y - q) + '" stroke="#f0503c" stroke-width="' + r * 0.24 + '"/></g>'; }
  if (kind === "death") return "<g>" + ring + '<circle cx="' + x + '" cy="' + y + '" r="' + r * 0.8 + '" fill="#281e32" stroke="#dcd2e6" stroke-width="' + r * 0.18 + '"/>' +
    '<path d="M' + x + " " + (y - r * 0.45) + "L" + x + " " + (y + r * 0.45) + "M" + (x - r * 0.3) + " " + (y - r * 0.14) + "L" + (x + r * 0.3) + " " + (y - r * 0.14) + '" stroke="#e6dcf0" stroke-width="' + r * 0.18 + '"/></g>';
  return "<g>" + ring + '<polygon points="' + x + "," + (y - r) + " " + (x + r) + "," + y + " " + x + "," + (y + r) + " " + (x - r) + "," + y + '" fill="#d6a028" stroke="#fff0d2" stroke-width="' + r * 0.18 + '"/><circle cx="' + x + '" cy="' + y + '" r="' + r * 0.32 + '" fill="#32200c"/></g>';
}
function kindIcon(kind) { return '<svg width="26" height="26" viewBox="0 0 26 26" style="flex:none">' + marker(kind, 13, 13, 9, false) + "</svg>"; }

/* Teken die kaart in 'n svg-element. opts: view, D, partyOn, kindOn, highlight, small */
function drawMap(svg, o) {
  var cw = svg.clientWidth || 360, ch = svg.clientHeight || 400, view = o.view;
  var ppu = ch / view.h, u = function (px) { return px / ppu; }, zoom = VH / view.h;
  var vb = [view.cx - cw / 2 / ppu, view.cy - ch / 2 / ppu, cw / ppu, ch / ppu];
  svg.setAttribute("viewBox", vb.map(f1).join(" "));
  if (!svg._img) {
    svg.innerHTML = '<image href="base_map.jpg" x="0" y="0" width="' + VW + '" height="' + VH + '" preserveAspectRatio="none"/><g class="ov"></g>';
    svg._img = true;
  }
  var D = o.D, h = [], fs = 1.12; svg._D = D;
  var halo = function (w) { return 'paint-order="stroke" stroke="' + HALO + '" stroke-width="' + u(w) + '" stroke-linejoin="round"'; };
  DATA.regions.forEach(function (r) {
    if (!(D >= r.d0 - 0.001 && D < r.d1)) return;
    var italic = r.t[0] === r.t[0].toLowerCase() || r.t[0] === "(" || /Barolong|Basotho|Griekwas|Ndebele|Transoranje/.test(r.t), ocean = r.t.indexOf("OSEAAN") >= 0;
    h.push('<text x="' + r.xy[0] + '" y="' + r.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(r.sz * 0.62 * fs) + '" font-style="' + (italic ? "italic" : "normal") + '" letter-spacing="' + (italic ? 0 : u(1.5)) + '" fill="' + (ocean ? "#3c5a69" : "#5f3c28") + '" opacity=".85" ' + halo(2.5) + ">" + esc(r.t) + "</text>");
  });
  DATA.rivers.forEach(function (r) { h.push('<text x="' + r.xy[0] + '" y="' + r.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(10.5 * fs) + '" font-style="italic" fill="#285078" transform="rotate(' + -r.a + " " + r.xy[0] + " " + r.xy[1] + ')" ' + halo(2) + ">" + esc(r.t) + "</text>"); });
  DATA.mounts.forEach(function (m) { h.push('<text x="' + m.xy[0] + '" y="' + m.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(m.sz * 0.68 * fs) + '" letter-spacing="' + u(2) + '" fill="#5a3e28" transform="rotate(' + -m.a + " " + m.xy[0] + " " + m.xy[1] + ')" ' + halo(2) + ">" + esc(m.t) + "</text>"); });
  h.push('<polyline points="' + DATA.front.map(function (p) { return p.join(","); }).join(" ") + '" fill="none" stroke="#a0322a" stroke-width="' + u(1.6) + '" stroke-dasharray="' + u(6) + " " + u(4) + '" opacity=".75"/>');
  if (zoom < 2.4) h.push('<text x="' + DATA.frontLabel[0] + '" y="' + DATA.frontLabel[1] + '" text-anchor="middle" font-size="' + u(9.5 * fs) + '" font-style="italic" fill="#a0322a" ' + halo(2) + ">Kaapkolonie-grens c. 1835 (benaderd)</text>");
  DATA.routes.forEach(function (r) {
    if (!routeOn(r.key)) return;
    var vis = upto(r, D); if (!vis) return;
    if (r.kmdo) {
      var kp = vis.map(function (q) { return f1(q[0]) + "," + f1(q[1]); }).join(" "), kg = "<g>";
      kg += '<polyline points="' + kp + '" fill="none" stroke="#fff1dc" stroke-opacity=".55" stroke-width="' + u(5.4) + '" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' + u(7) + " " + u(5) + '"/>';
      kg += '<polyline points="' + kp + '" fill="none" stroke="' + KMD_COL + '" stroke-width="' + u(3) + '" stroke-linejoin="round" stroke-dasharray="' + u(7) + " " + u(5) + '"/>';
      kmArrows(vis, u).forEach(function (q) { kg += '<polygon points="' + kmArrowPoly(q.x, q.y, q.a, u(6.5)) + '" fill="' + KMD_COL + '" stroke="#fff1dc" stroke-width="' + u(1.2) + '" stroke-linejoin="round"/>'; });
      if (vis.length > 3 && D - r.d1 < 0.25) {
        var mid = vis[0]; vis.forEach(function (q) { if (q[0] < mid[0]) mid = q; });
        kg += '<text x="' + (mid[0] - u(9)) + '" y="' + mid[1] + '" text-anchor="end" font-size="' + u(10.5) + '" font-weight="700" font-style="italic" fill="' + KMD_COL + '" dominant-baseline="middle" paint-order="stroke" stroke="' + HALO + '" stroke-width="' + u(3) + '">Kommando: ' + KMD_LBL[r.key] + "</text>";
      }
      h.push(kg + "</g>"); return;
    }
    var cmd = MAIN.indexOf(r.key) < 0, segs = [], i, last;
    for (i = 0; i < vis.length - 1; i++) {
      var dash = vis[i][3] === 1; last = segs[segs.length - 1];
      if (last && last.dash === dash) last.pts.push(vis[i + 1]); else segs.push({ dash: dash, pts: [vis[i], vis[i + 1]] });
    }
    var w = u(cmd ? 2.8 : 4.6), moving = r.d0 < D && D < r.d1, end = vis[vis.length - 1];
    var g = '<g opacity="' + (cmd && D - r.d1 > 0.4 ? 0.6 : 1) + '">';
    segs.forEach(function (s) {
      var p = s.pts.map(function (q) { return f1(q[0]) + "," + f1(q[1]); }).join(" "), da = s.dash ? ' stroke-dasharray="' + u(8) + " " + u(5) + '"' : "";
      g += '<polyline points="' + p + '" fill="none" stroke="#140e08" stroke-opacity=".6" stroke-width="' + (w + u(2.2)) + '" stroke-linejoin="round" stroke-linecap="round"' + da + "/>";
      g += '<polyline points="' + p + '" fill="none" stroke="' + r.col + '" stroke-width="' + w + '" stroke-linejoin="round" stroke-linecap="round"' + da + "/>";
    });
    if (moving) {
      var ang = 0, j; for (j = vis.length - 2; j >= 0; j--) { var dx = end[0] - vis[j][0], dy = end[1] - vis[j][1]; if (Math.hypot(dx, dy) > u(4)) { ang = Math.atan2(dy, dx); break; } }
      var hr = u(cmd ? 5.5 : 7.5), tip = [end[0] + Math.cos(ang) * hr * 1.5, end[1] + Math.sin(ang) * hr * 1.5], l = [end[0] - Math.sin(ang) * hr, end[1] + Math.cos(ang) * hr], rr = [end[0] + Math.sin(ang) * hr, end[1] - Math.cos(ang) * hr];
      g += '<polygon points="' + tip + " " + l + " " + rr + '" fill="' + r.col + '" stroke="#140e08" stroke-width="' + u(1.2) + '"/>';
      if (MAIN.indexOf(r.key) >= 0 && !(r.key === "pot" && D > 1838.89 && D < 1844.92)) {
        var nm = RNAME[r.key], cwid = u(nm.length * 6.6 + 12);
        g += '<rect x="' + (end[0] - cwid / 2) + '" y="' + (end[1] - u(32)) + '" width="' + cwid + '" height="' + u(17) + '" rx="' + u(3) + '" fill="' + r.col + '" stroke="#140e08" stroke-width="' + u(1) + '"/><text x="' + end[0] + '" y="' + (end[1] - u(23.5)) + '" text-anchor="middle" dominant-baseline="central" font-size="' + u(11) + '" font-weight="600" fill="#fff">' + nm + "</text>";
      }
    }
    h.push(g + "</g>");
  });
  DATA.places.forEach(function (p) {
    if (!(p.d === 0 || D >= p.d)) return;
    if (DATA.ev.some(function (e) { return D >= e.d && Math.abs(e.xy[0] - p.xy[0]) < 1 && Math.abs(e.xy[1] - p.xy[1]) < 1; })) return;
    var r = u(3.8);
    h.push(p.k === "gather" ? '<rect x="' + (p.xy[0] - r) + '" y="' + (p.xy[1] - r) + '" width="' + 2 * r + '" height="' + 2 * r + '" fill="#faecc8" stroke="' + INK + '" stroke-width="' + u(1.4) + '"/>' :
      '<circle cx="' + p.xy[0] + '" cy="' + p.xy[1] + '" r="' + r + '" fill="' + (p.k === "zulu" || p.k === "nde" ? "#6e4628" : "#1e140a") + '" stroke="#faecc8" stroke-width="' + u(1.4) + '"/>');
    h.push('<text x="' + (p.xy[0] + u(p.off[0] * 0.8)) + '" y="' + (p.xy[1] + u(p.off[1] * 0.8)) + '" text-anchor="' + (p.anc === "rm" ? "end" : "start") + '" dominant-baseline="middle" font-size="' + u(11.5 * fs) + '" font-weight="500" fill="' + INK + '" ' + halo(2.6) + ">" + esc(p.n) + "</text>");
  });
  var vis = [], latest = -1;
  DATA.ev.forEach(function (e, i) { if (e.d <= D && S.kindOn[e.kind]) { vis.push(i); latest = i; } });
  vis.forEach(function (i) {
    var e = DATA.ev[i], hl = o.highlight === i, show = zoom >= 2.4 || i === latest || hl;
    h.push(marker(e.kind, e.xy[0], e.xy[1], u(hl ? 10 : 9), hl));
    if (show) {
      var lx = e.xy[0] + u(e.off[0] * 0.8), ly = e.xy[1] + u(e.off[1] * 0.8), an = e.anc === "rm" ? "end" : "start", st = 'paint-order="stroke" stroke="#1e140c" stroke-width="' + u(3) + '" stroke-linejoin="round"';
      h.push('<text x="' + lx + '" y="' + ly + '" text-anchor="' + an + '" font-size="' + u(12.5) + '" font-weight="700" fill="#fff6e2" ' + st + ">" + esc(e.title) + '</text><text x="' + lx + '" y="' + (ly + u(13)) + '" text-anchor="' + an + '" font-size="' + u(11) + '" fill="#ffdcbe" ' + st + ">" + esc(e.dt) + "</text>");
    }
  });
  svg.querySelector(".ov").innerHTML = h.join("");
  svg._geom = { cw: cw, ch: ch, ppu: ppu, vis: vis };
  return { ppu: ppu };
}

/* ---- hoofkaart ---- */
var mapEl, raf = 0;
function renderMain() {
  var r = drawMap(mapEl, { view: S.view, D: S.D, partyOn: S.partyOn, kindOn: S.kindOn });
  var km = niceKm(110 * DATA.kmu / r.ppu), bar = km / (DATA.kmu / r.ppu);
  $("#scale").innerHTML = '<div class="sl" style="width:' + bar + 'px"><span>0</span><span>' + km + ' km</span></div><div class="sb" style="width:' + bar + 'px"><i></i><i></i><i></i><i></i></div>';
}
function schedule() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; renderMain(); }); }
function updateHud() {
  var y = Math.floor(S.D + 1e-9);
  $("#dmon").textContent = MONTHS[Math.min(11, Math.floor((S.D - y) * 12 + 1e-6))]; $("#dyr").textContent = y;
  $("#dlabel").textContent = dateLabel(S.D);
  $("#caption").textContent = capAt(S.D);
  $("#slider").value = Math.min(S.D, MAX_D);
  var latest = -1; DATA.ev.forEach(function (e, i) { if (e.d <= S.D && S.kindOn[e.kind]) latest = i; });
  var b = $("#latest");
  if (latest >= 0) { var e = DATA.ev[latest]; b.hidden = false; b.dataset.i = latest; b.innerHTML = kindIcon(e.kind) + "<span>Jongste: <b>" + esc(e.title) + "</b> · " + esc(e.dt) + "</span><span style='flex:none;color:#c8aa6e'>Open ›</span>"; }
  else b.hidden = true;
}
function setD(d) { S.D = Math.max(MIN_D, Math.min(EPI_D, d)); updateHud(); schedule(); }
function setPlaying(p) { S.playing = p; $("#play").textContent = p ? "❚❚ Pouse" : "▶ Speel"; if (p) { last = performance.now(); requestAnimationFrame(tick); } }
var last = 0, lastDraw = 0;
function tick(now) {
  if (!S.playing) return;
  var dt = Math.min(0.2, (now - last) / 1000); last = now;
  S.D = Math.min(MAX_D, S.D + RATE * S.speed * dt);
  if (now - lastDraw > 45) { lastDraw = now; updateHud(); renderMain(); }
  if (S.D >= MAX_D) { updateHud(); renderMain(); setPlaying(false); return; }
  requestAnimationFrame(tick);
}
function setPreset(name) { S.preset = name; S.view = fitView(name, mapAspect()); buildPresets(); schedule(); }
function setView(v) { S.view = clampView(v); if (S.preset) { S.preset = ""; buildPresets(); } schedule(); }
function buildPresets() { $("#presets").innerHTML = PRESETS.map(function (p) { return '<button class="chip' + (S.preset === p[0] ? " on" : "") + '" data-p="' + p[0] + '">' + p[1] + "</button>"; }).join(""); }
function buildSpeeds() { $("#speeds").innerHTML = SPEEDS.map(function (p) { return '<button class="chip' + (S.speed === p[0] ? " on" : "") + '" data-s="' + p[0] + '">' + p[1] + "</button>"; }).join(""); }

/* ---- aanraak: sleep, knyp, tik ---- */
function attachGestures(svg, opts) {
  var pts = {}, g = null, moved = false;
  function cen() { var a = Object.keys(pts).map(function (k) { return pts[k]; }), x = 0, y = 0; a.forEach(function (p) { x += p.x; y += p.y; }); return { x: x / a.length, y: y / a.length, n: a.length, dist: a.length > 1 ? Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y) : 0 }; }
  svg.addEventListener("pointerdown", function (e) {
    pts[e.pointerId] = { x: e.clientX, y: e.clientY }; try { svg.setPointerCapture(e.pointerId); } catch (x) { }
    var c = cen(); g = { v: opts.get(), x: c.x, y: c.y, d: c.dist, sx: e.clientX, sy: e.clientY, t: Date.now() }; if (c.n === 1) moved = false;
  });
  svg.addEventListener("pointermove", function (e) {
    if (!g || !pts[e.pointerId]) return; pts[e.pointerId] = { x: e.clientX, y: e.clientY };
    var c = cen(); if (Math.hypot(c.x - g.x, c.y - g.y) > 8 || c.n > 1) moved = true; if (!moved) return;
    var r = svg.getBoundingClientRect(), cw = r.width, ch = r.height, h = g.v.h;
    if (c.n > 1 && g.d > 0) h = g.v.h * (g.d / Math.max(20, c.dist));
    h = Math.max(60, Math.min(VH, h));
    var p0 = ch / g.v.h, p1 = ch / h, mx = g.v.cx + (g.x - r.left - cw / 2) / p0, my = g.v.cy + (g.y - r.top - ch / 2) / p0;
    opts.set({ h: h, cx: mx - (c.x - r.left - cw / 2) / p1, cy: my - (c.y - r.top - ch / 2) / p1 });
  });
  function up(e) {
    var wasTap = !moved && g && Date.now() - g.t < 700 && Object.keys(pts).length === 1;
    delete pts[e.pointerId];
    if (wasTap && e.type === "pointerup") { var r = svg.getBoundingClientRect(); opts.tap(e.clientX - r.left, e.clientY - r.top); }
    var c = Object.keys(pts).length ? cen() : null;
    g = c ? { v: opts.get(), x: c.x, y: c.y, d: c.dist, t: 0 } : null; if (c) moved = true;
  }
  svg.addEventListener("pointerup", up); svg.addEventListener("pointercancel", up);
  svg.addEventListener("wheel", function (e) { e.preventDefault(); var v = opts.get(); opts.set({ cx: v.cx, cy: v.cy, h: v.h * (e.deltaY > 0 ? 1.15 : 1 / 1.15) }); }, { passive: false });
}
function hitTest(svg, x, y) {
  var G = svg._geom; if (!G) return -1;
  var view = svg._view, best = -1, bd = 1e9;
  G.vis.forEach(function (i) {
    var e = DATA.ev[i], sx = (e.xy[0] - view.cx) * G.ppu + G.cw / 2, sy = (e.xy[1] - view.cy) * G.ppu + G.ch / 2, d = Math.hypot(sx - x, sy - y);
    if (d < bd) { bd = d; best = i; }
  });
  var kh = kmdHit(svg, x, y);
  if (kh.i >= 0 && (bd > 30 || kh.d < bd)) return kh.i;
  return bd <= 30 ? best : -1;
}
/* Tik op 'n kommandolyn: gee die indeks van die Mosega- of Kapain-gebeurtenis terug. */
function kmdHit(svg, x, y) {
  var G = svg._geom, view = svg._view, best = -1, bd = 22;
  if (!S.kmdOn) return { i: -1, d: 1e9 };
  DATA.routes.forEach(function (r) {
    if (!r.kmdo) return;
    var vis = upto(r, svg._D !== undefined ? svg._D : S.D); if (!vis) return;
    for (var i = 0; i < vis.length - 1; i++) {
      var ax = (vis[i][0] - view.cx) * G.ppu + G.cw / 2, ay = (vis[i][1] - view.cy) * G.ppu + G.ch / 2;
      var bx = (vis[i + 1][0] - view.cx) * G.ppu + G.cw / 2, by = (vis[i + 1][1] - view.cy) * G.ppu + G.ch / 2;
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
      var d = Math.hypot(x - (ax + t * dx), y - (ay + t * dy));
      if (d < bd) { bd = d; best = DATA.ev.findIndex(function (e) { return e.title === KMD_EV[r.key]; }); }
    }
  });
  return { i: best, d: bd };
}

/* ---- laai / skuif / detail ---- */
function openDrawer(tab) { S.tab = tab || S.tab; $("#drawer").hidden = false; buildDrawer(); history.pushState({ v: "drawer" }, ""); }
function closeDrawer(fromPop) { $("#drawer").hidden = true; if (!fromPop && history.state && history.state.v === "drawer") history.back(); }
function buildDrawer() {
  document.querySelectorAll(".tab").forEach(function (t) { t.classList.toggle("on", t.dataset.tab === S.tab); });
  var b = $("#drawerBody"), h = "";
  if (S.tab === "filters") {
    h += "<h2>Trekke</h2>" + PARTIES.map(function (p) { return '<label class="sw"><span class="line" style="background:' + p.col + '"></span><span class="txt">' + esc(p.label) + '</span><input type="checkbox" data-party="' + p.id + '"' + (S.partyOn[p.id] ? " checked" : "") + "></label>"; }).join("");
    h += '<label class="sw"><svg width="28" height="10" viewBox="0 0 28 10" style="flex:none"><line x1="0" y1="5" x2="28" y2="5" stroke="' + KMD_COL + '" stroke-width="3.5" stroke-dasharray="6 4"/></svg><span class="txt">Kommando\'s (Mosega, Kapain)</span><input type="checkbox" data-kmd="1"' + (S.kmdOn ? " checked" : "") + "></label>";
    h += "<h2>Soort gebeurtenis</h2>" + KINDS.map(function (k) { return '<label class="sw">' + kindIcon(k.id) + '<span class="txt">' + esc(k.label) + '</span><input type="checkbox" data-kind="' + k.id + '"' + (S.kindOn[k.id] ? " checked" : "") + "></label>"; }).join("");
    h += "<p class='dim'>" + esc(APPROX_NOTE) + "</p><p class='dim'>Datums of plekke met * word betwis of is onseker.</p>";
  } else if (S.tab === "events") {
    h += DATA.ev.map(function (e, i) { return '<button class="ev" data-ev="' + i + '">' + kindIcon(e.kind) + '<span class="t">' + esc(e.title) + "<small>" + esc(e.dt) + " · " + esc(KIND_LABEL[e.kind]) + '</small></span><span class="go">›</span></button>'; }).join("");
  } else {
    var ec = DATA.endcard;
    h += "<h2>Notas oor die getuienis</h2><div class='note'>" + esc(APPROX_NOTE) + "</div><p class='dim' style='font-size:15px'>" + esc(ec[0] + " " + ec[1]) + "</p>";
    ec.filter(function (l) { return l.indexOf("* ") === 0; }).forEach(function (l) { h += "<div class='note'>" + esc(l) + "</div>"; });
    h += "<p class='dim'>" + esc(ec.filter(function (l) { return l.indexOf("Die ongevalle") === 0; })[0]) + "</p>";
    h += "<h2>Bronne</h2><p class='dim'>" + esc(ec.slice(ec.lastIndexOf("") + 1).join(" ") + " Leśniewski, The Zulu-Boer War 1837–1840 (Brill, 2021), vir Veglaer.") + "</p>";
  }
  b.innerHTML = h;
}
var miniView = null;
function openDetail(i, fromNav) {
  S.sel = i;
  var e = DATA.ev[i], n = DATA.ev.length, d = $("#detail");
  var latTxt = Math.abs(e.lat).toFixed(2) + "° S, " + e.lon.toFixed(2) + "° O";
  $("#dCount").textContent = "Gebeurtenis " + (i + 1) + " van " + n;
  var h = '<div class="dt"><h1>' + esc(e.title) + '</h1><div class="meta">' + esc(e.dt) + " · " + esc(KIND_LABEL[e.kind]) + (e.disp ? " · datum of plek betwis of onseker" : "") + "</div>";
  h += "<p>" + esc(e.cap) + "</p>";
  if (e.note) h += "<div class='note'><b>* Betwis of onseker.</b> " + esc(e.note) + "</div>";
  if (e.src) h += "<div class='note'><b>Bronne vir syfers.</b> " + esc(e.src) + "</div>";
  if (e.route) h += "<div class='note'><b>Roete van die kommando.</b> " + esc(e.route) + "</div>";
  h += '<div id="miniwrap"><svg id="mini"></svg></div><dl class="props"><dt>Datum</dt><dd>' + esc(e.dt) + "</dd><dt>Soort</dt><dd>" + esc(KIND_LABEL[e.kind]) + "</dd><dt>Ligging (benaderd)</dt><dd>" + latTxt + "</dd></dl>";
  h += "<h2>Konteks op hierdie datum</h2><p class='dim' style='font-size:15px'>" + esc(capAt(e.d + 0.002)) + "</p></div>";
  $("#detailBody").innerHTML = h;
  var first = d.hidden; d.hidden = false; $("#detailBody").scrollTop = 0;
  if (first && !fromNav) history.pushState({ v: "detail" }, "");
  var mini = $("#mini"); mini._img = false;
  var all = {}; PARTIES.forEach(function (p) { all[p.id] = true; });
  var saveP = S.partyOn, saveK = S.kindOn; 
  var mv = clampView({ cx: e.xy[0], cy: e.xy[1], h: 2.5 * DATA.DEG });
  miniView = mv; mini._view = mv;
  S.partyOn = all; S.kindOn = { battle: true, killing: true, death: true, event: true };
  drawMap(mini, { view: mv, D: e.d + 0.002, highlight: i });
  S.partyOn = saveP; S.kindOn = saveK;
  if (!mini._g) { mini._g = true; attachGestures(mini, { get: function () { return miniView; }, set: function (v) { miniView = clampView(v); mini._view = miniView; redrawMini(i); }, tap: function (x, y) { var all2 = hitTestMini(mini, x, y); if (all2 >= 0) openDetail(all2, true); } }); }
}
function hitTestMini(mini, x, y) { return hitTest(mini, x, y); }
function redrawMini(i) {
  var e = DATA.ev[i], mini = $("#mini"), saveP = S.partyOn, saveK = S.kindOn, all = {}; PARTIES.forEach(function (p) { all[p.id] = true; });
  S.partyOn = all; S.kindOn = { battle: true, killing: true, death: true, event: true }; mini._view = miniView;
  drawMap(mini, { view: miniView, D: e.d + 0.002, highlight: i }); S.partyOn = saveP; S.kindOn = saveK;
}
function closeDetail(fromPop) { $("#detail").hidden = true; S.sel = null; var m = $("#mini"); if (m) m._g = false; if (!fromPop && history.state && history.state.v === "detail") history.back(); }
function showOnMap(i) {
  var e = DATA.ev[i]; closeDetail(); if (!$("#drawer").hidden) $("#drawer").hidden = true;
  setPlaying(false); S.preset = ""; buildPresets(); S.view = clampView({ cx: e.xy[0], cy: e.xy[1], h: 2.6 * DATA.DEG }); setD(Math.max(MIN_D, e.d + 0.002));
}

function init() {
  mapEl = $("#map");
  PARTIES.forEach(function (p) { S.partyOn[p.id] = true; }); KINDS.forEach(function (k) { S.kindOn[k.id] = true; });
  var sl = $("#slider"); sl.min = MIN_D; sl.max = MAX_D; sl.step = 0.0025; sl.value = MIN_D;
  S.view = fitView("alles", mapAspect()); buildPresets(); buildSpeeds(); updateHud(); renderMain();
  sl.addEventListener("input", function () { setPlaying(false); setD(parseFloat(sl.value)); });
  $("#play").addEventListener("click", function () { if (!S.playing && S.D >= MAX_D) setD(MIN_D); setPlaying(!S.playing); });
  $("#epi").addEventListener("click", function () { setPlaying(false); setD(EPI_D); });
  $("#presets").addEventListener("click", function (e) { var b = e.target.closest("[data-p]"); if (b) setPreset(b.dataset.p); });
  $("#speeds").addEventListener("click", function (e) { var b = e.target.closest("[data-s]"); if (b) { S.speed = parseFloat(b.dataset.s); buildSpeeds(); } });
  $("#zin").addEventListener("click", function () { setView({ cx: S.view.cx, cy: S.view.cy, h: S.view.h / 1.6 }); });
  $("#zout").addEventListener("click", function () { setView({ cx: S.view.cx, cy: S.view.cy, h: S.view.h * 1.6 }); });
  $("#latest").addEventListener("click", function () { openDetail(parseInt($("#latest").dataset.i, 10)); });
  $("#btnMenu").addEventListener("click", function () { openDrawer(); });
  $("#drawerClose").addEventListener("click", function () { closeDrawer(); });
  $("#tabs").addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) { S.tab = b.dataset.tab; buildDrawer(); } });
  $("#drawerBody").addEventListener("change", function (e) {
    var t = e.target; if (t.dataset.party) S.partyOn[t.dataset.party] = t.checked; if (t.dataset.kind) S.kindOn[t.dataset.kind] = t.checked; if (t.dataset.kmd) S.kmdOn = t.checked; updateHud(); schedule();
  });
  $("#drawerBody").addEventListener("click", function (e) { var b = e.target.closest("[data-ev]"); if (b) openDetail(parseInt(b.dataset.ev, 10)); });
  $("#dBack").addEventListener("click", function () { closeDetail(); });
  $("#dPrev").addEventListener("click", function () { openDetail((S.sel - 1 + DATA.ev.length) % DATA.ev.length, true); });
  $("#dNext").addEventListener("click", function () { openDetail((S.sel + 1) % DATA.ev.length, true); });
  $("#dShow").addEventListener("click", function () { showOnMap(S.sel); });
  attachGestures(mapEl, {
    get: function () { return S.view; }, set: setView,
    tap: function (x, y) { mapEl._view = S.view; var i = hitTest(mapEl, x, y); if (i >= 0) openDetail(i); }
  });
  window.addEventListener("popstate", function () {
    var v = history.state && history.state.v;
    if (v !== "detail") { $("#detail").hidden = true; S.sel = null; }
    if (v !== "detail" && v !== "drawer") $("#drawer").hidden = true;
  });
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(function () { renderMain(); }, 80); });
  window.addEventListener("orientationchange", function () { setTimeout(function () { S.view = fitView(S.preset || "alles", mapAspect()); renderMain(); }, 250); });
  window.__app = { S: S };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(function () { window.__swReg = true; }).catch(function (err) { window.__swErr = String(err); });
}
fetch("data.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; VW = d.VW; VH = d.VH; init(); });
