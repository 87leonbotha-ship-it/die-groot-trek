"use strict";
/* Die Groot Trek: interaktiewe kaart (PWA). Data: data.json (uitgevoer uit make_great_trek_af.py). */
var MIN_D = 1835.62, MAX_D = 1840.35, EPI_D = 1845.6;
var RATE = 0.006 / 0.08; // jaar per sekonde by 1x (halwe van die eerste weergawe)
var MONTHS = [];
var MAIN = ["tre", "vrb", "pot", "mar", "ret", "uys", "pre"];
var RNAME = { tre: "Tregardt", vrb: "Van Rensburg", pot: "Potgieter", mar: "Maritz", ret: "Retief", uys: "Uys", pre: "Pretorius" };
var PARTIES = [
  { id: "tre", keys: ["tre"], col: "#d6781e" },
  { id: "vrb", keys: ["vrb"], col: "#966e3c" },
  { id: "pot", keys: ["pot"], col: "#28783c" },
  { id: "mar", keys: ["mar"], col: "#783c96" },
  { id: "ret", keys: ["ret"], col: "#2350aa" },
  { id: "uys", keys: ["uys"], col: "#148c96" },
  { id: "pre", keys: ["pre", "cma"], col: "#b4231e" },
  { id: "ander", keys: ["nde", "cdd"], col: "#6e503c" }
];
var KINDS = [{ id: "battle" }, { id: "killing" }, { id: "death" }, { id: "event" }];
var KIND_LABEL = {};
var PRESETS = [["alles", ""], ["hoeveld", ""], ["natal", ""], ["noorde", ""]];
var PRESET_W = { alles: 610, hoeveld: 360, natal: 150, noorde: 330 };
var SPEEDS = [[0.25, "0,25×"], [0.5, "0,5×"], [1, "1×"], [2, "2×"], [4, "4×"]];
var SEA = "#76929c", INK = "#2a1d10", HALO = "rgba(240,228,198,0.92)";

var DATA, VW, VH, HMAX = 0, LANG = "af";
var S = { D: MIN_D, playing: false, speed: 1, view: null, preset: "alles", partyOn: {}, kindOn: {}, kmdOn: true, sel: null, tab: "filters", leader: null };
var KMD_COL = "#9a3412";
var KMD_LBL = { cmo: "Mosega", cka: "Kapain" };
var NOTES = null;
try { LANG = localStorage.getItem("gt_lang") === "en" ? "en" : "af"; } catch (err) { }

/* ---- taal (AF / EN): alle UI-teks kom uit data.json (ui, notes, en-velde) ---- */
function T(k, o) {
  var s = DATA.ui[LANG][k]; if (s == null) s = DATA.ui.af[k]; if (s == null) return k;
  if (o) for (var q in o) s = s.split("{" + q + "}").join(o[q]);
  return s;
}
function prepLang() {
  DATA.ev.forEach(function (e) { e._af = { title: e.title, dt: e.dt, cap: e.cap, note: e.note, src: e.src, route: e.route, bron: e.bron }; });
  DATA.caps.forEach(function (c) { c._af = c.t; });
  [["places", "n"], ["regions", "t"], ["rivers", "t"], ["mounts", "t"]].forEach(function (k) { DATA[k[0]].forEach(function (o) { o._af = o[k[1]]; }); });
}
function applyLang(lang) {
  LANG = lang; var en = lang === "en";
  DATA.ev.forEach(function (e) {
    var s = en ? e.en : e._af;
    ["title", "dt", "cap", "note", "src", "route", "bron"].forEach(function (f) { if (s[f] != null) e[f] = s[f]; else delete e[f]; });
  });
  DATA.caps.forEach(function (c) { c.t = en ? c.en : c._af; });
  [["places", "n"], ["regions", "t"], ["rivers", "t"], ["mounts", "t"]].forEach(function (k) { DATA[k[0]].forEach(function (o) { o[k[1]] = en ? o.en : o._af; }); });
  MONTHS = DATA.months[lang]; KIND_LABEL = DATA.kinds[lang]; NOTES = DATA.notes[lang];
  KINDS.forEach(function (k) { k.label = KIND_LABEL[k.id]; });
  PARTIES.forEach(function (p) { p.label = DATA.parties[lang][p.id]; });
  PRESETS.forEach(function (p) { p[1] = DATA.presetsLbl[lang][p.id || p[0]]; });
  SPEEDS.forEach(function (p) { p[1] = String(p[0]).replace(".", en ? "." : ",") + "×"; });
}
function applyStatic() {
  document.documentElement.lang = LANG; document.title = T("title");
  document.querySelectorAll("[data-t]").forEach(function (n) { n.textContent = T(n.dataset.t); });
  document.querySelectorAll("[data-ta]").forEach(function (n) { n.setAttribute("aria-label", T(n.dataset.ta)); });
  document.querySelectorAll("#langsw button").forEach(function (b) { b.classList.toggle("on", b.dataset.l === LANG); });
  updateLeaderBtn();
}
function setLang(l) {
  if (l === LANG) return;
  applyLang(l); try { localStorage.setItem("gt_lang", l); } catch (err) { }
  applyStatic(); buildPresets(); buildSpeeds(); setPlaying(S.playing); updateHud(); buildLeaderMenu(); renderMain();
  if (!$("#drawer").hidden) buildDrawer();
  if (!$("#detail").hidden && S.sel !== null) openDetail(S.sel, true);
}
var $ = function (s) { return document.querySelector(s); };
function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }

function dateLabel(D) { var y = Math.floor(D + 1e-9); return MONTHS[Math.min(11, Math.floor((D - y) * 12 + 1e-6))] + " " + y; }
function capAt(D) { var t = DATA.caps[0].t; DATA.caps.forEach(function (c) { if (D >= c.d) t = c.t; }); return t; }
function clampView(v) {
  var h = Math.max(60, Math.min(HMAX || VH, v.h)), lo = h / 2 - 40, hi = VH - h / 2 + 40;
  return { h: h, cx: Math.max(0, Math.min(VW, v.cx)), cy: lo > hi ? VH / 2 : Math.max(lo, Math.min(hi, v.cy)) };
}
/* Portret: die hele kaart (Kaapstad tot Lourenço Marques) moet kan inpas, dus mag die hoogte groter as die beeld wees (see-rand). */
function setHmax() { HMAX = Math.min(VH * 1.6, Math.max(VH, 640 / mapAspect())); }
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

function leaderSets() {
  var R = {}, E = {}, L = null;
  if (S.leader) { L = DATA.leaders.filter(function (l) { return l.id === S.leader; })[0]; if (L) { L.routes.forEach(function (k) { R[k] = 1; }); L.ev.forEach(function (i) { E[i] = 1; }); } }
  return { on: !!L, R: R, E: E };
}
/* Kommandolyn-dikte in skermpiksels: dikker as die kaart verder uitgezoem is. */
function kmdW(zoom) { return Math.max(3.4, Math.min(7.2, 8 / Math.sqrt(Math.max(zoom, 0.5)))); }
/* Groepeer gebeure wat op die skerm te naby aanmekaar is (saad-gebaseer, chronologies). */
function clusterEv(vis, hl, view, G) {
  var CL = 27, used = {}, out = [], P = {};
  vis.forEach(function (i) { var e = DATA.ev[i]; P[i] = [(e.xy[0] - view.cx) * G.ppu + G.cw / 2, (e.xy[1] - view.cy) * G.ppu + G.ch / 2]; });
  vis.forEach(function (i) {
    if (used[i]) return; used[i] = 1; var g = [i];
    if (i !== hl) vis.forEach(function (j) { if (!used[j] && j !== hl && Math.hypot(P[i][0] - P[j][0], P[i][1] - P[j][1]) < CL) { used[j] = 1; g.push(j); } });
    out.push(g);
  });
  return out;
}
/* Etiketposisie: draai die anker om as die etiket anders van die rand af sou loop (portret-foon). */
function lblPos(x, y, off, an, txt, fpx, view, G, u) {
  var wpx = txt.length * fpx * 0.56, ox = off[0] * 0.8, oy = off[1] * 0.8, sx = (x - view.cx) * G.ppu + G.cw / 2;
  if (an !== "rm" && sx + ox + wpx > G.cw - 4 && sx - Math.abs(ox) - wpx > 4) { an = "rm"; ox = -Math.abs(ox); }
  else if (an === "rm" && sx + ox - wpx < 4 && sx + Math.abs(ox) + wpx < G.cw - 4) { an = "lm"; ox = Math.abs(ox); }
  return { x: x + u(ox), y: y + u(oy), an: an === "rm" ? "end" : "start" };
}

/* Teken die kaart in 'n svg-element. opts: view, D, partyOn, kindOn, highlight, small */
function drawMap(svg, o) {
  var cw = svg.clientWidth || 360, ch = svg.clientHeight || 400, view = o.view;
  var ppu = ch / view.h, u = function (px) { return px / ppu; }, zoom = VH / view.h, G = { ppu: ppu, cw: cw, ch: ch };
  var vb = [view.cx - cw / 2 / ppu, view.cy - ch / 2 / ppu, cw / ppu, ch / ppu];
  svg.setAttribute("viewBox", vb.map(f1).join(" "));
  if (!svg._img) {
    svg.innerHTML = '<image href="base_map.jpg" x="0" y="0" width="' + VW + '" height="' + VH + '" preserveAspectRatio="none"/><g class="ov"></g>';
    svg._img = true;
  }
  var D = o.D, h = [], fs = 1.12, LS = leaderSets(); svg._D = D;
  var halo = function (w) { return 'paint-order="stroke" stroke="' + HALO + '" stroke-width="' + u(w) + '" stroke-linejoin="round"'; };
  DATA.regions.forEach(function (r) {
    if (!(D >= r.d0 - 0.001 && D < r.d1)) return;
    var rfp = r.sz * 0.62 * fs, rw = r.t.length * rfp * (r.it ? 0.5 : 0.66), rsx = (r.xy[0] - view.cx) * ppu + cw / 2, rl = rsx - rw / 2, rr2 = rsx + rw / 2, rx = r.xy[0];
    if (rl < 4 || rr2 > cw - 4) { if (r.oc) return; rx += u(rl < 4 ? 4 - rl : cw - 4 - rr2); }
    h.push('<text x="' + rx + '" y="' + r.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(r.sz * 0.62 * fs) + '" font-style="' + (r.it ? "italic" : "normal") + '" letter-spacing="' + (r.it ? 0 : u(1.5)) + '" fill="' + (r.oc ? "#3c5a69" : "#5f3c28") + '" opacity=".85" ' + halo(2.5) + ">" + esc(r.t) + "</text>");
  });
  DATA.rivers.forEach(function (r) { h.push('<text x="' + r.xy[0] + '" y="' + r.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(10.5 * fs) + '" font-style="italic" fill="#285078" transform="rotate(' + -r.a + " " + r.xy[0] + " " + r.xy[1] + ')" ' + halo(2) + ">" + esc(r.t) + "</text>"); });
  DATA.mounts.forEach(function (m) { h.push('<text x="' + m.xy[0] + '" y="' + m.xy[1] + '" text-anchor="middle" dominant-baseline="middle" font-size="' + u(m.sz * 0.68 * fs) + '" letter-spacing="' + u(2) + '" fill="#5a3e28" transform="rotate(' + -m.a + " " + m.xy[0] + " " + m.xy[1] + ')" ' + halo(2) + ">" + esc(m.t) + "</text>"); });
  h.push('<polyline points="' + DATA.front.map(function (p) { return p.join(","); }).join(" ") + '" fill="none" stroke="#a0322a" stroke-width="' + u(1.6) + '" stroke-dasharray="' + u(6) + " " + u(4) + '" opacity=".75"/>');
  if (zoom < 2.4) h.push('<text x="' + DATA.frontLabel[0] + '" y="' + DATA.frontLabel[1] + '" text-anchor="middle" font-size="' + u(9.5 * fs) + '" font-style="italic" fill="#a0322a" ' + halo(2) + ">" + esc(T("front")) + "</text>");
  DATA.routes.forEach(function (r) {
    if (!routeOn(r.key)) return;
    var vis = upto(r, D); if (!vis) return;
    var dimR = LS.on && !LS.R[r.key], hiR = LS.on && LS.R[r.key], dimA = dimR ? ' opacity=".16"' : "";
    if (r.kmdo) {
      var kp = vis.map(function (q) { return f1(q[0]) + "," + f1(q[1]); }).join(" "), kw = kmdW(zoom) * (hiR ? 1.2 : 1), kg = "<g" + dimA + ">", dsh = u(kw * 2.1) + " " + u(kw * 1.35);
      kg += '<polyline points="' + kp + '" fill="none" stroke="#fff1dc" stroke-opacity=".8" stroke-width="' + u(kw + 3.6) + '" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="' + dsh + '"/>';
      kg += '<polyline points="' + kp + '" fill="none" stroke="' + KMD_COL + '" stroke-width="' + u(kw) + '" stroke-linejoin="round" stroke-dasharray="' + dsh + '"/>';
      kmArrows(vis, u).forEach(function (q) { kg += '<polygon points="' + kmArrowPoly(q.x, q.y, q.a, u(kw * 1.55)) + '" fill="' + KMD_COL + '" stroke="#fff1dc" stroke-width="' + u(1.3) + '" stroke-linejoin="round"/>'; });
      if (vis.length > 3 && D - r.d1 < 0.25 && !dimR) {
        var mid = vis[0]; vis.forEach(function (q) { if (q[0] < mid[0]) mid = q; });
        kg += '<text x="' + (mid[0] - u(9 + kw / 2)) + '" y="' + mid[1] + '" text-anchor="end" font-size="' + u(10.5) + '" font-weight="700" font-style="italic" fill="' + KMD_COL + '" dominant-baseline="middle" paint-order="stroke" stroke="' + HALO + '" stroke-width="' + u(3) + '">' + esc(T("kmdPre") + KMD_LBL[r.key]) + "</text>";
      }
      h.push(kg + "</g>"); return;
    }
    var cmd = MAIN.indexOf(r.key) < 0, segs = [], i, last;
    for (i = 0; i < vis.length - 1; i++) {
      var dash = vis[i][3] === 1; last = segs[segs.length - 1];
      if (last && last.dash === dash) last.pts.push(vis[i + 1]); else segs.push({ dash: dash, pts: [vis[i], vis[i + 1]] });
    }
    var w = u((cmd ? 2.8 : 4.6) * (hiR ? 1.35 : 1)), moving = r.d0 < D && D < r.d1, end = vis[vis.length - 1];
    var g = '<g opacity="' + (dimR ? 0.16 : (cmd && D - r.d1 > 0.4 ? 0.6 : 1)) + '">';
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
    var r = u(3.8), lp = lblPos(p.xy[0], p.xy[1], p.off, p.anc, p.n, 12.9, view, G, u);
    h.push(p.k === "gather" ? '<rect x="' + (p.xy[0] - r) + '" y="' + (p.xy[1] - r) + '" width="' + 2 * r + '" height="' + 2 * r + '" fill="#faecc8" stroke="' + INK + '" stroke-width="' + u(1.4) + '"/>' :
      '<circle cx="' + p.xy[0] + '" cy="' + p.xy[1] + '" r="' + r + '" fill="' + (p.k === "zulu" || p.k === "nde" ? "#6e4628" : "#1e140a") + '" stroke="#faecc8" stroke-width="' + u(1.4) + '"/>');
    h.push('<text x="' + lp.x + '" y="' + lp.y + '" text-anchor="' + lp.an + '" dominant-baseline="middle" font-size="' + u(11.5 * fs) + '" font-weight="500" fill="' + INK + '" ' + halo(2.6) + ">" + esc(p.n) + "</text>");
  });
  var vis = [], latest = -1, latestL = -1;
  DATA.ev.forEach(function (e, i) { if (e.d <= D && S.kindOn[e.kind]) { vis.push(i); latest = i; if (LS.E[i]) latestL = i; } });
  var items = [];
  clusterEv(vis, o.highlight, view, G).forEach(function (g) {
    if (g.length > 1) {
      var cx = 0, cy = 0, allDim = LS.on; g.forEach(function (i) { cx += DATA.ev[i].xy[0]; cy += DATA.ev[i].xy[1]; if (LS.E[i]) allDim = false; }); cx /= g.length; cy /= g.length;
      var cr = u(14);
      h.push('<g' + (allDim ? ' opacity=".28"' : "") + '><circle cx="' + cx + '" cy="' + cy + '" r="' + cr + '" fill="#3b2412" stroke="#f0c868" stroke-width="' + u(2.2) + '"/><circle cx="' + cx + '" cy="' + cy + '" r="' + u(17.5) + '" fill="none" stroke="#3b2412" stroke-opacity=".45" stroke-width="' + u(2) + '"/><text x="' + cx + '" y="' + cy + '" text-anchor="middle" dominant-baseline="central" font-size="' + u(14) + '" font-weight="700" fill="#fff6e2">' + g.length + "</text></g>");
      items.push({ t: "cl", ids: g, x: cx, y: cy, r: 14 });
      return;
    }
    var i = g[0], e = DATA.ev[i], hl = o.highlight === i, dim = LS.on && !LS.E[i] && !hl;
    var show = hl || (LS.on ? (LS.E[i] && (zoom >= 1.8 || i === latestL)) : (zoom >= 2.4 || i === latest));
    h.push((dim ? '<g opacity=".25">' : "<g>") + marker(e.kind, e.xy[0], e.xy[1], u(hl ? 10 : 9), hl) + "</g>");
    items.push({ t: "ev", i: i, x: e.xy[0], y: e.xy[1], r: hl ? 10 : 9 });
    if (show) {
      var lp = lblPos(e.xy[0], e.xy[1], e.off, e.anc, e.title.length > e.dt.length ? e.title : e.dt, 12.5, view, G, u), st = 'paint-order="stroke" stroke="#1e140c" stroke-width="' + u(3) + '" stroke-linejoin="round"';
      h.push('<text x="' + lp.x + '" y="' + lp.y + '" text-anchor="' + lp.an + '" font-size="' + u(12.5) + '" font-weight="700" fill="#fff6e2" ' + st + ">" + esc(e.title) + '</text><text x="' + lp.x + '" y="' + (lp.y + u(13)) + '" text-anchor="' + lp.an + '" font-size="' + u(11) + '" fill="#ffdcbe" ' + st + ">" + esc(e.dt) + "</text>");
    }
  });
  svg.querySelector(".ov").innerHTML = h.join("");
  svg._geom = { cw: cw, ch: ch, ppu: ppu, vis: vis, items: items };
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
  if (latest >= 0) { var e = DATA.ev[latest]; b.hidden = false; b.classList.remove("ghost"); b.dataset.i = latest; b.innerHTML = kindIcon(e.kind) + "<span>" + esc(T("latest")) + ": <b>" + esc(e.title) + "</b> · " + esc(e.dt) + "</span><span style='flex:none;color:#c8aa6e'>" + esc(T("open")) + "</span>"; }
  else { b.hidden = false; b.classList.add("ghost"); b.innerHTML = "&nbsp;"; }
}
function setD(d) { S.D = Math.max(MIN_D, Math.min(EPI_D, d)); updateHud(); schedule(); }
function setPlaying(p) { S.playing = p; $("#play").textContent = p ? T("pause") : T("play"); if (p) { last = performance.now(); requestAnimationFrame(tick); } }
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
    h = Math.max(60, Math.min(HMAX || VH, h));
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
/* Een gedeelde tik-toets: die naaste kenmerk volgens werklike afstand (merker, groep of kommandolyn) wen; by gelyke afstand wen die merker. */
function hitTest(svg, x, y) {
  var G = svg._geom; if (!G) return null;
  var view = svg._view, best = null, bd = 1e9;
  G.items.forEach(function (it) {
    var sx = (it.x - view.cx) * G.ppu + G.cw / 2, sy = (it.y - view.cy) * G.ppu + G.ch / 2, d = Math.max(0, Math.hypot(sx - x, sy - y) - it.r);
    if (d < bd) { bd = d; best = it; }
  });
  if (bd > 24) { best = null; bd = 1e9; }
  var kh = kmdHit(svg, x, y);
  if (kh.i >= 0 && kh.d <= 20 && kh.d < bd) return { t: "ev", i: kh.i, via: "route" };
  return best;
}
/* Afstand (px) van 'n tik na die naaste sigbare kommandolyn, minus die halwe lyndikte. */
function kmdHit(svg, x, y) {
  var G = svg._geom, view = svg._view, best = -1, bd = 1e9, half = kmdW(VH / view.h) / 2;
  if (!S.kmdOn) return { i: -1, d: 1e9 };
  DATA.routes.forEach(function (r) {
    if (!r.kmdo) return;
    var vis = upto(r, svg._D !== undefined ? svg._D : S.D); if (!vis) return;
    for (var i = 0; i < vis.length - 1; i++) {
      var ax = (vis[i][0] - view.cx) * G.ppu + G.cw / 2, ay = (vis[i][1] - view.cy) * G.ppu + G.ch / 2;
      var bx = (vis[i + 1][0] - view.cx) * G.ppu + G.cw / 2, by = (vis[i + 1][1] - view.cy) * G.ppu + G.ch / 2;
      var dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy, t = L2 ? Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / L2)) : 0;
      var d = Math.max(0, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)) - half);
      if (d < bd) { bd = d; best = DATA.kmdEv[r.key]; }
    }
  });
  return { i: best, d: bd };
}
/* Tik op 'n groep: zoem in tot die lede van mekaar skei. */
function clusterView(ids, curH, ch) {
  var cx = 0, cy = 0, dmin = 1e9, i, j;
  ids.forEach(function (k) { cx += DATA.ev[k].xy[0]; cy += DATA.ev[k].xy[1]; }); cx /= ids.length; cy /= ids.length;
  for (i = 0; i < ids.length; i++) for (j = i + 1; j < ids.length; j++) dmin = Math.min(dmin, Math.hypot(DATA.ev[ids[i]].xy[0] - DATA.ev[ids[j]].xy[0], DATA.ev[ids[i]].xy[1] - DATA.ev[ids[j]].xy[1]));
  var h = Math.max(60, Math.min(curH * 0.7, ch * Math.max(dmin, 0.5) / 40));
  return clampView({ cx: cx, cy: cy, h: h });
}

/* ---- laai / skuif / detail ---- */
function openDrawer(tab) { S.tab = tab || S.tab; $("#drawer").hidden = false; buildDrawer(); history.pushState({ v: "drawer" }, ""); }
function closeDrawer(fromPop) { $("#drawer").hidden = true; if (!fromPop && history.state && history.state.v === "drawer") history.back(); }
function buildDrawer() {
  document.querySelectorAll(".tab").forEach(function (t) { t.classList.toggle("on", t.dataset.tab === S.tab); });
  var b = $("#drawerBody"), h = "";
  if (S.tab === "filters") {
    h += "<h2>" + esc(T("hTreks")) + "</h2>" + PARTIES.map(function (p) { return '<label class="sw"><span class="line" style="background:' + p.col + '"></span><span class="txt">' + esc(p.label) + '</span><input type="checkbox" data-party="' + p.id + '"' + (S.partyOn[p.id] ? " checked" : "") + "></label>"; }).join("");
    h += '<label class="sw"><svg width="28" height="10" viewBox="0 0 28 10" style="flex:none"><line x1="0" y1="5" x2="28" y2="5" stroke="' + KMD_COL + '" stroke-width="3.5" stroke-dasharray="6 4"/></svg><span class="txt">' + esc(T("kmdSw")) + '</span><input type="checkbox" data-kmd="1"' + (S.kmdOn ? " checked" : "") + "></label>";
    h += "<h2>" + esc(T("hKinds")) + "</h2>" + KINDS.map(function (k) { return '<label class="sw">' + kindIcon(k.id) + '<span class="txt">' + esc(k.label) + '</span><input type="checkbox" data-kind="' + k.id + '"' + (S.kindOn[k.id] ? " checked" : "") + "></label>"; }).join("");
    h += "<p class='dim'>" + esc(NOTES.approx) + "</p><p class='dim'>" + esc(T("starNote")) + "</p>";
  } else if (S.tab === "events") {
    h += DATA.ev.map(function (e, i) { return '<button class="ev" data-ev="' + i + '">' + kindIcon(e.kind) + '<span class="t">' + esc(e.title) + "<small>" + esc(e.dt) + " · " + esc(KIND_LABEL[e.kind]) + '</small></span><span class="go">›</span></button>'; }).join("");
  } else {
    h += "<h2>" + esc(T("notesH")) + "</h2><div class='note'>" + esc(NOTES.approx) + "</div><p class='dim' style='font-size:15px'>" + esc(NOTES.intro) + "</p>";
    NOTES.stars.forEach(function (l) { h += "<div class='note'>" + esc(l) + "</div>"; });
    h += "<p class='dim'>" + esc(NOTES.cas) + "</p>";
    h += "<h2>" + esc(T("srcsH")) + "</h2><p class='dim'>" + esc(NOTES.src) + "</p>";
    h += "<h2>" + esc(T("bronLead").replace(":", "")) + " · " + esc(T("evN")) + "</h2><p class='dim'>" + esc(T("bronFoot")) + "</p>";
    DATA.ev.forEach(function (e) { if (e.bron) h += "<p class='dim' style='font-size:13px'><b>" + esc(e.title) + ":</b> " + esc(e.bron) + "</p>"; });
  }
  b.innerHTML = h;
}
var miniView = null;
function openDetail(i, fromNav) {
  S.sel = i;
  var e = DATA.ev[i], n = DATA.ev.length, d = $("#detail");
  var latTxt = Math.abs(e.lat).toFixed(2) + "°" + T("lat") + ", " + e.lon.toFixed(2) + T("lonE");
  $("#dCount").textContent = T("evOf", { i: i + 1, n: n });
  var h = '<div class="dt"><h1>' + esc(e.title) + '</h1><div class="meta">' + esc(e.dt) + " · " + esc(KIND_LABEL[e.kind]) + (e.disp ? T("disputed") : "") + "</div>";
  h += "<p>" + esc(e.cap) + "</p>";
  if (e.note) h += "<div class='note'><b>" + esc(T("noteLead")) + "</b> " + esc(e.note) + "</div>";
  if (e.src) h += "<div class='note'><b>" + esc(T("srcFig")) + "</b> " + esc(e.src) + "</div>";
  if (e.route) h += "<div class='note'><b>" + esc(T("routeLead")) + "</b> " + esc(e.route) + "</div>";
  if (e.bron) h += "<p class='bron'><b>" + esc(T("bronLead")) + "</b> " + esc(e.bron) + "</p>";
  var vid = DATA.videos && DATA.videos[String(i)];
  if (vid) h += '<div class="vidbox"><h2>' + esc(T("videoH")) + '</h2><video controls preload="none" playsinline poster="' + vid.poster + '"><source src="' + vid.src + '" type="video/mp4"></video><p class="dim">' + esc(T("videoNote")) + '</p></div>';
  h += '<div id="miniwrap"><svg id="mini"></svg></div><dl class="props"><dt>' + esc(T("pDate")) + "</dt><dd>" + esc(e.dt) + "</dd><dt>" + esc(T("pKind")) + "</dt><dd>" + esc(KIND_LABEL[e.kind]) + "</dd><dt>" + esc(T("pLoc")) + "</dt><dd>" + latTxt + "</dd></dl>";
  h += "<h2>" + esc(T("ctx")) + "</h2><p class='dim' style='font-size:15px'>" + esc(capAt(e.d + 0.002)) + "</p></div>";
  $("#detailBody").innerHTML = h;
  var first = d.hidden; d.hidden = false; $("#detailBody").scrollTop = 0;
  if (first && !fromNav) history.pushState({ v: "detail" }, "");
  var mini = $("#mini"); mini._img = false;
  var all = {}; PARTIES.forEach(function (p) { all[p.id] = true; });
  var saveP = S.partyOn, saveK = S.kindOn; 
  var mv = clampView({ cx: e.xy[0], cy: e.xy[1], h: 2.5 * DATA.DEG });
  miniView = mv; mini._view = mv;
  var saveL = S.leader; S.leader = null;
  S.partyOn = all; S.kindOn = { battle: true, killing: true, death: true, event: true };
  drawMap(mini, { view: mv, D: e.d + 0.002, highlight: i });
  S.partyOn = saveP; S.kindOn = saveK; S.leader = saveL;
  if (!mini._g) { mini._g = true; attachGestures(mini, { get: function () { return miniView; }, set: function (v) { miniView = clampView(v); mini._view = miniView; redrawMini(S.sel); }, tap: function (x, y) { var hit = hitTest(mini, x, y); if (!hit) return; if (hit.t === "cl") { miniView = clusterView(hit.ids, miniView.h, mini._geom.ch); mini._view = miniView; redrawMini(S.sel); } else openDetail(hit.i, true); } }); }
}
function redrawMini(i) {
  var e = DATA.ev[i], mini = $("#mini"), saveP = S.partyOn, saveK = S.kindOn, all = {}; PARTIES.forEach(function (p) { all[p.id] = true; });
  S.partyOn = all; S.kindOn = { battle: true, killing: true, death: true, event: true }; mini._view = miniView;
  var saveL = S.leader; S.leader = null; drawMap(mini, { view: miniView, D: e.d + 0.002, highlight: i }); S.partyOn = saveP; S.kindOn = saveK; S.leader = saveL;
}
function closeDetail(fromPop) { $("#detail").hidden = true; S.sel = null; var m = $("#mini"); if (m) m._g = false; if (!fromPop && history.state && history.state.v === "detail") history.back(); }
function showOnMap(i) {
  var e = DATA.ev[i]; closeDetail(); if (!$("#drawer").hidden) $("#drawer").hidden = true;
  setPlaying(false); S.preset = ""; buildPresets(); S.view = clampView({ cx: e.xy[0], cy: e.xy[1], h: 2.6 * DATA.DEG }); setD(Math.max(MIN_D, e.d + 0.002));
}

/* ---- leier-uitsig ---- */
function leaderName(id) { var L = DATA.leaders.filter(function (l) { return l.id === id; })[0]; return L ? L.name : ""; }
function updateLeaderBtn() {
  var b = $("#leadBtn"); if (!b) return;
  b.classList.toggle("on", !!S.leader);
  b.textContent = S.leader ? T("leaderOn", { n: leaderName(S.leader) }) + " ✕" : T("leader") + " ▾";
  b.setAttribute("aria-label", T("leaderAria"));
}
function buildLeaderMenu() {
  var m = $("#leadMenu");
  m.innerHTML = '<button class="lm' + (S.leader ? "" : " on") + '" data-l="">' + esc(T("all")) + "</button>" + DATA.leaders.map(function (l) {
    return '<button class="lm' + (S.leader === l.id ? " on" : "") + '" data-l="' + l.id + '"><i style="background:' + l.col + '"></i>' + esc(l.name) + "</button>";
  }).join("");
}
function toast(t) { var el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast._t); toast._t = setTimeout(function () { el.hidden = true; }, 3200); }
function setLeader(id) {
  S.leader = id || null; $("#leadMenu").hidden = true; updateLeaderBtn(); buildLeaderMenu(); renderMain();
  if (S.leader) { var L = DATA.leaders.filter(function (l) { return l.id === S.leader; })[0]; if (L && !L.ev.length) toast(T("leaderNone")); }
}
var lastBox = null;
/* Gooi hoogte-alleen-veranderinge (URL-balk wys/versteek) weg; herpas net by 'n breedte- of aspekverandering. */
function refit(force) {
  var bw = mapEl.clientWidth, bh = mapEl.clientHeight, a = bw / Math.max(1, bh);
  if (!force && lastBox && Math.abs(bw - lastBox.w) < 2 && Math.abs(a - lastBox.a) / lastBox.a < 0.12) return;
  lastBox = { w: bw, a: a }; setHmax(); if (S.preset) S.view = fitView(S.preset, mapAspect()); else S.view = clampView(S.view); renderMain(); }

function init() {
  mapEl = $("#map"); prepLang(); applyLang(LANG);
  PARTIES.forEach(function (p) { S.partyOn[p.id] = true; }); KINDS.forEach(function (k) { S.kindOn[k.id] = true; });
  var sl = $("#slider"); sl.min = MIN_D; sl.max = MAX_D; sl.step = 0.0025; sl.value = MIN_D;
  setHmax(); lastBox = { w: mapEl.clientWidth, a: mapAspect() }; S.view = fitView("alles", mapAspect()); applyStatic(); buildPresets(); buildSpeeds(); buildLeaderMenu(); setPlaying(false); updateHud(); renderMain();
  $("#langsw").addEventListener("click", function (e) { var b = e.target.closest("[data-l]"); if (b) setLang(b.dataset.l); });
  $("#leadBtn").addEventListener("click", function () { var m = $("#leadMenu"); if (m.hidden) buildLeaderMenu(); m.hidden = !m.hidden; });
  $("#leadMenu").addEventListener("click", function (e) { var b = e.target.closest("[data-l]"); if (b) setLeader(b.dataset.l); });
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
    tap: function (x, y) {
      mapEl._view = S.view; var hit = hitTest(mapEl, x, y); $("#leadMenu").hidden = true; if (!hit) return;
      if (hit.t === "cl") { S.preset = ""; buildPresets(); S.view = clusterView(hit.ids, S.view.h, mapEl._geom.ch); renderMain(); } else openDetail(hit.i);
    }
  });
  window.addEventListener("popstate", function () {
    var v = history.state && history.state.v;
    if (v !== "detail") { $("#detail").hidden = true; S.sel = null; }
    if (v !== "detail" && v !== "drawer") $("#drawer").hidden = true;
  });
  var rt; window.addEventListener("resize", function () { clearTimeout(rt); rt = setTimeout(refit, 80); });
  if (window.ResizeObserver) { var ro; new ResizeObserver(function () { clearTimeout(ro); ro = setTimeout(refit, 60); }).observe(mapEl); }
  window.addEventListener("orientationchange", function () { setTimeout(function () { refit(true); }, 250); });
  window.__app = { S: S, setLang: setLang, setLeader: setLeader };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").then(function () { window.__swReg = true; }).catch(function (err) { window.__swErr = String(err); });
}
fetch("data.json").then(function (r) { return r.json(); }).then(function (d) { DATA = d; VW = d.VW; VH = d.VH; init(); });
