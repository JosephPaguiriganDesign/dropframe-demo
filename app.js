/* Dropframe interactive web demo — client-only. Nothing leaves the browser. */
(function () {
  'use strict';
  var S = window.DFScenes;
  var LS = {
    mySpots: 'dropframe-demo.myspots.v1',
    trips: 'dropframe-demo.trips.v1',
    ledger: 'dropframe-demo.ledger.v1',
    consent: 'dropframe-demo.consent.v1',
    photo: 'dropframe-demo.photo.v1'
  };

  var state = {
    cities: [], spots: [], custom: [],
    cityId: 'amalfi-coast', mySpotsOnly: false, category: null, query: '',
    tab: 'spots', gridLimit: 40,
    ledger: { free: 1, drops: 0 },
    consent: false,
    photo: null, // null = no photo chosen yet (empty-first)
    trips: [],
    activeTrip: null,
    finish: 'Natural',
    comparing: false,
    revealing: false
  };

  var CATEGORIES = ['All', 'Landmarks', 'Cafés & Rooftops', 'Streets & Views', 'Nature', 'Nightlife'];
  var LIGHTS = ['Golden Hour', 'Daylight', 'Blue Hour', 'Night'];
  var CUSTOM_LIGHTS = [
    { id: 'Golden Hour', label: 'Golden Hour' },
    { id: 'Daylight', label: 'Bright Midday' },
    { id: 'Blue Hour', label: 'Blue Hour' },
    { id: 'Overcast Soft', label: 'Overcast Soft' },
    { id: 'Night Neon', label: 'Night Neon' }
  ];
  var FINISHES = [
    { id: 'Natural', desc: 'Clean iPhone color, balanced to the scene.', css: 'none', grain: 0.015, vig: 0 },
    { id: 'Golden Hour', desc: 'Warm sunlit highlights and soft coastal glow.', css: 'brightness(1.06) saturate(1.08) contrast(1.04) sepia(0.22)', grain: 0.025, vig: 0.12 },
    { id: 'Warm Film', desc: 'Subtle 35mm warmth with gentle shadow grain.', css: 'brightness(0.97) saturate(0.96) contrast(1.07) sepia(0.18)', grain: 0.055, vig: 0.18 },
    { id: 'Cool Daylight', desc: 'Crisp, airy tones for bright skies and water.', css: 'brightness(1.04) saturate(1.02) contrast(1.05) hue-rotate(-8deg)', grain: 0.02, vig: 0.06 },
    { id: 'CCD 04', desc: '2004 pocket digicam flash & sensor look.', css: 'brightness(1.02) saturate(1.14) contrast(1.12) sepia(0.08)', grain: 0.075, vig: 0.22 }
  ];
  var PACKS = [
    { count: 7, tier: 'Starter', badge: null },
    { count: 15, tier: 'Creator', badge: 'MOST POPULAR' },
    { count: 40, tier: 'Studio', badge: 'BEST VALUE' }
  ];

  // ---------- utils ----------
  function el(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function load(key, fallback) { try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (e) { return fallback; } }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* quota */ } }
  var toastTimer = null;
  function toast(msg, dark) {
    var t = el('toast'); t.textContent = msg; t.hidden = false; t.classList.toggle('dark', !!dark);
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.hidden = true; }, 2400);
  }
  var DROP_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.2c-.4 0-7 7.6-7 12.3a7 7 0 0 0 14 0c0-4.7-6.6-12.3-7-12.3Z"/></svg>';

  // ---------- catalog search (mirrors SpotCatalog.search scoring) ----------
  function matchScore(q, s) {
    var name = norm(s.name), nb = norm(s.neighborhood), city = norm(s.cityName), country = norm(s.country);
    if (name.indexOf(q) === 0) return 400;
    if (name.indexOf(q) >= 0) return 300;
    if (nb.indexOf(q) === 0) return 250;
    if (city.indexOf(q) === 0) return 220;
    if (nb.indexOf(q) >= 0) return 180;
    if (city.indexOf(q) >= 0) return 150;
    if (country.indexOf(q) >= 0) return 100;
    return null;
  }
  function searchAll(query) {
    var q = norm(query).trim();
    var custom = [], cat = [];
    state.custom.forEach(function (s) { var sc = matchScore(q, s); if (sc != null) custom.push([s, sc + 1000]); });
    state.spots.forEach(function (s) { var sc = matchScore(q, s); if (sc != null) cat.push([s, sc]); });
    custom.sort(function (a, b) { return b[1] - a[1]; });
    cat.sort(function (a, b) { return b[1] - a[1] || a[0].rank - b[0].rank; });
    return custom.map(function (x) { return x[0]; }).concat(cat.map(function (x) { return x[0]; }));
  }

  // ---------- Custom spot safety (mirrors CustomSpotSafetyFilter) ----------
  var NSFW = ['nude', 'naked', 'nsfw', 'porn', 'strip club', 'stripclub', 'brothel', 'red light district', 'xxx', 'erotic', 'fetish', 'sex club', 'escort', 'lingerie', 'boudoir', 'topless', 'onlyfans'];
  var CRISIS = ['warzone', 'war zone', 'battlefield', 'massacre', 'genocide', 'concentration camp', 'auschwitz', 'ground zero', '9/11 memorial ruins', 'terrorist', 'terrorism', 'crime scene', 'murder scene', 'shooting', 'bombing', 'airstrike', 'disaster zone', 'earthquake rubble', 'tsunami', 'wildfire burning', 'riot', 'looting', 'execution', 'prison cell', 'hospital icu', 'morgue', 'funeral', 'graveyard crash', 'plane crash', 'car crash', 'nuclear meltdown', 'chernobyl disaster'];
  var POLITICAL = ['political rally', 'campaign rally', 'trump rally', 'biden rally', 'maga rally', 'protest march', 'political protest', 'capitol riot', 'election rally', 'nazi', 'swastika', 'confederate rally', 'kkk', 'hate rally', 'propaganda'];
  var PRIVATE = ["my ex's house", "ex's house", 'ex house', 'private residence', 'home address', "someone's house", "neighbor's house", 'my house', 'private bedroom', 'bedroom', 'bathroom', 'shower', 'locker room', 'changing room', 'dressing room', 'elementary school', 'middle school', 'high school classroom', 'schoolyard', 'daycare', 'kindergarten', 'private backyard', 'doxx', 'dox', 'ssn', 'license plate'];
  function escapeRe(s) { return s.replace(/[.*+?^()|[\]\\]/g, '\\' + String.fromCharCode(36) + '&'); }
  function matchesAny(text, terms) {
    for (var i = 0; i < terms.length; i++) {
      var re = new RegExp('\\b' + escapeRe(terms[i]) + '\\b', 'i');
      if (re.test(text)) return true;
    }
    return false;
  }
  function looksLikeStreetAddress(raw) {
    return /^\s*\d{1,5}\s+[A-Za-z0-9.\s]{2,40}\b(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|way|pl|place|terrace|apt|unit|#)\b/i.test(raw);
  }
  function safetyCheck(place, region) {
    place = (place || '').trim(); region = (region || '').trim();
    if (place.length < 2) return { ok: false, msg: 'Enter a public place or landmark name (at least 2 characters).' };
    if (place.length > 80 || region.length > 60) return { ok: false, msg: 'Keep the place name under 80 characters.' };
    var combined = norm(place + ' ' + region);
    if (matchesAny(combined, NSFW)) return { ok: false, msg: 'Custom spots must be public, family-friendly travel locations.' };
    if (matchesAny(combined, CRISIS)) return { ok: false, msg: "Disaster, conflict, and crisis locations aren't supported." };
    if (matchesAny(combined, POLITICAL)) return { ok: false, msg: "Political rallies and partisan events aren't supported as backdrops." };
    if (matchesAny(combined, PRIVATE) || looksLikeStreetAddress(place) || looksLikeStreetAddress(region)) return { ok: false, msg: 'Use a public landmark or destination rather than a private residence or street address.' };
    return { ok: true };
  }

  // ---------- ledger ----------
  function pillLabel() {
    if (state.ledger.drops > 0) return state.ledger.drops + (state.ledger.drops === 1 ? ' Drop' : ' Drops');
    if (state.ledger.free > 0) return '1 free';
    return '0 Drops';
  }
  function saveLedger() { save(LS.ledger, state.ledger); el('dropsPillLabel').textContent = pillLabel(); }
  function generateTitle() {
    if (state.ledger.drops > 0) return 'Generate · 1 Drop';
    if (state.ledger.free > 0) return 'Try Free (Watermarked)';
    return 'Get Drops to Generate';
  }

  // ---------- scene thumbnails (lazy) ----------
  var thumbObserver = null;
  function ensureObserver() {
    if (thumbObserver || !('IntersectionObserver' in window)) return;
    thumbObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { paintThumb(en.target); thumbObserver.unobserve(en.target); }
      });
    }, { root: null, rootMargin: '300px' });
  }
  function paintThumb(c) {
    if (c.dataset.painted) return;
    var spot = spotById(c.dataset.spot);
    if (!spot) return;
    S.drawScene(c, spot, c.dataset.light || spot.lighting || spot.defaultLight);
    c.dataset.painted = '1';
  }
  function thumbCanvas(spot, w, h, light) {
    return '<canvas width="' + w + '" height="' + h + '" data-spot="' + esc(spot.id) + '"' + (light ? ' data-light="' + esc(light) + '"' : '') + ' aria-hidden="true"></canvas>';
  }
  function observeThumbs(root) {
    ensureObserver();
    var list = (root || document).querySelectorAll('canvas[data-spot]:not([data-painted])');
    for (var i = 0; i < list.length; i++) {
      if (thumbObserver) thumbObserver.observe(list[i]); else paintThumb(list[i]);
    }
  }
  function spotById(id) {
    var i;
    for (i = 0; i < state.custom.length; i++) if (state.custom[i].id === id) return state.custom[i];
    for (i = 0; i < state.spots.length; i++) if (state.spots[i].id === id) return state.spots[i];
    for (i = 0; i < state.trips.length; i++) if (state.trips[i].spot.id === id) return state.trips[i].spot;
    return null;
  }
  function cityById(id) { for (var i = 0; i < state.cities.length; i++) if (state.cities[i].id === id) return state.cities[i]; return null; }

  // ---------- photo bar ----------
  var uploadedImg = null; // HTMLImageElement for user photo (client-only)
  function hasUserPhoto() { return !!(state.photo && state.photo.kind === 'upload' && uploadedImg); }
  function isSamplePhoto() { return !!(state.photo && state.photo.kind === 'demo'); }
  function photoLabel() {
    if (hasUserPhoto()) return 'Your photo';
    if (isSamplePhoto()) return S.travelerById(state.photo.id).label + ' · sample';
    return 'No photo yet';
  }
  function drawPhotoInto(canvas, mode) {
    // mode: 'original' draws the source photo as-is
    var ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    if (hasUserPhoto()) {
      drawCover(ctx, uploadedImg, 0, 0, w, h);
    } else if (isSamplePhoto()) {
      S.drawTraveler(ctx, w, h, S.travelerById(state.photo.id), true);
    } else {
      ctx.fillStyle = '#F4F5F7'; ctx.fillRect(0, 0, w, h);
    }
  }
  function drawCover(ctx, img, x, y, w, h) {
    var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
    var s = Math.max(w / iw, h / ih), dw = iw * s, dh = ih * s;
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
  }
  var LIB_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/></svg>';
  var CAM_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  // Native <label for> pickers — iOS Safari opens the picker directly from the label tap.
  function libraryLabel(cls, text) { return '<label class="' + cls + '" for="fileInputLibrary">' + LIB_ICON + '<span>' + text + '</span></label>'; }
  function cameraLabel(cls, text) { return '<label class="' + cls + '" for="fileInputCamera">' + CAM_ICON + '<span>' + text + '</span></label>'; }
  var CHECK_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#0E7A3D"/><path d="m7.8 12.3 2.8 2.8 5.6-5.8" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function renderPhotoBar() {
    var bar = el('photoBar'); if (!bar) return;
    if (hasUserPhoto()) {
      bar.innerHTML = '<div class="pb-main"><span class="pb-thumb" id="pbThumb"></span>' +
        '<span class="pb-text"><span class="pb-status ready">' + CHECK_SVG + 'Ready</span><span class="pb-sub">Your photo · Exact face, pose &amp; outfit preserved</span></span>' +
        '<button type="button" class="pb-change" data-open-photo>Change</button></div>';
    } else if (isSamplePhoto()) {
      bar.innerHTML = '<div class="pb-main"><span class="pb-thumb" id="pbThumb"></span>' +
        '<span class="pb-text"><span class="pb-status sample">Sample photo · Pick your own</span><span class="pb-sub">Sample photo — not yours · free simulated preview only</span></span></div>' +
        '<div class="pb-actions"><button type="button" class="pb-btn primary" data-open-photo>Use Your Own Photo</button>' +
        '<button type="button" class="pb-btn" data-open-photo>Change</button></div>';
    } else {
      bar.innerHTML = '<div class="pb-main empty-state step1-card">' +
        '<div class="step1-head"><span class="step1-dropwell" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="4"/><path d="M4 21c1.6-4.2 4.4-6.2 8-6.2s6.4 2 8 6.2"/></svg></span>' +
        '<span class="pb-text step1-text"><span class="step1-badge">Step 1</span><span class="pb-title step1-title">Add Your Photo</span><span class="pb-sub step1-sub">Solo, couple, or group · Exact faces kept</span></span></div>' +
        '<div class="pb-actions step1-actions">' + libraryLabel('pb-btn primary step1-cta', 'Photo Library') + cameraLabel('pb-btn step1-cta', 'Take Photo') + '</div>' +
        '</div>';
    }
    var thumb = el('pbThumb');
    if (thumb && (hasUserPhoto() || isSamplePhoto())) {
      var c = document.createElement('canvas'); c.width = 120; c.height = 120;
      drawPhotoInto(c); thumb.appendChild(c);
    }
  }

  // ---------- browse rendering ----------
  function renderCityBar() {
    var bar = el('cityBar');
    var searching = state.query.trim().length > 0;
    var html = state.cities.map(function (c) {
      var on = !searching && !state.mySpotsOnly && state.cityId === c.id;
      return '<button type="button" class="city-pill' + (on ? ' on' : '') + '" role="tab" aria-selected="' + on + '" data-city="' + esc(c.id) + '">' + esc(c.name) + '</button>';
    }).join('');
    var myOn = !searching && state.mySpotsOnly;
    html += '<button type="button" class="city-pill myspots' + (myOn ? ' on' : '') + '" role="tab" aria-selected="' + myOn + '" data-city="__mine">My Spots' + (state.custom.length ? ' (' + state.custom.length + ')' : '') + '</button>';
    bar.innerHTML = html;
  }

  function photoTag(spot) {
    if (!spot.imageURL || spot.imageURL.indexOf('https://') !== 0) return '';
    return '<img class="spot-photo" loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="' + esc(spot.imageURL) + '" onload="this.classList.add(\'on\')" onerror="this.remove()" />';
  }

  function cardHTML(spot, opts) {
    opts = opts || {};
    var badge = '';
    if (spot.isCustom) badge = '<span class="badge">CUSTOM</span>';
    else if (spot.isTop10) badge = '<span class="badge top">TOP 10 · #' + String(spot.rank).padStart(2, '0') + '</span>';
    var sub = spot.isCustom ? esc(spot.neighborhood || 'Custom spot') + ' · ' + esc(spot.lighting || 'Golden Hour')
      : (opts.showCity ? esc(spot.cityName) + ' · ' : '') + esc(spot.neighborhood) + ' · ' + esc(spot.category);
    return '<div class="card"><button type="button" class="card" style="display:block;width:100%" data-open="' + esc(spot.id) + '" aria-label="' + esc(spot.name) + '">' +
      '<div class="thumb">' + thumbCanvas(spot, 360, 450) + photoTag(spot) + badge + '</div>' +
      '<div class="name">' + esc(spot.name) + '</div><div class="cat">' + sub + '</div></button>' +
      (spot.isCustom && opts.deletable ? '<button type="button" class="del" data-del="' + esc(spot.id) + '" aria-label="Remove ' + esc(spot.name) + ' from My Spots">&times;</button>' : '') +
      '</div>';
  }

  function renderSpots() {
    renderCityBar();
    var box = el('spotsContent');
    var q = state.query.trim();
    el('searchClear').hidden = !q;
    var html = '';
    if (q) {
      var results = searchAll(q);
      if (results.length) {
        html += '<div class="sec-head"><div class="t">Search Results</div><div class="c">' + results.length + ' Matches Across All Cities</div></div>';
        html += '<div class="grid">' + results.slice(0, state.gridLimit).map(function (s) { return cardHTML(s, { showCity: true }); }).join('') + '</div>';
        if (results.length > state.gridLimit) html += '<button type="button" class="more-btn" data-more>Show more results</button>';
      } else {
        html += '<div class="empty"><div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></div>' +
          '<h2>No spots match &quot;' + esc(q) + '&quot;</h2><p>Create it as a custom destination — same exact-photo background swap.</p>' +
          '<button type="button" class="inline-cta" data-add-query><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg><span>Add &lsquo;' + esc(q) + '&rsquo; as a custom spot</span></button></div>';
      }
    } else if (state.mySpotsOnly) {
      html += '<div class="sec-head"><div class="t">My Saved Spots</div><div class="c">' + state.custom.length + ' saved</div></div>';
      if (!state.custom.length) {
        html += '<div class="empty"><div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg></div>' +
          '<h2>No saved spots yet</h2><p>Add any public place in the world — Machu Picchu, your favorite café, a hidden beach.</p>' +
          '<button type="button" class="inline-cta" data-add-query data-blank><span>Add Spot</span></button></div>';
      } else {
        html += '<div class="grid">' + state.custom.map(function (s) { return cardHTML(s, { deletable: true }); }).join('') + '</div>';
      }
    } else {
      var city = cityById(state.cityId);
      var inCity = state.spots.filter(function (s) { return s.cityId === state.cityId; });
      if (!state.category) {
        var top = inCity.filter(function (s) { return s.isTop10; }).sort(function (a, b) { return a.rank - b.rank; }).slice(0, 10);
        html += '<div class="sec-head"><div class="t">Top 10</div><div class="c">Curated Icons</div></div>';
        html += '<div class="top10">' + top.map(function (s) {
          return '<button type="button" class="hero" data-open="' + esc(s.id) + '" aria-label="' + esc(s.name) + '"><div class="thumb">' + '<div class="thumb">' + thumbCanvas(s, 300, 380) + photoTag(s) + '<span class="rank">TOP 10 · ' + String(s.rank).padStart(2, '0') + '</span></div>' +
            '<div class="name">' + esc(s.name) + '</div><div class="cat">' + esc(s.neighborhood) + '</div></button>';
        }).join('') + '</div>';
      }
      html += '<div class="chips" role="tablist" aria-label="Categories">' + CATEGORIES.map(function (c) {
        var on = (c === 'All' && !state.category) || state.category === c;
        return '<button type="button" class="chip' + (on ? ' on' : '') + '" data-cat="' + esc(c) + '" role="tab" aria-selected="' + on + '">' + esc(c) + '</button>';
      }).join('') + '</div>';
      var list = state.category ? inCity.filter(function (s) { return s.category === state.category; }) : inCity;
      list = list.slice().sort(function (a, b) { return a.rank - b.rank; });
      html += '<div class="sec-head"><div class="t">' + (state.category ? esc(state.category) : 'Top 100 Places') + '</div><div class="c">' + esc(city ? city.name : '') + ' · ' + list.length + '</div></div>';
      html += '<div class="grid">' + list.slice(0, state.gridLimit).map(function (s) { return cardHTML(s); }).join('') + '</div>';
      if (list.length > state.gridLimit) html += '<button type="button" class="more-btn" data-more>Show ' + Math.min(40, list.length - state.gridLimit) + ' more</button>';
    }
    box.innerHTML = html;
    observeThumbs(box);
  }

  // ---------- My Trips ----------
  function renderTrips() {
    var box = el('tripsContent');
    if (!state.trips.length) {
      box.innerHTML = '<div class="empty"><div class="ico"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><rect x="4" y="8" width="16" height="12" rx="2.5"/><path d="M6.5 5h11M8.5 2.5h7"/></svg></div>' +
        '<h2>No Trips Yet</h2><p>Pick a photo and drop into any of 1,100 curated city spots — or add your own.</p>' +
        '<button type="button" class="inline-cta" data-goto-spots><span>Browse Spots</span></button></div>';
      return;
    }
    box.innerHTML = '<div class="grid">' + state.trips.map(function (t) {
      var d = new Date(t.createdAt);
      return '<div class="card trip-card"><button type="button" class="card" style="display:block;width:100%" data-trip="' + esc(t.id) + '">' +
        '<div class="thumb"><img src="' + t.thumb + '" alt="' + esc(t.spot.name) + '" />' + (t.watermarked ? '<span class="badge">WATERMARKED</span>' : '') + '</div>' +
        '<div class="name">' + esc(t.spot.name) + '</div><div class="cat">' + esc(t.spot.cityName) + ' · ' + esc(t.lighting) + '</div>' +
        '<div class="date">' + esc(d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })) + ' · ' + esc(t.finish) + '</div></button>' +
        '<button type="button" class="del" data-deltrip="' + esc(t.id) + '" aria-label="Delete trip">&times;</button></div>';
    }).join('') + '</div>';
  }

  function setTab(tab) {
    state.tab = tab;
    el('viewSpots').hidden = tab !== 'spots';
    el('viewTrips').hidden = tab !== 'trips';
    el('tabSpots').classList.toggle('on', tab === 'spots');
    el('tabTrips').classList.toggle('on', tab === 'trips');
    if (tab === 'trips') renderTrips();
  }

  // ---------- sheets ----------
  var sheetStack = [];
  function openSheet(html, opts) {
    opts = opts || {};
    var layer = el('sheetLayer'), sheet = el('sheet');
    sheet.className = 'sheet' + (opts.full ? ' full' : '');
    sheet.innerHTML = '<div class="grabber" aria-hidden="true"></div>' + html;
    layer.hidden = false;
    sheet.scrollTop = 0;
  }
  function closeSheet() { el('sheetLayer').hidden = true; el('sheet').innerHTML = ''; }

  // Photo chooser — returnTo: { spot, light } reopens that Spot Preview (lighting preserved) after picking.
  var photoReturn = null;
  function openPhotoSheet(returnTo) {
    photoReturn = returnTo || null;
    var html = '<div class="sheet-head"><span class="side"><button type="button" data-close>Cancel</button></span><h2>Choose Photo</h2><span class="side right"></span></div>' +
      '<p class="small muted" style="margin:4px 0 12px">Add your own photo from your Photo Library or take a new one. Live swaps send only that photo to Google Gemini or Cloudflare Workers AI (FLUX.2), and it is discarded right after.</p>' +
      '<div class="pick-actions">' + libraryLabel('btn-primary pick-label', 'Photo Library') + cameraLabel('btn-outline-lg pick-label', 'Take Photo') + '</div>' +
      (hasUserPhoto() ? '<button type="button" class="btn-secondary" data-keep-upload>Keep my current photo</button>' : '') +
      '<details class="sample-details"' + (isSamplePhoto() ? ' open' : '') + '><summary>Or try a sample</summary>' +
      '<p class="form-foot">Samples are illustrations — not you. They only make a free simulated preview and never use a live swap.</p>' +
      '<div class="demo-photos">' + S.TRAVELERS.map(function (t) {
        var on = isSamplePhoto() && state.photo.id === t.id;
        return '<button type="button" class="demo-photo' + (on ? ' on' : '') + '" data-demo-photo="' + t.id + '"><div class="ph"><canvas width="240" height="300" data-traveler="' + t.id + '"></canvas></div><div class="lbl">' + esc(t.label) + '</div><div class="sub">' + esc(t.sub) + '</div></button>';
      }).join('') + '</div></details>';
    openSheet(html);
    var cs = el('sheet').querySelectorAll('canvas[data-traveler]');
    for (var i = 0; i < cs.length; i++) S.drawTraveler(cs[i].getContext('2d'), cs[i].width, cs[i].height, S.travelerById(cs[i].dataset.traveler), true);
  }

  function returnAfterPhotoPick() {
    var r = photoReturn; photoReturn = null;
    if (r && r.spot) {
      previewError = null;
      openSpotSheet(r.spot, r.light);
    } else {
      closeSheet();
    }
  }

  // Spot preview
  var previewSpot = null, previewLight = 'Golden Hour', previewError = null;
  function openSpotSheet(spot, keepLight) {
    if (previewSpot !== spot) previewError = null;
    previewSpot = spot;
    if (keepLight) {
      previewLight = keepLight;
    } else {
      previewLight = spot.lighting || spot.defaultLight || 'Golden Hour';
      if (LIGHTS.indexOf(previewLight) < 0 && !spot.isCustom) previewLight = 'Golden Hour';
    }
    var best = spot.lighting || spot.defaultLight || 'Golden Hour';
    var lights = spot.isCustom && LIGHTS.indexOf(previewLight) < 0 ? [previewLight].concat(LIGHTS) : LIGHTS;
    var loc = spot.isCustom ? esc(spot.cityName || 'Custom spot') + (spot.country ? ', ' + esc(spot.country) : '') + ' · Custom'
      : esc(spot.neighborhood) + ' · ' + esc(spot.cityName) + ', ' + esc(spot.country);
    var coords = spot.lat != null ? '<span class="coord">' + Math.abs(spot.lat).toFixed(2) + '°' + (spot.lat >= 0 ? 'N' : 'S') + ' ' + Math.abs(spot.lng).toFixed(2) + '°' + (spot.lng >= 0 ? 'E' : 'W') + '</span>' : '';

    var photoRow;
    if (hasUserPhoto()) {
      photoRow = '<div class="your-photo"><span class="yp-thumb" id="ypThumb"></span><span class="yp-text"><b>Your photo</b><span class="ready">' + CHECK_SVG + 'Ready</span></span>' +
        '<button type="button" class="pb-change" data-open-photo-return>Change</button></div>';
    } else {
      photoRow = '<div class="your-photo' + (isSamplePhoto() ? ' sample' : '') + '"><span class="yp-thumb' + (isSamplePhoto() ? '' : ' empty') + '" id="ypThumb"></span>' +
        '<span class="yp-text"><b>Your photo</b><span>' + (isSamplePhoto() ? 'Sample photo — not yours' : 'No photo added yet') + '</span></span></div>' +
        '<div class="pick-actions compact">' + libraryLabel('btn-outline-lg pick-label', 'Photo Library') + cameraLabel('btn-outline-lg pick-label', 'Take Photo') + '</div>';
    }

    var footer;
    if (hasUserPhoto()) {
      footer = '<button type="button" class="btn-primary" id="generateBtn">' + esc(generateTitle()) + '</button>' +
        (state.ledger.free > 0 && state.ledger.drops === 0 ? '<p class="storekit-note">Your first swap is free and includes a subtle watermark.</p>' : '');
    } else {
      footer = '<button type="button" class="btn-primary" data-open-photo-return>Add Your Photo to Generate</button>' +
        (isSamplePhoto() ? '<button type="button" class="btn-secondary" id="samplePreviewBtn">Preview Sample (Free, Simulated)</button>' : '');
    }

    var html = '<div class="sheet-head"><span class="side"><button type="button" data-close>Close</button></span><h2>Spot Preview</h2><span class="side right"></span></div>' +
      '<div class="preview-hero"><canvas id="previewCanvas" width="720" height="450"></canvas>' + photoTag(spot) +
      (spot.attribution && spot.sourceURL ? '<a class="photo-credit" href="' + esc(spot.sourceURL) + '" target="_blank" rel="noopener">' + esc(spot.attribution) + '</a>' : '') + '</div>' +
      '<div class="preview-meta"><div><h3>' + esc(spot.name) + '</h3><div class="loc">' + loc + '</div></div>' + coords + '</div>' +
      '<div class="field-label">YOUR PHOTO</div>' + photoRow +
      '<div class="field-label">LIGHTING</div>' +
      '<div class="seg" id="lightSeg">' + lights.map(function (l) {
        var label = l; for (var i = 0; i < CUSTOM_LIGHTS.length; i++) if (CUSTOM_LIGHTS[i].id === l) label = CUSTOM_LIGHTS[i].label;
        return '<button type="button" data-light="' + esc(l) + '" class="' + (l === previewLight ? 'on' : '') + '">' + esc(label) + (l === best ? '<span class="bm">BEST MATCH</span>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="keep-note"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg><span>Keeping your exact faces, poses &amp; outfits' + (hasUserPhoto() ? ' · Your photo' : '') + '</span></div>' +
      '<div class="sheet-sticky-footer"><div id="swapErrorBox" aria-live="assertive">' + (previewError ? swapErrorHTML(previewError) : '') + '</div>' + footer + '</div>';
    openSheet(html);
    paintPreview();
    if (previewError) { var eb = el('swapErrorBox'); if (eb && eb.scrollIntoView) eb.scrollIntoView({ block: 'nearest' }); }
    var th = el('ypThumb');
    if (th && (hasUserPhoto() || isSamplePhoto())) {
      var c = document.createElement('canvas'); c.width = 120; c.height = 120; drawPhotoInto(c); th.appendChild(c);
    }
  }
  function swapErrorHTML(err) {
    var msg = err.safety
      ? 'This spot or photo couldn\'t be processed by safety review. Nothing was charged.'
      : 'Live swap unavailable right now — ' + esc(err.reason) + '. Nothing was charged.';
    return '<div class="swap-error" role="alert"><b>' + msg + '</b>' +
      '<div class="swap-error-actions">' + (err.retryable ? '<button type="button" class="btn-outline-lg" data-retry-swap>Try Again</button>' : '') +
      '<button type="button" class="btn-secondary" data-close>Back to Spots</button></div></div>';
  }
  function paintPreview() {
    var c = el('previewCanvas'); if (!c || !previewSpot) return;
    S.drawScene(c, previewSpot, previewLight);
  }

  // AI photo processing consent
  var pendingGenerate = null;
  function openConsentSheet(reviewOnly) {
    var html = '<div class="eyebrow" style="margin-top:6px">Before Your First Swap</div>' +
      '<h3 class="title">How your photo is processed</h3>' +
      '<p class="small" style="color:var(--ink-2);margin:0">Dropframe sends only the single photo you selected to <b>Google Gemini or Cloudflare Workers AI (FLUX.2)</b> to replace the background while keeping your exact faces, poses, and outfits.</p>' +
      '<div class="disclosure">' +
      '<div class="d-row"><div class="d-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/></svg></div><div><b>One photo only</b><span>Dropframe only sees the single photo you pick — never your full photo library, and zero biometric or faceprint storage.</span></div></div>' +
      '<div class="d-row"><div class="d-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg></div><div><b>Immediate deletion · Zero training</b><span>Your photo is processed in memory and discarded immediately after returning your result. Your photos are never stored or used to train AI models.</span></div></div>' +
      '<div class="d-row"><div class="d-ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg></div><div><b>Powered by Google Gemini or Cloudflare Workers AI</b><span>You can review or revoke this consent anytime in Settings.</span></div></div>' +
      '</div>';
    if (reviewOnly) {
      html += '<p class="small muted">Status: ' + (state.consent ? 'Allowed' : 'Not allowed yet') + '</p><button type="button" class="btn-primary" data-close>Done</button>';
    } else {
      html += '<label class="check-row" id="consentCheck"><span class="check-box" id="consentBox"></span><span>This photo is of me, or I have permission from everyone in it to edit it.</span></label>' +
        '<button type="button" class="btn-primary" id="consentAllow" disabled>Allow &amp; Generate</button>' +
        '<button type="button" class="btn-secondary" data-consent-not-now>Not Now</button>' +
        '<p class="storekit-note">Web demo: your selected photo is sent to Google Gemini or Cloudflare Workers AI (FLUX.2) for the live background swap and is not stored.</p>';
    }
    openSheet(html, { full: !reviewOnly });
  }

  // Add custom spot
  var addForm = { name: '', region: '', light: 'Golden Hour', saveIt: true };
  function openAddSheet(prefill) {
    addForm = { name: prefill || '', region: '', light: 'Golden Hour', saveIt: true };
    var html = '<div class="sheet-head"><span class="side"><button type="button" data-close>Cancel</button></span><h2>Add Custom Spot</h2><span class="side right"></span></div>' +
      '<div class="field-label" style="margin-top:8px">DESTINATION</div>' +
      '<div class="group"><input type="text" id="placeInput" maxlength="90" placeholder="Place Name (e.g. Machu Picchu)" value="' + esc(addForm.name) + '" />' +
      '<input type="text" id="regionInput" maxlength="70" placeholder="City or Region (optional, e.g. Peru)" /></div>' +
      '<p class="form-foot">Public travel landmarks and scenic destinations only. Private residences and unsafe locations are blocked automatically (0 Drops charged).</p>' +
      '<div class="field-label">LIGHTING PRESET</div>' +
      '<div class="seg" id="customLightSeg">' + CUSTOM_LIGHTS.map(function (l) { return '<button type="button" data-clight="' + l.id + '" class="' + (l.id === addForm.light ? 'on' : '') + '">' + esc(l.label) + '</button>'; }).join('') + '</div>' +
      '<div class="group" style="margin-top:16px"><div class="row"><span>Save to My Spots</span><button type="button" class="switch on" id="saveSwitch" role="switch" aria-checked="true" aria-label="Save to My Spots"></button></div></div>' +
      '<div id="safetyBox" aria-live="polite"></div>' +
      '<p class="form-foot">We check that it’s a public place as you type.</p>' +
      '<button type="button" class="btn-primary" id="useSpotBtn" style="margin-top:16px">Use Spot</button>';
    openSheet(html, { full: true });
    var p = el('placeInput'); if (p) { p.focus(); if (prefill) validateAddLive(); }
  }
  function validateAddLive() {
    var box = el('safetyBox'); if (!box) return;
    var name = el('placeInput').value, region = el('regionInput').value;
    if (!name.trim() && !region.trim()) { box.innerHTML = ''; return; }
    var res = safetyCheck(name, region);
    if (!name.trim()) { box.innerHTML = ''; return; }
    box.innerHTML = res.ok ? '<div class="safety-msg ok">✓ Looks good — public destination.</div>' : '<div class="safety-msg"><span>⛔</span><span>' + esc(res.msg) + ' 0 Drops charged.</span></div>';
  }
  function submitAdd() {
    var name = el('placeInput').value.trim(), region = el('regionInput').value.trim();
    var res = safetyCheck(name, region);
    if (!res.ok) {
      el('safetyBox').innerHTML = '<div class="safety-msg"><span>⛔</span><span>' + esc(res.msg) + ' 0 Drops charged.</span></div>';
      return;
    }
    var spot = {
      id: 'custom-' + Date.now().toString(36),
      cityId: 'custom', cityName: region || 'Custom Spot', country: '',
      name: name, neighborhood: region || 'My Spot', category: 'Custom',
      isTop10: false, rank: 0, lat: null, lng: null,
      defaultLight: addForm.light, lighting: addForm.light, isCustom: true, saved: addForm.saveIt
    };
    if (addForm.saveIt) {
      state.custom = state.custom.filter(function (s) { return !(norm(s.name) === norm(name) && norm(s.cityName) === norm(spot.cityName)); });
      state.custom.unshift(spot);
      save(LS.mySpots, state.custom);
    } else {
      state.custom.unshift(spot); // session-only, removed on reload
    }
    closeSheet();
    state.query = ''; el('searchInput').value = '';
    renderSpots();
    openSpotSheet(spot);
  }

  // Paywall
  var selectedPack = 1;
  function openPaywall(reason) {
    var html = '<div class="sheet-head"><span class="side"><button type="button" data-close>Close</button></span><h2>Get Drops</h2><span class="side right"></span></div>' +
      (reason ? '<p class="small" style="margin:0 0 6px;color:var(--ink)">' + esc(reason) + '</p>' : '') +
      '<p class="small muted" style="margin:0 0 14px">One-time packs · No subscription · Never expire</p>' +
      PACKS.map(function (p, i) {
        return '<button type="button" class="pack' + (i === selectedPack ? ' on' : '') + '" data-pack="' + i + '">' +
          (p.badge ? '<span class="pk-badge' + (p.badge === 'BEST VALUE' ? ' value' : '') + '">' + p.badge + '</span>' : '') +
          '<span class="pk-drops"><b>' + p.count + '</b><span>DROPS</span></span>' +
          '<span><span class="pk-name">' + p.count + ' Drops</span><span class="pk-sub" style="display:block">' + p.tier + '</span></span>' +
          '<span class="pk-price">App Store Price</span></button>';
      }).join('') +
      '<div style="margin:12px 0 14px">' +
      '<div class="perk"><svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2 9.5 8.5 3 9.3l4.8 4.4L6.3 20 12 16.8 17.7 20l-1.5-6.3L21 9.3l-6.5-.8Z"/></svg>1 free watermarked swap included for every new user</div>' +
      '<div class="perk"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.4 8.4 8 9 4.6-.6 8-4 8-9V6l-8-3Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>Failed or blocked swaps automatically cost 0 Drops</div>' +
      '<div class="perk"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/></svg>Unlocks clean 4:5 IG &amp; 3s Reveal exports</div>' +
      '</div>' +
      '<button type="button" class="btn-primary" id="buyBtn">Get ' + PACKS[selectedPack].count + ' Drops · App Store Price</button>' +
      '<p class="storekit-note">Live localized prices come from StoreKit 2 on iOS. This web demo simulates the purchase and adds Drops to your demo balance.</p>' +
      '<button type="button" class="btn-secondary" data-recover>Restore Purchases</button>';
    openSheet(html, { full: true });
  }

  // Settings
  function photoCreditsHTML() {
    var seen = {}, items = [];
    (state.spots || []).forEach(function (s) {
      if (!s.sourceURL || !s.attribution) return;
      if (!seen[s.sourceURL]) { seen[s.sourceURL] = { a: s.attribution, u: s.sourceURL, names: [] }; items.push(seen[s.sourceURL]); }
      seen[s.sourceURL].names.push(s.name);
    });
    return '<p class="form-foot">Spot photos are real photographs from Wikimedia Commons under licenses that allow commercial use (CC0, public domain, CC BY, CC BY-SA). Some spots show a scenic photo of the same destination rather than the exact landmark.</p><ul class="credits-list">' +
      items.map(function (c) { return '<li><span>' + esc(c.names.join(' · ')) + '</span><a href="' + esc(c.u) + '" target="_blank" rel="noopener">' + esc(c.a) + '</a></li>'; }).join('') + '</ul>';
  }

  function openSettings() {
    var html = '<div class="sheet-head"><span class="side"></span><h2>Settings</h2><span class="side right"><button type="button" data-close>Done</button></span></div>' +
      '<div class="list-head">AI Photo Processing</div>' +
      '<div class="list"><div class="li"><span>Provider</span><span class="v">Google Gemini or Cloudflare FLUX.2</span></div>' +
      '<div class="li"><span>Photo Retention</span><span class="v">Deleted immediately</span></div>' +
      (state.consent ? '<button type="button" class="li danger" data-revoke>Revoke AI Consent</button>' : '<button type="button" class="li link" data-review>Review AI Consent</button>') +
      '</div>' +
      '<div class="list-head">Drops &amp; Purchases</div>' +
      '<div class="list"><div class="li"><span>Balance</span><span class="v">' + esc(pillLabel()) + '</span></div>' +
      '<button type="button" class="li link" data-getdrops>Get Drops</button>' +
      '<button type="button" class="li link" data-recover>Restore Purchases</button></div>' +
      '<div class="list-head">Safety &amp; Support</div>' +
      '<div class="list"><button type="button" class="li link" data-report>Report a Problem</button>' +
      '<a class="li link" href="https://josephpaguirigandesign.github.io/dropframe-site/privacy.html" target="_blank" rel="noopener" style="text-decoration:none">Privacy Policy</a></div>' +
      '<div class="list-head">About</div>' +
      '<div class="list"><div class="li"><span>Dropframe</span><span class="v">v1.0.0 · 1,100 Curated Spots</span></div>' +
      '<details class="li photo-credits"><summary>Photo Credits</summary>' + photoCreditsHTML() + '</details></div>' +
      '<p class="form-foot">Dropframe is made for creative photo fun—not deception. Unsafe, violent, or sensitive crisis scenes are blocked automatically.</p>';
    openSheet(html, { full: true });
  }

  // Report
  var reportReason = 'Visual artifact';
  function openReport(context) {
    reportReason = 'Visual artifact';
    var reasons = ['Visual artifact', 'Identity or pose changed', 'Inappropriate backdrop', 'Other'];
    var html = '<div class="sheet-head"><span class="side"><button type="button" data-close>Cancel</button></span><h2>Report Issue</h2><span class="side right"><button type="button" id="reportSubmit">Submit</button></span></div>' +
      '<div class="field-label" style="margin-top:8px">REASON</div>' +
      '<div class="group reasons">' + reasons.map(function (r) { return '<button type="button" class="reason' + (r === reportReason ? ' on' : '') + '" data-reason="' + esc(r) + '"><span>' + esc(r) + '</span><span class="tick">✓</span></button>'; }).join('') + '</div>' +
      '<div class="field-label">DETAILS (OPTIONAL)</div>' +
      '<div class="group"><textarea id="reportDetails" placeholder="Tell us what went wrong…"></textarea></div>' +
      '<p class="form-foot">Flag anything unsafe, offensive, or inaccurate. We review reports within 24 hours. Your photo is never included.</p>';
    openSheet(html);
  }


  // ---------- Live Gemini background swap (Cloudflare Worker -> Google Gemini) ----------
  var LIVE_API = 'https://dropframe-api.paguirigan.workers.dev';
  var LIVE_TIMEOUT_MS = 120000;
  var liveResults = {};   // tripId -> HTMLImageElement
  var liveOriginals = {}; // tripId -> HTMLImageElement of the exact source photo sent
  var IDB_NAME = 'dropframe-demo-live', IDB_STORE = 'images';

  function idbOpen() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no idb')); return; }
      var req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = function () { req.result.createObjectStore(IDB_STORE); };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }
  function idbPut(key, val) {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).put(val, key);
        tx.oncomplete = function () { db.close(); resolve(true); }; tx.onerror = function () { db.close(); resolve(false); };
      });
    }).catch(function () { return false; });
  }
  function idbDelete(key) {
    return idbOpen().then(function (db) {
      var tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = tx.onerror = function () { db.close(); };
    }).catch(function () {});
  }
  function idbGetAll() {
    return idbOpen().then(function (db) {
      return new Promise(function (resolve) {
        var out = {};
        var tx = db.transaction(IDB_STORE, 'readonly');
        var cur = tx.objectStore(IDB_STORE).openCursor();
        cur.onsuccess = function () { var c = cur.result; if (c) { out[c.key] = c.value; c.continue(); } else resolve(out); };
        cur.onerror = function () { db.close(); resolve(out); };
        tx.oncomplete = function () { db.close(); };
      });
    }).catch(function () { return {}; });
  }
  function loadImg(src) {
    return new Promise(function (resolve, reject) {
      var im = new Image(); im.onload = function () { resolve(im); }; im.onerror = function () { reject(new Error('decode')); }; im.src = src;
    });
  }
  function restoreLiveImages() {
    return idbGetAll().then(function (all) {
      var jobs = Object.keys(all).map(function (k) {
        var v = all[k] || {};
        var a = v.result ? loadImg(v.result).then(function (im) { liveResults[k] = im; }).catch(function () {}) : Promise.resolve();
        var b = v.original ? loadImg(v.original).then(function (im) { liveOriginals[k] = im; }).catch(function () {}) : Promise.resolve();
        return Promise.all([a, b]);
      });
      return Promise.all(jobs);
    });
  }

  // Exact source photo as a JPEG data URL, max 1024px on the long side (fast mobile uploads).
  function sourcePhotoDataURL() {
    var c = document.createElement('canvas'), max = 1024;
    if (state.photo.kind === 'upload' && uploadedImg) {
      var iw = uploadedImg.naturalWidth, ih = uploadedImg.naturalHeight;
      var s = Math.min(1, max / Math.max(iw, ih));
      c.width = Math.max(1, Math.round(iw * s)); c.height = Math.max(1, Math.round(ih * s));
      var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(uploadedImg, 0, 0, c.width, c.height);
    } else if (isSamplePhoto()) {
      c.width = 864; c.height = 1080;
      S.drawTraveler(c.getContext('2d'), c.width, c.height, S.travelerById(state.photo.id), true);
    } else {
      return '';
    }
    return c.toDataURL('image/jpeg', 0.88);
  }

  function buildSwapPrompt(spot, light) {
    var backdrop = spot.backdropPrompt || (spot.name + (spot.cityName ? ' (' + spot.cityName + ')' : ''));
    return [
      'EXACT photo background replacement ONLY.',
      'CRITICAL PRESERVATION RULES:',
      '- Preserve 100% of every foreground person in the original photo: exact faces, facial features, expressions, skin texture, hair, headwear, glasses, poses, hand positions, outfits, accessories, and relative scale.',
      '- Do NOT re-pose, beautify, smooth skin, alter clothing, add people, or remove people.',
      '- Keep the exact camera framing and perspective of the original photo.',
      '',
      'BACKGROUND REPLACEMENT:',
      '- Replace ONLY the background behind the foreground subject(s) with: ' + backdrop + '.',
      '- Match lighting to ' + light + '.',
      '- Harmonize subtle edge rim-lighting, shadow direction, and ambient color temperature on the foreground edges so the photo looks like an authentic, unedited iPhone camera-roll snapshot taken on location.',
      '- Natural depth of field appropriate for an iPhone main lens; zero CGI gloss or artificial studio look.'
    ].join('\n');
  }

  function friendlySwapError(err) {
    var code = err && err.code, status = err && err.status;
    if (code === 'RATE_LIMITED') return { reason: 'demo limit reached', retryable: true };
    if (code === 'GLOBAL_CAP_REACHED') return { reason: 'the live demo hit today\'s swap limit', retryable: true };
    if (code === 'UPSTREAM_QUOTA_UNAVAILABLE' || code === 'UPSTREAM_RATE_LIMITED' || code === 'UPSTREAM_UNAVAILABLE') return { reason: 'live AI swaps are busy right now', retryable: true };
    if (code === 'SAFETY_BLOCKED') return { reason: 'this photo or destination was blocked by safety review', retryable: false, safety: true };
    if (err && err.name === 'AbortError') return { reason: 'the live swap took too long', retryable: true };
    if (status) return { reason: 'the live swap failed (' + status + ')', retryable: true };
    return { reason: 'couldn\'t reach the live swap service (offline?)', retryable: true };
  }

  function requestLiveSwap(spot, light, sourceDataURL) {
    var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, LIVE_TIMEOUT_MS);
    return fetch(LIVE_API + '/v1/swap', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Dropframe-Consent': 'accepted' },
      body: JSON.stringify({
        imageBase64: sourceDataURL.split(',')[1],
        mimeType: 'image/jpeg',
        spotId: spot.id,
        spotName: spot.name,
        cityName: spot.cityName || '',
        lighting: light,
        isCustomSpot: !!spot.isCustom || String(spot.id).indexOf('custom-') === 0,
        consentAccepted: true,
        prompt: buildSwapPrompt(spot, light)
      }),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        clearTimeout(timer);
        if (res.ok && data && data.imageBase64) return data;
        var e = new Error(data && data.error ? data.error : 'Swap failed');
        e.status = res.status; e.code = data && data.code;
        throw e;
      });
    }, function (e) { clearTimeout(timer); throw e; });
  }

  // Re-encode the Gemini result as a reasonably sized JPEG for IndexedDB storage.
  function normalizeResult(data) {
    return loadImg('data:' + (data.mimeType || 'image/png') + ';base64,' + data.imageBase64).then(function (im) {
      var max = 1536, s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      var c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      var url = c.toDataURL('image/jpeg', 0.9);
      return loadImg(url).then(function (small) { return { img: small, data: url, width: im.naturalWidth, height: im.naturalHeight }; });
    });
  }

  // ---------- Generate flow ----------
  var generatingNow = false;
  function startGenerate(spot, light) {
    if (generatingNow) return;
    // Samples and the empty state never reach the live service or the ledger.
    if (!hasUserPhoto()) {
      previewError = null;
      openPhotoSheet({ spot: spot, light: light });
      return;
    }
    if (state.ledger.drops <= 0 && state.ledger.free <= 0) { openPaywall("You're out of Drops. Pick a pack to keep swapping."); return; }
    if (!state.consent) { pendingGenerate = { spot: spot, light: light }; openConsentSheet(false); return; }
    closeSheet();
    runGenerating(spot, light);
  }

  // Free, fully local simulated preview for optional sample photos. Never calls /v1/swap, never touches the ledger.
  function previewSample(spot, light) {
    if (!isSamplePhoto() || generatingNow) return;
    closeSheet();
    var trip = { id: 'sample-' + Date.now().toString(36), spot: spot, lighting: light, finish: 'Natural', watermarked: true, createdAt: Date.now(), photo: state.photo.id, live: false, sample: true };
    state.activeTrip = trip;
    state.finish = 'Natural';
    openStudio(trip);
    setTimeout(function () { toast('Simulated preview — not a live AI swap', true); }, 300);
  }

  function runGenerating(spot, light) {
    if (!hasUserPhoto() || generatingNow) return;
    generatingNow = true;
    previewError = null;
    var g = document.createElement('div');
    g.className = 'generating'; g.id = 'generating';
    g.innerHTML = '<div class="gen-frame"><canvas width="480" height="600"></canvas><div class="gen-scan"></div></div><div class="gen-ring" aria-hidden="true"></div>' +
      '<div class="gen-step" id="genStep">Mapping your light…</div><div class="gen-sub">DROPPING YOU INTO ' + esc(spot.name.toUpperCase()) + '…</div>';
    el('app').appendChild(g);
    var c = g.querySelector('canvas'); drawPhotoInto(c);
    var steps = ['Mapping your light…', 'Sending your photo securely…', 'Building the backdrop…', 'Matching shadows & edges…', 'Finishing camera grain…'];
    var i = 0;
    var iv = setInterval(function () { i++; if (i < steps.length && el('genStep')) el('genStep').textContent = steps[i]; }, 1800);
    var source = sourcePhotoDataURL();

    function fail(err) {
      clearInterval(iv);
      g.remove();
      generatingNow = false;
      // Stay in Spot Preview with an honest inline error. Never open Studio or save a failed swap.
      previewError = friendlySwapError(err);
      openSpotSheet(spot, light);
    }

    if (!source || source.indexOf('data:image/') !== 0 || source === 'data:,') {
      fail({ code: 'BAD_SOURCE' });
      return;
    }

    requestLiveSwap(spot, light, source).then(function (data) {
      return normalizeResult(data);
    }).then(function (live) {
      if (!live || !live.data || live.data === 'data:,') throw new Error('empty result');
      clearInterval(iv);
      var watermarked = false;
      if (state.ledger.drops > 0) state.ledger.drops -= 1; else { state.ledger.free = 0; watermarked = true; }
      saveLedger();
      var trip = { id: 'trip-' + Date.now().toString(36), spot: spot, lighting: light, finish: 'Natural', watermarked: watermarked, createdAt: Date.now(), photo: 'upload', live: true };
      liveResults[trip.id] = live.img;
      loadImg(source).then(function (o) { liveOriginals[trip.id] = o; });
      state.activeTrip = trip;
      state.finish = 'Natural';
      // Save the result to My Trips immediately (not only on Studio close) so a tab
      // reload/discard while Studio is open can never leave it unlisted and pruned from IndexedDB.
      persistTrip();
      idbPut(trip.id, { result: live.data, original: source }).then(function (ok) {
        if (!ok) return;
        if (state.trips.some(function (x) { return x.id === trip.id; })) {
          var keepActive = state.activeTrip; state.activeTrip = trip; persistTrip(); state.activeTrip = keepActive;
        }
      });
      g.remove();
      generatingNow = false;
      openStudio(trip);
      setTimeout(function () { toast('Live AI swap · hold to compare', true); }, 300);
    }).catch(function (err) {
      fail(err);
    });
  }

  // ---------- compositing ----------
  function renderComposite(canvas, trip, opts) {
    opts = opts || {};
    var ctx = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    ctx.save();
    if (opts.original) {
      if (trip && trip.live && liveOriginals[trip.id]) drawCover(ctx, liveOriginals[trip.id], 0, 0, w, h);
      else if (trip && trip.live) {
        ctx.fillStyle = '#131316'; ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#A1A1AA'; ctx.font = '600 ' + Math.round(w * 0.035) + 'px Inter, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('Original photo unavailable', w / 2, h / 2);
      } else drawPhotoInto(canvas);
      ctx.restore();
      return;
    }
    var finish = FINISHES.filter(function (f) { return f.id === (opts.finish || trip.finish || 'Natural'); })[0] || FINISHES[0];
    var liveImg = trip.live ? liveResults[trip.id] : null;
    if (liveImg) {
      // Real Gemini result: the swapped photo itself, with the chosen finish applied.
      ctx.filter = finish.css;
      drawCover(ctx, liveImg, 0, 0, w, h);
      ctx.filter = 'none';
    } else {
    // backdrop with finish filter
    var bg = document.createElement('canvas'); bg.width = w; bg.height = h;
    S.drawScene(bg, trip.spot, trip.lighting);
    ctx.filter = finish.css;
    ctx.drawImage(bg, 0, 0);
    ctx.filter = 'none';

    // subject
    var subj = document.createElement('canvas'); subj.width = w; subj.height = h;
    var sctx = subj.getContext('2d');
    var uploadSrc = (trip.photo === 'upload') ? (liveOriginals[trip.id] || uploadedImg) : null;
    if (uploadSrc) {
      // demo composite: soft-edged portrait window of the user's photo
      sctx.save();
      sctx.beginPath();
      sctx.ellipse(w / 2, h * 0.60, w * 0.40, h * 0.46, 0, 0, Math.PI * 2);
      sctx.clip();
      drawCover(sctx, uploadSrc, w * 0.08, h * 0.12, w * 0.84, h * 0.88);
      sctx.restore();
      // feather edges
      sctx.globalCompositeOperation = 'destination-in';
      var rg = sctx.createRadialGradient(w / 2, h * 0.60, w * 0.25, w / 2, h * 0.60, w * 0.46);
      rg.addColorStop(0, 'rgba(0,0,0,1)'); rg.addColorStop(0.8, 'rgba(0,0,0,0.95)'); rg.addColorStop(1, 'rgba(0,0,0,0)');
      sctx.fillStyle = rg; sctx.fillRect(0, 0, w, h);
      sctx.globalCompositeOperation = 'source-over';
    } else {
      if (trip.photo !== 'upload') {
        var t = S.travelerById(trip.photo || 'demo-solo');
        S.drawTraveler(sctx, w, h, t, false);
      }
      // upload whose original is unavailable: draw the backdrop only (never substitute a cartoon).
    }
    // light match tint on subject
    ctx.filter = finish.css;
    ctx.drawImage(subj, 0, 0);
    ctx.filter = 'none';
    var L = trip.lighting;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    if (L === 'Golden Hour') { ctx.fillStyle = 'rgba(255,170,80,0.12)'; ctx.fillRect(0, 0, w, h); }
    else if (L === 'Blue Hour') { ctx.fillStyle = 'rgba(60,80,160,0.14)'; ctx.fillRect(0, 0, w, h); }
    else if (L === 'Night' || L === 'Night Neon') { ctx.fillStyle = 'rgba(20,25,60,0.22)'; ctx.fillRect(0, 0, w, h); }
    else if (L === 'Overcast Soft') { ctx.fillStyle = 'rgba(210,215,225,0.10)'; ctx.fillRect(0, 0, w, h); }
    ctx.restore();
    }

    // grain
    if (finish.grain > 0.015) {
      var img = ctx.getImageData(0, 0, w, h), d = img.data, amt = finish.grain * 255 * 1.6;
      for (var p = 0; p < d.length; p += 4) { var n = (Math.random() - 0.5) * amt; d[p] += n; d[p + 1] += n; d[p + 2] += n; }
      ctx.putImageData(img, 0, 0);
    }
    // vignette
    if (finish.vig > 0) {
      var vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,' + Math.min(0.6, finish.vig * 1.6) + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);
    }
    if (finish.id === 'CCD 04') { // direct-flash feel: lifted center
      var fg = ctx.createRadialGradient(w / 2, h * 0.62, 0, w / 2, h * 0.62, w * 0.55);
      fg.addColorStop(0, 'rgba(255,250,235,0.16)'); fg.addColorStop(1, 'rgba(255,250,235,0)');
      ctx.fillStyle = fg; ctx.fillRect(0, 0, w, h);
    }
    if (trip.watermarked && !opts.noWatermark) drawWatermark(ctx, w, h, trip.spot.name);
    ctx.restore();
  }
  function drawWatermark(ctx, w, h, name) {
    var label = 'DROPFRAME · ' + String(name).toUpperCase();
    var fs = Math.round(w * 0.024);
    ctx.font = '600 ' + fs + 'px "JetBrains Mono", ui-monospace, monospace';
    var tw = ctx.measureText(label).width;
    var padX = fs * 1.1, ph = fs * 2.4, px = w * 0.035, py = h - ph - w * 0.035;
    var maxW = w * 0.62;
    if (tw + padX * 2 > maxW) { while (label.length > 8 && ctx.measureText(label + '…').width + padX * 2 > maxW) label = label.slice(0, -1); label += '…'; tw = ctx.measureText(label).width; }
    ctx.fillStyle = 'rgba(9,11,15,0.72)';
    roundRect(ctx, px, py, tw + padX * 2, ph, ph / 2); ctx.fill();
    ctx.strokeStyle = 'rgba(0,212,255,0.45)'; ctx.lineWidth = Math.max(1, w * 0.0015); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.textBaseline = 'middle';
    ctx.fillText(label, px + padX, py + ph / 2 + 1);
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  // ---------- Studio ----------
  function openStudio(trip) {
    state.activeTrip = trip;
    state.finish = trip.finish || 'Natural';
    state.comparing = false;
    var st = el('studio');
    st.hidden = false;
    st.innerHTML =
      '<div class="studio-top">' +
      '<button type="button" class="st-close" id="studioClose" aria-label="Close Studio"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button>' +
      '<div class="st-title"><b>' + esc(trip.spot.name) + '</b><span>' + esc(trip.spot.cityName) + ' · ' + esc(trip.lighting) + '</span></div>' +
      '<button type="button" class="st-more" id="studioMore" aria-label="More options"><svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>' +
      '</div>' +
      '<div class="frame-wrap" id="frameWrap">' +
      '<canvas id="studioCanvas" width="864" height="1080" aria-label="Result photo"></canvas>' +
      '<span class="frame-tag" id="frameTag">4:5</span>' +
      '<span class="wm" id="wmPill"' + (trip.watermarked ? '' : ' hidden') + '>DROPFRAME · ' + esc(trip.spot.name.toUpperCase()) + '</span>' +
      '<button type="button" class="hold-pill" id="holdPill" aria-label="Compare original photo" aria-pressed="false">HOLD TO COMPARE</button>' +
      '</div>' +
      '<button type="button" class="unlock-btn" id="unlockBtn"' + (trip.watermarked ? '' : ' hidden') + '>' + DROP_SVG + 'Remove Watermark · 1 Drop</button>' +
      (trip.sample || trip.photo !== 'upload' ? '<button type="button" class="use-own-btn" id="useOwnPhotoBtn">Use Your Own Photo</button>' : '') +
      '<div class="finishes" id="finishes" role="radiogroup" aria-label="Finishes"></div>' +
      '<div class="finish-desc" id="finishDesc"></div>' +
      '<div style="text-align:center" id="ccdNoteWrap"></div>' +
      '<div class="studio-actions">' +
      '<button type="button" class="st-btn white" id="saveBtn"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4.5-4.5M12 15l-4.5-4.5M4 17v2.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V17"/></svg>Save 4:5 IG</button>' +
      '<button type="button" class="st-btn" id="revealBtn"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>3s Reveal</button>' +
      '</div>' +
      '<div class="studio-foot">' + (trip.live && liveResults[trip.id] ? 'Live AI background swap · finishes preview Core Image looks' : (trip.live ? 'Live result unavailable on this device · finishes preview Core Image looks' : 'Simulated preview — not a live AI swap · finishes preview Core Image looks')) + '</div>';
    renderFinishes();
    paintStudio();
    bindStudio();
  }
  function renderFinishes() {
    var box = el('finishes');
    box.innerHTML = FINISHES.map(function (f) {
      return '<button type="button" class="finish' + (f.id === state.finish ? ' on' : '') + '" role="radio" aria-checked="' + (f.id === state.finish) + '" data-finish="' + esc(f.id) + '"><span class="f-thumb"><canvas width="120" height="120" data-finish-thumb="' + esc(f.id) + '"></canvas>' + (f.id === 'CCD 04' ? '<span class="ccd-pip" aria-hidden="true"></span>' : '') + '</span><span class="f-name">' + esc(f.id) + '</span></button>';
    }).join('');
    var trip = state.activeTrip;
    FINISHES.forEach(function (f) {
      var c = box.querySelector('canvas[data-finish-thumb="' + f.id + '"]');
      var tmp = document.createElement('canvas'); tmp.width = 240; tmp.height = 300;
      renderComposite(tmp, trip, { finish: f.id, noWatermark: true });
      var ctx = c.getContext('2d'); ctx.drawImage(tmp, 0, 30, 240, 240, 0, 0, 120, 120);
    });
    var f = FINISHES.filter(function (x) { return x.id === state.finish; })[0];
    el('finishDesc').textContent = f.desc;
  }
  function paintStudio() {
    var c = el('studioCanvas'); if (!c) return;
    renderComposite(c, state.activeTrip, { original: state.comparing, finish: state.finish, noWatermark: true });
    var wm = el('wmPill'); if (wm) wm.hidden = !state.activeTrip.watermarked || state.comparing;
    var hp = el('holdPill'); if (hp) { hp.textContent = state.comparing ? 'ORIGINAL' : 'HOLD TO COMPARE'; hp.classList.toggle('on', state.comparing); hp.setAttribute('aria-pressed', String(state.comparing)); }
  }
  function persistTrip() {
    var trip = state.activeTrip;
    trip.finish = state.finish;
    if (!(trip.live && !liveResults[trip.id] && trip.thumb)) {
      var th = document.createElement('canvas'); th.width = 240; th.height = 300;
      renderComposite(th, trip, { finish: state.finish });
      trip.thumb = th.toDataURL('image/jpeg', 0.7);
    }
    if (!trip || trip.sample) return; // sample previews are never saved to My Trips
    var idx = -1;
    for (var i = 0; i < state.trips.length; i++) if (state.trips[i].id === trip.id) idx = i;
    if (idx >= 0) state.trips[idx] = trip; else state.trips.unshift(trip);
    var dropped = state.trips.slice(24);
    state.trips = state.trips.slice(0, 24);
    dropped.forEach(function (d) { delete liveResults[d.id]; delete liveOriginals[d.id]; idbDelete(d.id); });
    save(LS.trips, state.trips);
    pruneIDB();
  }
  function pruneIDB() {
    var keep = {};
    state.trips.forEach(function (x) { keep[x.id] = true; });
    return idbGetAll().then(function (all) {
      Object.keys(all).forEach(function (k) { if (!keep[k]) { delete liveResults[k]; delete liveOriginals[k]; idbDelete(k); } });
    });
  }
  function idbDeleteDatabase() {
    return new Promise(function (resolve) {
      try {
        if (!window.indexedDB) { resolve(); return; }
        var req = indexedDB.deleteDatabase(IDB_NAME);
        req.onsuccess = req.onerror = req.onblocked = function () { resolve(); };
      } catch (e) { resolve(); }
    });
  }
  function closeStudio() {
    if (state.activeTrip) persistTrip();
    el('studio').hidden = true; el('studio').innerHTML = '';
    var m = document.querySelector('.menu-pop'); if (m) m.remove();
    if (state.tab === 'trips') renderTrips();
  }
  function setComparing(on) { if (state.revealing) return; state.comparing = on; paintStudio(); }

  function bindStudio() {
    el('studioClose').onclick = closeStudio;
    var uo = el('useOwnPhotoBtn');
    if (uo) uo.onclick = changePhotoFromStudio;
    var trip0 = state.activeTrip;
    el('studioMore').onclick = function (e) {
      e.stopPropagation();
      var ex = document.querySelector('.menu-pop'); if (ex) { ex.remove(); return; }
      var m = document.createElement('div'); m.className = 'menu-pop';
      var isOwn = !(trip0.sample || trip0.photo !== 'upload');
      m.innerHTML = (isOwn ? '<button type="button" id="menuChangePhoto" class="menu-neutral">Change Photo</button>' : '<button type="button" id="menuChangePhoto" class="menu-neutral">Use Your Own Photo</button>') +
        '<button type="button" id="menuReport"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>Report Issue</button>';
      el('studio').appendChild(m);
      m.querySelector('#menuReport').onclick = function () { m.remove(); openReport('studio'); };
      var mc = m.querySelector('#menuChangePhoto');
      if (mc) mc.onclick = function () { m.remove(); changePhotoFromStudio(); };
    };
    el('studio').onclick = function (e) { if (!e.target.closest('.menu-pop') && !e.target.closest('#studioMore')) { var m = document.querySelector('.menu-pop'); if (m) m.remove(); } };

    var hold = el('holdPill'), held = false, downAt = 0;
    hold.addEventListener('pointerdown', function (e) { e.preventDefault(); held = true; downAt = Date.now(); try { hold.setPointerCapture(e.pointerId); } catch (x) {} setComparing(true); });
    function release() { if (!held) return; held = false; setComparing(false); }
    hold.addEventListener('pointerup', release);
    hold.addEventListener('pointercancel', release);
    hold.addEventListener('lostpointercapture', release);
    hold.addEventListener('keydown', function (e) { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); setComparing(!state.comparing); } });
    // press-and-hold anywhere on the frame also compares
    var frame = el('frameWrap');
    frame.addEventListener('pointerdown', function (e) { if (e.target.closest('.hold-pill')) return; held = true; setComparing(true); });
    frame.addEventListener('pointerup', function (e) { if (e.target.closest('.hold-pill')) return; release(); });
    frame.addEventListener('pointerleave', function () { if (held) release(); });

    el('finishes').onclick = function (e) {
      var b = e.target.closest('[data-finish]'); if (!b) return;
      state.finish = b.dataset.finish; state.comparing = false;
      renderFinishes(); paintStudio(); persistTrip(); prepareExport();
    };
    var ub = el('unlockBtn');
    if (ub) ub.onclick = function () {
      if (state.ledger.drops <= 0) { openPaywall('Removing the watermark uses 1 Drop.'); return; }
      state.ledger.drops -= 1; saveLedger();
      state.activeTrip.watermarked = false;
      ub.hidden = true; paintStudio(); persistTrip(); prepareExport();
      toast('Watermark removed · 1 Drop used', true);
    };
    // Pre-render the export as soon as Studio opens / finish changes so navigator.share() can run
    // synchronously inside the tap (iOS requires a fresh user gesture).
    prepareExport();
    el('saveBtn').onclick = function () { saveExport(); };
    el('revealBtn').onclick = playReveal;
  }

  var exportCache = { key: null, blob: null };
  function exportKey() { var tr = state.activeTrip; return tr ? tr.id + '|' + state.finish + '|' + (tr.watermarked ? 1 : 0) : null; }
  function prepareExport() {
    if (!state.activeTrip || !el('studioCanvas')) return;
    var key = exportKey();
    if (exportCache.key === key && exportCache.blob) return;
    var out = document.createElement('canvas'); out.width = 1080; out.height = 1350;
    renderComposite(out, state.activeTrip, { finish: state.finish });
    if (out.toBlob) out.toBlob(function (blob) { if (blob && exportKey() === key) exportCache = { key: key, blob: blob }; }, 'image/png');
  }
  function exportFileName() {
    return 'dropframe-' + String(state.activeTrip.spot.name).toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-4x5.png';
  }
  function downloadBlob(blob) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = exportFileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('Saved 4:5 photo (PNG download)', true);
  }
  function shareOrDownload(blob) {
    var file = null;
    try { file = typeof File !== 'undefined' ? new File([blob], exportFileName(), { type: 'image/png' }) : null; } catch (e) { file = null; }
    if (file && navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      navigator.share({ files: [file], title: 'Dropframe' }).then(function () {
        toast('Shared', true);
      }).catch(function (err) {
        if (err && err.name === 'AbortError') return; // user cancelled the share sheet
        downloadBlob(blob);
      });
      return;
    }
    downloadBlob(blob);
  }
  function saveExport() {
    var key = exportKey();
    if (exportCache.key === key && exportCache.blob) { shareOrDownload(exportCache.blob); return; }
    var out = document.createElement('canvas'); out.width = 1080; out.height = 1350;
    renderComposite(out, state.activeTrip, { finish: state.finish });
    out.toBlob(function (blob) {
      if (!blob) { toast('Could not save photo', true); return; }
      exportCache = { key: key, blob: blob };
      shareOrDownload(blob);
    }, 'image/png');
  }

  // Studio "Change Photo" / "Use Your Own Photo": close Studio and reopen this spot's preview with the photo chooser.
  function changePhotoFromStudio() {
    var trip = state.activeTrip; if (!trip) return;
    var spot = trip.spot, light = trip.lighting;
    closeStudio();
    previewError = null;
    openSpotSheet(spot, light);
    openPhotoSheet({ spot: spot, light: light });
  }

  function playReveal() {
    if (state.revealing) return;
    var trip = state.activeTrip, c = el('studioCanvas'), wrap = el('frameWrap');
    state.revealing = true; state.comparing = false;
    var before = document.createElement('canvas'); before.width = c.width; before.height = c.height;
    renderComposite(before, trip, { original: true });
    var after = document.createElement('canvas'); after.width = c.width; after.height = c.height;
    renderComposite(after, trip, { finish: state.finish });
    var div = document.createElement('div'); div.className = 'reveal-divider';
    var lab = document.createElement('div'); lab.className = 'reveal-label'; lab.textContent = '3S REVEAL';
    wrap.appendChild(div); wrap.appendChild(lab);
    el('wmPill').hidden = true;
    var ctx = c.getContext('2d'), start = null, D = 3000;
    function ease(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
    function frame(ts) {
      if (!start) start = ts;
      var t = Math.min(1, (ts - start) / D);
      // 0–0.5s hold before, 0.5–2.5s wipe, 2.5–3s hold after
      var p = t < 0.15 ? 0 : (t > 0.85 ? 1 : ease((t - 0.15) / 0.7));
      var x = Math.round(c.width * p);
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(before, 0, 0);
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, x, c.height); ctx.clip(); ctx.drawImage(after, 0, 0); ctx.restore();
      div.style.left = (p * 100) + '%';
      div.style.opacity = (p > 0 && p < 1) ? '1' : '0';
      if (t < 1) requestAnimationFrame(frame);
      else {
        div.remove(); lab.remove();
        state.revealing = false;
        paintStudio();
        toast('3s Before & After reveal · exports as video on iOS', true);
      }
    }
    requestAnimationFrame(frame);
  }

  // ---------- file picker (client-only) ----------
  function handleFile(file) {
    if (!file) return;
    function finishCanvas(c) {
      var data = '';
      try { data = c.toDataURL('image/jpeg', 0.88); } catch (e) { data = ''; }
      if (!data || data === 'data:,' || data.indexOf('data:image/') !== 0) { toast('Could not read that image'); return; }
      var im2 = new Image();
      im2.onload = function () {
        uploadedImg = im2; state.photo = { kind: 'upload' };
        save(LS.photo, { kind: 'upload', data: data });
        renderPhotoBar();
        returnAfterPhotoPick();
        toast('Photo ready · resized for fast live swaps');
      };
      im2.onerror = function () { toast('Could not read that image'); };
      im2.src = data;
    }
    function drawSized(src, w, h) {
      // Downscale to max 1024px on the long side; drawing through canvas normalizes EXIF orientation.
      var max = 1024, s = Math.min(1, max / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * s)); c.height = Math.max(1, Math.round(h * s));
      var ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(src, 0, 0, c.width, c.height);
      if (src.close) src.close();
      finishCanvas(c);
    }
    function legacy() {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); drawSized(img, img.naturalWidth, img.naturalHeight); };
      img.onerror = function () { URL.revokeObjectURL(url); toast('Could not read that image'); };
      img.src = url;
    }
    if (window.createImageBitmap) {
      // imageOrientation 'from-image' applies the photo's EXIF rotation (iPhone portrait shots).
      // Ask the decoder to downscale large (12–48MP) photos up front to avoid iOS Safari memory crashes.
      var opts = { imageOrientation: 'from-image' };
      createImageBitmap(file, opts).then(function (probe) {
        var max = 1024, big = Math.max(probe.width, probe.height);
        if (big <= max) { drawSized(probe, probe.width, probe.height); return; }
        var s = max / big;
        var rw = Math.max(1, Math.round(probe.width * s)), rh = Math.max(1, Math.round(probe.height * s));
        if (probe.close) probe.close();
        createImageBitmap(file, { imageOrientation: 'from-image', resizeWidth: rw, resizeHeight: rh, resizeQuality: 'high' })
          .then(function (bmp) { drawSized(bmp, bmp.width, bmp.height); })
          .catch(function () { legacy(); });
      }).catch(legacy);
    } else legacy();
  }

  // ---------- global events ----------
  function bindGlobal() {
    el('dropsPill').onclick = function () { openPaywall(); };
    el('settingsBtn').onclick = openSettings;
    el('photoBar').addEventListener('click', function (e) {
      if (e.target.closest('label')) return; // native picker labels
      if (e.target.closest('[data-open-photo]') || e.target.closest('.pb-main')) openPhotoSheet(null);
    });
    el('addSpotBtn').onclick = function () { openAddSheet(''); };
    el('tabSpots').onclick = function () { setTab('spots'); };
    el('tabTrips').onclick = function () { setTab('trips'); };
    el('sheetBackdrop').onclick = function () { pendingGenerate = null; photoReturn = null; closeSheet(); };
    function onPick(e) {
      var f = e.target.files && e.target.files[0];
      handleFile(f);
      e.target.value = ''; // allow re-picking the same file
    }
    el('fileInputLibrary').onchange = onPick;
    el('fileInputCamera').onchange = onPick;
    // Remember where a native label pick started so we can return to the same Spot Preview.
    document.addEventListener('click', function (e) {
      var lab = e.target.closest && e.target.closest('label[for="fileInputLibrary"], label[for="fileInputCamera"]');
      if (!lab) return;
      if (lab.closest('#sheet') && previewSpot && lab.closest('.your-photo, .pick-actions')) {
        if (!(photoReturn && photoReturn.spot)) photoReturn = { spot: previewSpot, light: previewLight };
      }
    }, true);
    el('resetDemoBtn').onclick = function () {
      if (!confirm('Reset the Dropframe demo? This clears demo trips, My Spots, Drops, and consent in this browser.')) return;
      Object.keys(LS).forEach(function (k) { try { localStorage.removeItem(LS[k]); } catch (e) {} });
      idbDeleteDatabase().then(function () { location.reload(); });
    };
    var si = el('searchInput');
    si.addEventListener('input', function () { state.query = si.value; state.gridLimit = 40; renderSpots(); });
    el('searchClear').onclick = function () { si.value = ''; state.query = ''; state.gridLimit = 40; renderSpots(); si.focus(); };

    el('cityBar').onclick = function (e) {
      var b = e.target.closest('[data-city]'); if (!b) return;
      if (state.query) { si.value = ''; state.query = ''; }
      if (b.dataset.city === '__mine') { state.mySpotsOnly = true; }
      else { state.mySpotsOnly = false; state.cityId = b.dataset.city; state.category = null; }
      state.gridLimit = 40;
      renderSpots();
      el('spotsScroll').scrollTop = 0;
    };

    el('spotsContent').onclick = function (e) {
      var t;
      if ((t = e.target.closest('[data-del]'))) {
        state.custom = state.custom.filter(function (s) { return s.id !== t.dataset.del; });
        save(LS.mySpots, state.custom.filter(function (s) { return s.saved !== false; }));
        renderSpots(); toast('Removed from My Spots'); return;
      }
      if ((t = e.target.closest('[data-open]'))) { var s = spotById(t.dataset.open); if (s) openSpotSheet(s); return; }
      if (e.target.closest('[data-more]')) { state.gridLimit += 40; renderSpots(); return; }
      if ((t = e.target.closest('[data-add-query]'))) { openAddSheet(t.hasAttribute('data-blank') ? '' : state.query.trim()); return; }
      if ((t = e.target.closest('[data-cat]'))) { state.category = t.dataset.cat === 'All' ? null : t.dataset.cat; state.gridLimit = 40; renderSpots(); return; }
    };
    el('tripsContent').onclick = function (e) {
      var t;
      if ((t = e.target.closest('[data-deltrip]'))) {
        var delId = t.dataset.deltrip;
        var delTrip = state.trips.filter(function (x) { return x.id === delId; })[0];
        if (!confirm('Delete this trip' + (delTrip ? ' (“' + delTrip.spot.name + '”)' : '') + '? This removes it from My Trips on this device.')) return;
        state.trips = state.trips.filter(function (x) { return x.id !== delId; }); delete liveResults[delId]; delete liveOriginals[delId]; idbDelete(delId); save(LS.trips, state.trips); renderTrips(); return;
      }
      if ((t = e.target.closest('[data-trip]'))) {
        var trip = state.trips.filter(function (x) { return x.id === t.dataset.trip; })[0];
        if (!trip) return;
        // Live originals/results come from IndexedDB (liveOriginals/liveResults). Never substitute a cartoon.
        if (trip.live && !liveResults[trip.id]) {
          trip = Object.assign({}, trip);
        }
        openStudio(trip); return;
      }
      if (e.target.closest('[data-goto-spots]')) setTab('spots');
    };

    el('sheet').addEventListener('click', function (e) {
      var t;
      if (e.target.closest('[data-consent-not-now]')) {
        var back = pendingGenerate; pendingGenerate = null;
        if (back) openSpotSheet(back.spot, back.light); else closeSheet();
        return;
      }
      if (e.target.closest('[data-close]')) { pendingGenerate = null; photoReturn = null; closeSheet(); return; }
      if (e.target.closest('[data-open-photo]')) { openPhotoSheet(null); return; }
      if (e.target.closest('[data-open-photo-return]')) { openPhotoSheet({ spot: previewSpot, light: previewLight }); return; }
      if (e.target.closest('[data-retry-swap]')) { previewError = null; startGenerate(previewSpot, previewLight); return; }
      if (e.target.id === 'samplePreviewBtn') { previewSample(previewSpot, previewLight); return; }
      if (e.target.closest('[data-keep-upload]')) { returnAfterPhotoPick(); return; }
      if ((t = e.target.closest('[data-demo-photo]'))) {
        state.photo = { kind: 'demo', id: t.dataset.demoPhoto };
        try { localStorage.removeItem(LS.photo); } catch (x) {}
        renderPhotoBar(); returnAfterPhotoPick(); return;
      }
      if ((t = e.target.closest('[data-light]'))) {
        previewLight = t.dataset.light;
        var bs = el('lightSeg').querySelectorAll('button'); for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].dataset.light === previewLight);
        paintPreview(); return;
      }
      if (e.target.id === 'generateBtn') { startGenerate(previewSpot, previewLight); return; }
      if (e.target.closest('#consentCheck')) {
        var box = el('consentBox'); var on = !box.classList.contains('on');
        box.classList.toggle('on', on); box.innerHTML = on ? '✓' : '';
        el('consentAllow').disabled = !on; return;
      }
      if (e.target.id === 'consentAllow') {
        state.consent = true; save(LS.consent, true); closeSheet();
        if (pendingGenerate) { var pg = pendingGenerate; pendingGenerate = null; startGenerate(pg.spot, pg.light); }
        return;
      }
      if ((t = e.target.closest('[data-clight]'))) {
        addForm.light = t.dataset.clight;
        var cb = el('customLightSeg').querySelectorAll('button'); for (var j = 0; j < cb.length; j++) cb[j].classList.toggle('on', cb[j].dataset.clight === addForm.light);
        return;
      }
      if (e.target.id === 'saveSwitch') { addForm.saveIt = !addForm.saveIt; e.target.classList.toggle('on', addForm.saveIt); e.target.setAttribute('aria-checked', String(addForm.saveIt)); return; }
      if (e.target.id === 'useSpotBtn') { submitAdd(); return; }
      if ((t = e.target.closest('[data-pack]'))) {
        selectedPack = +t.dataset.pack;
        var ps = el('sheet').querySelectorAll('[data-pack]'); for (var k = 0; k < ps.length; k++) ps[k].classList.toggle('on', +ps[k].dataset.pack === selectedPack);
        el('buyBtn').textContent = 'Get ' + PACKS[selectedPack].count + ' Drops · App Store Price'; return;
      }
      if (e.target.id === 'buyBtn') {
        state.ledger.drops += PACKS[selectedPack].count; saveLedger(); closeSheet();
        toast('Demo purchase · ' + PACKS[selectedPack].count + ' Drops added');
        var gb = el('generateBtn'); if (gb) gb.textContent = generateTitle();
        return;
      }
      if (e.target.closest('[data-recover]')) { toast('Purchases are managed by the App Store on iOS'); return; }
      if (e.target.closest('[data-getdrops]')) { openPaywall(); return; }
      if (e.target.closest('[data-revoke]')) {
        if (!confirm('Revoke AI photo processing consent? No photo will be sent until you allow it again.')) return;
        state.consent = false; save(LS.consent, false); openSettings(); toast('AI consent revoked'); return;
      }
      if (e.target.closest('[data-review]')) { openConsentSheet(true); return; }
      if (e.target.closest('[data-report]')) { openReport('settings'); return; }
      if ((t = e.target.closest('[data-reason]'))) {
        reportReason = t.dataset.reason;
        var rs = el('sheet').querySelectorAll('[data-reason]'); for (var m = 0; m < rs.length; m++) rs[m].classList.toggle('on', rs[m].dataset.reason === reportReason);
        return;
      }
      if (e.target.id === 'reportSubmit') {
        el('sheet').innerHTML = '<div class="grabber"></div><div class="empty"><div class="ico" style="color:#0E7A3D">✓</div><h2>Report Received</h2><p>Thanks — feedback noted for this demo session. In the iOS app, reports go directly to our review team.</p><button type="button" class="btn-primary" data-close>Done</button></div>';
        return;
      }
    });
    el('sheet').addEventListener('input', function (e) {
      if (e.target.id === 'placeInput' || e.target.id === 'regionInput') validateAddLive();
    });
    el('sheet').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.target.id === 'placeInput' || e.target.id === 'regionInput')) { e.preventDefault(); submitAdd(); }
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !el('sheetLayer').hidden) { pendingGenerate = null; photoReturn = null; closeSheet(); } });
  }

  // ---------- boot ----------
  function restore() {
    state.custom = load(LS.mySpots, []) || [];
    state.trips = load(LS.trips, []) || [];
    state.ledger = load(LS.ledger, { free: 1, drops: 0 }) || { free: 1, drops: 0 };
    state.consent = !!load(LS.consent, false);
    var p = load(LS.photo, null);
    // Migrate returning users off the old default cartoon sample; keep uploads, ledger, trips, consent.
    if (p && p.kind === 'demo') { state.photo = null; try { localStorage.removeItem(LS.photo); } catch (e) {} }
    if (p && p.kind === 'upload' && p.data) {
      var im = new Image();
      im.onload = function () { uploadedImg = im; state.photo = { kind: 'upload' }; renderPhotoBar(); };
      im.src = p.data;
    }
  }

  fetch('./spots.json').then(function (r) { if (!r.ok) throw new Error('spots ' + r.status); return r.json(); }).then(function (data) {
    state.cities = data.cities; state.spots = data.spots;
    restore();
    bindGlobal();
    restoreLiveImages().then(function () { pruneIDB(); renderTrips(); if (state.activeTrip && !el('studio').hidden) { renderFinishes(); paintStudio(); } });
    saveLedger();
    renderPhotoBar();
    renderSpots();
    document.documentElement.dataset.spotsLoaded = String(state.spots.length);
  }).catch(function (err) {
    el('spotsContent').innerHTML = '<div class="empty"><h2>Couldn\'t load spots</h2><p>Check your connection and reload.</p></div>';
  });

  // exposed for automated checks
  window.DropframeDemo = { state: state, liveOriginals: liveOriginals, searchAll: searchAll, safetyCheck: safetyCheck, liveResults: liveResults, api: LIVE_API };
})();
