/* ZNK ile Dünyayı Geziyorum — uygulama mantığı */
(function () {
  'use strict';

  const MAP_URL = 'https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json';
  const REGIONS = {
    avrupa: 'Avrupa',
    ortadogu: 'Orta Doğu ve Kafkasya',
    asya: 'Asya',
    afrika: 'Afrika',
    kuzeyamerika: 'Kuzey ve Orta Amerika, Karayipler',
    guneyamerika: 'Güney Amerika',
    okyanusya: 'Okyanusya'
  };

  /* ---------- Ülke dizini ---------- */
  // ZNK.idx satırı: [kod, isoNumerik, trAd, enAd(harita eşleşmesi), enlem, boylam, bölge(0 = kapsam dışı)]
  const C = {};          // kod -> ülke
  const byNum = {};      // numerik -> kod
  const byEn = {};       // ingilizce ad -> kod
  ZNK.idx.forEach(r => {
    const c = { code: r[0], num: r[1], name: r[2], en: r[3], lat: r[4], lon: r[5], region: r[6] || null, excluded: !r[6] };
    C[c.code] = c;
    if (c.num) byNum[c.num] = c.code;
    if (c.en) byEn[c.en] = c.code;
  });
  // Haritada adı farklı geçen bölgeler
  byEn['Somaliland'] = 'SO';
  byEn['N. Cyprus'] = 'KKTC';
  byEn['Kosovo'] = 'XK';

  const trLower = s => s.toLocaleLowerCase('tr');
  const norm = s => trLower(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  const esc = s => String(s).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));

  function flag(code) {
    if (code === 'KKTC') {
      return '<svg viewBox="0 0 30 20" aria-label="KKTC bayrağı"><rect width="30" height="20" fill="#fff"/><rect y="2" width="30" height="2" fill="#e30a17"/><rect y="16" width="30" height="2" fill="#e30a17"/><circle cx="13" cy="10" r="4" fill="#e30a17"/><circle cx="14" cy="10" r="3.2" fill="#fff"/><polygon fill="#e30a17" points="17.6,10 15.4,10.7 16.8,8.8 16.8,11.2 15.4,9.3"/></svg>';
    }
    if (!/^[A-Z]{2}$/.test(code)) return '🏳️';
    return String.fromCodePoint(...[...code].map(ch => 0x1F1E6 + ch.charCodeAt(0) - 65));
  }

  /* ---------- Bölge verisi (isteğe bağlı yükleme) ---------- */
  const loading = {};
  function loadRegion(r) {
    if (ZNK.data[r]) return Promise.resolve(ZNK.data[r]);
    if (loading[r]) return loading[r];
    loading[r] = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'data/' + r + '.js';
      s.onload = () => ZNK.data[r] ? res(ZNK.data[r]) : rej(new Error('veri yok'));
      s.onerror = () => { delete loading[r]; s.remove(); rej(new Error('yüklenemedi')); };
      document.head.appendChild(s);
    });
    return loading[r];
  }
  function getCountry(code) {
    const c = C[code];
    if (!c || c.excluded) return Promise.reject(new Error('yok'));
    return loadRegion(c.region).then(d => {
      if (!d[code]) throw new Error('içerik yok');
      return d[code];
    });
  }

  /* ---------- Bildirim ---------- */
  const toastEl = document.getElementById('toast');
  let toastT;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => toastEl.classList.remove('show'), 2800);
  }
  function excludedMsg(c) { toast('🛡️ ' + c.name + ': güvenlik uyarıları nedeniyle şu an kapsam dışı.'); }

  function openCountry(code) {
    const c = C[code];
    if (!c) { toast('Bu bölge için içerik bulunmuyor.'); return; }
    if (c.excluded) { excludedMsg(c); return; }
    location.hash = '#/ulke/' + code;
  }

  /* =========================================================
     KÜRE
     ========================================================= */
  const canvas = document.getElementById('globe');
  const ctx = canvas.getContext('2d');
  const msgEl = document.getElementById('globeMsg');
  const proj = d3.geoOrthographic().clipAngle(90).precision(0.6);
  const path = d3.geoPath(proj, ctx);
  const graticule = d3.geoGraticule10();
  const sphere = { type: 'Sphere' };

  let W = 0, H = 0, baseScale = 1, zoom = 1;
  const rot = [-30, -28, 0];          // açılışta Türkiye civarı
  let features = [];                  // {f, code}
  let dots = [];                      // haritada görünmeyen küçük ülkeler
  let selected = null;
  let spinning = true, lastTouch = 0, needDraw = true, active = true;

  function resize() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = r.width; H = r.height;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    baseScale = Math.min(W, H) / 2 * 0.9;
    needDraw = true;
  }

  function landColor(code) {
    if (!code) return '#3e5a6e';
    const c = C[code];
    if (!c) return '#3e5a6e';
    if (c.excluded) return '#59606e';
    return code === selected ? '#ffb347' : '#5fc48d';
  }

  function draw() {
    proj.scale(baseScale * zoom).translate([W / 2, H / 2]).rotate(rot);
    ctx.clearRect(0, 0, W, H);
    const R = baseScale * zoom;

    // atmosfer parıltısı
    const glow = ctx.createRadialGradient(W / 2, H / 2, R * 0.9, W / 2, H / 2, R * 1.12);
    glow.addColorStop(0, 'rgba(110,170,255,.35)');
    glow.addColorStop(1, 'rgba(110,170,255,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(W / 2, H / 2, R * 1.12, 0, Math.PI * 2); ctx.fill();

    // okyanus
    const sea = ctx.createRadialGradient(W / 2 - R * 0.35, H / 2 - R * 0.35, R * 0.1, W / 2, H / 2, R);
    sea.addColorStop(0, '#2f7cc9'); sea.addColorStop(1, '#123a72');
    ctx.beginPath(); path(sphere); ctx.fillStyle = sea; ctx.fill();

    ctx.beginPath(); path(graticule); ctx.strokeStyle = 'rgba(255,255,255,.08)'; ctx.lineWidth = 0.6; ctx.stroke();

    // ülkeler
    for (const it of features) {
      ctx.beginPath(); path(it.f);
      ctx.fillStyle = landColor(it.code); ctx.fill();
    }
    ctx.beginPath();
    for (const it of features) path(it.f);
    ctx.strokeStyle = 'rgba(10,30,60,.55)'; ctx.lineWidth = 0.6; ctx.stroke();

    // küçük ülke noktaları
    const center = [-rot[0], -rot[1]];
    for (const d of dots) {
      if (d3.geoDistance([d.lon, d.lat], center) > 1.52) { d.p = null; continue; }
      const p = proj([d.lon, d.lat]); d.p = p;
      const c = C[d.code];
      ctx.beginPath(); ctx.arc(p[0], p[1], d.code === selected ? 5.5 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = c.excluded ? '#8a909c' : (d.code === selected ? '#ffb347' : '#ffe08a');
      ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(10,30,60,.8)'; ctx.stroke();
    }

    // parlama
    const shine = ctx.createRadialGradient(W / 2 - R * 0.45, H / 2 - R * 0.5, 0, W / 2 - R * 0.45, H / 2 - R * 0.5, R * 1.1);
    shine.addColorStop(0, 'rgba(255,255,255,.16)'); shine.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.beginPath(); path(sphere); ctx.fillStyle = shine; ctx.fill();
  }

  let lastT = performance.now();
  function frame(t) {
    const dt = Math.min(64, t - lastT); lastT = t;
    if (active) {
      if (!spinning && pointers.size === 0 && t - lastTouch > 5000) spinning = true;
      if (spinning) { rot[0] += dt * 0.006; needDraw = true; }
      if (needDraw && W) { draw(); needDraw = false; }
    }
    requestAnimationFrame(frame);
  }

  function pick(x, y) {
    // en yakın küçük ülke noktası
    let best = null, bd = 14;
    for (const d of dots) {
      if (!d.p) continue;
      const dd = Math.hypot(d.p[0] - x, d.p[1] - y);
      if (dd < bd) { bd = dd; best = d.code; }
    }
    // dokunulan ülke poligonu
    let poly = null;
    const R = baseScale * zoom;
    if (Math.hypot(x - W / 2, y - H / 2) <= R) {
      const ll = proj.invert([x, y]);
      if (ll) for (const it of features) if (d3.geoContains(it.f, ll)) { poly = { code: it.code, none: !it.code }; break; }
    }
    // büyük bir ülkenin içine dokunulduysa, nokta ancak tam üstüne basıldığında seçilir
    if (best && (!poly || bd < 8)) return { code: best };
    return poly;
  }

  // dokunma / sürükleme / iki parmakla yakınlaştırma
  const pointers = new Map();
  let downPos = null, moved = false, pinchStart = null;
  function local(e) { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }

  canvas.addEventListener('pointerdown', e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    spinning = false; lastTouch = performance.now();
    if (pointers.size === 1) { downPos = local(e); moved = false; }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchStart = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom }; moved = true;
    }
  });
  canvas.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    const prev = pointers.get(e.pointerId), cur = local(e);
    pointers.set(e.pointerId, cur);
    lastTouch = performance.now();
    if (pointers.size === 1) {
      if (Math.hypot(cur[0] - downPos[0], cur[1] - downPos[1]) > 6) moved = true;
      const k = 0.28 / zoom;
      rot[0] += (cur[0] - prev[0]) * k;
      rot[1] = Math.max(-85, Math.min(85, rot[1] - (cur[1] - prev[1]) * k));
      needDraw = true;
    } else if (pointers.size === 2 && pinchStart) {
      const [a, b] = [...pointers.values()];
      zoom = Math.max(1, Math.min(7, pinchStart.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / pinchStart.d));
      needDraw = true;
    }
  });
  function up(e) {
    if (!pointers.has(e.pointerId)) return;
    const wasSingle = pointers.size === 1;
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinchStart = null;
    lastTouch = performance.now();
    if (wasSingle && !moved && e.type === 'pointerup') {
      const hit = pick(...local(e));
      if (hit && hit.code) {
        selected = hit.code; needDraw = true;
        const c = C[hit.code];
        if (c.excluded) { excludedMsg(c); setTimeout(() => { selected = null; needDraw = true; }, 900); }
        else setTimeout(() => openCountry(hit.code), 180);
      } else if (hit && hit.none) toast('Bu bölge için içerik bulunmuyor.');
    }
  }
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    zoom = Math.max(1, Math.min(7, zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12)));
    spinning = false; lastTouch = performance.now(); needDraw = true;
  }, { passive: false });

  // TopoJSON -> GeoJSON (küçük, bağımsız çözücü)
  function topoFeatures(topo, objName) {
    const tf = topo.transform;
    const arcs = topo.arcs.map(arc => {
      let x = 0, y = 0;
      return arc.map(p => {
        if (tf) { x += p[0]; y += p[1]; return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]]; }
        return [p[0], p[1]];
      });
    });
    const ring = idxs => {
      const pts = [];
      idxs.forEach(i => {
        const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
        if (pts.length) pts.pop();
        for (const p of a) pts.push(p);
      });
      return pts;
    };
    return topo.objects[objName].geometries.map(g => {
      let geometry = null;
      if (g.type === 'Polygon') geometry = { type: 'Polygon', coordinates: g.arcs.map(ring) };
      else if (g.type === 'MultiPolygon') geometry = { type: 'MultiPolygon', coordinates: g.arcs.map(p => p.map(ring)) };
      return { type: 'Feature', id: g.id, properties: g.properties || {}, geometry };
    }).filter(f => f.geometry);
  }

  function setupMap(topo) {
    const fs = topoFeatures(topo, 'countries');
    const onMap = new Set();
    features = fs.map(f => {
      let code = (f.id != null && byNum[+f.id]) || byEn[f.properties.name] || null;
      if (code) onMap.add(code);
      return { f, code };
    });
    dots = Object.values(C).filter(c => !onMap.has(c.code)).map(c => ({ code: c.code, lat: c.lat, lon: c.lon, p: null }));
    msgEl.hidden = true;
    needDraw = true;
  }

  function loadMap() {
    fetch(MAP_URL).then(r => { if (!r.ok) throw 0; return r.json(); })
      .then(setupMap)
      .catch(() => {
        // harita yoksa bile noktalarla küre çalışsın
        dots = Object.values(C).map(c => ({ code: c.code, lat: c.lat, lon: c.lon, p: null }));
        msgEl.innerHTML = 'Kürenin sınır haritası ilk açılışta bir kez internetten indirilir. Şu an bağlantı yok; noktalara dokunabilir ya da <a href="#/liste">Tüm Ülkeler</a> listesini kullanabilirsin.';
        msgEl.hidden = false;
        needDraw = true;
      });
  }

  /* ---------- Arama ---------- */
  const searchEl = document.getElementById('search');
  const resultsEl = document.getElementById('results');
  const all = Object.values(C).sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  let activeIdx = -1, current = [];

  function renderResults() {
    const q = norm(searchEl.value.trim());
    if (!q) { resultsEl.hidden = true; return; }
    current = all.filter(c => norm(c.name).includes(q) || (c.en && norm(c.en).includes(q)))
      .sort((a, b) => norm(a.name).indexOf(q) - norm(b.name).indexOf(q)).slice(0, 8);
    activeIdx = -1;
    resultsEl.innerHTML = current.length
      ? current.map((c, i) => `<li data-i="${i}"><span class="flag">${flag(c.code)}</span><span>${esc(c.name)}</span>${c.excluded ? '<span class="badge warn">kapsam dışı</span>' : ''}</li>`).join('')
      : '<li style="cursor:default;color:var(--muted)">Sonuç bulunamadı</li>';
    resultsEl.hidden = false;
  }
  function choose(i) {
    const c = current[i]; if (!c) return;
    resultsEl.hidden = true; searchEl.value = ''; searchEl.blur();
    if (c.excluded) { excludedMsg(c); return; }
    // küreyi ülkeye çevir, sonra aç
    rot[0] = -c.lon; rot[1] = -c.lat; selected = c.code; spinning = false; lastTouch = performance.now(); needDraw = true;
    setTimeout(() => openCountry(c.code), 250);
  }
  searchEl.addEventListener('input', renderResults);
  searchEl.addEventListener('keydown', e => {
    if (resultsEl.hidden) return;
    if (e.key === 'ArrowDown') { activeIdx = Math.min(current.length - 1, activeIdx + 1); }
    else if (e.key === 'ArrowUp') { activeIdx = Math.max(0, activeIdx - 1); }
    else if (e.key === 'Enter') { choose(activeIdx < 0 ? 0 : activeIdx); return; }
    else if (e.key === 'Escape') { resultsEl.hidden = true; return; }
    else return;
    e.preventDefault();
    [...resultsEl.children].forEach((li, i) => li.classList.toggle('active', i === activeIdx));
  });
  resultsEl.addEventListener('click', e => { const li = e.target.closest('li[data-i]'); if (li) choose(+li.dataset.i); });
  document.addEventListener('click', e => { if (!e.target.closest('.search')) resultsEl.hidden = true; });

  /* =========================================================
     SAYFALAR
     ========================================================= */
  const home = document.getElementById('home');
  const page = document.getElementById('page');

  const credit = '<div class="page-credit">Created by Ufuk Metehan Kurucu 2026</div>';
  const topbar = (back, title) =>
    `<header class="topbar"><button class="back" data-back="${back}" aria-label="Geri">‹</button><span class="t">${title}</span><a class="home-link" href="#/" aria-label="Küreye dön">🌍</a></header>`;

  function showPage(html) {
    page.innerHTML = html;
    home.hidden = true; page.hidden = false; active = false;
    toastEl.classList.remove('show');
    window.scrollTo(0, 0);
  }

  function renderCountry(code) {
    const c = C[code];
    showPage(topbar('#/', esc(c.name)) + '<div class="loading">Yükleniyor…</div>');
    getCountry(code).then(d => {
      const go = `<button class="go" data-go="#/ulke/${code}/sehirler">✈️ Hadi Gezelim</button>`;
      showPage(
        topbar('#/', esc(c.name)) +
        `<section class="hero"><div class="bigflag">${flag(code)}</div><h1>${esc(c.name)}</h1>${d.not ? `<p class="sub">${esc(d.not)}</p>` : ''}</section>` +
        go +
        `<div class="card"><p>${esc(d.o)}</p></div>` +
        `<div class="facts">
          <div class="fact"><div class="k">🏛️ Başkent</div><div class="v">${esc(d.b)}</div></div>
          <div class="fact"><div class="k">👨‍👩‍👧 Nüfus</div><div class="v">${esc(d.n)}</div></div>
          <div class="fact"><div class="k">🗣️ Dil</div><div class="v">${esc(d.d)}</div></div>
          <div class="fact"><div class="k">💰 Para birimi</div><div class="v">${esc(d.p)}</div></div>
        </div>` +
        `<section class="card"><h2>👥 Demografik Yapı</h2><p>${esc(d.dm)}</p></section>` +
        `<section class="card"><h2>📜 Kısa Tarih</h2><p>${esc(d.t)}</p></section>` +
        go + credit
      );
    }).catch(() => showPage(topbar('#/', esc(c.name)) + '<p class="loading">İçerik yüklenemedi. Uygulamayı bir kez internete bağlıyken açman gerekebilir.</p>' + credit));
  }

  function renderCities(code) {
    const c = C[code];
    getCountry(code).then(d => {
      const items = d.s.map((s, i) => `
        <li><a class="city" href="#/ulke/${code}/sehir/${i}">
          <span class="num">${i + 1}</span>
          <div><h3>${esc(s[0])}</h3><p>${esc(s[1])}</p><span class="more">📍 ${s[2].length} yer · Keşfet ›</span></div>
        </a></li>`).join('');
      showPage(
        topbar('#/ulke/' + code, flag(code) + ' ' + esc(c.name)) +
        `<h2 class="section-title">Gezilecek Şehirler</h2><p class="lead">${esc(c.name)} gezisinde mutlaka görülmesi gereken ${d.s.length > 1 ? 'şehirler' : 'yer'}.</p>` +
        `<ul class="list">${items}</ul>` + credit
      );
    }).catch(() => renderCountry(code));
  }

  function renderCity(code, i) {
    const c = C[code];
    getCountry(code).then(d => {
      const s = d.s[i];
      if (!s) { location.hash = '#/ulke/' + code + '/sehirler'; return; }
      const items = s[2].map((p, k) => `
        <li class="place"><span class="num">${k + 1}</span><div><h3>${esc(p[0])}</h3><p>${esc(p[1])}</p></div></li>`).join('');
      showPage(
        topbar('#/ulke/' + code + '/sehirler', esc(s[0])) +
        `<h2 class="section-title">📍 ${esc(s[0])}</h2><p class="lead">${flag(code)} ${esc(c.name)} · ${esc(s[1])}</p>` +
        `<h3 style="margin:14px 0 10px">Gidilecek Yerler</h3><ul class="list">${items}</ul>` + credit
      );
    }).catch(() => renderCountry(code));
  }

  function renderList() {
    let html = topbar('#/', 'Tüm Ülkeler');
    for (const r in REGIONS) {
      const list = all.filter(c => c.region === r);
      html += `<h2 class="region">${REGIONS[r]} <span class="badge">${list.length}</span></h2><ul class="clist">` +
        list.map(c => `<li><a href="#/ulke/${c.code}"><span class="f">${flag(c.code)}</span>${esc(c.name)}</a></li>`).join('') + '</ul>';
    }
    const ex = all.filter(c => c.excluded);
    html += `<h2 class="region">🛡️ Güvenlik Nedeniyle Kapsam Dışı <span class="badge">${ex.length}</span></h2>
      <p class="note">ABD Dışişleri Bakanlığı'nın "Do not travel" (Seviye 4) listesinde ya da İngiltere Dışişleri'nin (FCDO) "ülkenin tamamına seyahat etmeyin" uyarısında bulunan ülkeler. Liste Aralık 2026 itibarıyla hazırlanmıştır.</p>
      <ul class="clist">` + ex.map(c => `<li><span><span class="f">${flag(c.code)}</span>${esc(c.name)}</span></li>`).join('') + '</ul>';
    showPage(html + credit);
  }

  page.addEventListener('click', e => {
    const b = e.target.closest('[data-back]');
    if (b) { location.hash = b.dataset.back; return; }
    const g = e.target.closest('[data-go]');
    if (g) location.hash = g.dataset.go;
  });

  function route() {
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    if (parts[0] === 'ulke' && parts[1] && C[parts[1]] && !C[parts[1]].excluded) {
      const code = parts[1];
      if (parts[2] === 'sehirler') return renderCities(code);
      if (parts[2] === 'sehir' && parts[3] != null) return renderCity(code, +parts[3]);
      return renderCountry(code);
    }
    if (parts[0] === 'liste') return renderList();
    if (parts[0] === 'ulke' && C[parts[1]] && C[parts[1]].excluded) excludedMsg(C[parts[1]]);
    // giriş
    page.hidden = true; home.hidden = false; active = true;
    selected = null;
    requestAnimationFrame(() => { resize(); needDraw = true; });
  }

  /* ---------- Ana ekrana ekle ---------- */
  let deferred = null;
  const installBtn = document.getElementById('installBtn');
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; installBtn.hidden = false; });
  installBtn.addEventListener('click', () => {
    if (!deferred) return;
    deferred.prompt();
    deferred.userChoice.finally(() => { deferred = null; installBtn.hidden = true; });
  });

  /* ---------- Başlat ---------- */
  window.addEventListener('resize', () => { if (active) resize(); });
  window.addEventListener('hashchange', route);
  resize();
  loadMap();
  route();
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  }
})();
