/* TNS Afbouw – fotobeheer voor www.tnsafbouw.nl
 * - Bezoekers: vervangen foto's + extra projectfoto's worden live getoond.
 * - Beheer: open een pagina met ?beheer erachter, log in, en wijzig/voeg foto's toe.
 */
(function () {
  'use strict';
  if (window.__tnsFotos) return;
  window.__tnsFotos = true;

  var CFG = {
    url: 'https://dajlmsyeqdwyuxddkdpk.supabase.co',
    key: 'sb_publishable_aDZWpzZeETm0xDcZaHKOXA_vTeNnSDD',
    bucket: 'site-fotos',
    functie: 'foto-tekst',
    kleur: '#1F3864',
    galerijTitel: "Foto's van ons werk"
  };

  var S = {
    pagina: paginaNaam(),
    rijen: [],
    vervang: {},       // sleutel -> rij
    onzeUrls: {},      // url -> true
    beheer: false,
    sb: null,
    token: null
  };

  /* ---------- hulpjes ---------- */
  function paginaNaam() {
    var p = location.pathname.replace(/\/+$/, '').replace(/^\/+/, '');
    return p || 'home';
  }
  function sleutel(src) {
    if (!src || /^data:/.test(src)) return '';
    var u;
    try { u = new URL(src, location.href); } catch (e) { return ''; }
    if (/imagedelivery\.net$/.test(u.hostname)) {
      var d = u.pathname.split('/').filter(Boolean); // account / id / variant
      return 'cf:' + (d[1] || u.pathname);
    }
    if (/\/_next\/image/.test(u.pathname) && u.searchParams.get('url')) return sleutel(u.searchParams.get('url'));
    return u.hostname.replace(/^www\./, '') + u.pathname;
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function el(tag, attrs, html) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (html != null) e.innerHTML = html;
    return e;
  }
  function laadScript(src) {
    return new Promise(function (ok, nok) {
      var s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = nok;
      document.head.appendChild(s);
    });
  }
  function bgUrl(e) {
    var m = (e.style.backgroundImage || '').match(/url\(["']?([^"')]+)["']?\)/);
    return m ? m[1] : '';
  }

  /* ---------- data ophalen ---------- */
  function laad() {
    var q = CFG.url + '/rest/v1/tns_site_fotos?select=*&pagina=in.' +
      encodeURIComponent('("' + S.pagina + '","*")') + '&order=volgorde.asc,gemaakt.asc';
    var h = { apikey: CFG.key };
    if (S.token) h.Authorization = 'Bearer ' + S.token;
    return fetch(q, { headers: h })
      .then(function (r) { return r.ok ? r.json() : []; })
      .catch(function () { return []; })
      .then(function (rijen) {
        S.rijen = rijen || [];
        S.vervang = {}; S.onzeUrls = {};
        // eerst '*' (alle pagina's), daarna pagina-specifiek zodat die wint
        S.rijen.filter(function (r) { return r.soort === 'vervang' && r.pagina === '*'; })
          .concat(S.rijen.filter(function (r) { return r.soort === 'vervang' && r.pagina !== '*'; }))
          .forEach(function (r) { S.vervang[r.origineel] = r; });
        S.rijen.forEach(function (r) { S.onzeUrls[r.url] = true; });
        render();
      });
  }

  /* ---------- foto's vervangen ---------- */
  function isUi(e) { return e.closest && e.closest('.tnsf-ui, .tnsf-galerij, .tnsf-kloon'); }

  function pasToe() {
    var imgs = document.querySelectorAll('img');
    for (var i = 0; i < imgs.length; i++) {
      var img = imgs[i];
      if (isUi(img)) continue;
      var src = img.getAttribute('src') || '';
      var key = S.onzeUrls[src] ? img.getAttribute('data-tnsf-orig') : sleutel(img.currentSrc || src);
      if (!key) continue;
      img.setAttribute('data-tnsf-orig', key);
      var r = S.vervang[key];
      if (r && src !== r.url) {
        img.removeAttribute('srcset'); img.removeAttribute('sizes');
        if (img.parentElement && img.parentElement.tagName === 'PICTURE') {
          var bronnen = img.parentElement.querySelectorAll('source');
          for (var j = 0; j < bronnen.length; j++) bronnen[j].parentNode.removeChild(bronnen[j]);
        }
        img.src = r.url;
      }
      if (r && r.alt && img.alt !== r.alt) img.alt = r.alt;
    }
    var bgs = document.querySelectorAll('[style*="background-image"]');
    for (var b = 0; b < bgs.length; b++) {
      var e = bgs[b];
      if (isUi(e)) continue;
      var u = bgUrl(e); if (!u) continue;
      var k = S.onzeUrls[u] ? e.getAttribute('data-tnsf-orig') : sleutel(u);
      if (!k) continue;
      e.setAttribute('data-tnsf-orig', k);
      var rb = S.vervang[k];
      if (rb && u !== rb.url) e.style.backgroundImage = 'url("' + rb.url + '")';
    }
  }

  /* ---------- voor & na schuifje ---------- */
  function voorNa(img, urlVoor) {
    if (!img || !urlVoor) return;
    var p = img.parentElement;
    if (p && p.classList.contains('tnsf-vn')) {
      var bestaand = p.querySelector('img.tnsf-voor');
      if (bestaand && bestaand.getAttribute('src') === urlVoor) return;
      p.parentNode.insertBefore(img, p); p.remove();
    }
    var w = document.createElement('span');
    w.className = 'tnsf-vn';
    img.parentNode.insertBefore(w, img);
    w.appendChild(img);
    var v = document.createElement('img');
    v.className = (img.className || '').replace(/\btnsf-staand\b/g, '') + ' tnsf-voor';
    v.src = urlVoor; v.alt = 'Voor: ' + (img.alt || ''); v.loading = 'lazy';
    v.setAttribute('draggable', 'false'); img.setAttribute('draggable', 'false');
    markeerStaand(v);
    w.appendChild(v);
    w.insertAdjacentHTML('beforeend',
      '<span class="tnsf-lbl tnsf-lv">Voor</span><span class="tnsf-lbl tnsf-ln">Na</span>' +
      '<span class="tnsf-lijn"><span class="tnsf-bol">↔</span></span>' +
      '<input class="tnsf-schuif" type="range" min="0" max="100" value="50" aria-label="Schuif tussen voor en na">');
    var r = w.querySelector('.tnsf-schuif'), lijn = w.querySelector('.tnsf-lijn');
    function zet() { var x = r.value; v.style.clipPath = 'inset(0 ' + (100 - x) + '% 0 0)'; lijn.style.left = x + '%'; }
    r.addEventListener('input', zet); zet();
  }

  /* ---------- galerij ---------- */
  // Staande foto's (bv. een voordeur) helemaal tonen in plaats van bijsnijden
  function markeerStaand(img) {
    function c() { if (img.naturalHeight > img.naturalWidth * 1.05) img.classList.add('tnsf-staand'); }
    if (img.complete && img.naturalWidth) c(); else img.addEventListener('load', c, { once: true });
  }
  function galerijRijen() {
    return S.rijen.filter(function (r) { return r.soort === 'galerij' && r.pagina === S.pagina; });
  }

  function stijl() {
    if (document.getElementById('tnsf-stijl')) return;
    var c = CFG.kleur;
    var css =
      '.tnsf-galerij{max-width:1200px;margin:0 auto;padding:56px 20px;box-sizing:border-box}' +
      '.tnsf-galerij.tnsf-in-blok{max-width:none;padding:22px 0 0;width:100%}' +
      '.tnsf-galerij h2{font-size:clamp(26px,3vw,36px);margin:0 0 28px;text-align:center;color:' + c + '}' +
      '.tnsf-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:22px}' +
      '.tnsf-kaart{background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 6px 24px rgba(0,0,0,.08);position:relative}' +
      '.tnsf-kaart img{width:100%;aspect-ratio:4/3;object-fit:cover;display:block;cursor:zoom-in}' +
      '.tnsf-kaart .tnsf-vn{height:auto!important;aspect-ratio:4/3}' +
      '.tnsf-kaart .tnsf-vn>img{width:100%;height:100%!important;aspect-ratio:auto;object-fit:cover}' +
      '.tnsf-kaart .tnsf-tk{padding:16px 18px 20px}' +
      '.tnsf-kaart h3{margin:0 0 6px;font-size:18px;color:' + c + '}' +
      '.tnsf-kaart p{margin:0;font-size:15px;line-height:1.55;color:#444}' +
      '.tnsf-leeg{border:2px dashed #b8c2d6;border-radius:14px;padding:30px;text-align:center;color:#556}' +
      '.tnsf-knop{font:600 14px/1 system-ui,-apple-system,sans-serif;background:' + c + ';color:#fff!important;border:0;border-radius:8px;padding:10px 14px;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}' +
      '.tnsf-knop.wit{background:#fff;color:' + c + '!important}' +
      '.tnsf-knop.rood{background:#c0392b}' +
      '.tnsf-kloon .tnsf-tools{z-index:5}' +
      'img.tnsf-staand{object-fit:contain!important;background:#eef1f5}' +
      '.tnsf-vn{position:relative;display:block;width:100%;height:100%;overflow:hidden;border-radius:inherit;line-height:0}' +
      '.tnsf-vn>img{display:block}' +
      '.tnsf-vn img.tnsf-voor{position:absolute!important;inset:0!important;width:100%!important;height:100%!important;margin:0!important}' +
      '.tnsf-lijn{position:absolute;top:0;bottom:0;width:3px;margin-left:-1.5px;background:#fff;box-shadow:0 0 6px rgba(0,0,0,.4);pointer-events:none;z-index:2}' +
      '.tnsf-bol{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:38px;height:38px;border-radius:50%;background:#fff;color:' + c + ';font:700 18px/38px system-ui,sans-serif;text-align:center;box-shadow:0 2px 10px rgba(0,0,0,.35)}' +
      '.tnsf-lbl{position:absolute;top:10px;z-index:2;background:rgba(15,25,45,.75);color:#fff;font:700 12px/1 system-ui,sans-serif;letter-spacing:.04em;text-transform:uppercase;padding:6px 9px;border-radius:6px;pointer-events:none}' +
      '.tnsf-lv{left:10px}.tnsf-ln{right:10px}' +
      '.tnsf-schuif{position:absolute;inset:0;width:100%;height:100%;margin:0;opacity:0;cursor:ew-resize;z-index:3;-webkit-appearance:none;appearance:none;touch-action:pan-y}' +
      '.tnsf-tools{position:absolute;top:8px;right:8px;display:flex;gap:6px}' +
      '.tnsf-tools .tnsf-knop{padding:7px 9px}' +
      '#tnsf-laag{position:absolute;top:0;left:0;width:0;height:0;z-index:2147483000}' +
      '#tnsf-laag .tnsf-knop{position:absolute;white-space:nowrap}' +
      '.tnsf-markeer{outline:3px dashed #f5a623!important;outline-offset:-3px}' +
      '#tnsf-balk{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483001;display:flex;gap:8px;align-items:center;background:' + c + ';color:#fff;padding:10px 12px;border-radius:12px;font:600 14px system-ui,sans-serif;box-shadow:0 8px 30px rgba(0,0,0,.35);max-width:95vw;flex-wrap:wrap;justify-content:center}' +
      '#tnsf-lb{position:fixed;inset:0;background:rgba(0,0,0,.88);z-index:2147483002;display:flex;align-items:center;justify-content:center;cursor:zoom-out}' +
      '#tnsf-lb img{max-width:94vw;max-height:90vh;border-radius:8px}';
    var s = el('style', { id: 'tnsf-stijl' }, css);
    document.head.appendChild(s);
  }

  /* Zoek het fotoraster op de pagina (bv. "Bekijk onze projecten"):
     het element met de meeste kinderen die elk een echte foto bevatten. */
  var SKIPALT = /logo|leverancier|partner/i;
  function echteFoto(im) {
    if (im.closest('header, footer, nav, .tnsf-ui, .tnsf-galerij, .tnsf-kloon')) return false;
    if (SKIPALT.test(im.alt || '')) return false;
    var r = im.getBoundingClientRect();
    return !(r.width && r.width < 120);
  }
  function fotoRaster() {
    var best = null, max = 1;
    var alle = document.querySelectorAll('main *, body > div *');
    for (var i = 0; i < alle.length; i++) {
      var e = alle[i];
      if (e.children.length < 2 || e.closest('header, footer, nav, .tnsf-ui, .tnsf-galerij')) continue;
      var n = 0;
      for (var j = 0; j < e.children.length; j++) {
        var k = e.children[j];
        if (k.classList.contains('tnsf-kloon')) continue;
        var im = k.tagName === 'IMG' ? k : k.querySelector('img');
        if (im && echteFoto(im)) n++;
      }
      if (n > max) { max = n; best = e; }
    }
    return best;
  }
  function tekstVelden(e) {
    var uit = [], w = document.createTreeWalker(e, NodeFilter.SHOW_ELEMENT);
    while (w.nextNode()) {
      var n = w.currentNode;
      if (!n.children.length && (n.textContent || '').trim()) uit.push(n);
    }
    return uit;
  }
  function kaartTools(r, i, n) {
    return '<div class="tnsf-tools">' +
      (i > 0 ? '<button class="tnsf-knop wit" data-a="op" data-id="' + r.id + '" title="Naar voren">←</button>' : '') +
      (i < n - 1 ? '<button class="tnsf-knop wit" data-a="neer" data-id="' + r.id + '" title="Naar achteren">→</button>' : '') +
      '<button class="tnsf-knop" data-a="bewerk" data-id="' + r.id + '">✏️ Tekst</button>' +
      '<button class="tnsf-knop rood" data-a="weg" data-id="' + r.id + '" title="Verwijderen">🗑</button></div>';
  }
  // Nieuwe foto's als kopie van je eigen projectkaart in hetzelfde raster
  function inRaster(rijen) {
    var raster = document.querySelector('[data-tnsf-raster]') || fotoRaster();
    if (!raster) return false;
    var sig = S.beheer + '|' + rijen.map(function (r) { return r.id + r.url + (r.url_voor || '') + r.titel + r.tekst + r.volgorde; }).join(',');
    var oude = raster.querySelectorAll(':scope > .tnsf-kloon');
    if (raster.getAttribute('data-tnsf-sig') === sig && oude.length === rijen.length) return true;
    var mal = null;
    for (var j = 0; j < raster.children.length; j++) {
      var k = raster.children[j];
      if (!k.classList.contains('tnsf-kloon') && (k.tagName === 'IMG' || k.querySelector('img'))) { mal = k; break; }
    }
    if (!mal) return false;
    raster.setAttribute('data-tnsf-raster', '1');
    raster.setAttribute('data-tnsf-sig', sig);
    for (var o = 0; o < oude.length; o++) oude[o].remove();
    rijen.forEach(function (r, i) {
      var c = mal.cloneNode(true);
      c.classList.add('tnsf-kloon');
      c.setAttribute('data-tnsf-id', r.id);
      c.removeAttribute('id');
      var im = c.tagName === 'IMG' ? c : c.querySelector('img');
      im.removeAttribute('srcset'); im.removeAttribute('sizes'); im.removeAttribute('data-tnsf-orig');
      im.removeAttribute('loading');
      var pic = im.parentElement;
      if (pic && pic.tagName === 'PICTURE') pic.querySelectorAll('source').forEach(function (x) { x.remove(); });
      im.src = r.url; im.alt = r.alt || r.titel || '';
      markeerStaand(im);
      im.setAttribute('data-a', 'groot'); im.style.cursor = 'zoom-in';
      var velden = tekstVelden(c);
      if (velden[0]) velden[0].textContent = r.titel || '';
      if (velden[1]) velden[1].textContent = r.tekst || '';
      for (var v = 2; v < velden.length; v++) velden[v].textContent = '';
      c.querySelectorAll('a[href]').forEach(function (a) { a.removeAttribute('href'); });
      if (c.tagName === 'A') c.removeAttribute('href');
      if (S.beheer) {
        if (getComputedStyle(c).position === 'static') c.style.position = 'relative';
        c.insertAdjacentHTML('beforeend', kaartTools(r, i, rijen.length));
      }
      raster.appendChild(c);
      if (r.url_voor) voorNa(im, r.url_voor);
    });
    return true;
  }

  function zorgGalerij() {
    var rijen = galerijRijen();
    var vak = document.querySelector('.tnsf-galerij');
    if (inRaster(rijen)) {
      if (vak && !vak.hasAttribute('data-tns-galerij')) vak.remove();
      return;
    }
    if (!rijen.length && !S.beheer) { if (vak && !vak.hasAttribute('data-tns-galerij')) vak.remove(); return; }
    if (!vak) {
      vak = document.querySelector('[data-tns-galerij]');
      if (vak) vak.classList.add('tnsf-galerij');
      else {
        vak = el('section', { 'class': 'tnsf-galerij', 'aria-label': CFG.galerijTitel });
        var voet = document.querySelector('footer');
        if (voet && voet.parentNode) voet.parentNode.insertBefore(vak, voet);
        else document.body.appendChild(vak);
      }
    }
    var sig = S.beheer + '|' + rijen.map(function (r) { return r.id + r.url + (r.url_voor || '') + r.titel + r.tekst + r.volgorde; }).join(',');
    if (vak.getAttribute('data-sig') === sig) return;
    vak.setAttribute('data-sig', sig);
    var inBlok = vak.classList.contains('tnsf-in-blok');
    var h = inBlok ? '' : '<h2>' + esc(CFG.galerijTitel) + '</h2>';
    if (S.beheer) h += '<div style="text-align:center;margin:' + (inBlok ? '0 0 16px' : '-10px 0 22px') + '"><button class="tnsf-knop" data-a="nieuw">＋ Foto\'s toevoegen aan deze pagina</button> <button class="tnsf-knop" data-a="vn">↔ Voor & na toevoegen</button></div>';
    if (!rijen.length) h += '<div class="tnsf-leeg">Nog geen foto\'s op deze pagina. Alleen jij ziet dit vak (beheer staat aan).</div>';
    h += '<div class="tnsf-grid">';
    rijen.forEach(function (r, i) {
      h += '<figure class="tnsf-kaart" style="margin:0">' +
        '<img src="' + esc(r.url) + '" alt="' + esc(r.alt || r.titel) + '" loading="lazy" data-a="groot" data-rij="' + r.id + '">' +
        (S.beheer ? '<div class="tnsf-tools">' +
          (i > 0 ? '<button class="tnsf-knop wit" data-a="op" data-id="' + r.id + '" title="Naar voren">↑</button>' : '') +
          (i < rijen.length - 1 ? '<button class="tnsf-knop wit" data-a="neer" data-id="' + r.id + '" title="Naar achteren">↓</button>' : '') +
          '<button class="tnsf-knop" data-a="bewerk" data-id="' + r.id + '">✏️ Tekst</button>' +
          '<button class="tnsf-knop rood" data-a="weg" data-id="' + r.id + '" title="Verwijderen">🗑</button></div>' : '') +
        ((r.titel || r.tekst) ? '<figcaption class="tnsf-tk">' + (r.titel ? '<h3>' + esc(r.titel) + '</h3>' : '') +
          (r.tekst ? '<p>' + esc(r.tekst) + '</p>' : '') + '</figcaption>' : '') +
        '</figure>';
    });
    vak.innerHTML = h + '</div>';
    vak.querySelectorAll('.tnsf-kaart img').forEach(markeerStaand);
    rijen.forEach(function (r) { if (r.url_voor) voorNa(vak.querySelector('img[data-rij="' + r.id + '"]'), r.url_voor); });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('.tnsf-galerij [data-a], .tnsf-kloon [data-a]');
    if (!t) return;
    var a = t.getAttribute('data-a'), id = t.getAttribute('data-id');
    var r = S.rijen.filter(function (x) { return x.id === id; })[0];
    if (a === 'groot') {
      var lb = el('div', { id: 'tnsf-lb', 'class': 'tnsf-ui' });
      lb.appendChild(el('img', { src: t.src, alt: t.alt }));
      lb.onclick = function () { lb.remove(); };
      document.body.appendChild(lb);
      return;
    }
    if (!S.beheer) return;
    e.preventDefault();
    if (a === 'nieuw') modalNieuw();
    else if (a === 'vn') modalVoorNa();
    else if (a === 'bewerk' && r) modalBewerk(r);
    else if (a === 'weg' && r) verwijder(r);
    else if ((a === 'op' || a === 'neer') && r) verplaats(r, a === 'op' ? -1 : 1);
  });

  /* ---------- render ---------- */
  var bezig = false;
  function render() {
    if (bezig) return;
    bezig = true;
    try {
      stijl(); pasToe(); zorgGalerij();
      if (S.beheer) tekenKnoppen();
    } finally { bezig = false; }
  }
  var wacht;
  function later() { clearTimeout(wacht); wacht = setTimeout(render, 120); }

  var UI = '.tnsf-ui, .tnsf-galerij, .tnsf-kloon, #tnsf-laag, #tnsf-balk, #tnsf-stijl';
  function vanOns(n) { return n.nodeType !== 1 ? n.nodeType === 3 && n.parentNode && n.parentNode.closest && n.parentNode.closest(UI) : (n.matches(UI) || n.closest(UI)); }
  new MutationObserver(function (lijst) {
    for (var i = 0; i < lijst.length; i++) {
      var m = lijst[i];
      if (m.target.closest && m.target.closest(UI)) continue;
      if (m.type === 'childList') {
        var alles = Array.prototype.slice.call(m.addedNodes).concat(Array.prototype.slice.call(m.removedNodes));
        if (alles.length && alles.every(function (n) { return vanOns(n) || n.nodeType === 3 && !n.textContent.trim(); })) continue;
      }
      later(); return;
    }
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src', 'srcset', 'style'] });

  // pagina-wissel zonder herladen (Landingsite kan dat doen)
  setInterval(function () {
    var p = paginaNaam();
    if (p !== S.pagina) {
      S.pagina = p;
      var oud = document.querySelector('.tnsf-galerij:not([data-tns-galerij])');
      if (oud) oud.remove();
      document.querySelectorAll('.tnsf-kloon').forEach(function (x) { x.remove(); });
      var ra = document.querySelector('[data-tnsf-raster]');
      if (ra) { ra.removeAttribute('data-tnsf-raster'); ra.removeAttribute('data-tnsf-sig'); }
      oud = document.querySelector('.tnsf-galerij:not([data-tns-galerij])');
      if (oud) oud.remove();
      laad();
    }
  }, 600);

  /* =================== BEHEER =================== */
  function beheerGevraagd() {
    if (/[?&#]beheer\b/.test(location.search + location.hash)) {
      try { localStorage.setItem('tnsf-beheer', '1'); } catch (e) {}
      return true;
    }
    try { return localStorage.getItem('tnsf-beheer') === '1'; } catch (e) { return false; }
  }

  function startBeheer() {
    laadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2').then(function () {
      S.sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { storageKey: 'tnsf-auth', persistSession: true } });
      return S.sb.auth.getSession();
    }).then(function (res) {
      var ses = res.data && res.data.session;
      if (ses) return naInloggen(ses);
      modalLogin();
    }).catch(function () { alert('Fotobeheer kon niet laden. Controleer je internet.'); });
  }

  function naInloggen(ses) {
    S.token = ses.access_token;
    return S.sb.rpc('tns_is_beheerder').then(function (r) {
      if (!r.data) {
        alert('Dit account mag geen foto\'s beheren. Gebruik info@tnsafbouw.nl.');
        return S.sb.auth.signOut().then(modalLogin);
      }
      S.beheer = true;
      S.sb.auth.onAuthStateChange(function (_e, s) { if (s) S.token = s.access_token; });
      balk();
      laad();
      window.addEventListener('scroll', plaatsKnoppen, { passive: true });
      window.addEventListener('resize', plaatsKnoppen);
    });
  }

  function balk() {
    var b = document.getElementById('tnsf-balk');
    if (!b) { b = el('div', { id: 'tnsf-balk', 'class': 'tnsf-ui' }); document.body.appendChild(b); }
    b.innerHTML = '<span>📷 Fotobeheer · pagina: <b>' + esc(S.pagina) + '</b></span>' +
      '<button class="tnsf-knop wit" data-b="nieuw">＋ Foto\'s toevoegen</button>' +
      '<button class="tnsf-knop wit" data-b="vn">↔ Voor & na</button>' +
      '<button class="tnsf-knop wit" data-b="stop">Stop beheer</button>' +
      '<button class="tnsf-knop wit" data-b="uit">Uitloggen</button>';
    b.onclick = function (e) {
      var a = e.target.getAttribute('data-b');
      if (a === 'nieuw') modalNieuw();
      if (a === 'vn') modalVoorNa();
      if (a === 'stop' || a === 'uit') {
        try { localStorage.removeItem('tnsf-beheer'); } catch (x) {}
        var p = a === 'uit' ? S.sb.auth.signOut() : Promise.resolve();
        p.then(function () { location.href = location.pathname; });
      }
    };
  }

  /* knoppen "Wijzig foto" over elke foto van Landingsite */
  var doelen = [];
  function tekenKnoppen() {
    var laag = document.getElementById('tnsf-laag');
    if (!laag) { laag = el('div', { id: 'tnsf-laag', 'class': 'tnsf-ui' }); document.body.appendChild(laag); }
    var b = document.getElementById('tnsf-balk');
    if (b) b.querySelector('b').textContent = S.pagina;
    doelen = [];
    var kandidaten = Array.prototype.slice.call(document.querySelectorAll('img[data-tnsf-orig], [style*="background-image"][data-tnsf-orig]'));
    kandidaten.forEach(function (e) {
      if (isUi(e)) return;
      var r = e.getBoundingClientRect();
      if (r.width < 50 || r.height < 30) return;
      doelen.push(e);
    });
    laag.innerHTML = '';
    doelen.forEach(function (e, i) {
      var k = el('button', { 'class': 'tnsf-knop', 'data-i': i }, S.vervang[e.getAttribute('data-tnsf-orig')] ? '📷 Gewijzigd · aanpassen' : '📷 Wijzig foto');
      k.onmouseenter = function () { e.classList.add('tnsf-markeer'); };
      k.onmouseleave = function () { e.classList.remove('tnsf-markeer'); };
      k.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); modalVervang(e); };
      laag.appendChild(k);
    });
    plaatsKnoppen();
  }
  var raf;
  function plaatsKnoppen() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(function () {
      var laag = document.getElementById('tnsf-laag'); if (!laag) return;
      var ks = laag.children;
      for (var i = 0; i < ks.length; i++) {
        var e = doelen[i]; if (!e) continue;
        var r = e.getBoundingClientRect();
        var zichtbaar = r.width > 0 && r.height > 0;
        ks[i].style.display = zichtbaar ? '' : 'none';
        ks[i].style.top = (r.top + window.scrollY + 8) + 'px';
        ks[i].style.left = (r.left + window.scrollX + 8) + 'px';
      }
    });
  }

  /* ---------- modal (in shadow DOM, zodat de websijt-stijl niet stoort) ---------- */
  function modal(html, bind) {
    var host = el('div', { 'class': 'tnsf-ui' });
    host.style.cssText = 'position:fixed;inset:0;z-index:2147483003';
    var root = host.attachShadow({ mode: 'open' });
    var c = CFG.kleur;
    root.innerHTML = '<style>' +
      '*{box-sizing:border-box;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif}' +
      '.bg{position:fixed;inset:0;background:rgba(10,20,40,.6);display:flex;align-items:flex-start;justify-content:center;overflow:auto;padding:24px 12px}' +
      '.m{background:#fff;border-radius:16px;width:100%;max-width:560px;padding:22px;box-shadow:0 20px 60px rgba(0,0,0,.35);color:#222}' +
      'h2{margin:0 0 14px;color:' + c + ';font-size:20px}' +
      'label{display:block;font-weight:600;font-size:14px;margin:14px 0 6px}' +
      'input[type=text],input[type=email],input[type=password],textarea{width:100%;padding:11px 12px;border:1px solid #c8cfdc;border-radius:9px;font-size:16px}' +
      'textarea{min-height:90px;resize:vertical}' +
      '.k{font-weight:600;font-size:15px;border:0;border-radius:9px;padding:12px 16px;cursor:pointer;background:' + c + ';color:#fff}' +
      '.k.w{background:#eef1f7;color:' + c + '}.k.r{background:#c0392b}' +
      '.k:disabled{opacity:.5;cursor:wait}' +
      '.rij{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}' +
      '.voorb{display:flex;gap:10px;align-items:center;margin:8px 0}.voorb img{width:46%;max-height:200px;object-fit:cover;border-radius:10px;background:#eee}' +
      '.klein{font-size:13px;color:#667}.fout{color:#c0392b;font-size:14px;margin-top:8px}' +
      '.drop{border:2px dashed #b8c2d6;border-radius:12px;padding:22px;text-align:center;cursor:pointer;color:#556;background:#f7f9fc}' +
      '.lijst div{font-size:14px;padding:4px 0}' +
      '</style><div class="bg"><div class="m">' + html + '</div></div>';
    document.body.appendChild(host);
    var api = {
      $: function (s) { return root.querySelector(s); },
      dicht: function () { host.remove(); },
      root: root
    };
    root.querySelector('.bg').addEventListener('mousedown', function (e) { if (e.target.classList.contains('bg') && !api.vast) api.dicht(); });
    bind(api);
    return api;
  }

  function modalLogin() {
    modal('<h2>📷 Fotobeheer TNS Afbouw</h2>' +
      '<p class="klein">Log in met je TNS-account (info@tnsafbouw.nl).</p>' +
      '<label>E-mail</label><input type="email" id="e" autocomplete="username">' +
      '<label>Wachtwoord</label><input type="password" id="w" autocomplete="current-password">' +
      '<div class="fout" id="f"></div>' +
      '<div class="rij"><button class="k" id="ok">Inloggen</button><button class="k w" id="nee">Annuleren</button></div>',
      function (m) {
        m.$('#nee').onclick = function () { try { localStorage.removeItem('tnsf-beheer'); } catch (e) {} m.dicht(); };
        function go() {
          m.$('#ok').disabled = true; m.$('#f').textContent = '';
          S.sb.auth.signInWithPassword({ email: m.$('#e').value.trim(), password: m.$('#w').value }).then(function (r) {
            m.$('#ok').disabled = false;
            if (r.error) { m.$('#f').textContent = 'Inloggen mislukt: ' + r.error.message; return; }
            m.dicht(); naInloggen(r.data.session);
          });
        }
        m.$('#ok').onclick = go;
        m.$('#w').onkeydown = function (e) { if (e.key === 'Enter') go(); };
        setTimeout(function () { m.$('#e').focus(); }, 50);
      });
  }

  /* ---------- foto's verwerken ---------- */
  function beeld(blob) {
    return new Promise(function (ok, nok) {
      var u = URL.createObjectURL(blob), i = new Image();
      i.onload = function () { ok(i); };
      i.onerror = nok;
      i.src = u;
    });
  }
  function naarBeeld(file) {
    return beeld(file).catch(function () {
      // HEIC (iPhone) op computers die het niet kunnen lezen
      return laadScript('https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js')
        .then(function () { return window.heic2any({ blob: file, toType: 'image/jpeg', quality: 0.9 }); })
        .then(function (b) { return beeld(Array.isArray(b) ? b[0] : b); });
    });
  }
  function verklein(img, max, type, q, ratio) {
    // ratio (breedte/hoogte): foto midden-bijsnijden zodat hij precies in het vak past
    var sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
    if (ratio && ratio > 0) {
      if (sw / sh > ratio) { var nw = sh * ratio; sx = (sw - nw) / 2; sw = nw; }
      else { var nh = sw / ratio; sy = (sh - nh) / 2; sh = nh; }
    }
    var s = Math.min(1, max / Math.max(sw, sh));
    var c = document.createElement('canvas');
    c.width = Math.round(sw * s); c.height = Math.round(sh * s);
    var x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    return new Promise(function (ok) { c.toBlob(ok, type, q); });
  }
  function maakFoto(file, ratio) {
    return naarBeeld(file).then(function (img) {
      return Promise.all([
        verklein(img, 1800, 'image/webp', 0.82, ratio).then(function (b) {
          return (b && b.type === 'image/webp') ? b : verklein(img, 1800, 'image/jpeg', 0.85, ratio);
        }),
        verklein(img, 1024, 'image/jpeg', 0.8, ratio)
      ]);
    }).then(function (r) { return { groot: r[0], ai: r[1] }; });
  }
  function base64(blob) {
    return new Promise(function (ok) {
      var f = new FileReader();
      f.onload = function () { ok(String(f.result).split(',')[1]); };
      f.readAsDataURL(blob);
    });
  }
  function aiTekst(aiBlob, notitie, soort) {
    return base64(aiBlob).then(function (b64) {
      var ctl = window.AbortController ? new AbortController() : null;
      if (ctl) setTimeout(function () { ctl.abort(); }, 60000);
      return fetch(CFG.url + '/functions/v1/' + CFG.functie, {
        signal: ctl ? ctl.signal : undefined,
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + S.token },
        body: JSON.stringify({ image: b64, mime: 'image/jpeg', notitie: notitie || '', pagina: S.pagina, soort: soort })
      });
    }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.error) throw new Error(d.error);
      return d;
    });
  }
  function aiVanUrl(url, notitie, soort) {
    return fetch(url).then(function (r) { return r.blob(); })
      .then(beeld).then(function (img) { return verklein(img, 1024, 'image/jpeg', 0.8); })
      .then(function (b) { return aiTekst(b, notitie, soort); });
  }
  function upload(blob) {
    var ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
    var pad = S.pagina.replace(/[^a-z0-9-]/gi, '_') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.' + ext;
    return S.sb.storage.from(CFG.bucket).upload(pad, blob, { contentType: blob.type, cacheControl: '31536000' })
      .then(function (r) {
        if (r.error) throw r.error;
        return { pad: pad, url: S.sb.storage.from(CFG.bucket).getPublicUrl(pad).data.publicUrl };
      });
  }
  function weggooienBestand(pad) {
    if (pad) return S.sb.storage.from(CFG.bucket).remove([pad]).catch(function () {});
    return Promise.resolve();
  }
  function fout(r) { if (r && r.error) throw r.error; return r; }

  /* ---------- 1. bestaande foto vervangen ---------- */
  function modalVervang(doel) {
    var key = doel.getAttribute('data-tnsf-orig');
    var bestaand = S.vervang[key];
    var huidig = doel.tagName === 'IMG' ? (doel.currentSrc || doel.src) : bgUrl(doel);
    var nieuw = null, laatste = null;
    var vr = doel.getBoundingClientRect();
    var vakRatio = (vr.width > 0 && vr.height > 0) ? vr.width / vr.height : 0;
    modal('<h2>📷 Foto wijzigen</h2>' +
      '<div class="voorb"><img id="oud" src="' + esc(huidig) + '"><span>→</span><img id="nw" style="display:none"></div>' +
      '<div class="drop" id="kies">Tik hier om een nieuwe foto te kiezen<br><span class="klein">(of sleep hem hierheen)</span></div>' +
      '<input type="file" id="bestand" accept="image/*,.heic,.heif" hidden>' +
      (vakRatio ? '<label style="font-weight:400"><input type="checkbox" id="pas" checked> Automatisch passend maken voor dit vak (bijsnijden vanuit het midden)</label>' : '') +
      '<label>Paar woorden over de foto (mag leeg)</label><input type="text" id="not" placeholder="bv. badkamer Oss, tegels 60x60, inloopdouche" value="' + esc(bestaand && bestaand.notitie) + '">' +
      '<div class="rij" style="margin-top:8px"><button class="k w" id="ai">✨ Beschrijving maken</button></div>' +
      '<label>Beschrijving voor Google (alt-tekst)</label><textarea id="alt">' + esc((bestaand && bestaand.alt) || doel.getAttribute('alt') || '') + '</textarea>' +
      '<label style="font-weight:400"><input type="checkbox" id="overal"' + (bestaand && bestaand.pagina === '*' ? ' checked' : '') + '> Deze foto op <b>alle pagina\'s</b> vervangen (bv. logo)</label>' +
      '<div class="fout" id="f"></div>' +
      '<div class="rij"><button class="k" id="ok">Opslaan</button><button class="k w" id="nee">Annuleren</button>' +
      (bestaand ? '<button class="k r" id="terug">Originele foto terugzetten</button>' : '') + '</div>',
      function (m) {
        var inp = m.$('#bestand');
        m.$('#kies').onclick = function () { inp.click(); };
        m.$('#kies').ondragover = function (e) { e.preventDefault(); };
        m.$('#kies').ondrop = function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) kies(e.dataTransfer.files[0]); };
        inp.onchange = function () { if (inp.files[0]) kies(inp.files[0]); };
        if (m.$('#pas')) m.$('#pas').onchange = function () { if (laatste) kies(laatste, true); };
        function kies(file, zonderAi) {
          laatste = file;
          m.$('#kies').textContent = 'Foto verwerken…'; m.$('#f').textContent = '';
          var ratio = (m.$('#pas') && m.$('#pas').checked) ? vakRatio : 0;
          maakFoto(file, ratio).then(function (f) {
            nieuw = f;
            var i = m.$('#nw'); i.src = URL.createObjectURL(f.groot); i.style.display = '';
            m.$('#kies').textContent = 'Andere foto kiezen';
            if (!zonderAi) maakAi();
          }).catch(function () { m.$('#f').textContent = 'Deze foto kan niet gelezen worden. Probeer een JPG of PNG.'; m.$('#kies').textContent = 'Opnieuw kiezen'; });
        }
        function maakAi() {
          var knop = m.$('#ai'); knop.disabled = true; knop.textContent = '✨ AI kijkt naar de foto…';
          var p = nieuw ? aiTekst(nieuw.ai, m.$('#not').value, 'vervang') : aiVanUrl(huidig, m.$('#not').value, 'vervang');
          p.then(function (d) { if (d.alt) m.$('#alt').value = d.alt; })
            .catch(function (e) { m.$('#f').textContent = 'AI-tekst lukt niet: ' + e.message; })
            .then(function () { knop.disabled = false; knop.textContent = '✨ Beschrijving opnieuw maken'; });
        }
        m.$('#ai').onclick = maakAi;
        m.$('#nee').onclick = m.dicht;
        if (m.$('#terug')) m.$('#terug').onclick = function () {
          if (!confirm('Originele foto terugzetten?')) return;
          S.sb.from('tns_site_fotos').delete().eq('id', bestaand.id).then(fout)
            .then(function () { return weggooienBestand(bestaand.pad); })
            .then(function () { location.reload(); })
            .catch(function (e) { m.$('#f').textContent = 'Mislukt: ' + e.message; });
        };
        m.$('#ok').onclick = function () {
          if (!nieuw && !bestaand) { m.$('#f').textContent = 'Kies eerst een nieuwe foto.'; return; }
          var knop = m.$('#ok'); knop.disabled = true; knop.textContent = 'Opslaan…'; m.vast = true;
          var pagina = m.$('#overal').checked ? '*' : S.pagina;
          var p = nieuw ? upload(nieuw.groot) : Promise.resolve(null);
          p.then(function (up) {
            var rij = { pagina: pagina, soort: 'vervang', origineel: key, alt: m.$('#alt').value.trim(), notitie: m.$('#not').value.trim(), gewijzigd: new Date().toISOString() };
            if (up) { rij.url = up.url; rij.pad = up.pad; }
            if (bestaand) {
              return S.sb.from('tns_site_fotos').update(rij).eq('id', bestaand.id).then(fout)
                .then(function () { if (up) return weggooienBestand(bestaand.pad); });
            }
            return S.sb.from('tns_site_fotos').insert(rij).then(fout);
          }).then(function () { m.dicht(); return laad(); })
            .catch(function (e) { m.vast = false; knop.disabled = false; knop.textContent = 'Opslaan'; m.$('#f').textContent = 'Opslaan mislukt: ' + e.message; });
        };
      });
  }

  /* ---------- 2. nieuwe projectfoto's toevoegen ---------- */
  function modalNieuw() {
    modal('<h2>＋ Foto\'s toevoegen</h2>' +
      '<p class="klein">Pagina: <b>' + esc(S.pagina) + '</b>. De foto\'s komen onderaan deze pagina in het blok "' + esc(CFG.galerijTitel) + '".</p>' +
      '<div class="drop" id="kies">Tik hier om foto\'s te kiezen (meerdere mag)<br><span class="klein">of sleep ze hierheen</span></div>' +
      '<input type="file" id="bestand" accept="image/*,.heic,.heif" multiple hidden>' +
      '<div class="lijst" id="lijst"></div>' +
      '<label>Paar woorden over deze klus (mag leeg)</label>' +
      '<textarea id="not" placeholder="bv. Badkamer gerenoveerd in Uden, wanden gestuct, tegels 60x120, inloopdouche"></textarea>' +
      '<p class="klein">AI kijkt naar elke foto en schrijft zelf een titel en beschrijving. Je woorden worden gebruikt voor dingen die je niet op de foto ziet (plaats, materiaal). Daarna kun je alles nog aanpassen met ✏️.</p>' +
      '<label style="font-weight:400"><input type="checkbox" id="metai" checked> Tekst laten maken door AI</label>' +
      '<div class="fout" id="f"></div>' +
      '<div class="rij"><button class="k" id="ok" disabled>Uploaden</button><button class="k w" id="nee">Annuleren</button></div>',
      function (m) {
        var files = [];
        var inp = m.$('#bestand');
        function zet(l) {
          files = Array.prototype.slice.call(l);
          m.$('#lijst').innerHTML = files.map(function (f, i) { return '<div id="r' + i + '">⏳ ' + esc(f.name) + '</div>'; }).join('');
          m.$('#ok').disabled = !files.length;
          m.$('#ok').textContent = 'Uploaden (' + files.length + ')';
        }
        m.$('#kies').onclick = function () { inp.click(); };
        m.$('#kies').ondragover = function (e) { e.preventDefault(); };
        m.$('#kies').ondrop = function (e) { e.preventDefault(); zet(e.dataTransfer.files); };
        inp.onchange = function () { zet(inp.files); };
        m.$('#nee').onclick = m.dicht;
        m.$('#ok').onclick = function () {
          var knop = m.$('#ok'); knop.disabled = true; m.vast = true; m.$('#nee').disabled = true;
          var notitie = m.$('#not').value.trim(), metAi = m.$('#metai').checked;
          var start = galerijRijen().reduce(function (a, r) { return Math.max(a, r.volgorde || 0); }, 0);
          var fouten = 0, zonderTekst = 0;
          var keten = Promise.resolve();
          files.forEach(function (file, i) {
            keten = keten.then(function () {
              var regel = m.$('#r' + i);
              regel.textContent = '⏳ ' + file.name + ' – verkleinen…';
              return maakFoto(file).then(function (f) {
                regel.textContent = '⏳ ' + file.name + ' – uploaden' + (metAi ? ' + AI-tekst…' : '…');
                return Promise.all([
                  upload(f.groot),
                  metAi ? aiTekst(f.ai, notitie, 'galerij')
                    .catch(function () { return new Promise(function (ok) { setTimeout(ok, 2500); }).then(function () { return aiTekst(f.ai, notitie, 'galerij'); }); })
                    .catch(function () { return { _mislukt: true }; }) : {}
                ]);
              }).then(function (r) {
                var up = r[0], d = r[1] || {};
                regel._zonder = !!d._mislukt;
                return S.sb.from('tns_site_fotos').insert({
                  pagina: S.pagina, soort: 'galerij', url: up.url, pad: up.pad,
                  titel: d.titel || '', tekst: d.tekst || '', alt: d.alt || d.titel || '',
                  notitie: notitie, volgorde: start + i + 1
                }).then(fout);
              }).then(function () { regel.textContent = regel._zonder ? '⚠️ ' + file.name + ' – opgeslagen zonder tekst (AI lukte niet). Klik later op ✏️ Tekst → ✨' : '✅ ' + file.name; if (regel._zonder) zonderTekst++; })
                .catch(function (e) { fouten++; regel.textContent = '❌ ' + file.name + ' – ' + (e.message || e); });
            });
          });
          keten.then(function () { return laad(); }).then(function () {
            if (!fouten && !zonderTekst) m.dicht();
            else if (!fouten) { m.vast = false; m.$('#nee').disabled = false; m.$('#nee').textContent = 'Sluiten'; m.$('#f').textContent = zonderTekst + ' foto(\'s) zonder tekst opgeslagen.'; }
            else { m.vast = false; m.$('#nee').disabled = false; m.$('#nee').textContent = 'Sluiten'; m.$('#f').textContent = fouten + ' foto(\'s) mislukt.'; }
          });
        };
      });
  }

  /* ---------- 2b. voor & na toevoegen ---------- */
  var VN_HINT = 'Dit is een voor/na-project: deze foto toont het resultaat NA de werkzaamheden. Schrijf over de verandering en het eindresultaat. ';
  function kiesVak(m, id, label, bijKeuze) {
    var vak = m.$('#' + id), inp = m.$('#' + id + 'i');
    vak.onclick = function () { inp.click(); };
    vak.ondragover = function (e) { e.preventDefault(); };
    vak.ondrop = function (e) { e.preventDefault(); if (e.dataTransfer.files[0]) neem(e.dataTransfer.files[0]); };
    inp.onchange = function () { if (inp.files[0]) neem(inp.files[0]); };
    function neem(file) {
      vak.textContent = label + ': verwerken…';
      maakFoto(file).then(function (f) {
        vak.innerHTML = '<img src="' + URL.createObjectURL(f.groot) + '" style="width:100%;max-height:170px;object-fit:cover;border-radius:8px;display:block"><span class="klein">' + label + ' ✓ (tik om te wijzigen)</span>';
        bijKeuze(f);
      }).catch(function () { vak.textContent = label + ': kan niet gelezen worden, kies een JPG of PNG'; });
    }
  }
  function vnFout(e) {
    return /url_voor|column/i.test((e && e.message) || '') ?
      'De database kent voor/na nog niet: voer eerst het SQL-stukje uit (zie uitleg).' : 'Opslaan mislukt: ' + (e && e.message);
  }
  function modalVoorNa() {
    var voor = null, na = null;
    modal('<h2>↔ Voor & na toevoegen</h2>' +
      '<p class="klein">Pagina: <b>' + esc(S.pagina) + '</b>. Bezoekers schuiven zelf van "voor" naar "na". Tip: maak beide foto\'s vanaf dezelfde plek.</p>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div><label>1. VOOR</label><div class="drop" id="vv">Tik om de VOOR-foto te kiezen</div><input type="file" id="vvi" accept="image/*,.heic,.heif" hidden></div>' +
      '<div><label>2. NA</label><div class="drop" id="nn">Tik om de NA-foto te kiezen</div><input type="file" id="nni" accept="image/*,.heic,.heif" hidden></div>' +
      '</div>' +
      '<label>Paar woorden over deze klus (mag leeg)</label>' +
      '<textarea id="not" placeholder="bv. Oude badkamer gesloopt, wanden gestuct en betegeld, inloopdouche, Oss"></textarea>' +
      '<label style="font-weight:400"><input type="checkbox" id="metai" checked> Tekst laten maken door AI</label>' +
      '<div class="fout" id="f"></div>' +
      '<div class="rij"><button class="k" id="ok" disabled>Opslaan</button><button class="k w" id="nee">Annuleren</button></div>',
      function (m) {
        function klaar() { m.$('#ok').disabled = !(voor && na); }
        kiesVak(m, 'vv', 'Voor', function (f) { voor = f; klaar(); });
        kiesVak(m, 'nn', 'Na', function (f) { na = f; klaar(); });
        m.$('#nee').onclick = m.dicht;
        m.$('#ok').onclick = function () {
          var knop = m.$('#ok'); knop.disabled = true; knop.textContent = 'Uploaden + tekst maken…'; m.vast = true;
          var notitie = m.$('#not').value.trim();
          var start = galerijRijen().reduce(function (a, r) { return Math.max(a, r.volgorde || 0); }, 0);
          Promise.all([
            upload(voor.groot), upload(na.groot),
            m.$('#metai').checked ? aiTekst(na.ai, VN_HINT + notitie, 'galerij')
              .catch(function () { return aiTekst(na.ai, VN_HINT + notitie, 'galerij'); })
              .catch(function () { return {}; }) : {}
          ]).then(function (r) {
            var d = r[2] || {};
            return S.sb.from('tns_site_fotos').insert({
              pagina: S.pagina, soort: 'galerij', url: r[1].url, pad: r[1].pad,
              url_voor: r[0].url, pad_voor: r[0].pad,
              titel: d.titel || '', tekst: d.tekst || '', alt: d.alt || d.titel || '',
              notitie: notitie, volgorde: start + 1
            }).then(fout);
          }).then(function () { m.dicht(); return laad(); })
            .catch(function (e) { m.vast = false; knop.disabled = false; knop.textContent = 'Opslaan'; m.$('#f').textContent = vnFout(e); });
        };
      });
  }

  /* ---------- 3. tekst van projectfoto aanpassen ---------- */
  function modalBewerk(r) {
    modal('<h2>✏️ Foto aanpassen</h2>' +
      '<div class="voorb"><img src="' + esc(r.url) + '" style="width:100%"></div>' +
      '<label>Voor-foto (optioneel, maakt er een voor & na van)</label>' +
      '<div class="drop" id="vv">' + (r.url_voor ? '<img src="' + esc(r.url_voor) + '" style="width:100%;max-height:150px;object-fit:cover;border-radius:8px;display:block"><span class="klein">Tik om de voor-foto te wijzigen</span>' : 'Tik om een VOOR-foto toe te voegen') + '</div>' +
      '<input type="file" id="vvi" accept="image/*,.heic,.heif" hidden>' +
      (r.url_voor ? '<div class="rij" style="margin-top:6px"><button class="k w" id="vweg">Voor-foto weghalen</button></div>' : '') +
      '<label>Paar woorden (voor de AI)</label><input type="text" id="not" value="' + esc(r.notitie) + '">' +
      '<div class="rij" style="margin-top:8px"><button class="k w" id="ai">✨ Tekst opnieuw maken</button></div>' +
      '<label>Titel</label><input type="text" id="titel" value="' + esc(r.titel) + '">' +
      '<label>Beschrijving</label><textarea id="tekst">' + esc(r.tekst) + '</textarea>' +
      '<label>Alt-tekst (voor Google)</label><input type="text" id="alt" value="' + esc(r.alt) + '">' +
      '<div class="fout" id="f"></div>' +
      '<div class="rij"><button class="k" id="ok">Opslaan</button><button class="k w" id="nee">Annuleren</button></div>',
      function (m) {
        var nieuweVoor = null, voorWeg = false;
        kiesVak(m, 'vv', 'Voor', function (f) { nieuweVoor = f; voorWeg = false; });
        if (m.$('#vweg')) m.$('#vweg').onclick = function () { voorWeg = true; nieuweVoor = null; m.$('#vv').textContent = 'Voor-foto wordt weggehaald bij Opslaan'; };
        m.$('#nee').onclick = m.dicht;
        m.$('#ai').onclick = function () {
          var k = m.$('#ai'); k.disabled = true; k.textContent = '✨ AI kijkt naar de foto…';
          aiVanUrl(r.url, ((r.url_voor || nieuweVoor) && !voorWeg ? VN_HINT : '') + m.$('#not').value, 'galerij').then(function (d) {
            if (d.titel) m.$('#titel').value = d.titel;
            if (d.tekst) m.$('#tekst').value = d.tekst;
            if (d.alt) m.$('#alt').value = d.alt;
          }).catch(function (e) { m.$('#f').textContent = 'AI-tekst lukt niet: ' + e.message; })
            .then(function () { k.disabled = false; k.textContent = '✨ Tekst opnieuw maken'; });
        };
        m.$('#ok').onclick = function () {
          m.$('#ok').disabled = true; m.vast = true;
          var wijz = {
            titel: m.$('#titel').value.trim(), tekst: m.$('#tekst').value.trim(),
            alt: m.$('#alt').value.trim(), notitie: m.$('#not').value.trim(), gewijzigd: new Date().toISOString()
          };
          var oudPad = r.pad_voor;
          (nieuweVoor ? upload(nieuweVoor.groot) : Promise.resolve(null)).then(function (up) {
            if (up) { wijz.url_voor = up.url; wijz.pad_voor = up.pad; }
            if (voorWeg) { wijz.url_voor = null; wijz.pad_voor = null; }
            return S.sb.from('tns_site_fotos').update(wijz).eq('id', r.id).then(fout);
          }).then(function () { if ((nieuweVoor || voorWeg) && oudPad) return weggooienBestand(oudPad); })
            .then(function () { m.dicht(); return laad(); })
            .catch(function (e) { m.vast = false; m.$('#ok').disabled = false; m.$('#f').textContent = vnFout(e); });
        };
      });
  }

  function verwijder(r) {
    if (!confirm('Deze foto van de websijt verwijderen?')) return;
    S.sb.from('tns_site_fotos').delete().eq('id', r.id).then(fout)
      .then(function () { return weggooienBestand(r.pad); })
      .then(function () { return weggooienBestand(r.pad_voor); })
      .then(laad).catch(function (e) { alert('Verwijderen mislukt: ' + e.message); });
  }
  function verplaats(r, richting) {
    var l = galerijRijen();
    var i = l.indexOf(r), j = i + richting;
    if (j < 0 || j >= l.length) return;
    var b = l[j];
    var va = r.volgorde, vb = b.volgorde;
    if (va === vb) { va = i; vb = j; }
    Promise.all([
      S.sb.from('tns_site_fotos').update({ volgorde: vb }).eq('id', r.id).then(fout),
      S.sb.from('tns_site_fotos').update({ volgorde: va }).eq('id', b.id).then(fout)
    ]).then(laad).catch(function (e) { alert('Mislukt: ' + e.message); });
  }

  /* ---------- start ---------- */
  function start() {
    laad();
    if (beheerGevraagd()) startBeheer();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  // voor testen
  window.__tnsFotosTest = { sleutel: sleutel, S: S, pasToe: pasToe };
})();
