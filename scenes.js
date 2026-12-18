/* Dropframe demo — bespoke canvas destination scenes + illustrated demo travelers.
   No photographs are bundled: every spot card is drawn procedurally from the spot's
   city, category, neighborhood and lighting, so the demo ships zero personal photos. */
(function (global) {
  'use strict';

  function hashStr(s) {
    var h = 2166136261;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hex(c) {
    if (c.charAt(0) !== '#') { var m = c.match(/\d+/g) || [0, 0, 0]; return [+m[0], +m[1], +m[2]]; }
    var n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function mix(a, b, t) {
    var A = typeof a === 'string' ? hex(a) : a, B = typeof b === 'string' ? hex(b) : b;
    return 'rgb(' + Math.round(A[0] + (B[0] - A[0]) * t) + ',' + Math.round(A[1] + (B[1] - A[1]) * t) + ',' + Math.round(A[2] + (B[2] - A[2]) * t) + ')';
  }
  function rgba(c, a) { var C = hex(c); return 'rgba(' + C[0] + ',' + C[1] + ',' + C[2] + ',' + a + ')'; }

  var LIGHTS = {
    'Golden Hour':  { sky: ['#4E7FC4', '#F3B27A', '#FFD9A3'], sun: '#FFF0C2', sunY: 0.50, sea: ['#3E7FA8', '#1E4E73'], ground: '#C9A27A', dark: '#2A2233', warm: 0.18, glow: 0.55 },
    'Daylight':     { sky: ['#3E8FE0', '#8FC4F2', '#DDEEFB'], sun: '#FFFFFF', sunY: 0.20, sea: ['#2E9BD6', '#1670A8'], ground: '#D8C7A8', dark: '#1E2A3A', warm: 0, glow: 0.2 },
    'Bright Midday':{ sky: ['#2F86DE', '#86C0F2', '#D8ECFB'], sun: '#FFFFFF', sunY: 0.16, sea: ['#27A3DC', '#1372AC'], ground: '#DCCBAE', dark: '#1E2A3A', warm: 0, glow: 0.2 },
    'Overcast Soft':{ sky: ['#8E9BAA', '#B7C0CA', '#DDE1E6'], sun: '#EEF1F4', sunY: 0.25, sea: ['#6E8A9C', '#4C6677'], ground: '#BFB6A6', dark: '#2C3440', warm: -0.05, glow: 0.1 },
    'Blue Hour':    { sky: ['#0E1B3D', '#2C3F78', '#8C6A9A'], sun: '#F6D7B0', sunY: 0.56, sea: ['#1E3466', '#0F1E40'], ground: '#3A3550', dark: '#0B0E1C', warm: -0.05, glow: 0.5 },
    'Night':        { sky: ['#050814', '#0D1530', '#1D2748'], sun: '#E8EEFF', sunY: 0.18, sea: ['#0B1430', '#050A1C'], ground: '#161A2A', dark: '#05070E', warm: -0.1, glow: 0.7 },
    'Night Neon':   { sky: ['#06071A', '#141038', '#2A1650'], sun: '#E8EEFF', sunY: 0.18, sea: ['#0C1030', '#06081C'], ground: '#16142A', dark: '#05060E', warm: -0.1, glow: 0.9 }
  };
  function lightOf(name) { return LIGHTS[name] || LIGHTS['Daylight']; }
  function isNightish(name) { return name === 'Night' || name === 'Night Neon' || name === 'Blue Hour'; }

  var CITY = {
    'tokyo':       { accent: '#FF4D8D', sea: false },
    'paris':       { accent: '#E6B87A', sea: false },
    'amalfi-coast':{ accent: '#F59E0B', sea: true },
    'santorini':   { accent: '#1F5FBF', sea: true },
    'new-york':    { accent: '#F59E0B', sea: false },
    'kyoto':       { accent: '#E84A27', sea: false },
    'bali':        { accent: '#10B981', sea: true },
    'bora-bora':   { accent: '#2DD4BF', sea: true },
    'london':      { accent: '#E11D48', sea: false },
    'seoul':       { accent: '#A855F7', sea: false },
    'custom':      { accent: '#0066CC', sea: false }
  };

  function sky(ctx, w, h, L, horizon, r) {
    var g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, L.sky[0]); g.addColorStop(0.62, L.sky[1]); g.addColorStop(1, L.sky[2]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, horizon + 1);
    // sun / moon
    var sx = w * (0.25 + r() * 0.5), sy = horizon * L.sunY;
    var rad = w * (L.glow > 0.5 ? 0.10 : 0.07);
    var sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 3.2);
    sg.addColorStop(0, rgba(L.sun, 0.85)); sg.addColorStop(0.35, rgba(L.sun, 0.25)); sg.addColorStop(1, rgba(L.sun, 0));
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sx, sy, rad * 3.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = L.sun; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
    if (L === LIGHTS['Night'] || L === LIGHTS['Night Neon']) {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (var i = 0; i < 40; i++) { ctx.fillRect(r() * w, r() * horizon * 0.8, 1.2, 1.2); }
    } else {
      // clouds
      ctx.fillStyle = 'rgba(255,255,255,' + (L === LIGHTS['Overcast Soft'] ? 0.55 : 0.35) + ')';
      var n = 2 + Math.floor(r() * 3);
      for (var c = 0; c < n; c++) {
        var cx = r() * w, cy = horizon * (0.12 + r() * 0.4), cw = w * (0.12 + r() * 0.18);
        ctx.beginPath(); ctx.ellipse(cx, cy, cw, cw * 0.28, 0, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.ellipse(cx + cw * 0.3, cy - cw * 0.12, cw * 0.55, cw * 0.25, 0, 0, Math.PI * 2); ctx.fill();
      }
    }
    return sx;
  }

  function sea(ctx, w, h, L, y, r, tint) {
    var g = ctx.createLinearGradient(0, y, 0, h);
    g.addColorStop(0, tint ? mix(L.sea[0], tint, 0.35) : L.sea[0]); g.addColorStop(1, L.sea[1]);
    ctx.fillStyle = g; ctx.fillRect(0, y, w, h - y);
    ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
    for (var i = 0; i < 14; i++) {
      var yy = y + (h - y) * r(), xx = r() * w, len = w * (0.04 + r() * 0.1);
      ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + len, yy); ctx.stroke();
    }
  }

  function windows(ctx, x, y, bw, bh, r, L, color) {
    var lit = isNightish(L._name) || L._name === 'Blue Hour';
    var cols = Math.max(1, Math.floor(bw / 7)), rows = Math.max(1, Math.floor(bh / 9));
    for (var i = 0; i < cols; i++) for (var j = 0; j < rows; j++) {
      var on = r() < (lit ? 0.55 : 0.25);
      ctx.fillStyle = on ? (lit ? color : 'rgba(255,255,255,0.45)') : 'rgba(0,0,0,0.18)';
      ctx.fillRect(x + 3 + i * 7, y + 4 + j * 9, 3, 4.5);
    }
  }

  function skyline(ctx, w, h, base, r, L, opts) {
    opts = opts || {};
    var x = -10;
    while (x < w + 10) {
      var bw = w * (0.07 + r() * 0.1), bh = h * (0.12 + r() * (opts.tall ? 0.34 : 0.22));
      ctx.fillStyle = opts.color || mix(L.dark, '#3A4560', r() * 0.5);
      ctx.fillRect(x, base - bh, bw, bh + 2);
      if (opts.roofs && r() < 0.3) { ctx.beginPath(); ctx.moveTo(x, base - bh); ctx.lineTo(x + bw / 2, base - bh - bw * 0.6); ctx.lineTo(x + bw, base - bh); ctx.fill(); }
      L._name = L._name;
      windows(ctx, x, base - bh, bw, bh, r, L, opts.winColor || '#FFD98A');
      if (opts.neon && r() < 0.45) {
        ctx.fillStyle = ['#FF4D8D', '#00D4FF', '#FFD23F', '#7CFF6B'][Math.floor(r() * 4)];
        ctx.fillRect(x + bw * 0.15, base - bh + 6, bw * 0.18, bh * 0.45);
      }
      x += bw + 2 + r() * 4;
    }
  }

  function hills(ctx, w, base, r, color, amp) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, base);
    var y = base - amp * (0.4 + r() * 0.4);
    ctx.lineTo(0, y);
    for (var x = 0; x <= w; x += w / 6) { ctx.lineTo(x + w / 12, base - amp * (0.3 + r() * 0.7)); ctx.lineTo(x + w / 6, base - amp * (0.2 + r() * 0.5)); }
    ctx.lineTo(w, base); ctx.closePath(); ctx.fill();
  }

  function cliffTown(ctx, w, h, base, r, L, white) {
    // stacked houses climbing a hillside
    var colors = white ? ['#FFFFFF', '#F4F1EA', '#E9E6DE', '#FBF9F4'] : ['#F4C9A3', '#F7E3C3', '#EFA98A', '#FBE8D0', '#E88C7A', '#F6D7A8'];
    hills(ctx, w, base, r, white ? '#6E5A4C' : '#5E6B4A', h * 0.42);
    for (var row = 0; row < 6; row++) {
      var y = base - row * h * 0.055 - h * 0.02;
      var x = w * (0.02 + row * 0.06) + r() * 10;
      while (x < w * (0.98 - row * 0.05)) {
        var bw = w * (0.06 + r() * 0.05), bh = h * (0.045 + r() * 0.03);
        ctx.fillStyle = colors[Math.floor(r() * colors.length)];
        ctx.fillRect(x, y - bh, bw, bh);
        if (white && r() < 0.35) { ctx.fillStyle = '#1F5FBF'; ctx.beginPath(); ctx.arc(x + bw / 2, y - bh, bw * 0.42, Math.PI, 0); ctx.fill(); }
        else if (!white && r() < 0.3) { ctx.fillStyle = '#B5543A'; ctx.beginPath(); ctx.moveTo(x - 1, y - bh); ctx.lineTo(x + bw / 2, y - bh - bh * 0.35); ctx.lineTo(x + bw + 1, y - bh); ctx.fill(); }
        ctx.fillStyle = isNightish(L._name) ? '#FFD98A' : 'rgba(30,40,60,0.55)';
        ctx.fillRect(x + bw * 0.35, y - bh * 0.65, bw * 0.25, bh * 0.35);
        x += bw + 2 + r() * 5;
      }
    }
  }

  function torii(ctx, x, base, s, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - s * 0.42, base - s, s * 0.09, s);
    ctx.fillRect(x + s * 0.33, base - s, s * 0.09, s);
    ctx.fillRect(x - s * 0.5, base - s * 0.78, s, s * 0.07);
    ctx.beginPath(); ctx.moveTo(x - s * 0.62, base - s * 0.95); ctx.quadraticCurveTo(x, base - s * 1.08, x + s * 0.62, base - s * 0.95);
    ctx.lineTo(x + s * 0.6, base - s * 0.86); ctx.quadraticCurveTo(x, base - s * 0.99, x - s * 0.6, base - s * 0.86); ctx.closePath(); ctx.fill();
  }

  function pagoda(ctx, x, base, s, L) {
    for (var i = 0; i < 5; i++) {
      var yy = base - i * s * 0.42, ww = s * (1 - i * 0.12);
      ctx.fillStyle = '#E8DCC4'; ctx.fillRect(x - ww * 0.3, yy - s * 0.36, ww * 0.6, s * 0.36);
      ctx.fillStyle = '#3B3A44'; ctx.beginPath(); ctx.moveTo(x - ww * 0.6, yy - s * 0.3); ctx.quadraticCurveTo(x, yy - s * 0.5, x + ww * 0.6, yy - s * 0.3); ctx.lineTo(x + ww * 0.5, yy - s * 0.4); ctx.lineTo(x - ww * 0.5, yy - s * 0.4); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#3B3A44'; ctx.fillRect(x - 1.5, base - 5 * s * 0.42 - s * 0.25, 3, s * 0.3);
  }

  function tower(ctx, x, base, s, L) {
    ctx.strokeStyle = mix(L.dark, '#000000', 0.2); ctx.lineWidth = Math.max(1.5, s * 0.035); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.32, base); ctx.quadraticCurveTo(x - s * 0.12, base - s * 0.45, x - s * 0.05, base - s * 0.62);
    ctx.moveTo(x + s * 0.32, base); ctx.quadraticCurveTo(x + s * 0.12, base - s * 0.45, x + s * 0.05, base - s * 0.62);
    ctx.moveTo(x - s * 0.05, base - s * 0.62); ctx.lineTo(x, base - s);
    ctx.moveTo(x + s * 0.05, base - s * 0.62); ctx.lineTo(x, base - s);
    ctx.moveTo(x - s * 0.2, base - s * 0.36); ctx.lineTo(x + s * 0.2, base - s * 0.36);
    ctx.moveTo(x - s * 0.1, base - s * 0.62); ctx.lineTo(x + s * 0.1, base - s * 0.62);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - s * 0.2, base - s * 0.36); ctx.quadraticCurveTo(x, base - s * 0.5, x + s * 0.2, base - s * 0.36); ctx.stroke();
  }

  function bigBen(ctx, x, base, s, L) {
    ctx.fillStyle = mix('#C9B48A', L.dark, isNightish(L._name) ? 0.45 : 0.1);
    ctx.fillRect(x - s * 0.13, base - s * 0.8, s * 0.26, s * 0.8);
    ctx.fillStyle = isNightish(L._name) ? '#BFE3FF' : '#F4F1E6';
    ctx.beginPath(); ctx.arc(x, base - s * 0.66, s * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = mix('#6E7F72', L.dark, 0.2);
    ctx.beginPath(); ctx.moveTo(x - s * 0.16, base - s * 0.8); ctx.lineTo(x, base - s); ctx.lineTo(x + s * 0.16, base - s * 0.8); ctx.closePath(); ctx.fill();
  }

  function palace(ctx, x, base, s, r) {
    ctx.fillStyle = '#B5432F'; ctx.fillRect(x - s * 0.45, base - s * 0.35, s * 0.9, s * 0.35);
    for (var i = 0; i < 7; i++) { ctx.fillStyle = '#E9DDC4'; ctx.fillRect(x - s * 0.4 + i * s * 0.13, base - s * 0.32, s * 0.04, s * 0.32); }
    ctx.fillStyle = '#2F4A3E';
    ctx.beginPath(); ctx.moveTo(x - s * 0.62, base - s * 0.34); ctx.quadraticCurveTo(x - s * 0.5, base - s * 0.5, x - s * 0.3, base - s * 0.5); ctx.lineTo(x + s * 0.3, base - s * 0.5); ctx.quadraticCurveTo(x + s * 0.5, base - s * 0.5, x + s * 0.62, base - s * 0.34); ctx.quadraticCurveTo(x, base - s * 0.42, x - s * 0.62, base - s * 0.34); ctx.fill();
    ctx.fillStyle = '#B5432F'; ctx.fillRect(x - s * 0.25, base - s * 0.66, s * 0.5, s * 0.16);
    ctx.fillStyle = '#2F4A3E';
    ctx.beginPath(); ctx.moveTo(x - s * 0.4, base - s * 0.64); ctx.quadraticCurveTo(x, base - s * 0.86, x + s * 0.4, base - s * 0.64); ctx.quadraticCurveTo(x, base - s * 0.7, x - s * 0.4, base - s * 0.64); ctx.fill();
  }

  function fuji(ctx, x, base, s) {
    ctx.fillStyle = '#5C6E94'; ctx.beginPath(); ctx.moveTo(x - s, base); ctx.quadraticCurveTo(x - s * 0.3, base - s * 0.5, x - s * 0.16, base - s * 0.62); ctx.lineTo(x + s * 0.16, base - s * 0.62); ctx.quadraticCurveTo(x + s * 0.3, base - s * 0.5, x + s, base); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F4F7FB'; ctx.beginPath(); ctx.moveTo(x - s * 0.3, base - s * 0.45); ctx.lineTo(x - s * 0.16, base - s * 0.62); ctx.lineTo(x + s * 0.16, base - s * 0.62); ctx.lineTo(x + s * 0.3, base - s * 0.45); ctx.lineTo(x + s * 0.18, base - s * 0.5); ctx.lineTo(x + s * 0.08, base - s * 0.43); ctx.lineTo(x - s * 0.05, base - s * 0.5); ctx.lineTo(x - s * 0.17, base - s * 0.42); ctx.closePath(); ctx.fill();
  }

  function palms(ctx, x, base, s, r, lean) {
    ctx.strokeStyle = '#5A4632'; ctx.lineWidth = Math.max(2, s * 0.06);
    var tx = x + lean * s * 0.35, ty = base - s;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + lean * s * 0.1, base - s * 0.6, tx, ty); ctx.stroke();
    ctx.fillStyle = '#1F7A4D';
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI + (i / 5) * Math.PI + (r() - 0.5) * 0.2;
      ctx.beginPath(); ctx.moveTo(tx, ty);
      ctx.quadraticCurveTo(tx + Math.cos(a) * s * 0.35, ty + Math.sin(a) * s * 0.35 - s * 0.1, tx + Math.cos(a) * s * 0.6, ty + Math.sin(a) * s * 0.25 + s * 0.12);
      ctx.quadraticCurveTo(tx + Math.cos(a) * s * 0.3, ty + Math.sin(a) * s * 0.15, tx, ty);
      ctx.fill();
    }
  }

  function bungalows(ctx, w, y, r, L) {
    for (var i = 0; i < 4; i++) {
      var x = w * (0.1 + i * 0.22) + r() * 8, s = w * 0.13;
      ctx.fillStyle = '#8A6A48'; ctx.fillRect(x - s * 0.1, y + s * 0.45, s * 1.2, s * 0.06);
      ctx.fillStyle = '#E9DDC4'; ctx.fillRect(x, y, s, s * 0.45);
      ctx.fillStyle = '#7A5A36'; ctx.beginPath(); ctx.moveTo(x - s * 0.15, y + s * 0.02); ctx.lineTo(x + s * 0.5, y - s * 0.4); ctx.lineTo(x + s * 1.15, y + s * 0.02); ctx.closePath(); ctx.fill();
    }
  }

  function peak(ctx, x, base, s, L) {
    ctx.fillStyle = '#2E5A45'; ctx.beginPath(); ctx.moveTo(x - s * 0.9, base); ctx.lineTo(x - s * 0.25, base - s * 0.7); ctx.lineTo(x - s * 0.05, base - s); ctx.lineTo(x + s * 0.12, base - s * 0.78); ctx.lineTo(x + s * 0.3, base - s * 0.86); ctx.lineTo(x + s * 0.9, base); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(20,50,38,0.5)'; ctx.beginPath(); ctx.moveTo(x - s * 0.05, base - s); ctx.lineTo(x + s * 0.3, base - s * 0.86); ctx.lineTo(x + s * 0.9, base); ctx.lineTo(x + s * 0.1, base); ctx.closePath(); ctx.fill();
  }

  function terraces(ctx, w, h, base, r) {
    for (var i = 0; i < 7; i++) {
      var y = base - i * h * 0.045;
      ctx.fillStyle = mix('#6FB04A', '#2F7A3A', i / 7);
      ctx.beginPath(); ctx.moveTo(0, y);
      for (var x = 0; x <= w; x += w / 5) ctx.quadraticCurveTo(x + w / 10, y - h * 0.02 * (1 + r()), x + w / 5, y);
      ctx.lineTo(w, y + h * 0.05); ctx.lineTo(0, y + h * 0.05); ctx.closePath(); ctx.fill();
    }
  }

  function blossom(ctx, w, h, r, color) {
    // cherry / foliage branches in the corners
    ctx.fillStyle = color;
    for (var i = 0; i < 46; i++) {
      var x = r() < 0.5 ? r() * w * 0.35 : w - r() * w * 0.35, y = r() * h * 0.28;
      ctx.globalAlpha = 0.55 + r() * 0.4;
      ctx.beginPath(); ctx.arc(x, y, 2 + r() * 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function street(ctx, w, h, horizon, r, L, cityId, cat) {
    var vp = w * (0.35 + r() * 0.3);
    var g = ctx.createLinearGradient(0, horizon, 0, h);
    g.addColorStop(0, mix(L.ground, '#FFFFFF', 0.1)); g.addColorStop(1, mix(L.ground, L.dark, 0.35));
    ctx.fillStyle = g; ctx.fillRect(0, horizon, w, h - horizon);
    // buildings left/right in perspective
    var left = cityId === 'paris' || cityId === 'london' ? '#D9CBB2' : '#C9CDD6';
    for (var side = 0; side < 2; side++) {
      var n = 3 + Math.floor(r() * 2);
      for (var i = 0; i < n; i++) {
        var t0 = i / n, t1 = (i + 1) / n;
        var xEdge0 = side === 0 ? 0 : w, xEdge1 = side === 0 ? 0 : w;
        var topFar = horizon - h * 0.22, topNear = horizon - h * 0.5;
        var xin0 = side === 0 ? vp * 0.55 * (1 - t0) : w - (w - vp) * 0.55 * (1 - t0);
        var xin1 = side === 0 ? vp * 0.55 * (1 - t1) : w - (w - vp) * 0.55 * (1 - t1);
        var yTop0 = topNear + (topFar - topNear) * t0, yTop1 = topNear + (topFar - topNear) * t1;
        var yBot0 = h - (h - horizon) * t0 * 0.55, yBot1 = h - (h - horizon) * t1 * 0.55;
        ctx.fillStyle = mix(side === 0 ? left : mix(left, L.dark, 0.15), L.dark, t0 * 0.25 + r() * 0.1);
        ctx.beginPath(); ctx.moveTo(xEdge0, yTop0); ctx.lineTo(xin0, yTop0); ctx.lineTo(xin1, yTop1); ctx.lineTo(xEdge1, yTop1); ctx.lineTo(xEdge1, yBot1); ctx.lineTo(xin1, yBot1 + (h - horizon) * 0.25); ctx.lineTo(xin0, yBot0 + (h - horizon) * 0.25); ctx.lineTo(xEdge0, yBot0); ctx.closePath(); ctx.fill();
        ctx.fillStyle = isNightish(L._name) ? 'rgba(255,214,130,0.85)' : 'rgba(40,60,90,0.45)';
        ctx.fillRect(Math.min(xin0, xin1) + (side === 0 ? 4 : -12), (yTop0 + yTop1) / 2 + 8, 7, 12);
      }
    }
    if (cat === 'Cafés & Rooftops') cafe(ctx, w, h, horizon, r, L, cityId);
    if (cat === 'Nightlife' || isNightish(L._name)) lanterns(ctx, w, horizon, r, L, cityId);
  }

  function lanterns(ctx, w, horizon, r, L, cityId) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, horizon - w * 0.36); ctx.quadraticCurveTo(w / 2, horizon - w * 0.28, w, horizon - w * 0.36); ctx.stroke();
    var n = 7;
    for (var i = 0; i < n; i++) {
      var t = (i + 0.5) / n, x = t * w, y = horizon - w * 0.36 + Math.sin(t * Math.PI) * w * 0.08;
      var col = cityId === 'tokyo' || cityId === 'kyoto' ? '#E8453C' : (cityId === 'seoul' ? '#F2C14E' : '#FFD27A');
      var gg = ctx.createRadialGradient(x, y + 8, 0, x, y + 8, 18); gg.addColorStop(0, rgba(col, 0.6)); gg.addColorStop(1, rgba(col, 0));
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y + 8, 18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y + 8, 5.5, 8, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  function cafe(ctx, w, h, horizon, r, L, cityId) {
    // café table + chairs in foreground, awning
    var aw = cityId === 'paris' ? '#9E2B2B' : (CITY[cityId] ? CITY[cityId].accent : '#0066CC');
    ctx.fillStyle = aw; ctx.beginPath(); ctx.moveTo(0, horizon - h * 0.2); ctx.lineTo(w * 0.42, horizon - h * 0.24); ctx.lineTo(w * 0.42, horizon - h * 0.14); ctx.lineTo(0, horizon - h * 0.1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (var i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(w * 0.42 * (i / 4) + w * 0.05, horizon - h * (0.13 + i * 0.008)); ctx.lineTo(w * 0.42 * ((i + 0.5) / 4) + w * 0.05, horizon - h * (0.125 + i * 0.008)); ctx.lineTo(w * 0.42 * (i / 4) + w * 0.05, horizon - h * (0.1 + i * 0.01)); ctx.fill(); }
    var tx = w * 0.62, ty = h * 0.84, s = w * 0.2;
    ctx.fillStyle = '#3A3A40'; ctx.fillRect(tx - 2, ty, 4, h * 0.12);
    ctx.fillStyle = '#F3EFE6'; ctx.beginPath(); ctx.ellipse(tx, ty, s, s * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.ellipse(tx - s * 0.3, ty - 2, s * 0.16, s * 0.06, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7A4A2A'; ctx.fillRect(tx + s * 0.15, ty - s * 0.2, s * 0.16, s * 0.18);
    ctx.fillStyle = '#2E2E34';
    ctx.fillRect(tx - s * 1.7, ty - s * 0.5, s * 0.55, s * 0.12); ctx.fillRect(tx - s * 1.7, ty - s * 1.2, s * 0.1, s * 0.8);
    ctx.fillRect(tx + s * 1.2, ty - s * 0.5, s * 0.55, s * 0.12); ctx.fillRect(tx + s * 1.65, ty - s * 1.2, s * 0.1, s * 0.8);
  }

  function rooftop(ctx, w, h, horizon, r, L) {
    ctx.fillStyle = mix(L.ground, L.dark, 0.4); ctx.fillRect(0, h * 0.86, w, h * 0.14);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, h * 0.8, w, 3);
    for (var i = 0; i <= 8; i++) ctx.fillRect(i * w / 8, h * 0.8, 2, h * 0.07);
  }

  function drawScene(canvas, spot, lightName, opts) {
    opts = opts || {};
    var w = canvas.width, h = canvas.height, ctx = canvas.getContext('2d');
    var seed = hashStr((spot.id || spot.name || '') + '|' + (lightName || ''));
    var r = rng(seed);
    var cityId = spot.cityId || 'custom';
    var city = CITY[cityId] || CITY.custom;
    var cat = spot.category || 'Landmarks';
    var L = Object.assign({}, lightOf(lightName || spot.defaultLight));
    L._name = lightName || spot.defaultLight || 'Daylight';
    if (cat === 'Nightlife' && !isNightish(L._name) && !lightName) { L = Object.assign({}, LIGHTS['Night Neon']); L._name = 'Night Neon'; }
    var name = ((spot.name || '') + ' ' + (spot.neighborhood || '')).toLowerCase();

    var wantsStreet = cat === 'Streets & Views' || cat === 'Cafés & Rooftops' || cat === 'Nightlife';
    var horizon = h * (wantsStreet ? 0.62 : 0.58);

    if (wantsStreet && cat !== 'Nightlife' ? true : wantsStreet) {
      sky(ctx, w, h, L, horizon, r);
      if (cat === 'Nightlife') {
        skyline(ctx, w, h, horizon + 2, r, L, { neon: cityId === 'tokyo' || cityId === 'seoul', tall: true });
        street(ctx, w, h, horizon, r, L, cityId, cat);
      } else {
        street(ctx, w, h, horizon, r, L, cityId, cat);
      }
    } else if (cat === 'Nature') {
      sky(ctx, w, h, L, horizon, r);
      if (cityId === 'bali') { hills(ctx, w, horizon + h * 0.05, r, '#3E7A4A', h * 0.35); terraces(ctx, w, h, h * 0.98, r); palms(ctx, w * 0.15, h * 0.9, h * 0.3, r, 1); }
      else if (cityId === 'bora-bora') { peak(ctx, w * 0.5, horizon + 2, h * 0.36, L); sea(ctx, w, h, L, horizon, r, '#2DD4BF'); palms(ctx, w * 0.1, h * 0.95, h * 0.34, r, 1); }
      else if (city.sea) { hills(ctx, w, horizon + 2, r, mix('#4C6B55', L.dark, 0.2), h * 0.3); sea(ctx, w, h, L, horizon, r); }
      else if (cityId === 'kyoto' || cityId === 'tokyo') { hills(ctx, w, horizon + 2, r, '#3F6B55', h * 0.34); ctx.fillStyle = mix('#6E8B6A', L.ground, 0.3); ctx.fillRect(0, horizon, w, h - horizon); blossom(ctx, w, h, r, cityId === 'kyoto' ? '#F6B8CC' : '#F3C3D3'); if (cityId === 'tokyo') fuji(ctx, w * 0.55, horizon + 2, h * 0.26); }
      else { hills(ctx, w, horizon + 2, r, '#4F7355', h * 0.28); ctx.fillStyle = mix('#6F9A5A', L.ground, 0.25); ctx.fillRect(0, horizon, w, h - horizon); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(w * 0.4, horizon); ctx.lineTo(w * 0.6, horizon); ctx.lineTo(w * 0.85, h); ctx.lineTo(w * 0.2, h); ctx.fill(); }
    } else {
      // Landmarks / custom
      sky(ctx, w, h, L, horizon, r);
      switch (cityId) {
        case 'tokyo':
          if (/fuji/.test(name)) fuji(ctx, w * 0.5, horizon + 2, h * 0.3);
          skyline(ctx, w, h, horizon + h * 0.2, r, L, { neon: true, tall: true });
          if (/shrine|temple|meiji|senso|torii/.test(name)) { ctx.fillStyle = mix('#7A7A70', L.ground, 0.4); ctx.fillRect(0, horizon + h * 0.18, w, h); torii(ctx, w * 0.5, h * 0.92, h * 0.36, '#C8372D'); }
          else { ctx.fillStyle = mix(L.ground, L.dark, 0.45); ctx.fillRect(0, horizon + h * 0.2, w, h); }
          break;
        case 'kyoto':
          hills(ctx, w, horizon + 2, r, '#3F6B55', h * 0.22);
          if (/pagoda|dera|temple|ji\b/.test(name)) { ctx.fillStyle = mix('#6E8B6A', L.ground, 0.3); ctx.fillRect(0, horizon, w, h - horizon); pagoda(ctx, w * 0.5, h * 0.9, h * 0.16, L); }
          else { ctx.fillStyle = mix('#7A7A70', L.ground, 0.4); ctx.fillRect(0, horizon, w, h - horizon); for (var t = 0; t < 4; t++) torii(ctx, w * (0.2 + t * 0.2), horizon + h * (0.12 + t * 0.08), h * (0.2 + t * 0.05), '#D0442F'); }
          blossom(ctx, w, h, r, '#F6B8CC');
          break;
        case 'paris':
          skyline(ctx, w, h, horizon + h * 0.12, r, L, { color: mix('#CFC2AA', L.dark, isNightish(L._name) ? 0.5 : 0.12), roofs: true });
          ctx.fillStyle = mix('#B8AD97', L.dark, 0.25); ctx.fillRect(0, horizon + h * 0.12, w, h);
          tower(ctx, w * (0.35 + r() * 0.3), horizon + h * 0.2, h * 0.5, L);
          break;
        case 'london':
          skyline(ctx, w, h, horizon + h * 0.05, r, L, { color: mix('#A9A295', L.dark, isNightish(L._name) ? 0.5 : 0.15) });
          bigBen(ctx, w * (0.25 + r() * 0.5), horizon + h * 0.08, h * 0.46, L);
          sea(ctx, w, h, L, horizon + h * 0.1, r, '#6E8A9C');
          // bridge
          ctx.strokeStyle = mix('#8A8F99', L.dark, 0.3); ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, h * 0.82); ctx.lineTo(w, h * 0.8); ctx.stroke();
          break;
        case 'new-york':
          skyline(ctx, w, h, horizon + h * 0.12, r, L, { tall: true });
          // Empire-like spire
          (function () { var x = w * (0.3 + r() * 0.4), bw = w * 0.12; ctx.fillStyle = mix(L.dark, '#4A5570', 0.3); ctx.fillRect(x - bw / 2, horizon - h * 0.25, bw, h * 0.4); ctx.fillRect(x - bw / 4, horizon - h * 0.33, bw / 2, h * 0.1); ctx.fillRect(x - 1.5, horizon - h * 0.42, 3, h * 0.1); })();
          ctx.fillStyle = mix(L.ground, L.dark, 0.5); ctx.fillRect(0, horizon + h * 0.12, w, h);
          if (/bridge|brooklyn/.test(name)) { ctx.strokeStyle = '#8C7B6A'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, h * 0.8); ctx.quadraticCurveTo(w / 2, h * 0.62, w, h * 0.8); ctx.stroke(); ctx.fillRect(w * 0.3, h * 0.6, w * 0.04, h * 0.22); ctx.fillRect(w * 0.66, h * 0.6, w * 0.04, h * 0.22); }
          break;
        case 'seoul':
          hills(ctx, w, horizon + 2, r, '#4B6A5A', h * 0.2);
          skyline(ctx, w, h, horizon + h * 0.1, r, L, { tall: true });
          (function () { var x = w * 0.78; ctx.fillStyle = mix(L.dark, '#4A5570', 0.4); ctx.fillRect(x - 3, horizon - h * 0.36, 6, h * 0.46); ctx.beginPath(); ctx.ellipse(x, horizon - h * 0.22, w * 0.05, h * 0.025, 0, 0, Math.PI * 2); ctx.fill(); })();
          ctx.fillStyle = mix('#B9A88C', L.dark, 0.25); ctx.fillRect(0, horizon + h * 0.1, w, h);
          palace(ctx, w * 0.45, h * 0.92, w * 0.6, r);
          break;
        case 'amalfi-coast':
          cliffTown(ctx, w, h, horizon + h * 0.2, r, L, false);
          sea(ctx, w, h, L, horizon + h * 0.2, r);
          break;
        case 'santorini':
          cliffTown(ctx, w, h, horizon + h * 0.2, r, L, true);
          sea(ctx, w, h, L, horizon + h * 0.2, r, '#1F5FBF');
          break;
        case 'bali':
          hills(ctx, w, horizon + 2, r, '#3E7A4A', h * 0.25);
          sea(ctx, w, h, L, horizon, r);
          // split temple gate
          ctx.fillStyle = '#4A4038';
          ctx.beginPath(); ctx.moveTo(w * 0.3, h * 0.95); ctx.lineTo(w * 0.34, h * 0.5); ctx.lineTo(w * 0.46, h * 0.46); ctx.lineTo(w * 0.47, h * 0.95); ctx.closePath(); ctx.fill();
          ctx.beginPath(); ctx.moveTo(w * 0.7, h * 0.95); ctx.lineTo(w * 0.66, h * 0.5); ctx.lineTo(w * 0.54, h * 0.46); ctx.lineTo(w * 0.53, h * 0.95); ctx.closePath(); ctx.fill();
          break;
        case 'bora-bora':
          peak(ctx, w * 0.52, horizon + 2, h * 0.36, L);
          sea(ctx, w, h, L, horizon, r, '#2DD4BF');
          bungalows(ctx, w, horizon + h * 0.12, r, L);
          palms(ctx, w * 0.08, h * 0.98, h * 0.36, r, 1);
          break;
        default:
          hills(ctx, w, horizon + 2, r, mix('#5C6E94', city.accent, 0.15), h * 0.3);
          skyline(ctx, w, h, horizon + h * 0.1, r, L, { roofs: true });
          ctx.fillStyle = mix(L.ground, L.dark, 0.35); ctx.fillRect(0, horizon + h * 0.1, w, h);
      }
    }

    if (cat === 'Cafés & Rooftops' && /rooftop|roof/.test(name)) rooftop(ctx, w, h, horizon, r, L);

    // warm / cool grade
    if (L.warm > 0) { ctx.fillStyle = 'rgba(255,170,80,' + (L.warm * 0.6) + ')'; ctx.fillRect(0, 0, w, h); }
    if (L.warm < 0 && L._name === 'Overcast Soft') { ctx.fillStyle = 'rgba(200,210,220,0.12)'; ctx.fillRect(0, 0, w, h); }
    // subtle vignette
    var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.75);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
  }

  /* ---------------- Illustrated demo travelers ---------------- */
  var TRAVELERS = [
    { id: 'demo-solo', label: 'Solo traveler', sub: 'Illustrated', kind: 'solo', bg: ['#E9EDF2', '#CFD6DF'], skin: '#C98E68', hair: '#2B211C', top: '#F4F1EA', accent: '#0066CC' },
    { id: 'demo-couple', label: 'Couple', sub: 'Illustrated', kind: 'couple', bg: ['#F1ECE6', '#D9D0C6'], skin: '#8D5A3C', hair: '#1B1512', top: '#E7EEF7', accent: '#C8553D' },
    { id: 'demo-friends', label: 'Friends', sub: 'Illustrated', kind: 'friends', bg: ['#E8F0EC', '#CCDAD3'], skin: '#E0B08C', hair: '#5A3A22', top: '#2F3A4A', accent: '#E0A526' }
  ];

  function studioBg(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    var rg = ctx.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, w * 0.6);
    rg.addColorStop(0, 'rgba(255,255,255,0.55)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = rg; ctx.fillRect(0, 0, w, h);
  }

  function person(ctx, cx, baseY, s, p, o) {
    o = o || {};
    // body
    ctx.fillStyle = p.top;
    ctx.beginPath();
    ctx.moveTo(cx - s * 0.62, baseY);
    ctx.quadraticCurveTo(cx - s * 0.6, baseY - s * 0.95, cx - s * 0.26, baseY - s * 1.08);
    ctx.lineTo(cx + s * 0.26, baseY - s * 1.08);
    ctx.quadraticCurveTo(cx + s * 0.6, baseY - s * 0.95, cx + s * 0.62, baseY);
    ctx.closePath(); ctx.fill();
    // collar / accent
    ctx.fillStyle = p.accent; ctx.globalAlpha = 0.9;
    ctx.beginPath(); ctx.moveTo(cx - s * 0.14, baseY - s * 1.08); ctx.lineTo(cx, baseY - s * 0.86); ctx.lineTo(cx + s * 0.14, baseY - s * 1.08); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    // neck
    ctx.fillStyle = mix(p.skin, '#000000', 0.08); ctx.fillRect(cx - s * 0.1, baseY - s * 1.22, s * 0.2, s * 0.2);
    // hair back
    ctx.fillStyle = p.hair;
    if (o.longHair) { ctx.beginPath(); ctx.ellipse(cx, baseY - s * 1.45, s * 0.36, s * 0.5, 0, 0, Math.PI * 2); ctx.fill(); }
    // head
    ctx.fillStyle = p.skin; ctx.beginPath(); ctx.ellipse(cx, baseY - s * 1.5, s * 0.29, s * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    // hair
    ctx.fillStyle = p.hair; ctx.beginPath(); ctx.ellipse(cx, baseY - s * 1.66, s * 0.31, s * 0.24, 0, Math.PI, Math.PI * 2); ctx.fill();
    if (o.hat) { ctx.fillStyle = o.hat; ctx.beginPath(); ctx.ellipse(cx, baseY - s * 1.78, s * 0.5, s * 0.08, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.ellipse(cx, baseY - s * 1.86, s * 0.3, s * 0.16, 0, Math.PI, Math.PI * 2); ctx.fill(); }
    // face
    ctx.fillStyle = '#1E1A18';
    ctx.beginPath(); ctx.arc(cx - s * 0.1, baseY - s * 1.5, s * 0.025, 0, Math.PI * 2); ctx.arc(cx + s * 0.1, baseY - s * 1.5, s * 0.025, 0, Math.PI * 2); ctx.fill();
    if (o.sun) { ctx.fillStyle = 'rgba(20,20,24,0.85)'; ctx.fillRect(cx - s * 0.22, baseY - s * 1.56, s * 0.18, s * 0.1); ctx.fillRect(cx + s * 0.04, baseY - s * 1.56, s * 0.18, s * 0.1); ctx.fillRect(cx - s * 0.04, baseY - s * 1.53, s * 0.08, s * 0.02); }
    ctx.strokeStyle = 'rgba(90,40,30,0.7)'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, baseY - s * 1.4, s * 0.09, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
  }

  function drawTraveler(ctx, w, h, t, withBg) {
    if (withBg) studioBg(ctx, w, h, t);
    var s = h * 0.36, base = h * 1.02;
    if (t.kind === 'solo') person(ctx, w * 0.5, base, s, t, { sun: true });
    else if (t.kind === 'couple') {
      person(ctx, w * 0.38, base, s * 0.96, t, { longHair: true });
      person(ctx, w * 0.64, base, s * 1.02, { skin: '#D8A882', hair: '#3A2A20', top: '#F7F3EA', accent: '#1F5FBF' }, {});
    } else {
      person(ctx, w * 0.26, base, s * 0.9, { skin: '#8D5A3C', hair: '#15110F', top: '#F2C14E', accent: '#2F3A4A' }, {});
      person(ctx, w * 0.74, base, s * 0.9, { skin: '#C98E68', hair: '#2B211C', top: '#E7EEF7', accent: '#C8553D' }, { longHair: true });
      person(ctx, w * 0.5, base, s, t, { hat: '#D9C7A3' });
    }
  }

  function travelerById(id) { for (var i = 0; i < TRAVELERS.length; i++) if (TRAVELERS[i].id === id) return TRAVELERS[i]; return TRAVELERS[0]; }

  global.DFScenes = {
    drawScene: drawScene,
    drawTraveler: drawTraveler,
    studioBg: studioBg,
    TRAVELERS: TRAVELERS,
    travelerById: travelerById,
    LIGHTS: LIGHTS,
    hashStr: hashStr,
    isNightish: isNightish
  };
})(window);
