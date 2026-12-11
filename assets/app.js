/* ===== Navigation sans # : /serie/12, /demande, /headadmin… ===== */
function rawPath() {
  var p = location.pathname.replace(/\/index\.html$/, "/");
  if (p.length > 1) p = p.replace(/\/+$/, "");
  return p || "/";
}
/* ===== Espace BL : /bl, /bl/series, /bl/ajouter… Même site, catalogue à part (fiche.bl = true).
   curPath() renvoie le chemin « logique » (sans /bl) : toutes les pages existantes marchent donc dans les deux espaces. ===== */
function blOn() { return /^\/bl(\/|$)/i.test(rawPath()); }
function curPath() { var p = rawPath(); if (/^\/bl(\/|$)/i.test(p)) p = p.slice(3) || "/"; return p; }
var BLMODE = blOn();
var BL_COMMON = /^\/(admin|headadmin|panel|motdepasse|credits|vip)(\/|$)/;   /* pages communes : jamais dans /bl */
function blPath(p) {
  p = String(p || "/");
  if (!BLMODE || /^\/bl(\/|$)/i.test(p) || BL_COMMON.test(p)) return p;
  return "/bl" + (p === "/" ? "" : p);
}
function blChrome() {   /* barre du navigateur : violet dans l'espace BL, couleur du thème choisi sinon */
  if (BLMODE) { var tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.setAttribute("content", "#05020a"); }
  else if (typeof applyPrefs === "function") applyPrefs();
}
function go(path, replace, raw) {
  path = raw ? path : blPath(path);
  try { history[replace ? "replaceState" : "pushState"](null, "", path); }
  catch (e) { location.href = path; return; }
  route();
}
/* anciens liens avec # (ex. /#/demande) : on les convertit en /demande */
if (/^#\//.test(location.hash)) { try { history.replaceState(null, "", location.hash.slice(1)); } catch (e) {} }
var API = "https://api.themoviedb.org/3";
var IMG = "https://image.tmdb.org/t/p/";
var STORE = "noir.series.v1";
var KEYSTORE = "noir.token";
var PWSTORE = "noir.pwhash";

/* ===== SHA-256 (pour le mot de passe) ===== */
function sha256(str) {
  var K = [], H = [], n = 2, count = 0;
  function frac(x) { return ((x - Math.floor(x)) * 4294967296) | 0; }
  while (count < 64) {
    var prime = true;
    for (var d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break; }
    if (prime) { if (count < 8) H[count] = frac(Math.pow(n, 0.5)); K[count] = frac(Math.pow(n, 1 / 3)); count++; }
    n++;
  }
  var bin = unescape(encodeURIComponent(str)), l = bin.length, words = [], i;
  for (i = 0; i < l; i++) words[i >> 2] |= bin.charCodeAt(i) << (24 - (i % 4) * 8);
  words[l >> 2] |= 0x80 << (24 - (l % 4) * 8);
  words[(((l + 8) >> 6) << 4) + 15] = l * 8;
  var w = new Array(64);
  for (var j = 0; j < words.length; j += 16) {
    var a = H[0], b = H[1], c = H[2], dd = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
    for (i = 0; i < 64; i++) {
      if (i < 16) w[i] = words[j + i] | 0;
      else {
        var g0 = w[i - 15], g1 = w[i - 2];
        var s0 = ((g0 >>> 7) | (g0 << 25)) ^ ((g0 >>> 18) | (g0 << 14)) ^ (g0 >>> 3);
        var s1 = ((g1 >>> 17) | (g1 << 15)) ^ ((g1 >>> 19) | (g1 << 13)) ^ (g1 >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      var ch = (e & f) ^ (~e & g);
      var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
      var S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      var maj = (a & b) ^ (a & c) ^ (b & c);
      var t2 = (S0 + maj) | 0;
      h = g; g = f; f = e; e = (dd + t1) | 0; dd = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + dd) | 0;
    H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(function (x) { return ("00000000" + (x >>> 0).toString(16)).slice(-8); }).join("");
}
function pwHash(pw) { return sha256("dramabym:" + pw); }
function adminHashes() {
  var l = [];
  (CONFIG.ADMINS || []).forEach(function (a) { if (a && a.hash) l.push(a.hash); });
  if (CONFIG.ADMIN_HASH) l.push(CONFIG.ADMIN_HASH);
  if (!l.length) { try { var h = localStorage.getItem(PWSTORE); if (h) l.push(h); } catch (e) {} }
  return l;
}
/* Uploadeurs BL : liste gérée depuis /headadmin (CONFIG.BL_UPLOADERS). Ils n'ajoutent des fiches que dans l'espace BL. */
function blHashes() {
  var l = [];
  (CONFIG.BL_UPLOADERS || []).forEach(function (a) { if (a && a.hash) l.push(a.hash); });
  return l;
}
function isBlOnly(h) { return !!h && blHashes().indexOf(h) > -1 && adminHashes().indexOf(h) < 0 && h !== CONFIG.HEAD_HASH; }

/* ===== Données ===== */
function readJSON(k, fallback) { try { var v = JSON.parse(localStorage.getItem(k)); return v == null ? fallback : v; } catch (e) { return fallback; } }

/* Remet une fiche au format actuel : type, sources par film et par épisode */
function normalize(s) {
  if (!s) return s;
  if (!s.type) s.type = "tv";
  if (!Array.isArray(s.sources)) s.sources = [];
  if (!Array.isArray(s.langs)) s.langs = [];
  if (!Array.isArray(s.downloads)) s.downloads = [];
  fixSrcList(s.sources);
  autoNameAll(s.sources);
  autoNameAll(s.downloads);
  if (s.type === "movie" && !s.sources.length && s.link) s.sources = [{ name: hostName(s.link), url: s.link }];
  (s.seasons || []).forEach(function (se) {
    if (!Array.isArray(se.downloads)) se.downloads = [];
    autoNameAll(se.downloads);
    (se.episodes || []).forEach(function (ep) {
      if (!Array.isArray(ep.downloads)) ep.downloads = [];
      autoNameAll(ep.downloads);
      if (!Array.isArray(ep.sources)) ep.sources = [];
      if (!ep.sources.length && ep.link) ep.sources = [{ name: hostName(ep.link), url: ep.link }];
      fixSrcList(ep.sources);
      autoNameAll(ep.sources);
      delete ep.link;
    });
  });
  return s;
}

/* ===== Liste blanche des profils (CONFIG.ADMIN_PROFILES) =====
   Les accès admin restent protégés par mot de passe ; en plus, si la liste n'est pas vide, seuls les profils listés peuvent se connecter.
   L'ID d'un profil = 8 caractères tirés d'un hash. Profil avec sauvegarde en ligne : même ID sur tous les appareils ; sinon l'ID est propre à l'appareil.
   NB : le site est statique, ce filtre masque l'accès mais ne remplace pas un mot de passe solide. */
function pfList() { var l = readJSON("noir.profiles", []); return Array.isArray(l) ? l.filter(function (p) { return p && p.id && p.name; }) : []; }
function pfCurrent() {
  var id = ""; try { id = localStorage.getItem("noir.pf.cur") || ""; } catch (e) {}
  return pfList().filter(function (p) { return p.id === id; })[0] || null;
}
function pfShortId(base) { var h = sha256("dbm-profil:" + base).slice(0, 8).toUpperCase(); return h.slice(0, 4) + "-" + h.slice(4); }
function pfIds(p) {   /* [ID principal (en ligne si dispo), ID de l'appareil] */
  if (!p) return [];
  var l = [];
  if (p.cloud && p.cloud.id) l.push(pfShortId("c:" + p.cloud.id));
  l.push(pfShortId("l:" + p.id));
  return l;
}
function pfMainId(p) { return pfIds(p)[0] || ""; }
function pfCleanId(v) { return String(v || "").replace(/[^0-9a-z]/gi, "").toUpperCase(); }
function pfWhitelist() {
  var out = [];
  (CONFIG.ADMIN_PROFILES || []).forEach(function (e) {
    var id = pfCleanId(e && typeof e === "object" ? e.id : e);
    if (id) out.push({ id: id, name: e && e.name ? String(e.name) : "", roles: e && Array.isArray(e.roles) ? e.roles : null });
  });
  return out;
}
function pfRole(h) {
  if (CONFIG.HEAD_HASH && h === CONFIG.HEAD_HASH) return "head";
  if (isBlOnly(h)) return "bl";
  return "admin";
}
/* role : "head" | "admin" | "bl" | "" (= le profil est-il dans la liste, quel que soit le rôle ?) */
function pfAllowed(role) {
  var wl = pfWhitelist();
  if (!wl.length) return true;   /* liste vide : aucune restriction */
  var ids = pfIds(pfCurrent()).map(pfCleanId);
  var e = wl.filter(function (x) { return ids.indexOf(x.id) > -1; })[0];
  if (!e) return false;
  return !role || !e.roles || !e.roles.length || e.roles.indexOf(role) > -1;
}
function pfLockedHtml() {
  var p = pfCurrent();
  return '<div class="wrap"><div class="authbox"><h1>Accès réservé</h1><p class="lead">Seuls certains profils peuvent se connecter ici.' +
    (p ? ' Ton ID de profil est <b class="pfid-code">' + esc(pfMainId(p)) + '</b> : envoie-le au Head admin pour qu\'il t\'ajoute à la liste.' : ' Choisis d\'abord un profil (bouton profil en haut), puis envoie son ID au Head admin.') +
    '</p><div class="row"><a class="btn" href="/">Retour</a></div></div></div>';
}

/* Mode admin : connexion par mot de passe. Les visiteurs lisent catalog.json. */
var ADMIN_ID = (function () {
  var v = readJSON("noir.admin", "");
  if (typeof v !== "string" || !v) return "";
  if (!pfAllowed(pfRole(v))) return "";   /* profil hors liste blanche : pas d'accès (la session reste mémorisée pour les profils autorisés) */
  if (adminHashes().indexOf(v) > -1) return v;
  if (CONFIG.HEAD_HASH && v === CONFIG.HEAD_HASH) return v;
  if (blHashes().indexOf(v) > -1) return v;
  return "";
})();
var BLUP = !!ADMIN_ID && isBlOnly(ADMIN_ID);   /* uploadeur BL : pas admin, mais il enregistre et publie des fiches BL */
var ADMIN = !!ADMIN_ID && !BLUP;
var EDITOR = !!ADMIN_ID;                       /* admin ou uploadeur BL : garde une copie locale du catalogue et publie */
function isHead() { return ADMIN && !!CONFIG.HEAD_HASH && ADMIN_ID === CONFIG.HEAD_HASH; }
function myId() { return isHead() ? "head" : String(ADMIN_ID).slice(0, 10); }
var db = EDITOR ? readJSON(STORE, []).map(normalize) : [];

/* Réglages du site (téléchargement public ou privé). Les visiteurs les lisent dans catalog.json ; l'admin les garde sur son navigateur. */
var SETKEY = "noir.settings";
var SETTINGS = { downloads: "public" };
if (ADMIN) { var _st = readJSON(SETKEY, null); if (_st && _st.downloads === "private") SETTINGS.downloads = "private"; if (_st && "player" in _st) { SETTINGS.player = _st.player; SETTINGS.playerAt = +_st.playerAt || 0; } if (_st && Array.isArray(_st.order)) { SETTINGS.order = _st.order; SETTINGS.orderAt = +_st.orderAt || 0; } if (_st && _st.ads === "off") { SETTINGS.ads = "off"; SETTINGS.adsAt = +_st.adsAt || 0; } else if (_st && +_st.adsAt) { SETTINGS.adsAt = +_st.adsAt; } if (_st && _st.trailers === "off") { SETTINGS.trailers = "off"; } if (_st && +_st.trailersAt) { SETTINGS.trailersAt = +_st.trailersAt; } if (_st && _st.bl === "off") { SETTINGS.bl = "off"; } if (_st && +_st.blAt) { SETTINGS.blAt = +_st.blAt; } if (_st && vmValidTld(_st.vidmolyTld)) { SETTINGS.vidmolyTld = _st.vidmolyTld; SETTINGS.vidmolyTldAt = +_st.vidmolyTldAt || 0; } }
/* Pub avant téléchargement : activée par défaut, le Head admin peut la couper (settings.ads dans catalog.json) */
function adsOn() { return SETTINGS.ads !== "off"; }
/* Bandes-annonces : activées par défaut, le Head admin peut les couper pour tout le monde (settings.trailers dans catalog.json) */
function trailersOn() { return SETTINGS.trailers !== "off"; }
/* Espace BL : le Head admin peut le couper pour tout le monde (settings.bl dans catalog.json). Lui seul le voit toujours. */
function blEnabled() { return SETTINGS.bl !== "off"; }
function blOpen() { return isHead() || blEnabled(); }
function saveSettings() { try { localStorage.setItem(SETKEY, JSON.stringify(SETTINGS)); } catch (e) {} }
var PREVIEW = false, REAL_ADMIN = ADMIN;
function dlAdmin() { return ADMIN && !PREVIEW; }
function dlOpen() { return dlAdmin() || SETTINGS.downloads !== "private"; }
function setPreview(on) {
  PREVIEW = on;
  /* Aperçu = on devient vraiment un visiteur : plus aucun bouton ni page admin, jusqu'à « Quitter l'aperçu » */
  if (REAL_ADMIN) { ADMIN = !on; try { document.body.classList.toggle("admin", !on); } catch (e) {} }
  var b = document.getElementById("preview-bar");
  if (!on) { if (b) b.remove(); return; }
  if (b) return;
  b = document.createElement("div"); b.id = "preview-bar";
  b.style.cssText = "position:fixed;left:0;right:0;bottom:0;z-index:95;background:var(--fg);color:var(--bg);padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));display:flex;gap:14px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:13px;font-weight:600";
  b.innerHTML = '<span>Aperçu visiteur : téléchargements ' + (SETTINGS.downloads === "private" ? "masqués" : "visibles") + '</span><button type="button" id="preview-quit" style="background:transparent;color:var(--bg);border:1px solid var(--bg);padding:5px 12px;font-weight:700;cursor:pointer">Quitter l\'aperçu</button>';
  document.body.appendChild(b);
}
function persist() { try { localStorage.setItem(STORE, JSON.stringify(db)); } catch (e) { toast("Stockage plein ou bloqué par le navigateur"); } }
function getToken() { try { return localStorage.getItem(KEYSTORE) || CONFIG.TOKEN; } catch (e) { return CONFIG.TOKEN; } }

/* Jeton TMDB chiffré (AES-GCM, clé dérivée du mot de passe admin) : on le colle une fois dans CONFIG.TOKEN_ENC,
   et il se débloque tout seul à chaque connexion admin, sur n'importe quel appareil. Personne d'autre ne peut le lire. */
function b64e(buf) { var a = new Uint8Array(buf), t = ""; for (var i = 0; i < a.length; i++) t += String.fromCharCode(a[i]); return btoa(t); }
function b64d(t) { var x = atob(t), a = new Uint8Array(x.length); for (var i = 0; i < x.length; i++) a[i] = x.charCodeAt(i); return a; }
function deriveKey(pw, salt) {
  return crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveKey"]).then(function (k) {
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: salt, iterations: 150000, hash: "SHA-256" }, k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  });
}
function encToken(tok, pw) {
  var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  return deriveKey(pw, salt).then(function (k) { return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, k, new TextEncoder().encode(tok)); }).then(function (ct) {
    var out = new Uint8Array(28 + ct.byteLength); out.set(salt, 0); out.set(iv, 16); out.set(new Uint8Array(ct), 28); return b64e(out);
  });
}
function decToken(blob, pw) {
  var a = b64d(blob);
  return deriveKey(pw, a.slice(0, 16)).then(function (k) { return crypto.subtle.decrypt({ name: "AES-GCM", iv: a.slice(16, 28) }, k, a.slice(28)); }).then(function (b) { return new TextDecoder().decode(b); });
}
function unlockToken(pw) {
  if (!CONFIG.TOKEN_ENC || !window.crypto || !crypto.subtle) return Promise.resolve();
  return decToken(CONFIG.TOKEN_ENC, pw).then(function (t) { try { localStorage.setItem(KEYSTORE, t); } catch (e) {} }).catch(function () {});
}
function loginAdmin(stay, hash) {
  try { localStorage.setItem("noir.admin", JSON.stringify(hash || "")); } catch (e) {}
  var local = readJSON(STORE, []).map(normalize);
  ADMIN_ID = hash || ""; BLUP = isBlOnly(ADMIN_ID); ADMIN = !BLUP; EDITOR = true; REAL_ADMIN = ADMIN;
  if (local.length) { db = local; loadCatalog().then(function () { route(true); }); }
  document.body.classList.toggle("admin", ADMIN);
  document.body.classList.toggle("blup", BLUP);
  persist();
  if (!stay) { toast(BLUP ? "Accès uploadeur BL activé" : "Mode admin activé"); go(BLUP ? "/bl" : "/"); }
}

function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
function $(s, r) { return (r || document).querySelector(s); }
function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(toast.t); toast.t = setTimeout(function () { t.classList.remove("show"); }, 2600); }
function byId(id) {
  var s = db.filter(function (x) { return String(x.id) === String(id); })[0];
  return s && s.bl && !blOpen() ? undefined : s;   /* espace BL coupé : ses fiches n'existent plus pour les visiteurs */
}
function safeUrl(u) { return /^https?:\/\//i.test(String(u || "").trim()) ? String(u).trim() : "about:blank"; }

/* Vidmoly : tous les liens (vidmoly.to, .net, .me, /w/xxx, /xxx, embed-xxx.html…) sont ramenés à https://vidmoly.<domaine>/embed-ID.html, nommés VIDMOLY.
   Le domaine (.org, .live…) se règle dans /panel > Site > Domaine Vidmoly (settings.vidmolyTld dans catalog.json). Par défaut : .org */
function vmValidTld(t) { return /^[a-z]{2,15}(\.[a-z]{2,15})?$/.test(String(t || "")); }
function vmTld() { return (typeof SETTINGS !== "undefined" && SETTINGS && vmValidTld(SETTINGS.vidmolyTld)) ? SETTINGS.vidmolyTld : ""; }
function isVidmoly(url) { return /^https?:\/\/(?:[\w-]+\.)*vidmoly\.[a-z]+(?:\.[a-z]+)?\//i.test(String(url || "").trim()); }
function fixVidmoly(url) {
  var m = String(url || "").trim().match(/^https?:\/\/(?:[\w-]+\.)*vidmoly\.([a-z]+(?:\.[a-z]+)?)\/([^?#]*)/i);
  if (!m) return url;
  var id = (m[2].split("/").filter(Boolean).pop() || "").replace(/\.html?$/i, "").replace(/^embed-/i, "").replace(/-\d+x\d+$/, "");
  if (!/^[a-z0-9]{6,}$/i.test(id)) return url;
  var keep = /^embed-/i.test(m[2]) ? m[1].toLowerCase() : "";   /* réglage pas encore connu : on garde le domaine déjà en place */
  return "https://vidmoly." + (vmTld() || keep || "org") + "/embed-" + id + ".html";
}
/* Bouton du panel : change le domaine de tous les liens Vidmoly du catalogue d'un coup */
function vmBulkTld(tld) {
  var n = 0, re = /^(https?:\/\/(?:www\.)?vidmoly\.)[a-z]+(?:\.[a-z]+)?(\/embed-)/i, now = Date.now();
  var fix = function (arr) {
    var c = 0;
    (arr || []).forEach(function (x) {
      if (!x || !x.url) return;
      var u = String(x.url), nu = u.replace(re, function (all, a, b) { return a + tld + b; });
      if (nu !== u) { x.url = nu; c++; }
    });
    return c;
  };
  db.forEach(function (f) {
    var c = fix(f.sources);
    (f.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { c += fix(ep.sources); }); });
    if (c) { f.updatedAt = now; n += c; }
  });
  return n;
}
function vmCount() {
  var m = {}, add = function (a) { (a || []).forEach(function (x) { var h = x && x.url && String(x.url).match(/^https?:\/\/(?:www\.)?vidmoly\.([a-z]+(?:\.[a-z]+)?)\/embed-/i); if (h) { h = h[1].toLowerCase(); m[h] = (m[h] || 0) + 1; } }); };
  db.forEach(function (f) { add(f.sources); (f.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { add(ep.sources); }); }); });
  return m;
}
function vidmolySection() {
  if (!ADMIN) return "";
  var m = vmCount(), keys = Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }), cur = vmTld() || (keys[0] || "org");
  var tot = keys.reduce(function (t, k) { return t + m[k]; }, 0);
  var chips = ["org", "live", "me", "to", "net"].map(function (t) { return '<button type="button" class="btn ghost small" data-vmtld="' + t + '">.' + t + '</button>'; }).join("");
  return pnCard("refresh", "Domaine Vidmoly", 'Change d\'un coup le domaine de tous les liens Vidmoly du catalogue (https://vidmoly.<b>' + esc(cur) + '</b>/embed-xxxx.html). Les nouveaux uploads utilisent aussi ce domaine.',
    pnKv([["Liens Vidmoly", tot], ["Répartition", keys.length ? keys.map(function (k) { return "." + esc(k) + " : " + m[k]; }).join(" · ") : "aucun"], ["Domaine actuel", "." + esc(cur)]]) +
    '<label class="f"><span>Nouveau domaine (sans le point)</span><input type="text" id="vm-tld" value="' + esc(cur) + '" maxlength="20" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="live"></label>' +
    '<div class="row">' + chips + '</div>' +
    '<div class="row"><button class="btn" type="button" id="vm-apply">Remplacer partout</button></div>' +
    '<p class="note" id="vm-status"></p>', 5);
}
function fixSrcList(arr) {
  (arr || []).forEach(function (x) {
    if (!x || !x.url || !isVidmoly(x.url)) return;
    x.url = fixVidmoly(x.url); x.name = "VIDMOLY";
  });
  return arr;
}
/* Nom automatique d'une source : le domaine sans extension, en majuscules (uqload.vc -> UQLOAD) */
function hostName(url) {
  try {
    var h = new URL(String(url).trim()).hostname.replace(/^www\./i, "").split(".");
    if (h.length > 2 && /^(co|com|org|net|gov|edu)$/i.test(h[h.length - 2])) h.pop();
    h.pop();
    return (h.pop() || "Source").toUpperCase();
  } catch (e) { return "Source"; }
}
/* Deux sources au même nom automatique : UQLOAD, UQLOAD 2 */
function numberDupes(arr) {
  var seen = {};
  arr.forEach(function (s) {
    var base = String(s.name).replace(/ \d+$/, "");
    if (base !== s.name && base !== hostName(s.url)) base = s.name;
    seen[base] = (seen[base] || 0) + 1;
    if (seen[base] > 1 && base === hostName(s.url)) s.name = base + " " + seen[base];
  });
  return arr;
}
/* Renomme les anciennes sources « Source 1 », « Source 2 »… d'après leur lien */
function autoNameAll(arr) {
  (arr || []).forEach(function (s) { if (/^source( \d+)?$/i.test(String(s.name || "").trim()) && s.url) s.name = hostName(s.url); });
  return numberDupes(arr || []);
}

/* Sources : une par ligne, au format "Nom | lien" (ou juste le lien) */
/* Badge « fansub » d'un serveur (rien si le champ est vide) */
function fsBadge(x) { return x && x.fansub ? '<span class="fsb" title="Fansub : ' + esc(x.fansub) + '"><b>Fansub</b>' + esc(x.fansub) + '</span>' : ""; }
function srcToText(arr) {
  return (arr || []).map(function (s) {
    return s.name + " | " + s.url + (s.quality ? " " + s.quality : "") + (s.size ? " " + s.size : "") + (s.fansub ? " [" + s.fansub + "]" : "");
  }).join("\n");
}
/* Qualité et taille : on tape vite, ça se met en forme tout seul
   « 1080 264 » → « 1080p (H.264) »   ·   « 2go-3.5go » → « 2Go - 3.5Go »   ·   « vostfr » → « VOSTFR », « multi » → « MULTI » */
var SZUN = { ko: "Ko", mo: "Mo", go: "Go", to: "To", kb: "KB", mb: "MB", gb: "GB", tb: "TB" };
var SZNUM = "\\d+(?:[.,]\\d+)?", SZU = "(?:ko|mo|go|to|kb|mb|gb|tb)";
var SZRANGE = new RegExp("(^|[^\\w.,])(" + SZNUM + ")\\s*(" + SZU + ")?\\s*[-\u2013\u2014]\\s*(" + SZNUM + ")\\s*(" + SZU + ")\\b", "i");
var SZONE = new RegExp("(" + SZNUM + ")\\s*(" + SZU + ")\\b", "i");
var RESLIST = [240, 360, 480, 540, 576, 720, 1080, 1440, 2160, 4320];
function normQuality(q) {
  var res = "", codec = "", rest = " " + String(q || "") + " ";
  rest = rest.replace(/(^|\s)(\d{3,4})p?(?=\s)/gi, function (all, pre, n) {
    if (res || RESLIST.indexOf(+n) < 0) return all;
    res = n + "p"; return pre;
  });
  rest = rest.replace(/(^|\s)(4k|uhd)(?=\s)/gi, function (all, pre) { if (res) return all; res = "4K"; return pre; });
  rest = rest.replace(/(^|\s)\(?\s*(?:(?:h\.?|x)(26[45])|(26[45])|(hevc)|(avc)|(av1))\s*\)?(?=\s)/gi, function (all, pre, a, b, hevc, avc, av1) {
    if (codec) return all;
    var n = a || b;
    codec = hevc ? "H.265" : avc ? "H.264" : av1 ? "AV1" : (n === "265" ? "H.265" : "H.264");
    return pre;
  });
  rest = rest.replace(/(^|\s)(vostfr|vost|vff|vfq|vfi|vf|vo|multi)(?=\s)/gi, function (all, pre, w) { return pre + w.toUpperCase(); });
  rest = rest.replace(/\s+/g, " ").trim();
  var head = res && codec ? res + " (" + codec + ")" : (res || codec);
  return (head + (head && rest ? " " : "") + rest).trim();
}
/* Ce qui suit le lien : taille et qualité, ordre libre */
function parseMeta(after) {
  after = " " + String(after || "").replace(/\|/g, " ") + " ";
  var o = {}, sz = after.match(SZRANGE);
  if (sz) {
    o.size = sz[2] + SZUN[(sz[3] || sz[5]).toLowerCase()] + " - " + sz[4] + SZUN[sz[5].toLowerCase()];
    after = after.replace(sz[0], " ");
  } else if ((sz = after.match(SZONE))) {
    o.size = sz[1] + SZUN[sz[2].toLowerCase()];
    after = after.replace(sz[0], " ");
  }
  var q = normQuality(after);
  if (q) o.quality = q;
  return o;
}
/* Réécrit une ligne « Nom | lien 1080 264 2go-3.5go » avec la qualité et la taille mises en forme */
function tidySrcLine(line) {
  var m = line.match(/https?:\/\/[^\s|\[]+/); if (!m) return line;
  var end = m.index + m[0].length, rest = line.slice(end), fm = rest.match(/\[([^\]]{1,40})\]/);
  if (fm) rest = rest.replace(fm[0], " ");
  var meta = parseMeta(rest);
  return line.slice(0, end) + (meta.quality ? " " + meta.quality : "") + (meta.size ? " " + meta.size : "") + (fm && fm[1].trim() ? " [" + fm[1].trim() + "]" : "");
}
/* Une ligne : "Nom | lien 1080p 35go" (Nom, qualité et taille facultatifs, ordre libre après le lien) */
function textToSrc(text) {
  var out = [];
  String(text || "").split("\n").forEach(function (line) {
    line = line.trim(); if (!line) return;
    var m = line.match(/https?:\/\/[^\s|\[]+/); if (!m) return;
    var url = fixVidmoly(m[0]);
    var name = isVidmoly(url) ? "VIDMOLY" : line.slice(0, m.index).replace(/[|\s]+$/, "").trim();
    var o = { name: name || hostName(url), url: url };
    var after = line.slice(m.index + url.length), fm = after.match(/\[([^\]]{1,40})\]/) || after.match(/\bfansubs?\s*[:=]\s*([^|\[\]]{1,40})/i);
    if (fm) { var fs = fm[1].replace(/[<>"]/g, "").trim().slice(0, 30); if (fs) o.fansub = fs; after = after.replace(fm[0], " "); }
    var meta = parseMeta(after);
    if (meta.size) o.size = meta.size;
    if (meta.quality) o.quality = meta.quality;
    out.push(o);
  });
  return numberDupes(out);
}

/* Maximum 4 sources par épisode ou par film (les liens de téléchargement ne sont pas concernés) */
var MAX_SRC = 4, lastCapWarn = 0;
function capSrc(arr) {
  arr = arr || [];
  if (arr.length > MAX_SRC) {
    if (Date.now() - lastCapWarn > 2500) { lastCapWarn = Date.now(); toast("Maximum " + MAX_SRC + " sources par épisode ou film : les suivantes sont ignorées"); }
    return arr.slice(0, MAX_SRC);
  }
  return arr;
}
function tmdb(path, params) {
  if (!getToken()) return Promise.reject(new Error("Clé TMDB manquante : clique sur « Clé TMDB » en bas de page et colle ton jeton"));
  var u = new URL(API + path);
  u.searchParams.set("language", CONFIG.LANG);
  Object.keys(params || {}).forEach(function (k) { u.searchParams.set(k, params[k]); });
  return fetch(u.toString(), { headers: { Authorization: "Bearer " + getToken(), accept: "application/json" } }).then(function (r) {
    if (!r.ok) throw new Error(r.status === 401 ? "Clé TMDB refusée (401)" : "Erreur TMDB " + r.status);
    return r.json();
  });
}
/* Affiche : anglaise en priorité, sinon dans la langue originale du titre, sinon celle par défaut de TMDB */
function bestPoster(t) {
  var list = (t && t.images && t.images.posters) || [], i, ol = t && t.original_language;
  for (i = 0; i < list.length; i++) if (list[i].iso_639_1 === "en") return list[i].file_path;
  if (ol) for (i = 0; i < list.length; i++) if (list[i].iso_639_1 === ol) return list[i].file_path;
  return t && t.poster_path;
}
function img(path, size) { return path ? IMG + size + path : ""; }

function fmtDate(d) {
  if (!d) return "";
  try { var x = new Date(d + "T00:00:00"); return isNaN(x) ? d : x.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }); } catch (e) { return d; }
}
function fmtRuntime(m) {
  m = parseInt(m, 10); if (!m) return "";
  return m >= 60 ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") : m + " min";
}
var STATUS = { "Returning Series": "En cours", "Ended": "Terminée", "Canceled": "Annulée", "Released": "Sorti", "In Production": "En production", "Planned": "Prévu", "Post Production": "Post-production", "Rumored": "Rumeur" };
function statusFr(s) { return STATUS[s] || s || ""; }

/* ===== Vues ===== */
var filter = "", langFilter = "", dlFilter = false, liveFilter = false, miniFilter = "", newFilter = "", kdFilter = "", platFilter = "", platOpen = false, fOpen = "", seasonSel = { id: "", i: 0 }, typeFilter = "", curQ = "", searchBack = "/";
var rerender = null;
var lastPage = null, lastBL = BLMODE;
var pendingScroll = false;

function card(s, i) {
  var meta = [s.type === "movie" ? "Film" : "", s.year, s.rating ? "★ " + s.rating : ""].filter(Boolean).join("  ·  ");
  return '<a class="card" style="--i:' + Math.min(i || 0, 14) + '" href="/serie/' + esc(s.id) + '"><div class="poster">' +
    (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="' + esc(s.name) + '">' : '<div class="ph">' + esc(s.name.charAt(0)) + '</div>') +
    (langLabel(s) ? '<span class="lang">' + esc(langLabel(s)) + '</span>' : '') + (newEpisode(s) ? newBadge("Nouvel ép.") : '') + '</div><div class="meta"><b>' + esc(s.name) + '</b><span>' + esc(meta) + '</span></div></a>';
}
/* Langue : VOSTFR, VF ou VOSTFR + VF */
/* Série toujours diffusée (jamais pour un film) */
function ongoing(s) { return !!s && s.type !== "movie" && /returning|en cours|in production/i.test(String(s.status || "")); }
function langLabel(s) {
  var l = (s && s.langs) || [];
  return ["VOSTFR", "VF"].filter(function (x) { return l.indexOf(x) > -1; }).join(" + ");
}
/* Le site principal et l'espace BL ont chacun leur catalogue. Ma liste et les compteurs « vus » regardent tout. */
function inScope(s) { return !!s && !!s.bl === BLMODE; }
function scoped() { return db.filter(inScope); }
function sortedDb() { return scoped().sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); }); }
function allSorted() { return db.filter(function (s) { return !s.bl || blOpen(); }).sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); }); }
function canEditFiche(s) { return ADMIN || (BLUP && !!s && !!s.bl); }
function canAddHere() { return ADMIN || (BLUP && BLMODE); }
function isMovie(s) { return s.type === "movie"; }

var CHEV = {
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>'
};
function arrows(attr) {
  return '<button type="button" class="arw prev" aria-label="Précédent" ' + attr + '="prev">' + CHEV.prev + '</button><button type="button" class="arw next" aria-label="Suivant" ' + attr + '="next">' + CHEV.next + '</button>';
}
var RESUMEKEY = "noir.resume";
function readResume() { return readJSON(RESUMEKEY, {}); }
function saveResume(id, si, num) {
  var r = readResume(); r[id] = { si: si == null ? null : si, n: num == null ? null : num, at: Date.now() };
  try { localStorage.setItem(RESUMEKEY, JSON.stringify(r)); } catch (e) {}
}
function resumeList() {
  var r = readResume(), out = [];
  Object.keys(r).sort(function (a, b) { return r[b].at - r[a].at; }).forEach(function (id) {
    var s = byId(id); if (!s || !inScope(s)) return;
    var info = r[id], label = "Film";
    if (!isMovie(s)) {
      var se = (s.seasons || [])[info.si], ep = se && (se.episodes || []).filter(function (e) { return String(e.number) === String(info.n); })[0];
      if (!ep) return;
      label = "Saison " + se.number + " · Épisode " + ep.number;
    }
    out.push(Object.assign({}, s, { _r: label }));
  });
  return out;
}
function resumeCard(s, i) {
  return '<a class="card" style="--i:' + Math.min(i || 0, 14) + '" href="/serie/' + esc(s.id) + '" data-resume="' + esc(s.id) + '"><div class="poster">' +
    (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="' + esc(s.name) + '">' : '<div class="ph">' + esc(s.name.charAt(0)) + '</div>') +
    '<span class="rtag">Reprendre</span><button type="button" class="rdel" data-resumedel="' + esc(s.id) + '" aria-label="Retirer de Reprendre" title="Retirer de Reprendre">&times;</button></div><div class="meta"><b>' + esc(s.name) + '</b><span>' + esc(s._r) + '</span></div></a>';
}
function removeResume(id) {
  var r = readResume(); delete r[id];
  try { localStorage.setItem(RESUMEKEY, JSON.stringify(r)); } catch (e) {}
}
function clearResume() {
  try { localStorage.removeItem(RESUMEKEY); } catch (e) {}
}
function resumeWatch(id) {
  var s = byId(id), r = readResume()[id]; if (!s || !r) return;
  if (isMovie(s)) { saveResume(s.id); play(s.sources, s.name, defaultSrc(s.sources), "", null, s.downloads, s.id); } else playEp(s, r.si, r.n);
}
/* ===== Épisodes vus, nouveautés, ma liste (tout reste dans le navigateur) ===== */
var SEENKEY = "noir.seen", LISTKEY = "noir.list", NEWDAYS = 2, NEWSERIESDAYS = 15;
function readSeen() { var v = readJSON(SEENKEY, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
function epKey(se, ep) { return se.number + "x" + ep.number; }
function isSeen(sid, se, ep) { var m = readSeen()[sid]; return !!(m && m[epKey(se, ep)]); }
function setSeenMany(sid, se, on, onlyEp) {
  var all = readSeen(), m = all[sid] || {};
  (se.episodes || []).forEach(function (ep) {
    if (onlyEp && ep !== onlyEp) return;
    if (on) m[epKey(se, ep)] = 1; else delete m[epKey(se, ep)];
  });
  if (Object.keys(m).length) all[sid] = m; else delete all[sid];
  try { localStorage.setItem(SEENKEY, JSON.stringify(all)); } catch (e) { toast("Stockage plein ou bloqué par le navigateur"); }
}
function setSeen(sid, se, ep, on) { setSeenMany(sid, se, on, ep); }
function markCurSeen() {
  var n = cur.nav && cur.nav.eps; if (!n) return;
  var se = n.s.seasons[n.si], ep = se && (se.episodes || []).filter(function (x) { return String(x.number) === String(n.num); })[0];
  if (ep) setSeen(n.s.id, se, ep, true);
}
/* Un épisode est « nouveau » s'il est sorti dans les NEWDAYS derniers jours */
function isRecent(d) {
  if (!d) return false;
  var t = new Date(d + "T00:00:00").getTime(); if (isNaN(t)) return false;
  var age = (Date.now() - t) / 864e5;
  return age >= 0 && age <= NEWDAYS;
}
/* Dernier épisode récent, avec source et pas encore vu (sert au badge des affiches) */
function newEpisode(s) {
  if (!s || isMovie(s)) return null;
  var seen = readSeen()[s.id] || {}, best = null;
  (s.seasons || []).forEach(function (se) {
    (se.episodes || []).forEach(function (ep) {
      if (!isRecent(ep.air_date) || !(ep.sources || []).length || seen[epKey(se, ep)]) return;
      if (!best || ep.air_date > best.ep.air_date) best = { se: se, ep: ep };
    });
  });
  return best;
}
/* Série qui vient de sortir (1er épisode il y a moins de NEWSERIESDAYS jours, au moins une source) :
   « Nouveau » si tous les épisodes sortent en 1 jour (saison entière d'un coup), sinon « Nouvelle série » */
function newSeries(s) {
  if (!s || isMovie(s)) return "";
  var ds = [], src = false;
  (s.seasons || []).forEach(function (se) {
    (se.episodes || []).forEach(function (ep) {
      if (ep.air_date) { var t = new Date(ep.air_date + "T00:00:00").getTime(); if (!isNaN(t)) ds.push(t); }
      if ((ep.sources || []).length) src = true;
    });
  });
  if (!ds.length || !src) return "";
  var min = Math.min.apply(null, ds), max = Math.max.apply(null, ds), age = (Date.now() - min) / 864e5;
  if (age < 0 || age > NEWSERIESDAYS) return "";
  return ds.length > 1 && (max - min) / 864e5 <= 1 ? "Nouveau" : "Nouvelle série";
}
/* Filtre « Nouvelles séries » : les séries qui viennent de sortir (badge Nouvelle série / Nouveau) + les séries encore EN COURS même si elles ont dépassé les NEWSERIESDAYS jours (au moins une source). Le badge sur l'affiche, lui, ne change pas. */
function newSeriesFilter(s) {
  if (!s || isMovie(s)) return false;
  if (newSeries(s)) return true;
  return ongoing(s) && (s.seasons || []).some(function (se) { return (se.episodes || []).some(function (ep) { return (ep.sources || []).length; }); });
}
/* Drama asiatique : K (Corée), J (Japon), C (Chine), T (Taïwan).
   1) pays d'origine TMDB si la fiche l'a (KR, JP, CN, TW), 2) sinon l'écriture du titre original :
   hangul = K, kana = J, caractères chinois seuls = C. Hors films, animation, télé-réalité, talk-show,
   documentaire et actualités. */
var DRAMA = { K: "K-drama", J: "J-drama", C: "C-drama", T: "T-drama" };
function dramaType(s) {
  if (!s || isMovie(s)) return "";
  var bad = /animation|r[eé]alit|talk|documentaire|actualit|news|reality|documentary/i;
  if ((s.genres || []).some(function (g) { return bad.test(String(g)); })) return "";
  var cc = [].concat(s.origin_country || []).map(function (x) { return String(x).toUpperCase(); });
  var map = { KR: "K", JP: "J", CN: "C", TW: "T", TH: "T" };
  for (var i = 0; i < cc.length; i++) if (map[cc[i]]) return map[cc[i]];
  var n = String(s.original_name || ""), lang = String(s.original_language || "").toLowerCase();
  if (/[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/.test(n) || lang === "ko") return "K";
  if (/[\u3040-\u30FF]/.test(n) || lang === "ja") return "J";
  if (/[\u0E00-\u0E7F]/.test(n) || lang === "th") return "T";
  if (/[\u4E00-\u9FFF]/.test(n) || lang === "zh") return "C";
  return "";
}
function isKdrama(s) { return dramaType(s) === "K"; }
function dramaTypes(list) { var seen = {}; list.forEach(function (s) { var d = dramaType(s); if (d) seen[d] = 1; }); return ["K", "J", "C", "T"].filter(function (d) { return seen[d]; }); }
function kdBadge(s) { var d = dramaType(s); return d ? '<span class="kd kd-' + d + '">' + DRAMA[d] + '</span>' : ""; }
function novBadge(s, above) {
  var l = newSeries(s); if (!l) return "";
  return '<span class="nov"' + (above != null ? ' style="top:' + (8 + 22 * above) + 'px"' : '') + '>' + esc(l) + '</span>';
}
function newBadge(label) { return '<span class="new"><i></i>' + esc(label) + '</span>'; }
function readList() { var l = readJSON(LISTKEY, []); return Array.isArray(l) ? l.map(String) : []; }
function inList(id) { return readList().indexOf(String(id)) > -1; }
function toggleList(id) {
  var l = readList(), k = l.indexOf(String(id));
  if (k > -1) l.splice(k, 1); else l.unshift(String(id));
  try { localStorage.setItem(LISTKEY, JSON.stringify(l)); } catch (e) { toast("Stockage plein ou bloqué par le navigateur"); }
  return k === -1;
}
function listItems() { return readList().map(function (id) { return byId(id); }).filter(inScope); }   /* Ma liste : propre à chaque espace (site principal / BL) */
/* Met à jour la fiche en place après un changement « vu », sans tout redessiner */
function refreshSeen(s) {
  var seen = readSeen()[s.id] || {};
  var blocks = document.querySelectorAll("details.season"), nk = nextUp(s, seen);
  (s.seasons || []).forEach(function (se, i) {
    var d = blocks[i]; if (!d) return;
    var rows = d.querySelectorAll(".epc"), cnt = 0, all = true, eps = se.episodes || [];
    eps.forEach(function (ep, k) {
      var on = !!seen[epKey(se, ep)];
      if (on) cnt++; else all = false;
      var row = rows[k]; if (!row) return;
      row.classList.toggle("seen", on);
      var b = row.querySelector(".seenbtn");
      if (b) { b.innerHTML = seenBtnInner(on); b.classList.toggle("on", on); }
      row.classList.toggle("next", nk === i + "|" + k);
      var title = row.querySelector("b"), nb = title && title.querySelector(".new"), fresh = !on && isRecent(ep.air_date);
      if (nb && !fresh) nb.remove();
      else if (!nb && fresh && title) title.insertAdjacentHTML("beforeend", " " + newBadge("Nouveau"));
    });
    var pg = d.querySelector(".sprog i"); if (pg) pg.style.width = Math.round(100 * cnt / Math.max(1, eps.length)) + "%";
    var im = d.querySelector("summary i");
    if (im) im.textContent = eps.length + " ÉPISODES" + (cnt ? " · " + cnt + " VUS" : "");
    var sb = d.querySelector("[data-seenseason]");
    if (sb) sb.textContent = all && eps.length ? "Tout marquer non vu" : "Tout marquer comme vu";
  });
  var tags = document.querySelector(".detail .tags");
  if (tags) {
    var badge = tags.querySelector(".new"), ne = newEpisode(s);
    if (badge && !ne) badge.remove();
    else if (!badge && ne) {
      var first = Array.prototype.filter.call(tags.children, function (c) { return !c.className; })[0];
      if (first) first.insertAdjacentHTML("beforebegin", newBadge("Nouvel épisode")); else tags.insertAdjacentHTML("beforeend", newBadge("Nouvel épisode"));
    }
  }
}

function rail(title, list, href, fn, extra) {
  return '<section class="wrap rail-sec"><div class="section-head"><h2>' + esc(title) + '</h2>' + (href ? '<a class="more" href="' + href + '">Tout voir</a>' : '') + (extra || '') + '</div><div class="railwrap"><div class="rail">' + list.slice(0, 14).map(fn || card).join("") + '</div>' + arrows("data-rail") + '</div></section>';
}

function emptyBox(title, text, btn) {
  return '<div class="wrap"><div class="empty"><h1>' + title + '</h1><p>' + text + '</p>' + (btn || "") + '</div></div>';
}

/* Carrousel de l'accueil : les 4 titres les plus populaires du moment (tendances TMDB de la semaine) */
var heroTimer = null, TRENDKEY = "noir.trendAt";
function popularPicks(n) {
  return scoped().sort(function (a, b) {
    return (b.trend || 0) - (a.trend || 0) || (b.pop || 0) - (a.pop || 0) ||
      (parseFloat(b.rating) || 0) - (parseFloat(a.rating) || 0) || (b.addedAt || 0) - (a.addedAt || 0);
  }).slice(0, n);
}
/* En mode admin, avec la clé TMDB : met à jour le score « tendance » de chaque fiche (au plus toutes les 6 h).
   Le score est enregistré dans le catalogue, donc les visiteurs le voient après publication. */
function refreshTrending() {
  if (!ADMIN || !getToken()) return Promise.resolve(false);
  var last = 0; try { last = +localStorage.getItem(TRENDKEY) || 0; } catch (e) {}
  if (Date.now() - last < 6 * 3600 * 1000) return Promise.resolve(false);
  var jobs = [];
  ["movie", "tv"].forEach(function (ty) {
    [1, 2, 3].forEach(function (pg) {
      jobs.push(tmdb("/trending/" + ty + "/week", { page: pg }).then(function (r) { return { ty: ty, pg: pg, res: r.results || [] }; }).catch(function () { return null; }));
    });
  });
  return Promise.all(jobs).then(function (all) {
    var score = {}, got = 0;
    all.forEach(function (x) {
      if (!x) return; got++;
      x.res.forEach(function (it, k) { score[(x.ty === "movie" ? "m" : "") + it.id] = 100 - ((x.pg - 1) * 20 + k); });
    });
    if (!got) return false;
    var changed = false;
    db.forEach(function (s) { var v = score[String(s.id)] || 0; if ((s.trend || 0) !== v) { s.trend = v; changed = true; } });
    try { localStorage.setItem(TRENDKEY, String(Date.now())); } catch (e) {}
    if (changed) persist();
    return changed;
  }).catch(function () { return false; });
}
/* Passe une image TMDB (w500, w1280…) en pleine résolution */
function hq(u, isBackdrop) { return String(u || "").replace(/\/t\/p\/(?:w\d+|original)\//, "/t/p/" + (isBackdrop ? (window.innerWidth <= 700 ? "w780" : "w1280") : "w780") + "/"); }
function hqb(h) { return hq(h.backdrop || h.poster, !!h.backdrop); }
/* Miniature de carte : w500 -> w342 (assez net même en 3x sur une carte de 130px) */
function th(u) { return String(u || "").replace("/t/p/w500/", "/t/p/w342/"); }
function heroSlide(h, on) {
  return '<div class="hslide' + (on ? " on" : "") + '"><div class="bg" style="background-image:url(\'' + esc(hqb(h)) + '\')"></div><div class="wrap">' +
    '<div class="tags">' + (langLabel(h) ? '<span class="lang">' + esc(langLabel(h)) + '</span>' : '') + (newEpisode(h) ? newBadge("Nouvel épisode") : '') + [isMovie(h) ? "Film" : "Série", h.year, (h.genres || []).slice(0, 3).join(" / ")].filter(Boolean).map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + '</div>' +
    '<h1>' + esc(h.name) + '</h1><p>' + esc(h.overview || "") + '</p>' +
    '<div class="row"><button class="btn" data-watch="' + esc(h.id) + '">' + PLAYICON + '<span>Regarder</span></button><a class="btn ghost" href="/serie/' + esc(h.id) + '">Voir la fiche</a></div></div></div>';
}
function startHero() {
  clearInterval(heroTimer); heroTimer = null;
  var hero = document.querySelector(".hero"); if (!hero) return;
  var slides = Array.prototype.slice.call(hero.querySelectorAll(".hslide"));
  var dots = Array.prototype.slice.call(hero.querySelectorAll(".hdots button"));
  if (slides.length < 2) return;
  var cur = 0;
  function go(n) {
    cur = (n + slides.length) % slides.length;
    slides.forEach(function (s, k) { s.classList.toggle("on", k === cur); });
    dots.forEach(function (d, k) { d.classList.toggle("on", k === cur); });
  }
  function arm() {
    clearInterval(heroTimer);
    heroTimer = setInterval(function () {
      if (!document.body.contains(hero)) { clearInterval(heroTimer); heroTimer = null; return; }
      if (!document.hidden) go(cur + 1);
    }, 10000);
  }
  dots.forEach(function (d) { d.addEventListener("click", function () { go(+d.dataset.i); arm(); }); });
  arm();
}

/* ===== Carrousel de l'accueil : le Head admin choisit les fiches et leur ordre (publié dans catalog.json > hero) ===== */
var HEROKEY = "noir.hero", HERO = readJSON(HEROKEY, null), heroEditing = false, heroDraft = [], HERO_MAX = 6;
function heroSave() { try { localStorage.setItem(HEROKEY, JSON.stringify(HERO)); } catch (e) {} }
function adoptHero(data) {
  if (!data || Array.isArray(data) || !("hero" in data)) return;
  var r = data.hero;
  if (!r || typeof r !== "object" || !Array.isArray(r.ids)) return;
  if (!ADMIN || !HERO || (+r.at || 0) >= (+HERO.at || 0)) { HERO = { ids: r.ids.map(String).slice(0, HERO_MAX), at: +r.at || 0 }; heroSave(); }
}
/* Fiches du carrousel : celles choisies par le Head admin (si elles existent encore), sinon les plus populaires */
function heroPicks() {
  var out = [];
  if (!BLMODE) ((HERO && HERO.ids) || []).forEach(function (id) { var s = byId(id); if (s && !s.bl && out.indexOf(s) < 0) out.push(s); });
  return out.length ? out : popularPicks(4);
}
function heroEditor() {
  var all = sortedDb().slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  var opts = function (sel) {
    return all.map(function (x) { return '<option value="' + esc(x.id) + '"' + (String(sel) === String(x.id) ? " selected" : "") + '>' + esc(x.name) + (x.year ? " (" + esc(x.year) + ")" : "") + (isMovie(x) ? " · film" : "") + '</option>'; }).join("");
  };
  var n = heroDraft.length;
  var rows = heroDraft.map(function (id, i) {
    return '<div class="herorow"><span class="n">' + (i + 1) + '</span><select class="hero-sel" data-i="' + i + '" aria-label="Titre ' + (i + 1) + '">' + opts(id) + '</select>' +
      '<button type="button" class="btn small ghost" data-hero="up" data-i="' + i + '"' + (i === 0 ? " disabled" : "") + ' aria-label="Monter">↑</button>' +
      '<button type="button" class="btn small ghost" data-hero="down" data-i="' + i + '"' + (i === n - 1 ? " disabled" : "") + ' aria-label="Descendre">↓</button>' +
      '<button type="button" class="btn small danger" data-hero="rm" data-i="' + i + '"' + (n <= 1 ? " disabled" : "") + ' aria-label="Retirer">✕</button></div>';
  }).join("");
  return '<section class="wrap team"><div class="teambox edit heroedit"><div class="in"><div class="tags"><span class="lang">Carrousel de l\'accueil</span></div>' +
    '<p class="note" style="margin:0">Choisis les titres du carrousel et leur ordre (' + HERO_MAX + ' maximum). « Mode automatique » remet les titres les plus populaires du moment.</p>' + rows +
    (n < HERO_MAX ? '<div class="row"><button type="button" class="btn ghost" data-hero="add">+ Ajouter un titre</button></div>' : '') +
    '<div class="row"><button class="btn" type="button" data-hero="save">Enregistrer</button><button class="btn ghost" type="button" data-hero="cancel">Annuler</button><button class="btn ghost" type="button" data-hero="auto">Mode automatique</button></div></div></div></section>';
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-hero]"); if (!b || !isHead()) return;
  var a = b.dataset.hero, i = +b.dataset.i, t;
  if (a === "edit") { heroDraft = heroPicks().map(function (s) { return String(s.id); }); heroEditing = true; viewHome(); return; }
  if (a === "cancel") { heroEditing = false; viewHome(); return; }
  if (a === "add") {
    var free = sortedDb().filter(function (x) { return heroDraft.indexOf(String(x.id)) < 0; })[0];
    if (free && heroDraft.length < HERO_MAX) heroDraft.push(String(free.id));
    viewHome(); return;
  }
  if (a === "rm") { if (heroDraft.length > 1) heroDraft.splice(i, 1); viewHome(); return; }
  if (a === "up" && i > 0) { t = heroDraft[i - 1]; heroDraft[i - 1] = heroDraft[i]; heroDraft[i] = t; viewHome(); return; }
  if (a === "down" && i < heroDraft.length - 1) { t = heroDraft[i + 1]; heroDraft[i + 1] = heroDraft[i]; heroDraft[i] = t; viewHome(); return; }
  if (a === "auto") {
    HERO = { ids: [], at: Date.now() }; heroSave(); heroEditing = false;
    toast(autoSyncOn() ? "Carrousel remis en automatique." : "Carrousel remis en automatique. Clique sur « Publier » pour l'appliquer à tout le monde.");
    markDirty(); viewHome(); return;
  }
  if (a === "save") {
    var ids = []; heroDraft.forEach(function (id) { if (ids.indexOf(id) < 0 && byId(id)) ids.push(id); });
    HERO = { ids: ids, at: Date.now() }; heroSave(); heroEditing = false;
    toast(autoSyncOn() ? "Carrousel enregistré." : "Carrousel enregistré. Clique sur « Publier » pour que tout le monde le voie.");
    markDirty(); viewHome();
  }
});
document.addEventListener("change", function (e) {
  var sel = e.target.closest && e.target.closest(".hero-sel");
  if (sel && isHead()) heroDraft[+sel.dataset.i] = sel.value;
});

/* ===== Sélection de l'équipe (modifiable par le Head admin, publiée dans catalog.json > team) ===== */
var TEAMKEY = "noir.team", TEAM = readJSON(TEAMKEY, null), teamEditing = false;
function teamSave() { try { localStorage.setItem(TEAMKEY, JSON.stringify(TEAM)); } catch (e) {} }
function adoptTeam(data) {
  if (!data || Array.isArray(data) || !("team" in data)) return;
  var r = data.team;
  if (!r || typeof r !== "object") return;
  if (!ADMIN || !TEAM || (+r.at || 0) >= (+TEAM.at || 0)) { TEAM = { id: String(r.id || ""), text: String(r.text || ""), at: +r.at || 0 }; teamSave(); }
}
function teamBlock() {
  var head = isHead(), s = TEAM && TEAM.id ? byId(TEAM.id) : null;
  if (!s && !head) return "";
  var badge = '<div class="tags"><span class="lang">Sélection de l\'équipe</span></div>';
  if (head && teamEditing) {
    var opts = sortedDb().slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); }).map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (TEAM && String(TEAM.id) === String(x.id) ? " selected" : "") + '>' + esc(x.name) + (x.year ? " (" + esc(x.year) + ")" : "") + (isMovie(x) ? " · film" : "") + '</option>';
    }).join("");
    return '<section class="wrap team"><div class="teambox edit"><div class="in">' + badge +
      '<label>Titre mis en avant<select id="team-sel">' + opts + '</select></label>' +
      '<label>Texte (facultatif, sinon le synopsis)<textarea id="team-txt" maxlength="400">' + esc(TEAM && TEAM.text || "") + '</textarea></label>' +
      '<div class="row"><button class="btn" type="button" data-team="save">Enregistrer</button><button class="btn ghost" type="button" data-team="cancel">Annuler</button>' + (s ? '<button class="btn danger" type="button" data-team="remove">Retirer</button>' : '') + '</div></div></div></section>';
  }
  if (!s) return '<section class="wrap team"><div class="teambox empty"><div class="in">' + badge + '<p>Aucun titre mis en avant pour le moment.</p><div class="row"><button class="btn" type="button" data-team="edit">Choisir un titre</button></div></div></div></section>';
  var chips = [isMovie(s) ? "Film" : "Série", s.year, s.rating ? "★ " + s.rating : "", (s.genres || []).slice(0, 3).join(" / "), isMovie(s) && s.runtime ? s.runtime + " min" : ""].filter(Boolean);
  return '<section class="wrap team"><div class="teambox"><div class="bg" style="background-image:url(\'' + esc(hqb(s)) + '\')"></div><div class="in">' +
    '<div class="tags"><span class="lang">Sélection de l\'équipe</span>' + chips.map(function (c) { return "<span>" + esc(c) + "</span>"; }).join("") + '</div>' +
    '<h2>' + esc(s.name) + '</h2>' +
    '<p>' + esc((TEAM && TEAM.text) || s.overview || "") + '</p>' +
    '<div class="row"><a class="btn" href="/serie/' + esc(s.id) + '">Voir la fiche</a>' + (head ? '<button class="btn ghost" type="button" data-team="edit">Modifier</button>' : '') + '</div></div></div></section>';
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-team]"); if (!b || !isHead()) return;
  var a = b.dataset.team;
  if (a === "edit") { teamEditing = true; viewHome(); return; }
  if (a === "cancel") { teamEditing = false; viewHome(); return; }
  if (a === "remove") { TEAM = { id: "", text: "", at: Date.now() }; teamSave(); teamEditing = false; toast(autoSyncOn() ? "Sélection retirée." : "Sélection retirée. Publie le catalogue pour l'appliquer à tout le monde."); markDirty(); viewHome(); return; }
  if (a === "save") {
    var sel = $("#team-sel"), tx = $("#team-txt");
    TEAM = { id: sel ? sel.value : "", text: tx ? tx.value.trim() : "", at: Date.now() }; teamSave(); teamEditing = false;
    toast(autoSyncOn() ? "Sélection enregistrée." : "Sélection enregistrée. Clique sur « Publier » pour que tout le monde la voie.");
    markDirty();
    viewHome();
  }
});

/* ===== Annonce en haut du site : modifiable depuis /panel, publiée dans catalog.json > announce ===== */
var ANNKEY = "noir.announce", ANNSEEN = "noir.announceClosed", ANN = readJSON(ANNKEY, null);
var ANNKINDS = { info: "Info", "new": "Nouveauté", maint: "Maintenance" };
function annSave() { try { localStorage.setItem(ANNKEY, JSON.stringify(ANN)); } catch (e) {} }
function annClosed() { try { return localStorage.getItem(ANNSEEN) || ""; } catch (e) { return ""; } }
function annSafeLink(u) { u = String(u || "").trim(); return /^https?:\/\//i.test(u) || /^\/(?!\/)/.test(u) ? u : ""; }
function annInner(a, closable) {
  var l = annSafeLink(a.link), ext = /^https?:/i.test(l);
  return '<span class="atag">' + esc(ANNKINDS[a.kind] || "Info") + '</span><span class="atx">' + esc(a.text) +
    (l ? '<a href="' + esc(l) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(a.label || "En savoir plus") + '</a>' : '') + '</span>' +
    (closable ? '<button type="button" class="ax" data-annclose aria-label="Fermer l\'annonce">&times;</button>' : '');
}
function paintAnnounce() {
  var el = $("#announce"); if (!el) return;
  var a = ANN, show = !!(a && a.on && a.text && a.id !== annClosed());
  if (!show) { el.hidden = true; el.innerHTML = ""; el.className = "ann"; el.dataset.sig = ""; return; }
  var sig = [a.id, a.kind, a.text, a.link, a.label].join("|");
  if (el.dataset.sig === sig && !el.hidden) return;
  el.dataset.sig = sig; el.className = "ann k-" + a.kind; el.innerHTML = annInner(a, true); el.hidden = false;
}
function adoptAnnounce(data) {
  var r = data && !Array.isArray(data) ? data.announce : null;
  if (r && typeof r === "object") {
    if (!ADMIN || !ANN || (+r.at || 0) >= (+ANN.at || 0)) {
      ANN = { on: !!r.on, text: String(r.text || "").slice(0, 300), kind: Object.prototype.hasOwnProperty.call(ANNKINDS, r.kind) ? r.kind : "info", link: String(r.link || "").slice(0, 300), label: String(r.label || "").slice(0, 40), id: String(r.id || ""), at: +r.at || 0 };
      annSave();
    }
  }
  paintAnnounce();
}
function readAnnFields() {
  var v = function (id) { var x = $("#" + id); return x ? x.value.trim() : ""; };
  var k = v("ann-kind");
  return { text: v("ann-text").slice(0, 300), kind: Object.prototype.hasOwnProperty.call(ANNKINDS, k) ? k : "info", link: v("ann-link"), label: v("ann-label").slice(0, 40) };
}
function annPreview() {
  var el = $("#ann-prev"); if (!el) return;
  var f = readAnnFields();
  if (!f.text) { el.hidden = true; return; }
  el.className = "ann prev k-" + f.kind; el.innerHTML = annInner(f, false); el.hidden = false;
}
function annSection() {
  var a = ANN || { on: false, text: "", kind: "info", link: "", label: "" }, live = !!(a.on && a.text);
  var opts = Object.keys(ANNKINDS).map(function (k) { return '<option value="' + k + '"' + (a.kind === k ? " selected" : "") + '>' + esc(ANNKINDS[k]) + '</option>'; }).join("");
  return pnCard("mega", "Annonce du site" + pnPill(live, "Affichée", "Masquée"), 'Bandeau tout en haut du site (nouvelle saison, maintenance, nouveau serveur…). Les visiteurs peuvent le fermer ; il revient s\'il est mis à jour ou réaffiché. Statut actuel : <b>' + (live ? "affichée" : "masquée") + '</b>.',
    '<label class="f"><span>Message (300 caractères maximum)</span><textarea id="ann-text" maxlength="300" style="min-height:80px" placeholder="Ex. La saison 2 de … est disponible !">' + esc(a.text) + '</textarea></label>' +
    '<div class="pn3">' +
    '<label class="f"><span>Type</span><select id="ann-kind">' + opts + '</select></label>' +
    '<label class="f"><span>Lien (facultatif)</span><input type="text" id="ann-link" maxlength="300" placeholder="/serie/123 ou https://…" value="' + esc(a.link || "") + '"></label>' +
    '<label class="f"><span>Texte du lien</span><input type="text" id="ann-label" maxlength="40" placeholder="En savoir plus" value="' + esc(a.label || "") + '"></label></div>' +
    '<p class="note">Aperçu :</p><div class="ann prev" id="ann-prev" hidden></div>' +
    '<div class="row"><button class="btn" type="button" data-ann="publish">' + pnIco("mega") + '<span>' + (live ? "Mettre à jour" : "Afficher l'annonce") + '</span></button>' + (live ? '<button class="btn ghost" type="button" data-ann="hide">' + pnIco("lock") + '<span>Masquer</span></button>' : '') + '</div>', 3);
}
document.addEventListener("input", function (e) { if (e.target.id && e.target.id.indexOf("ann-") === 0) annPreview(); });
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-annclose]")) {
    try { localStorage.setItem(ANNSEEN, ANN ? ANN.id : ""); } catch (er) {}
    paintAnnounce(); return;
  }
  var b = e.target.closest("[data-ann]"); if (!b || !ADMIN) return;
  var act = b.dataset.ann, f = readAnnFields(), cur = ANN || {};
  if (act === "publish" && !f.text) { toast("Écris un message pour l'annonce."); return; }
  if (f.link && !annSafeLink(f.link)) { toast("Le lien doit commencer par https:// ou par /"); return; }
  ANN = { on: act === "publish", text: f.text, kind: f.kind, link: f.link, label: f.label, id: act === "publish" ? String(Date.now()) : (cur.id || ""), at: Date.now() };
  annSave(); paintAnnounce();
  toast(act === "publish" ? (autoSyncOn() ? "Annonce affichée." : "Annonce enregistrée. Clique sur « Publier » pour que tout le monde la voie.") : (autoSyncOn() ? "Annonce masquée." : "Annonce masquée. Clique sur « Publier » pour l'appliquer."));
  markDirty(); viewPanel();
});

/* ===== Notifications : cloche de l'en-tête + « Notifier pour un nouvel épisode » (fiche) + infos envoyées par le Head admin =====
   Rien n'est stocké sur un serveur :
   - le suivi des séries et les notifications d'épisode restent sur l'appareil du visiteur ;
   - une notification d'épisode part quand un LIEN (source) apparaît sur un épisode que le visiteur n'avait pas encore (la date de sortie ne compte pas) ;
   - les infos du Head admin voyagent dans catalog.json > inbox, comme l'annonce. */
var NSUBKEY = "noir.notif.subs", NITEMKEY = "noir.notif.items", NREADKEY = "noir.notif.read", NGONEKEY = "noir.notif.gone", NSINCEKEY = "noir.notif.since", INBOXKEY = "noir.inbox";
var INBOX = readJSON(INBOXKEY, null) || { at: 0, items: [] };
if (!INBOX || !Array.isArray(INBOX.items)) INBOX = { at: 0, items: [] };
var NICONS = {
  "bell": '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  "bell-ring": '<path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M22 8c0-2.3-.8-4.3-2-6"/><path d="M2 8c0-2.3.8-4.3 2-6"/>',
  "bell-off": '<path d="M8.7 3A6 6 0 0 1 18 8a21.3 21.3 0 0 0 .6 5"/><path d="M17 17H3s3-2 3-9a4.67 4.67 0 0 1 .3-1.7"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/><path d="m2 2 20 20"/>',
  "checks": '<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>',
  "tv": '<rect x="2" y="7" width="20" height="15" rx="2"/><path d="m17 2-5 5-5-5"/>',
  "info": '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  "sparkles": '<path d="M9.9 15.5A2 2 0 0 0 8.5 14.1l-6.1-1.6a.5.5 0 0 1 0-1l6.1-1.6A2 2 0 0 0 9.9 8.5l1.6-6.1a.5.5 0 0 1 1 0l1.6 6.1a2 2 0 0 0 1.4 1.4l6.1 1.6a.5.5 0 0 1 0 1l-6.1 1.6a2 2 0 0 0-1.4 1.4l-1.6 6.1a.5.5 0 0 1-1 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/>',
  "wrench": '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.8-3.8a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>',
  "megaphone": '<path d="m3 11 18-5v12L3 14v-3z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>',
  "send": '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  "trash": '<path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  "x": '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
};
var NKIND = { info: "info", "new": "sparkles", maint: "wrench" };
function nsvg(name, cls) { return '<svg' + (cls ? ' class="' + cls + '"' : '') + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (NICONS[name] || "") + '</svg>'; }
function nSave(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
function nArr(k) { var a = readJSON(k, []); return Array.isArray(a) ? a : []; }
function nSubs() { var o = readJSON(NSUBKEY, {}); return o && typeof o === "object" && !Array.isArray(o) ? o : {}; }
var NSINCE = (function () { var t = +readJSON(NSINCEKEY, 0) || 0; if (!t) { t = Date.now(); nSave(NSINCEKEY, t); } return t; })();

/* suivi d'une série */
function nIsSub(id) { return !!nSubs()[String(id)]; }
function nLinked(s) {
  var k = [];
  (s.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { if ((ep.sources || []).length) k.push(epKey(se, ep)); }); });
  return k;
}
function nToggleSub(id) {
  var subs = nSubs(), k = String(id), s = byId(id);
  if (subs[k]) { delete subs[k]; nSave(NSUBKEY, subs); return false; }
  subs[k] = { known: s ? nLinked(s) : [], at: Date.now() };   /* photo de ce qui a déjà un lien : seuls les liens posés ensuite préviennent */
  nSave(NSUBKEY, subs);
  return true;
}
function nTextOf(n) {
  if (n.kind === "request") return "Ta demande de " + (n.media === "movie" ? "film" : "série") + " « " + n.name + " » a été complétée.";
  var e = n.eps || [];
  if (e.length === 1) { var p = String(e[0]).split("x"); return (+p[0] === 0 ? "Épisode spécial " : "Saison " + p[0] + " · Épisode ") + p[1] + " : un lien vient d'être ajouté."; }
  return e.length + " nouveaux épisodes ont un lien.";
}
function nSystemNotify(n) {
  try {
    if (!document.hidden || !("Notification" in window) || Notification.permission !== "granted") return;
    var nn = new Notification(n.name, { body: nTextOf(n), tag: n.id });
    nn.onclick = function () { window.focus(); go("/serie/" + n.sid); nn.close(); };
  } catch (e) {}
}
function nAskPermission() { try { if ("Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch (e) {} }
/* compare les liens actuels de chaque série suivie avec ce que le visiteur connaît déjà */
function notifScan() {
  var subs = nSubs(), items = nArr(NITEMKEY), changed = false, fresh = [];
  Object.keys(subs).forEach(function (id) {
    var s = byId(id); if (!s || isMovie(s)) return;
    var cur = nLinked(s), known = Array.isArray(subs[id].known) ? subs[id].known : [];
    var add = cur.filter(function (k) { return known.indexOf(k) < 0; });
    if (!add.length) return;
    subs[id].known = known.concat(add); changed = true;
    var n = { id: "ep:" + id + ":" + Date.now(), kind: "episode", sid: String(id), name: s.name, eps: add.slice(0, 60), at: Date.now(), read: false };
    items.unshift(n); fresh.push(n);
  });
  /* demandes que j'ai faites : le titre est maintenant au catalogue */
  var mine = nMyReqs(), ch2 = false;
  mine.forEach(function (r) {
    if (!r || r.done) return;
    var f = myReqFiche(r); if (!f) return;
    r.done = true; ch2 = true; changed = true;
    var n = { id: "rq:" + r.k + ":" + Date.now(), kind: "request", sid: String(f.id), name: f.name, media: isMovie(f) ? "movie" : "tv", poster: f.poster || "", at: Date.now(), read: false };
    items.unshift(n); fresh.push(n);
  });
  if (ch2) nSave(MYREQKEY, mine);
  if (changed) { nSave(NSUBKEY, subs); nSave(NITEMKEY, items.slice(0, 60)); }
  fresh.forEach(nSystemNotify);
}

/* infos envoyées par le Head admin (catalog.json > inbox) */
function nCleanMsg(m) {
  if (!m || typeof m !== "object" || !m.id) return null;
  return { id: String(m.id).slice(0, 40), kind: Object.prototype.hasOwnProperty.call(ANNKINDS, m.kind) ? m.kind : "info", title: String(m.title || "").slice(0, 80), text: String(m.text || "").slice(0, 400), link: String(m.link || "").slice(0, 300), label: String(m.label || "").slice(0, 40), badge: String(m.badge || "").slice(0, 30), body: String(m.body || "").slice(0, 3000), close: String(m.close || "").slice(0, 24), at: +m.at || 0 };
}
function adoptInbox(data) {
  var r = data && !Array.isArray(data) ? data.inbox : null;
  if (r && Array.isArray(r.items)) {
    if (!ADMIN || !INBOX.at || (+r.at || 0) >= (+INBOX.at || 0)) {
      INBOX = { at: +r.at || 0, items: r.items.map(nCleanMsg).filter(Boolean).slice(0, 30) };
      nSave(INBOXKEY, INBOX);
    }
  }
}
function nMsgs() {
  var gone = nArr(NGONEKEY), old = Date.now() - 30 * 864e5;
  return (INBOX.items || []).filter(function (m) { return gone.indexOf(m.id) < 0 && (!m.at || m.at > old); });
}
function nAll() {
  var rd = nArr(NREADKEY), list = nArr(NITEMKEY).map(function (n) { return { type: n.kind === "request" ? "rq" : "ep", id: n.id, at: n.at || 0, read: !!n.read, n: n }; });
  nMsgs().forEach(function (m) { list.push({ type: "msg", id: m.id, at: m.at || 0, read: rd.indexOf(m.id) > -1 || (m.at || 0) < NSINCE, m: m }); });
  list.sort(function (a, b) { return b.at - a.at; });
  return list;
}
function nAgo(t) {
  if (!t) return "";
  var m = Math.round(Math.max(0, Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return "il y a " + m + " min";
  var h = Math.round(m / 60); if (h < 24) return "il y a " + h + " h";
  var j = Math.round(h / 24); if (j < 8) return "il y a " + j + " j";
  try { return new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "short" }); } catch (e) { return ""; }
}
function nItemHTML(x) {
  var rm = '<button type="button" class="nx" data-nrm="' + esc(x.id) + '" aria-label="Supprimer la notification" title="Supprimer">' + nsvg("x") + '</button>';
  if (x.type === "rq") {
    var q = x.n;
    return '<div class="nitem lk rq' + (x.read ? "" : " unread") + '"><span class="ni nposter">' + (q.poster ? '<img src="' + esc(th(q.poster)) + '" alt="" loading="lazy">' : nsvg("checks")) + '</span><span class="nt"><b>' + esc(q.name) + '</b><p>' + esc(nTextOf(q)) + '</p><small>' + esc(nAgo(q.at)) + ' · Ouvrir la fiche</small></span>' + rm +
      '<a class="nstretch" href="/serie/' + esc(q.sid) + '" data-nopen="' + esc(x.id) + '" aria-label="' + esc(q.name + " : ouvrir la fiche") + '"></a></div>';
  }
  if (x.type === "ep") {
    var n = x.n;
    return '<div class="nitem lk' + (x.read ? "" : " unread") + '"><span class="ni">' + nsvg("tv") + '</span><span class="nt"><b>' + esc(n.name) + '</b><p>' + esc(nTextOf(n)) + '</p><small>' + esc(nAgo(n.at)) + '</small></span>' + rm +
      '<a class="nstretch" href="/serie/' + esc(n.sid) + '" data-nopen="' + esc(x.id) + '" aria-label="' + esc(n.name + " : ouvrir la fiche") + '"></a></div>';
  }
  var m = x.m, l = annSafeLink(m.link), ext = /^https?:/i.test(l);
  return '<div class="nitem' + (x.read ? "" : " unread") + '" data-nmsg="' + esc(x.id) + '"><span class="ni">' + nsvg(NKIND[m.kind] || "info") + '</span><span class="nt"><b>' + esc(m.title || ANNKINDS[m.kind] || "Info") + '</b><p>' + esc(m.text) + '</p>' +
    (l ? '<a class="nlink" href="' + esc(l) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + ' data-nopen="' + esc(x.id) + '">' + esc(m.label || "En savoir plus") + '</a>' : '') +
    '<small>' + esc(nAgo(m.at)) + ' · Ouvrir</small></span>' + rm + '</div>';
}
function nRenderBox(list) {
  var box = $("#nbox"); if (!box) return;
  list = list || nAll();
  var un = list.filter(function (x) { return !x.read; }).length, subs = Object.keys(nSubs()).length;
  var html = '<div class="nh"><h2>Notifications</h2>' + (un ? '<button type="button" data-nreadall>' + nsvg("checks") + 'Tout lire</button>' : '') + '</div>' +
    (list.length ? '<div class="nl2">' + list.map(nItemHTML).join("") + '</div>'
      : '<div class="nempty">' + nsvg("bell-off") + '<b>Rien pour l\'instant</b><p>Sur la fiche d\'une série, touche « Notifier pour un nouvel épisode » : tu seras prévenu ici dès qu\'un lien est posté.</p></div>') +
    '<div class="nf"><span>' + subs + (subs > 1 ? " séries suivies" : " série suivie") + '</span>' + (list.length ? '<button type="button" data-nclear>Tout effacer</button>' : '') + '</div>';
  if (box.dataset.sig === html) return;
  box.dataset.sig = html; box.innerHTML = html;
}
function notifPaint() {
  var list = nAll(), un = list.filter(function (x) { return !x.read; }).length;
  var b = $("#nbadge"); if (b) { b.hidden = !un; b.textContent = un > 9 ? "9+" : String(un); }
  var bell = $("#notifbtn"); if (bell) bell.setAttribute("aria-label", un ? "Notifications (" + un + (un > 1 ? " non lues)" : " non lue)") : "Notifications");
  var box = $("#nbox"); if (box && !box.hidden) nRenderBox(list);
}
function notifRefresh() { try { notifScan(); } catch (e) {} notifPaint(); }
function nMarkRead(id) {
  var items = nArr(NITEMKEY), hit = false;
  items.forEach(function (n) { if (n.id === id && !n.read) { n.read = true; hit = true; } });
  if (hit) nSave(NITEMKEY, items);
  var rd = nArr(NREADKEY); if (rd.indexOf(id) < 0 && (INBOX.items || []).some(function (m) { return m.id === id; })) { rd.push(id); nSave(NREADKEY, rd.slice(-100)); }
}
function nMarkAllRead() {
  var items = nArr(NITEMKEY); items.forEach(function (n) { n.read = true; }); nSave(NITEMKEY, items);
  var rd = nArr(NREADKEY); nMsgs().forEach(function (m) { if (rd.indexOf(m.id) < 0) rd.push(m.id); }); nSave(NREADKEY, rd.slice(-100));
}
function nOpen(on) {
  var box = $("#nbox"), btn = $("#notifbtn"); if (!box || !btn || on === !box.hidden) return;
  box.hidden = !on; btn.classList.toggle("on", on); btn.setAttribute("aria-expanded", on ? "true" : "false");
  if (on) { box.dataset.sig = ""; nRenderBox(); } else { nMarkAllRead(); notifPaint(); }
}
function notifBtnHTML(s) {
  var on = nIsSub(s.id);
  return '<button class="btn ghost' + (on ? " on" : "") + '" type="button" data-notify="' + esc(s.id) + '" aria-pressed="' + (on ? "true" : "false") + '">' + nsvg("bell", "off") + nsvg("bell-ring", "onl") + '<span>' + (on ? "Notifications activées" : "Notifier pour un nouvel épisode") + '</span></button>';
}
document.addEventListener("click", function (e) {
  var t = e.target;
  var nb = t.closest("[data-notify]");
  if (nb) {
    var on = nToggleSub(nb.dataset.notify);
    nb.classList.toggle("on", on); nb.setAttribute("aria-pressed", on ? "true" : "false");
    nb.querySelector("span").textContent = on ? "Notifications activées" : "Notifier pour un nouvel épisode";
    if (on) { nAskPermission(); toast("C'est noté : tu seras prévenu dès qu'un lien est posté pour un nouvel épisode."); } else toast("Notifications désactivées pour cette série.");
    notifPaint(); return;
  }
  if (t.closest("#notifbtn")) { $("header.top").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false"); nOpen($("#nbox").hidden); return; }
  var box = $("#nbox"); if (!box || box.hidden) return;
  if (!t.isConnected) return;
  if (!t.closest("#notifwrap")) { nOpen(false); return; }
  if (t.closest("[data-nreadall]")) { nMarkAllRead(); notifPaint(); return; }
  var rm = t.closest("[data-nrm]");
  if (rm) { nRemove(rm.dataset.nrm); notifPaint(); return; }
  if (t.closest("[data-nclear]")) {
    if (!window.confirm("Effacer toutes les notifications ?")) return;
    nSave(NITEMKEY, []);
    var g2 = nArr(NGONEKEY); (INBOX.items || []).forEach(function (m) { if (g2.indexOf(m.id) < 0) g2.push(m.id); }); nSave(NGONEKEY, g2.slice(-100));
    notifPaint(); return;
  }
  var op = t.closest("[data-nopen]");
  if (op) { nMarkRead(op.dataset.nopen); nOpen(false); return; }
  var it = t.closest("[data-nmsg]"); if (it) { var mid = it.dataset.nmsg; nMarkRead(mid); it.classList.remove("unread"); var mm = (INBOX.items || []).filter(function (x) { return x.id === mid; })[0]; if (mm) { nOpen(false); nInfoShow(mm); } }
});
/* supprimer une notification (bouton X ou glissement) */
function nRemove(id) {
  if (/^(ep|rq):/.test(String(id))) nSave(NITEMKEY, nArr(NITEMKEY).filter(function (n) { return n.id !== id; }));
  else { var g = nArr(NGONEKEY); if (g.indexOf(id) < 0) g.push(id); nSave(NGONEKEY, g.slice(-100)); }
}
/* glisser une notification vers la gauche ou la droite (au doigt) pour la supprimer ; le X reste disponible */
var NSW = null, nSwipeAt = 0;
document.addEventListener("pointerdown", function (e) {
  if (e.pointerType === "mouse" || !e.target.closest) return;
  var it = e.target.closest("#nbox .nitem"); if (!it || e.target.closest(".nx")) return;
  var x = it.querySelector(".nx");
  NSW = { el: it, x: e.clientX, y: e.clientY, dx: 0, on: false, id: x ? x.dataset.nrm : "" };
});
document.addEventListener("pointermove", function (e) {
  if (!NSW) return;
  var dx = e.clientX - NSW.x, dy = e.clientY - NSW.y;
  if (!NSW.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { NSW = null; return; }
    if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { NSW.on = true; NSW.el.style.transition = "none"; try { NSW.el.setPointerCapture(e.pointerId); } catch (x) {} } else return;
  }
  NSW.dx = dx; NSW.el.style.transform = "translateX(" + dx + "px)"; NSW.el.style.opacity = String(1 - Math.min(.75, Math.abs(dx) / 260));
});
function nSwipeEnd() {
  if (!NSW) return;
  var w = NSW; NSW = null; if (!w.on) return;
  nSwipeAt = Date.now();
  var el = w.el, far = Math.abs(w.dx) > Math.min(110, el.offsetWidth * .35);
  if (far && w.id) {
    el.style.transition = "transform .22s ease, opacity .22s ease";
    el.style.transform = "translateX(" + (w.dx > 0 ? "" : "-") + "110%)"; el.style.opacity = "0";
    setTimeout(function () { nRemove(w.id); notifPaint(); }, 220);
  } else { el.style.transition = "transform .2s ease, opacity .2s ease"; el.style.transform = ""; el.style.opacity = ""; }
}
document.addEventListener("pointerup", nSwipeEnd); document.addEventListener("pointercancel", nSwipeEnd);
document.addEventListener("click", function (e) {
  if (Date.now() - nSwipeAt < 450 && e.target.closest && e.target.closest("#nbox .nitem")) { e.preventDefault(); e.stopPropagation(); }
}, true);
document.addEventListener("keydown", function (e) {
  if (e.key !== "Escape") return;
  var box = $("#nbox"); if (box && !box.hidden) { nOpen(false); var b = $("#notifbtn"); if (b) b.focus(); }
});
/* Visiteurs : s'ils suivent des séries, on relit le catalogue de temps en temps pour les prévenir sans qu'ils rechargent la page */
var nPolling = false, nLastPoll = Date.now();
function notifPoll() {
  if (ADMIN || PREVIEW || nPolling || document.hidden || (!Object.keys(nSubs()).length && !nMyReqs().some(function (r) { return r && !r.done; })) || Date.now() - nLastPoll < 60000) return;
  nPolling = true; nLastPoll = Date.now();
  loadCatalog().then(function () { nPolling = false; }, function () { nPolling = false; });
}
setInterval(notifPoll, 180000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) notifPoll(); });

/* Head admin : envoyer une info dans la boîte de notifications de tout le monde.
   Au clic dans la cloche, le message s'ouvre dans une fenêtre du même style que « Infos du site ». Tout est modifiable. */
var INBOX_EDIT = "";
function nFmt(t) {
  var inl = function (x) { return esc(x).replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>"); };
  var out = [], list = [];
  var flush = function () { if (list.length) { out.push('<ul class="nlist">' + list.map(function (x) { return "<li>" + inl(x) + "</li>"; }).join("") + "</ul>"); list = []; } };
  String(t || "").replace(/\r/g, "").split("\n").forEach(function (ln) {
    var l = ln.trim(), m;
    if (!l) { flush(); return; }
    if ((m = l.match(/^[-•*]\s+(.+)$/))) { list.push(m[1]); return; }
    flush();
    if ((m = l.match(/^#{1,3}\s+(.+)$/))) out.push("<h3>" + inl(m[1]) + "</h3>");
    else out.push("<p>" + inl(l) + "</p>");
  });
  flush();
  return out.join("");
}
function nInfoShow(m) {
  var d = $("#ninfo");
  if (!d) {
    d = document.createElement("dialog"); d.id = "ninfo"; d.setAttribute("aria-labelledby", "ninfo-t");
    d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-ninfo-x]") || e.target.closest("a[href]")) d.close(); });
    document.body.appendChild(d);
  }
  var l = annSafeLink(m.link), ext = /^https?:/i.test(l);
  d.innerHTML = '<div class="wbox">' + (m.badge ? '<span class="beta">' + esc(m.badge) + '</span>' : '') +
    '<h2 id="ninfo-t">' + esc(m.title || ANNKINDS[m.kind] || "Info") + '</h2>' + nFmt(m.body || m.text) +
    '<div class="nbtns">' + (l ? '<a class="btn" href="' + esc(l) + '"' + (ext ? ' target="_blank" rel="noopener noreferrer"' : '') + '>' + esc(m.label || "En savoir plus") + '</a>' : '') +
    '<button class="btn' + (l ? ' ghost' : '') + '" type="button" data-ninfo-x>' + esc(m.close || "Compris") + '</button></div></div>';
  if (d.showModal && !d.open) d.showModal();
}
function inboxRead(f) {
  var g = function (id) { var el = f.querySelector("#" + id); return el ? el.value.trim() : ""; };
  var body = g("in-body"), text = g("in-text");
  if (!text && body) {
    var first = body.split("\n").map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^#/.test(x); })[0] || "";
    text = first.replace(/^[-•*]\s+/, "").replace(/\*\*/g, "").slice(0, 140);
  }
  return nCleanMsg({ id: "p", kind: g("in-kind"), title: g("in-title"), badge: g("in-badge"), text: text, body: body, link: g("in-link"), label: g("in-label"), close: g("in-close"), at: 0 });
}
var INBOX_TPL = {
  badge: "Nouveautés", title: "Nouveautés du site", kind: "new",
  text: "Bandes-annonces sur les fiches et 3 nouveaux thèmes : Clair, Rouge & noir, Bleu & blanc.",
  body: "## Bandes-annonces\n- Un bouton « ▶ Bande-annonce » apparaît sur les fiches, au-dessus du titre\n- Un lecteur fait maison : commandes au survol, barre de progression, volume, plein écran\n- Raccourcis : Espace (lecture/pause), ← → (±5 s), M (son), F (plein écran)\n- Plusieurs vidéos par fiche (bande-annonce, teaser) avec des vignettes pour changer\n\n## Thèmes\n- Va dans Paramètres > Général > Apparence\n- 4 choix : Noir, Clair, Rouge & noir, Bleu & blanc\n- Ton choix est gardé sur ton appareil\n\nBon visionnage !",
  close: "Compris"
};
function inboxSection() {
  var items = INBOX.items || [];
  var ed = INBOX_EDIT ? items.filter(function (m) { return m.id === INBOX_EDIT; })[0] : null;
  if (!ed) INBOX_EDIT = "";
  var v = function (k) { return ed ? esc(ed[k] || "") : ""; };
  var opts = Object.keys(ANNKINDS).map(function (k) { return '<option value="' + k + '"' + (ed && ed.kind === k ? " selected" : "") + '>' + esc(ANNKINDS[k]) + '</option>'; }).join("");
  var sent = items.length ? items.map(function (m) {
    return '<div class="hrow"><span class="ni">' + nsvg(NKIND[m.kind] || "info") + '</span><div><b>' + esc(m.title || ANNKINDS[m.kind] || "Info") + '</b><span>' + esc(m.text) + (m.at ? ' · ' + esc(nAgo(m.at)) : '') + '</span></div>' +
      '<span class="hacts"><button class="btn ghost small" type="button" data-inboxedit="' + esc(m.id) + '">' + nsvg("send") + '<span>Modifier</span></button>' +
      '<button class="btn danger small" type="button" data-inboxdel="' + esc(m.id) + '" title="Retirer pour tout le monde">' + nsvg("trash") + '<span>Retirer</span></button></span></div>';
  }).join("") : '<p class="note" style="margin:0">Aucune info envoyée pour l\'instant.</p>';
  var grid = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px';
  return '<form id="inboxsend" class="hsend"><h3 class="note hl" style="margin:0;text-transform:uppercase;letter-spacing:.08em">' + nsvg("megaphone") + (ed ? 'Modifier une info' : 'Envoyer une info (cloche)') + '</h3>' +
    '<p class="note" style="margin:0">Le message arrive dans la cloche de tous les visiteurs. Au clic, il s\'ouvre dans une fenêtre du même style que « Infos du site ». Les épisodes, eux, préviennent tout seuls ceux qui ont activé « Notifier pour un nouvel épisode ».</p>' +
    '<div style="' + grid + '"><label class="f"><span>Badge au-dessus du titre (facultatif)</span><input type="text" id="in-badge" maxlength="30" autocomplete="off" placeholder="Ex. Nouveautés" value="' + v("badge") + '"></label>' +
    '<label class="f"><span>Type (icône de la cloche)</span><select id="in-kind">' + opts + '</select></label></div>' +
    '<label class="f"><span>Titre</span><input type="text" id="in-title" maxlength="80" autocomplete="off" placeholder="Ex. Nouveautés du site" value="' + v("title") + '"></label>' +
    '<label class="f"><span>Message court (affiché dans la cloche, 400 caractères maximum)</span><textarea id="in-text" maxlength="400" style="min-height:70px" placeholder="Ex. Bandes-annonces et nouveaux thèmes !">' + v("text") + '</textarea></label>' +
    '<label class="f"><span>Contenu de la fenêtre (facultatif)</span><textarea id="in-body" maxlength="3000" style="min-height:200px" placeholder="Le texte complet qui s\'affiche quand on ouvre la notification">' + v("body") + '</textarea></label>' +
    '<p class="hint">Une ligne = un paragraphe. Commence une ligne par « - » pour une liste, par « ## » pour un sous-titre, et mets un mot entre ** ** pour le mettre en gras. Si ce champ est vide, la fenêtre affiche le message court.</p>' +
    '<div style="' + grid + '"><label class="f"><span>Lien (facultatif)</span><input type="text" id="in-link" maxlength="300" autocomplete="off" placeholder="/serie/123 ou https://…" value="' + v("link") + '"></label>' +
    '<label class="f"><span>Texte du lien</span><input type="text" id="in-label" maxlength="40" autocomplete="off" placeholder="En savoir plus" value="' + v("label") + '"></label>' +
    '<label class="f"><span>Texte du bouton « fermer »</span><input type="text" id="in-close" maxlength="24" autocomplete="off" placeholder="Compris" value="' + v("close") + '"></label></div>' +
    '<div class="hbtns"><button class="btn" type="submit">' + nsvg("send") + '<span>' + (ed ? 'Enregistrer les modifications' : 'Envoyer') + '</span></button>' +
    '<button class="btn ghost" type="button" data-inboxpreview="1"><span>Aperçu</span></button>' +
    (ed ? '<button class="btn ghost" type="button" data-inboxcancel="1"><span>Annuler</span></button>' : '<button class="btn ghost" type="button" data-inboxtpl="1"><span>Modèle : nouveautés</span></button>') + '</div>' +
    '<div class="hsent"><h3 class="note hl" style="margin:10px 0 0;text-transform:uppercase;letter-spacing:.08em">Déjà envoyées (' + items.length + ')</h3>' + sent + '</div></form>';
}
document.addEventListener("submit", function (e) {
  if (e.target.id !== "inboxsend") return;
  e.preventDefault();
  if (!headOk()) return;
  var link = e.target.querySelector("#in-link").value.trim();
  var m = inboxRead(e.target);
  if (!m || (!m.text && !m.body)) { toast("Écris un message à envoyer."); return; }
  if (link && !annSafeLink(link)) { toast("Le lien doit commencer par https:// ou par /"); return; }
  var now = Date.now(), items = INBOX.items || [], was = INBOX_EDIT;
  if (was) {
    var old = items.filter(function (x) { return x.id === was; })[0];
    m.id = was; m.at = old ? old.at : now;
    items = items.map(function (x) { return x.id === was ? m : x; });
  } else { m.id = String(now); m.at = now; items = [m].concat(items).slice(0, 30); }
  INBOX = { at: now, items: items }; INBOX_EDIT = "";
  nSave(INBOXKEY, INBOX); notifPaint();
  toast(autoSyncOn() ? (was ? "Info modifiée." : "Info envoyée.") : "Info enregistrée. Clique sur « Publier » pour que tout le monde la reçoive.");
  markDirty(); viewHead();
});
document.addEventListener("click", function (e) {
  var t = e.target;
  if (!t.closest) return;
  var d = t.closest("[data-inboxdel]");
  if (d) {
    if (!headOk()) return;
    if (!window.confirm("Retirer cette info pour tout le monde ?")) return;
    var now = Date.now();
    INBOX = { at: now, items: (INBOX.items || []).filter(function (m) { return m.id !== d.dataset.inboxdel; }) };
    if (INBOX_EDIT === d.dataset.inboxdel) INBOX_EDIT = "";
    nSave(INBOXKEY, INBOX); notifPaint(); markDirty(); viewHead();
    return;
  }
  if (!headOk()) return;
  var ed = t.closest("[data-inboxedit]");
  if (ed) { INBOX_EDIT = ed.dataset.inboxedit; viewHead(); var f = $("#inboxsend"); if (f) f.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
  if (t.closest("[data-inboxcancel]")) { INBOX_EDIT = ""; viewHead(); return; }
  var pv = t.closest("[data-inboxpreview]");
  if (pv) { var m = inboxRead(pv.closest("form")); if (!m || (!m.text && !m.body)) { toast("Écris un message pour voir l'aperçu."); return; } nInfoShow(m); return; }
  var tp = t.closest("[data-inboxtpl]");
  if (tp) {
    var fm = tp.closest("form"), map = { "in-badge": "badge", "in-title": "title", "in-kind": "kind", "in-text": "text", "in-body": "body", "in-close": "close" };
    Object.keys(map).forEach(function (id) { var el = fm.querySelector("#" + id); if (el) el.value = INBOX_TPL[map[id]]; });
    toast("Modèle chargé : modifie ce que tu veux, clique sur Aperçu, puis Envoyer.");
  }
});

/* ===== Sauvegardes : copie de catalog.json dans backups/ du dépôt GitHub avant chaque publication ===== */
var BKDIR = "backups", BKMAX = 30, BKGAP = 10 * 60000, BKKEY = "noir.lastBackup";
function bkDirUrl(gi) { return "https://api.github.com/repos/" + gi.repo + "/contents/" + BKDIR; }
function bkStamp(d) { var z = function (n) { return (n < 10 ? "0" : "") + n; }; return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + "_" + z(d.getHours()) + "-" + z(d.getMinutes()) + "-" + z(d.getSeconds()); }
function bkLabel(name) {
  var m = /^catalog-(\d{4})-(\d{2})-(\d{2})_(\d{2})-(\d{2})/.exec(name);
  return m ? m[3] + "/" + m[2] + "/" + m[1] + " " + m[4] + ":" + m[5] : name;
}
function bkList(gi) {
  return fetch(bkDirUrl(gi) + "?ref=" + encodeURIComponent(gi.branch), { headers: ghHeaders(), cache: "no-store" }).then(function (r) {
    if (r.status === 404) return [];
    if (!r.ok) throw ghErr(r);
    return r.json();
  }).then(function (a) {
    return (Array.isArray(a) ? a : []).filter(function (f) { return /^catalog-.*\.json$/.test(f.name); }).sort(function (x, y) { return x.name < y.name ? 1 : -1; });
  });
}
function bkPrune(gi) {
  bkList(gi).then(function (l) {
    return l.slice(BKMAX).reduce(function (p, f) {
      return p.then(function () { return fetch(bkDirUrl(gi) + "/" + f.name, { method: "DELETE", headers: ghHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ message: "Nettoyage des anciennes sauvegardes", sha: f.sha, branch: gi.branch }) }); });
    }, Promise.resolve());
  }).catch(function () {});
}
/* src = le catalog.json actuellement en ligne, juste avant qu'on l'écrase. Synchro auto : au plus une copie toutes les 10 min ; clic sur « Publier » : toujours. */
function ghBackup(gi, src, tried, opts) {
  if (tried || !src) return Promise.resolve();
  var n = Array.isArray(src) ? src.length : (src.series ? src.series.length : 0);
  if (!n) return Promise.resolve();
  if (!(opts && opts.manual) && Date.now() - (+readJSON(BKKEY, 0) || 0) < BKGAP) return Promise.resolve();
  var name = "catalog-" + bkStamp(new Date()) + "-" + myId() + ".json";
  var body = { message: "Sauvegarde avant publication (" + myId() + ")", content: btoa(unescape(encodeURIComponent(JSON.stringify(src)))), branch: gi.branch };
  return fetch(bkDirUrl(gi) + "/" + name, { method: "PUT", headers: ghHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(body) }).then(function (r) {
    if (!r.ok) throw ghErr(r);
    try { localStorage.setItem(BKKEY, String(Date.now())); } catch (e) {}
  }).catch(function () { toast("Sauvegarde avant publication impossible : la publication continue"); });
}
function bkSection() {
  if (!isHead()) return "";
  return pnCard("db", "Sauvegardes", 'Avant chaque publication, la version en ligne de catalog.json est copiée dans le dossier backups/ du dépôt (toujours quand tu cliques sur « Publier », au plus une toutes les 10 min en synchro auto). Les ' + BKMAX + ' dernières sont gardées.',
    '<div id="bk-box"><p class="note">Chargement…</p></div>', 2);
}
function bkRender() {
  var box = $("#bk-box"); if (!box) return;
  var gi = ghParse(ghRepo());
  if (!gi || !ghToken()) { box.innerHTML = '<p class="note" style="margin:0">Lie ton dépôt avec « GitHub » pour activer les sauvegardes.</p>'; return; }
  bkList(gi).then(function (l) {
    var b = $("#bk-box"); if (!b) return;
    b.innerHTML = l.length ? '<div class="jlist">' + l.slice(0, 10).map(function (f) {
      return '<div class="jrow" style="align-items:center"><span class="jt">' + esc(bkLabel(f.name)) + '</span><span class="jb" style="flex:1"><small>' + esc(f.name) + '</small></span><button type="button" class="btn small ghost" data-bkrestore="' + esc(f.name) + '">Restaurer</button></div>';
    }).join("") + '</div>' : '<p class="note" style="margin:0">Aucune sauvegarde pour l\'instant : la première sera créée à la prochaine publication.</p>';
  }).catch(function (e) { var b = $("#bk-box"); if (b) b.innerHTML = '<p class="note" style="margin:0">Impossible de lister les sauvegardes (' + esc(e && e.message ? e.message : "GitHub") + ').</p>'; });
}
function bkRestore(gi, name) {
  var raw = ghHeaders({ Accept: "application/vnd.github.raw+json" }), main = ghUrl(gi) + "?ref=" + encodeURIComponent(gi.branch);
  return Promise.all([
    fetch(bkDirUrl(gi) + "/" + encodeURIComponent(name) + "?ref=" + encodeURIComponent(gi.branch), { headers: raw, cache: "no-store" }),
    fetch(main, { headers: raw, cache: "no-store" }),
    fetch(main, { headers: ghHeaders(), cache: "no-store" })
  ]).then(function (rs) {
    if (!rs[0].ok) throw ghErr(rs[0]);
    return Promise.all([rs[0].json(), rs[1].ok ? rs[1].json() : {}, rs[2].ok ? rs[2].json() : null]);
  }).then(function (x) {
    var obj = Array.isArray(x[0]) ? { series: x[0] } : x[0], current = x[1], cur = x[2];
    if (!obj || !Array.isArray(obj.series)) throw new Error("Sauvegarde illisible");
    var curList = Array.isArray(current) ? current : (current && current.series) || [];
    return ghBackup(gi, current, 0, { manual: true }).then(function () {
      var keep = {}, gone = [];
      obj.series.forEach(function (f) { if (f && f.id != null) keep[String(f.id)] = 1; });
      curList.concat(db).forEach(function (f) { if (f && f.id != null && !keep[String(f.id)]) gone.push(String(f.id)); });
      obj.deletedFiches = uniq((obj.deletedFiches || []).map(String).concat(gone));
      obj.refreshAt = Date.now();
      var body = { message: "Restauration de " + name + " (" + myId() + ")", content: btoa(unescape(encodeURIComponent(JSON.stringify(obj, null, 2)))), branch: gi.branch };
      if (cur && cur.sha) body.sha = cur.sha;
      return fetch(ghUrl(gi), { method: "PUT", headers: ghHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(body) }).then(function (r) { if (!r.ok) throw ghErr(r); return obj; });
    });
  });
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-bkrestore]"); if (!b || !isHead()) return;
  var name = b.dataset.bkrestore, gi = ghParse(ghRepo()); if (!gi || !ghToken()) return;
  if (!window.confirm("Restaurer « " + name + " » ?\n\nLe catalogue en ligne sera remplacé par cette copie (l'état actuel est sauvegardé juste avant). Les fiches ajoutées depuis sont retirées, et les autres admins rechargent leur page automatiquement.")) return;
  b.disabled = true; toast("Restauration…");
  bkRestore(gi, name).then(function (obj) {
    var old = {}; db.forEach(function (f) { old[String(f.id)] = f; });
    db = obj.series.map(normalize);
    db.forEach(function (f) { var o = old[String(f.id)]; if (o) keepDl(f, o); });
    tombSave([]); linkTombSave([]); reviveClear();
    rtombSave({ links: obj.deletedLinks || [], fiches: (obj.deletedFiches || []).map(String) });
    persist();
    try { localStorage.setItem(RFSEEN, JSON.stringify(obj.refreshAt)); localStorage.setItem(RFKEY, JSON.stringify(obj.refreshAt)); } catch (er) {}
    toast("Sauvegarde restaurée ✓");
    if (curPath() === "/panel") viewPanel();
  }).catch(function (er) { b.disabled = false; toast("Restauration impossible : " + (er && er.message ? er.message : "erreur")); });
});

/* ordre aléatoire de la rangée « Séries » : change à chaque ouverture du site, mais reste stable quand l'accueil se redessine */
var shufKey = {};
function shuffleStable(arr) {
  return arr.slice().sort(function (a, b) {
    var ka = shufKey[a.id] = shufKey[a.id] || Math.random(), kb = shufKey[b.id] = shufKey[b.id] || Math.random();
    return ka - kb;
  });
}
/* ===== Crédits + VIP : état (avant les préférences, pour que applyPrefs le voie) ===== */
var CREDKEY = "noir.credits", CREDITS = readJSON(CREDKEY, null);
var VIPKEY = "noir.vip", VIPREGKEY = "noir.vipreg", VIPPLAINKEY = "noir.vipplain";
var VIPREG = readJSON(VIPREGKEY, null), VIP = readJSON(VIPKEY, null);
var VIPTHEMES = { gold: "#0b0905", rose: "#0d0509", emerald: "#04100b", ice: "#04101a", fire: "#0f0602", silver: "#08080a", lime: "#070d02" };
var CREDDEFAULT = "# Développeur et fondateur\nMeyriuu\n\n# Uploadeurs\nMeyriuu\nNebula\n\n# Merci\n> Un grand merci à tous ceux qui soutiennent DramaByM.";
function hex2rgb(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
function rgb2hex(a) { return "#" + a.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return ("0" + v.toString(16)).slice(-2); }).join(""); }
function mixc(a, b, t) { return a.map(function (v, i) { return v + (b[i] - v) * t; }); }
/* fond choisi par un VIP : on l'assombrit si besoin (le site est pensé pour un fond sombre) et on en déduit les panneaux et les lignes */
function bgVars(hex) {
  var c = hex2rgb(hex), l = .299 * c[0] + .587 * c[1] + .114 * c[2];
  if (l > 56) c = c.map(function (v) { return v * 56 / l; });
  return { bg: rgb2hex(c), panel: rgb2hex(mixc(c, [255, 255, 255], .04)), s0: rgb2hex(mixc(c, [0, 0, 0], .25)), s1: rgb2hex(mixc(c, [255, 255, 255], .09)), line: rgb2hex(mixc(c, [255, 255, 255], .15)) };
}
function vipNorm(c) { var n = String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); return n.indexOf("VIP") === 0 ? n : "VIP" + n; }
function vipHash(c) { return sha256("dramabym-vip:" + vipNorm(c)); }
function vipGen() {
  var A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789", b = new Uint8Array(8), t = "";
  (window.crypto || window.msCrypto).getRandomValues(b);
  for (var i = 0; i < 8; i++) t += A.charAt(b[i] % A.length);
  return "VIP-" + t.slice(0, 4) + "-" + t.slice(4);
}
function isVip() {
  if (ADMIN) return true;
  if (!VIP || !VIP.h) return false;
  if (VIPREG && Array.isArray(VIPREG.items)) return VIPREG.items.some(function (x) { return x.h === VIP.h; });
  return true;
}
/* ===== Paramètres (enregistrés sur l'appareil) ===== */
var PREFKEY = "noir.prefs";
var PREFS = (function () {
  var p = readJSON(PREFKEY, {}); if (!p || typeof p !== "object" || Array.isArray(p)) p = {};
  return { glow: !!p.glow, hideBL: !!p.hideBL, noanim: !!p.noanim, hideTips: !!p.hideTips, hideLang: !!p.hideLang, hideLive: !!p.hideLive, hideNew: !!p.hideNew, hideNov: !!p.hideNov, rememberPlayer: !!p.rememberPlayer, theme: (["red", "blue", "violet", "gold", "rose", "emerald", "ice", "fire", "silver", "lime"].indexOf(p.theme) > -1 ? p.theme : ""), accent: (/^#[0-9a-f]{6}$/i.test(p.accent) ? p.accent.toLowerCase() : ""), bgc: (/^#[0-9a-f]{6}$/i.test(p.bgc) ? p.bgc.toLowerCase() : ""), lastPlayer: String(p.lastPlayer || ""), order: Array.isArray(p.order) ? p.order.filter(function (x) { return typeof x === "string"; }) : [] };
})();
function savePrefs() { try { localStorage.setItem(PREFKEY, JSON.stringify(PREFS)); } catch (e) { toast("Stockage plein ou bloqué par le navigateur"); } }
function applyPrefs() {
  var c = document.documentElement.classList;
  c.toggle("noanim", PREFS.noanim); c.toggle("glowon", PREFS.glow); c.toggle("nobl", PREFS.hideBL || !blOpen()); c.toggle("notips", PREFS.hideTips);
  var de = document.documentElement, th = PREFS.theme; if (VIPTHEMES[th] && !isVip()) th = ""; if (th) de.setAttribute("data-theme", th); else de.removeAttribute("data-theme");
  var tm = document.querySelector('meta[name="theme-color"]'); if (tm) tm.setAttribute("content", { blue: "#081a3a", violet: "#05020a", gold: "#0b0905", rose: "#0d0509", emerald: "#04100b", ice: "#04101a", fire: "#0f0602", silver: "#08080a", lime: "#070d02" }[th] || "#000000");
  var st = de.style;
  if (PREFS.accent) { var r = parseInt(PREFS.accent.substr(1, 2), 16), g = parseInt(PREFS.accent.substr(3, 2), 16), bl = parseInt(PREFS.accent.substr(5, 2), 16); st.setProperty("--acc", PREFS.accent); st.setProperty("--on-acc", (0.299 * r + 0.587 * g + 0.114 * bl) > 150 ? "#000" : "#fff"); }
  else { st.removeProperty("--acc"); st.removeProperty("--on-acc"); }
  var vipOn = isVip(), CROWN = '<i class="vipcrown" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/><path d="M5 21.5h14"/></svg></i>';
  document.querySelectorAll(".search").forEach(function (el) { var c = el.querySelector(".vipcrown"); if (vipOn && !c) el.insertAdjacentHTML("afterbegin", CROWN); else if (!vipOn && c) c.remove(); });
  if (PREFS.bgc && isVip()) { var bv = bgVars(PREFS.bgc); st.setProperty("--bg", bv.bg); st.setProperty("--panel", bv.panel); st.setProperty("--s0", bv.s0); st.setProperty("--s1", bv.s1); st.setProperty("--line", bv.line); if (tm) tm.setAttribute("content", bv.bg); }
  else ["--bg", "--panel", "--s0", "--s1", "--line"].forEach(function (k) { st.removeProperty(k); });
  c.toggle("hb-lang", PREFS.hideLang); c.toggle("hb-live", PREFS.hideLive); c.toggle("hb-new", PREFS.hideNew); c.toggle("hb-nov", PREFS.hideNov);
}
/* badges des affiches : quand certains sont cachés, les autres remontent (pas de trou) */
var BADGE_PREFS = [["hideLang", "lang"], ["hideLive", "live"], ["hideNew", "new"], ["hideNov", "nov"]];
function badgesHidden() { return BADGE_PREFS.some(function (b) { return PREFS[b[0]]; }); }
function restackBadges(root, force) {
  if (!force && !badgesHidden()) return;
  var sig = BADGE_PREFS.map(function (b) { return PREFS[b[0]] ? 1 : 0; }).join("");
  (root || document).querySelectorAll(".poster").forEach(function (pst) {
    if (!force && pst.dataset.hb === sig) return;
    var k = 0;
    BADGE_PREFS.forEach(function (b) {
      var el = pst.querySelector("." + b[1]); if (!el || PREFS[b[0]]) return;
      el.style.top = (8 + 22 * k) + "px"; el.style.left = "8px"; el.style.right = "auto"; k++;
    });
    pst.dataset.hb = sig;
  });
}
(function () {
  var q = false;
  function run() { q = false; restackBadges(); }
  new MutationObserver(function () { if (!q && badgesHidden()) { q = true; requestAnimationFrame(run); } }).observe(document.documentElement, { childList: true, subtree: true });
})();
applyPrefs();
function rememberServer() {
  if (!PREFS.rememberPlayer) return;
  var x = (cur.sources || [])[cur.i]; if (!x) return;
  PREFS.lastPlayer = srcKey(x); savePrefs();
}
var HOME_CATS = [
  { id: "resume", label: "Reprendre" }, { id: "fresh", label: "Nouveaux épisodes" }, { id: "newtv", label: "Nouvelles séries" },
  { id: "latest", label: "Derniers ajouts" }, { id: "team", label: "Sélection de l'équipe" }, { id: "series", label: "Séries" },
  { id: "films", label: "Films" }, { id: "mylist", label: "Ma liste" }
];
function catOrder() {
  var ids = HOME_CATS.map(function (c) { return c.id; }), o = [];
  PREFS.order.forEach(function (id) { if (ids.indexOf(id) > -1 && o.indexOf(id) < 0) o.push(id); });
  ids.forEach(function (id) { if (o.indexOf(id) < 0) o.push(id); });
  return o;
}
function catRowsHtml() {
  var o = catOrder();
  return o.map(function (id, k) {
    var c = HOME_CATS.filter(function (x) { return x.id === id; })[0];
    return '<div class="crow" data-cat="' + id + '"><b class="cn">' + (k + 1) + '</b><span class="cl">' + esc(c.label) + '</span>' +
      '<button type="button" class="btn ghost small" data-catmove="up" aria-label="Monter"' + (k === 0 ? " disabled" : "") + '>&uarr;</button>' +
      '<button type="button" class="btn ghost small" data-catmove="down" aria-label="Descendre"' + (k === o.length - 1 ? " disabled" : "") + '>&darr;</button></div>';
  }).join("");
}
var setTab = "general";
var SETTABS = ["general", "badges", "data"], SETLABEL = { general: "Général", badges: "Badges", data: "Données" };
function stSvg(inner) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; }
var ST_ICO = {
  zap: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.4 1 2.5h6c0-1.1.3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  play: '<path d="M7 4v16l13-8z"/>',
  lang: '<path d="M4 5h16v11H9l-5 4z"/>',
  spark: '<path d="M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8"/>',
  live: '<circle cx="12" cy="12" r="2"/><path d="M16.2 7.8a6 6 0 0 1 0 8.4M7.8 16.2a6 6 0 0 1 0-8.4"/>',
  star: '<path d="m12 3 2.6 5.6 6 .8-4.4 4.2 1.1 6L12 16.7l-5.3 2.9 1.1-6L3.4 9.4l6-.8z"/>',
  up: '<path d="M12 15V3M7 8l5-5 5 5M4 21h16"/>',
  down: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7M3 4v5h5"/>'
};
var ST_TABICO = {
  general: '<path d="M4 6h8M16 6h4M4 12h4M12 12h8M4 18h10M18 18h2"/><circle cx="14" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="16" cy="18" r="2"/>',
  badges: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="8" cy="8" r="1.4"/>',
  data: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>'
};
function stSwitch(id, title, desc, on, ico, i) {
  return '<div class="stcard" style="--i:' + i + '"><span class="sti">' + stSvg(ST_ICO[ico]) + '</span><div class="stt"><b>' + esc(title) + '</b><small>' + esc(desc) + '</small></div>' +
    '<button type="button" class="sw' + (on ? " on" : "") + '" role="switch" aria-checked="' + (on ? "true" : "false") + '" aria-label="' + esc(title) + '" data-pref="' + id + '"><i></i></button></div>';
}
function stAction(ico, title, desc, attr, label, ghost, i) {
  return '<div class="stcard" style="--i:' + i + '"><span class="sti">' + stSvg(ST_ICO[ico]) + '</span><div class="stt"><b>' + esc(title) + '</b><small>' + esc(desc) + '</small></div>' +
    '<button type="button" class="btn small' + (ghost ? " ghost" : "") + '" ' + attr + '>' + esc(label) + '</button></div>';
}
function stCount(t) {
  if (t === "general") return ["noanim", "hideTips", "rememberPlayer", "glow", "hideBL", "theme"].filter(function (k) { return PREFS[k]; }).length;
  if (t === "badges") return BADGE_PREFS.filter(function (b) { return PREFS[b[0]]; }).length;
  return USER_KEYS.filter(function (k) { try { return localStorage.getItem(k) != null; } catch (e) { return false; } }).length;
}
var THEMES = [
  ["", "Noir", "Le thème d'origine", "#000", "#fff", "#fff"],
  ["red", "Rouge & noir", "Noir profond, accents rouges", "#000", "#fff", "#e11d2e"],
  ["blue", "Bleu & blanc", "Bleu nuit, texte blanc", "#081a3a", "#fff", "#2f80ff"],
  ["violet", "Noir & violet", "Noir profond, accents violets", "#05020a", "#fff", "#6d28d9"],
  ["gold", "Noir & or", "Réservé aux VIP", "#0b0905", "#fff", "#d4a017", true],
  ["rose", "Noir & rose", "Réservé aux VIP", "#0d0509", "#fff", "#ec4899", true],
  ["emerald", "Noir & émeraude", "Réservé aux VIP", "#04100b", "#fff", "#10b981", true],
  ["ice", "Noir & glace", "Réservé aux VIP", "#04101a", "#fff", "#38bdf8", true],
  ["fire", "Noir & feu", "Réservé aux VIP", "#0f0602", "#fff", "#f97316", true],
  ["silver", "Noir & argent", "Réservé aux VIP", "#08080a", "#fff", "#cbd5e1", true],
  ["lime", "Noir & citron", "Réservé aux VIP", "#070d02", "#fff", "#a3e635", true]
];
function stThemes() {
  return '<div class="stsec"><div class="stlbl">Apparence</div><p class="stnote">Change les couleurs du site. Les affiches gardent leurs couleurs.</p><div class="thgrid" role="radiogroup" aria-label="Thème">' +
    THEMES.map(function (t) {
      var on = (PREFS.theme || "") === t[0];
      return '<button type="button" class="thopt' + (on ? " on" : "") + (t[6] && !isVip() ? " lock" : "") + '" role="radio" aria-checked="' + (on ? "true" : "false") + '" data-theme-set="' + t[0] + '"><span class="thprev" style="background:' + t[3] + '"><i style="width:62%;background:' + t[4] + '"></i><i style="width:34%;background:' + t[5] + '"></i></span><b>' + esc(t[1]) + (t[6] ? ' <em class="thvip">VIP</em>' : '') + '</b><small>' + esc(t[2]) + '</small></button>';
    }).join("") + '</div>' +
    '<div class="stlbl" style="margin-top:18px">Couleur d\'accent</div><p class="stnote">Remplace la couleur d\'accent du thème (boutons, sélections…). Les badges des affiches ne changent pas.</p>' +
    '<div class="row" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><input type="color" id="accpick" value="' + (PREFS.accent || accOfTheme()) + '" aria-label="Choisir la couleur d\'accent" style="width:56px;height:40px;padding:0;border:1px solid var(--line);background:none;cursor:pointer"><button type="button" class="btn ghost small" data-accreset>Couleur du thème</button></div>' +
    '<div class="stlbl" style="margin-top:18px">Couleur de fond <em class="thvip">VIP</em></div><p class="stnote">L\'accent est libre pour tout le monde. Changer aussi la couleur de fond est réservé aux VIP (le fond est assombri si besoin pour que le texte reste lisible).</p>' +
    '<div class="row" style="display:flex;align-items:center;gap:12px;flex-wrap:wrap"><input type="color" id="bgpick" value="' + (PREFS.bgc || bgOfTheme()) + '" aria-label="Choisir la couleur de fond" ' + (isVip() ? '' : 'disabled ') + 'style="width:56px;height:40px;padding:0;border:1px solid var(--line);background:none;' + (isVip() ? 'cursor:pointer' : 'opacity:.4') + '"><button type="button" class="btn ghost small" data-bgreset' + (isVip() ? '' : ' disabled') + '>Fond du thème</button>' + (isVip() ? '' : '<a class="btn small" href="/vip">Débloquer avec un code VIP</a>') + '</div></div>';
}
function bgOfTheme() {
  var v = "", ks = ["--bg", "--panel", "--s0", "--s1", "--line"], st = document.documentElement.style, sv = ks.map(function (k) { return st.getPropertyValue(k); });
  try { ks.forEach(function (k) { st.removeProperty(k); }); v = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(); ks.forEach(function (k, i) { if (sv[i]) st.setProperty(k, sv[i]); }); } catch (e) {}
  if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
  return /^#[0-9a-f]{6}$/i.test(v) ? v : "#000000";
}
document.addEventListener("input", function (e) {
  if (!e.target || e.target.id !== "bgpick" || !isVip()) return;
  PREFS.bgc = String(e.target.value).toLowerCase(); savePrefs(); applyPrefs();
});
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-bgreset]") : null;
  if (!b || !isVip()) return;
  PREFS.bgc = ""; savePrefs(); applyPrefs(); toast("Fond : celui du thème"); stRefresh();
});
function accOfTheme() { var v = ""; try { var st = document.documentElement.style, a = st.getPropertyValue("--acc"), o = st.getPropertyValue("--on-acc"); st.removeProperty("--acc"); st.removeProperty("--on-acc"); v = getComputedStyle(document.documentElement).getPropertyValue("--acc").trim(); if (a) st.setProperty("--acc", a); if (o) st.setProperty("--on-acc", o); } catch (e) {} if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3]; return /^#[0-9a-f]{6}$/i.test(v) ? v : "#ffffff"; }
document.addEventListener("input", function (e) {
  if (!e.target || e.target.id !== "accpick") return;
  PREFS.accent = String(e.target.value).toLowerCase(); savePrefs(); applyPrefs();
});
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-accreset]") : null;
  if (!b) return;
  PREFS.accent = ""; savePrefs(); applyPrefs(); toast("Couleur d'accent : celle du thème"); stRefresh();
});
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-theme-set]") : null;
  if (!b) return;
  if (VIPTHEMES[b.dataset.themeSet] && !isVip()) { toast("Thème réservé aux VIP"); go("/vip"); return; }
  PREFS.theme = b.dataset.themeSet || ""; savePrefs(); applyPrefs();
  Array.prototype.forEach.call(document.querySelectorAll("[data-theme-set]"), function (o) { var on = o === b; o.classList.toggle("on", on); o.setAttribute("aria-checked", on ? "true" : "false"); });
  var nm = THEMES.filter(function (t) { return t[0] === PREFS.theme; })[0]; toast("Thème : " + (nm ? nm[1] : "Noir"));
  stRefresh();
});
/* ===== Paramètres > Données : ID de chaque profil de l'appareil (pour la liste blanche admin) ===== */
function stProfilId() {
  var ps = pfList(), cur = pfCurrent(), wl = pfWhitelist();
  var head = '<div class="stsec"><div class="stlbl">Identifiant de profil</div>';
  if (!ps.length) return head + '<p class="stnote">Aucun profil sur cet appareil. Crée un profil (bouton profil en haut) pour obtenir ton ID.</p></div>';
  var rows = ps.map(function (p) {
    var id = pfMainId(p), on = !!cur && cur.id === p.id;
    var listed = wl.length ? pfIds(p).map(pfCleanId).some(function (x) { return wl.some(function (w) { return w.id === x; }); }) : null;
    var sub = (p.cloud && p.cloud.id ? "Même ID sur tous tes appareils" : "ID propre à cet appareil (pas de sauvegarde en ligne)") + (listed === null ? "" : listed ? " · dans la liste blanche" : " · pas dans la liste blanche");
    return '<div class="pfid-row"><div class="pfid-who"><b>' + esc(p.name) + (on ? ' <span class="pfid-tag">actif</span>' : '') + '</b><small>' + esc(sub) + '</small></div>' +
      '<code class="pfid-code">' + esc(id) + '</code><button type="button" class="btn ghost small" data-pfcopy="' + esc(id) + '">Copier</button></div>';
  }).join("");
  return head + '<p class="stnote">Envoie l\'ID de ton profil au Head admin : s\'il l\'ajoute à la liste blanche, tu pourras te connecter en admin avec ce profil.</p>' + rows + '</div>';
}
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-pfcopy]") : null;
  if (!b) return;
  var txt = b.dataset.pfcopy;
  var done = function () { toast("ID copié : " + txt); };
  if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(txt).then(done, function () { toast(txt); }); return; }
  try { var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0"; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); document.body.removeChild(ta); done(); } catch (er) { toast(txt); }
});
function stBody(t) {
  if (t === "badges") {
    return '<div class="stsec"><div class="stlbl">Badges sur les affiches</div>' +
      '<p class="stnote">Ça ne touche que les affiches (accueil, séries, films, ma liste, recherche…). Sur la fiche d\'un titre, les badges restent affichés.</p>' +
      '<div class="stbadge"><div class="stpvbox"><div class="poster stpv"><span class="lang">VOSTFR</span><span class="live">En cours</span><span class="new"><i></i>Nouvel ép.</span><span class="nov">Nouveau</span><span class="stpvt">Aperçu</span></div></div>' +
      '<div class="stlist">' +
        stSwitch("hideLang", "Cacher le badge VOSTFR / VF", "Le badge de langue en haut de l\'affiche.", PREFS.hideLang, "lang", 0) +
        stSwitch("hideNew", "Cacher le badge Nouvel ép.", "Le badge qui prévient d\'un nouvel épisode à voir.", PREFS.hideNew, "spark", 1) +
        stSwitch("hideLive", "Cacher le badge En cours", "Le badge des séries encore en cours de diffusion.", PREFS.hideLive, "live", 2) +
        stSwitch("hideNov", "Cacher le badge Nouvelle série / Nouveau", "Le badge jaune des titres tout juste ajoutés.", PREFS.hideNov, "star", 3) +
      '</div></div>' +
      '<div class="stbtns"><button type="button" class="btn small" data-badgeall="1">Tout cacher</button><button type="button" class="btn ghost small" data-badgeall="0">Tout afficher</button></div></div>';
  }
  if (t === "data") {
    return stProfilId() + '<div class="stsec"><div class="stlbl">Transfert par code</div>' +
      '<p class="stnote">Passe ta liste, tes épisodes vus, ta reprise de lecture et tes séries suivies sur un autre appareil : génère un code ici, copie-le, puis colle-le dans « Entrer un code » sur l\'autre appareil. Rien n\'est envoyé sur un serveur. Les données de l\'autre appareil sont ajoutées aux tiennes, jamais effacées.</p>' +
      stAction("up", "Générer mon code", "Crée un code à copier.", "data-codegen", "Générer", false, 0) +
      stAction("down", "Entrer un code", "Colle un code reçu depuis un autre appareil.", "data-codeuse", "Entrer", true, 1) +
      '<div class="spanel codebox" id="codebox" hidden><textarea id="codetxt" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="Code de transfert"></textarea><p class="codemsg" id="codemsg" role="status"></p><div class="row"><button type="button" class="btn small" id="codego"></button><button type="button" class="btn ghost small" data-codeclose>Fermer</button></div></div></div>' +
      '<div class="stsec"><div class="stlbl">Sauvegarde</div>' +
      '<p class="stnote">Ta liste, tes épisodes vus, ta reprise de lecture et tes réglages sont enregistrés sur cet appareil. Exporte-les pour les retrouver sur un autre appareil.</p>' +
      stAction("up", "Exporter mes données", "Télécharge un fichier de sauvegarde.", "data-dexport", "Exporter", false, 0) +
      stAction("down", "Importer mes données", "Restaure une sauvegarde exportée avant.", "data-dimport", "Importer", true, 1) +
      '<input type="file" id="dfile" accept="application/json,.json" hidden></div>' +
      '<div class="stsec"><div class="stlbl">Zone sensible</div>' +
      stAction("reset", "Réinitialiser mon compte", "Efface ta liste, tes épisodes vus, ta reprise de lecture et tes réglages sur cet appareil. Impossible à annuler : pense à exporter avant.", "data-dreset", "Réinitialiser", true, 0) + '</div>';
  }
  return stThemes() + '<div class="stsec"><div class="stlbl">Confort</div>' +
    stSwitch("noanim", "Désactiver toutes les animations", "Tout s\'affiche normalement, mais sans mouvement ni transition.", PREFS.noanim, "zap", 0) +
    stSwitch("hideTips", "Cacher le carrousel d\'astuces", "Masque les astuces en bas du lecteur.", PREFS.hideTips, "bulb", 1) +
    stSwitch("rememberPlayer", "Se souvenir du dernier lecteur", "Relance directement le serveur choisi en dernier, quand il est disponible sur le titre.", PREFS.rememberPlayer, "play", 2) +
    stSwitch("glow", "Effets lumineux", "Réactive les grosses lueurs et points de lumière en arrière-plan, partout sur le site. Désactivé par défaut.", PREFS.glow, "bulb", 3) +
    stSwitch("hideBL", "Masquer l\'espace BL", "Retire le bouton BL à côté de la recherche. Tu peux toujours y aller avec l\'adresse /bl.", PREFS.hideBL, "spark", 4) + '</div>' +
    '<div class="stsec"><div class="stlbl">Page d\'accueil</div><p class="stnote">Change l\'ordre des rangées de la page d\'accueil avec les flèches.</p>' +
    '<div class="spanel"><div id="catlist">' + catRowsHtml() + '</div><div class="row"><button type="button" class="btn ghost small" data-catreset>Réinitialiser</button></div></div></div>' +
    '<div class="spanel soon"><p class="note" style="margin:0;padding:16px 20px">D\'autres paramètres arrivent bientôt.</p></div>';
}
function stRefresh() {
  SETTABS.forEach(function (k) { var b = document.querySelector('#settabs [data-settab="' + k + '"] b'); if (b) b.textContent = stCount(k); });
  var pv = document.querySelector(".stpv"); if (pv) restackBadges(pv.parentNode, true);
}
function viewSettings() {
  var tabs = SETTABS.map(function (k) {
    return '<button type="button" class="mlt' + (k === setTab ? " on" : "") + '" role="tab" aria-selected="' + (k === setTab ? "true" : "false") + '" data-settab="' + k + '">' + stSvg(ST_TABICO[k]) + '<span class="l">' + SETLABEL[k] + '</span></button>';
  }).join("");
  $("#app").innerHTML = '<div id="setroot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h9M17 7h3"/><path d="M4 17h3M11 17h9"/><path class="sp" d="M15 4.5v5M9 14.5v5"/></svg>' +
    '<div><h1>Paramètres</h1><p class="note">Enregistrés sur cet appareil</p></div></div>' +
    '<div class="mltabs" id="settabs" data-i="' + SETTABS.indexOf(setTab) + '" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div class="wrap"><div class="stbody" id="setbody">' + stBody(setTab) + '</div></div></div>';
  stRefresh();
}
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-settab]") : null;
  if (t && $("#setroot") && t.dataset.settab !== setTab) {
    setTab = t.dataset.settab;
    var box = $("#settabs"); box.dataset.i = SETTABS.indexOf(setTab);
    box.querySelectorAll(".mlt").forEach(function (b) { var on = b.dataset.settab === setTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
    var body = $("#setbody"); body.innerHTML = stBody(setTab);
    body.classList.remove("mlswap"); void body.offsetWidth; body.classList.add("mlswap");
    stRefresh();
    return;
  }
  var a = e.target.closest ? e.target.closest("[data-badgeall]") : null;
  if (a) {
    var v = a.dataset.badgeall === "1";
    BADGE_PREFS.forEach(function (b) { PREFS[b[0]] = v; });
    savePrefs(); applyPrefs();
    document.querySelectorAll("[data-pref]").forEach(function (sw) { var on = !!PREFS[sw.dataset.pref]; sw.classList.toggle("on", on); sw.setAttribute("aria-checked", on ? "true" : "false"); });
    stRefresh(); restackBadges();
  }
});
document.addEventListener("click", function (e) {
  var sw = e.target.closest("[data-pref]");
  if (sw) {
    var k = sw.dataset.pref; PREFS[k] = !PREFS[k];
    if (k === "rememberPlayer" && !PREFS[k]) PREFS.lastPlayer = "";
    savePrefs(); applyPrefs();
    sw.classList.toggle("on", !!PREFS[k]); sw.setAttribute("aria-checked", PREFS[k] ? "true" : "false");
    stRefresh(); restackBadges();
    return;
  }
  var mv = e.target.closest("[data-catmove]");
  if (mv) {
    var id = mv.closest("[data-cat]").dataset.cat, dir = mv.dataset.catmove, o = catOrder(), i = o.indexOf(id), j = dir === "up" ? i - 1 : i + 1;
    if (j < 0 || j >= o.length) return;
    o.splice(i, 1); o.splice(j, 0, id); PREFS.order = o; savePrefs();
    $("#catlist").innerHTML = catRowsHtml();
    var nb = document.querySelector('[data-cat="' + id + '"] [data-catmove="' + dir + '"]'); if (nb && !nb.disabled) nb.focus();
    return;
  }
  if (e.target.closest("[data-catreset]")) { PREFS.order = []; savePrefs(); $("#catlist").innerHTML = catRowsHtml(); toast("Ordre réinitialisé"); }
});

var USER_KEYS = ["noir.seen", "noir.list", "noir.resume", "noir.prefs", "noir.fit", "noir.collections"];
function exportData() {
  var out = { app: "dramabym", v: 1, at: new Date().toISOString(), data: {} };
  USER_KEYS.forEach(function (k) { try { var v = localStorage.getItem(k); if (v != null) out.data[k] = v; } catch (e) {} });
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(out, null, 2)], { type: "application/json" }));
  a.download = "dramabym-donnees.json";
  document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast("Données exportées");
}
function importData(file) {
  var r = new FileReader();
  r.onload = function () {
    var o; try { o = JSON.parse(r.result); } catch (e) { toast("Fichier invalide"); return; }
    if (!o || o.app !== "dramabym" || !o.data || typeof o.data !== "object") { toast("Ce fichier n'est pas une sauvegarde DramaByM"); return; }
    var n = 0;
    USER_KEYS.forEach(function (k) {
      var v = o.data[k]; if (typeof v !== "string") return;
      if (k !== "noir.fit") { try { JSON.parse(v); } catch (e) { return; } }
      try { localStorage.setItem(k, v); n++; } catch (e) {}
    });
    if (!n) { toast("Rien à importer dans ce fichier"); return; }
    toast("Données importées, rechargement…");
    setTimeout(function () { location.replace("/parametres"); }, 700);
  };
  r.readAsText(file);
}
var resetTimer = null;
document.addEventListener("change", function (e) {
  if (e.target && e.target.id === "dfile" && e.target.files && e.target.files[0]) { importData(e.target.files[0]); e.target.value = ""; }
});
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-dexport]")) { exportData(); return; }
  if (e.target.closest("[data-dimport]")) { var f = $("#dfile"); if (f) f.click(); return; }
  var rb = e.target.closest("[data-dreset]");
  if (rb) {
    if (rb.dataset.armed) {
      clearTimeout(resetTimer);
      USER_KEYS.forEach(function (k) { try { localStorage.removeItem(k); } catch (x) {} });
      toast("Compte réinitialisé");
      setTimeout(function () { location.replace("/"); }, 600);
    } else {
      rb.dataset.armed = "1"; rb.textContent = "Confirmer (clique encore)";
      resetTimer = setTimeout(function () { delete rb.dataset.armed; rb.textContent = "Réinitialiser"; }, 4000);
    }
  }
});
/* ===== Transfert par code : liste, épisodes vus, reprise et suivis dans un texte à copier-coller (rien n'est envoyé sur un serveur) ===== */
var CODE_SID = /^[\w.-]{1,40}$/, CODE_BAD = /^(__proto__|constructor|prototype)$/, CODE_EK = /^(\d{1,3})x(\d{1,4})$/;
function codeB64(bytes) {
  var s = "", i;
  for (i = 0; i < bytes.length; i += 8192) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function codeBytes(t) {
  t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "=";
  var s = atob(t), b = new Uint8Array(s.length), i;
  for (i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return b;
}
function codePipe(bytes, Ctor, max) {
  var rd = new Blob([bytes]).stream().pipeThrough(new Ctor("deflate-raw")).getReader(), parts = [], total = 0;
  function step() {
    return rd.read().then(function (r) {
      if (r.done) { var out = new Uint8Array(total), p = 0; parts.forEach(function (c) { out.set(c, p); p += c.length; }); return out; }
      total += r.value.length;
      if (max && total > max) { rd.cancel(); throw new Error("big"); }
      parts.push(r.value); return step();
    });
  }
  return step();
}
/* Format compact : chaque id n'est écrit qu'une fois (triés, par écarts), « épisodes 1 à N » tient sur 1 octet, les autres épisodes sont des plages, les dates sont à 15 min près */
function cbW(a, n) { while (n >= 128) { a.push((n % 128) | 128); n = Math.floor(n / 128); } a.push(n); }
function cbR(st) {
  var n = 0, m = 1, b, k = 0;
  do {
    if (st.p >= st.b.length || ++k > 9) throw new Error("bad");
    b = st.b[st.p++]; n += (b & 127) * m; m *= 128;
  } while (b & 128);
  if (n > 9e15) throw new Error("bad");
  return n;
}
function cbTok(id) {   /* 0 = id numérique, 1 = film « m… », 2 = « c… », 3 = autre texte */
  var m = /^(m|c)?(0|[1-9]\d{0,14})$/.exec(id);
  return m ? +m[2] * 4 + (m[1] === "m" ? 1 : m[1] === "c" ? 2 : 0) : 3;
}
function cbEps(a, keys) {
  var by = {}, ss, ps = 0, one;
  keys.forEach(function (k) { var m = CODE_EK.exec(String(k)); if (m) (by[+m[1]] = by[+m[1]] || []).push(+m[2]); });
  ss = Object.keys(by).map(Number).sort(function (x, y) { return x - y; });
  ss.forEach(function (sn) { by[sn] = by[sn].sort(function (x, y) { return x - y; }).filter(function (x, i, t) { return !i || x !== t[i - 1]; }); });
  one = ss.length === 1 && ss[0] === 1 ? by[1] : null;
  if (one && one[0] === 1 && one[one.length - 1] === one.length) { cbW(a, one.length); return; }   /* 1x1 à 1xN : un seul nombre */
  cbW(a, 0); cbW(a, ss.length);
  ss.forEach(function (sn) {
    var runs = [], pe = -1;
    by[sn].forEach(function (x) { var r = runs[runs.length - 1]; if (r && x === r[1] + 1) r[1] = x; else runs.push([x, x]); });
    cbW(a, sn - ps); ps = sn; cbW(a, runs.length);
    runs.forEach(function (r) { cbW(a, r[0] - pe - 1); cbW(a, r[1] - r[0]); pe = r[1]; });
  });
}
function cbEpsRead(st) {
  var out = [], h = cbR(st), ns, sn = 0, i, j, x, nr, pe, s0, len;
  if (h > 0) { if (h > 9999) throw new Error("bad"); for (x = 1; x <= h; x++) out.push("1x" + x); return out; }
  ns = cbR(st); if (ns > 1000) throw new Error("bad");
  for (i = 0; i < ns; i++) {
    sn += cbR(st); nr = cbR(st); pe = -1;
    if (sn > 999 || nr > 10000) throw new Error("bad");
    for (j = 0; j < nr; j++) {
      s0 = pe + 1 + cbR(st); len = cbR(st);
      if (len > 10000 || s0 + len > 9999 || out.length + len + 1 > 60000) throw new Error("bad");
      for (x = s0; x <= s0 + len; x++) out.push(sn + "x" + x);
      pe = s0 + len;
    }
  }
  return out;
}
function cbQ(v) { return Math.max(0, Math.round((+v || 0) / 900000)); }
function cbPack(o) {
  var l = Array.isArray(o.l) ? o.l : [], sk = Object.keys(o.s || {}), rk = Object.keys(o.r || {}), nk = Object.keys(o.n || {});
  var pos = Object.create(null), ids = [], b = [], out = [], base = 0, prev = 0;
  function add(id) { id = String(id); if (!(id in pos)) { pos[id] = -1; ids.push(id); } }
  l.forEach(add); sk.forEach(add); rk.forEach(add); nk.forEach(add);
  ids.sort(function (x, y) { var d = cbTok(x) - cbTok(y); return d || (x < y ? -1 : x > y ? 1 : 0); });
  ids.forEach(function (id, i) { pos[id] = i; });
  rk.forEach(function (id) { base = Math.max(base, cbQ(o.r[id] && o.r[id].at)); });
  nk.forEach(function (id) { base = Math.max(base, cbQ(o.n[id] && o.n[id].at)); });
  cbW(out, ids.length);
  ids.forEach(function (id) {
    var t = cbTok(id), u, i; cbW(out, t - prev); prev = t;
    if (t === 3) { u = new TextEncoder().encode(id).subarray(0, 64); cbW(out, u.length); for (i = 0; i < u.length; i++) out.push(u[i]); }
  });
  cbW(out, base);
  cbW(b, l.length); l.forEach(function (id) { cbW(b, pos[String(id)]); });
  cbW(b, sk.length); sk.forEach(function (id) { cbW(b, pos[id]); cbEps(b, Object.keys(o.s[id] || {})); });
  cbW(b, rk.length); rk.forEach(function (id) { var v = o.r[id] || {}; cbW(b, pos[id]); cbW(b, v.si == null ? 0 : (+v.si || 0) + 1); cbW(b, v.n == null ? 0 : (+v.n || 0) + 1); cbW(b, base - cbQ(v.at)); });
  cbW(b, nk.length); nk.forEach(function (id) { var v = o.n[id] || {}; cbW(b, pos[id]); cbW(b, base - cbQ(v.at)); cbEps(b, v.known || []); });
  return out.concat(b);
}
function cbUnpack(u) {
  var st = { b: u, p: 0 }, ids = [], o = { app: "dramabym", l: [], s: {}, r: {}, n: {} }, i, n, t = 0, base;
  function lim(x) { if (x > 20000) throw new Error("bad"); return x; }
  function id() { var x = cbR(st); if (x >= ids.length) throw new Error("bad"); return ids[x]; }
  function ago(d) { return Math.max(0, base - d) * 900000; }
  n = lim(cbR(st));
  for (i = 0; i < n; i++) {
    t += cbR(st); var k = t % 4, q = (t - k) / 4;
    if (k === 0) ids.push(String(q)); else if (k === 1) ids.push("m" + q); else if (k === 2) ids.push("c" + q);
    else {
      var len = cbR(st); if (len > 64 || st.p + len > st.b.length) throw new Error("bad");
      ids.push(new TextDecoder().decode(st.b.subarray(st.p, st.p + len))); st.p += len;
    }
  }
  base = cbR(st);
  n = lim(cbR(st)); for (i = 0; i < n; i++) o.l.push(id());
  n = lim(cbR(st)); for (i = 0; i < n; i++) { var sid = id(), ks = cbEpsRead(st); if (CODE_BAD.test(sid)) continue; o.s[sid] = {}; ks.forEach(function (e) { o.s[sid][e] = 1; }); }
  n = lim(cbR(st)); for (i = 0; i < n; i++) { var rid = id(), si = cbR(st), nn = cbR(st), ra = ago(cbR(st)); if (!CODE_BAD.test(rid)) o.r[rid] = { si: si ? si - 1 : null, n: nn ? nn - 1 : null, at: ra }; }
  n = lim(cbR(st)); for (i = 0; i < n; i++) { var nid = id(), na = ago(cbR(st)), kn = cbEpsRead(st); if (!CODE_BAD.test(nid)) o.n[nid] = { known: kn, at: na }; }
  return o;
}
function codeMake() {
  var o = { l: readList(), s: readSeen(), r: readResume(), n: nSubs() }, bin = new Uint8Array(cbPack(o)), plain = "DBM2-" + codeB64(bin);
  if (window.CompressionStream && window.Blob && Blob.prototype.stream) return codePipe(bin, CompressionStream, 0).then(function (z) { var c = "DBM3-" + codeB64(z); return c.length < plain.length ? c : plain; }, function () { return plain; });
  return Promise.resolve(plain);
}
/* lit aussi les anciens codes (DBM0 / DBM1, en JSON) */
function codeRead(text) {
  var m = String(text || "").replace(/\s+/g, "").match(/DBM([0-3])-([A-Za-z0-9_-]+)/);
  if (!m || m[2].length > 400000) return Promise.reject(new Error("bad"));
  var bytes, zip = m[1] === "1" || m[1] === "3", bin = m[1] === "2" || m[1] === "3";
  try { bytes = codeBytes(m[2]); } catch (e) { return Promise.reject(new Error("bad")); }
  var p = zip ? (window.DecompressionStream && Blob.prototype.stream ? codePipe(bytes, DecompressionStream, 3e6) : Promise.reject(new Error("nodec"))) : Promise.resolve(bytes);
  return p.then(function (u) {
    var o = bin ? cbUnpack(u) : JSON.parse(new TextDecoder().decode(u));
    if (!o || o.app !== "dramabym") throw new Error("bad");
    return o;
  });
}
/* on ne garde que ce qui a la bonne forme : un code collé ne peut rien glisser d'autre dans le navigateur */
function codeClean(o) {
  var out = { l: [], s: {}, r: {}, n: {} }, tot = 0;
  (Array.isArray(o.l) ? o.l : []).slice(0, 5000).forEach(function (x) { x = String(x); if (CODE_SID.test(x) && !CODE_BAD.test(x) && out.l.indexOf(x) < 0) out.l.push(x); });
  if (o.s && typeof o.s === "object") Object.keys(o.s).slice(0, 5000).forEach(function (sid) {
    var m = o.s[sid]; if (!CODE_SID.test(sid) || CODE_BAD.test(sid) || !m || typeof m !== "object") return;
    var k = {}; Object.keys(m).slice(0, 3000).forEach(function (e) { if (CODE_EK.test(e) && tot++ < 60000) k[e] = 1; });
    if (Object.keys(k).length) out.s[sid] = k;
  });
  if (o.r && typeof o.r === "object") Object.keys(o.r).slice(0, 5000).forEach(function (sid) {
    var v = o.r[sid]; if (!CODE_SID.test(sid) || CODE_BAD.test(sid) || !v || typeof v !== "object") return;
    var si = v.si == null ? null : parseInt(v.si, 10), n = v.n == null ? null : String(v.n);
    if ((si != null && !(si >= 0 && si < 1000)) || (n != null && !/^\d{1,4}$/.test(n))) return;
    out.r[sid] = { si: si, n: v.n == null ? null : (typeof v.n === "number" ? v.n : n), at: +v.at > 0 ? +v.at : 0 };
  });
  if (o.n && typeof o.n === "object") Object.keys(o.n).slice(0, 5000).forEach(function (sid) {
    var v = o.n[sid]; if (!CODE_SID.test(sid) || CODE_BAD.test(sid) || !v || typeof v !== "object") return;
    var kn = (Array.isArray(v.known) ? v.known : []).slice(0, 3000).map(String).filter(function (e) { return CODE_EK.test(e); });
    out.n[sid] = { known: kn, at: +v.at > 0 ? +v.at : 0 };
  });
  return out;
}
/* fusion : on ajoute ce qui manque, on n'efface rien (reprise : la plus récente gagne) */
function codeApply(c) {
  var cnt = { l: 0, s: 0, r: 0, n: 0 };
  var l = readList(); c.l.forEach(function (id) { if (l.indexOf(id) < 0) { l.push(id); cnt.l++; } });
  var s = readSeen(); Object.keys(c.s).forEach(function (sid) {
    var m = s[sid] && typeof s[sid] === "object" ? s[sid] : {};
    Object.keys(c.s[sid]).forEach(function (k) { if (!m[k]) { m[k] = 1; cnt.s++; } });
    s[sid] = m;
  });
  var r = readResume(); Object.keys(c.r).forEach(function (sid) { var cu = r[sid]; if (!cu || (+cu.at || 0) < c.r[sid].at) { r[sid] = c.r[sid]; cnt.r++; } });
  var n = nSubs(); Object.keys(c.n).forEach(function (sid) { if (!n[sid]) { n[sid] = c.n[sid]; cnt.n++; } });
  try {
    localStorage.setItem(LISTKEY, JSON.stringify(l)); localStorage.setItem(SEENKEY, JSON.stringify(s));
    localStorage.setItem(RESUMEKEY, JSON.stringify(r)); localStorage.setItem(NSUBKEY, JSON.stringify(n));
  } catch (e) { return null; }
  return cnt;
}
var codeMode = "";
function codeMsg(t, c) { var m = $("#codemsg"); if (m) { m.textContent = t || ""; m.className = "codemsg" + (c ? " " + c : ""); } }
function codeOpen(mode) {
  var box = $("#codebox"), ta = $("#codetxt"), go = $("#codego"); if (!box || !ta || !go) return;
  codeMode = mode; box.hidden = false; codeMsg("");
  if (mode === "gen") {
    ta.readOnly = true; ta.value = ""; ta.placeholder = "Création du code…"; go.textContent = "Copier"; go.disabled = true;
    codeMake().then(function (code) {
      ta.value = code; go.disabled = false;
      codeMsg(readList().length + " titre(s) dans ta liste, " + Object.keys(readSeen()).length + " série(s) avec épisodes vus. Copie ce code, puis colle-le sur l'autre appareil.");
    });
  } else {
    ta.readOnly = false; ta.value = ""; ta.placeholder = "Colle ton code ici (il commence par DBM)"; go.textContent = "Importer"; go.disabled = false; ta.focus();
  }
}
function codeCopy(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt);
  return new Promise(function (res, rej) {
    var ta = $("#codetxt"); ta.select();
    try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); }
  });
}
document.addEventListener("click", function (e) {
  if (!e.target.closest) return;
  if (e.target.closest("[data-codegen]")) { codeOpen("gen"); return; }
  if (e.target.closest("[data-codeuse]")) { codeOpen("use"); return; }
  if (e.target.closest("[data-codeclose]")) { var b = $("#codebox"); if (b) b.hidden = true; codeMode = ""; return; }
  if (!e.target.closest("#codego")) return;
  var ta = $("#codetxt"); if (!ta) return;
  if (codeMode === "gen") {
    codeCopy(ta.value).then(function () { codeMsg("✓ Code copié. Colle-le dans « Entrer un code » sur l'autre appareil.", "ok"); toast("Code copié ✓"); }, function () { ta.select(); codeMsg("Copie impossible ici : sélectionne le code et copie-le à la main.", "err"); });
    return;
  }
  if (!ta.value.trim()) { codeMsg("Colle d'abord ton code.", "err"); return; }
  codeRead(ta.value).then(function (o) {
    var cnt = codeApply(codeClean(o));
    if (!cnt) { codeMsg("Stockage plein ou bloqué par le navigateur.", "err"); return; }
    if (!(cnt.l + cnt.s + cnt.r + cnt.n)) { codeMsg("Rien de nouveau : tout ce que contient ce code est déjà sur cet appareil.", "ok"); return; }
    ta.value = "";
    codeMsg("✓ Ajouté : " + cnt.l + " titre(s) à ta liste, " + cnt.s + " épisode(s) vu(s), " + cnt.r + " reprise(s), " + cnt.n + " série(s) suivie(s).", "ok");
    toast("Données ajoutées ✓"); stRefresh();
  }, function (err) {
    codeMsg(err && err.message === "nodec" ? "Ce navigateur est trop ancien pour lire ce code. Mets-le à jour ou utilise l'export par fichier." : err && err.message === "big" ? "Ce code est trop volumineux." : "Code invalide : vérifie qu'il est complet (il commence par DBM).", "err");
  });
});
function viewHome() {
  clearInterval(heroTimer); heroTimer = null;
  var app = $("#app");
  if (!db.length) {
    app.innerHTML = ADMIN ?
      emptyBox("Catalogue vide", "Cherche une série ou un film sur TMDB, ajuste la fiche, ajoute tes sources, puis publie le catalogue pour que tout le monde le voie.", '<a class="btn" href="/ajouter">Créer ma première fiche</a>') :
      emptyBox("Chargement impossible", "Le catalogue n'a pas pu être chargé (connexion, bloqueur de contenu ou navigateur intégré à une appli). Réessaie, ou ouvre le site dans Chrome / Safari." + (CATERR ? " (" + esc(CATERR) + ")" : ""), '<button class="btn" type="button" data-reload="1">Réessayer</button>');
    return;
  }
  var list = sortedDb();
  if (BLMODE && !list.length) {
    app.innerHTML = canAddHere()
      ? emptyBox("Aucun titre BL", "L'espace BL est vide pour l'instant. Cherche un titre sur TMDB, ajoute tes sources, il apparaîtra ici.", '<a class="btn" href="/ajouter">Créer la première fiche BL</a>')
      : emptyBox("Aucun titre BL", "Rien dans l'espace BL pour l'instant : reviens bientôt.", '<a class="btn ghost" href="/" data-nobl>Retour à DramaByM</a>');
    return;
  }
  var tv = list.filter(function (s) { return !isMovie(s); });
  var mv = list.filter(isMovie);
  var picks = heroPicks();
  var strip = BLMODE ? '<div class="wrap blstrip"><b><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>Espace BL</b><i></i><span>' + (!blEnabled() ? "Désactivé pour tout le monde sauf toi · " : "") + list.length + (list.length > 1 ? " titres" : " titre") + '</span></div>' : "";
  var html = strip + (heroEditing && isHead() ? heroEditor() : '<section class="hero">' + picks.map(function (h, k) { return heroSlide(h, k === 0); }).join("") +
    (picks.length > 1 ? '<div class="hdots">' + picks.map(function (h, k) { return '<button type="button" data-i="' + k + '" class="' + (k === 0 ? "on" : "") + '" aria-label="Diapositive ' + (k + 1) + '"></button>'; }).join("") + '</div>' : '') + (isHead() && !BLMODE ? '<button type="button" class="btn small heroedit-btn" data-hero="edit">Modifier le carrousel</button>' : '') + '</section>');
  var parts = {};
  var rs = resumeList();
  if (rs.length) parts.resume = rail("Reprendre", rs, "", resumeCard, '<button type="button" class="more" data-resumeclear>Tout effacer</button>');
  var fresh = tv.filter(function (s) { return newEpisode(s); }).sort(function (a, b) {
    var da = newEpisode(a).ep.air_date, db = newEpisode(b).ep.air_date;
    return da < db ? 1 : da > db ? -1 : (b.addedAt || 0) - (a.addedAt || 0);
  });
  if (fresh.length) parts.fresh = rail("Nouveaux épisodes", fresh);
  var newTv = tv.filter(function (s) { return newSeries(s); });
  if (newTv.length) parts.newtv = rail("Nouvelles séries", newTv);
  parts.latest = rail("Derniers ajouts", list);
  parts.team = BLMODE ? "" : teamBlock();
  if (tv.length && mv.length) { parts.series = rail("Séries", shuffleStable(tv), "/series"); parts.films = rail("Films", mv, "/films"); }
  var ml = listItems();
  if (ml.length) parts.mylist = rail("Ma liste", ml, "/ma-liste");
  catOrder().forEach(function (id) { html += parts[id] || ""; });
  $("#app").innerHTML = html;
  startHero();
  refreshTrending().then(function (ch) { if (ch && curPath() === "/") viewHome(); });
}

/* demandes par jour : 1 pour tout le monde, 2 pour les VIP, illimité pour les admins */
function reqMax() { return ADMIN ? 1e9 : isVip() ? 2 : 1; }
function reqMaxText() { return ADMIN ? "Demandes illimitées (admin)." : isVip() ? "2 demandes maximum par jour (VIP)." : "1 demande maximum par jour."; }
function reqLimitMsg() { var m = reqMax(); return m === 1 ? "Tu as déjà fait ta demande du jour (1 par jour). Reviens demain." : "Tu as déjà fait tes " + m + " demandes du jour. Reviens demain."; }
function todayKey() { var d = new Date(); return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
/* identifiant anonyme de l'appareil : il apparaît dans Discord / l'email, pour reconnaître une même personne */
function visitorId() {
  var v = ""; try { v = localStorage.getItem("noir.vid") || ""; } catch (e) {}
  if (!/^[0-9a-f]{8}$/.test(v)) {
    try { var u = new Uint8Array(4); crypto.getRandomValues(u); v = Array.prototype.map.call(u, function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); }
    catch (e) { v = ("00000000" + Math.floor(Math.random() * 4294967296).toString(16)).slice(-8); }
    try { localStorage.setItem("noir.vid", v); } catch (e) {}
  }
  return v;
}
function reqToday() { var r = readJSON("noir.reqDay", null); return r && r.d === todayKey() ? (+r.n || 0) : 0; }
/* Mes demandes : gardées sur l'appareil (par profil) pour prévenir dans la cloche dès que le titre est ajouté */
var MYREQKEY = "noir.myreqs";
function nMyReqs() { return nArr(MYREQKEY); }
function myReqFiche(r) {
  var f = r.tmdb ? byId(r.media === "movie" ? "m" + r.tmdb : String(r.tmdb)) : null;
  if (!f) {
    var it = (REQS.items || []).filter(function (x) { return x.status === "done" && x.sid && ((r.tmdb && x.tmdb && String(x.tmdb) === String(r.tmdb) && x.media === r.media) || String(x.title).toLowerCase() === String(r.title).toLowerCase()); })[0];
    if (it) f = byId(it.sid);
  }
  if (!f) f = reqFind(r.title);
  return f && !!f.bl === !!r.bl ? f : null;
}
function myReqAdd(r) {
  var rec = { k: (r.bl ? "b" : "s") + "-" + (r.tmdb ? r.media + r.tmdb : String(r.title).toLowerCase().replace(/\W+/g, "").slice(0, 24)), title: String(r.title || "").slice(0, 150), media: r.media === "movie" ? "movie" : "tv", tmdb: String(r.tmdb || "").replace(/\D/g, ""), bl: !!r.bl, at: Date.now(), done: false };
  if (myReqFiche(rec)) return;   /* déjà au catalogue : rien à annoncer */
  var l = nMyReqs().filter(function (x) { return x.k !== rec.k && Date.now() - (+x.at || 0) < 90 * 864e5; });
  l.unshift(rec); nSave(MYREQKEY, l.slice(0, 40));
}
function bumpReq() { try { localStorage.setItem("noir.reqDay", JSON.stringify({ d: todayKey(), n: reqToday() + 1 })); } catch (e) {} }
var REQ_URL = "https://formsubmit.co/ajax/318f68b57ef527181c572ab6c865d64a";
/* Notifications Discord : le site appelle /api/notify (api/notify.js), qui garde l'adresse du webhook secrète. Aucune base de données. */
var NOTIFY_URL = "/api/notify";
function notifyDiscord(payload) {
  return fetch(NOTIFY_URL, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), keepalive: true })
    .then(function (r) {
      if (r.status === 429) return r.json().then(function (j) { return j && j.limit ? "limit" : false; }, function () { return false; });   /* "limit" : déjà une demande aujourd'hui */
      return r.ok;
    }, function () { return false; });
}
/* Signaler un lien mort : une fois par lien et par appareil (24 h), 10 signalements par jour maximum */
var REPORT_HTML = '<button type="button" id="preport" class="rbtn"><span>Signaler</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4"/><path d="M5 4h13l-2.5 4.5L18 13H5"/></svg></button>';
function reportKey() {
  var s = cur.sources && cur.sources[cur.i];
  return s ? (cur.title || "") + "|" + (cur.sub || "") + "|" + s.url : "";
}
function reportedAlready() {
  var key = reportKey(), seen = readJSON("noir.reported", {});
  return !!key && !!seen[key] && Date.now() - seen[key] < 86400000;
}
/* Barre du lecteur : bouton SIGNALER, ou « envoyé » si ce lien a déjà été signalé */
function paintReport(sent) {
  var box = $("#prep"); if (!box) return;
  box.innerHTML = sent ? '<span class="repok">✓ Signalement envoyé</span>' : REPORT_HTML;
  sortPbar();
}
function refreshReport() { paintReport(reportedAlready()); }

/* Fenêtre « Quel est le problème ? » : serveur mort ou vidéo qui ne marche pas */
var reporting = false, rpReason = "";
function reportMsg(t, cls) { var m = $("#rpmsg"); m.textContent = t || ""; m.className = "rpmsg" + (cls ? " " + cls : ""); }
function openReport() {
  var s = cur.sources && cur.sources[cur.i]; if (!s) return;
  if (reportedAlready()) { paintReport(true); return; }
  var seen = readJSON("noir.reported", {}), now = Date.now(), n = 0;
  Object.keys(seen).forEach(function (k) { if (now - seen[k] <= 86400000) n++; });
  var d = $("#reportdlg");
  $("#rpwhat").textContent = (cur.title || "") + (cur.sub ? " · " + cur.sub : "") + " · " + (s.name || "Serveur");
  $("#rpopts").hidden = false; $("#rpform").hidden = false; $("#rpsend").hidden = false; $("#rpcancel").textContent = "Annuler";
  var why = document.querySelector("#reportdlg .rpwhy"); if (why) why.open = false;
  rpReason = ""; $("#rpnote").value = ""; $("#rpvpn").checked = false; $("#rpcnt").textContent = "0";
  Array.prototype.forEach.call(document.querySelectorAll("#rpopts .ropt"), function (b) { b.disabled = n >= 10; b.classList.remove("on"); b.setAttribute("aria-pressed", "false"); });
  $("#rpsend").disabled = n >= 10;
  reportMsg(n >= 10 ? "Limite de signalements atteinte pour aujourd'hui." : "", n >= 10 ? "err" : "");
  if (d.showModal && !d.open) d.showModal();
}
/* Envoi : il faut choisir le problème, le décrire (10 caractères minimum) et confirmer avoir essayé un VPN */
function submitReport() {
  if (reporting) return;
  var note = ($("#rpnote").value || "").replace(/\s+/g, " ").trim();
  if (!rpReason) { reportMsg("Choisis d'abord le type de problème.", "err"); return; }
  if (note.length < 10) { reportMsg("Décris le problème en quelques mots (10 caractères minimum).", "err"); $("#rpnote").focus(); return; }
  if (!$("#rpvpn").checked) { reportMsg("Coche la case pour confirmer que tu as essayé avec un VPN.", "err"); return; }
  sendReport(rpReason, note);
}
function sendReport(reason, note) {
  var s = cur.sources && cur.sources[cur.i]; if (!s || reporting) return;
  var key = reportKey();
  reporting = true; reportMsg("Envoi du signalement…");
  var lock = function (v) { Array.prototype.forEach.call(document.querySelectorAll("#rpopts .ropt"), function (b) { b.disabled = v; }); $("#rpsend").disabled = v; $("#rpnote").disabled = v; $("#rpvpn").disabled = v; };
  lock(true);
  notifyDiscord({ kind: "deadlink", reason: reason === "video" ? "video" : "dead", note: note, vpn: true, vid: visitorId(), title: cur.title || "", sub: cur.sub || "", source: s.name || "", url: s.url || "", page: location.href }).then(function (ok) {
    reporting = false;
    if (!ok) {
      reportMsg("Envoi impossible pour l'instant, réessaie dans un instant.", "err");
      lock(false);
      return;
    }
    var seen = readJSON("noir.reported", {}); seen[key] = Date.now();
    try { localStorage.setItem("noir.reported", JSON.stringify(seen)); } catch (e) {}
    $("#rpopts").hidden = true; $("#rpform").hidden = true; $("#rpsend").hidden = true; lock(false); $("#rpcancel").textContent = "Fermer";
    reportMsg("✓ Signalement envoyé, merci !", "ok");
    if (reportKey() === key) paintReport(true);
    setTimeout(function () { var d = $("#reportdlg"); if (d.open) d.close(); }, 1800);
  });
}
$("#reportdlg").addEventListener("click", function (e) {
  var o = e.target.closest(".ropt");
  if (o && !o.disabled) {
    rpReason = o.dataset.reason;
    Array.prototype.forEach.call(document.querySelectorAll("#rpopts .ropt"), function (b) { var on = b === o; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
    reportMsg(""); return;
  }
  if (e.target.closest("#rpsend")) { submitReport(); return; }
  if (e.target === this || e.target.closest("#rpcancel")) this.close();
});
$("#rpnote").addEventListener("input", function () { $("#rpcnt").textContent = this.value.length; reportMsg(""); });
document.addEventListener("click", function (e) {
  if (e.target.closest("#preport")) { e.preventDefault(); openReport(); }
});
function viewRequest(pre, kind) {
  kind = kind === "dl" ? "dl" : kind === "both" ? "both" : "stream";
  var t = ""; try { t = decodeURIComponent(pre || ""); } catch (e) { t = pre || ""; }
  $("#app").innerHTML = '<div class="wrap"><form class="authbox rqcard hlbox" id="reqform" style="max-width:520px"><div class="rqhead"><svg class="rqlogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="90" d="M21 3 10.5 13.5"/><path pathLength="90" d="M21 3l-6.5 18-4-7.5L3 9.5z"/><path class="sp" pathLength="40" style="transform-origin:4px 5.2px" d="m4 3 .6 1.4 1.4.6-1.4.6L4 7l-.6-1.4L2 5l1.4-.6z"/></svg><h1>Demander un titre</h1></div>' +
    '<p class="lead">Il manque un drama ou un film (coréen, chinois, japonais ou thaï) ? Dis-le-moi, je l\'ajoute dès que possible. ' + reqMaxText() + '</p>' +
    '<label class="f"><span>Ton Discord (facultatif)</span><input type="text" name="discord" maxlength="40" placeholder="ex. pseudo ou pseudo#0000" autocomplete="off"></label>' +
    '<p class="note" style="margin:-6px 0 0">Laisse ton pseudo Discord pour que je puisse te prévenir quand ton titre est ajouté.</p>' +
    '<div class="rqwrap"><label class="f"><span>Nom du drama ou du film</span><input type="text" name="titre" id="reqtitre" required maxlength="120" value="' + esc(t) + '" autocomplete="off" placeholder="Tape le titre, dans n\'importe quelle langue" role="combobox" aria-expanded="false" aria-controls="reqsugg" aria-autocomplete="list"></label><div class="sugg tsug" id="reqsugg" role="listbox" hidden></div></div>' +
    '<p class="note" id="reqok">Choisis ton titre dans la liste proposée par TMDB pour pouvoir envoyer la demande.</p>' +
    '<input type="hidden" name="type" value="' + kind + '">' +
    (blOpen() ? '<div class="f"><span class="lbl">Espace</span><div class="langpick"><label class="chk"><input type="checkbox" name="bl"' + (BLMODE ? " checked" : "") + '><i>BL</i></label></div></div>' +
    '<p class="note" style="margin:-6px 0 0">Coche si c\'est un titre BL : il sera ajouté dans l\'espace BL.</p>' : "") +
    '<label class="f"><span>Date de sortie (ou année)</span><input type="text" name="date" class="auto" readonly maxlength="40" placeholder="Rempli automatiquement"></label>' +
    '<input type="text" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-9999px;opacity:0">' +
    (isVip() ? '<div class="rqvip" role="status"><i>' + colIco(12) + '</i><span>Demande prioritaire VIP<small>Sera traitée en 12 h maximum</small></span></div>' : '') +
    '<p class="note" id="autherr"></p><div class="row"><button class="btn" type="submit">Envoyer</button><a class="btn ghost" href="/demandes">Demandes en cours</a><a class="btn ghost" href="/">Retour</a></div></form></div>';
  reqSel = null;
  if (t.trim().length >= 2) reqSuggest(t, false);
}

/* ===== Demande : le titre doit être confirmé par TMDB (recherche multilingue) ===== */
var reqSel = null, reqSeq = 0, reqTimer = 0, reqItems = [], reqCache = {};
function reqLangs() {
  var nav = (navigator.language || "").trim(), out = [nav || CONFIG.LANG];
  if (out[0].toLowerCase().indexOf("en") !== 0) out.push("en-US");
  return out;
}
function reqFetch(q, lang) {
  var key = lang + "|" + q.toLowerCase();
  if (reqCache[key]) return reqCache[key];
  var viaProxy = function () {
    return fetch((CONFIG.TMDB_PROXY || "/api/tmdb") + "?query=" + encodeURIComponent(q) + "&language=" + encodeURIComponent(lang)).then(function (r) {
      if (!r.ok) throw new Error("proxy " + r.status);
      return r.json();
    }).then(function (j) { if (!j || !Array.isArray(j.results)) throw new Error("proxy"); return j; });
  };
  var p = viaProxy().catch(function (err) {
    if (getToken()) return tmdb("/search/multi", { query: q, language: lang, include_adult: "false" });
    throw err;
  });
  reqCache[key] = p;
  p.catch(function () { delete reqCache[key]; });
  return p;
}
/* Seuls les dramas et films coréens, chinois, japonais et thaïlandais (hors animation, documentaires, télé-réalité et talk-shows) */
var REQ_ORIGINS = { ko: "Corée", zh: "Chine", cn: "Chine (cantonais)", ja: "Japon", th: "Thaïlande" };
var REQ_BAD_GENRES = [16, 99, 10763, 10764, 10767];
function reqKeep(x) {
  return (x.media_type === "tv" || x.media_type === "movie") && !!REQ_ORIGINS[x.original_language] && !(x.genre_ids || []).some(function (g) { return REQ_BAD_GENRES.indexOf(g) > -1; });
}
function reqSearch(q) {
  var langs = reqLangs();
  return Promise.all(langs.map(function (l, i) {
    return reqFetch(q, l).then(function (j) { return j.results || []; }, function (e) { if (i === 0) throw e; return []; });
  })).then(function (lists) {
    var en = {};
    (lists[1] || []).forEach(function (x) { en[x.media_type + x.id] = x; });
    return lists[0].filter(reqKeep).slice(0, 8).map(function (x) {
      var movie = x.media_type === "movie", e = en[x.media_type + x.id] || {};
      var title = String((movie ? x.title : x.name) || "").trim();
      var eng = String((movie ? e.title : e.name) || "").trim();
      var orig = String((movie ? x.original_title : x.original_name) || "").trim();
      var d = (movie ? x.release_date : x.first_air_date) || "";
      return { id: x.id, media: x.media_type, title: title, en: eng && eng !== title ? eng : "", orig: orig && orig !== title && orig !== eng ? orig : "", year: d.slice(0, 4), poster: x.poster_path || "", origin: REQ_ORIGINS[x.original_language] || "" };
    }).filter(function (x) { return x.title; });
  });
}
function reqSuggBox() { return $("#reqsugg"); }
function reqHide() { var b = reqSuggBox(), i = $("#reqtitre"); if (b) b.hidden = true; if (i) i.setAttribute("aria-expanded", "false"); }
function reqSuggest(q, focus) {
  var box = reqSuggBox(), inp = $("#reqtitre"); if (!box || !inp) return;
  q = q.trim();
  if (q.length < 2) { reqItems = []; reqHide(); return; }
  var my = ++reqSeq;
  box.innerHTML = '<p class="sgn">Recherche sur TMDB…</p>'; box.hidden = false; inp.setAttribute("aria-expanded", "true");
  reqSearch(q).then(function (items) {
    if (my !== reqSeq || !$("#reqtitre")) return;
    reqItems = items;
    if (!items.length) { box.innerHTML = '<p class="sgn">Aucun drama ou film coréen, chinois, japonais ou thaï trouvé. Essaie un autre titre (original, anglais, romanisé…).</p>'; return; }
    box.innerHTML = items.map(function (x, i) {
      var sub = [x.media === "movie" ? "Film" : "Série", x.origin, x.year, x.en ? "EN : " + x.en : "", x.orig].filter(Boolean).join(" · ");
      return '<button type="button" class="sg" role="option" data-reqpick="' + i + '"><span class="sgp">' + (x.poster ? '<img src="' + esc(IMG + "w92" + x.poster) + '" alt="">' : "") + '</span><span class="sgt"><b>' + esc(x.title) + '</b><small>' + esc(sub) + '</small></span></button>';
    }).join("");
  }).catch(function () {
    if (my !== reqSeq || !$("#reqtitre")) return;
    reqItems = [];
    box.innerHTML = '<p class="sgn err">La recherche TMDB est indisponible pour le moment. Réessaie dans un moment.</p>';
  });
}
function reqPick(i) {
  var x = reqItems[i], inp = $("#reqtitre"); if (!x || !inp) return;
  reqSel = x; reqSel.fill = x.title;
  inp.value = x.title;
  var d = document.querySelector("#reqform [name=date]"); if (d) d.value = x.year || "";
  var ok = $("#reqok"); ok.className = "note ok";
  ok.textContent = "✓ Confirmé sur TMDB : " + x.title + " (" + [x.media === "movie" ? "film" : "série", x.year].filter(Boolean).join(", ") + ")";
  reqSeq++; reqHide();
}
function reqMove(dir) {
  var btns = reqSuggBox() ? reqSuggBox().querySelectorAll(".sg") : [];
  if (!btns.length) return false;
  var cur = -1; Array.prototype.forEach.call(btns, function (b, i) { if (b.classList.contains("on")) cur = i; });
  var n = (cur + dir + btns.length) % btns.length;
  Array.prototype.forEach.call(btns, function (b, i) { b.classList.toggle("on", i === n); });
  btns[n].scrollIntoView({ block: "nearest" });
  return true;
}
document.addEventListener("input", function (e) {
  if (e.target.id !== "reqtitre") return;
  if (reqSel && e.target.value !== reqSel.fill) {
    reqSel = null;
    var d = document.querySelector("#reqform [name=date]"); if (d) d.value = "";
    var ok = $("#reqok"); ok.className = "note"; ok.textContent = "Choisis ton titre dans la liste proposée par TMDB pour pouvoir envoyer la demande.";
  }
  clearTimeout(reqTimer);
  var v = e.target.value;
  reqTimer = setTimeout(function () { reqSuggest(v, true); }, 300);
});
document.addEventListener("keydown", function (e) {
  if (e.target.id !== "reqtitre") return;
  var box = reqSuggBox(), open = box && !box.hidden;
  if (e.key === "ArrowDown" && open) { e.preventDefault(); reqMove(1); }
  else if (e.key === "ArrowUp" && open) { e.preventDefault(); reqMove(-1); }
  else if (e.key === "Escape" && open) { e.preventDefault(); reqHide(); }
  else if (e.key === "Enter" && open) {
    var on = box.querySelector(".sg.on");
    if (on) { e.preventDefault(); reqPick(+on.dataset.reqpick); }
  }
});
document.addEventListener("focusin", function (e) {
  if (e.target.id === "reqtitre" && !reqSel && e.target.value.trim().length >= 2) reqSuggest(e.target.value, true);
});
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-reqpick]");
  if (b) { e.preventDefault(); e.stopPropagation(); reqPick(+b.dataset.reqpick); return; }
  if (!e.target.closest(".rqwrap")) reqHide();
}, true);

var listTab = "list";
function seenTitles() {
  var all = readSeen(), out = [];
  sortedDb().forEach(function (s) {
    if (isMovie(s) || !all[s.id]) return;
    var n = 0, total = 0;
    (s.seasons || []).forEach(function (se) {
      (se.episodes || []).forEach(function (ep) { total++; if (all[s.id][epKey(se, ep)]) n++; });
    });
    if (n) out.push(Object.assign({}, s, { _n: n, _t: total }));
  });
  return out;
}
function seenCard(s, i) {
  return '<a class="card" style="--i:' + Math.min(i || 0, 14) + '" href="/serie/' + esc(s.id) + '"><div class="poster">' +
    (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="' + esc(s.name) + '">' : '<div class="ph">' + esc(s.name.charAt(0)) + '</div>') +
    '<span class="rtag">' + (s._t && s._n >= s._t ? "Tout vu" : s._n + "/" + s._t + " vus") + '</span></div><div class="meta"><b>' + esc(s.name) + '</b><span>' + esc([s.year, s._n + " / " + s._t + " épisodes"].filter(Boolean).join("  ·  ")) + '</span></div></a>';
}
/* ===== Ma liste (refonte) : en-tête animé, onglets coulissants, recherche, tri, cartes avec actions ===== */
NICONS.bookmark = '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/>';
NICONS["bookmark-x"] = '<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/><path d="m9.5 8 5 5"/><path d="m14.5 8-5 5"/>';
NICONS.eye = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>';
NICONS.play = '<path d="M7 4.5v15l13-7.5z"/>';
NICONS.search = '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>';
NICONS.check = '<path d="M20 6 9 17l-5-5"/>';
var MLTABS = ["list", "subs", "seen", "cols"], MLICON = { list: "bookmark", subs: "bell-ring", seen: "eye", cols: "layers" }, MLLABEL = { list: "À regarder", subs: "Suivis", seen: "Vus", cols: "Collections" };
var mlQuery = "", mlSort = "recent";
function subsItems() {
  var subs = nSubs(), out = [];
  Object.keys(subs).forEach(function (id) { var f = byId(id); if (f && inScope(f)) out.push(Object.assign({}, f, { _at: (subs[id] && subs[id].at) || 0 })); });
  return out.sort(function (x, y) { return y._at - x._at; });
}
function mlProgress(s) {
  var all = readSeen()[s.id] || {}, n = 0, t = 0;
  (s.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { t++; if (all[epKey(se, ep)]) n++; }); });
  return { n: n, t: t, p: t ? n / t : 0 };
}
/* « Ma liste » reçue par lien (/ma-liste/p#…) : lecture seule, avec les mêmes onglets que la liste de l'ami */
var mlShared = null;
function mlIds(a) { var seen = {}; return (Array.isArray(a) ? a : []).map(String).filter(function (x) { if (!COLSID.test(x) || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 300); }
function mlShareEncode() {
  var o = { v: 2, l: mlIds(listItems().map(function (x) { return x.id; })), s: mlIds(subsItems().map(function (x) { return x.id; })), w: mlIds(seenTitles().map(function (x) { return x.id; })),
    c: readCols().slice(0, 40).map(function (c) { return { n: c.n, d: c.d, c: c.c, e: c.e, f: c.f || 0, s: c.s || 0, o: c.o ? 1 : 0, p: /^https:/.test(c.p || "") ? c.p : "", i: c.i }; }) };
  return codeB64(new TextEncoder().encode(JSON.stringify(o)));
}
function mlShareDecode(tok) {
  try {
    var o = JSON.parse(new TextDecoder().decode(codeBytes(String(tok || "").replace(/[^\w-]/g, ""))));
    if (!o || typeof o !== "object") return null;
    var cols = (Array.isArray(o.c) ? o.c : []).slice(0, 40).map(function (c) { c = c || {}; c.id = "p"; return colClean(c); }).filter(Boolean);
    var out = { l: mlIds(o.l), s: mlIds(o.s), w: mlIds(o.w), c: cols };
    return out.l.length || out.s.length || out.w.length || out.c.length ? out : null;
  } catch (e) { return null; }
}
function mlData() {
  if (mlShared) {
    var m = function (ids) { return ids.map(function (id) { return byId(id); }).filter(Boolean); };
    return { list: m(mlShared.l), subs: m(mlShared.s), seen: m(mlShared.w), cols: mlShared.c };
  }
  return { list: listItems(), subs: subsItems(), seen: seenTitles(), cols: readCols().filter(colHere) };
}
function mlFilter(arr, tab) {
  var q = mlQuery.trim().toLowerCase(), out = arr.slice();
  if (q) out = out.filter(function (s) { return String(s.name || "").toLowerCase().indexOf(q) > -1 || String(s.original_name || s.originalName || "").toLowerCase().indexOf(q) > -1; });
  if (mlSort === "az") out.sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
  else if (mlSort === "year") out.sort(function (a, b) { return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0); });
  else if (tab === "seen" && !mlShared) { var r = readResume(); out.sort(function (a, b) { return ((r[b.id] && r[b.id].at) || 0) - ((r[a.id] && r[a.id].at) || 0); }); }
  return out;
}
function mlCard(s, i, tab) {
  var id = esc(s.id), mv = isMovie(s), ro = tab === "ro", pr = (mv || ro) ? null : mlProgress(s);
  var meta = [mv ? "Film" : "Série", s.year, s.rating ? "★ " + s.rating : ""].filter(Boolean).join("  ·  ");
  var extra = "", inner = "";
  if (tab === "subs") {
    var eps = 0, lk = 0;
    (s.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { eps++; if ((ep.sources || []).length) lk++; }); });
    extra = eps ? lk + " / " + eps + " épisodes avec un lien" : "Aucun épisode pour l'instant";
    inner += '<span class="mlbell">' + nsvg("bell-ring") + '</span>' + (eps ? '<span class="mlbar"><i style="--p:' + (lk / eps).toFixed(3) + '"></i></span>' : '');
  } else if (pr && pr.t) {
    if (pr.n) extra = pr.n + " / " + pr.t + " vus";
    if (tab === "seen") {
      inner += '<span class="mlring" style="--p:' + pr.p.toFixed(3) + '"><svg viewBox="0 0 36 36" aria-hidden="true"><circle class="bg" cx="18" cy="18" r="15.9" pathLength="100"/><circle class="fg" cx="18" cy="18" r="15.9" pathLength="100"/></svg><b>' + (pr.p >= 1 ? nsvg("check") : Math.round(pr.p * 100) + "%") + '</b></span>';
    } else if (pr.n) inner += '<span class="mlbar"><i style="--p:' + pr.p.toFixed(3) + '"></i></span>';
  }
  if (tab === "seen" && pr && pr.t) {
    var dro = pr.p < 1 && !!readDropped()[s.id];
    if (dro) inner += '<span class="mlstat">Abandonné</span>';
    if (pr.p < 1) inner += '<button type="button" class="mlb rm" data-drop="' + id + '" data-on="' + (dro ? 0 : 1) + '" aria-label="' + (dro ? "Reprendre" : "Abandonner") + '" title="' + (dro ? "Reprendre" : "Abandonner") + '">' + nsvg(dro ? "eye" : "x") + '</button>';
  }
  var acts = (tab === "col" ? '<button type="button" class="mlb rm" data-colrm="' + id + '" aria-label="Retirer de la collection" title="Retirer de la collection">' + nsvg("bookmark-x") + '</button>' : '') + (tab === "list" ? '<button type="button" class="mlb rm" data-mlrm="' + id + '" aria-label="Retirer de ma liste" title="Retirer de ma liste">' + nsvg("bookmark-x") + '</button>' : '') +
    (ro ? (function () { var on = inList(s.id), tt = on ? "Retirer de ma liste" : "Ajouter à ma liste"; return '<button type="button" class="mlb bm' + (on ? ' on' : '') + '" data-lsbm="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + tt + '" title="' + tt + '">' + nsvg("bookmark") + '</button>'; })() : '') +
    (tab === "subs" ? '<button type="button" class="mlb rm" data-unfollow="' + id + '" aria-label="Ne plus suivre" title="Ne plus suivre">' + nsvg("bell-off") + '</button>' : '');
  return '<div class="mlc" style="--i:' + Math.min(i || 0, 14) + '"><div class="poster"><a class="mlhit" href="/serie/' + id + '" aria-label="' + esc(s.name) + '"></a>' +
    (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="">' : '<div class="ph">' + esc(String(s.name).charAt(0)) + '</div>') +
    (langLabel(s) ? '<span class="lang">' + esc(langLabel(s)) + '</span>' : '') + (newEpisode(s) ? newBadge("Nouvel ép.") : '') + inner + acts + '</div>' +
    '<a class="mlmeta" href="/serie/' + id + '"><b>' + esc(s.name) + '</b><span>' + esc(meta) + '</span>' + (extra ? '<em>' + esc(extra) + '</em>' : '') + '</a></div>';
}
/* « Vu » : En cours de visionnage / Terminés / Abandonnés (l'abandon se marque à la main, par profil) */
var DROPKEY = "noir.dropped", MLVIEWKEY = "noir.mlview", seenCat = "going";
function mlViewGet() { return readJSON(MLVIEWKEY, "rows") === "grid" ? "grid" : "rows"; }
function mlViewSet(v) { try { localStorage.setItem(MLVIEWKEY, JSON.stringify(v === "grid" ? "grid" : "rows")); } catch (e) {} }
var MLVIEWICO = { rows: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>', grid: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>' };
var SEENCATS = [["going", "En cours de visionnage"], ["done", "Terminés"], ["drop", "Abandonnés"]];
function readDropped() { var v = readJSON(DROPKEY, {}); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; }
function setDropped(id, on) { var d = readDropped(); if (on) d[id] = Date.now(); else delete d[id]; try { localStorage.setItem(DROPKEY, JSON.stringify(d)); } catch (e) {} }
function seenCatOf(s, drop) { if (drop[s.id]) return "drop"; return s._t && s._n >= s._t ? "done" : "going"; }
function seenCounts(arr) { var d = readDropped(), c = { going: 0, done: 0, drop: 0 }; arr.forEach(function (s) { c[seenCatOf(s, d)]++; }); return c; }
function seenCatAuto(arr) { var c = seenCounts(arr); return c.going ? "going" : c.done ? "done" : c.drop ? "drop" : "going"; }
function seenEmpty(q) {
  if (q) return '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucun résultat</h3><p>Rien ne correspond à « ' + esc(mlQuery.trim()) + ' » dans cette catégorie.</p></div>';
  var T = { going: ["Rien en cours", "Les séries que tu as commencées sans les finir apparaissent ici."], done: ["Rien de terminé", "Une série dont tu as vu tous les épisodes passe ici."], drop: ["Aucun abandon", "Sur une série en cours, clique sur « Abandonner » pour la ranger ici. Tu peux la reprendre quand tu veux."] }[seenCat];
  return '<div class="mlempty">' + nsvg("eye", "mlei") + '<h3>' + T[0] + '</h3><p>' + T[1] + '</p></div>';
}
/* Statistiques : combien de K-Drama, J-Drama, C-Drama… tu as vus (au moins un épisode) */
function mlStatsPaint(L) {
  var el = $("#mlstats"); if (!el) return;
  if (mlShared || !L.seen.length) { el.innerHTML = ""; return; }
  var g = { K: [0, 0], J: [0, 0], C: [0, 0], T: [0, 0], O: [0, 0] }, ep = 0, done = 0;
  L.seen.forEach(function (s) { var d = dramaType(s) || "O", fin = s._t && s._n >= s._t; g[d][0]++; if (fin) { g[d][1]++; done++; } ep += s._n || 0; });
  var tile = function (n, lab, sub, cls) { return '<div class="mlst' + (cls ? " " + cls : "") + '"><b>' + n + '</b><span>' + lab + '</span>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; };
  var fin = function (n) { return n ? n + (n > 1 ? " terminées" : " terminée") : ""; };
  el.innerHTML = '<div class="mlstats">' + tile(L.seen.length, "Séries vues", fin(done), "tot") + tile(ep, ep > 1 ? "Épisodes vus" : "Épisode vu", "", "tot") +
    tile(g.K[0], "K-Drama", fin(g.K[1])) + tile(g.J[0], "J-Drama", fin(g.J[1])) + tile(g.C[0], "C-Drama", fin(g.C[1])) + tile(g.T[0], "Thaï / Taïwan", fin(g.T[1])) + (g.O[0] ? tile(g.O[0], "Autres", fin(g.O[1])) : "") + '</div>';
}
/* Onglet « Vus » : une ligne par série avec progression, dernier épisode vu et prochain à regarder */
function mlSeenRow(s, i) {
  var id = esc(s.id), all = readSeen()[s.id] || {}, pr = mlProgress(s), last = "", next = "", n = 0;
  (s.seasons || []).forEach(function (se) {
    (se.episodes || []).forEach(function (ep) {
      if (all[epKey(se, ep)]) last = "S" + se.number + " · Ép. " + ep.number;
      else if (!next) next = "S" + se.number + " · Ép. " + ep.number;
    });
  });
  var done = pr.t && pr.n >= pr.t, pct = Math.round(pr.p * 100), dr = !done && !!readDropped()[s.id];
  var meta = [isMovie(s) ? "Film" : "Série", s.year, s.rating ? "★ " + s.rating : ""].filter(Boolean).join("  ·  ");
  return '<a class="mls' + (done ? " done" : "") + (dr ? " drop" : "") + '" style="--i:' + Math.min(i || 0, 14) + ';--p:' + pr.p.toFixed(3) + '" href="/serie/' + id + '">' +
    '<span class="mlsp">' + (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="">' : '<em>' + esc(String(s.name).charAt(0)) + '</em>') + '</span>' +
    '<span class="mlsb"><b>' + esc(s.name) + '</b><span class="mlsm">' + esc(meta) + '</span>' +
    '<span class="mlsbar"><i></i></span>' +
    '<span class="mlsl"><span>' + (pr.t ? pr.n + ' / ' + pr.t + ' épisodes · ' + pct + ' %' : 'Aucun épisode') + '</span>' + (last ? '<span>Dernier vu : ' + esc(last) + '</span>' : '') + '</span></span>' +
    '<span class="mlsc ' + (done ? "ok" : "go") + '">' + (done ? nsvg("check") + 'Terminé' : dr ? 'Abandonné' : (next ? 'Suivant<small>' + esc(next) + '</small>' : 'En cours')) + '</span>' +
    (done ? '' : '<button type="button" class="mlsx" data-drop="' + id + '" data-on="' + (dr ? 0 : 1) + '">' + (dr ? "Reprendre" : "Abandonner") + '</button>') + '</a>';
}
function mlEmpty(tab, q) {
  if (mlShared && !q) return '<div class="mlempty">' + nsvg(MLICON[tab], "mlei") + '<h3>Rien ici</h3><p>Cet onglet est vide dans la liste partagée.</p></div>';
  var T = {
    list: ["Ta liste est vide", "Ajoute des titres depuis leur fiche avec « + Ma liste » et retrouve-les ici."],
    subs: ["Aucune série suivie", "Ouvre une fiche et clique sur « Notifier pour un nouvel épisode » : tu seras prévenu dès qu'un lien est posté."],
    seen: ["Rien de vu pour l'instant", "Utilise « Marquer vu » sur la fiche d'une série pour suivre ta progression."]
  }[tab];
  if (q) return '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucun résultat</h3><p>Rien ne correspond à « ' + esc(mlQuery.trim()) + ' » dans cet onglet.</p></div>';
  return '<div class="mlempty">' + nsvg(MLICON[tab], "mlei") + '<h3>' + T[0] + '</h3><p>' + T[1] + '</p><a class="btn" href="/">Explorer le catalogue</a></div>';
}
function mlCount(el, to, animate) {
  to = +to || 0;
  if (!animate || to === 0 || (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) { el.textContent = to; return; }
  var t0 = performance.now(), d = 700;
  (function f(t) { var k = Math.min(1, (t - t0) / d); el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(f); })(t0);
}
function mlSetTabs(L, animate) {
  var box = $("#mltabs"); if (!box) return;
  box.dataset.i = MLTABS.indexOf(listTab);
  MLTABS.forEach(function (k) {
    var b = box.querySelector('[data-listtab="' + k + '"]'); if (!b) return;
    var on = k === listTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false");
    var n = L[k].length, c = b.querySelector("b");
    if (c && c.dataset.n !== String(n)) { c.dataset.n = n; mlCount(c, n, animate); }
  });
}
function mlSharedCols(arr, total) {
  if (!total) return '<div class="mlempty">' + nsvg("layers", "mlei") + '<h3>Aucune collection</h3><p>Cette liste ne contient aucune collection.</p></div>';
  if (!arr.length) return '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucune collection trouvée</h3><p>Aucune collection ne correspond à cette recherche.</p></div>';
  return '<div class="colgrid">' + arr.map(function (c, i) { return colCard(c, i).replace(' href="/collection/p"', ' href="/collection/p#' + colEncode(c) + '"'); }).join("") + '</div>';
}
function mlRenderBody(L, still, swap) {
  var body = $("#mlbody"); if (!body) return;
  var q = mlQuery.trim();
  var so = document.querySelector(".mlsort"); if (so) so.style.display = listTab === "cols" ? "none" : "";
  var cpl = $("#colplus"); if (cpl) cpl.hidden = !!mlShared || !(listTab === "cols" && L.cols.length);
  var msh = $("#mlshare"); if (msh) msh.hidden = !(L.list.length || L.subs.length || L.seen.length);
  if (listTab === "cols") {
    var cq = q.toLowerCase(), carr = L.cols.filter(function (c) { return !cq || c.n.toLowerCase().indexOf(cq) > -1; });
    body.className = swap ? "mlswap" : ""; if (swap) { void body.offsetWidth; body.className = "mlswap"; }
    body.innerHTML = mlShared ? mlSharedCols(carr, L.cols.length) : colGridHTML(carr, L.cols.length);
    var cs = $("#mlsum"); if (cs) cs.textContent = carr.length + (carr.length > 1 ? " collections" : " collection");
    return;
  }
  var arr = mlFilter(L[listTab], listTab), seenMode = listTab === "seen" && !mlShared, chips = "";
  if (seenMode) {
    var cn = seenCounts(L.seen), dd = readDropped();
    chips = '<div class="mlcats" role="tablist">' + SEENCATS.map(function (k) { return '<button type="button" class="mlcat' + (seenCat === k[0] ? " on" : "") + '" role="tab" aria-selected="' + (seenCat === k[0] ? "true" : "false") + '" data-seencat="' + k[0] + '">' + k[1] + '<b>' + cn[k[0]] + '</b></button>'; }).join("") + '<div class="mlview" role="group" aria-label="Affichage">' + [["rows", "Lignes"], ["grid", "Grille"]].map(function (v) { return '<button type="button" class="' + (mlViewGet() === v[0] ? "on" : "") + '" data-mlview="' + v[0] + '" aria-pressed="' + (mlViewGet() === v[0] ? "true" : "false") + '" aria-label="' + v[1] + '" title="' + v[1] + '">' + MLVIEWICO[v[0]] + '</button>'; }).join("") + '</div></div>';
    arr = arr.filter(function (s) { return seenCatOf(s, dd) === seenCat; });
  }
  body.className = swap ? "mlswap" : "";
  if (swap) { void body.offsetWidth; body.className = "mlswap"; }
  body.innerHTML = chips + (arr.length ? (listTab === "seen" && !mlShared && mlViewGet() === "rows" ? '<div class="mlsgrid' + (still ? ' still' : '') + '">' + arr.map(function (s, i) { return mlSeenRow(s, i); }).join("") + '</div>' : listTab === "seen" && !mlShared ? '<div class="mlgrid dense' + (still ? ' still' : '') + '">' + arr.map(function (s, i) { return mlCard(s, i, "seen"); }).join("") + '</div>' : '<div class="mlgrid' + (still ? ' still' : '') + '">' + arr.map(function (s, i) { return mlCard(s, i, mlShared ? "ro" : listTab); }).join("") + '</div>') : (seenMode ? seenEmpty(q) : mlEmpty(listTab, q && L[listTab].length)));
  var sum = $("#mlsum"); if (sum) {
    var n = arr.length;
    if (listTab === "seen" && !mlShared) { var ep = 0; arr.forEach(function (x) { ep += x._n || 0; }); sum.textContent = ep + (ep > 1 ? " épisodes vus" : " épisode vu"); }
    else if (listTab === "subs") sum.textContent = n + (n > 1 ? " séries suivies" : " série suivie");
    else sum.textContent = n + (n > 1 ? " titres" : " titre");
  }
}
function mlBuild() {
  mlQuery = "";
  var L = mlData(), tabs = MLTABS.map(function (k) {
    return '<button type="button" class="mlt' + (k === listTab ? ' on' : '') + '" role="tab" aria-selected="' + (k === listTab ? 'true' : 'false') + '" data-listtab="' + k + '">' + nsvg(MLICON[k]) + '<b data-n="">0</b><span class="l">' + MLLABEL[k] + '</span></button>';
  }).join("");
  var sorts = [["recent", "Récents"], ["az", "A–Z"], ["year", "Année"]].map(function (x) { return '<button type="button" data-mlsort="' + x[0] + '" class="' + (mlSort === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join("");
  $("#app").innerHTML = '<div id="mlroot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1z"/><path class="sp" d="m12 7.2.9 2 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 9.5l2.1-.3z"/></svg>' +
    (mlShared ? '<div class="mlhead"><h1>Liste partagée</h1><p class="note">Aperçu en lecture seule · rien n\'est ajouté à ta liste sans ton accord</p></div></div>' +
      '<div class="mlsact"><button type="button" class="btn" data-mlsadd>' + nsvg("plus") + '<span>Ajouter à ma liste</span></button><a class="btn ghost" href="/ma-liste">' + nsvg("bookmark") + '<span>Voir ma liste</span></a></div>' :
      '<div class="mlhead"><h1>Ma liste' + (BLMODE ? " BL" : "") + '</h1><p class="note">' + (BLMODE ? "Ta liste de l\'espace BL · enregistrée sur cet appareil" : "Enregistrée sur cet appareil") + '</p></div>' +
      '<button type="button" class="btn small ghost share mlshare" id="mlshare" data-mlshare aria-label="Partager toute ma liste" title="Partager toute ma liste" hidden>' + SHICON + '<span>Partager</span></button></div>') +
    '<div class="mltabs four" id="mltabs" data-i="' + MLTABS.indexOf(listTab) + '" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div class="wrap"><div id="mlstats"></div><div class="mltools"><label class="mlsearch">' + nsvg("search") + '<input id="mlq" type="search" placeholder="Rechercher dans ma liste" autocomplete="off" aria-label="Rechercher dans ma liste"></label>' +
    '<div class="mlsort" role="group" aria-label="Trier">' + sorts + '</div><div class="mlend"><span class="mlsum" id="mlsum"></span><button type="button" class="colplus" id="colplus" data-colnew aria-label="Nouvelle collection" title="Nouvelle collection" hidden>' + nsvg("plus") + '</button></div></div><div id="mlbody"></div></div></div>';
  if (listTab === "seen" && !mlShared) seenCat = seenCatAuto(L.seen);
  mlSetTabs(L, true); mlRenderBody(L, false, false); mlStatsPaint(L);
}
function mlPatch(still) { var L = mlData(); mlSetTabs(L, false); mlRenderBody(L, !!still, !still); mlStatsPaint(L); }
function viewMyList() {
  var prev = mlShared;
  mlShared = null;
  if (curPath() === "/ma-liste/p") {
    mlShared = mlShareDecode(location.hash.slice(1));
    if (!mlShared) {
      $("#app").innerHTML = '<div class="wrap"><div class="mlempty" style="margin-top:60px">' + nsvg("layers", "mlei") + '<h3>Liste introuvable</h3><p>Ce lien de partage n\'est pas valide.</p><a class="btn" href="/ma-liste">Ma liste</a></div></div>';
      return;
    }
    if (!prev) { var L0 = mlData(); listTab = L0.list.length ? "list" : L0.subs.length ? "subs" : L0.seen.length ? "seen" : "cols"; }
    mlBuild(); return;
  }
  if (prev) { listTab = "list"; mlBuild(); return; }
  if (colWantTab) { listTab = colWantTab; colWantTab = ""; mlBuild(); return; } if ($("#mlroot")) mlPatch(false); else mlBuild(); }
document.addEventListener("input", function (e) {
  if (e.target && e.target.id === "mlq") { mlQuery = e.target.value; mlRenderBody(mlData(), true, false); }
});
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-mlsort],[data-mlrm],[data-unfollow]") : null; if (!t) return;
  if (t.dataset.mlsort) {
    mlSort = t.dataset.mlsort;
    document.querySelectorAll("[data-mlsort]").forEach(function (b) { b.classList.toggle("on", b === t); });
    mlRenderBody(mlData(), false, true); return;
  }
  var id = t.dataset.mlrm || t.dataset.unfollow, box = t.closest(".mlc");
  var done = function () {
    if (t.dataset.mlrm) { if (inList(id)) toggleList(id); toast("Retiré de ma liste"); }
    else { if (nIsSub(id)) nToggleSub(id); toast("Notifications désactivées pour cette série."); }
    if (curPath() === "/ma-liste") mlPatch(true);
  };
  if (box) { box.classList.add("out"); setTimeout(done, 260); } else done();
});

/* Filtre nouveautés : "" (tout) | "serie" (nouvelles séries) | "ep" (nouveaux épisodes) */
function newOptions(list) {
  var o = [];
  if (list.some(newSeriesFilter)) o.push("serie");
  if (list.some(function (s) { return newEpisode(s); })) o.push("ep");
  return o;
}
var NEWLBL = { serie: "Nouvelles séries", ep: "Nouveaux épisodes" };
/* Plateformes d'origine (TMDB « networks ») : le nom s'écrit dans le style de la marque, sans logo officiel.
   Plusieurs noms TMDB d'une même marque (KBS1, KBS2…) sont regroupés sous un seul filtre. */
var BR_BEBAS = "font-family:'Bebas Neue',Impact,'Arial Narrow',sans-serif;font-weight:400;letter-spacing:.08em;";
var BR_SOFT = "font-family:var(--body);text-transform:none;";
var BRANDS = [
  { n: "Netflix", re: /^netflix/i, c: "#e50914", css: BR_BEBAS + "font-size:1.15em;" },
  { n: "Viki", re: /viki/i, c: "#1fb6ff", css: BR_SOFT + "text-transform:lowercase;font-weight:800;letter-spacing:-.02em;" },
  { n: "TVING", re: /^tving/i, c: "#ff153c", css: "font-weight:900;letter-spacing:.14em;" },
  { n: "Disney+", re: /^disney/i, c: "#4f7cff", css: BR_SOFT + "font-style:italic;font-weight:700;letter-spacing:.01em;" },
  { n: "Prime Video", re: /^(amazon|prime video)/i, c: "#00a8e1", css: BR_SOFT + "text-transform:lowercase;font-weight:800;letter-spacing:-.01em;" },
  { n: "Apple TV+", re: /^apple tv/i, c: "#ffffff", css: BR_SOFT + "font-weight:600;letter-spacing:-.01em;" },
  { n: "iQIYI", re: /^iqiyi|^iq\.com/i, c: "#00d10a", css: BR_SOFT + "text-transform:lowercase;font-weight:800;letter-spacing:-.02em;" },
  { n: "WeTV", re: /^we ?tv/i, c: "#ff7a1a", css: BR_SOFT + "font-weight:800;letter-spacing:-.01em;" },
  { n: "Tencent Video", re: /^tencent/i, c: "#20b2ff", css: BR_SOFT + "font-weight:700;" },
  { n: "Youku", re: /^youku/i, c: "#22b8ff", css: BR_SOFT + "font-weight:800;letter-spacing:-.01em;" },
  { n: "Mango TV", re: /^mango/i, c: "#ffa31a", css: BR_SOFT + "font-weight:800;" },
  { n: "Bilibili", re: /^bilibili/i, c: "#fb7299", css: BR_SOFT + "font-weight:800;" },
  { n: "Viu", re: /^viu/i, c: "#ffc400", css: BR_SOFT + "text-transform:lowercase;font-weight:900;letter-spacing:-.02em;font-size:1.1em;" },
  { n: "Wavve", re: /^wavve/i, c: "#1e6bff", css: BR_SOFT + "text-transform:lowercase;font-weight:800;" },
  { n: "Coupang Play", re: /^coupang/i, c: "#e8402a", css: BR_SOFT + "font-weight:800;" },
  { n: "Hulu", re: /^hulu/i, c: "#1ce783", css: BR_SOFT + "text-transform:lowercase;font-weight:800;letter-spacing:-.02em;" },
  { n: "tvN", re: /^tvn\b/i, c: "#ff2d4f", css: "text-transform:none;font-weight:900;letter-spacing:.02em;" },
  { n: "JTBC", re: /^jtbc/i, c: "#5b8def", css: "font-weight:900;letter-spacing:.1em;" },
  { n: "ENA", re: /^ena$/i, c: "#c9a3ff", css: "font-weight:900;letter-spacing:.14em;" },
  { n: "KBS", re: /^kbs/i, c: "#3d83ee", css: "font-weight:900;letter-spacing:.1em;" },
  { n: "MBC", re: /^mbc/i, c: "#4a90f2", css: "font-weight:900;letter-spacing:.1em;" },
  { n: "SBS", re: /^sbs/i, c: "#ff3b3b", css: "font-weight:900;letter-spacing:.1em;" },
  { n: "Fuji TV", re: /^fuji/i, c: "#ffd23f", css: BR_SOFT + "font-weight:800;" },
  { n: "TBS", re: /^tbs/i, c: "#4fa3ff", css: "font-weight:900;letter-spacing:.12em;" },
  { n: "NTV", re: /^(ntv|nippon tv)/i, c: "#ff8a3d", css: "font-weight:900;letter-spacing:.12em;" },
  { n: "TV Asahi", re: /^tv asahi/i, c: "#ff4d6d", css: BR_SOFT + "font-weight:800;" },
  { n: "Hunan TV", re: /^hunan/i, c: "#ffb020", css: BR_SOFT + "font-weight:800;" },
  { n: "GMM 25", re: /^gmm/i, c: "#ff4fa0", css: "font-weight:900;letter-spacing:.1em;" },
  { n: "Channel 3", re: /^(thai )?channel 3|^ch3/i, c: "#ffd23f", css: BR_SOFT + "font-weight:800;" },
  { n: "One31", re: /^one ?31/i, c: "#35c8ff", css: BR_SOFT + "font-weight:800;" },
  { n: "Thai PBS", re: /^thai ?pbs/i, c: "#35d07f", css: "font-weight:900;letter-spacing:.08em;" }
];
function platBrand(raw) {
  raw = String(raw || "").trim();
  for (var i = 0; i < BRANDS.length; i++) if (BRANDS[i].re.test(raw)) return BRANDS[i];
  return { n: raw, c: "", css: "font-weight:700;letter-spacing:.06em;" };
}
function platBrands(s) {
  var out = [], seen = {};
  ((s && s.networks) || []).forEach(function (r) { var b = platBrand(r); if (b.n && !seen[b.n]) { seen[b.n] = 1; out.push(b); } });
  return out;
}
function platNames(s) { return platBrands(s).map(function (b) { return b.n; }); }
function platMark(b) { return '<span class="wm" style="' + (b.c ? "color:" + b.c + ";" : "") + b.css + '">' + esc(b.n) + '</span>'; }
function platOptions(list) {
  var n = {}; list.forEach(function (s) { platNames(s).forEach(function (x) { n[x] = (n[x] || 0) + 1; }); });
  return Object.keys(n).sort(function (a, b) { return n[b] - n[a] || a.localeCompare(b); });
}
function platChip(name, i) {
  var b = platBrand(name), on = platFilter === name;
  return '<button type="button" class="chip pchip' + (on ? " on" : "") + '" style="' + (b.c ? "--pc:" + b.c + ";" : "") + "--k:" + Math.min(i || 0, 24) + '" data-platf="' + esc(name) + '" aria-pressed="' + (on ? "true" : "false") + '">' + platMark(b) + '</button>';
}
function platRow(plats) {
  if (!plats.length) return "";
  var cur = platFilter ? platMark(platBrand(platFilter)) : "";
  var tog = '<button type="button" class="chip plattab' + (platOpen ? " open" : "") + (platFilter ? " has" : "") + '" data-platopen="1" aria-expanded="' + (platOpen ? "true" : "false") + '"><span>Plateformes</span>' + (cur ? '<span class="platcur">' + cur + '</span>' : '') + '<i class="caret" aria-hidden="true"></i></button>';
  return '<div class="chips langchips platrow">' + tog +
    (platOpen ? '<div class="platall hlbox"><button type="button" class="chip' + (!platFilter ? " on" : "") + '" data-platf="">Toutes</button>' + plats.map(platChip).join("") + '</div>' : '') + '</div>';
}
function newMatch(s) { return (!newFilter || (newFilter === "serie" ? newSeriesFilter(s) : !!newEpisode(s))) && (!kdFilter || dramaType(s) === kdFilter) && (!platFilter || platNames(s).indexOf(platFilter) > -1); }
/* Mini drama : série dont les épisodes durent entre 4 et 20 minutes (champ eprt = durée d'un épisode, remplie depuis TMDB ou à la main) */
function miniDrama(s) { if (!s || s.type === "movie") return false; var n = parseFloat(s.eprt); return n >= 4 && n <= 20; }
function miniMatch(s) { return !miniFilter || miniDrama(s); }
/* Série terminée : statut « Ended / Terminée » (les séries annulées ne comptent pas) */
function ended(s) { return !!s && s.type !== "movie" && /ended|termin/i.test(String(s.status || "")); }
function liveMatch(s) { return !liveFilter || (liveFilter === "2" ? ended(s) : ongoing(s)); }
/* Onglet « Diffusion » : boutons proposés seulement s'il y a des séries correspondantes ("1" = en cours, "2" = terminées) */
function diffOpts(list) { var o = []; if (list.some(ongoing)) o.push(["1", "En cours"]); if (list.some(ended)) o.push(["2", "Terminées"]); return o; }
function langMatch(s) { return !langFilter || (s.langs || []).indexOf(langFilter) > -1; }
function langChips() {
  return '<div class="chips langchips"><span class="chiplbl">Langue</span><button class="chip' + (!langFilter ? " on" : "") + '" data-langf="">Toutes</button>' +
    ["VOSTFR", "VF"].map(function (L) { return '<button class="chip' + (langFilter === L ? " on" : "") + '" data-langf="' + L + '">' + L + '</button>'; }).join("") + '</div>';
}
/* ===== Séries / Films (refonte) : même style que Ma liste (en-tête animé, onglets coulissants, recherche, tri, cartes) ===== */
NICONS.grid = '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>';
NICONS.subs = '<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M7 11h3M13 11h4M7 15h5M15 15h2"/>';
NICONS.mic = '<rect x="9" y="2.5" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3.5"/>';
NICONS.reset = '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>';
var lsQuery = "", lsSort = "recent", lsCtx = null;
var LSTABS = [["", "Tout", "grid"], ["VOSTFR", "VOSTFR", "subs"], ["VF", "VF", "mic"]];
var LSLOGO = {
  "Séries": '<path pathLength="90" d="M4.5 7h15a2 2 0 0 1 2 2v9.5a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><path pathLength="90" d="m8 2.5 4 4.5 4-4.5"/><path class="sp" pathLength="40" style="transform-origin:12.8px 13.8px" d="m10.3 10.9 5 2.9-5 2.9z"/>',
  "Films": '<path pathLength="90" d="M3.5 10V6.5a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1V10"/><path pathLength="90" d="M3.5 10h17v9.5a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1z"/><path pathLength="90" d="m8 5.5-2 4.5M13 5.5l-2 4.5M18 5.5l-2 4.5"/><path class="sp" pathLength="40" style="transform-origin:12px 15.5px" d="m12 12.3.9 2 2.1.3-1.5 1.5.4 2.1-1.9-1-1.9 1 .4-2.1L9 14.6l2.1-.3z"/>'
};
function lsList() { return sortedDb().filter(lsCtx.pred); }
function lsMatch(s) {
  if (filter && (s.genres || []).indexOf(filter) < 0) return false;
  if (!langMatch(s) || !newMatch(s) || !liveMatch(s) || !miniMatch(s)) return false;
  var q = fold(lsQuery); if (q && !titleMatch(s, q)) return false;
  return true;
}
function lsSorted(arr) {
  var a = arr.slice();
  if (lsSort === "az") a.sort(function (x, y) { return String(x.name).localeCompare(String(y.name), "fr"); });
  else if (lsSort === "year") a.sort(function (x, y) { return (parseInt(y.year, 10) || 0) - (parseInt(x.year, 10) || 0); });
  else if (lsSort === "rating") a.sort(function (x, y) { return (parseFloat(y.rating) || 0) - (parseFloat(x.rating) || 0); });
  return a;
}
function lsCard(s, i, tag) {
  var id = esc(s.id), mv = isMovie(s), pr = mv ? null : mlProgress(s);
  var nse = (s.seasons || []).length;
  var meta = [tag === "type" ? (mv ? "Film" : "Série") : "", s.year, s.rating ? "★ " + s.rating : "", !mv && nse ? nse + (nse > 1 ? " saisons" : " saison") : ""].filter(Boolean).join("  ·  ");
  var pb = mv ? [] : platBrands(s);
  var on = inList(s.id);
  return '<div class="mlc" style="--i:' + Math.min(i || 0, 14) + '"><div class="poster"><a class="mlhit" href="/serie/' + id + '" aria-label="' + esc(s.name) + '"></a>' +
    (s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(s.poster)) + '" alt="">' : '<div class="ph">' + esc(String(s.name).charAt(0)) + '</div>') +
    (langLabel(s) ? '<span class="lang">' + esc(langLabel(s)) + '</span>' : '') + (newEpisode(s) ? newBadge("Nouvel ép.") : '') +
    (pb.length ? '<span class="lsplat">' + platMark(pb[0]) + '</span>' : '') +
    (pr && pr.n ? '<span class="mlbar"><i style="--p:' + pr.p.toFixed(3) + '"></i></span>' : '') +
    '<button type="button" class="mlb bm' + (on ? ' on' : '') + '" data-lsbm="' + id + '" aria-pressed="' + (on ? 'true' : 'false') + '" aria-label="' + (on ? 'Retirer de ma liste' : 'Ajouter à ma liste') + '" title="' + (on ? 'Retirer de ma liste' : 'Ajouter à ma liste') + '">' + nsvg("bookmark") + '</button></div>' +
    '<a class="mlmeta" href="/serie/' + id + '"><b>' + esc(s.name) + '</b><span>' + esc(meta) + '</span>' + (pr && pr.n ? '<em>' + pr.n + ' / ' + pr.t + ' vus</em>' : '') + '</a></div>';
}
/* Filtres en volets : une rangée de boutons (Genre, Nouveautés, Catégorie…), un seul volet ouvert à la fois, comme « Plateformes » */
function fBar(groups) {
  groups = groups.filter(function (g) { return g && g.inner; });
  if (!groups.length) return "";
  var open = null;
  var tog = groups.map(function (g) {
    var on = fOpen === g.key; if (on) open = g;
    return '<button type="button" class="chip plattab' + (on ? " open" : "") + (g.cur ? " has" : "") + '" data-fopen="' + g.key + '" aria-expanded="' + (on ? "true" : "false") + '"><span>' + g.label + '</span>' + (g.cur ? '<span class="platcur' + (g.txt ? " tx" : "") + '">' + g.cur + '</span>' : '') + '<i class="caret" aria-hidden="true"></i></button>';
  }).join("");
  return '<div class="chips langchips platrow fbar"><div class="fbtns">' + tog + '</div>' + (open ? '<div class="platall hlbox">' + open.inner + '</div>' : '') + '</div>';
}
function filterGroups(o) {
  var g = [], diffLbl = "";
  (o.diff || []).forEach(function (x) { if (x[0] === liveFilter) diffLbl = x[1]; });
  if (o.lang) g.push({ key: "lang", label: "Langue", txt: 1, cur: langFilter ? esc(langFilter) : "", inner: srChip("data-langf", "", "Toutes", !langFilter) + ["VOSTFR", "VF"].map(function (L) { return srChip("data-langf", L, L, langFilter === L); }).join("") });
  if ((o.genres || []).length) g.push({ key: "genre", label: "Genre", txt: 1, cur: filter ? esc(filter) : "", inner: srChip("data-genre", "", "Tout", !filter) + o.genres.map(function (x) { return srChip("data-genre", x, x, filter === x); }).join("") });
  if ((o.newOpts || []).length) g.push({ key: "new", label: "Nouveautés", txt: 1, cur: newFilter ? esc(NEWLBL[newFilter] || "") : "", inner: srChip("data-newf", "", "Toutes", !newFilter) + o.newOpts.map(function (x) { return srChip("data-newf", x, NEWLBL[x], newFilter === x); }).join("") });
  if ((o.kd || []).length) g.push({ key: "kd", label: "Catégorie", txt: 1, cur: kdFilter ? esc(DRAMA[kdFilter] || "") : "", inner: srChip("data-kdf", "", "Toutes", !kdFilter) + o.kd.map(function (d) { return srChip("data-kdf", d, DRAMA[d], kdFilter === d); }).join("") });
  if ((o.diff || []).length) g.push({ key: "diff", label: "Diffusion", txt: 1, cur: esc(diffLbl), inner: srChip("data-livef", "", "Toutes", !liveFilter) + o.diff.map(function (x) { return srChip("data-livef", x[0], x[1], liveFilter === x[0]); }).join("") });
  if (o.mini) g.push({ key: "mini", label: "Format", txt: 1, cur: miniFilter ? "Mini drama" : "", inner: srChip("data-minif", "", "Tous", !miniFilter) + srChip("data-minif", "1", "Mini drama", miniFilter === "1") });
  if ((o.plats || []).length) g.push({ key: "plat", label: "Plateformes", cur: platFilter ? platMark(platBrand(platFilter)) : "", inner: '<button type="button" class="chip' + (!platFilter ? " on" : "") + '" data-platf="">Toutes</button>' + o.plats.map(platChip).join("") });
  if (o.canDl) g.push({ key: "dl", label: "Téléchargement", txt: 1, cur: dlFilter ? "Avec lien" : "", inner: srChip("data-dlf", "", "Tous", !dlFilter) + srChip("data-dlf", "1", "Avec lien", dlFilter) });
  return g;
}
function lsFilters(list, title) {
  var genres = {};
  list.forEach(function (x) { (x.genres || []).forEach(function (g) { genres[g] = 1; }); });
  var series = title === "Séries";
  return fBar(filterGroups({ genres: Object.keys(genres).sort(), newOpts: series ? newOptions(list) : [], kd: series ? dramaTypes(list) : [], plats: series ? platOptions(list) : [], diff: series ? diffOpts(list) : [], mini: series && list.some(miniDrama) }));
}
function lsSetTabs(list, animate) {
  var box = $("#lstabs"); if (!box) return;
  var idx = 0; LSTABS.forEach(function (t, k) { if (t[0] === langFilter) idx = k; });
  box.dataset.i = idx;
  LSTABS.forEach(function (t, k) {
    var b = box.querySelector('[data-langf="' + t[0] + '"]'); if (!b) return;
    var on = k === idx; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false");
    var n = list.filter(function (x) { return !t[0] || (x.langs || []).indexOf(t[0]) > -1; }).length, c = b.querySelector("b");
    if (c && c.dataset.n !== String(n)) { c.dataset.n = n; mlCount(c, n, animate); }
  });
}
function lsRenderBody(list, still, swap) {
  var body = $("#lsbody"); if (!body) return;
  var arr = lsSorted(list.filter(lsMatch)), sum = $("#lssum");
  body.className = swap ? "mlswap" : "";
  if (swap) { void body.offsetWidth; body.className = "mlswap"; }
  if (arr.length) body.innerHTML = '<div class="mlgrid' + (still ? ' still' : '') + '">' + arr.map(lsCard).join("") + '</div>';
  else {
    var filtered = !!(lsQuery.trim() || filter || langFilter || newFilter || kdFilter || platFilter || liveFilter || miniFilter);
    body.innerHTML = '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucun résultat</h3><p>' + (filtered ? 'Aucun titre ne correspond à ces filtres.' : 'Aucun titre dans cette section pour l\'instant.') + '</p>' + (filtered ? '<button type="button" class="btn ghost" data-lsreset="1">' + nsvg("reset") + '<span>Réinitialiser les filtres</span></button>' : '') + '</div>';
  }
  if (sum) sum.textContent = arr.length + (arr.length > 1 ? " titres" : " titre");
}
function lsBuild(title, list) {
  lsQuery = "";
  var tabs = LSTABS.map(function (t, k) {
    return '<button type="button" class="mlt' + (t[0] === langFilter ? ' on' : '') + '" role="tab" aria-selected="' + (t[0] === langFilter ? 'true' : 'false') + '" data-langf="' + t[0] + '">' + nsvg(t[2]) + '<b data-n="">0</b><span class="l">' + t[1] + '</span></button>';
  }).join("");
  var sorts = [["recent", "Récents"], ["az", "A–Z"], ["year", "Année"], ["rating", "Note"]].map(function (x) { return '<button type="button" data-lssort="' + x[0] + '" class="' + (lsSort === x[0] ? 'on' : '') + '">' + x[1] + '</button>'; }).join("");
  $("#app").innerHTML = '<div id="lsroot" data-t="' + esc(title) + '"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (LSLOGO[title] || LSLOGO["Séries"]) + '</svg>' +
    '<div><h1>' + esc(title) + '</h1><p class="note" id="lsnote"></p></div></div>' +
    '<div class="mltabs" id="lstabs" data-i="0" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div class="wrap"><div class="mltools"><label class="mlsearch">' + nsvg("search") + '<input id="lsq" type="search" placeholder="Rechercher dans ' + esc(title.toLowerCase()) + '" autocomplete="off" aria-label="Rechercher"></label>' +
    '<div class="mlsort" role="group" aria-label="Trier">' + sorts + '</div><span class="mlsum" id="lssum"></span></div>' +
    '<div class="lsf intro" id="lsf"></div><div id="lsbody"></div></div></div>';
  lsPatch(list, true, false);
}
function lsPatch(list, animate, swap) {
  var title = lsCtx.title;
  var newOpts = title === "Séries" ? newOptions(list) : [];
  if (newOpts.indexOf(newFilter) < 0) newFilter = "";
  var kd = title === "Séries" ? dramaTypes(list) : [];
  if (kd.indexOf(kdFilter) < 0) kdFilter = "";
  var plats = title === "Séries" ? platOptions(list) : [];
  if (plats.indexOf(platFilter) < 0) platFilter = "";
  if (miniFilter && (title !== "Séries" || !list.some(miniDrama))) miniFilter = "";
  if (liveFilter && (title !== "Séries" || !diffOpts(list).some(function (x) { return x[0] === liveFilter; }))) liveFilter = "";
  var note = $("#lsnote"); if (note) note.textContent = list.length + (list.length > 1 ? " titres" : " titre");
  lsSetTabs(list, animate);
  var f = $("#lsf"); if (f) { if (!animate) f.classList.remove("intro"); f.innerHTML = lsFilters(list, title); }
  var q = $("#lsq"); if (q && q.value !== lsQuery) q.value = lsQuery;
  Array.prototype.forEach.call(document.querySelectorAll("[data-lssort]"), function (b) { b.classList.toggle("on", b.dataset.lssort === lsSort); });
  lsRenderBody(list, !swap && !animate, swap);
}
function viewList(title, pred) {
  lsCtx = { title: title, pred: pred };
  var list = lsList();
  if (!list.length) { $("#app").innerHTML = '<div class="wrap listhead"><h1>' + esc(title) + '</h1><p class="note">0 titre</p></div>' + emptyBox("Rien ici", "Aucun titre dans cette section pour l'instant.", '<a class="btn ghost" href="/">Retour à l\'accueil</a>'); return; }
  var root = $("#lsroot");
  if (root && root.dataset.t === title) lsPatch(list, false, true); else lsBuild(title, list);
}
document.addEventListener("input", function (e) {
  if (e.target && e.target.id === "lsq" && lsCtx) { lsQuery = e.target.value; lsRenderBody(lsList(), true, false); }
});
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-lssort],[data-lsbm],[data-lsreset]") : null; if (!t || (!lsCtx && !t.dataset.lsbm)) return;
  if (t.dataset.lssort) {
    lsSort = t.dataset.lssort;
    Array.prototype.forEach.call(document.querySelectorAll("[data-lssort]"), function (b) { b.classList.toggle("on", b === t); });
    lsRenderBody(lsList(), false, true); return;
  }
  if (t.dataset.lsreset) {
    filter = langFilter = newFilter = kdFilter = platFilter = ""; liveFilter = false; miniFilter = ""; lsQuery = ""; platOpen = false; fOpen = "";
    lsPatch(lsList(), false, true); return;
  }
  e.preventDefault();
  var on = toggleList(t.dataset.lsbm);
  t.classList.toggle("on", on); t.setAttribute("aria-pressed", on ? "true" : "false");
  t.title = on ? "Retirer de ma liste" : "Ajouter à ma liste"; t.setAttribute("aria-label", t.title);
  t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop");
  toast(on ? "Ajouté à ma liste" : "Retiré de ma liste");
});

/* Recherche multilingue : on ignore la casse, les accents et la ponctuation, et on compare
   avec le titre, le titre original et tous les titres alternatifs / traductions de TMDB (champ aka) */
var FOLDC = new Map();
function fold(x) {
  if (typeof x === "string") {
    var hit = FOLDC.get(x); if (hit !== undefined) return hit;
    if (FOLDC.size > 20000) FOLDC.clear();
    var r = foldRaw(x); FOLDC.set(x, r); return r;
  }
  return foldRaw(x);
}
function foldRaw(x) {
  x = String(x || "").toLowerCase();
  try { x = x.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (e) {}
  try { x = x.replace(/[^\p{L}\p{N}]+/gu, " "); } catch (e) { x = x.replace(/[^a-z0-9\u00c0-\uffff]+/g, " "); }
  return x.trim();
}
function titleMatch(s, n) {
  if (!n) return false;
  var names = [s.name, s.original_name].concat(Array.isArray(s.aka) ? s.aka : []);
  for (var i = 0; i < names.length; i++) { if (names[i] && fold(names[i]).indexOf(n) > -1) return true; }
  return false;
}
/* Titres dans toutes les langues, depuis une réponse TMDB avec translations + alternative_titles */
/* Titre anglais, comme l'affiche TMDB en anglais : traduction anglaise (US d'abord), sinon titre original */
function englishName(t, movie) {
  var tr = ((t.translations && t.translations.translations) || []).filter(function (r) { return r.iso_639_1 === "en"; });
  tr.sort(function (a, b) { return (b.iso_3166_1 === "US") - (a.iso_3166_1 === "US"); });
  for (var i = 0; i < tr.length; i++) {
    var n = tr[i].data && (movie ? tr[i].data.title : tr[i].data.name);
    if (n && String(n).trim()) return Promise.resolve(String(n).trim());
  }
  return tmdb((movie ? "/movie/" : "/tv/") + t.id, { language: "en-US" })
    .then(function (x) { return String((movie ? x.title : x.name) || "").trim(); })
    .catch(function () { return ""; });
}
function withEnglish(movie) {
  return function (t) { return englishName(t, movie).then(function (en) { t.en_name = en; return t; }); };
}
function akaFrom(t, movie) {
  var out = [], seen = {};
  function add(x) { x = String(x || "").trim(); var k = x.toLowerCase(); if (x && !seen[k]) { seen[k] = 1; out.push(x); } }
  ((t.translations && t.translations.translations) || []).forEach(function (r) { add(r.data && (movie ? r.data.title : r.data.name)); });
  var al = t.alternative_titles || {};
  (al.titles || al.results || []).forEach(function (r) { add(r.title); });
  add(t.original_title || t.original_name);
  return out;
}

/* Acteurs de la distribution dont le nom correspond à la recherche */
function actorMatches(needle, lim) {
  if (!needle || needle.length < 2) return [];
  var map = {};
  scoped().forEach(function (s) {
    (s.cast || []).forEach(function (c) {
      if (!c || !c.name) return;
      var k = fold(c.name); if (k.indexOf(needle) < 0) return;
      var e = map[k] || (map[k] = { name: c.name, n: 0 }); e.n++;
    });
  });
  return Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.n - a.n || a.name.localeCompare(b.name, "fr"); }).slice(0, lim || 8);
}
function actorsBlock(list) {
  if (!list.length) return "";
  return '<div class="wrap actres"><h3 class="note">Acteurs</h3><div class="actchips">' + list.map(function (a, i) {
    return '<a class="actchip" style="--k:' + Math.min(i, 12) + '" href="/acteur/' + encodeURIComponent(a.name) + '"><span class="ai" data-actph="' + esc(a.name) + '">' + esc(a.name.charAt(0)) + '</span><span class="at"><b>' + esc(a.name) + '</b><small>' + a.n + (a.n > 1 ? " titres" : " titre") + '</small></span></a>';
  }).join("") + '</div></div>';
}
function actorsGrid(list) {
  return '<div class="actgrid">' + list.map(function (a, i) {
    return '<a class="actcard" style="--k:' + Math.min(i, 12) + '" href="/acteur/' + encodeURIComponent(a.name) + '"><span class="ap" data-actph="' + esc(a.name) + '">' + esc(a.name.charAt(0)) + '</span><span class="at"><b>' + esc(a.name) + '</b><small>' + a.n + (a.n > 1 ? " titres" : " titre") + '</small></span></a>';
  }).join("") + '</div>';
}
/* Photos des acteurs : déjà en cache = tout de suite ; sinon /api/person (3 à la fois, après une courte pause pour ne pas charger à chaque lettre tapée) */
var actPhotoTimer = 0;
function actPhotoPaint(el, p) {
  if (!el || !p || !p.photo || !/^\/[\w-]+\.(jpg|png)$/i.test(p.photo)) return;
  var url = IMG + (el.classList.contains("ap") ? "w342" : "w185") + p.photo, im = new Image();
  im.onload = function () { if (el.isConnected) el.innerHTML = '<img src="' + esc(url) + '" alt="">'; };
  im.src = url;
}
function actPhotos(root) {
  clearTimeout(actPhotoTimer);
  var pend = [];
  Array.prototype.forEach.call((root || document).querySelectorAll("[data-actph]"), function (el) {
    var name = el.getAttribute("data-actph"), c = personCached(fold(name));
    if (c) actPhotoPaint(el, c); else pend.push(el);
  });
  if (!pend.length) return;
  actPhotoTimer = setTimeout(function () {
    var i = 0;
    function next() {
      while (i < pend.length) {
        var el = pend[i++]; if (!el.isConnected) continue;
        var name = el.getAttribute("data-actph"), key = fold(name), items = actorTitles(name);
        if (!items.length || (personFail[key] && Date.now() - personFail[key] < 30000)) continue;
        personFetch(key, items).then(function (p) { actPhotoPaint(el, p); }, function () {}).then(next);
        return;
      }
    }
    next(); next(); next();
  }, 350);
}
/* ===== Recherche (refonte) : même style que Ma liste / Séries (en-tête animé, onglets coulissants, tri, cartes) ===== */
NICONS.srtv = '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="m8 2.5 4 3.5 4-3.5"/>';
NICONS.srfilm = '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/>';
var srSort = "rel", srSig = null;
NICONS.sract = '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/>';
var SRTABS = [["", "Tout", "grid"], ["tv", "Séries", "srtv"], ["movie", "Films", "srfilm"], ["actor", "Acteurs", "sract"]];
var SRSORTS = [["rel", "Pertinence"], ["recent", "Récents"], ["az", "A–Z"], ["year", "Année"], ["rating", "Note"]];
var SRLOGO = '<path pathLength="90" d="M10.5 4a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13z"/><path pathLength="90" d="m15.4 15.4 5.6 5.6"/><path class="sp" pathLength="40" style="transform-origin:10.5px 10.5px" d="m10.5 7.4.7 1.8 1.9.3-1.4 1.3.4 1.9-1.6-.9-1.6.9.4-1.9L7.9 9.5l1.9-.3z"/>';
function srRank(s, n) {
  if (!n) return 0;
  var names = [s.name, s.original_name].concat(Array.isArray(s.aka) ? s.aka : []), best = 3;
  for (var i = 0; i < names.length; i++) {
    var f = fold(names[i]); if (!f) continue;
    if (f === n) return 0;
    if (f.indexOf(n) === 0) best = Math.min(best, 1);
    else if (i < 2 && f.indexOf(n) > -1) best = Math.min(best, 2);
  }
  return best;
}
function srSorted(arr, needle) {
  var a = arr.slice(), mode = srSort;
  if (mode === "rel" && !needle) mode = "recent";
  if (mode === "rel") {
    var r = {}; a.forEach(function (s) { r[s.id] = srRank(s, needle); });
    a = a.map(function (s, i) { return { s: s, i: i }; }).sort(function (x, y) { return (r[x.s.id] - r[y.s.id]) || (x.i - y.i); }).map(function (x) { return x.s; });
  }
  else if (mode === "az") a.sort(function (x, y) { return String(x.name).localeCompare(String(y.name), "fr"); });
  else if (mode === "year") a.sort(function (x, y) { return (parseInt(y.year, 10) || 0) - (parseInt(x.year, 10) || 0); });
  else if (mode === "rating") a.sort(function (x, y) { return (parseFloat(y.rating) || 0) - (parseFloat(x.rating) || 0); });
  return a;
}
function srOther(s) { return (!filter || (s.genres || []).indexOf(filter) > -1) && langMatch(s) && newMatch(s) && (!dlFilter || hasDl(s)) && liveMatch(s) && miniMatch(s); }
function srChip(attr, val, label, on) { return '<button type="button" class="chip' + (on ? " on" : "") + '" ' + attr + '="' + esc(val) + '">' + esc(label) + '</button>'; }
function srRow(label, items) { return '<div class="chips langchips"><span class="chiplbl">' + label + '</span>' + items + '</div>'; }
function srFilters(o) {
  return fBar(filterGroups({ lang: true, genres: o.genres, newOpts: o.newOpts, kd: o.kd, plats: o.plats, diff: o.diff, mini: o.mini, canDl: o.canDl }));
}
function srBuild() {
  var tabs = SRTABS.map(function (t) { return '<button type="button" class="mlt" role="tab" aria-selected="false" data-typef="' + t[0] + '">' + nsvg(t[2]) + '<b data-n="">0</b><span class="l">' + t[1] + '</span></button>'; }).join("");
  var sorts = SRSORTS.map(function (x) { return '<button type="button" data-srsort="' + x[0] + '" class="' + (srSort === x[0] ? "on" : "") + '">' + x[1] + '</button>'; }).join("");
  $("#app").innerHTML = '<div id="srroot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + SRLOGO + '</svg>' +
    '<div><h1>Recherche</h1><p class="note srnote" id="srnote"></p></div></div>' +
    '<div class="mltabs four" id="srtabs" data-i="0" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div id="sract"></div><div class="wrap"><div class="mltools"><div class="mlsort" role="group" aria-label="Trier">' + sorts + '</div><span class="mlsum" id="srsum"></span>' +
    '<a class="btn small ghost" id="srclose" href="/">Fermer la recherche</a></div><div class="lsf intro" id="srf"></div><div id="srbody"></div></div></div>';
}
var SR_PAGE = 48, srIO = null;
function srMore(list, shown) {
  if (srIO) { srIO.disconnect(); srIO = null; }
  var sent = document.querySelector("#srbody .srmore"); if (!sent) return;
  var grid = document.querySelector("#srbody .mlgrid"); if (!grid) return;
  function add() {
    var next = Math.min(list.length, shown + SR_PAGE), html = "";
    for (var i = shown; i < next; i++) html += lsCard(list[i], i, "type");
    grid.classList.add("still"); grid.insertAdjacentHTML("beforeend", html); shown = next;
    if (shown >= list.length) { if (srIO) { srIO.disconnect(); srIO = null; } sent.remove(); return true; }
    return false;
  }
  if (!("IntersectionObserver" in window)) { while (!add()) {} return; }
  srIO = new IntersectionObserver(function (en) { if (en[0].isIntersecting) add(); }, { rootMargin: "900px 0px" });
  srIO.observe(sent);
}
function viewSearch(q) {
  q = q || "";
  var needle = fold(q) || q.trim().toLowerCase();
  var base = sortedDb().filter(function (s) { return !needle || titleMatch(s, needle); });
  var canDl = dlOpen();
  if (!canDl) dlFilter = false;
  var genres = {};
  base.forEach(function (s) { (s.genres || []).forEach(function (g) { genres[g] = 1; }); });
  if (filter) genres[filter] = 1;
  var newOpts = newOptions(base); if (newOpts.indexOf(newFilter) < 0) newFilter = "";
  var kd = dramaTypes(base); if (kd.indexOf(kdFilter) < 0) kdFilter = "";
  var plats = platOptions(base); if (plats.indexOf(platFilter) < 0) platFilter = "";
  var miniAny = base.some(miniDrama); if (!miniAny) miniFilter = "";
  var diff = diffOpts(base); if (liveFilter && !diff.some(function (x) { return x[0] === liveFilter; })) liveFilter = "";
  var pool = base.filter(srOther), counts = [pool.length, 0, 0, 0];
  pool.forEach(function (s) { counts[isMovie(s) ? 2 : 1]++; });
  var allActors = actorMatches(needle, 999), isAct = typeFilter === "actor";
  counts[3] = allActors.length;
  var found = srSorted(pool.filter(function (s) { return !typeFilter || isAct || (typeFilter === "movie") === isMovie(s); }), needle);
  var sig = [typeFilter, filter, langFilter, newFilter, kdFilter, platFilter, dlFilter, liveFilter, miniFilter, srSort].join("|");
  var fresh = !$("#srroot");
  var swap = !fresh && srSig !== null && sig !== srSig;
  srSig = sig;
  if (fresh) srBuild();
  var actors = allActors.slice(0, 8), nn = isAct ? allActors.length : found.length;
  $("#srroot").classList.toggle("actmode", isAct);
  $("#srnote").innerHTML = nn + (nn > 1 ? " résultats" : " résultat") + (q.trim() ? ' pour <span class="srq">« ' + esc(q.trim()) + ' »</span>' : " au catalogue");
  var box = $("#srtabs"), idx = 0;
  SRTABS.forEach(function (t, k) {
    var b = box.querySelector('[data-typef="' + t[0] + '"]'); if (!b) return;
    var on = t[0] === typeFilter; if (on) idx = k;
    b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false");
    var c = b.querySelector("b");
    if (t[0] === "actor" && (!needle || needle.length < 2)) { if (c) { c.dataset.n = "x"; c.textContent = ""; } }
    else if (c && c.dataset.n !== String(counts[k])) { c.dataset.n = counts[k]; mlCount(c, counts[k], fresh); }
  });
  box.dataset.i = idx;
  var f = $("#srf"); if (!fresh) f.classList.remove("intro");
  f.innerHTML = base.length && !isAct ? srFilters({ genres: Object.keys(genres).sort(), newOpts: newOpts, kd: kd, plats: plats, diff: diff, mini: miniAny, canDl: canDl }) : "";
  $("#sract").innerHTML = isAct ? "" : actorsBlock(actors);
  $("#srsum").textContent = isAct ? allActors.length + (allActors.length > 1 ? " acteurs" : " acteur") : found.length + (found.length > 1 ? " titres" : " titre");
  $("#srclose").setAttribute("href", searchBack);
  Array.prototype.forEach.call(document.querySelectorAll("[data-srsort]"), function (b) { b.classList.toggle("on", b.dataset.srsort === srSort); });
  if (srIO) { srIO.disconnect(); srIO = null; }
  var body = $("#srbody");
  body.className = swap ? "mlswap" : "";
  if (swap) { void body.offsetWidth; body.className = "mlswap"; }
  if (isAct) {
    body.innerHTML = allActors.length
      ? actorsGrid(allActors.slice(0, 24)) + (allActors.length > 24 ? '<p class="note" style="margin:18px 0 0">24 acteurs affichés sur ' + allActors.length + '. Précise ta recherche pour affiner.</p>' : "")
      : '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>' + (needle.length < 2 ? "Cherche un acteur" : "Aucun acteur") + '</h3><p>' + (needle.length < 2 ? "Tape au moins deux lettres du nom d\'un acteur." : "Aucun acteur du catalogue ne correspond à ces mots.") + '</p></div>';
  }
  else if (found.length) { body.innerHTML = '<div class="mlgrid' + (fresh || swap ? "" : " still") + '">' + found.slice(0, SR_PAGE).map(function (s, i) { return lsCard(s, i, "type"); }).join("") + '</div>' + (found.length > SR_PAGE ? '<div class="srmore" style="height:1px"></div>' : ""); srMore(found, SR_PAGE); }
  else if (needle && !base.length) {
    body.innerHTML = '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Rien trouvé</h3><p>' + (actors.length ? "Aucun titre ne correspond à ces mots, mais des acteurs correspondent juste au-dessus." : "Aucun titre ne correspond. Essaie un autre mot, ou demande-le-moi.") + '</p>' +
      '<div class="row"><a class="btn" href="/demande/' + encodeURIComponent(q.trim()) + '">Demander ce titre</a><a class="btn ghost" href="/">Retour à l\'accueil</a></div></div>';
  } else {
    body.innerHTML = '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucun résultat</h3><p>Aucun titre ne correspond à ces filtres.</p><button type="button" class="btn ghost" data-srreset="1">' + nsvg("reset") + '<span>Réinitialiser les filtres</span></button></div>';
  }
  actPhotos($("#srroot"));
}
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-srsort],[data-srreset]") : null; if (!t || !$("#srroot")) return;
  if (t.dataset.srsort) { srSort = t.dataset.srsort; viewSearch(curQ); return; }
  filter = langFilter = newFilter = kdFilter = platFilter = ""; typeFilter = ""; dlFilter = false; liveFilter = false; miniFilter = ""; platOpen = false; fOpen = "";
  viewSearch(curQ);
});

/* Téléchargement : liens ajoutés par l'admin (film, saison entière, épisode) */
var dlMode = false;
function hasDl(s) {
  if (!s) return false;
  if ((s.downloads || []).length) return true;
  return (s.seasons || []).some(function (se) {
    return (se.downloads || []).length || (se.episodes || []).some(function (ep) { return (ep.downloads || []).length; });
  });
}
var PLAYICON = '<svg class="dlic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';
var DLICON = '<svg class="dlic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/></svg>';
/* Fiche : prochain épisode à voir, bouton « vu », stats de téléchargement */
function nextUp(s, seen) {
  var any = false, k; for (k in seen) if (seen[k]) { any = true; break; }
  if (!any) return null;
  var ss = s.seasons || [];
  for (var i = 0; i < ss.length; i++) { var eps = ss[i].episodes || []; for (var j = 0; j < eps.length; j++) if ((eps[j].sources || []).length && !seen[epKey(ss[i], eps[j])]) return i + "|" + j; }
  return null;
}
function seenBtnInner(on) {
  return (on ? '<svg class="dlic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>' : '<svg class="dlic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>') + '<span>' + (on ? "Vu" : "Marquer vu") + '</span>';
}
function dlStat(se) {
  var eps = se.episodes || [], n = eps.filter(function (e) { return (e.downloads || []).length; }).length, p = eps.length ? Math.round(100 * n / eps.length) : 0;
  return '<div class="dlstat"><span class="dlpg' + (n && n < eps.length ? " part" : "") + '"><i style="width:' + p + '%"></i></span><span>' + n + '/' + eps.length + ' épisode' + (eps.length > 1 ? 's' : '') + ' avec lien de téléchargement</span></div>';
}
document.addEventListener("click", function (e) { var t = e.target.closest && e.target.closest(".ep small:not(.d)"); if (t) t.classList.toggle("open"); });
function dlLinks(arr, label, cls, meta) {
  arr = arr || [];
  return arr.map(function (x) {
    var full = label + (arr.length > 1 ? " · " + x.name : "");
    return '<button type="button" class="btn small' + (cls || "") + '" data-dlopen="1" data-dlname="' + esc(full) + '" data-dlurl="' + esc(safeUrl(x.url)) + '" data-dlq="' + esc(x.quality || "") + '" data-dlsize="' + esc(x.size || "") + '">' + DLICON + '<span>' + esc(full) + '</span>' + (meta && (x.quality || x.size) ? '<span class="dlm">' + esc([x.quality, x.size].filter(Boolean).join(" · ")) + '</span>' : "") + '</button>';
  }).join("");
}
/* un seul bouton « Télécharger » quand il y a plusieurs liens : le choix se fait dans une petite fenêtre */
function dlButtons(arr, label, cls) {
  arr = arr || [];
  if (arr.length < 2) return dlLinks(arr, label, cls);
  var data = arr.map(function (x) { return { name: x.name, url: x.url, quality: x.quality, size: x.size }; });
  return '<button type="button" class="btn small' + (cls || "") + '" data-dlchoose="' + esc(JSON.stringify(data)) + '" data-dlname="' + esc(label) + '">' + DLICON + '<span>' + esc(label) + '</span></button>';
}
(function () {
  var box = document.createElement("div");
  box.className = "dlmodal"; box.id = "dlchoose"; box.hidden = true;
  box.innerHTML = '<div class="dlcard" role="dialog" aria-modal="true" aria-labelledby="dlc-t">' +
    '<button type="button" class="dlx" id="dlc-x" aria-label="Fermer">×</button>' +
    '<div class="dlhead"><span class="dltag">' + DLICON + 'Téléchargement</span></div>' +
    '<h3 id="dlc-t">Choisis ton lien</h3><div class="dlchoices" id="dlc-list"></div>' +
    '<p class="dlfoot">Les liens mènent vers des hébergeurs différents : prends celui qui marche le mieux pour toi.</p></div>';
  document.body.appendChild(box);
  function close() { box.hidden = true; }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-dlchoose]");
    if (b) {
      var arr = []; try { arr = JSON.parse(b.getAttribute("data-dlchoose")) || []; } catch (x) {}
      $("#dlc-list").innerHTML = dlLinks(arr, "Télécharger", "", true);
      (document.querySelector("dialog#player[open]") || document.body).appendChild(box);
      box.hidden = false;
      var f = box.querySelector("[data-dlopen]"); if (f) f.focus();
      return;
    }
    if (e.target === box || e.target.id === "dlc-x") close();
    else if (e.target.closest("#dlc-list [data-dlopen]")) close();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) { close(); e.stopPropagation(); } }, true);
})();

document.addEventListener("click", function (e) {
  if (!e.target.closest("[data-godl]")) return;
  dlMode = true;
  var sec = $("#seasons"); if (!sec) return;
  sec.classList.add("dlmode");
  document.querySelectorAll("[data-dltab]").forEach(function (x) {
    var on = x.dataset.dltab === "dl";
    x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false");
  });
  sec.scrollIntoView({ behavior: "smooth", block: "start" });
});

/* Fenêtre de téléchargement : lien + Copier / Ouvrir + qualité et taille */
(function () {
  var box = document.createElement("div");
  box.className = "dlmodal"; box.id = "dlmodal"; box.hidden = true;
  box.innerHTML = '<div class="dlcard" role="dialog" aria-modal="true" aria-labelledby="dlm-t">' +
    '<button type="button" class="dlx" id="dlm-x" aria-label="Fermer">×</button>' +
    '<div class="dlhead"><span class="dltag">' + DLICON + 'Téléchargement</span></div>' +
    '<h3 id="dlm-t"></h3><div class="dlmeta" id="dlm-meta"></div>' +
    '<div class="dlwarn" id="dlm-warn" role="note" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20z"/><path d="M12 10v4"/><path d="M12 17h.01"/></svg><p><b>DLSurf contient des publicités.</b> Fais attention à ce que tu cliques, et installe le navigateur <b>Brave</b> (il bloque les pubs) pour télécharger tranquillement.</p></div>' +
    '<ol class="dlsteps" id="dlm-steps"><li class="on"><i>1</i><span>Débloquer</span></li><li><i>2</i><span>Télécharger</span></li></ol>' +
    '<div class="dlad" id="dlm-ad"><div class="adt"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="1.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg><b>Débloque le lien en un clic</b></div>' +
    '<p>Une pub s\'ouvre dans un nouvel onglet : ne clique sur rien, ferme-la simplement pour revenir ici. C\'est ce qui permet de garder le site gratuit, merci !</p>' +
    '<button type="button" class="btn" id="dlm-adgo">Voir la pub pour débloquer</button></div>' +
    '<div class="dllink" id="dlm-url" hidden></div>' +
    '<div class="dlbtns" id="dlm-btns" hidden><a class="btn" id="dlm-open" target="_blank" rel="noopener noreferrer">' + DLICON + '<span>Ouvrir le lien</span></a><button type="button" class="btn ghost" id="dlm-copy">Copier le lien</button></div>' +
    '<p class="dlfoot">Le lien s\'ouvre sur le site de l\'hébergeur. Si le téléchargement ne démarre pas, copie le lien et colle-le dans ton navigateur.</p></div>';
  document.body.appendChild(box);
  var AD_URL = "https://exteriorsingularsharply.com/vi505s58ib?key=27027f4e669d53db2f88ab994262ff92";
  var waiting = false, leftAt = 0, adTimer = 0, backT = 0, realUrl = "";
  function setStep(n) {
    var li = box.querySelectorAll("#dlm-steps li"); if (li.length < 2) return;
    li[0].className = n === 1 ? "on" : "done"; li[0].firstChild.textContent = n === 1 ? "1" : "✓";
    li[1].className = n === 2 ? "on" : "";
  }
  function lock() {
    waiting = false; leftAt = 0; clearTimeout(adTimer); clearTimeout(backT); backT = 0;
    $("#dlm-ad").hidden = false; $("#dlm-url").hidden = true; $("#dlm-btns").hidden = true;
    $("#dlm-url").textContent = ""; $("#dlm-open").removeAttribute("href"); setStep(1);
    var g = $("#dlm-adgo"); g.disabled = false; g.textContent = "Voir la pub pour débloquer";
  }
  function unlock(quiet) {
    waiting = false; clearTimeout(adTimer);
    $("#dlm-url").textContent = realUrl; $("#dlm-open").href = realUrl;
    $("#dlm-ad").hidden = true; $("#dlm-url").hidden = false; $("#dlm-btns").hidden = false; setStep(2);
    if (!quiet) toast("Lien débloqué, merci !");
  }
  /* Dès que le visiteur est parti vers la pub puis revient (focus, onglet visible, ou n'importe quel geste sur la page), on débloque.
     Même un retour très rapide débloque : on attend juste 1 s depuis le départ, au lieu de rester bloqué. */
  function adBack() {
    if (!waiting || !leftAt || backT) return;
    backT = setTimeout(function () { backT = 0; if (waiting) unlock(); }, Math.max(0, 1000 - (Date.now() - leftAt)));
  }
  function adLeft() { if (waiting && !leftAt) { leftAt = Date.now(); clearTimeout(adTimer); } }
  window.addEventListener("blur", adLeft);
  window.addEventListener("focus", adBack);
  document.addEventListener("visibilitychange", function () { document.hidden ? adLeft() : adBack(); });
  ["pointermove", "pointerdown", "touchstart", "keydown", "scroll"].forEach(function (ev) {
    document.addEventListener(ev, function () { if (waiting && leftAt && !document.hidden) adBack(); }, { passive: true, capture: true });
  });
  function close() { box.hidden = true; lock(); realUrl = ""; box.dataset.url = ""; }
  function copy(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt);
    return new Promise(function (res, rej) {
      var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); }
      ta.remove();
    });
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest("[data-dlopen]");
    if (b) {
      $("#dlm-t").textContent = b.dataset.dlname;
      var tile = function (l, v) { return '<div class="dlt"><i>' + l + '</i><b>' + esc(v) + '</b></div>'; };
      var meta = [];
      if (b.dataset.dlq) meta.push(tile("Qualité", b.dataset.dlq));
      if (b.dataset.dlsize) meta.push(tile("Taille", b.dataset.dlsize));
      meta.push(tile("Hébergeur", hostName(b.dataset.dlurl)));
      $("#dlm-meta").innerHTML = meta.join(""); $("#dlm-meta").hidden = !meta.length;
      var wn = $("#dlm-warn"); if (wn) wn.hidden = stSlug(hostName(b.dataset.dlurl)) !== "dlsurf";
      realUrl = b.dataset.dlurl;
      box.dataset.url = realUrl;
      lock();
      /* si le lecteur est ouvert, la fenêtre doit être dedans pour passer au-dessus */
      (document.querySelector("dialog#player[open]") || document.body).appendChild(box);
      box.hidden = false;
      if (!adsOn()) { unlock(true); var ob = $("#dlm-open"); if (ob) ob.focus(); return; }
      $("#dlm-adgo").focus();
      return;
    }
    if (e.target.id === "dlm-adgo") {
      var a = document.createElement("a");
      a.href = AD_URL; a.target = "_blank"; a.rel = "noopener noreferrer";
      document.body.appendChild(a); a.click(); a.remove();
      waiting = true; leftAt = 0;
      e.target.disabled = true; e.target.textContent = "Ferme la pub pour continuer…";
      clearTimeout(adTimer);
      adTimer = setTimeout(function () {
        if (waiting && !leftAt) { waiting = false; var g = $("#dlm-adgo"); g.disabled = false; g.textContent = "Réessayer (autorise les pop-ups)"; }
      }, 8000);
      return;
    }
    if (e.target === box || e.target.id === "dlm-x") close();
    else if (e.target.id === "dlm-copy") copy(box.dataset.url).then(function () { toast("Lien copié"); var cb = $("#dlm-copy"); cb.textContent = "Copié ✓"; cb.classList.add("ok"); clearTimeout(cb.t); cb.t = setTimeout(function () { cb.textContent = "Copier le lien"; cb.classList.remove("ok"); }, 1600); }, function () { toast("Copie impossible, sélectionne le lien à la main"); });
    else if (e.target.closest("#dlm-open")) setTimeout(close, 100);
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) close(); });
})();

/* ===== Bandes-annonces : données TMDB, chip de la fiche, section du panneau et lecteur perso =====
   Le lecteur utilise l'API YouTube (iframe) sans ses commandes : tout ce qui est affiché (lecture, barre, volume, plein écran) est le nôtre. */
function vidsFrom(t) {
  var r = (t && t.videos && t.videos.results) || [], ol = String((t && t.original_language) || "");
  var all = r.filter(function (v) { return v && v.site === "YouTube" && v.key && (v.type === "Trailer" || v.type === "Teaser"); })
    .map(function (v) { return { v: v, s: (v.type === "Trailer" ? 0 : 10) + (v.official ? 0 : 5) + (v.size ? -Math.min(v.size, 2160) / 100000 : 0) }; })
    .sort(function (a, b) { return a.s - b.s; }).map(function (x) { return x.v; });
  function pick(fn) { for (var i = 0; i < all.length; i++) if (fn(all[i])) return all[i]; return null; }
  var used = {}, out = [];
  function add(v, lab) {
    if (!v) return;
    if (used[v.key]) { var o = out.filter(function (x) { return x.key === String(v.key); })[0]; if (o && o.lab.indexOf(lab) < 0) o.lab += " / " + lab; return; }
    used[v.key] = 1; out.push({ key: String(v.key), name: String(v.name || "").slice(0, 80), type: v.type, lab: lab });
  }
  var vo = pick(function (v) { return ol && v.iso_639_1 === ol; }) || pick(function (v) { return !v.iso_639_1; });
  var en = pick(function (v) { return v.iso_639_1 === "en"; });
  var fr = pick(function (v) { return v.iso_639_1 === "fr"; });
  add(vo, "Original"); add(en, "Anglais"); add(fr, "Français");
  if (!out.length && all.length) add(all[0], "Original");
  return out.slice(0, 3);
}
var TVI = {
  play: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 4h4v16h-4zM13.5 4h4v16h-4z"/></svg>',
  vol: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5l4.5 4v-13l-4.5 4z" fill="currentColor"/><path d="m16 9.5 5 5m0-5-5 5"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
};
function trailerChip(s) {
  if (!trailersOn() || !s || !(s.videos || []).length) return "";
  return '<button type="button" class="tchip" data-trailer="' + esc(s.id) + '"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>Bande-annonce</button>';
}
function trailersSection() {
  var on = trailersOn();
  return pnCard("film", "Bandes-annonces" + pnPill(on, "Activées", "Désactivées"), "Réservé au Head admin.",
    '<div class="pnseg" role="tablist"><button type="button" class="pnopt' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-settrailers="on">' + pnIco("check") + '<span><b>Activées</b><small>Chip sur les fiches</small></span></button><button type="button" class="pnopt' + (on ? '' : ' on') + '" role="tab" aria-selected="' + (on ? 'false' : 'true') + '" data-settrailers="off">' + pnIco("lock") + '<span><b>Désactivées</b><small>Masquées partout</small></span></button></div>' +
    '<p class="note">' + (on
      ? 'Activées : les fiches qui ont une vidéo affichent « Bande-annonce » et la lisent dans le lecteur du site. Les vidéos viennent de TMDB : pour les fiches déjà au catalogue, lance « Tout mettre à jour depuis TMDB ».'
      : 'Désactivées : le bouton « Bande-annonce » est caché pour tout le monde.') + '</p>', 2);
}
var AVCATS = [["k", "K-Drama"], ["j", "J-Drama"], ["c", "C-Drama"], ["t", "Thaï"], ["b", "BL"], ["x", "Spécial"]];
function avatarsSection() {
  var list = avatarItems(), opts = AVCATS.map(function (c) { return '<option value="' + c[0] + '">' + c[1] + '</option>'; }).join("");
  var rows = list.length ? '<div class="pnavs">' + list.map(function (x) {
    return '<div class="pnav"><img src="' + esc(x.src) + '" alt="" loading="lazy"><span><b>' + esc(x.name || "Photo") + '</b><small>' + esc((AVCATS.filter(function (c) { return c[0] === x.cat; })[0] || AVCATS[5])[1]) + '</small></span><button type="button" class="btn danger small" data-avdel="' + esc(x.id) + '">Retirer</button></div>';
  }).join("") + '</div>' : '<p class="note">Aucune photo ajoutée pour l\'instant.</p>';
  return pnCard("user", "Photos de profil" + pnPill(list.length > 0, list.length + (list.length > 1 ? " photos" : " photo"), "Aucune"), "Ajoute des photos que tout le monde pourra choisir pour son profil.",
    '<div class="pnavform"><label class="f"><span>Nom</span><input type="text" id="avname" maxlength="24" autocomplete="off" placeholder="ex. Hallyu Star"></label>' +
    '<label class="f"><span>Catégorie</span><select id="avcat">' + opts + '</select></label>' +
    '<label class="btn small ghost pnavfile" style="display:inline-flex;align-items:center;gap:8px">Choisir des images et les ajouter<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="order:-1;flex:none"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg><input type="file" id="avfile" accept="image/*" multiple hidden></label></div>' +
    '<p class="note">Tu peux choisir plusieurs images d\'un coup (le champ Nom sert de préfixe, sinon le nom du fichier est utilisé). Chaque image est rognée en carré (256 px) et envoyée dans ton dépôt GitHub (dossier avatars). Il faut avoir lié GitHub dans le volet admin.</p>' + rows, 3);
}
function blSection() {
  var on = blEnabled();
  return pnCard("globe", "Espace BL" + pnPill(on, "Activé", "Désactivé"), "Réservé au Head admin.",
    '<div class="pnseg" role="tablist"><button type="button" class="pnopt' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-setbl="on">' + pnIco("check") + '<span><b>Activé</b><small>Visible par tous</small></span></button><button type="button" class="pnopt' + (on ? '' : ' on') + '" role="tab" aria-selected="' + (on ? 'false' : 'true') + '" data-setbl="off">' + pnIco("lock") + '<span><b>Désactivé</b><small>Visible seulement par toi</small></span></button></div>' +
    '<p class="note">' + (on
      ? 'Activé : l\'onglet BL, ses titres, ses demandes et l\'ajout par les uploadeurs BL sont ouverts.'
      : 'Désactivé : pour tout le monde sauf toi, l\'onglet BL disparaît, /bl renvoie à l\'accueil, les titres BL sont introuvables (même dans Ma liste) et les uploadeurs BL ne peuvent plus ajouter. Les fiches BL restent intactes, tu les vois toujours.') + '</p>', 2);
}
var TV = { vol: 100, muted: false, q: "hd1080", box: null, p: null, list: [], i: 0, ready: false, playing: false, seeking: false, seekTo: 0, timer: 0, idle: 0, fail: 0, name: "" };
function tvFmt(n) { n = Math.max(0, Math.floor(n || 0)); var m = Math.floor(n / 60), s = n % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
function tvq(id) { return document.getElementById(id); }
function ytReady(cb) {
  if (window.YT && YT.Player) return cb();
  (ytReady.q = ytReady.q || []).push(cb);
  if (ytReady.l) return;
  ytReady.l = 1;
  var prev = window.onYouTubeIframeAPIReady;
  window.onYouTubeIframeAPIReady = function () { if (prev) try { prev(); } catch (e) {} var q = ytReady.q || []; ytReady.q = []; q.forEach(function (f) { try { f(); } catch (e) {} }); };
  var sc = document.createElement("script"); sc.src = "https://www.youtube.com/iframe_api"; sc.async = true;
  sc.onerror = function () { ytReady.l = 0; tvFail(); };
  document.head.appendChild(sc);
}
function tvBuild() {
  if (TV.box) return TV.box;
  var b = document.createElement("div"); b.className = "tvm"; b.hidden = true; b.setAttribute("role", "dialog"); b.setAttribute("aria-label", "Bande-annonce");
  b.innerHTML = '<div class="tvbox"><div class="tvstage paused" id="tv-stage"><div id="tv-yt"></div>' +
    '<div class="tvtop"><div class="tvtitle"><small id="tv-type"></small><b id="tv-name"></b></div><button type="button" class="tvic" id="tv-x" aria-label="Fermer">' + TVI.x + '</button></div>' +
    '<div class="tvsk l" id="tv-skl"><span></span></div><div class="tvsk r" id="tv-skr"><span></span></div><button type="button" class="tvbig isplay" id="tv-big" aria-label="Lecture">' + TVI.play + '</button>' +
    '<div class="tvbot"><div class="tvbar" id="tv-bar"><i class="b" id="tv-buf"></i><i class="p" id="tv-pos"></i></div>' +
    '<div class="tvrow"><button type="button" class="tvic" id="tv-pp" aria-label="Lecture / pause">' + TVI.play + '</button><button type="button" class="tvic" id="tv-mu" aria-label="Son">' + TVI.vol + '</button>' +
    '<input type="range" class="tvvol" id="tv-vol" min="0" max="100" value="100" aria-label="Volume"><span class="tvtime" id="tv-time">0:00 / 0:00</span><span class="tvsp"></span>' +
    '<div class="tvqw"><div class="tvqm" id="tv-qm"></div><button type="button" class="tvic tvqb" id="tv-q" aria-label="Qualité">' + TVI.gear + '<span id="tv-ql">Auto</span></button></div>' +
    '</div></div>' +
    '<div class="tvload" id="tv-load"><div class="tvmsg"><span>Lecteur indisponible</span><a class="btn small ghost" id="tv-yl" target="_blank" rel="noopener noreferrer" href="#">Voir sur YouTube</a></div></div></div>' +
    '<div class="tvths" id="tv-ths"></div></div>';
  document.body.appendChild(b); TV.box = b;
  var st = tvq("tv-stage"), bar = tvq("tv-bar");
  b.addEventListener("click", function (e) {
    var t = e.target;
    if (TV.touch && !TV.wasOn && t.closest && t.closest("#tv-stage") && !t.closest("#tv-big")) { tvTapReg(e); TV.touch = false; return; }
    if (t === b || (t.classList && t.classList.contains("tvbox"))) return tvClose();
    if (t.closest("#tv-x")) return tvClose();
    if (t.closest("#tv-pp") || t.closest("#tv-big")) return tvToggle();
    if (t.closest("#tv-mu")) return tvMute();
    var qo = t.closest("[data-tvq]"); if (qo) return tvSetQ(qo.dataset.tvq);
    if (t.closest("#tv-q")) return tvQMenu();
    if (t.closest("#tv-qm")) return;
    tvq("tv-qm").classList.remove("open");
    var th = t.closest("[data-tvi]"); if (th) return tvGo(+th.dataset.tvi);
    if (t.closest("#tv-bar") || t.closest("#tv-vol") || t.closest(".tvtop") || t.closest("#tv-yl")) return;
    if (t.closest("#tv-stage")) tvStageTap(e);
  });
  /* commandes visibles au survol, qui se cachent seules pendant la lecture */
  var wake = function () {
    st.classList.add("on"); st.classList.remove("hide"); clearTimeout(TV.idle);
    var arm = function () {
      TV.idle = setTimeout(function () {
        if (!TV.playing) return;
        if (TV.seeking || st.querySelector(".tvbot:hover, .tvtop:hover") || tvq("tv-qm").classList.contains("open")) return arm();
        st.classList.remove("on"); st.classList.add("hide");
      }, TV.playing ? 2400 : 3500);
    };
    arm();
  };
  st.addEventListener("pointermove", wake); st.addEventListener("pointerdown", wake);
  st.addEventListener("pointerdown", function (e) { TV.touch = e.pointerType === "touch" || e.pointerType === "pen"; TV.wasOn = st.classList.contains("on"); }, true);
  st.addEventListener("pointerleave", function (e) { if (e.pointerType === "touch" || e.pointerType === "pen" || !TV.playing) return; clearTimeout(TV.idle); if (!TV.seeking) { st.classList.remove("on"); st.classList.remove("hide"); tvq("tv-qm").classList.remove("open"); } });
  TV.wake = wake;
  /* barre de progression : clic ou glisser */
  var scrub = function (e) {
    var r = bar.getBoundingClientRect(), k = Math.min(1, Math.max(0, (e.clientX - r.left) / Math.max(1, r.width)));
    var d = (TV.p && TV.p.getDuration && TV.p.getDuration()) || 0;
    TV.seekTo = k * d; tvq("tv-pos").style.width = (k * 100) + "%"; tvq("tv-time").textContent = tvFmt(TV.seekTo) + " / " + tvFmt(d);
  };
  bar.addEventListener("pointerdown", function (e) { if (!TV.ready) return; TV.seeking = true; bar.classList.add("drag"); try { bar.setPointerCapture(e.pointerId); } catch (x) {} scrub(e); });
  bar.addEventListener("pointermove", function (e) { if (TV.seeking) scrub(e); });
  var up = function () { if (!TV.seeking) return; TV.seeking = false; bar.classList.remove("drag"); try { TV.p.seekTo(TV.seekTo, true); } catch (x) {} };
  bar.addEventListener("pointerup", up); bar.addEventListener("pointercancel", up);
  tvq("tv-vol").addEventListener("input", function () { if (!TV.ready) return; var v = +this.value; if (v > 0) TV.vol = v; TV.muted = v === 0; tvAudio(); });
  document.addEventListener("keydown", function (e) {
    if (!TV.box || TV.box.hidden) return;
    var ae = document.activeElement, k = e.key;
    if (k === "Escape") { if (!document.fullscreenElement) tvClose(); return; }
    if (k === " " || k === "k" || k === "K") { if (k === " " && ae && /^(BUTTON|INPUT)$/.test(ae.tagName)) return; e.preventDefault(); tvToggle(); TV.wake(); }
    else if (k === "ArrowRight" || k === "ArrowLeft") { if (ae && ae.id === "tv-vol") return; e.preventDefault(); if (TV.ready) try { TV.p.seekTo(Math.max(0, TV.p.getCurrentTime() + (k === "ArrowRight" ? 5 : -5)), true); } catch (x) {} TV.wake(); }
    else if (k === "m" || k === "M") { tvMute(); TV.wake(); }
    else if (k === "f" || k === "F") { /* plein écran désactivé pour les bandes-annonces */ }
  });
  return b;
}
function tvMuteIcon() { tvq("tv-mu").innerHTML = TV.muted ? TVI.mute : TVI.vol; }
/* le son est géré par notre propre état (TV.vol / TV.muted) et réappliqué à chaque vidéo : plus d'inversion mute / pas mute */
function tvAudio() {
  if (TV.ready) { try { TV.p.setVolume(TV.vol); if (TV.muted) TV.p.mute(); else TV.p.unMute(); } catch (x) {} }
  var r = tvq("tv-vol"); if (r) r.value = TV.muted ? 0 : TV.vol;
  tvMuteIcon();
}
/* qualité : YouTube décide parfois seul, on demande la meilleure et on laisse le choix */
var TVQN = { highres: "4320p", hd2880: "2880p", hd2160: "2160p", hd1440: "1440p", hd1080: "1080p", hd720: "720p", large: "480p", medium: "360p", small: "240p", tiny: "144p", auto: "Auto", default: "Auto" };
function tvApplyQ() {
  if (!TV.ready) return;
  try { if (TV.q === "auto") { TV.p.setPlaybackQuality("default"); } else { TV.p.setPlaybackQualityRange(TV.q, TV.q); TV.p.setPlaybackQuality(TV.q); } } catch (x) {}
  tvq("tv-ql").textContent = TV.q === "auto" ? "Auto" : (TVQN[TV.q] || TV.q);
}
function tvSetQ(q) {
  TV.q = q; tvApplyQ();
  /* setPlaybackQuality ne recharge pas toujours le flux : on relance à la même seconde */
  if (TV.ready && q !== "auto") { try { var c = TV.p.getCurrentTime(), k = (TV.list[TV.i] || {}).key; if (k && TV.p.getPlaybackQuality && TV.p.getPlaybackQuality() !== q) { TV.p.loadVideoById({ videoId: k, startSeconds: c, suggestedQuality: q }); } } catch (x) {} }
  tvq("tv-qm").classList.remove("open");
}
function tvQMenu() {
  var m = tvq("tv-qm");
  if (m.classList.contains("open")) return m.classList.remove("open");
  var lv = []; try { lv = TV.p.getAvailableQualityLevels() || []; } catch (x) {}
  lv = lv.filter(function (q) { return TVQN[q] && q !== "default" && q !== "auto"; });
  if (!lv.length) lv = ["hd2160", "hd1440", "hd1080", "hd720", "large", "medium"];
  m.innerHTML = ["auto"].concat(lv).map(function (q) { return '<button type="button" data-tvq="' + q + '"' + (q === TV.q ? ' class="on"' : '') + '>' + TVQN[q] + '</button>'; }).join("");
  m.classList.add("open");
}
/* double-tap au doigt : à gauche -10 s, à droite +10 s (on peut enchaîner), au centre lecture / pause */
TVI.skl = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M11 6.2v11.6a.7.7 0 0 1-1.1.6L2.2 12.6a.7.7 0 0 1 0-1.2l7.7-5.8a.7.7 0 0 1 1.1.6z"/><path d="M21 6.2v11.6a.7.7 0 0 1-1.1.6l-7.7-5.8a.7.7 0 0 1 0-1.2l7.7-5.8a.7.7 0 0 1 1.1.6z"/></svg>';
TVI.skr = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13 6.2v11.6a.7.7 0 0 0 1.1.6l7.7-5.8a.7.7 0 0 0 0-1.2l-7.7-5.8a.7.7 0 0 0-1.1.6z"/><path d="M3 6.2v11.6a.7.7 0 0 0 1.1.6l7.7-5.8a.7.7 0 0 0 0-1.2L4.1 5.6A.7.7 0 0 0 3 6.2z"/></svg>';
function tvSide(e) { var r = tvq("tv-stage").getBoundingClientRect(), k = (e.clientX - r.left) / Math.max(1, r.width); return k < .36 ? "l" : k > .64 ? "r" : "c"; }
function tvSkip(side) {
  if (!TV.ready) return;
  try {
    var d = TV.p.getDuration() || 0, c = TV.p.getCurrentTime() || 0, n = Math.max(0, c + (side === "r" ? 10 : -10));
    if (d) n = Math.min(Math.max(0, d - .5), n);
    TV.p.seekTo(n, true);
  } catch (x) {}
  var now = Date.now();
  TV.acc = (TV.skSide === side && now - (TV.skT || 0) < 900) ? TV.acc + 10 : 10; TV.skSide = side; TV.skT = now;
  var el = tvq(side === "r" ? "tv-skr" : "tv-skl"), o = tvq(side === "r" ? "tv-skl" : "tv-skr");
  o.classList.remove("show");
  el.firstChild.innerHTML = (side === "r" ? TVI.skr : TVI.skl) + (side === "r" ? "+" : "−") + TV.acc + " s";
  el.classList.remove("show"); void el.offsetWidth; el.classList.add("show");
  tvTick();
}
function tvTapReg(e) {
  if (!TV.touch) return;
  var side = tvSide(e), now = Date.now();
  if (side === "c") return;
  clearTimeout(TV.tapT);
  if (TV.lt && now - TV.lt < 320 && TV.ls === side) { TV.lt = now; tvSkip(side); return; }
  TV.lt = now; TV.ls = side;
}
function tvStageTap(e) {
  if (!TV.touch) return tvToggle();
  var side = tvSide(e), now = Date.now();
  clearTimeout(TV.tapT);
  if (side === "c") { TV.lt = 0; return tvToggle(); }
  if (TV.lt && now - TV.lt < 320 && TV.ls === side) { TV.lt = now; tvSkip(side); return; }
  TV.lt = now; TV.ls = side;
  TV.tapT = setTimeout(function () { TV.lt = 0; tvToggle(); }, 320);
}
function tvToggle() { if (!TV.ready) return; try { if (TV.playing) TV.p.pauseVideo(); else TV.p.playVideo(); } catch (x) {} }
function tvMute() {
  if (!TV.ready) return;
  TV.muted = !TV.muted;
  if (!TV.muted && TV.vol < 5) TV.vol = 60;
  tvAudio();
}
function tvFull() {
  return; /* plus de plein écran pour les bandes-annonces */
  var st = tvq("tv-stage"), fe = document.fullscreenElement || document.webkitFullscreenElement;
  if (fe) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  var rq = st.requestFullscreen || st.webkitRequestFullscreen; if (rq) try { rq.call(st); } catch (x) {}
}
function tvState(e) {
  var st = tvq("tv-stage"), S = window.YT && YT.PlayerState, d = e.data;
  if (!S) return;
  TV.playing = d === S.PLAYING || d === S.BUFFERING;
  var shownPlaying = d === S.PLAYING;
  var was = st.classList.contains("playing");
  st.classList.toggle("paused", !TV.playing); st.classList.toggle("playing", TV.playing);
  var bg = tvq("tv-big"); bg.innerHTML = TV.playing ? TVI.pause : TVI.play; bg.classList.toggle("isplay", !TV.playing);
  if (TV.playing && !was && st.classList.contains("ready")) { st.classList.add("flash"); clearTimeout(TV.fl); TV.fl = setTimeout(function () { st.classList.remove("flash"); }, 1000); }
  if (!TV.playing) { st.classList.remove("flash"); }
  if (!TV.playing && d !== S.BUFFERING) { /* en pause : les commandes restent affichées */ clearTimeout(TV.idle); }
  tvq("tv-pp").innerHTML = TV.playing ? TVI.pause : TVI.play;
  if (shownPlaying) { st.classList.remove("stuck"); if (!st.classList.contains("ready")) { st.classList.add("ready"); tvAudio(); tvApplyQ(); } }
  if (d === S.ENDED) { try { TV.p.seekTo(0, true); TV.p.pauseVideo(); } catch (x) {} }
  if (TV.wake) TV.wake();
}
function tvFail() {
  if (!TV.box || TV.box.hidden) return;
  var l = tvq("tv-load"); l.classList.add("msg");
  var v = TV.list[TV.i]; tvq("tv-yl").href = v ? "https://www.youtube.com/watch?v=" + encodeURIComponent(v.key) : "https://www.youtube.com/";
  tvq("tv-stage").classList.remove("ready");
}
function tvTick() {
  if (!TV.ready || TV.seeking) return;
  try {
    var d = TV.p.getDuration() || 0, c = TV.p.getCurrentTime() || 0;
    tvq("tv-pos").style.width = d ? (Math.min(1, c / d) * 100) + "%" : "0";
    tvq("tv-buf").style.width = ((TV.p.getVideoLoadedFraction() || 0) * 100) + "%";
    tvq("tv-time").textContent = tvFmt(c) + " / " + tvFmt(d);
  } catch (x) {}
}
function tvGo(i) {
  var v = TV.list[i]; if (!v) return;
  TV.i = i;
  tvq("tv-type").textContent = (v.type === "Teaser" ? "Teaser" : "Bande-annonce") + (v.lab ? " · " + v.lab : "");
  tvq("tv-name").textContent = TV.name || v.name;
  Array.prototype.forEach.call(document.querySelectorAll("#tv-ths .tvth"), function (b, k) { b.classList.toggle("on", k === i); });
  var st = tvq("tv-stage"), ld = tvq("tv-load"); st.classList.remove("ready"); ld.classList.remove("msg");
  tvq("tv-pos").style.width = "0"; tvq("tv-buf").style.width = "0"; tvq("tv-time").textContent = "0:00 / 0:00";
  st.classList.remove("stuck"); clearTimeout(TV.stuck);
  TV.stuck = setTimeout(function () { if (!st.classList.contains("ready") && !ld.classList.contains("msg")) st.classList.add("stuck"); }, 2500);
  clearTimeout(TV.fail); TV.fail = setTimeout(function () { if (!st.classList.contains("ready")) tvFail(); }, 12000);
  ytReady(function () {
    if (!TV.box || TV.box.hidden) return;
    var key = (TV.list[TV.i] || {}).key; if (!key) return;
    if (TV.p && TV.p.loadVideoById) { try { TV.p.loadVideoById({ videoId: key, suggestedQuality: TV.q === "auto" ? "default" : TV.q }); } catch (x) {} tvAudio(); return; }
    if (TV.p) return;
    TV.p = new YT.Player("tv-yt", {
      host: "https://www.youtube-nocookie.com", videoId: key,
      playerVars: { controls: 0, rel: 0, modestbranding: 1, iv_load_policy: 3, playsinline: 1, disablekb: 1, fs: 0, autoplay: 1, origin: location.origin },
      events: {
        onReady: function () { TV.ready = true; tvAudio(); tvApplyQ(); try { TV.p.playVideo(); } catch (x) {} },
        onStateChange: tvState,
        onError: function () { tvFail(); }
      }
    });
  });
}
function tvOpen(id, start) {
  var s = byId(id); if (!s || !trailersOn()) return;
  var list = (s.videos || []).filter(function (v) { return v && v.key; }).slice(0, 3); if (!list.length) return;
  tvBuild();
  TV.list = list; TV.name = s.name || "";
  var bg = hqb(s);
  tvq("tv-load").style.backgroundImage = bg ? 'linear-gradient(rgba(0,0,0,.62),rgba(0,0,0,.62)),url("' + String(bg).replace(/"/g, "%22") + '")' : "none";
  tvq("tv-ths").innerHTML = list.length > 1 ? list.map(function (v, k) {
    return '<button type="button" class="tvth" data-tvi="' + k + '"><img src="https://i.ytimg.com/vi/' + encodeURIComponent(v.key) + '/mqdefault.jpg" alt="" loading="lazy"><span>' + esc(v.lab || (v.type === "Teaser" ? "Teaser" : "Bande-annonce")) + (v.name ? " · " + esc(v.name) : "") + '</span></button>';
  }).join("") : "";
  TV.box.hidden = false; document.documentElement.style.overflow = "hidden"; tvq("tv-qm").classList.remove("open"); tvq("tv-ql").textContent = TV.q === "auto" ? "Auto" : (TVQN[TV.q] || TV.q); tvq("tv-vol").value = TV.muted ? 0 : TV.vol; tvMuteIcon();
  clearInterval(TV.timer); TV.timer = setInterval(tvTick, 250);
  tvGo(start || 0);
  if (TV.wake) TV.wake();
}
function tvClose() {
  if (!TV.box || TV.box.hidden) return;
  try { if (document.fullscreenElement) document.exitFullscreen(); } catch (x) {}
  try { if (TV.ready) TV.p.pauseVideo(); } catch (x) {}
  clearInterval(TV.timer); clearTimeout(TV.idle); clearTimeout(TV.fail); clearTimeout(TV.stuck); clearTimeout(TV.tapT);
  TV.box.hidden = true; TV.playing = false; document.documentElement.style.overflow = "";
}
document.addEventListener("click", function (e) {
  var b = e.target.closest && e.target.closest("[data-trailer]");
  if (b) { e.preventDefault(); tvOpen(b.dataset.trailer, 0); }
});
/* quitter la fiche pendant la lecture ferme le lecteur */
window.addEventListener("popstate", function () { tvClose(); });

/* Épisode venu de TMDB : vignette (still), durée et note en plus du titre, du résumé et de la date */
function tmdbEp(e) {
  var o = { number: e.episode_number, name: e.name, overview: e.overview || "", air_date: e.air_date || "", sources: [] };
  if (e.still_path && /^\/[\w.-]+$/.test(e.still_path)) o.still = e.still_path;
  if (+e.runtime > 0) o.runtime = +e.runtime;
  if (+e.vote_average > 0) o.vote = Math.round(+e.vote_average * 10) / 10;
  return o;
}
/* ===== Épisodes de la fiche : saison en menu déroulant, vue grille ou liste (PC et mobile) ===== */
var EPVIEWKEY = "noir.epview";
function epView() {
  var v = ""; try { v = localStorage.getItem(EPVIEWKEY) || ""; } catch (e) {}
  return v === "grid" || v === "list" ? v : (window.innerWidth <= 720 ? "list" : "grid");
}
function fmtDateShort(d) {
  if (!d) return "";
  try { var x = new Date(d + "T00:00:00"); return isNaN(x) ? d : x.toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return d; }
}
function epThumb(s, ep) {
  if (ep.still && /^\/[\w.-]+$/.test(ep.still)) return "https://image.tmdb.org/t/p/w300" + ep.still;
  var b = s.backdrop || s.poster || "";
  return b ? String(b).replace(/\/t\/p\/(?:w\d+|original)\//, "/t/p/w500/") : "";
}
var EPI = function (d, w) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (w || 2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
var EPI_GRID = EPI('<rect x="4" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.2"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.2"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.2"/>');
var EPI_LIST = EPI('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4 6h.01M4 12h.01M4 18h.01" stroke-width="3"/>');
var EPI_EXP = EPI('<path d="m7 9 5-5 5 5"/><path d="m7 15 5 5 5-5"/>');
var EPI_CHEV = EPI('<path d="m6 9 6 6 6-6"/>');
function epBarHtml(s, si, multi) {
  var pick = "";
  if (multi) {
    var cur = s.seasons[si], cn = (cur.episodes || []).length;
    pick = '<div class="seasonpick"><button type="button" class="chip plattab seasontog" data-seasonopen="1" aria-expanded="false" aria-haspopup="listbox"><span class="sl">' + esc(cur.name || "Saison " + cur.number) + '</span><span class="cnt">' + cn + (cn > 1 ? " épisodes" : " épisode") + '</span><i class="caret" aria-hidden="true"></i></button><div class="platall seasonall" role="tablist">' +
      s.seasons.map(function (se, i) {
        var c = (se.episodes || []).length, nm = se.name || "Saison " + se.number;
        return '<button type="button" class="chip' + (i === si ? " on" : "") + '" role="tab" aria-selected="' + (i === si ? "true" : "false") + '" data-seasontab="' + i + '" data-nm="' + esc(nm) + '" data-cnt="' + c + (c > 1 ? " épisodes" : " épisode") + '"><span>' + esc(nm) + '</span><small>' + c + '</small></button>';
      }).join("") + '</div></div>';
  }
  var v = epView();
  return '<div class="epbar">' + pick + '<div class="eptools" role="group" aria-label="Affichage des épisodes">' +
    '<button type="button" class="ept' + (v === "grid" ? " on" : "") + '" data-epview="grid" aria-label="Grille" title="Grille">' + EPI_GRID + '</button>' +
    '<button type="button" class="ept' + (v === "list" ? " on" : "") + '" data-epview="list" aria-label="Liste" title="Liste">' + EPI_LIST + '</button>' +
    '<button type="button" class="ept" data-epexp aria-label="Tout déplier ou replier" title="Tout déplier / replier">' + EPI_EXP + '</button></div></div>';
}
function epCardHtml(s, i, ep, k, seen, isNext) {
  var n = (ep.sources || []).length, fresh = !seen && isRecent(ep.air_date), today = new Date().toISOString().slice(0, 10);
  var key = esc(s.id) + "|" + i + "|" + esc(ep.number), th = epThumb(s, ep);
  var air = ep.air_date ? (ep.air_date <= today ? "Diffusé" : "Bientôt") : "";
  var meta = [fmtRuntime(ep.runtime || s.eprt), fmtDateShort(ep.air_date), +ep.vote > 0 ? "★ " + (+ep.vote).toFixed(1).replace(".", ",") : ""].filter(Boolean).map(function (x) { return "<span>" + esc(x) + "</span>"; });
  if (!n) meta.push('<span class="off">Sans source</span>'); else if (n > 1 && isHead()) meta.push("<span>" + n + " sources</span>");
  var img = th ? '<img src="' + esc(th) + '" alt="" loading="lazy" decoding="async">' : '<span class="epno">' + esc(ep.number) + "</span>";
  var thumb = n ? '<button type="button" class="epimg" data-playep="' + key + '" aria-label="Lire l\'épisode ' + esc(ep.number) + '">' + img + '<span class="epplay">' + PLAYICON + '</span></button>' : '<div class="epimg off">' + img + "</div>";
  var ov = String(ep.overview || "").trim();
  return '<article class="epc' + (seen ? " seen" : "") + (isNext ? " next" : "") + '" style="--k:' + Math.min(k, 12) + '"><div class="epth">' + thumb +
    '<span class="bdg st">' + PLAYICON + 'À suivre</span>' + (air ? '<span class="bdg air">' + air + "</span>" : "") + '</div>' +
    '<b class="epti">' + esc(ep.number) + ". " + esc(ep.name || "Épisode " + ep.number) + (fresh ? " " + newBadge("Nouveau") : "") + "</b>" +
    '<div class="epmeta">' + meta.join("") + "</div>" +
    (ov ? '<div class="epov"><p>' + esc(ov) + "</p>" + (ov.length > 110 ? '<button type="button" class="epmore" data-epmore><span class="mo">Voir plus</span><span class="ml">Voir moins</span>' + EPI_CHEV + "</button>" : "") + "</div>" : "") +
    '<div class="act"><button type="button" class="seenbtn' + (seen ? " on" : "") + '" data-seen="' + key + '" aria-label="Marquer comme vu" title="Marquer comme vu">' + seenBtnInner(seen) + "</button>" +
    (ov ? '<button type="button" class="epchev" data-epmore aria-label="Afficher le résumé">' + EPI_CHEV + "</button>" : "") + "</div>" +
    (dlOpen() ? '<div class="dlact">' + ((ep.downloads || []).length ? dlLinks(ep.downloads, "Télécharger", "", true) : '<span class="off">Pas de lien</span>') + "</div>" : "") + "</article>";
}
document.addEventListener("click", function (e) {
  var op = document.querySelector(".seasonpick.open");
  if (op && !(e.target.closest && e.target.closest(".seasonpick"))) { op.classList.remove("open"); var tg0 = op.querySelector(".seasontog"); if (tg0) { tg0.classList.remove("open"); tg0.setAttribute("aria-expanded", "false"); } }
  var t = e.target.closest ? e.target.closest("[data-epview],[data-epexp],[data-epmore]") : null; if (!t) return;
  var root = document.getElementById("seasons"); if (!root) return;
  if (t.dataset.epview) {
    try { localStorage.setItem(EPVIEWKEY, t.dataset.epview); } catch (er) {}
    root.classList.remove("v-grid", "v-list"); root.classList.add("v-" + t.dataset.epview);
    root.querySelectorAll("[data-epview]").forEach(function (b) { b.classList.toggle("on", b === t); });
  } else if (t.hasAttribute("data-epexp")) {
    t.classList.toggle("on", root.classList.toggle("allopen"));
  } else {
    var c = t.closest(".epc"); if (c) { var o = c.classList.toggle("open"); var ch = c.querySelector(".epchev"); if (ch) ch.setAttribute("aria-expanded", o ? "true" : "false"); }
  }
});
function viewSerie(id) {
  var s = byId(id);
  var app = $("#app");
  if (!s) { app.innerHTML = emptyBox("Introuvable", "Cette fiche n'existe pas ou a été supprimée.", '<a class="btn" href="/">Retour à l\'accueil</a>'); return; }
  var movie = isMovie(s);
  if (viewSerie.last !== String(s.id)) dlMode = false;
  viewSerie.last = String(s.id);
  var showDl = !movie && dlOpen() && (hasDl(s) || dlAdmin());
  var reqDl = '/demande/' + encodeURIComponent(s.name || '') + '/dl';
  var dlBtnMovie = movie && dlOpen() ? ((s.downloads || []).length ? dlButtons(s.downloads, "Télécharger", " ghost") : '<a class="btn ghost" data-reqdl="1" href="' + reqDl + '">' + DLICON + '<span>Télécharger</span></a>') : "";
  var dlBtnSerie = !movie && dlOpen() ? (showDl ? '<button class="btn ghost" type="button" data-godl="1">' + DLICON + '<span>Télécharger</span></button>' : '<a class="btn ghost" data-reqdl="1" href="' + reqDl + '">' + DLICON + '<span>Télécharger</span></a>') : "";
  if (!showDl) dlMode = false;
  var seenMap = readSeen()[s.id] || {};
  function seenCount(se) { return (se.episodes || []).filter(function (ep) { return seenMap[epKey(se, ep)]; }).length; }
  var ne = newEpisode(s);
  var tags = [movie ? "Film" : "Série", s.year, (s.genres || []).join(" / "), movie ? fmtRuntime(s.runtime) : "", ongoing(s) ? "" : statusFr(s.status), s.rating ? "★ " + s.rating : ""].filter(Boolean);
  var srcChips = "";
  if (movie) {
    if ((s.sources || []).length > 1) {
      srcChips = '<div class="chips" style="margin-top:14px">' + s.sources.map(function (x, i) { return '<button class="chip" data-movsrc="' + esc(s.id) + '|' + i + '">' + esc(x.name) + '</button>'; }).join("") + '</div>';
    } else if (!(s.sources || []).length) {
      srcChips = '<p class="note" style="margin-top:14px">' + (ADMIN ? 'Aucune source pour l\'instant. Ajoute-en avec « Modifier ».' : 'Aucune source disponible pour l\'instant.') + '</p>';
    }
  }
  var html = '<section class="detail"><div class="bg" style="background-image:url(\'' + esc(hqb(s)) + '\')"></div><div class="wrap">' +
    '<div class="poster">' + (s.poster ? '<img src="' + esc(s.poster) + '" alt="' + esc(s.name) + '">' : '<div class="ph">' + esc(s.name.charAt(0)) + '</div>') + '</div>' +
    '<div>' + (platBrands(s).length ? '<div class="plats"><span class="plbl">Diffusé sur</span>' + platBrands(s).map(platMark).join("") + '</div>' : '') + '<div class="tags">' + (langLabel(s) ? '<span class="lang">' + esc(langLabel(s)) + '</span>' : '') + (ongoing(s) ? '<span class="live">En cours</span>' : '') + (ne ? newBadge("Nouvel épisode") : '') + novBadge(s) + kdBadge(s) + tags.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + trailerChip(s) + '</div>' +
    '<h1>' + esc(s.name) + '</h1>' + (s.original_name && s.original_name !== s.name ? '<div class="orig">' + esc(s.original_name) + '</div>' : '<div class="orig"></div>') +
    '<p class="ov">' + esc(s.overview || "Pas de synopsis.") + '</p>' +
    '<div class="row"><button class="btn" data-watch="' + esc(s.id) + '">' + PLAYICON + '<span>Regarder</span></button>' + dlBtnMovie + dlBtnSerie + '<button class="btn ghost' + (inList(s.id) ? " on" : "") + '" type="button" data-list="' + esc(s.id) + '">' + (inList(s.id) ? "✓ Dans ma liste" : "+ Ma liste") + '</button>' + colBtnHTML(s.id) + shareBtn(s) + (movie ? '' : notifBtnHTML(s)) + (canEditFiche(s) ? '<a class="btn ghost" href="/modifier/' + esc(s.id) + '">Modifier</a>' + (canDeleteFiche(s) ? '<button class="btn danger" data-del="' + esc(s.id) + '">Supprimer</button>' : '') : '') + '</div>' + srcChips +
    ((s.cast || []).length ? '<h3 class="note" style="margin:32px 0 0;text-transform:uppercase;letter-spacing:.08em">Distribution</h3><div class="cast">' + s.cast.slice(0, 12).map(function (c) { return '<div><a class="castlink" href="/acteur/' + encodeURIComponent(c.name) + '" title="Voir tous ses titres"><b>' + esc(c.name) + '</b></a><span>' + esc(c.character || "") + '</span></div>'; }).join("") + '</div>' : '') +
    '</div></div></section>';
  if (!movie && (s.seasons || []).length) {
    var nextKey = nextUp(s, seenMap), allEps = 0, seenN = 0, srcN = 0, dlN = 0;
    s.seasons.forEach(function (se) { (se.episodes || []).forEach(function (ep) { allEps++; if (seenMap[epKey(se, ep)]) seenN++; if ((ep.sources || []).length) srcN++; if ((ep.downloads || []).length) dlN++; }); });
    var multi = s.seasons.length > 1, si = (seasonSel.id === String(s.id) && seasonSel.i < s.seasons.length) ? seasonSel.i : 0;
    seasonSel = { id: String(s.id), i: si };
    html += '<div class="wrap seasons v-' + epView() + (dlMode ? ' dlmode' : '') + (multi ? ' multi' : '') + '" id="seasons"><div class="sehero"><div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="m8 3 4 4 4-4"/><path class="sp" style="transform-origin:19px 3px" d="m19 .6.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4L17 2.6l1.4-.6z"/></svg>' +
      '<div><h2>Épisodes</h2><p class="note">' + allEps + (allEps > 1 ? ' épisodes' : ' épisode') + ' · ' + s.seasons.length + (s.seasons.length > 1 ? ' saisons' : ' saison') + (seenN ? ' · ' + seenN + ' vu' + (seenN > 1 ? 's' : '') : '') + '</p></div></div>' +
      (showDl ? '<div class="mltabs two" role="tablist"><span class="mlind"></span><button type="button" class="mlt' + (dlMode ? '' : ' on') + '" role="tab" aria-selected="' + (dlMode ? 'false' : 'true') + '" data-dltab="watch">' + PLAYICON + '<b data-to="' + srcN + '">0</b><span class="l">Regarder</span></button><button type="button" class="mlt' + (dlMode ? ' on' : '') + '" role="tab" aria-selected="' + (dlMode ? 'true' : 'false') + '" data-dltab="dl">' + DLICON + '<b data-to="' + dlN + '">0</b><span class="l">Télécharger</span></button></div>' : '') + '</div>' + epBarHtml(s, si, multi) + (dlAdmin() && !hasDl(s) ? '<p class="note dlonly">Aucun lien de téléchargement pour l\'instant. Ajoute-en avec « Modifier ».</p>' : '') + s.seasons.map(function (se, i) {
      var yr = ((se.episodes || []).map(function (e) { return e.air_date; }).filter(Boolean)[0] || "").slice(0, 4);
      return '<details class="season' + (multi && i === si ? ' cur' : '') + '"' + ((multi ? i === si : i === 0) ? " open" : "") + '><summary' + (multi ? ' tabindex="-1"' : '') + '><span>' + esc(se.name || "Saison " + se.number) + (yr ? " · " + yr : "") + '</span><span class="sm"><i>' + (se.episodes || []).length + ' ÉPISODES' + (seenCount(se) ? ' · ' + seenCount(se) + ' VUS' : '') + '</i></span></summary>' +
        '<div class="sprog"><i style="width:' + Math.round(100 * seenCount(se) / Math.max(1, (se.episodes || []).length)) + '%"></i></div>' +
        '<div class="seasonbar"><button type="button" class="btn small ghost" data-seenseason="' + esc(s.id) + '|' + i + '">' + (seenCount(se) === (se.episodes || []).length && seenCount(se) ? "Tout marquer non vu" : "Tout marquer comme vu") + '</button></div>' +
        (dlOpen() ? dlStat(se) : '') +
        (dlOpen() && (se.downloads || []).length ? '<div class="dlbar"><span class="dlbl">' + DLICON + 'Pack saison</span>' + dlLinks(se.downloads, "Télécharger toute la saison", "", true) + '</div>' : '') +
        '<div class="epgrid">' + (se.episodes || []).map(function (ep, k) { return epCardHtml(s, i, ep, k, !!seenMap[epKey(se, ep)], nextKey === i + "|" + k); }).join("") + '</div></details>';
    }).join("") + '</div>';
  }
  var sim = similarTo(s, 12);
  if (sim.length) html += rail("Titres similaires", sim, "", card);
  app.innerHTML = html;
  document.title = s.name + " · DramaByM";
  Array.prototype.forEach.call(document.querySelectorAll(".sehero .mlt b[data-to]"), function (b) { mlCount(b, b.dataset.to, true); });
}

/* Titres similaires : classés avec les fiches du catalogue (genres, pays, plateforme, acteurs, type, année). Rien n'est stocké. */
function similarTo(s, n) {
  var g = {}, c = {}, nw = {}, ac = {};
  (s.genres || []).forEach(function (x) { g[x] = 1; });
  [].concat(s.origin_country || []).forEach(function (x) { c[String(x).toUpperCase()] = 1; });
  platNames(s).forEach(function (x) { nw[x] = 1; });
  (s.cast || []).slice(0, 8).forEach(function (x) { if (x && x.name) ac[x.name] = 1; });
  var yr = parseInt(s.year, 10) || 0, mv = isMovie(s);
  return db.filter(function (o) { return String(o.id) !== String(s.id) && !!o.bl === !!s.bl; }).map(function (o) {
    var sc = 0;
    (o.genres || []).forEach(function (x) { if (g[x]) sc += 2; });
    [].concat(o.origin_country || []).forEach(function (x) { if (c[String(x).toUpperCase()]) sc += 3; });
    platNames(o).forEach(function (x) { if (nw[x]) sc += 2; });
    (o.cast || []).slice(0, 8).forEach(function (x) { if (x && ac[x.name]) sc += 4; });
    if (isMovie(o) === mv) sc += 1;
    var oy = parseInt(o.year, 10) || 0;
    if (yr && oy && Math.abs(yr - oy) <= 3) sc += 1;
    return { o: o, sc: sc };
  }).filter(function (x) { return x.sc >= 4; })
    .sort(function (a, b) { return b.sc - a.sc || (b.o.addedAt || 0) - (a.o.addedAt || 0); })
    .slice(0, n || 12).map(function (x) { return x.o; });
}
function scrollSeasons() {
  var el = $("#seasons");
  if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ===== Panneau admin ===== */
/* ===== Journal des modifications (visible par le Head admin) : chaque ajout, modification ou suppression est noté,
   puis voyage avec catalog.json comme le reste. Aucun service externe. ===== */
var JKEY = "noir.journal", JMAX = 300, JDAYS = 60, JACTS = { add: 1, edit: 1, del: 1, tmdb: 1 }, journalShown = 30;
function journalList() { var a = readJSON(JKEY, []); return Array.isArray(a) ? a : []; }
function journalSave(a) {
  var min = Date.now() - JDAYS * 86400000;
  a = a.filter(function (e) { return e && e.k && (+e.t || 0) > min; }).sort(function (x, y) { return y.t - x.t; }).slice(0, JMAX);
  try { localStorage.setItem(JKEY, JSON.stringify(a)); } catch (e) {}
  return a;
}
function journalAdd(act, id, name, detail) {
  if (!EDITOR) return;
  var a = journalList(), now = Date.now(), me = myId(), dup = null;
  if (act === "edit") a.forEach(function (e) { if (!dup && e.a === "edit" && e.b === me && String(e.i) === String(id) && now - e.t < 600000) dup = e; });
  if (dup) { dup.t = now; dup.n = String(name || "").slice(0, 80); if (detail) dup.d = String(detail).slice(0, 120); }
  else a.push({ k: now.toString(36) + Math.random().toString(36).slice(2, 7), t: now, b: me, a: act, i: String(id || ""), n: String(name || "").slice(0, 80), d: String(detail || "").slice(0, 120) });
  journalSave(a);
}
function journalMerge(remote) {
  if (!Array.isArray(remote) || !remote.length) return;
  var a = journalList(), idx = {}, ch = false;
  a.forEach(function (e, n) { idx[e.k] = n; });
  remote.forEach(function (r) {
    if (!r || !JACTS[r.a] || !/^[a-z0-9]{3,20}$/.test(String(r.k))) return;
    var e = { k: String(r.k), t: +r.t || 0, b: String(r.b || "").slice(0, 12), a: r.a, i: String(r.i || "").slice(0, 40), n: String(r.n || "").slice(0, 80), d: String(r.d || "").slice(0, 120) };
    if (idx[e.k] == null) { idx[e.k] = a.push(e) - 1; ch = true; } else if (e.t > (+a[idx[e.k]].t || 0)) { a[idx[e.k]] = e; ch = true; }
  });
  if (ch) journalSave(a);
}
function journalIngest(data) { if (EDITOR && data && !Array.isArray(data)) journalMerge(data.journal); }
function journalCounts(f) {
  var src = (f.sources || []).length, dl = (f.downloads || []).length, ep = 0;
  (f.seasons || []).forEach(function (se) { dl += (se.downloads || []).length; (se.episodes || []).forEach(function (e) { ep++; src += (e.sources || []).length; dl += (e.downloads || []).length; }); });
  return { src: src, dl: dl, ep: ep };
}
function journalDiff(o, n) {
  var a = journalCounts(o), b = journalCounts(n), p = [];
  if (a.ep !== b.ep) p.push("épisodes " + a.ep + " → " + b.ep);
  if (a.src !== b.src) p.push("sources " + a.src + " → " + b.src);
  if (a.dl !== b.dl) p.push("téléchargements " + a.dl + " → " + b.dl);
  if (o.poster !== n.poster) p.push("affiche");
  return p.join(", ");
}
function sameFiche(a, b) { return JSON.stringify(Object.assign({}, a, { updatedAt: 0 })) === JSON.stringify(Object.assign({}, b, { updatedAt: 0 })); }
function adminLabel(b) {
  if (b === "head") return "Head admin";
  var f = null; (CONFIG.ADMINS || []).forEach(function (a) { if (a && a.hash && a.hash.slice(0, 10) === b) f = a; });
  if (!f) { (CONFIG.BL_UPLOADERS || []).forEach(function (a) { if (a && a.hash && a.hash.slice(0, 10) === b) f = a; }); if (f) return String(f.name || "Uploadeur") + " (BL)"; }
  return f ? String(f.name || "Admin") : "Admin " + String(b || "?").slice(0, 4);
}
function journalSection() {
  if (!isHead()) return "";
  var a = journalList(), AL = { add: "a ajouté", edit: "a modifié", del: "a supprimé", tmdb: "a mis à jour depuis TMDB" }, AI = { add: "plus", edit: "edit", del: "trash", tmdb: "refresh" };
  function fmt(t) { var d = new Date(t), z = function (n) { return (n < 10 ? "0" : "") + n; }; return z(d.getDate()) + "/" + z(d.getMonth() + 1) + " " + z(d.getHours()) + ":" + z(d.getMinutes()); }
  var cnt = { add: 0, edit: 0, del: 0, tmdb: 0 };
  a.forEach(function (e) { if (cnt[e.a] != null) cnt[e.a]++; });
  var rows = a.slice(0, journalShown).map(function (e) {
    return '<div class="jrow"><span class="jic">' + pnIco(AI[e.a] || "pulse") + '</span><span class="jt">' + fmt(e.t) + '</span><span class="jb">' + esc(adminLabel(e.b)) + ' ' + AL[e.a] + ' <b>' + esc(e.n) + '</b>' + (e.d ? ' <small>(' + esc(e.d) + ')</small>' : '') + '</span></div>';
  }).join("");
  var chips = a.length ? '<div class="pntodo"><span class="pntd">' + pnIco("plus") + cnt.add + ' ajout' + (cnt.add > 1 ? 's' : '') + '</span><span class="pntd">' + pnIco("edit") + cnt.edit + ' modification' + (cnt.edit > 1 ? 's' : '') + '</span><span class="pntd">' + pnIco("trash") + cnt.del + ' suppression' + (cnt.del > 1 ? 's' : '') + '</span><span class="pntd">' + pnIco("refresh") + cnt.tmdb + ' mise' + (cnt.tmdb > 1 ? 's' : '') + ' à jour TMDB</span></div>' : '';
  return pnCard("pulse", "Journal des modifications", "Garde les " + JDAYS + " derniers jours (" + JMAX + " entrées maximum). Les actions des autres admins arrivent à la synchro.",
    chips + (rows ? '<div class="jlist">' + rows + '</div>' : '<p class="note">Rien pour l\'instant : les prochains ajouts, modifications et suppressions apparaîtront ici.</p>') +
    (a.length > journalShown ? '<div class="row"><button class="btn ghost small" type="button" id="journal-more">Voir plus</button></div>' : ''), 0);
}
document.addEventListener("click", function (e) {
  if (e.target.id === "journal-more") { journalShown += 30; if (curPath() === "/panel") viewPanel(); }
});


/* ===== Liens par admin (Head admin) : qui a ajouté quoi, par hébergeur ; suppression en un clic, synchronisée comme les autres suppressions de liens ===== */
var LK = { by: "*", host: "*", kind: "*", shown: 40 }, LKROWS = [];
function lkCollect() {
  var out = [];
  db.forEach(function (f) {
    function add(arr, kind, where) { (arr || []).forEach(function (l) { if (l && l.url) out.push({ f: f, l: l, arr: arr, kind: kind, where: where, by: l.by || "", host: hostName(l.url) }); }); }
    add(f.sources, "src", isMovie(f) ? "Film" : "Série"); add(f.downloads, "dl", isMovie(f) ? "Film" : "Série");
    (f.seasons || []).forEach(function (se) {
      add(se.downloads, "dl", "Saison " + se.number);
      (se.episodes || []).forEach(function (ep) { var w = "S" + se.number + " É" + ep.number; add(ep.sources, "src", w); add(ep.downloads, "dl", w); });
    });
  });
  return out;
}
function lkWho(b) { return b ? adminLabel(b) : "Sans auteur (ancien lien)"; }
function lkMatch(e, skip) {
  return (skip === "by" || LK.by === "*" || e.by === LK.by) && (skip === "host" || LK.host === "*" || e.host === LK.host) && (LK.kind === "*" || e.kind === LK.kind);
}
function lkRender() {
  var el = $("#lksec"); if (!el || !isHead()) return;
  var all = lkCollect(), byC = {}, hostC = {};
  all.forEach(function (e) { if (lkMatch(e, "by")) { /* compteurs admins selon hébergeur/type choisis */ byC[e.by] = (byC[e.by] || 0) + 1; } if (lkMatch(e, "host")) hostC[e.host] = (hostC[e.host] || 0) + 1; });
  var rows = all.filter(function (e) { return lkMatch(e); }).sort(function (a, b) { return a.host < b.host ? -1 : a.host > b.host ? 1 : String(a.f.name).localeCompare(String(b.f.name)); });
  LKROWS = rows;
  var tot = 0; Object.keys(byC).forEach(function (k) { tot += byC[k]; });
  var byKeys = Object.keys(byC).sort(function (a, b) { return byC[b] - byC[a]; });
  if (LK.by !== "*" && byKeys.indexOf(LK.by) < 0) byKeys.push(LK.by);
  var hostKeys = Object.keys(hostC).sort(function (a, b) { return hostC[b] - hostC[a] || (a < b ? -1 : 1); });
  if (LK.host !== "*" && hostKeys.indexOf(LK.host) < 0) hostKeys.push(LK.host);
  var selBy = '<select data-lkf="by" aria-label="Admin"><option value="*">Tous les admins (' + tot + ')</option>' + byKeys.map(function (k) { return '<option value="' + esc(k) + '"' + (LK.by === k ? ' selected' : '') + '>' + esc(lkWho(k)) + ' (' + (byC[k] || 0) + ')</option>'; }).join("") + '</select>';
  var selHost = '<select data-lkf="host" aria-label="Hébergeur"><option value="*">Tous les hébergeurs</option>' + hostKeys.map(function (k) { return '<option value="' + esc(k) + '"' + (LK.host === k ? ' selected' : '') + '>' + esc(k) + ' (' + (hostC[k] || 0) + ')</option>'; }).join("") + '</select>';
  var selKind = '<select data-lkf="kind" aria-label="Type"><option value="*">Sources et téléchargements</option><option value="src"' + (LK.kind === "src" ? ' selected' : '') + '>Sources (lecture)</option><option value="dl"' + (LK.kind === "dl" ? ' selected' : '') + '>Téléchargements</option></select>';
  /* tableau hébergeur → qui a ajouté combien (selon admin/type choisis) */
  var mat = {};
  all.forEach(function (e) { if (!lkMatch(e, "host")) return; var m = mat[e.host] || (mat[e.host] = { n: 0, by: {} }); m.n++; m.by[e.by] = (m.by[e.by] || 0) + 1; });
  var mk = Object.keys(mat).sort(function (a, b) { return mat[b].n - mat[a].n || (a < b ? -1 : 1); });
  var matHtml = mk.length ? '<div class="jlist">' + mk.map(function (h) {
    return '<div class="lkhost"><b>' + esc(h) + ' · ' + mat[h].n + '</b><div class="lkchips">' + Object.keys(mat[h].by).sort(function (a, b) { return mat[h].by[b] - mat[h].by[a]; }).map(function (k) {
      return '<button type="button" class="lkchip" data-lkchip="1" data-by="' + esc(k) + '" data-host="' + esc(h) + '">' + esc(lkWho(k)) + ' : ' + mat[h].by[k] + '</button>';
    }).join("") + '</div></div>';
  }).join("") + '</div>' : '<p class="note" style="margin:0">Aucun lien pour ce filtre.</p>';
  var can = rows.length && (LK.by !== "*" || LK.host !== "*");
  var scope = (LK.by !== "*" ? ' de ' + lkWho(LK.by) : '') + (LK.host !== "*" ? ' (' + LK.host + ')' : '');
  var list = rows.slice(0, LK.shown).map(function (e, i) {
    return '<div class="lkrow"><span class="lkh">' + esc(e.host) + (e.kind === "dl" ? ' · DL' : '') + '</span><span class="lkb"><b>' + esc(e.f.name) + '</b> <small>' + esc(e.where) + ' · ' + esc(lkWho(e.by)) + '</small></span><button class="btn ghost small" type="button" data-lkdel="' + i + '" aria-label="Supprimer ce lien">Supprimer</button></div>';
  }).join("");
  el.innerHTML = '<div class="lksel">' + selBy + selHost + selKind + '</div>' + matHtml +
    '<div class="row"><button class="btn danger" type="button" id="lkdelall"' + (can ? '' : ' disabled') + '>Supprimer les ' + rows.length + ' liens' + esc(scope) + '</button></div>' +
    (can ? '' : '<p class="note" style="margin:0">Choisis un admin ou un hébergeur pour pouvoir tout supprimer d\'un coup.</p>') +
    (list ? '<div class="jlist">' + list + '</div>' : '') +
    (rows.length > LK.shown ? '<div class="row"><button class="btn ghost small" type="button" id="lkmore">Voir plus (' + (rows.length - LK.shown) + ')</button></div>' : '');
}
function lkRemove(entries, label) {
  if (!isHead()) return 0;   /* réservé au Head admin */
  var byF = {}, n = 0;
  entries.forEach(function (e) { var k = String(e.f.id); (byF[k] = byF[k] || { f: e.f, old: JSON.parse(JSON.stringify(e.f)), list: [] }).list.push(e); });
  Object.keys(byF).forEach(function (k) {
    var g = byF[k];
    g.list.forEach(function (e) { var i = e.arr.indexOf(e.l); if (i > -1) { e.arr.splice(i, 1); n++; } });
    noteRemovedLinks(g.old, g.f);   /* mémorisé pour la publication : tous les admins le recevront */
    g.f.updatedAt = Date.now();
  });
  if (n) { persist(); journalAdd("del", "", label || (n + " lien" + (n > 1 ? "s" : "")), ""); markDirty(); }
  return n;
}
document.addEventListener("click", function (e) {
  var t = e.target; if (!t || !t.closest) return; t = t.closest("button"); if (!t || !isHead() || !$("#lksec") || !$("#lksec").contains(t)) return;
  if (t.dataset.lkchip) { LK.by = t.dataset.by; LK.host = t.dataset.host; LK.shown = 40; lkRender(); }
  else if (t.id === "lkmore") { LK.shown += 40; lkRender(); }
  else if (t.dataset.lkdel != null) {
    var r = LKROWS[+t.dataset.lkdel]; if (!r) return;
    var n = lkRemove([r], "lien " + r.host + " de " + r.f.name + " (" + lkWho(r.by) + ")");
    toast(n ? "Lien supprimé" : "Lien introuvable"); lkRender();
  }
  else if (t.id === "lkdelall") {
    if (t.disabled) return;
    var rows = LKROWS.slice();
    if (t.dataset.armed) {
      var m = lkRemove(rows, rows.length + " lien" + (rows.length > 1 ? "s" : "") + (LK.by !== "*" ? " de " + lkWho(LK.by) : "") + (LK.host !== "*" ? " (" + LK.host + ")" : ""));
      toast(m + (m > 1 ? " liens supprimés" : " lien supprimé") + (autoSyncOn() ? "" : " : clique sur « Publier » pour synchroniser")); lkRender();
    } else {
      var old = t.textContent; t.dataset.armed = "1"; t.textContent = "Confirmer : supprimer " + rows.length + " lien" + (rows.length > 1 ? "s" : "") + " ?";
      setTimeout(function () { if (t.isConnected && t.dataset.armed) { delete t.dataset.armed; t.textContent = old; } }, 4000);
    }
  }
});
document.addEventListener("change", function (e) {
  var t = e.target; if (!t || !t.dataset || !t.dataset.lkf || !$("#lksec")) return;
  LK[t.dataset.lkf] = t.value; LK.shown = 40; lkRender();
});
function linksSection() { return isHead() ? pnCard("link", "Liens par admin", "Qui a ajouté quoi, par hébergeur. Les suppressions sont publiées avec catalog.json : les autres admins ne les voient plus revenir.", '<div id="lksec" class="pncbi"></div>', 1) : ""; }

/* ===== Panneau admin : refonte visuelle (mêmes boutons, mêmes identifiants, mêmes permissions) ===== */
var PNI = {
  grid: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><rect x="13" y="13" width="7" height="7"/>',
  film: '<rect x="3.5" y="4" width="17" height="16" rx="1"/><path d="M8 4v16M16 4v16M3.5 9h4.5M3.5 15h4.5M16 9h4.5M16 15h4.5"/>',
  tv: '<rect x="3" y="5.5" width="18" height="12" rx="1"/><path d="M8 21h8M12 17.5V21"/>',
  globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.6 2.6 3.6 5.4 3.6 8.5s-1 5.9-3.6 8.5c-2.6-2.6-3.6-5.4-3.6-8.5s1-5.9 3.6-8.5z"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  key: '<circle cx="8" cy="15" r="3.5"/><path d="M10.5 12.5 20 3M16 7l3 3M13.5 9.5l2 2"/>',
  dl: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14"/>',
  up: '<path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M5 19.5h14"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
  unlock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1"/><path d="M8 10.5V8a4 4 0 0 1 7.6-1.7"/>',
  mega: '<path d="M4 10v4h3l7 4V6L7 10H4zM17.5 9.5a4 4 0 0 1 0 5"/>',
  db: '<ellipse cx="12" cy="6" rx="7.5" ry="2.8"/><path d="M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4M4 5v3.5h3.5M4 13a8 8 0 0 0 14.3 4M20 19v-3.5h-3.5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  alert: '<path d="M12 4 3 19.5h18zM12 10v4.5M12 17v.01"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 12.5h8L17 7M10.5 11v5M13.5 11v5"/>',
  server: '<rect x="4" y="4" width="16" height="6.5" rx="1"/><rect x="4" y="13.5" width="16" height="6.5" rx="1"/><path d="M7.5 7.25h.01M7.5 16.75h.01"/>',
  code: '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5 10.5 19"/>',
  logout: '<path d="M10 4H5.5v16H10M15 8l4 4-4 4M19 12H9"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  spark: '<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2L10 10z"/>',
  crown: '<path d="m4 8 4.5 4L12 5l3.5 7L20 8l-1.5 11h-13z"/>',
  chev: '<path d="m9 6 6 6-6 6"/>'
};
function pnIco(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (PNI[k] || "") + '</svg>'; }
function pnCard(ico, title, desc, body, idx) {
  return '<div class="pnc" style="--i:' + (idx || 0) + '"><div class="pnch"><span class="pnci">' + pnIco(ico) + '</span><div class="pnct"><b>' + title + '</b>' + (desc ? '<small>' + desc + '</small>' : '') + '</div></div><div class="pncb">' + body + '</div></div>';
}
function pnPill(on, a, b) { return '<span class="pnpill' + (on ? ' on' : '') + '">' + (on ? a : b) + '</span>'; }
function pnKv(rows) { return '<div class="pnkv">' + rows.map(function (r) { return '<div><span>' + r[0] + '</span><b>' + r[1] + '</b></div>'; }).join("") + '</div>'; }

/* Statistiques du catalogue : calculées à partir des fiches, sans aucun service externe */
function statsBlock(list, bl) {
  var sfx = bl ? " BL" : "";
  var series = list.filter(function (x) { return !isMovie(x); }), films = list.filter(isMovie);
  var seasons = 0, eps = 0, epNo = 0, src = 0, filmNo = 0, week = Date.now() - 7 * 86400000;
  series.forEach(function (x) { (x.seasons || []).forEach(function (se) { seasons++; (se.episodes || []).forEach(function (ep) { eps++; var k = (ep.sources || []).length; src += k; if (!k) epNo++; }); }); });
  films.forEach(function (x) { var k = (x.sources || []).length; src += k; if (!k) filmNo++; });
  var added = list.filter(function (x) { return (x.addedAt || 0) > week; }).length;
  var noPoster = list.filter(function (x) { return !x.poster; }).length;
  var noPlat = series.filter(function (x) { return /^\d+$/.test(String(x.id)) && Array.isArray(x.networks) && !x.networks.length; }).length;
  var noOv = list.filter(function (x) { return !String(x.overview || "").trim(); }).length;
  var complete = 0;
  list.forEach(function (x) {
    var ok = !!x.poster && !!String(x.overview || "").trim();
    if (ok) ok = isMovie(x) ? (x.sources || []).length > 0 : (x.seasons || []).every(function (se) { return (se.episodes || []).every(function (ep) { return (ep.sources || []).length > 0; }); });
    if (ok) complete++;
  });
  var pct = list.length ? Math.round(complete * 100 / list.length) : 0;
  function bars(map, label, ico) {
    var k = Object.keys(map).sort(function (a, b) { return map[b] - map[a] || (a < b ? -1 : 1); }).slice(0, 5);
    if (!k.length) return "";
    var mx = map[k[0]] || 1;
    return '<div class="pntop"><h4>' + pnIco(ico) + label + '</h4>' + k.map(function (x) {
      return '<div class="pnbr"><span>' + esc(x) + '</span><em>' + map[x] + '</em><div class="pnbar"><i style="width:' + Math.max(4, Math.round(map[x] * 100 / mx)) + '%"></i></div></div>';
    }).join("") + '</div>';
  }
  var g = {}, pl = {}, cat = {}, sv = {}, pc = playerCounts();
  list.forEach(function (x) { (x.genres || []).forEach(function (n) { g[n] = (g[n] || 0) + 1; }); });
  series.forEach(function (x) { platNames(x).forEach(function (n) { pl[n] = (pl[n] || 0) + 1; }); var d = dramaType(x); if (d) cat[DRAMA[d]] = (cat[DRAMA[d]] || 0) + 1; });
  Object.keys(pc).forEach(function (n) { sv[n.toUpperCase()] = pc[n]; });
  function box(ico, v, l) { return '<div class="pnst">' + pnIco(ico) + '<b>' + v + '</b><span>' + l + '</span></div>'; }
  function td(ico, txt) { return '<span class="pntd">' + pnIco(ico) + txt + '</span>'; }
  var todo = [];
  if (epNo) todo.push(td("alert", epNo + (epNo > 1 ? ' épisodes sans source' : ' épisode sans source')));
  if (filmNo) todo.push(td("alert", filmNo + (filmNo > 1 ? ' films sans source' : ' film sans source')));
  if (noPoster) todo.push(td("alert", noPoster + (noPoster > 1 ? ' fiches sans affiche' : ' fiche sans affiche')));
  if (noOv) todo.push(td("alert", noOv + (noOv > 1 ? ' fiches sans synopsis' : ' fiche sans synopsis')));
  if (noPlat) todo.push(td("alert", noPlat + (noPlat > 1 ? ' séries sans plateforme' : ' série sans plateforme')));
  var recent = list.filter(function (x) { return x.addedAt; }).sort(function (a, b) { return (b.addedAt || 0) - (a.addedAt || 0); }).slice(0, 5);
  var recentHtml = recent.length ? '<div class="pnrecent">' + recent.map(function (x) {
    var p = x.poster ? (/^(https?:|data:)/.test(String(x.poster)) ? x.poster : img(x.poster, "w92")) : "";
    return '<a class="pnrec" href="/serie/' + esc(x.id) + '"><span class="pi"' + (p ? ' style="background-image:url(\'' + esc(p) + '\')"' : '') + '></span><span class="pt"><b>' + esc(x.name) + '</b><small>' + (isMovie(x) ? 'Film' : 'Série') + (typeof nAgo === "function" ? ' · ' + esc(nAgo(x.addedAt)) : '') + '</small></span>' + pnIco("chev") + '</a>';
  }).join("") + '</div>' : '<p class="note">Aucune fiche récente.</p>';
  return pnCard("chart", "Statistiques" + sfx, "Calculées à partir des fiches, sans aucun service externe.",
      '<div class="pnstats">' + box("tv", series.length, "Séries") + box("film", films.length, "Films") + box("list", eps, "Épisodes") + box("link", src, "Sources") + box("plus", added, "Ajoutés (7 j)") + '</div>', 0) +
    pnCard("check", "Santé du catalogue" + sfx, "Fiches avec affiche, synopsis et au moins une source partout.",
      '<div class="pnhl"><b>' + pct + ' %</b><span>' + complete + ' / ' + list.length + ' fiche' + (list.length > 1 ? 's' : '') + ' complète' + (complete > 1 ? 's' : '') + '</span></div>' +
      '<div class="pnbar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="pntodo">' + (todo.length ? todo.join("") : td("check", "Rien à compléter : toutes les fiches ont leurs sources, affiche et synopsis.")) + '</div>', 1) +
    pnCard("globe", "Répartition" + sfx, "Top 5 par catégorie, plateforme, genre et serveur.",
      '<div class="pntops">' + bars(cat, "Catégories", "tv") + bars(pl, "Plateformes", "globe") + bars(g, "Genres", "film") + bars(sv, "Serveurs", "server") + '</div>' +
      '<p class="note">Les visites (pages les plus vues, pays, appareils) se consultent dans Vercel : ton projet, onglet « Analytics ».</p>', 2) +
    pnCard("clock", "Derniers ajouts" + sfx, "Les 5 fiches ajoutées le plus récemment.", recentHtml, 3);
}
function statsSection() {
  return statsBlock(db.filter(function (x) { return !x.bl; }), false) + statsBlock(db.filter(function (x) { return x.bl; }), true);
}

function adsSection() {
  var on = adsOn();
  return pnCard("mega", "Pub avant téléchargement" + pnPill(on, "Activée", "Désactivée"), "Réservé au Head admin.",
    '<div class="pnseg" role="tablist"><button type="button" class="pnopt' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-setads="on">' + pnIco("check") + '<span><b>Activée</b><small>Pub avant le lien</small></span></button><button type="button" class="pnopt' + (on ? '' : ' on') + '" role="tab" aria-selected="' + (on ? 'false' : 'true') + '" data-setads="off">' + pnIco("lock") + '<span><b>Désactivée</b><small>Lien direct</small></span></button></div>' +
    '<p class="note">' + (on
      ? 'Activée : le visiteur voit la pub (nouvel onglet) avant d\'obtenir le lien de téléchargement.'
      : 'Désactivée : le lien de téléchargement s\'affiche directement, sans pub.') + '</p>', 2);
}

/* Onglets du panneau : le Head admin voit tout, les autres admins ne voient que leurs onglets */
var panTab = "";
function panTabList() {
  var l = [];
  if (isHead()) l.push(["stats", "Aperçu", "grid", db.length]);
  l.push(["cat", "Catalogue", "film", 0]);
  l.push(["site", "Site", "globe", 0]);
  if (isHead()) l.push(["act", "Activité", "pulse", journalList().length]);
  l.push(["acc", "Accès", "key", 0]);
  return l;
}
function panBody(tab) {
  var priv = SETTINGS.downloads === "private", head = isHead();
  var n = db.filter(hasDl).length, nt = db.filter(isTmdbFiche).length;
  var linked = !!(ghRepo() && ghToken()), autoOn = readJSON("noir.autosync", true) !== false;
  if (tab === "stats" && head) return statsSection();
  if (tab === "cat") {
    return pnCard("up", "Publication", "Envoie le catalogue aux visiteurs. " + (linked ? 'GitHub lié (' + esc(ghRepo()) + ') : « Publier » envoie catalog.json directement sur le dépôt.' : 'Pour publier en un clic sans re-uploader le fichier, lie ton dépôt avec « GitHub ».'),
        pnKv([["Fiches", db.length], ["Fiches TMDB", nt], ["Avec téléchargement", n], ["Version du site", esc(BUILD)]]) +
        '<div class="row"><button class="btn" type="button" data-clickid="btn-export">' + pnIco("up") + '<span>Publier (catalog.json)</span></button><button class="btn ghost" type="button" id="btn-backup">' + pnIco("db") + '<span>Sauvegarde complète</span></button><button class="btn ghost" type="button" data-clickid="btn-import">' + pnIco("dl") + '<span>Importer</span></button><button class="btn ghost" type="button" id="btn-pull">' + pnIco("refresh") + '<span>Récupérer depuis GitHub</span></button></div>' +
        '<div class="row"><button class="btn ghost" type="button" id="btn-autosync">' + pnIco("refresh") + '<span>Synchro auto : ' + (autoOn ? 'ON' : 'OFF') + '</span></button>' + (head ? '<button class="btn ghost" type="button" id="btn-forcerefresh">' + pnIco("user") + '<span>Rafraîchir tous les admins</span></button>' : '') + '</div>' +
        '<p class="note">' + MAX_SRC + ' sources maximum par film ou épisode.</p>', 0) +
      pnCard("refresh", "Fiches TMDB", nt + (nt > 1 ? ' fiches viennent' : ' fiche vient') + ' de TMDB. Le bouton remet à jour les infos, les affiches, les saisons et les nouveaux épisodes. Tes sources, liens de téléchargement et langues sont conservés.',
        '<div class="row"><button class="btn" type="button" id="refreshall"' + (refreshingAll || !nt ? ' disabled' : '') + '>Tout mettre à jour depuis TMDB</button></div>' +
        '<p class="note" id="refreshall-status"></p>', 1) +
      (head ? bkSection() : '');
  }
  if (tab === "site") {
    return pnCard("dl", "Téléchargements" + pnPill(!priv, "Public", "Privé"), n + (n > 1 ? ' fiches ont' : ' fiche a') + ' des liens de téléchargement.',
        '<div class="pnseg" role="tablist"><button type="button" class="pnopt' + (priv ? '' : ' on') + '" role="tab" aria-selected="' + (priv ? 'false' : 'true') + '" data-setdl="public">' + pnIco("unlock") + '<span><b>Public</b><small>Visible par tous</small></span></button><button type="button" class="pnopt' + (priv ? ' on' : '') + '" role="tab" aria-selected="' + (priv ? 'true' : 'false') + '" data-setdl="private">' + pnIco("lock") + '<span><b>Privé</b><small>Réservé aux admins</small></span></button></div>' +
        '<p class="note">' + (priv
          ? 'Privé : seul toi (en mode admin) vois les boutons et l\'onglet Télécharger. À la publication, les liens sont retirés de catalog.json, donc personne ne peut les lire dans le fichier. Ils restent sur ce navigateur : fais une sauvegarde complète.'
          : 'Public : tous les visiteurs voient les boutons et l\'onglet Télécharger sur les fiches qui ont des liens.') + '</p>' +
        '<div class="row"><button class="btn ghost small" type="button" data-preview="1">' + pnIco("eye") + '<span>Voir comme un visiteur</span></button></div>', 0) +
      (head ? adsSection() : '') + (head ? trailersSection() : '') + (head ? blSection() : '') + (head ? avatarsSection() : '') +
      annSection() +
      playerSection() +
      vidmolySection();
  }
  if (tab === "act" && head) return journalSection() + linksSection();
  /* Accès */
  var me = head ? "Head admin" : adminLabel(myId());
  return pnCard(head ? "crown" : "user", "Compte" + pnPill(head, "Head admin", "Admin"), head ? 'Tu as toutes les permissions sur les fiches, les liens et les réglages.' : 'Certaines sections (aperçu, activité, sauvegardes, pub, ordre des sources) sont réservées au Head admin.',
        pnKv([["Connecté en tant que", esc(me)], ["Rôle", head ? "Head admin" : "Admin"]].concat(head ? [["Admins", configAdmins().length]] : [])), 0) +
    pnCard("key", "Connexions", "Clé TMDB, dépôt GitHub et mot de passe.",
        pnKv([["Clé TMDB", getToken() ? "Configurée" : "Manquante"], ["GitHub", linked ? esc(ghRepo()) : "Non lié"], ["Synchro auto", (autoSyncOn() ? "Active" : "Inactive")]]) +
        '<div class="row"><button class="btn ghost" type="button" data-clickid="btn-key">' + pnIco("key") + '<span>Clé TMDB</span></button><button class="btn ghost" type="button" data-clickid="btn-gh">' + pnIco("code") + '<span>GitHub</span></button><a class="btn ghost" href="/motdepasse">' + pnIco("lock") + '<span>Mot de passe</span></a>' + (head ? '<a class="btn ghost" href="/headadmin">' + pnIco("crown") + '<span>Gérer les admins</span></a>' : '') + '<button class="btn danger" type="button" data-clickid="btn-quit">' + pnIco("logout") + '<span>Quitter le mode admin</span></button></div>', 1);
}
function panAfter() { bkRender(); annPreview(); lkRender(); }
function viewPanel() {
  var tabs = panTabList(), keys = tabs.map(function (t) { return t[0]; });
  if (keys.indexOf(panTab) < 0) panTab = keys[0];
  var head = isHead(), sync = autoSyncOn();
  var th = tabs.map(function (t) {
    var on = t[0] === panTab;
    return '<button type="button" class="pnt' + (on ? ' on' : '') + '" role="tab" aria-selected="' + (on ? 'true' : 'false') + '" data-pantab="' + t[0] + '">' + pnIco(t[2]) + '<span class="l">' + t[1] + '</span>' + (t[3] ? '<em>' + t[3] + '</em>' : '') + '</button>';
  }).join("");
  $("#app").innerHTML = '<div id="panroot" class="pnl"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6z"/><path class="sp" d="M9.5 12.2l1.8 1.8 3.4-3.6"/></svg>' +
    '<div><h1>Panneau admin</h1><p class="note">Réglages du site. Pour que les visiteurs les voient, clique ensuite sur « Publier » et remets catalog.json en ligne.</p></div></div>' +
    '<div class="pnquick"><a class="btn" href="/ajouter">' + pnIco("plus") + '<span>Ajouter une fiche</span></a><button class="btn ghost" type="button" data-clickid="btn-export">' + pnIco("up") + '<span>Publier</span></button><button class="btn ghost" type="button" data-preview="1">' + pnIco("eye") + '<span>Voir comme un visiteur</span></button>' +
    '<span class="pnrole' + (head ? ' head' : '') + '">' + pnIco(head ? "crown" : "user") + esc(head ? "Head admin" : adminLabel(myId())) + '</span><span class="pnsync' + (sync ? ' on' : '') + '"><i></i>Synchro auto ' + (sync ? 'active' : 'inactive') + '</span></div>' +
    '<div class="pntabs" id="pantabs" role="tablist" style="--n:' + tabs.length + ';--i:' + keys.indexOf(panTab) + '"><span class="pnind"></span>' + th + '</div></div></div>' +
    '<div class="wrap"><div class="pnbody" id="panbody">' + panBody(panTab) + '</div></div></div>';
  panAfter();
}
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-pantab]") : null;
  if (!t || !$("#panroot") || t.dataset.pantab === panTab) return;
  panTab = t.dataset.pantab;
  var box = $("#pantabs"), keys = panTabList().map(function (x) { return x[0]; });
  box.style.setProperty("--i", keys.indexOf(panTab));
  box.querySelectorAll(".pnt").forEach(function (b) { var on = b.dataset.pantab === panTab; b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); });
  var body = $("#panbody"); body.innerHTML = panBody(panTab);
  body.classList.remove("mlswap"); void body.offsetWidth; body.classList.add("mlswap");
  panAfter();
});

/* ===== Connexion et mot de passe ===== */
function viewLogin() {
  if (ADMIN) { go("/"); return; }
  if (BLUP) { go("/bl", true); return; }
  if (!adminHashes().length && !blHashes().length) {
    $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>Admin</h1><p class="lead">L\'accès admin n\'est pas configuré sur ce site.</p><div class="row"><a class="btn" href="/">Retour</a></div></div></div>';
    return;
  }
  if (!pfAllowed("")) { $("#app").innerHTML = pfLockedHtml(); return; }   /* liste blanche : ce profil n'est pas autorisé */
  $("#app").innerHTML = '<div class="wrap"><form class="authbox" id="login"><h1>Admin</h1><p class="lead">Entre ton mot de passe pour ajouter ou modifier des fiches.</p>' +
    '<label class="f"><span>Mot de passe</span><input type="password" id="pw" autocomplete="current-password"></label><p class="note" id="autherr"></p>' +
    '<div class="row"><button class="btn" type="submit">Entrer</button><a class="btn ghost" href="/">Retour</a></div></form></div>';
  var pw = $("#pw"); if (pw) pw.focus();
}

function viewSetPassword(first) {
  if ((CONFIG.ADMINS || []).length || CONFIG.ADMIN_HASH) {
    $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>Mot de passe</h1><p class="lead">Les accès admin sont gérés par le Head admin (ajout, retrait, changement de mot de passe). Demande-lui si tu dois changer le tien.</p><div class="row"><a class="btn" href="/">Retour</a></div></div></div>';
    return;
  }
  var fixed = !!CONFIG.ADMIN_HASH;
  $("#app").innerHTML = '<div class="wrap"><form class="authbox" id="setpw"><h1>' + (first ? "Crée ton accès" : "Mot de passe") + '</h1>' +
    '<p class="lead">' + (first ? "Choisis un mot de passe admin. Il te sera demandé pour ajouter ou modifier des fiches." : "Choisis un nouveau mot de passe admin.") + '</p>' +
    (fixed && !first ? '<p class="note">Le fichier contient déjà un ADMIN_HASH : c\'est lui qui est utilisé. Retire-le du fichier pour que ce nouveau mot de passe compte.</p>' : '') +
    '<label class="f"><span>Mot de passe (6 caractères minimum)</span><input type="password" id="pw1" autocomplete="new-password"></label>' +
    '<label class="f"><span>Confirmer</span><input type="password" id="pw2" autocomplete="new-password"></label><p class="note" id="autherr"></p>' +
    '<div class="row"><button class="btn" type="submit">Enregistrer</button><a class="btn ghost" href="/">Annuler</a></div></form></div>';
  var p = $("#pw1"); if (p) p.focus();
}

function viewPasswordDone(hash) {
  $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>C\'est noté</h1>' +
    '<p class="lead">Ton mot de passe marche sur ce navigateur. Pour l\'utiliser aussi sur d\'autres appareils, colle cette ligne dans le fichier assets/config.js, dans CONFIG, puis remets le fichier en ligne.</p>' +
    '<pre class="code" id="hashline">ADMIN_HASH: "' + esc(hash) + '",</pre>' +
    '<div class="row"><button class="btn ghost" type="button" id="copyhash">Copier la ligne</button><a class="btn" href="/">Continuer</a></div></div></div>';
}

/* ===== Head admin : gère la liste des admins (/headadmin) ===== */
var headDraft = null, blDraft = null;
function headOk() { return isHead(); }
function configAdmins() {
  var l = [];
  if (CONFIG.ADMIN_HASH) l.push({ name: "Admin principal", hash: CONFIG.ADMIN_HASH });
  (CONFIG.ADMINS || []).forEach(function (a) { if (a && a.hash) l.push({ name: String(a.name || "Admin"), hash: a.hash }); });
  return l;
}
function configBlUp() {
  var l = [];
  (CONFIG.BL_UPLOADERS || []).forEach(function (a) { if (a && a.hash) l.push({ name: String(a.name || "Uploadeur BL"), hash: a.hash }); });
  return l;
}
function blLine(list) {
  return 'BL_UPLOADERS: [' + list.map(function (a) { return '{ name: ' + JSON.stringify(a.name) + ', hash: "' + a.hash + '" }'; }).join(", ") + '],';
}
function cleanName(v) { return String(v || "").replace(/[<>"'\\`]/g, "").trim().slice(0, 30); }
function adminsLine(list) {
  return 'ADMIN_HASH: "",\nADMINS: [' + list.map(function (a) { return '{ name: ' + JSON.stringify(a.name) + ', hash: "' + a.hash + '" }'; }).join(", ") + '],';
}
function viewHead() {
  var app = $("#app");
  if (!CONFIG.HEAD_HASH) {
    app.innerHTML = '<div class="wrap"><form class="authbox" id="headsetup"><h1>Head admin</h1>' +
      '<p class="lead">Le Head admin n\'est pas encore créé. Choisis son mot de passe : tu recevras une ligne à coller dans assets/config.js (CONFIG, à la place de HEAD_HASH), puis tu remets le fichier en ligne.</p>' +
      '<label class="f"><span>Mot de passe (8 caractères minimum)</span><input type="password" id="hp1" autocomplete="new-password"></label>' +
      '<label class="f"><span>Confirmer</span><input type="password" id="hp2" autocomplete="new-password"></label><p class="note" id="autherr"></p>' +
      '<div class="row"><button class="btn" type="submit">Créer</button><a class="btn ghost" href="/">Retour</a></div></form></div>';
    return;
  }
  if (!headOk() && !pfAllowed("head")) { app.innerHTML = pfLockedHtml(); return; }   /* liste blanche */
  if (!headOk()) {
    app.innerHTML = '<div class="wrap"><form class="authbox" id="headlogin"><h1>Head admin</h1><p class="lead">Accès réservé : gestion des admins.</p>' +
      '<label class="f"><span>Mot de passe Head admin</span><input type="password" id="hpw" autocomplete="current-password"></label><p class="note" id="autherr"></p>' +
      '<div class="row"><button class="btn" type="submit">Entrer</button><a class="btn ghost" href="/">Retour</a></div></form></div>';
    var f = $("#hpw"); if (f) f.focus();
    return;
  }
  if (!headDraft) headDraft = configAdmins();
  if (!blDraft) blDraft = configBlUp();
  var chA = JSON.stringify(headDraft) !== JSON.stringify(configAdmins());
  var chB = JSON.stringify(blDraft) !== JSON.stringify(configBlUp());
  var changed = chA || chB;
  var headRow = function (a, i, attr) {
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid var(--line)"><b>' + esc(a.name) + '</b><button class="btn danger small" type="button" ' + attr + '="' + i + '">Retirer</button></div>';
  };
  var rows = headDraft.length ? headDraft.map(function (a, i) { return headRow(a, i, "data-headdel"); }).join("") : '<p class="note">Aucun admin pour l\'instant.</p>';
  var blRows = blDraft.length ? blDraft.map(function (a, i) { return headRow(a, i, "data-bldel"); }).join("") : '<p class="note">Aucun uploadeur BL pour l\'instant.</p>';
  app.innerHTML = '<div class="wrap"><div class="authbox" style="max-width:560px"><h1>Head admin</h1>' +
    '<p class="lead">Tu as toutes les permissions : tu peux ajouter, modifier et supprimer n\'importe quelle fiche ou n\'importe quel lien. Ajoute ou retire des admins ici. Un admin retiré perd l\'accès dès que le fichier mis à jour est en ligne, même s\'il était déjà connecté.</p>' +
    '<div style="display:grid;gap:4px"><h3 class="note" style="margin:0 0 6px;text-transform:uppercase;letter-spacing:.08em">Admins (' + headDraft.length + ')</h3>' + rows + '</div>' +
    '<form id="headadd" style="display:grid;gap:12px"><h3 class="note" style="margin:0;text-transform:uppercase;letter-spacing:.08em">Ajouter un admin</h3>' +
    '<label class="f"><span>Nom</span><input type="text" id="an" maxlength="30" autocomplete="off"></label>' +
    '<label class="f"><span>Mot de passe (6 caractères minimum)</span><input type="text" id="ap" autocomplete="off"></label><p class="note" id="autherr"></p>' +
    '<div class="row"><button class="btn ghost" type="submit">Ajouter</button></div></form>' +
    '<div style="display:grid;gap:4px"><h3 class="note" style="margin:0 0 6px;text-transform:uppercase;letter-spacing:.08em">Uploadeurs BL (' + blDraft.length + ')</h3><p class="note" style="margin:0 0 6px">Un uploadeur BL n\'a accès qu\'à l\'onglet BL : il y voit l\'onglet « Ajouter » et ne peut ajouter ou modifier que des fiches BL. Sur le site principal, il n\'a aucun accès admin.</p>' + blRows + '</div>' +
    '<form id="bladd" style="display:grid;gap:12px"><h3 class="note" style="margin:0;text-transform:uppercase;letter-spacing:.08em">Ajouter un uploadeur BL</h3>' +
    '<label class="f"><span>Nom</span><input type="text" id="bn" maxlength="30" autocomplete="off"></label>' +
    '<label class="f"><span>Mot de passe (6 caractères minimum)</span><input type="text" id="bp" autocomplete="off"></label><p class="note" id="autherr"></p>' +
    '<div class="row"><button class="btn ghost" type="submit">Ajouter</button></div></form>' +
    (changed
      ? '<div style="display:grid;gap:12px"><h3 class="note" style="margin:0;text-transform:uppercase;letter-spacing:.08em">À publier</h3><p class="note" style="margin:0">Dans CONFIG (assets/config.js), remplace ' + (chA ? 'les lignes ADMIN_HASH et ADMINS' : '') + (chA && chB ? ' et ' : '') + (chB ? 'la ligne BL_UPLOADERS' : '') + ' par ' + (chA && chB ? 'celles-ci' : 'celle-ci') + ', puis remets le fichier en ligne.</p><pre class="code" id="hashline">' + esc((chA ? adminsLine(headDraft) : '') + (chA && chB ? '\n' : '') + (chB ? blLine(blDraft) : '')) + '</pre><div class="row"><button class="btn" type="button" id="copyhash">Copier les lignes</button><button class="btn ghost" type="button" id="head-reset">Annuler les changements</button></div></div>'
      : '<p class="note">Aucun changement en attente.</p>') +
    inboxSection() +
    vipHeadSection() +
    '<div class="row"><a class="btn" href="/ajouter">Ajouter une fiche</a><a class="btn ghost" href="/bl/ajouter">Ajouter une fiche BL</a><a class="btn ghost" href="/panel">Panneau admin</a></div>' +
    '<div class="row"><button class="btn ghost" type="button" id="head-quit">Se déconnecter</button><a class="btn ghost" href="/">Retour au site</a></div></div></div>';
}
document.addEventListener("submit", function (e) {
  var id = e.target.id;
  if (id === "headsetup") {
    e.preventDefault();
    var p1 = $("#hp1").value, p2 = $("#hp2").value;
    if (CONFIG.HEAD_HASH) return;
    if (p1.length < 8) { authError(e.target, "8 caractères minimum"); return; }
    if (p1 !== p2) { authError(e.target, "Les deux mots de passe sont différents"); return; }
    $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>C\'est noté</h1><p class="lead">Colle cette ligne dans assets/config.js, dans CONFIG (à la place de la ligne HEAD_HASH), puis remets le fichier en ligne. Ensuite connecte-toi ici avec ce mot de passe.</p>' +
      '<pre class="code" id="hashline">HEAD_HASH: "' + esc(pwHash("head:" + p1)) + '",</pre>' +
      '<div class="row"><button class="btn ghost" type="button" id="copyhash">Copier la ligne</button><a class="btn" href="/">Continuer</a></div></div></div>';
  } else if (id === "headlogin") {
    e.preventDefault();
    var h = pwHash("head:" + $("#hpw").value);
    if (!pfAllowed("head")) { $("#hpw").value = ""; authError(e.target, "Ton profil n'a pas accès à ce compte."); return; }   /* liste blanche */
    if (CONFIG.HEAD_HASH && h === CONFIG.HEAD_HASH) { loginAdmin(true, h); headDraft = configAdmins(); blDraft = configBlUp(); viewHead(); toast("Head admin : toutes les permissions"); }
    else { $("#hpw").value = ""; authError(e.target, "Mot de passe incorrect"); }
  } else if (id === "headadd") {
    e.preventDefault();
    if (!headOk()) return;
    var nm = cleanName($("#an").value), pw = $("#ap").value;
    if (!nm) { authError(e.target, "Donne un nom à cet admin"); return; }
    if (pw.length < 6) { authError(e.target, "6 caractères minimum"); return; }
    var ph = pwHash(pw);
    if (headDraft.concat(blDraft || []).some(function (a) { return a.hash === ph; })) { authError(e.target, "Ce mot de passe est déjà utilisé par un autre accès"); return; }
    headDraft.push({ name: nm, hash: ph });
    viewHead();
  } else if (id === "bladd") {
    e.preventDefault();
    if (!headOk()) return;
    var bnm = cleanName($("#bn").value), bpw = $("#bp").value;
    if (!bnm) { authError(e.target, "Donne un nom à cet uploadeur"); return; }
    if (bpw.length < 6) { authError(e.target, "6 caractères minimum"); return; }
    var bph = pwHash(bpw);
    if (headDraft.concat(blDraft).some(function (a) { return a.hash === bph; })) { authError(e.target, "Ce mot de passe est déjà utilisé par un autre accès"); return; }
    blDraft.push({ name: bnm, hash: bph });
    viewHead();
  }
});
document.addEventListener("click", function (e) {
  var d = e.target.closest("[data-headdel]");
  if (d && headDraft && headOk()) {
    var i = +d.dataset.headdel, a = headDraft[i];
    if (!a) return;
    if (!window.confirm("Retirer « " + a.name + " » des admins ?")) return;
    headDraft.splice(i, 1); viewHead(); return;
  }
  var bd = e.target.closest("[data-bldel]");
  if (bd && blDraft && headOk()) {
    var bi = +bd.dataset.bldel, ba = blDraft[bi];
    if (!ba) return;
    if (!window.confirm("Retirer « " + ba.name + " » des uploadeurs BL ?")) return;
    blDraft.splice(bi, 1); viewHead(); return;
  }
  if (e.target.id === "head-reset") { headDraft = configAdmins(); blDraft = configBlUp(); viewHead(); return; }
  if (e.target.id === "head-quit") { try { localStorage.removeItem("noir.admin"); } catch (er) {} headDraft = null; blDraft = null; location.href = "/"; }
});

/* ===== Éditeur ===== */
var draft = null;
var results = [];

function epRuntime(t, full) {
  var r = [];
  (full || []).forEach(function (se) { ((se && se.episodes) || []).forEach(function (e) { if (e && +e.runtime > 0) r.push(+e.runtime); }); });
  if (!r.length && Array.isArray(t.episode_run_time)) r = t.episode_run_time.filter(function (x) { return +x > 0; }).map(Number);
  if (!r.length) return "";
  r.sort(function (a, b) { return a - b; });
  return r[Math.floor(r.length / 2)];
}
function blank(type) {
  var f = { id: (type === "movie" ? "m" : "c") + Date.now(), type: type, name: "", original_name: "", year: "", overview: "", genres: [], rating: "", status: "", runtime: "", poster: "", backdrop: "", cast: [], seasons: [], sources: [], langs: [], addedAt: Date.now() };
  if (BLMODE) f.bl = true;
  return f;
}

/* Uploadeur BL : en haut de « Ajouter », seulement ce qu'il reste à remplir (clé TMDB, GitHub). Une fois rempli, le bloc disparaît : tout reste dans le volet admin en bas de page. */
function blConnHTML() {
  if (!BLUP) return "";
  var miss = [];
  if (!getToken()) miss.push('<button type="button" class="btn small ghost" data-blconn="btn-key">Clé TMDB</button>');
  if (!(ghRepo() && ghToken())) miss.push('<button type="button" class="btn small ghost" data-blconn="btn-gh">GitHub</button>');
  if (!miss.length) return "";
  return '<div class="blconn" id="blconn"><p class="note">Avant de commencer, remplis ' + (miss.length > 1 ? "ces deux clés" : "cette clé") + ' (une seule fois, ensuite ce bloc disparaît). Tu les retrouves toujours dans le volet admin, en bas de la page.</p><div class="row">' + miss.join("") + '</div></div>';
}
function blConnPaint() {
  var b = $("#blconn"); if (!b) return;
  var t = document.createElement("div"); t.innerHTML = blConnHTML();
  if (t.firstChild) b.replaceWith(t.firstChild); else b.remove();
}
function blToggleHTML(d) {
  return '<div class="f"><span class="lbl">Espace</span><div class="langpick"><label class="chk"><input type="checkbox" data-bl' + (d.bl ? " checked" : "") + '><i>BL</i></label></div></div>' +
    '<p class="note" style="margin:-6px 0 0">Coché : la fiche est rangée dans l\'espace BL et disparaît du site principal.</p>';
}

function viewEditor(id) {
  var existing = id ? byId(id) : null;
  if (id && !existing) { go("/ajouter", true); return; }
  if (existing) draft = JSON.parse(JSON.stringify(existing)); else if (!draft || draft.__saved) draft = null;
  results = existing ? [] : results;
  var app = $("#app");
  app.innerHTML = '<div class="wrap page"><h1>' + (existing ? "Modifier la fiche" : "Nouvelle fiche") + (BLMODE ? " BL" : "") + '</h1>' +
    '<p class="lead">' + (existing ? "Change les informations ou les sources, puis enregistre." : "Cherche une série ou un film sur TMDB. Le titre, le synopsis, l\'affiche, la distribution et les épisodes sont remplis pour toi.") + '</p>' + blConnHTML() +
    (existing ? "" : '<form class="findbox" id="find"><input id="fq" type="text" placeholder="Titre (ex. Breaking Bad, Inception)" autocomplete="off" aria-label="Titre à chercher sur TMDB"><button class="btn" type="submit">Chercher</button><button class="btn ghost" type="button" id="manual">Fiche vide série</button><button class="btn ghost" type="button" id="manualfilm">Fiche vide film</button></form><div id="res"></div>') +
    '<div id="editor"></div></div>';
  if (!existing) renderResults();
  renderEditor();
}

function renderResults() {
  var el = $("#res"); if (!el) return;
  el.innerHTML = results.length ? '<div class="results">' + results.map(function (r, i) {
    var name = r.name || r.title || "?";
    var year = ((r.first_air_date || r.release_date) || "").slice(0, 4);
    return '<button type="button" style="animation-delay:' + Math.min(i, 12) * 40 + 'ms" data-pick="' + esc(r.media_type) + '|' + esc(r.id) + '"><div class="poster">' + (r.poster_path ? '<img loading="lazy" src="' + esc(img(r.poster_path, "w342")) + '" alt="">' : '<div class="ph">' + esc(name.charAt(0)) + '</div>') + '</div><b>' + esc(name) + '</b><span>' + (r.media_type === "movie" ? "Film" : "Série") + (year ? " · " + esc(year) : "") + '</span></button>';
  }).join("") + '</div>' : "";
}

var keepOpen = null, keepOpenDl = null;
function renderEditor() {
  var el = $("#editor"); if (!el) return;
  if (!draft) { el.innerHTML = ""; return; }
  var d = draft, movie = d.type === "movie";
  var saved = db.some(function (x) { return String(x.id) === String(d.id); });
  var canRefresh = saved && (movie ? /^m\d+$/.test(String(d.id)) : /^\d+$/.test(String(d.id)));
  var hint = '<p class="note">Une source par ligne, au format Nom | lien. Sans nom, elle prend automatiquement celui du site (ex. UQLOAD, VIDARA). Fansub : ajoute [NOM DE LA TEAM] à la fin de la ligne, il s\'affiche en badge sur ce serveur (rien si tu ne mets rien).</p>';
  var reading;
  if (movie) {
    reading = '<label class="f"><span>Sources du film</span><textarea class="srcbox" data-f="sources" placeholder="Source 1 | https://... [TEAM]&#10;Source 2 | https://...">' + esc(srcToText(d.sources)) + '</textarea></label>' + hint;
  } else if ((d.seasons || []).length) {
    reading = '<div class="tpl"><label class="f"><span>Modèles de sources pour tous les épisodes : {s} = saison, {e} = épisode</span><textarea id="tpl" placeholder="Source 1 | https://site.com/embed/' + esc(d.id) + '/{s}/{e}&#10;Source 2 | https://autre.com/tv/' + esc(d.id) + '?s={s}&amp;e={e}"></textarea></label><button class="btn ghost" type="button" id="applytpl">Remplir</button></div>' + hint +
      d.seasons.map(function (se, i) {
        var filled = (se.episodes || []).filter(function (e) { return (e.sources || []).length; }).length;
        return '<details class="epedit"' + ((keepOpen != null ? i === keepOpen : i === 0) ? " open" : "") + '><summary>' + esc(se.name || "Saison " + se.number) + '<i>' + filled + "/" + (se.episodes || []).length + ' avec sources</i></summary>' +
          '<div class="bulk"><label class="f"><span>Ajout en masse : un épisode par ligne, dans l\'ordre. Les sources s\'ajoutent à celles qui existent déjà (un autre hébergeur = une source en plus)</span><textarea data-bulkta="' + i + '" placeholder="https://uqload.vc/embed-xxxx.html&#10;https://uqload.vc/embed-yyyy.html&#10;https://uqload.vc/embed-zzzz.html"></textarea></label>' +
          '<div class="bulkrow"><label class="f"><span>À partir de l\'épisode</span><input type="number" min="1" value="1" data-bulkfrom="' + i + '"></label><button class="btn ghost" type="button" data-bulk="' + i + '">Remplir la saison</button></div></div>' +
          (se.episodes || []).map(function (ep, j) {
            return '<div class="eprow"><span class="n">' + String(ep.number).padStart(2, "0") + '</span><span class="t">' + esc(ep.name || "") + '</span><textarea data-s="' + i + '" data-e="' + j + '" placeholder="Nom | lien [TEAM fansub, facultatif] (une par ligne)" aria-label="Sources saison ' + esc(se.number) + ' épisode ' + esc(ep.number) + '">' + esc(srcToText(ep.sources)) + '</textarea></div>';
          }).join("") + '</details>';
      }).join("");
  } else {
    reading = '<p class="note">Aucune saison importée. Les saisons arrivent avec la recherche TMDB.</p>';
  }
  var dlEdit;
  if (movie) {
    dlEdit = '<label class="f"><span>Liens de téléchargement du film</span><textarea class="srcbox" data-f="downloads" placeholder="Nom | https://lien-du-fichier 1080p 2,1go">' + esc(srcToText(d.downloads)) + '</textarea></label>' +
      '<p class="note">Un lien par ligne, au format Nom | lien. Sans nom, il prend celui du site.</p>';
  } else if ((d.seasons || []).length) {
    dlEdit = '<p class="note">Colle le lien de la saison entière, et/ou un lien par épisode. Écris simplement : Nom | lien 1080p 1,4go (la qualité et la taille se mettent juste après le lien, séparées par des espaces, et sont facultatives). Raccourcis : « 1080 264 » devient « 1080p (H.264) » « 2go-3.5go » devient « 2Go - 3.5Go », « vostfr » devient « VOSTFR » et « multi » devient « MULTI ». Les visiteurs les voient dans l\'onglet « Télécharger » de la fiche.</p>' +
      d.seasons.map(function (se, i) {
        var eps = se.episodes || [], filled = eps.filter(function (e) { return (e.downloads || []).length; }).length;
        return '<details class="epedit"' + (keepOpenDl === i ? " open" : "") + '><summary>' + esc(se.name || "Saison " + se.number) + '<i>' + ((se.downloads || []).length ? "pack ✓ · " : "") + filled + "/" + eps.length + ' avec lien</i></summary>' +
          '<div class="bulk"><label class="f"><span>Lien de la saison entière (pack)</span><textarea class="srcbox" style="min-height:60px" data-dlseason="' + i + '" placeholder="Nom | https://lien-de-la-saison 1080p 25go">' + esc(srcToText(se.downloads)) + '</textarea></label></div>' +
          '<div class="bulk"><label class="f"><span>Ajout en masse : un lien par épisode, un par ligne, dans l\'ordre (remplace les liens existants de ces épisodes)</span><textarea data-dlbulkta="' + i + '" placeholder="https://lien-episode-1&#10;https://lien-episode-2&#10;https://lien-episode-3"></textarea></label>' +
          '<div class="bulkrow"><label class="f"><span>À partir de l\'épisode</span><input type="number" min="1" value="1" data-dlbulkfrom="' + i + '"></label><button class="btn ghost" type="button" data-dlbulk="' + i + '">Remplir la saison</button></div></div>' +
          eps.map(function (ep, j) {
            return '<div class="eprow"><span class="n">' + String(ep.number).padStart(2, "0") + '</span><span class="t">' + esc(ep.name || "") + '</span><textarea data-dls="' + i + '" data-dle="' + j + '" placeholder="Nom | lien 1080p 2go (un par ligne)" aria-label="Téléchargement saison ' + esc(se.number) + ' épisode ' + esc(ep.number) + '">' + esc(srcToText(ep.downloads)) + '</textarea></div>';
          }).join("") + '</details>';
      }).join("");
  } else {
    dlEdit = '<p class="note">Aucune saison importée.</p>';
  }
  el.innerHTML = '<div class="form">' +
    (canRefresh ? '<div><button class="btn small ghost" type="button" id="refresh">Mettre à jour depuis TMDB</button> <span class="note">Récupère les infos à jour, tes sources sont gardées.</span></div>' : '') +
    '<div class="preview"><div class="poster">' + (d.poster ? '<img src="' + esc(d.poster) + '" alt="">' : '<div class="ph">?</div>') + '</div><div class="two" style="grid-template-columns:1fr">' +
    '<label class="f"><span>Titre</span><input type="text" data-f="name" value="' + esc(d.name) + '"></label>' +
    '<label class="f"><span>Titre original</span><input type="text" data-f="original_name" value="' + esc(d.original_name) + '"></label></div></div>' +
    '<div class="two"><label class="f"><span>Année</span><input type="text" data-f="year" value="' + esc(d.year) + '"></label>' +
    '<label class="f"><span>Note /10</span><input type="text" data-f="rating" value="' + esc(d.rating) + '"></label>' +
    '<label class="f"><span>Statut</span><input type="text" data-f="status" value="' + esc(d.status) + '"></label>' +
    (movie ? '<label class="f"><span>Durée (minutes)</span><input type="text" data-f="runtime" value="' + esc(d.runtime) + '"></label>' : '<label class="f"><span>Durée d\'un épisode (min)</span><input type="text" data-f="eprt" inputmode="numeric" value="' + esc(d.eprt || "") + '"></label>') + '</div>' +
    '<div class="f"><span class="lbl">Langue affichée sur la fiche</span><div class="langpick">' + ["VOSTFR", "VF"].map(function (L) { return '<label class="chk"><input type="checkbox" data-lang="' + L + '"' + ((d.langs || []).indexOf(L) > -1 ? " checked" : "") + '><i>' + L + '</i></label>'; }).join("") + '</div></div>' +
    (ADMIN ? blToggleHTML(d) : "") +
    '<label class="f"><span>Genres (séparés par une virgule)</span><input type="text" data-f="genres" value="' + esc((d.genres || []).join(", ")) + '"></label>' +
    '<label class="f"><span>Synopsis</span><textarea data-f="overview">' + esc(d.overview) + '</textarea></label>' +
    '<div class="two"><label class="f"><span>Affiche (URL)</span><input type="url" data-f="poster" value="' + esc(d.poster) + '"></label>' +
    '<label class="f"><span>Fond (URL)</span><input type="url" data-f="backdrop" value="' + esc(d.backdrop) + '"></label></div>' +
    '<label class="f"><span>Distribution (une ligne par acteur : Nom — Rôle)</span><textarea data-f="cast">' + esc((d.cast || []).map(function (c) { return c.name + (c.character ? " — " + c.character : ""); }).join("\n")) + '</textarea></label>' +
    '<h3>Lecture</h3>' + reading + '<h3>Téléchargement</h3>' + dlEdit +
    '<div class="bar"><button class="btn" type="button" id="save">' + (saved ? "Enregistrer" : "Ajouter au catalogue") + '</button><a class="btn ghost" href="/">Annuler</a></div></div>';
}

function pick(spec, old) {
  var p = String(spec).split("|");
  if (p[0] === "movie") pickMovie(p[1], old); else pickTv(p[1], old);
}

function afterPick() {
  if (draft && BLMODE && !byId(draft.id)) draft.bl = true;   /* nouvelle fiche créée depuis l'espace BL */
  renderEditor();
  var f = $("#editor"); if (f) f.scrollIntoView({ behavior: "smooth", block: "start" });
}

function pickMovie(id, old) {
  var el = $("#editor"); if (el) el.innerHTML = '<p class="note">Chargement de la fiche…</p>';
  tmdb("/movie/" + id, { append_to_response: "credits,translations,alternative_titles,images,videos", include_video_language: "fr,en,ko,ja,zh,th,null", include_image_language: "en,ko,ja,zh,cn,th,vi,id,tl,hi,tr,es,fr,de,it,pt,ru,ar" }).then(withEnglish(true)).then(function (t) {
    draft = normalize({
      id: "m" + t.id, type: "movie", name: t.en_name || t.title || "", original_name: t.original_title || "", aka: akaFrom(t, true),
      year: (t.release_date || "").slice(0, 4), overview: t.overview || "",
      genres: (t.genres || []).map(function (g) { return g.name; }),
      rating: t.vote_average ? t.vote_average.toFixed(1) : "", pop: t.popularity || 0,
      status: t.status || "", runtime: t.runtime || "",
      poster: img(bestPoster(t), "w500"), posterV: 2, backdrop: img(t.backdrop_path, "original"), videos: vidsFrom(t),
      cast: ((t.credits && t.credits.cast) || []).slice(0, 12).map(function (c) { return { name: c.name, character: c.character, id: c.id }; }),
      seasons: [], sources: [], addedAt: Date.now()
    });
    if (old) {
      draft.sources = old.sources || [];
      draft.downloads = old.downloads || [];
      draft.langs = old.langs || [];
      draft.addedAt = old.addedAt || draft.addedAt;
      if ("bl" in old) draft.bl = old.bl;
      if (customPoster(old)) { draft.poster = old.poster; draft.posterV = old.posterV; draft.posterCustom = true; }
      toast("Fiche mise à jour, tes sources sont conservées");
    } else {
      var prev = byId(draft.id);
      if (prev) { draft = JSON.parse(JSON.stringify(prev)); toast("Ce film est déjà au catalogue, tu modifies la fiche existante"); }
    }
    afterPick();
  }).catch(function (e) { if (el) el.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; });
}

function pickTv(id, old) {
  var el = $("#editor"); if (el) el.innerHTML = '<p class="note">Chargement de la fiche…</p>';
  tmdb("/tv/" + id, { append_to_response: "credits,translations,alternative_titles,images,videos", include_video_language: "fr,en,ko,ja,zh,th,null", include_image_language: "en,ko,ja,zh,cn,th,vi,id,tl,hi,tr,es,fr,de,it,pt,ru,ar" }).then(withEnglish(false)).then(function (t) {
    var seasons = (t.seasons || []).filter(function (s) { return s.season_number > 0; });
    var one = function (s, lang) { return tmdb("/tv/" + id + "/season/" + s.season_number, { language: lang }).catch(function () { return { episodes: [] }; }); };
    return Promise.all(seasons.map(function (s) {
      return Promise.all([one(s, CONFIG.LANG), one(s, "en-US")]).then(function (r) {
        var en = {};
        (r[1].episodes || []).forEach(function (e) { en[e.episode_number] = e; });
        (r[0].episodes || []).forEach(function (e) {
          var generic = !e.name || /^(épisode|episode)\s*\d+$/i.test(e.name.trim());
          var alt = en[e.episode_number];
          if (generic && alt && alt.name && !/^episode\s*\d+$/i.test(alt.name.trim())) e.name = alt.name;
          if (!e.overview && alt && alt.overview) e.overview = alt.overview;
        });
        return r[0];
      });
    })).then(function (full) {
      draft = normalize({
        id: String(t.id), type: "tv", name: t.en_name || t.name || "", original_name: t.original_name || "", origin_country: t.origin_country || [], networks: (t.networks || []).map(function (n) { return n.name; }).filter(Boolean), original_language: t.original_language || "", aka: akaFrom(t, false),
        year: (t.first_air_date || "").slice(0, 4), overview: t.overview || "",
        genres: (t.genres || []).map(function (g) { return g.name; }),
        rating: t.vote_average ? t.vote_average.toFixed(1) : "", pop: t.popularity || 0,
        status: t.status || "", poster: img(bestPoster(t), "w500"), posterV: 2, backdrop: img(t.backdrop_path, "original"), videos: vidsFrom(t),
        cast: ((t.credits && t.credits.cast) || []).slice(0, 12).map(function (c) { return { name: c.name, character: c.character, id: c.id }; }),
        eprt: epRuntime(t, full),
        seasons: seasons.map(function (s, i) {
          return { number: s.season_number, name: s.name, episodes: (full[i].episodes || []).map(function (e) { return tmdbEp(e); }) };
        }),
        sources: [], addedAt: Date.now()
      });
      if (old) {
        draft.addedAt = old.addedAt || draft.addedAt;
        if ("bl" in old) draft.bl = old.bl;
        if (customPoster(old)) { draft.poster = old.poster; draft.posterV = old.posterV; draft.posterCustom = true; }
        draft.seasons.forEach(function (se) {
          var os = (old.seasons || []).filter(function (x) { return x.number === se.number; })[0];
          if (!os) return;
          se.downloads = os.downloads || [];
          se.episodes.forEach(function (ep) {
            var oe = (os.episodes || []).filter(function (x) { return x.number === ep.number; })[0];
            if (oe) { ep.sources = oe.sources || []; ep.downloads = oe.downloads || []; }
          });
        });
        toast("Fiche mise à jour, tes sources sont conservées");
      } else {
        var prev = byId(draft.id);
        if (prev) { draft = JSON.parse(JSON.stringify(prev)); toast("Cette série est déjà au catalogue, tu modifies la fiche existante"); }
      }
      afterPick();
    });
  }).catch(function (e) { if (el) el.innerHTML = '<p class="note">' + esc(e.message) + '</p>'; });
}

/* ===== Propriété des liens : chaque admin ne supprime que les siens, le Head admin supprime tout ===== */
function findUrl(arr, url) { for (var i = 0; i < (arr || []).length; i++) if (arr[i] && arr[i].url === url) return arr[i]; return null; }
function mergeLinks(oldArr, newArr, st, fromFile) {
  oldArr = oldArr || []; newArr = newArr || [];
  var me = myId();
  if (isHead()) {
    newArr.forEach(function (n) { var o = findUrl(oldArr, n.url); n.by = n.by || (o && o.by) || me; });
    return newArr;
  }
  var mine = [];
  newArr.forEach(function (n) {
    var o = findUrl(oldArr, n.url);
    if (!o) { n.by = fromFile ? (n.by || me) : me; mine.push(n); }
    else if (o.by === me) { n.by = me; mine.push(n); }
  });
  var foreign = oldArr.filter(function (o) { return o.by !== me; });
  foreign.forEach(function (o) { if (!findUrl(newArr, o.url)) st.kept++; });
  return foreign.concat(mine);
}
/* Applique la règle sur toute une fiche : les liens des autres admins sont remis, les nouveaux liens reçoivent ton identifiant. Renvoie le nombre de liens remis. */
function mergeOwn(old, nw, fromFile) {
  var st = { kept: 0 }; old = old || {};
  nw.sources = mergeLinks(old.sources, nw.sources, st, fromFile);
  nw.downloads = mergeLinks(old.downloads, nw.downloads, st, fromFile);
  (nw.seasons || []).forEach(function (se) {
    var os = ((old.seasons || []).filter(function (x) { return x.number === se.number; }))[0] || {};
    se.downloads = mergeLinks(os.downloads, se.downloads, st, fromFile);
    (se.episodes || []).forEach(function (ep) {
      var oe = ((os.episodes || []).filter(function (x) { return x.number === ep.number; }))[0] || {};
      ep.sources = mergeLinks(oe.sources, ep.sources, st, fromFile);
      ep.downloads = mergeLinks(oe.downloads, ep.downloads, st, fromFile);
    });
  });
  var lim = function (o) { if (o && o.sources && o.sources.length > MAX_SRC) { o.sources = o.sources.slice(0, MAX_SRC); st.capped = true; } };
  lim(nw); (nw.seasons || []).forEach(function (se) { (se.episodes || []).forEach(lim); });
  if (st.capped && Date.now() - lastCapWarn > 2500) { lastCapWarn = Date.now(); toast("Maximum " + MAX_SRC + " sources par épisode ou film : les sources en trop ont été retirées"); }
  return st.kept;
}
function ficheLinks(f) {
  var l = [].concat(f.sources || [], f.downloads || []);
  (f.seasons || []).forEach(function (se) { l = l.concat(se.downloads || []); (se.episodes || []).forEach(function (ep) { l = l.concat(ep.sources || [], ep.downloads || []); }); });
  return l;
}
function canDeleteFiche(f) { if (isHead()) return true; var me = myId(); return ficheLinks(f).every(function (l) { return l.by === me; }); }

function saveDraft() {
  if (!draft.name.trim()) { toast("Ajoute au moins un titre"); return; }
  if (!blOpen() && db.some(function (x) { return x.bl && String(x.id) === String(draft.id); })) { toast("L'espace BL est désactivé : cette fiche BL ne peut pas être modifiée."); return; }
  if (BLUP) {   /* l'uploadeur BL ne touche qu'aux fiches BL */
    var ex0 = byId(draft.id);
    if (ex0 && !ex0.bl) { toast("Ce titre est déjà sur le site principal : tu ne peux pas le modifier."); return; }
    draft.bl = true;
  }
  normalize(draft);
  draft.updatedAt = Date.now();
  draft.sources = capSrc(draft.sources);
  (draft.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { ep.sources = capSrc(ep.sources); }); });
  var i = -1;
  db.forEach(function (x, k) { if (String(x.id) === String(draft.id)) i = k; });
  var kept = mergeOwn(i > -1 ? db[i] : null, draft);
  if (i > -1) noteRemovedLinks(db[i], draft);   /* tout lien retiré (par n'importe quel admin) est mémorisé pour la publication */
  var oldU = {}; allUrls(i > -1 ? db[i] : null).forEach(function (u) { oldU[u] = 1; });
  allUrls(draft).forEach(function (u) { if (!oldU[u] && isLinkDead(draft.id, u)) reviveLink(draft.id, u); });   /* lien rajouté volontairement : on le ressort de la liste des supprimés */
  var jOld = i > -1 ? db[i] : null;
  if (i > -1) { if (draft.trend == null) draft.trend = db[i].trend; db[i] = draft; } else { db.push(draft); tombDrop(draft.id); }
  persist();
  if (!jOld) journalAdd("add", draft.id, draft.name, ""); else if (!sameFiche(jOld, draft)) journalAdd("edit", draft.id, draft.name, journalDiff(jOld, draft));
  toast(kept ? "Fiche enregistrée. " + kept + (kept > 1 ? " liens d'autres admins ont été conservés (tu ne peux supprimer que les tiens)." : " lien d'un autre admin a été conservé (tu ne peux supprimer que les tiens).") : "Fiche enregistrée");
  var id = draft.id; draft = null;
  markDirty();
  go("/serie/" + id);
}

/* ===== Lecteur ===== */
var cur = { sources: [], i: 0, title: "" };

var PREFERRED = "playmate";
/* Lecteur par défaut pour tout le monde : choisi par le Head admin (settings.player dans catalog.json). Vide = première source de la liste. */
function defaultPlayer() { return SETTINGS.player == null ? PREFERRED : String(SETTINGS.player); }
/* Auto-bascule : si le serveur prévu au départ est en panne ou en maintenance dans « Statut des serveurs », on lance directement le premier serveur sans souci (dans l'ordre choisi par l'admin) */
function srcBad(x) { var q = stIssueOf(x); return !!q && (q.state === "down" || q.state === "maint"); }
function srcSlow(x) { var q = stIssueOf(x); return !!q && q.state === "slow"; }
function defaultSrc(sources) {
  sources = sources || [];
  var k = defaultSrcBase(sources);
  if (sources.length < 2 || !srcBad(sources[k])) return k;
  var ord = orderSources(sources), pick = null, i;
  for (i = 0; i < ord.length && !pick; i++) if (!stIssueOf(ord[i])) pick = ord[i];
  for (i = 0; i < ord.length && !pick; i++) if (srcSlow(ord[i])) pick = ord[i];
  var j = pick ? sources.indexOf(pick) : -1;
  if (j < 0) return k;
  toast((sources[k].name || "Ce serveur") + " est " + (stIssueOf(sources[k]).state === "maint" ? "en maintenance" : "en panne") + ", lancement de " + (sources[j].name || "un autre serveur"));
  return j;
}
function defaultSrcBase(sources) {
  if (PREFS.rememberPlayer && PREFS.lastPlayer) { for (var q = 0; q < (sources || []).length; q++) if (srcKey(sources[q]) === PREFS.lastPlayer) return q; }
  if (hasOrder()) { var k = (sources || []).indexOf(orderSources(sources)[0]); return k < 0 ? 0 : k; }
  var P = defaultPlayer().toLowerCase().trim();
  if (!P) return 0;
  for (var i = 0; i < (sources || []).length; i++) {
    var x = sources[i] || {};
    if (String(x.name || "").toLowerCase().indexOf(P) > -1 || String(x.url || "").toLowerCase().indexOf(P) > -1) return i;
  }
  return 0;
}
function adoptPlayer(st) {
  if (!st) return;
  if ("player" in st && (!ADMIN || (+st.playerAt || 0) >= (+SETTINGS.playerAt || 0))) { SETTINGS.player = st.player; SETTINGS.playerAt = +st.playerAt || 0; if (ADMIN) saveSettings(); }
  if (Array.isArray(st.order) && (!ADMIN || (+st.orderAt || 0) >= (+SETTINGS.orderAt || 0))) { SETTINGS.order = st.order; SETTINGS.orderAt = +st.orderAt || 0; if (ADMIN) saveSettings(); }
  if (!ADMIN || (+st.adsAt || 0) >= (+SETTINGS.adsAt || 0)) { SETTINGS.ads = st.ads === "off" ? "off" : "on"; SETTINGS.adsAt = +st.adsAt || 0; if (ADMIN) saveSettings(); }
  if (!ADMIN || (+st.trailersAt || 0) >= (+SETTINGS.trailersAt || 0)) { SETTINGS.trailers = st.trailers === "off" ? "off" : "on"; SETTINGS.trailersAt = +st.trailersAt || 0; if (ADMIN) saveSettings(); }
  if (!ADMIN || (+st.blAt || 0) >= (+SETTINGS.blAt || 0)) { SETTINGS.bl = st.bl === "off" ? "off" : "on"; SETTINGS.blAt = +st.blAt || 0; if (ADMIN) saveSettings(); }
  if (vmValidTld(st.vidmolyTld) && (!ADMIN || (+st.vidmolyTldAt || 0) >= (+SETTINGS.vidmolyTldAt || 0))) { SETTINGS.vidmolyTld = st.vidmolyTld; SETTINGS.vidmolyTldAt = +st.vidmolyTldAt || 0; if (ADMIN) saveSettings(); }
  if (typeof applyPrefs === "function") applyPrefs();
}
/* Ordre des sources choisi par le Head admin : 1re, 2e, 3e, 4e… (les serveurs absents de la liste passent après) */
function srcKey(x) { return String(x && x.name || "").replace(/\s+\d+$/, "").trim().toLowerCase(); }
function hasOrder() { return Array.isArray(SETTINGS.order) && SETTINGS.order.length > 0; }
function orderSources(sources) {
  sources = sources || [];
  if (!hasOrder() || sources.length < 2) return sources;
  var o = SETTINGS.order, n = o.length;
  return sources.map(function (x, i) { var r = o.indexOf(srcKey(x)); return { x: x, i: i, r: r < 0 ? n : r }; })
    .sort(function (a, b) { return (a.r - b.r) || (a.i - b.i); })
    .map(function (z) { return z.x; });
}
function playerCounts() {
  var m = {}, add = function (a) { (a || []).forEach(function (x) { var n = String(x && x.name || "").replace(/\s+\d+$/, "").trim().toLowerCase(); if (n) m[n] = (m[n] || 0) + 1; }); };
  db.forEach(function (f) { add(f.sources); (f.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { add(ep.sources); }); }); });
  return m;
}
function srcRowsHtml(names, m) {
  return names.map(function (n, k) {
    return '<div class="srcrow" data-name="' + esc(n) + '">' +
      '<b class="srcn">' + (k + 1) + '</b>' +
      '<span class="srcnm">' + esc(n.toUpperCase()) + ' <small class="note">(' + (m[n] || 0) + ' source' + ((m[n] || 0) > 1 ? "s" : "") + ')</small></span>' +
      '<button class="btn ghost small" type="button" data-srcup aria-label="Monter">&uarr;</button>' +
      '<button class="btn ghost small" type="button" data-srcdown aria-label="Descendre">&darr;</button></div>';
  }).join("");
}
function playerSection() {
  if (!isHead()) return "";
  var m = playerCounts(), names = [];
  if (hasOrder()) SETTINGS.order.forEach(function (n) { if (names.indexOf(n) < 0) { names.push(n); if (m[n] == null) m[n] = 0; } });
  else { var d = String(defaultPlayer() || "").toLowerCase(); if (d) { names.push(d); if (m[d] == null) m[d] = 0; } }
  Object.keys(m).sort(function (a, b) { return (m[b] - m[a]) || (a < b ? -1 : 1); }).forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
  return pnCard("list", "Ordre des sources", 'Classe les serveurs avec les flèches : le n°1 se lance en premier et apparaît en premier dans le lecteur, puis le n°2, le n°3, le n°4. Si un film ou un épisode n\'a pas un serveur, on passe au suivant. Chacun peut toujours changer de serveur dans le lecteur.',
    '<div id="srclist" class="pnsrc">' + (names.length ? srcRowsHtml(names, m) : '<p class="note">Aucune source dans le catalogue pour l\'instant.</p>') + '</div>' +
    '<div class="row"><button class="btn" type="button" id="src-order-save">Appliquer à tout le monde</button><button class="btn ghost" type="button" id="src-order-reset">Réinitialiser</button></div>', 4);
}
function play(sources, title, idx, sub, nav, dls, sid) {
  if (!sources || !sources.length) { toast("Aucune source sur cette fiche"); return; }
  var picked = sources[idx || 0];
  sources = orderSources(sources);
  idx = Math.max(0, sources.indexOf(picked));
  cur = { sid: sid, sources: sources, i: idx || 0, title: title, sub: sub || "", nav: nav || null, dl: dls || [] };
  var dlg = $("#player");
  renderPlayer();
  dlg.classList.remove("wide");
  setFullLbl(false);
  document.documentElement.classList.add("lock");
  if (dlg.showModal) { if (!dlg.open) dlg.showModal(); } else dlg.setAttribute("open", "");
}
/* Range les rectangles de la barre du lecteur (autre source, signaler, lien de téléchargement) du plus large au plus étroit */
function sortPbar() {
  var boxes = ["pone", "pone2", "prep"].map(function (id) { return $("#" + id); }).filter(function (b) { return b && b.style.display !== "none" && b.offsetWidth > 0; });
  boxes.sort(function (a, b) { return b.offsetWidth - a.offsetWidth; });
  boxes.forEach(function (b, i) { var o = String(i + 1); if (b.style.order !== o) b.style.order = o; });
}
(function () {
  var bar = $("#pbar"); if (!bar) return;
  if (window.ResizeObserver) new ResizeObserver(function () { sortPbar(); }).observe(bar); else window.addEventListener("resize", sortPbar);
})();
/* En-tête du lecteur : film ou série, numéro d'épisode en grand et progression dans la saison */
function paintPlayerHead() {
  var kick = $("#pkick"), box = $("#pcount"), line = $("#pline"), f = $("#plinef");
  if (kick) kick.querySelector("em").textContent = cur.nav ? "Série" : "Film";
  var tt = $("#ptitle"), lk = cur.sid != null && cur.sid !== "";
  tt.classList.toggle("lk", lk);
  if (lk) { tt.setAttribute("role", "link"); tt.tabIndex = 0; tt.title = "Ouvrir la fiche"; } else { tt.removeAttribute("role"); tt.removeAttribute("tabindex"); tt.removeAttribute("title"); }
  var n = cur.nav && cur.nav.eps, d = n ? epsData() : null, sel = null, k = -1;
  if (d) {
    sel = d.list.filter(function (x) { return x.i === n.si; })[0];
    if (sel) sel.eps.forEach(function (ep, j) { if (String(ep.number) === String(n.num)) k = j; });
  }
  if (!sel || k < 0) { box.hidden = true; line.hidden = true; return; }
  box.hidden = false; line.hidden = false;
  var p2 = function (v) { v = String(v); return /^\d$/.test(v) ? "0" + v : v; };
  box.querySelector("b").textContent = p2(n.num);
  box.querySelector("span").textContent = p2(k + 1) + " sur " + p2(sel.eps.length);
  f.style.width = Math.round(100 * (k + 1) / sel.eps.length) + "%";
}
function renderPlayer() {
  var s = cur.sources[cur.i], url = safeUrl(s.url);
  $("#ptitle").textContent = cur.title;
  $("#psub").textContent = cur.sub || "";
  paintPlayerHead();
  var rq = "/demande/" + encodeURIComponent(cur.title || "");
  $("#pdl").innerHTML = dlOpen() && (cur.dl || []).length ? dlButtons(cur.dl, "Télécharger", " ghost") : "";   /* pas de lien de téléchargement : pas de bouton */
  Array.prototype.forEach.call(document.querySelectorAll("#pdl .btn"), function (b) { var n = b.dataset.dlname || "Télécharger"; b.title = n; b.setAttribute("aria-label", n); });
  $("#pdemande").href = rq + "/stream"; $("#pdemande2").href = rq + "/dl";
  /* Sur Playmate / Vidara / Uqload, l'astuce langue s'affiche en premier à chaque changement de serveur */
  var lp = langPlayer();
  if (cur.langTip !== lp) { cur.langTip = lp; if (lp) tipIdx = 0; }
  showTip(tipIdx);
  clearInterval(tipTimer); tipTimer = setInterval(function () { showTip(tipIdx + 1); }, 9000);
  $("#pl").style.display = (cur.sources.length > 1 || (cur.sources[0] && cur.sources[0].fansub)) ? "flex" : "none";
  $("#pone").style.display = "none";    /* plus de message « demander une autre source / un lien de téléchargement » dans le lecteur */
  $("#pone2").style.display = "none";
  $("#pnav").style.display = cur.nav ? "flex" : "none";
  $("#peplist").style.display = (cur.nav && cur.nav.eps) ? "" : "none";
  $("#peps").hidden = true; $("#epsback").hidden = true;
  $("#pprev").disabled = !(cur.nav && cur.nav.prev);
  $("#pnext").disabled = !(cur.nav && cur.nav.next);
  sortPbar();
  $("#pstage").innerHTML = '<iframe src="' + esc(url) + '" allowfullscreen webkitallowfullscreen mozallowfullscreen allow="autoplay *; fullscreen *; picture-in-picture *; encrypted-media *"></iframe>';
  applyFit();
  loadingUi();
  var many = cur.sources.length > 1;
  refreshReport();
  $("#psrc").className = "srcs" + (many ? " many" : "");
  $("#psrc").innerHTML = cur.sources.length > 1 ? (many ? '<button type="button" class="srctoggle" data-srctoggle aria-expanded="false" aria-label="Changer de serveur"><span class="nm"><span class="nmt">' + esc((cur.sources[cur.i] || {}).name || "") + '</span>' + fsBadge(cur.sources[cur.i]) + '</span><span class="cnt">' + (cur.i + 1) + '/' + cur.sources.length + '</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' : '') + cur.sources.map(function (x, k) {
    return '<button type="button" class="chip' + (k === cur.i ? " on" : "") + '" data-src="' + k + '"><span class="srcnm"><span class="nmt">' + esc(x.name) + '</span>' + fsBadge(x) + '</span></button>';
  }).join("") : (cur.sources[0] && cur.sources[0].fansub ? '<div class="srcone"><span class="srcnm"><span class="nmt">' + esc(cur.sources[0].name) + '</span>' + fsBadge(cur.sources[0]) + '</span></div>' : "");
  paintStatusWarn();
  watchSource();
}
/* Avertissement du lecteur : visible seulement si le serveur en cours a un souci dans « Statut des serveurs » (panne, ralenti, maintenance) */
function stIssueOf(x) {
  if (!x) return null;
  var raw = x.url ? hostName(x.url) : String(x.name || "").replace(/ \d+$/, ""), id = stSlug(raw);
  if (!id || id === "source" || STAT.hidden.indexOf(id) > -1) return null;
  var r = stState({ id: id }); if (r.state === "up") return null;
  return { id: id, name: stNice(raw), state: r.state, note: r.note, at: r.at };
}
function paintStatusWarn() {
  var box = $("#pwarn"); if (!box) return;
  var srcs = cur.sources || [], here = stIssueOf(srcs[cur.i]);
  Array.prototype.forEach.call(document.querySelectorAll("#psrc [data-src]"), function (b) {
    var q = stIssueOf(srcs[+b.dataset.src]); if (q) b.setAttribute("data-stst", q.state); else b.removeAttribute("data-stst");
  });
  if (!here) { box.hidden = true; box.innerHTML = ""; box.className = "pwarn"; return; }
  var ok = srcs.filter(function (x) { return x !== srcs[cur.i] && !stIssueOf(x); }).map(function (x) { return String(x.name || ""); }).filter(Boolean);
  var txt = here.note ? esc(here.note) : (here.state === "down" ? "Ce serveur est en panne pour le moment." : here.state === "maint" ? "Ce serveur est en maintenance." : "Ce serveur est ralenti, la vidéo peut mettre du temps à charger.");
  box.className = "pwarn s-" + here.state;
  box.innerHTML = '<span class="stdot" aria-hidden="true"></span><div class="pwb"><b>' + esc(here.name) + ' · ' + STSTATES[here.state] + '</b><p>' + txt + (ok.length ? ' Essaie plutôt : <em>' + ok.map(esc).join(", ") + '</em>.' : '') + '</p></div>';
  box.hidden = false;
}
/* Écran de chargement : bouton « ça rame ? » après 7 s, et filet de sécurité à 20 s pour ne jamais tourner à l'infini */
var slowTimer = null, hardTimer = null;
function stopLoading() {
  clearTimeout(slowTimer); clearTimeout(hardTimer);
  var o = $("#pload"); if (o) o.classList.remove("on");
}
function loadingUi() {
  var o = $("#pload"), fr = document.querySelector("#pstage iframe"); if (!o || !fr) return;
  clearTimeout(slowTimer); clearTimeout(hardTimer);
  var bg = $("#pbgimg"), fs = cur.sid != null && cur.sid !== "" ? byId(cur.sid) : null, bu = fs && hqb(fs) ? safeUrl(hqb(fs)) : ""; if (bu === "about:blank") bu = "";
  if (bg) { bg.style.backgroundImage = bu ? 'url("' + String(bu).replace(/"/g, "%22") + '")' : ""; bg.classList.toggle("on", !!bu); }
  var many = cur.sources.length > 1;
  $("#plbl").textContent = "Chargement · " + String((cur.sources[cur.i] || {}).name || "serveur");
  $("#pslow").textContent = many ? "Ça rame ? Essayer un autre serveur" : "Ça rame ? Réessayer";
  $("#pslow").hidden = true; o.classList.add("on");
  slowTimer = setTimeout(function () { if (o.classList.contains("on")) $("#pslow").hidden = false; }, 7000);
  /* Certains hébergeurs ne déclenchent jamais « load » (redirections, pubs) : on libère l'écran au bout de 20 s */
  hardTimer = setTimeout(function () {
    if (!o.classList.contains("on")) return;
    o.classList.remove("on");
    toast("Toujours rien ? Essaie « Recharger » ou change de serveur");
  }, 20000);
  fr.addEventListener("load", stopLoading);
  fr.addEventListener("error", function () { $("#pslow").hidden = false; });
}
function openFicheFromPlayer() {
  if (cur.sid == null || cur.sid === "") return;
  var id = cur.sid; closePlayer(); go("/serie/" + id);
}
$("#ptitle").addEventListener("click", openFicheFromPlayer);
$("#ptitle").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); openFicheFromPlayer(); } });
function nextServer() {
  var n = (cur.sources || []).length; if (n < 2) return;
  var nx = (cur.i + 1) % n, g;
  for (g = 0; g < n && srcBad(cur.sources[nx]) && nx !== cur.i; g++) nx = (nx + 1) % n;
  if (nx === cur.i) nx = (cur.i + 1) % n;
  cur.i = nx; rememberServer(); renderPlayer();
  toast("Serveur : " + (cur.sources[cur.i].name || cur.i + 1));
}
$("#pslow").addEventListener("click", function () { if ((cur.sources || []).length > 1) nextServer(); else renderPlayer(); });
$("#preload").addEventListener("click", function () { renderPlayer(); });
/* Raccourcis clavier (quand le lecteur est ouvert) */
document.addEventListener("keydown", function (e) {
  var d = $("#player"); if (!d || !d.open || e.ctrlKey || e.metaKey || e.altKey) return;
  var t = e.target, tag = t && t.tagName; if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (t && t.isContentEditable)) return;
  var k = String(e.key).toLowerCase();
  if (k === "f") { e.preventDefault(); toggleFull(); }
  else if (k === "r") { e.preventDefault(); renderPlayer(); }
  else if (k === "s") { e.preventDefault(); nextServer(); }
  else if (k === "e" && d && cur.nav && cur.nav.eps) { e.preventDefault(); if ($("#peps").hidden) openEps(); else closeEps(); }
  else if (k === "n") { var b = $("#pnext"); if (b && !b.disabled) b.click(); }
  else if (k === "p") { var c = $("#pprev"); if (c && !c.disabled) c.click(); }
});
/* Si le serveur ne répond pas du tout (l'iframe ne finit jamais de charger), on passe tout seul à la source suivante.
   Limite : le navigateur interdit de regarder ce qui se passe dans un lecteur d'un autre site, donc une vidéo supprimée ou un lecteur qui affiche une erreur ne peuvent pas être détectés. */
var watchTimer = null, watchToken = 0, WATCH_MS = 20000;
function watchSource() {
  clearTimeout(watchTimer);
  var tok = ++watchToken;
  if (!cur.sources || cur.sources.length < 2) return;
  cur.tried = cur.tried || {}; cur.tried[cur.i] = 1;
  var fr = document.querySelector("#pstage iframe"); if (!fr) return;
  fr.addEventListener("load", function () { if (tok === watchToken) clearTimeout(watchTimer); });
  watchTimer = setTimeout(function () {
    var pl = $("#player");
    if (tok !== watchToken || !pl || !pl.open) return;
    var n = cur.sources.length, nxt = -1;
    for (var k = 1; k < n; k++) { var j = (cur.i + k) % n; if (!cur.tried[j] && !srcBad(cur.sources[j])) { nxt = j; break; } }
    if (nxt < 0) for (var k2 = 1; k2 < n; k2++) { var j2 = (cur.i + k2) % n; if (!cur.tried[j2]) { nxt = j2; break; } }
    if (nxt < 0) { stopLoading(); cur.tried = {}; toast("Aucun serveur ne répond pour l'instant, réessaie plus tard"); return; }
    toast("Ce serveur ne répond pas, passage à " + (cur.sources[nxt].name || "la source suivante"));
    cur.i = nxt; renderPlayer();
  }, WATCH_MS);
}
/* Lit un épisode et prépare « précédent / suivant » parmi les épisodes qui ont une source */
function playEp(s, si, num) {
  var flat = [];
  s.seasons.forEach(function (se, i) { (se.episodes || []).forEach(function (ep) { if ((ep.sources || []).length) flat.push({ si: i, ep: ep }); }); });
  var k = -1;
  flat.forEach(function (x, j) { if (x.si === si && String(x.ep.number) === String(num)) k = j; });
  if (k < 0) { toast("Cet épisode n'a pas de source"); return; }
  var c = flat[k], se = s.seasons[si], p = flat[k - 1], n = flat[k + 1];
  saveResume(s.id, si, c.ep.number);
  play(c.ep.sources, s.name, defaultSrc(c.ep.sources), "Saison " + se.number + " · Épisode " + c.ep.number + (c.ep.name ? " : " + c.ep.name : ""), {
    prev: p ? function () { playEp(s, p.si, p.ep.number); } : null,
    next: n ? function () { playEp(s, n.si, n.ep.number); } : null,
    eps: { s: s, si: si, num: c.ep.number }
  }, c.ep.downloads, s.id);
}
/* Conseils du lecteur, en carrousel */
var tipIdx = 0, tipTimer = null;
/* Lecteurs qui ont un bouton engrenage + casque pour la langue */
function langPlayer() {
  var x = (cur.sources || [])[cur.i] || {}, h = (String(x.name || "") + " " + String(x.url || "")).toLowerCase();
  return /playmate|vidara|uqload/.test(h);
}
var TIP_ICO = {
  lang: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/></svg>',
  server: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="8" rx="2"/><rect x="2" y="14" width="20" height="8" rx="2"/><path d="M6 6h.01M6 18h.01"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/></svg>',
  fit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/></svg>',
  keys: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M6 8h.01M10 8h.01M14 8h.01M18 8h.01M8 12h.01M12 12h.01M16 12h.01M7 16h10"/></svg>',
  list: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>'
};
function tipList() {
  var t = [];
  if (langPlayer()) t.push({ ico: "lang", l: "Astuce langue", h: "Pour changer de langue ou voir s'il y en a une autre, clique sur le petit bouton engrenage puis sur le bouton casque." });
  if (cur.sources && cur.sources.length > 1) t.push({ ico: "server", l: "Astuce", h: "Si le lecteur bug ou ne démarre pas, essaie un autre serveur en bas à gauche." });
  t.push({ ico: "shield", l: "Marre des pubs ?", h: 'Installe <a href="https://brave.com/" target="_blank" rel="noopener">Brave</a>, un navigateur qui bloque les pubs.' });
  t.push({ ico: "fit", l: "Bandes noires ?", h: "Passe en plein écran, puis choisis Zoom ou Étirer dans la barre Format." });
  if (window.matchMedia && matchMedia("(pointer:fine)").matches) t.push({ ico: "keys", l: "Raccourcis", h: "<b>F</b> plein écran, <b>R</b> recharger" + (cur.sources.length > 1 ? ", <b>S</b> changer de serveur" : "") + (cur.nav ? ", <b>N</b> / <b>P</b> épisode suivant / précédent" + (cur.nav.eps ? ", <b>E</b> liste des épisodes." : ".") : ".") });
  if (cur.nav && cur.nav.eps) t.push({ ico: "list", l: "Épisodes", h: "Utilise le bouton Épisodes pour sauter à un autre épisode ou une autre saison." });
  return t;
}
function showTip(n) {
  var t = tipList();
  tipIdx = (n + t.length) % t.length;
  var x = t[tipIdx], box = $("#ptip");
  $("#tico").innerHTML = TIP_ICO[x.ico];
  $("#tlbl").textContent = x.l;
  var p = $("#ttext"); p.innerHTML = x.h;
  p.style.animation = "none"; void p.offsetWidth; p.style.animation = "";
  $("#tdots").innerHTML = t.map(function (_, k) { return "<i" + (k === tipIdx ? ' class="on"' : "") + "></i>"; }).join("");
  var g = $("#tprog"); g.classList.remove("run"); void g.offsetWidth; g.classList.add("run");
}
function stepTip(d) { showTip(tipIdx + d); clearInterval(tipTimer); tipTimer = setInterval(function () { showTip(tipIdx + 1); }, 9000); }
$("#tprev").addEventListener("click", function () { stepTip(-1); });
$("#tnext").addEventListener("click", function () { stepTip(1); });
/* Panneau « Épisodes » : saisons + épisodes qui ont une source */
var epsSeason = 0;
function epsData() {
  var n = cur.nav && cur.nav.eps; if (!n) return null;
  var list = [];
  (n.s.seasons || []).forEach(function (se, i) {
    var eps = (se.episodes || []).filter(function (ep) { return (ep.sources || []).length; });
    if (eps.length) list.push({ i: i, se: se, eps: eps });
  });
  return { n: n, list: list };
}
var epsQuery = "";
var EP_CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
var EP_PLAY = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4l13 8-13 8z"/></svg>';
function renderEps() {
  var d = epsData(); if (!d) return;
  var sel = d.list.filter(function (x) { return x.i === epsSeason; })[0] || d.list[0];
  if (!sel) { $("#pepss").innerHTML = ""; $("#pepsl").innerHTML = '<p class="note" style="padding:16px">Aucun épisode disponible.</p>'; return; }
  epsSeason = sel.i;
  var seenMap = readSeen()[d.n.s.id] || {};
  var seenIn = function (x) { return x.eps.filter(function (ep) { return !!seenMap[epKey(x.se, ep)]; }).length; };
  $("#pepss").innerHTML = d.list.length > 1 ? d.list.map(function (x) {
    var n = seenIn(x);
    return '<button type="button" class="chip' + (x.i === sel.i ? " on" : "") + '" data-esn="' + x.i + '">Saison ' + esc(x.se.number) + '<small>' + (n ? n + "/" : "") + x.eps.length + '</small></button>';
  }).join("") : "";
  $("#pepss").style.display = d.list.length > 1 ? "" : "none";
  var sn = seenIn(sel);
  $("#pepsub").textContent = "Saison " + sel.se.number + " · " + sn + "/" + sel.eps.length + " vu" + (sn > 1 ? "s" : "");
  $("#eprogf").style.width = Math.round(100 * sn / sel.eps.length) + "%";
  var big = sel.eps.length > 12;
  $("#pepsf").hidden = !big;
  var q = big ? epsQuery.trim().toLowerCase() : "";
  var onIdx = -1;
  sel.eps.forEach(function (ep, k) { if (sel.i === d.n.si && String(ep.number) === String(d.n.num)) onIdx = k; });
  var nextIdx = -1;
  if (onIdx > -1) for (var k = onIdx + 1; k < sel.eps.length; k++) { if (!seenMap[epKey(sel.se, sel.eps[k])]) { nextIdx = k; break; } }
  var rows = sel.eps.map(function (ep, k) {
    if (q && String(ep.number).toLowerCase() !== q && String(ep.name || "").toLowerCase().indexOf(q) < 0 && String(ep.number).toLowerCase().indexOf(q) !== 0) return "";
    var on = k === onIdx, sv = !!seenMap[epKey(sel.se, ep)], nx = k === nextIdx;
    return '<button type="button" class="epi' + (on ? " on" : "") + (sv ? " seen" : "") + (nx ? " next" : "") + '" data-eps="' + sel.i + '|' + esc(ep.number) + '"><span class="ei">' + (on ? EP_PLAY : sv ? EP_CHECK : esc(ep.number)) + '</span><span class="et">' + esc(ep.name || ("Épisode " + ep.number)) + '</span>' + (on ? '<span class="ec">En lecture</span>' : nx ? '<span class="ec">À suivre</span>' : sv ? '<span class="ec">Vu</span>' : "") + '</button>';
  }).join("");
  $("#pepsl").innerHTML = rows || '<p class="note" style="padding:16px">Aucun épisode ne correspond.</p>';
  var onEl = $("#pepsl").querySelector(".epi.on");
  if (onEl && !q) $("#pepsl").scrollTop = Math.max(0, onEl.offsetTop - $("#pepsl").clientHeight / 2 + onEl.offsetHeight / 2);
}
function openEps() {
  var d = epsData(); if (!d) return;
  epsSeason = d.n.si; epsQuery = ""; $("#pepsq").value = "";
  $("#peps").hidden = false; $("#epsback").hidden = false;
  renderEps();
}
function closeEps() { $("#peps").hidden = true; $("#epsback").hidden = true; }
$("#epsback").addEventListener("click", closeEps);
$("#peplist").addEventListener("click", function () { if ($("#peps").hidden) openEps(); else closeEps(); });
$("#pepsx").addEventListener("click", closeEps);
$("#pepsq").addEventListener("input", function () { epsQuery = this.value; renderEps(); });
$("#peps").addEventListener("click", function (e) {
  var c = e.target.closest("[data-esn]");
  if (c) { epsSeason = parseInt(c.dataset.esn, 10); epsQuery = ""; $("#pepsq").value = ""; renderEps(); return; }
  var b = e.target.closest("[data-eps]");
  if (!b) return;
  var p = b.dataset.eps.split("|"), d = epsData(); if (!d) return;
  closeEps();
  playEp(d.n.s, parseInt(p[0], 10), p[1]);
});
$("#player").addEventListener("cancel", function (e) { if (!$("#peps").hidden) { e.preventDefault(); closeEps(); return; } if (Date.now() - lastFsExit < 600) e.preventDefault(); });

function closePlayer() {
  clearInterval(tipTimer);
  document.documentElement.classList.remove("lock");
  var d = $("#player");
  if ((document.fullscreenElement || document.webkitFullscreenElement) && document.exitFullscreen) { try { document.exitFullscreen(); } catch (e) {} }
  $("#pstage").innerHTML = ""; d.classList.remove("wide"); syncFs();
  if (d.close) d.close(); else d.removeAttribute("open");
}
var FS_SVG = function (d) { return '<svg class="hi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>'; };
function setFullLbl(on) {
  var b = $("#pfull"), t = on ? "Quitter le plein écran" : "Plein écran";
  b.querySelector(".lbl").textContent = t;
  b.querySelector(".fi").innerHTML = FS_SVG(on ? '<path d="M8 3v3a2 2 0 0 1-2 2H3M21 8h-3a2 2 0 0 1-2-2V3M3 16h3a2 2 0 0 1 2 2v3M16 21v-3a2 2 0 0 1 2-2h3"/>' : '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>');
  b.setAttribute("aria-label", t); b.title = t + " (F)";
}
function toggleFull() {
  var d = $("#player"), b = $("#pfull"), f = $("#pframe");
  var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  if (fsEl) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
  if (d.classList.contains("wide")) { d.classList.remove("wide"); setFullLbl(false); syncFs(); return; }
  var req = f.requestFullscreen || f.webkitRequestFullscreen;
  var fallback = function () { d.classList.add("wide"); setFullLbl(true); syncFs(); };
  if (!req) { fallback(); return; }
  try {
    var p = req.call(f);
    if (p && p.catch) p.catch(fallback);
  } catch (e) { fallback(); }
}

/* ===== Calendrier des dramas (K, C, J, T) : sorties d'épisodes, semaine par semaine (dates TMDB des fiches) ===== */
var calWeek = 0, calType = "", calDay = "", calDir = 0;
/* Titres ajoutés à la main au calendrier (nouveautés du site : films, séries, saisons…), publiés dans catalog.json (calx) */
var CALXKEY = "noir.calx", CALX = readJSON(CALXKEY, null);
function calxSave() { try { localStorage.setItem(CALXKEY, JSON.stringify(CALX)); } catch (e) {} }
function calxClean(r) {
  var out = [];
  ((r && r.items) || []).forEach(function (x) {
    if (x && x.sid != null && /^\d{4}-\d{2}-\d{2}$/.test(String(x.date))) out.push({ id: String(x.id || x.sid + "_" + x.date), sid: String(x.sid), date: String(x.date), label: String(x.label || "").slice(0, 60), media: x.media === "movie" ? "movie" : (x.media === "tv" ? "tv" : ""), name: String(x.name || "").slice(0, 120), poster: String(x.poster || "").slice(0, 200), year: String(x.year || "").slice(0, 4), dt: /^[KCJT]$/.test(x.dt) ? x.dt : "" });
  });
  return out.slice(0, 300);
}
function adoptCalx(data) {
  if (!data || Array.isArray(data) || !data.calx || !Array.isArray(data.calx.items)) return;
  var r = data.calx;
  if (!ADMIN || !CALX || (+r.at || 0) >= (+CALX.at || 0)) { CALX = { items: calxClean(r), at: +r.at || 0 }; calxSave(); }
}
/* Fiche du catalogue si elle existe, sinon un titre TMDB « externe » (affiche et nom enregistrés dans l'entrée) */
function calxResolve(x) {
  var s = byId(x.sid);
  if (s && (!x.media || (x.media === "movie") === isMovie(s))) return s;
  return { id: x.sid, name: x.name || "Titre", poster: x.poster || "", year: x.year || "", type: x.media === "movie" ? "movie" : "tv", seasons: [], ext: true };
}
function calxItems() { return (CALX && CALX.items) || []; }
function calxHasSrc(s) { return !!((s.sources || []).length || (s.seasons || []).some(function (se) { return (se.episodes || []).some(function (ep) { return (ep.sources || []).length; }); })); }
function isoDate(d) { return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
function calRanges(nums) {
  nums = nums.slice().sort(function (a, b) { return a - b; });
  var out = [], i = 0;
  while (i < nums.length) {
    var j = i; while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j++;
    out.push(j > i ? nums[i] + "–" + nums[j] : String(nums[i])); i = j + 1;
  }
  return out.join(", ");
}
NICONS.calendar = '<rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/>';
NICONS.clock = '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>';
NICONS.chevl = '<path d="m15 18-6-6 6-6"/>';
NICONS.chevr = '<path d="m9 18 6-6-6-6"/>';
var CAL_KC = { K: "#7dd3fc", C: "#fca5a5", J: "#f9a8d4", T: "#fcd34d" };
function calFmt(d, o) { return d.toLocaleDateString("fr-FR", o); }
function calCap(t) { return t.charAt(0).toUpperCase() + t.slice(1); }
function calModel() {
  var kd = db.filter(function (s) { var d = dramaType(s); return !s.bl && d && (!calType || d === calType); });
  var now = new Date(), today = isoDate(now);
  var mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + calWeek * 7 - ((now.getDay() + 6) % 7), 12);
  var days = [], i; for (i = 0; i < 7; i++) days.push(new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i, 12));
  var first = isoDate(days[0]), last = isoDate(days[6]), by = {};
  kd.forEach(function (s) {
    (s.seasons || []).forEach(function (se) {
      (se.episodes || []).forEach(function (ep) {
        var d = String(ep.air_date || ""); if (d < first || d > last) return;
        var key = d + "|" + s.id + "|" + se.number, g = by[key];
        if (!g) g = by[key] = { date: d, s: s, se: se, nums: [], ok: false };
        g.nums.push(ep.number); if ((ep.sources || []).length) g.ok = true;
      });
    });
  });
  calxItems().forEach(function (x) {
    if (x.date < first || x.date > last) return;
    var s = calxResolve(x); if (calType && (s.ext ? x.dt : dramaType(s)) !== calType) return;
    by["x|" + x.id] = { date: x.date, s: s, se: null, nums: [], ok: s.ext ? false : calxHasSrc(s), custom: x };
  });
  var groups = Object.keys(by).map(function (k) { return by[k]; });
  groups.sort(function (a, b) { return String(a.s.name).localeCompare(String(b.s.name), "fr"); });
  return { days: days, groups: groups, today: today };
}
function calRangeText(days) {
  var a = days[0], b = days[6], t = a.getMonth() === b.getMonth() ? a.getDate() + " – " + calFmt(b, { day: "numeric", month: "long" }) : calFmt(a, { day: "numeric", month: "long" }) + " – " + calFmt(b, { day: "numeric", month: "long" });
  return b.getFullYear() !== new Date().getFullYear() ? t + " " + b.getFullYear() : t;
}
function calWeekLabel() {
  return calWeek === 0 ? "Cette semaine" : calWeek === 1 ? "Semaine prochaine" : calWeek === -1 ? "Semaine dernière" : calWeek > 0 ? "Dans " + calWeek + " semaines" : "Il y a " + (-calWeek) + " semaines";
}
function calStripHTML(M) {
  return M.days.map(function (d) {
    var iso = isoDate(d), list = M.groups.filter(function (g) { return g.date === iso; }), n = list.length;
    var wd = calFmt(d, { weekday: "short" }).replace(".", "").toUpperCase();
    return '<button type="button" class="cxd' + (iso === M.today ? " today" : "") + (iso < M.today ? " past" : "") + (calDay === iso ? " on" : "") + (n ? " has" : "") + '" data-calday="' + iso + '" aria-pressed="' + (calDay === iso ? "true" : "false") + '" aria-label="' + esc(calCap(calFmt(d, { weekday: "long", day: "numeric", month: "long" })) + " : " + n + " sortie" + (n > 1 ? "s" : "")) + '">' +
      '<i>' + esc(wd) + '</i><b>' + d.getDate() + '</b><span class="cn">' + (n || "·") + '</span></button>';
  }).join("");
}
function calCardHTML(g, i, M) {
  var many = g.nums.length > 1, dt = g.s.ext ? g.custom.dt : dramaType(g.s), st;
  if (g.ok) st = '<span class="cxs ok">' + nsvg("check") + 'Disponible</span>';
  else if (g.date > M.today) st = '<span class="cxs soon">' + nsvg("clock") + 'À venir</span>';
  else st = '<span class="cxs wait">' + nsvg("clock") + (g.s.ext ? 'Bientôt sur le site' : 'En attente d\'un lien') + '</span>';
  var meta = g.custom ? esc(g.custom.label || (isMovie(g.s) ? "Film" : "Nouveau sur le site")) : 'Saison ' + esc(g.se.number) + ' · Épisode' + (many ? "s " : " ") + esc(calRanges(g.nums));
  var card = '<a class="cxcard" style="--i:' + Math.min(i, 14) + '" href="/serie/' + esc(g.s.id) + '"><span class="cxp">' + (g.s.poster ? '<img loading="lazy" decoding="async" src="' + esc(th(g.s.poster)) + '" alt="">' : '<em>' + esc(String(g.s.name).charAt(0)) + '</em>') + '</span>' +
    '<span class="cxt"><b>' + esc(g.s.name) + '</b><span class="cxm">' + (!calType && dt ? '<i class="cxk" style="--c:' + CAL_KC[dt] + '">' + dt + '</i>' : '') + meta + '</span>' + st + '</span></a>';
  if (g.s.ext) card = card.replace('<a class="cxcard"', '<div class="cxcard"').replace(/ href="[^"]*"/, "").replace(/<\/a>$/, "</div>");
  if (g.custom && ADMIN) card = '<div class="cxwrap">' + card + '<button type="button" class="cxdel" data-calxdel="' + esc(g.custom.id) + '" title="Retirer du calendrier" aria-label="Retirer du calendrier">×</button></div>';
  return card;
}
function calBodyHTML(M) {
  if (!M.groups.length && !calDay) {
    return '<div class="mlempty">' + nsvg("calendar", "mlei") + '<h3>Rien de prévu</h3><p>Aucune sortie cette semaine' + (calType ? ' pour les ' + DRAMA[calType] + 's' : '') + '. Essaie une autre semaine : glisse vers la gauche ou la droite, ou utilise les flèches.</p></div>';
  }
  var n = 0, days = calDay ? M.days.filter(function (d) { return isoDate(d) === calDay; }) : M.days;
  return days.map(function (d) {
    var iso = isoDate(d), list = M.groups.filter(function (g) { return g.date === iso; });
    return '<section class="cxday' + (iso === M.today ? " today" : "") + (iso < M.today ? " past" : "") + (list.length ? "" : " empty") + '"><header class="cxh"><b>' + d.getDate() + '</b><span><strong>' + esc(calCap(calFmt(d, { weekday: "long" }))) + '</strong><small>' + esc(calFmt(d, { month: "long" })) + '</small></span>' + (iso === M.today ? '<em class="cxnow"><i></i>Aujourd\'hui</em>' : '') + '</header>' +
      (list.length ? '<div class="cxgrid">' + list.map(function (g) { return calCardHTML(g, n++, M); }).join("") + '</div>' : '<p class="cxnone">Aucune sortie</p>') + '</section>';
  }).join("");
}
function calPatch() {
  var M = calModel();
  $("#calrange").textContent = calRangeText(M.days); $("#calwk").textContent = calWeekLabel();
  var td = $("#caltoday"); if (td) td.classList.toggle("hide", calWeek === 0);
  document.querySelectorAll("[data-caltype]").forEach(function (b) { var on = b.dataset.caltype === calType; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false"); });
  $("#calstrip").innerHTML = calStripHTML(M);
  var body = $("#calbody"); body.className = ""; void body.offsetWidth;
  body.className = calDir > 0 ? "cxin-r" : calDir < 0 ? "cxin-l" : "cxin-f";
  body.innerHTML = calBodyHTML(M);
  var tot = M.groups.length, ok = M.groups.filter(function (g) { return g.ok; }).length;
  $("#calsum").textContent = tot ? tot + (tot > 1 ? " sorties" : " sortie") + " · " + ok + " disponible" + (ok > 1 ? "s" : "") : "Aucune sortie";
  calDir = 0;
}
function calBuild() {
  calDay = ""; calDir = 0;
  var types = ["K", "C", "J", "T"];
  var chips = '<button type="button" class="chip" data-caltype="" aria-pressed="false"><svg class="gl" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>Tous</button>' +
    types.map(function (d) { return '<button type="button" class="chip" data-caltype="' + d + '" aria-pressed="false"><span class="fl"><b>' + d + '</b></span>' + DRAMA[d] + '</button>'; }).join("");
  $("#app").innerHTML = '<div id="calroot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4.5" width="18" height="16.5" rx="2"/><path d="M8 2.5v4M16 2.5v4M3 10h18"/><path class="sp" d="m8.5 15.4 2.4 2.4 4.6-4.9"/></svg>' +
    '<div><h1>Calendrier</h1><p class="note">Sorties des dramas asiatiques · dates fournies par TMDB, elles peuvent changer</p></div></div>' +
    '<div class="cxnav"><button type="button" class="cxarr" data-calweek="-1" aria-label="Semaine précédente">' + nsvg("chevl") + '</button>' +
    '<div class="cxrange"><b id="calrange"></b><small id="calwk"></small></div>' +
    '<button type="button" class="cxarr" data-calweek="1" aria-label="Semaine suivante">' + nsvg("chevr") + '</button>' +
    '<button type="button" class="btn small ghost cxtoday hide" id="caltoday" data-calweek="0">Aujourd\'hui</button></div></div></div>' +
    '<div class="wrap">' + (ADMIN ? '<div class="cxadmin"><button type="button" class="btn small ghost" data-calx="toggle">+ Ajouter un titre au calendrier</button><div class="cxadd" id="calxform" hidden><div class="cxf"><label>Titre (recherche TMDB)<input type="text" id="calxt" list="calxl" placeholder="Tape un titre, ex. Moving" autocomplete="off"></label><datalist id="calxl"></datalist>' +
      '<label>Date<input type="date" id="calxd"></label><label>Texte (facultatif)<input type="text" id="calxn" maxlength="60" placeholder="Ex. Saison 2 · Ép. 1–2"></label></div><div class="row"><button type="button" class="btn small" data-calx="add">Ajouter</button><button type="button" class="btn small ghost" data-calx="toggle">Fermer</button></div></div></div>' : '') +
    '<div class="cxchips" role="group" aria-label="Catégorie">' + chips + '</div>' +
    '<div class="cxstrip" id="calstrip"></div><div class="cxsum"><span id="calsum"></span></div><div id="calbody"></div></div></div>';
  calPatch();
}
function viewCalendar() {
  if (!db.some(function (s) { return !s.bl && !!dramaType(s); }) && !calxItems().length && !ADMIN) { $("#app").innerHTML = emptyBox("Calendrier", "Aucun drama au catalogue pour l'instant."); return; }
  if (["K", "C", "J", "T"].indexOf(calType) < 0) calType = "";
  if ($("#calroot")) calPatch(); else calBuild();
}
document.addEventListener("click", function (e) {
  if (!$("#calroot")) return;
  var t = e.target.closest ? e.target.closest("[data-caltype],[data-calweek],[data-calday]") : null; if (!t || t.disabled) return;
  e.preventDefault();
  if (t.dataset.caltype != null) { calType = t.dataset.caltype; calDir = 0; calPatch(); }
  else if (t.dataset.calweek != null) {
    var nw = t.dataset.calweek === "0" ? 0 : calWeek + (+t.dataset.calweek);
    calDir = nw > calWeek ? 1 : nw < calWeek ? -1 : 0; calWeek = nw; calDay = ""; calPatch();
  } else { calDay = calDay === t.dataset.calday ? "" : t.dataset.calday; calDir = 0; calPatch(); }
});
/* Admin : ajouter / retirer un titre du calendrier */
var calxHits = {}, calxTimer = 0, calxSeq = 0, CALX_LG = { ko: "Corée", ja: "Japon", zh: "Chine", cn: "Chine", th: "Thaïlande" };
function calxSearch(q) {
  var seq = ++calxSeq;
  reqFetch(q, "fr-FR").then(function (r) {
    if (seq !== calxSeq) return;
    calxHits = {};
    var opts = (r.results || []).filter(reqKeep).slice(0, 10).map(function (x) {
      var mv = x.media_type === "movie", d = (mv ? x.release_date : x.first_air_date) || "", lg = x.original_language || "";
      var h = { sid: String(x.id), media: x.media_type, name: String((mv ? x.title : x.name) || "").trim(), year: d.slice(0, 4), date: d, poster: x.poster_path ? "https://image.tmdb.org/t/p/w185" + x.poster_path : "", dt: { ko: "K", ja: "J", zh: "C", cn: "C", th: "T" }[lg] || "" };
      var lab = h.name + (h.year ? " (" + h.year + ")" : "") + " · " + (mv ? "Film" : "Série") + (CALX_LG[lg] ? " · " + CALX_LG[lg] : "");
      calxHits[lab] = h; return '<option value="' + esc(lab) + '"></option>';
    }).join("");
    var dl = $("#calxl"); if (dl) dl.innerHTML = opts;
  }).catch(function (err) { if (seq === calxSeq) toast(String((err && err.message) || "Recherche TMDB impossible")); });
}
document.addEventListener("input", function (e) {
  if (!ADMIN || !e.target || e.target.id !== "calxt") return;
  var v = e.target.value.trim(), h = calxHits[v];
  if (h) { if (h.date) $("#calxd").value = h.date; return; }
  clearTimeout(calxTimer);
  if (v.length >= 2) calxTimer = setTimeout(function () { calxSearch(v); }, 300);
});
document.addEventListener("click", function (e) {
  if (!ADMIN || !$("#calroot")) return;
  var d = e.target.closest ? e.target.closest("[data-calxdel]") : null;
  if (d) {
    e.preventDefault(); e.stopPropagation();
    var id = d.dataset.calxdel;
    CALX = { items: calxItems().filter(function (x) { return x.id !== id; }), at: Date.now() }; calxSave(); markDirty(); calPatch();
    toast(autoSyncOn() ? "Retiré du calendrier." : "Retiré. Clique sur « Publier » pour que tout le monde le voie."); return;
  }
  var b = e.target.closest ? e.target.closest("[data-calx]") : null; if (!b) return;
  e.preventDefault();
  var f = $("#calxform");
  if (b.dataset.calx === "toggle") {
    f.hidden = !f.hidden;
    if (!f.hidden) {
      if (!$("#calxd").value) $("#calxd").value = calDay || isoDate(new Date());
      $("#calxt").focus();
    }
    return;
  }
  var val = $("#calxt").value.trim(), date = $("#calxd").value, hit = calxHits[val];
  if (!hit) db.forEach(function (s) { if (!hit && String(s.name).toLowerCase() === val.toLowerCase()) hit = { sid: String(s.id), media: isMovie(s) ? "movie" : "tv", name: s.name, year: s.year || "", poster: "", dt: "" }; });
  if (!hit) { toast("Choisis un titre dans la liste de recherche TMDB."); return; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { toast("Choisis une date."); return; }
  var its = calxItems().filter(function (x) { return !(x.sid === hit.sid && x.date === date); });
  its.push({ id: hit.sid + "_" + date + "_" + Date.now().toString(36), sid: hit.sid, date: date, label: $("#calxn").value.trim().slice(0, 60), media: hit.media, name: hit.name, poster: hit.poster || "", year: hit.year || "", dt: hit.dt || "" });
  CALX = { items: its, at: Date.now() }; calxSave(); markDirty();
  $("#calxt").value = ""; $("#calxn").value = "";
  var dt = new Date(date + "T12:00:00"), now = new Date();
  calWeek = Math.round((new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() - ((dt.getDay() + 6) % 7)) - new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7))) / 604800000);
  calDay = ""; calDir = 0; calPatch();
  toast(autoSyncOn() ? "Ajouté au calendrier." : "Ajouté. Clique sur « Publier » pour que tout le monde le voie.");
}, true);
/* glisser à gauche / à droite pour changer de semaine (mobile) */
var calTX = null, calTY = 0;
document.addEventListener("touchstart", function (e) {
  if (!$("#calroot") || !e.target.closest || !e.target.closest("#calbody, #calstrip")) { calTX = null; return; }
  calTX = e.touches[0].clientX; calTY = e.touches[0].clientY;
}, { passive: true });
document.addEventListener("touchend", function (e) {
  if (calTX == null) return;
  var t = e.changedTouches[0], dx = t.clientX - calTX, dy = t.clientY - calTY; calTX = null;
  if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) { calDir = dx < 0 ? 1 : -1; calWeek += calDir; calDay = ""; calPatch(); }
}, { passive: true });

/* ===== Demandes en cours : liste tenue à la main par l'admin, publiée dans catalog.json (pas de base de données) ===== */
var REQKEY = "noir.reqs", REQS = readJSON(REQKEY, null) || { items: [], at: 0 };
if (!Array.isArray(REQS.items)) REQS = { items: [], at: 0 };
/* Photos de profil proposées à tout le monde (ajoutées par le Head admin, publiées dans catalog.json : avatars) */
var AVKEY = "noir.avatars", AVT = readJSON(AVKEY, null) || { items: [], at: 0 };
if (!Array.isArray(AVT.items)) AVT = { items: [], at: 0 };
function avSave() { try { localStorage.setItem(AVKEY, JSON.stringify(AVT)); } catch (e) {} }
function avatarItems() { return AVT.items.filter(function (x) { return x && /^\w+$/.test(String(x.id)) && /^https:\/\//.test(String(x.src)); }); }
function avRefresh() { try { if (window.PF && PF.refresh) PF.refresh(); } catch (e) {} }
function adoptAvatars(data) {
  if (!data || Array.isArray(data) || !data.avatars || !Array.isArray(data.avatars.items)) return;
  var r = data.avatars;
  if (!ADMIN || (+r.at || 0) >= (+AVT.at || 0)) { AVT = { items: r.items, at: +r.at || 0 }; avSave(); avRefresh(); }
}
/* ===== Profil du fondateur : carte ouverte depuis le pied de page, modifiable par le Head admin, publiée dans catalog.json (founder) ===== */
var FNDKEY = "noir.founder", FND_DEF = { name: "Meyriuu", discord: "meyriuu.", photo: "", since: "", at: 0 };
var FND_PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{20,90000}$/;
function fndClean(r) {
  r = r && typeof r === "object" ? r : {};
  return { name: String(r.name || FND_DEF.name).replace(/\s+/g, " ").trim().slice(0, 30) || FND_DEF.name, discord: String(r.discord == null ? FND_DEF.discord : r.discord).trim().slice(0, 40),
    photo: FND_PHOTO.test(String(r.photo || "")) ? String(r.photo) : "", since: String(r.since || "").trim().slice(0, 24), at: +r.at || 0 };
}
var FND = fndClean(readJSON(FNDKEY, null));
function fndSave() { try { localStorage.setItem(FNDKEY, JSON.stringify(FND)); } catch (e) {} }
function adoptFounder(data) {
  if (!data || Array.isArray(data) || !data.founder || typeof data.founder !== "object") return;
  var r = fndClean(data.founder);
  if (!ADMIN || r.at >= (+FND.at || 0)) { FND = r; fndSave(); fndPaint(); }
}
function fndPaint() { var b = $("#devbtn"); if (b) b.textContent = FND.name; }
function fndCard(edit) {
  var f = FND, av = f.photo ? '<img src="' + f.photo + '" alt="">' : '<span class="fdl">' + esc(f.name.charAt(0).toUpperCase()) + '</span>';
  var body;
  if (edit) {
    body = '<div class="fdform"><label class="f"><span>Nom</span><input type="text" id="fdname" maxlength="30" value="' + esc(f.name) + '" autocomplete="off"></label>' +
      '<label class="f"><span>Discord</span><input type="text" id="fddisc" maxlength="40" value="' + esc(f.discord) + '" autocomplete="off" placeholder="ex. pseudo"></label>' +
      '<label class="f"><span>Depuis (facultatif)</span><input type="text" id="fdsince" maxlength="24" value="' + esc(f.since) + '" autocomplete="off" placeholder="ex. SEPT 2026"></label>' +
      '<div class="row"><label class="btn small ghost pffile">Changer la photo<input type="file" id="fdphoto" accept="image/*" hidden></label>' + (f.photo ? '<button type="button" class="btn small ghost" data-fdnophoto>Retirer la photo</button>' : '') + '</div>' +
      '<div class="row"><button type="button" class="btn small" data-fdsave>Enregistrer</button><button type="button" class="btn small ghost" data-fdcancel>Annuler</button></div></div>';
  } else {
    body = '<div class="fdinfo"><h2 class="fdname">' + esc(f.name) + '</h2><p class="fdrole">Développeur et fondateur</p>' + (f.since ? '<p class="fdsince">EST. ' + esc(f.since) + '</p>' : '') + '</div>' +
      '<div class="fdfoot">' + (f.discord ? '<span>Discord</span><b>' + esc(f.discord) + '</b><button type="button" class="btn small ghost" data-copy="' + esc(f.discord) + '">Copier</button>' : '') + (isHead() ? '<button type="button" class="btn small ghost" data-fdedit>Modifier</button>' : '') + '</div>';
  }
  return '<div class="fdcard' + (edit ? " editing" : "") + '"><button type="button" class="fdx" data-fdclose aria-label="Fermer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button><div class="fdband"></div>' +
    '<div class="fdav"><div class="fdframe"><div class="fdin">' + av + '</div></div></div>' + body + '</div>';
}
var fdPhotoDraft = null;   /* photo choisie pendant la modification (pas encore enregistrée) : null = inchangée, "" = retirée */
function fndShow(edit) { var b = $("#fdbody"); if (b) b.innerHTML = fndCard(!!edit); }
function fndOpen() {
  var d = $("#founder"); if (!d) return;
  fdPhotoDraft = null; fndShow(false);
  if (d.showModal && !d.open) d.showModal(); else d.setAttribute("open", "");
}
document.addEventListener("click", function (e) {
  var t = e.target; if (!t || !t.closest) return;
  if (t.closest("#devbtn")) { e.preventDefault(); fndOpen(); return; }
  var d = $("#founder"); if (!d) return;
  if (t === d || t.closest("[data-fdclose]")) { if (d.close) d.close(); else d.removeAttribute("open"); return; }
  if (!isHead()) return;
  if (t.closest("[data-fdedit]")) { fdPhotoDraft = null; fndShow(true); return; }
  if (t.closest("[data-fdcancel]")) { fdPhotoDraft = null; fndShow(false); return; }
  if (t.closest("[data-fdnophoto]")) { fdPhotoDraft = ""; var im = d.querySelector(".fdin"); if (im) im.innerHTML = '<span class="fdl">' + esc(($("#fdname").value || FND.name).charAt(0).toUpperCase()) + '</span>'; return; }
  if (t.closest("[data-fdsave]")) {
    var nm = ($("#fdname").value || "").trim();
    if (!nm) { toast("Le nom ne peut pas être vide"); return; }
    FND = fndClean({ name: nm, discord: $("#fddisc").value, since: $("#fdsince").value, photo: fdPhotoDraft === null ? FND.photo : fdPhotoDraft, at: Date.now() });
    fndSave(); fndPaint(); markDirty(); fdPhotoDraft = null; fndShow(false);
    toast("Profil enregistré" + (autoSyncOn() ? "" : ". Clique sur « Publier » pour l'appliquer.")); return;
  }
});
document.addEventListener("change", function (e) {
  var t = e.target; if (!t || t.id !== "fdphoto" || !isHead()) return;
  var f = t.files && t.files[0]; t.value = ""; if (!f) return;
  cropToJpeg(f, 256, .86).then(function (data) {
    if (!FND_PHOTO.test(data)) throw new Error("Photo trop lourde");
    fdPhotoDraft = data; var d = $("#founder .fdin"); if (d) d.innerHTML = '<img src="' + data + '" alt="">';
  }).catch(function (er) { toast(er && er.message ? er.message : "Impossible de lire cette image"); });
});
/* image de la galerie -> carré rogné, JPEG léger */
function cropToJpeg(file, size, q) {
  return new Promise(function (res, rej) {
    if (!file || !/^image\//.test(file.type || "")) { rej(new Error("Choisis une image (JPG, PNG, WebP…)")); return; }
    if (file.size > 15 * 1048576) { rej(new Error("Image trop lourde (15 Mo maximum)")); return; }
    var rd = new FileReader();
    rd.onerror = function () { rej(new Error("Lecture de l'image impossible")); };
    rd.onload = function () {
      var im = new Image();
      im.onerror = function () { rej(new Error("Ce fichier n'est pas une image valide")); };
      im.onload = function () {
        var s = Math.min(im.width, im.height), c = document.createElement("canvas");
        c.width = c.height = size;
        var g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, size, size);
        g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, size, size);
        res(c.toDataURL("image/jpeg", q || .85));
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  });
}
function reqSave() { try { localStorage.setItem(REQKEY, JSON.stringify(REQS)); } catch (e) {} }
function adoptReqs(data) {
  if (!data || Array.isArray(data) || !data.requests || !Array.isArray(data.requests.items)) return;
  var r = data.requests;
  if (!ADMIN || (+r.at || 0) >= (+REQS.at || 0)) { REQS = { items: r.items, at: +r.at || 0 }; reqSave(); }
}
function reqFind(title) { var t = String(title).trim().toLowerCase(); return db.filter(function (s) { return (!s.bl || blOpen()) && String(s.name).trim().toLowerCase() === t; })[0]; }
/* Type de demande : streaming, téléchargement ou les deux (vide = pas encore précisé) */
var RQKIND = { stream: "Streaming", dl: "Téléchargement", both: "Les deux" }, rqTab = "wait", rqKindF = "";
var RQCLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>';
/* Une demande passe toute seule en « Ajouté » dès que son titre est au catalogue (même identifiant TMDB, sinon même nom, dans le même espace) */
function reqAuto(x) {
  if (!x || x.status === "done") return null;
  var f = x.tmdb ? byId(x.media === "movie" ? "m" + x.tmdb : String(x.tmdb)) : null;
  if (!f) f = reqFind(x.title);
  return f && !!f.bl === !!x.bl ? f : null;
}
function reqIsDone(x) { return x.status === "done" || !!reqAuto(x); }
function reqKind(x) { return x && RQKIND[x.kind] ? x.kind : ""; }
function reqMatch(x, k) { var q = reqKind(x); return !k || q === k || q === "both"; }
function rqTags(x) {
  var q = reqKind(x);
  if (!q) return ADMIN ? '<span class="rqtag none">À préciser</span>' : "";
  return (q !== "dl" ? '<span class="rqtag">' + PLAYICON + 'Streaming</span>' : "") + (q !== "stream" ? '<span class="rqtag d">' + DLICON + 'Téléchargement</span>' : "");
}
function rqCard(x, i, max) {
  var done = reqIsDone(x), f = done ? (byId(x.sid) || reqAuto(x) || reqFind(x.title)) : null, v = +x.votes || 0, q = reqKind(x), id = esc(x.id);
  var meta = [x.media === "movie" ? "Film" : x.media === "tv" ? "Série" : "", x.year].filter(Boolean).join("  ·  ");
  var want = "/demande/" + encodeURIComponent(x.title) + (q === "stream" || q === "dl" ? "/" + q : "");
  var extra = done ? '<em class="ok">Ajouté au catalogue</em>' : '<em>' + (v > 0 ? v + (v > 1 ? " demandes" : " demande") : "En attente") + '</em>';
  var h = '<div class="mlc" style="--i:' + Math.min(i, 14) + '"><div class="poster">' + (done && f ? '<a class="mlhit" href="/serie/' + esc(f.id) + '" aria-label="' + esc(x.title) + '"></a>' : "") +
    (x.poster ? '<img loading="lazy" src="' + esc(IMG + "w342" + x.poster) + '" alt="">' : '<div class="ph">' + esc(String(x.title || "?").trim().charAt(0).toUpperCase()) + '</div>') +
    '<span class="rqtags">' + rqTags(x) + '</span>' +
    (done ? '<span class="rqmark">' + nsvg("checks") + '</span>' : (max > 0 && v > 0 ? '<span class="mlbar"><i style="--p:' + Math.max(.06, v / max).toFixed(3) + '"></i></span>' : "")) + '</div>' +
    '<div class="mlmeta"><b>' + esc(x.title) + '</b><span>' + esc(meta || (x.en ? "EN : " + x.en : " ")) + '</span>' + extra + '</div>';
  h += '<div class="rqbtns">' + (done ? (f ? '<a class="btn small" href="/serie/' + esc(f.id) + '">Voir</a>' : "") : '<a class="btn small ghost" href="' + want + '">Je le veux aussi</a>') + '</div>';
  if (ADMIN) {
    h += '<div class="rqadm"><div class="rqseg" role="group" aria-label="Type de demande">' + [["stream", "Stream"], ["dl", "DL"], ["both", "Les deux"]].map(function (k) {
      return '<button type="button" title="' + RQKIND[k[0]] + '" data-rq="kind" data-k="' + k[0] + '" data-i="' + id + '" aria-pressed="' + (q === k[0]) + '">' + k[1] + '</button>';
    }).join("") + '</div><div class="rqrow2">' +
      '<button type="button" class="btn small ghost" data-rq="plus" data-i="' + id + '">+1</button>' +
      '<button type="button" class="btn small ghost" data-rq="toggle" data-i="' + id + '">' + (done ? "En attente" : "Ajouté") + '</button>' +
      '<button type="button" class="btn small danger" data-rq="del" data-i="' + id + '" aria-label="Supprimer">&times;</button></div></div>';
  }
  return h + '</div>';
}
function rqEmpty() {
  var T = rqKindF ? ["Aucune demande de ce type", "Change de filtre pour voir les autres demandes."] :
    rqTab === "done" ? ["Rien d'ajouté pour l'instant", "Les titres demandés puis ajoutés au catalogue apparaîtront ici."] :
    ["Aucune demande en attente", "Il manque un drama ou un film ? Fais une demande, en streaming ou en téléchargement."];
  return '<div class="mlempty">' + RQCLOCK.replace("<svg ", '<svg class="mlei" ') + '<h3>' + T[0] + '</h3><p>' + T[1] + '</p><a class="btn" href="/demande">Faire une demande</a></div>';
}
function rqPaint(swap) {
  var body = $("#rqbody"); if (!body) return;
  var it = REQS.items.filter(function (x) { return !!x.bl === BLMODE; }), wait = it.filter(function (x) { return !reqIsDone(x); }).sort(function (a, b) { return (+b.votes || 0) - (+a.votes || 0); }), done = it.filter(reqIsDone).reverse();
  var arr = (rqTab === "done" ? done : wait).filter(function (x) { return reqMatch(x, rqKindF); });
  var max = wait.reduce(function (m, x) { return Math.max(m, +x.votes || 0); }, 0);
  body.className = swap ? "mlswap" : "";
  if (swap) { void body.offsetWidth; body.className = "mlswap"; }
  body.innerHTML = arr.length ? '<div class="mlgrid' + (swap ? "" : " still") + '">' + arr.map(function (x, i) { return rqCard(x, i, max); }).join("") + '</div>' : rqEmpty();
  var box = $("#rqtabs"); box.dataset.i = rqTab === "done" ? 1 : 0;
  [["wait", wait.length], ["done", done.length]].forEach(function (p) {
    var b = box.querySelector('[data-rqtab="' + p[0] + '"]'), on = p[0] === rqTab;
    b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.querySelector("b").textContent = p[1];
  });
  document.querySelectorAll("[data-rqf]").forEach(function (b) { b.classList.toggle("on", b.dataset.rqf === rqKindF); });
  var sum = $("#rqsum"); if (sum) sum.textContent = arr.length + (arr.length > 1 ? " titres" : " titre");
}
function viewRequests() {
  if ($("#rqroot")) { rqPaint(false); return; }
  var tabs = [["wait", RQCLOCK, "En attente"], ["done", nsvg("checks"), "Ajoutés"]].map(function (t) {
    return '<button type="button" class="mlt" role="tab" aria-selected="false" data-rqtab="' + t[0] + '">' + t[1] + '<b>0</b><span class="l">' + t[2] + '</span></button>';
  }).join("");
  var filt = [["", "Tout"], ["stream", "Streaming"], ["dl", "Téléchargement"]].map(function (x) { return '<button type="button" data-rqf="' + x[0] + '">' + x[1] + '</button>'; }).join("");
  $("#app").innerHTML = '<div id="rqroot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle"><svg class="mllogo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"/><path d="M12 8v8M8 12h8"/><path class="sp" style="transform-origin:19px 4px" d="m19 1.6.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4L17 3.6l1.4-.6z"/></svg>' +
    '<div><h1>Demandes' + (BLMODE ? " BL" : "") + '</h1><p class="note">Streaming ou téléchargement : plus un titre est demandé, plus il passe vite</p></div></div>' +
    '<div class="mltabs two" id="rqtabs" data-i="0" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div class="wrap">' +
    (ADMIN ? '<div class="rqaddwrap"><div class="rqadd"><div class="rqsearch"><input type="text" id="rq-t" placeholder="Chercher sur TMDB (ou écrire un titre)" maxlength="120" autocomplete="off" aria-label="Titre demandé"><div class="sugg tsug" id="rq-sugg" hidden></div></div>' +
      '<select id="rq-k" aria-label="Type de demande"><option value="stream">Streaming</option><option value="dl">Téléchargement</option><option value="both">Les deux</option></select>' +
      '<input type="number" id="rq-n" min="1" value="1" aria-label="Nombre de demandes"><button type="button" class="btn small" data-rq="add">Ajouter</button></div></div>' : "") +
    '<div class="mltools"><div class="mlsort" role="group" aria-label="Filtrer par type">' + filt + '</div><span class="mlsum" id="rqsum"></span></div>' +
    '<div id="rqbody"></div>' +
    '<div class="row" style="padding:28px 0 72px"><a class="btn" href="/demande">Faire une demande</a><a class="btn ghost" href="/">Retour</a></div></div></div>';
  rqPaint(false);
}
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-rqtab],[data-rqf]") : null; if (!b || !$("#rqroot")) return;
  if (b.dataset.rqtab != null) { if (b.dataset.rqtab === rqTab) return; rqTab = b.dataset.rqtab; } else { if (b.dataset.rqf === rqKindF) return; rqKindF = b.dataset.rqf; }
  rqPaint(true);
});
var rqSel = null, rqPicks = [], rqSeq = 0, rqTimer = 0;
document.addEventListener("input", function (e) {
  if (e.target.id !== "rq-t") return;
  rqSel = null; clearTimeout(rqTimer);
  var q = e.target.value.trim(), box = $("#rq-sugg");
  if (q.length < 2) { box.hidden = true; return; }
  rqTimer = setTimeout(function () {
    var my = ++rqSeq; box.innerHTML = '<p class="sgn">Recherche sur TMDB…</p>'; box.hidden = false;
    reqSearch(q).then(function (items) {
      if (my !== rqSeq) return;
      rqPicks = items;
      box.innerHTML = items.length ? items.map(function (x, i) {
        var sub = [x.media === "movie" ? "Film" : "Série", x.origin, x.year, x.en ? "EN : " + x.en : ""].filter(Boolean).join(" · ");
        return '<button type="button" class="sg" role="option" data-rqpick="' + i + '"><span class="sgp">' + (x.poster ? '<img src="' + esc(IMG + "w92" + x.poster) + '" alt="">' : "") + '</span><span class="sgt"><b>' + esc(x.title) + '</b><small>' + esc(sub) + '</small></span></button>';
      }).join("") : '<p class="sgn">Rien trouvé sur TMDB. Tu peux quand même ajouter le titre tel quel.</p>';
    }).catch(function () { if (my === rqSeq) box.innerHTML = '<p class="sgn err">Recherche TMDB indisponible.</p>'; });
  }, 300);
});
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-rqpick]"); if (!b) return;
  var x = rqPicks[+b.dataset.rqpick]; if (!x) return;
  rqSel = x; $("#rq-t").value = x.title; $("#rq-sugg").hidden = true;
});
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-rq]"); if (!b || !ADMIN) return;
  var k = b.dataset.rq, id = b.dataset.i, x = REQS.items.filter(function (r) { return r.id === id; })[0];
  if (k === "add") {
    var t = ($("#rq-t").value || "").trim(); if (!t) { toast("Écris un titre."); return; }
    var pk = rqSel && rqSel.title === t ? rqSel : null;
    var same = REQS.items.filter(function (r) { return !!r.bl === BLMODE && (pk && r.tmdb ? String(r.tmdb) === String(pk.id) && r.media === pk.media : r.title.toLowerCase() === t.toLowerCase()); })[0], n = Math.max(1, +$("#rq-n").value || 1);
    var nk = ($("#rq-k") || {}).value || "stream";
    if (same) { same.votes = (+same.votes || 0) + n; same.kind = reqKind(same) && reqKind(same) !== nk ? "both" : nk; }
    else REQS.items.push({ id: "r" + Date.now().toString(36), title: t, status: "wait", bl: BLMODE, kind: nk, votes: n, tmdb: pk ? pk.id : "", media: pk ? pk.media : "", year: pk ? pk.year : "", poster: pk ? pk.poster : "", origin: pk ? pk.origin : "", en: pk ? pk.en : "" });
    rqSel = null; rqPicks = []; $("#rq-t").value = ""; $("#rq-n").value = 1;
  } else if (!x) return;
  else if (k === "kind") x.kind = RQKIND[b.dataset.k] ? b.dataset.k : "";
  else if (k === "plus") x.votes = (+x.votes || 0) + 1;
  else if (k === "toggle") { x.status = x.status === "done" ? "wait" : "done"; var f = reqFind(x.title); if (f) x.sid = f.id; }
  else if (k === "del") REQS.items = REQS.items.filter(function (r) { return r.id !== id; });
  REQS.at = Date.now(); reqSave(); viewRequests(); toast(autoSyncOn() ? "Enregistré." : "Enregistré. Clique sur « Publier » pour que tout le monde le voie."); markDirty();
});

/* ===== Statut des serveurs hébergeurs : liste automatique d'après le catalogue + serveurs ajoutés / masqués par l'admin, publié dans catalog.json ===== */
var STATKEY = "noir.hosts", STAT = readJSON(STATKEY, null) || { items: [], log: [], extra: [], hidden: [], at: 0 };
["items", "log", "extra", "hidden"].forEach(function (k) { if (!Array.isArray(STAT[k])) STAT[k] = []; });
function statSave() { try { localStorage.setItem(STATKEY, JSON.stringify(STAT)); } catch (e) {} }
var STSTATES = { up: "Opérationnel", slow: "Ralenti", down: "En panne", maint: "Maintenance" };
var STSHORT = { up: "OK", slow: "Lent", down: "Panne", maint: "Maint." };
var STKIND = { stream: "Streaming", dl: "Téléchargement", both: "Streaming et téléchargement" };
var STNAMES = { uqload: "Uqload", vidara: "Vidara", playmate: "Playmate", "1fichier": "1fichier", gofile: "Gofile" };
var stTab = "now";
function stSlug(n) { return String(n || "").toLowerCase().replace(/[^a-z0-9]+/g, ""); }
function stNice(n) { var k = stSlug(n); if (STNAMES[k]) return STNAMES[k]; n = String(n || "").trim().toLowerCase(); return n.charAt(0).toUpperCase() + n.slice(1); }
/* tous les hébergeurs utilisés dans le catalogue : liens de streaming et de téléchargement des fiches, saisons et épisodes */
function stDetect() {
  var found = {};
  function add(list, kind) {
    (list || []).forEach(function (x) {
      if (!x) return;
      var raw = x.url ? hostName(x.url) : String(x.name || "").replace(/ \d+$/, ""), id = stSlug(raw);
      if (!id || id === "source") return;
      var f = found[id] || (found[id] = { id: id, name: stNice(raw), stream: false, dl: false }); f[kind] = true;
    });
  }
  (db || []).forEach(function (s) {
    add(s.sources, "stream"); add(s.downloads, "dl");
    (s.seasons || []).forEach(function (se) { add(se.downloads, "dl"); (se.episodes || []).forEach(function (ep) { add(ep.sources, "stream"); add(ep.downloads, "dl"); }); });
  });
  return found;
}
function stAll() {
  var f = stDetect(), out = {};
  Object.keys(f).forEach(function (id) { var x = f[id]; out[id] = { id: id, name: x.name, kind: x.stream && x.dl ? "both" : x.dl ? "dl" : "stream", auto: true }; });
  STAT.extra.forEach(function (x) { if (x && x.id) out[x.id] = { id: x.id, name: x.name || stNice(x.id), kind: STKIND[x.kind] ? x.kind : "stream", auto: false }; });
  var order = { stream: 0, dl: 1, both: 2 };
  return Object.keys(out).map(function (k) { return out[k]; }).sort(function (a, b) { return order[a.kind] - order[b.kind] || a.name.localeCompare(b.name); });
}
function stList() { return stAll().filter(function (h) { return STAT.hidden.indexOf(h.id) < 0; }); }
function adoptStat(data) {
  var r = data && !Array.isArray(data) ? data.hosts : null;
  if (!r || !Array.isArray(r.items)) return;
  if (!ADMIN || (+r.at || 0) >= (+STAT.at || 0)) {
    STAT = { items: r.items, log: Array.isArray(r.log) ? r.log.slice(0, 40) : [], extra: Array.isArray(r.extra) ? r.extra.slice(0, 60) : [], hidden: Array.isArray(r.hidden) ? r.hidden.slice(0, 100) : [], at: +r.at || 0 };
    statSave();
    if ($("#strot")) stPaint(false);
    var pl = $("#player"); if (pl && pl.open && cur.sources && cur.sources.length) paintStatusWarn();
  }
}
function stState(h) { var x = STAT.items.filter(function (i) { return i.id === h.id; })[0] || {}; return { state: STSTATES[x.state] ? x.state : "up", note: String(x.note || ""), at: +x.at || 0 }; }
function stAgo(t) {
  if (!t) return "";
  var m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "à l'instant";
  if (m < 60) return "il y a " + m + " min";
  var h = Math.round(m / 60); if (h < 24) return "il y a " + h + " h";
  var d = Math.round(h / 24); return "il y a " + d + (d > 1 ? " jours" : " jour");
}
function stDate(t) { return new Date(t).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); }
function stIcon(kind) { return kind === "stream" ? PLAYICON : DLICON; }
function stCard(h, i) {
  var x = stState(h), id = esc(h.id);
  var c = '<div class="stc s-' + x.state + '" style="--i:' + Math.min(i, 14) + '"><div class="sttop"><span class="stdot" aria-hidden="true"></span><b>' + esc(h.name) + '</b><span class="stpill">' + STSTATES[x.state] + '</span>' +
    (ADMIN ? '<button type="button" class="stx" data-st="del" data-id="' + id + '" title="' + (h.auto ? "Masquer ce serveur" : "Supprimer ce serveur") + '" aria-label="' + (h.auto ? "Masquer " : "Supprimer ") + esc(h.name) + '">&times;</button>' : "") + '</div>' +
    '<div class="stkind">' + stIcon(h.kind) + esc(STKIND[h.kind]) + '</div>' +
    '<p class="stnote">' + (x.note ? esc(x.note) : (x.state === "up" ? "Aucun problème signalé." : "Aucun détail pour l'instant.")) + '</p>' +
    '<div class="stfoot"><span>' + (x.at ? "Mis à jour " + stAgo(x.at) : "Pas de mise à jour récente") + '</span></div>';
  if (ADMIN) {
    c += '<div class="rqadm"><div class="rqseg" role="group" aria-label="État de ' + esc(h.name) + '">' + Object.keys(STSTATES).map(function (k) {
      return '<button type="button" title="' + STSTATES[k] + '" data-st="set" data-id="' + id + '" data-s="' + k + '" aria-pressed="' + (x.state === k) + '">' + STSHORT[k] + '</button>';
    }).join("") + '</div><input type="text" class="stinp" data-stnote="' + id + '" maxlength="140" placeholder="Petit message (facultatif)" value="' + esc(x.note) + '" aria-label="Message pour ' + esc(h.name) + '"></div>';
  }
  return c + '</div>';
}
function stBanner(list) {
  var bad = list.filter(function (h) { return stState(h).state !== "up"; }), worst = "up";
  bad.forEach(function (h) { var s = stState(h).state; if (s === "down" || (s === "slow" && worst !== "down") || (s === "maint" && worst === "up")) worst = s; });
  var t = !list.length ? "Aucun serveur dans la liste" : !bad.length ? "Tous les serveurs fonctionnent" : bad.length === 1 ? "1 serveur a un souci" : bad.length + " serveurs ont un souci";
  var sub = !bad.length ? "Si un lien ne marche pas, essaie un autre hébergeur ou signale-le." : "Pas de panique : essaie un autre serveur en attendant le retour à la normale.";
  var last = STAT.at ? "Dernière mise à jour " + stAgo(STAT.at) : "";
  return '<div class="stban s-' + worst + '"><span class="stdot big" aria-hidden="true"></span><div><b>' + t + '</b><small>' + sub + '</small></div><span class="stlast">' + last + '</span></div>';
}
function stLogHTML() {
  var L = STAT.log || [];
  if (!L.length) return '<div class="mlempty">' + RQCLOCK.replace("<svg ", '<svg class="mlei" ') + '<h3>Aucun incident noté</h3><p>Les pannes et les retours à la normale des hébergeurs apparaîtront ici.</p></div>';
  return '<ol class="stlog">' + L.map(function (e, i) {
    var st = STSTATES[e.state] ? e.state : "up";
    return '<li class="s-' + st + '" style="--i:' + Math.min(i, 14) + '"><time>' + esc(stDate(e.t)) + '</time><span class="stdot" aria-hidden="true"></span><div><b>' + esc(e.name || "") + '</b><span class="stpill">' + STSTATES[st] + '</span>' + (e.note ? '<p>' + esc(e.note) + '</p>' : "") + '</div></li>';
  }).join("") + '</ol>' + (ADMIN ? '<div class="row" style="padding:18px 0 0"><button type="button" class="btn small ghost danger" data-st="clearlog">Vider l\'historique</button></div>' : "");
}
function stPaint(swap) {
  var body = $("#stbody"); if (!body) return;
  var list = stList(), nbad = list.filter(function (h) { return stState(h).state !== "up"; }).length;
  body.className = swap ? "mlswap" : ""; if (swap) { void body.offsetWidth; body.className = "mlswap"; }
  if (stTab === "log") body.innerHTML = stLogHTML();
  else {
    var n = 0;
    body.innerHTML = stBanner(list) + ["stream", "dl", "both"].map(function (k) {
      var g = list.filter(function (h) { return h.kind === k; });
      return g.length ? '<h2 class="sth">' + stIcon(k) + STKIND[k] + '</h2><div class="stgrid">' + g.map(function (h) { return stCard(h, n++); }).join("") + '</div>' : "";
    }).join("");
  }
  var adm = $("#stadmin"); if (adm) {
    adm.hidden = stTab === "log";
    var masked = stAll().filter(function (h) { return STAT.hidden.indexOf(h.id) > -1; });
    $("#stmasked").innerHTML = masked.length ? '<span>Masqués :</span>' + masked.map(function (h) { return '<button type="button" class="stchip" data-st="restore" data-id="' + esc(h.id) + '" title="Réafficher">' + esc(h.name) + ' <i>+</i></button>'; }).join("") : "";
  }
  var box = $("#sttabs"); box.dataset.i = stTab === "log" ? 1 : 0;
  [["now", nbad || list.length], ["log", (STAT.log || []).length]].forEach(function (q) {
    var b = box.querySelector('[data-sttab="' + q[0] + '"]'), on = q[0] === stTab;
    b.classList.toggle("on", on); b.setAttribute("aria-selected", on ? "true" : "false"); b.querySelector("b").textContent = q[1];
  });
  box.querySelector('[data-sttab="now"] .l').textContent = nbad ? "Problèmes" : "Serveurs";
}
function viewStatus() {
  if ($("#strot")) { stPaint(false); return; }
  var PULSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M7 7h.01M7 17h.01"/><path d="M12 7h5M12 17h5"/></svg>';
  var tabs = [["now", PULSE, "Serveurs"], ["log", RQCLOCK, "Historique"]].map(function (t) {
    return '<button type="button" class="mlt" role="tab" aria-selected="false" data-sttab="' + t[0] + '">' + t[1] + '<b>0</b><span class="l">' + t[2] + '</span></button>';
  }).join("");
  $("#app").innerHTML = '<div id="strot"><div class="mlhero"><div class="wrap">' +
    '<div class="mltitle">' + PULSE.replace("<svg ", '<svg class="mllogo" ') + '<div><h1>Statut des serveurs</h1><p class="note">L\'état de tous les hébergeurs du site, en streaming et en téléchargement</p></div></div>' +
    '<div class="mltabs two" id="sttabs" data-i="0" role="tablist"><span class="mlind"></span>' + tabs + '</div></div></div>' +
    '<div class="wrap">' +
    (ADMIN ? '<div id="stadmin"><div class="rqaddwrap"><div class="rqadd"><input type="text" id="st-n" maxlength="30" placeholder="Ajouter un serveur (ex. Mixdrop)" autocomplete="off" aria-label="Nom du serveur"><select id="st-k" aria-label="Type de serveur"><option value="stream">Streaming</option><option value="dl">Téléchargement</option><option value="both">Les deux</option></select><button type="button" class="btn small" data-st="add">Ajouter</button></div></div><div class="stmasked" id="stmasked"></div></div>' : "") +
    '<div id="stbody" style="padding-top:26px"></div>' +
    '<div class="row" style="padding:28px 0 72px"><a class="btn ghost" href="/">Retour</a></div></div></div>';
  stPaint(false);
}
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-sttab]") : null; if (!b || !$("#strot")) return;
  if (b.dataset.sttab === stTab) return;
  stTab = b.dataset.sttab; stPaint(true);
});
function stDone(msg) { STAT.at = Date.now(); statSave(); markDirty(); stPaint(false); toast(msg + (autoSyncOn() ? "" : " Clique sur « Publier » pour que tout le monde le voie.")); }
function stCommit(h, state, note) {
  var x = STAT.items.filter(function (i) { return i.id === h.id; })[0];
  if (!x) { x = { id: h.id }; STAT.items.push(x); }
  var before = { state: STSTATES[x.state] ? x.state : "up", note: x.note || "" };
  if (before.state === state && before.note === note) return false;
  x.state = state; x.note = note; x.at = Date.now();
  STAT.log.unshift({ t: x.at, id: h.id, name: h.name, state: state, note: note });
  STAT.log = STAT.log.slice(0, 40);
  STAT.at = x.at; statSave(); markDirty();
  return true;
}
function stAdd() {
  var inp = $("#st-n"), name = ((inp && inp.value) || "").trim().slice(0, 30), id = stSlug(name);
  if (!id) { toast("Écris le nom du serveur."); return; }
  var kind = ($("#st-k") || {}).value; if (!STKIND[kind]) kind = "stream";
  if (STAT.hidden.indexOf(id) > -1) { STAT.hidden = STAT.hidden.filter(function (z) { return z !== id; }); }
  else if (stList().some(function (h) { return h.id === id; })) { toast("Ce serveur est déjà dans la liste."); return; }
  else STAT.extra.push({ id: id, name: name, kind: kind });
  if (inp) inp.value = "";
  stDone("Serveur ajouté.");
}
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-st]") : null; if (!b || !ADMIN || !$("#strot")) return;
  var k = b.dataset.st;
  if (k === "clearlog") { if (!confirm("Vider tout l'historique ?")) return; STAT.log = []; stDone("Historique vidé."); return; }
  if (k === "add") { stAdd(); return; }
  var h = stAll().filter(function (z) { return z.id === b.dataset.id; })[0];
  if (k === "restore") { STAT.hidden = STAT.hidden.filter(function (z) { return z !== b.dataset.id; }); stDone("Serveur réaffiché."); return; }
  if (!h) return;
  if (k === "del") {
    if (h.auto) { if (STAT.hidden.indexOf(h.id) < 0) STAT.hidden.push(h.id); }
    STAT.extra = STAT.extra.filter(function (z) { return z.id !== h.id; });
    STAT.items = STAT.items.filter(function (z) { return z.id !== h.id; });
    stDone(h.auto ? "Serveur masqué." : "Serveur supprimé.");
    return;
  }
  if (k === "set" && STSTATES[b.dataset.s]) {
    var inp = document.querySelector('[data-stnote="' + h.id + '"]');
    if (stCommit(h, b.dataset.s, inp ? inp.value.trim().slice(0, 140) : stState(h).note)) stDone("Enregistré.");
  }
});
document.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.id === "st-n" && ADMIN) { e.preventDefault(); stAdd(); } });
document.addEventListener("change", function (e) {
  var t = e.target; if (!t.dataset || t.dataset.stnote == null || !ADMIN) return;
  var h = stAll().filter(function (z) { return z.id === t.dataset.stnote; })[0]; if (!h) return;
  if (stCommit(h, stState(h).state, t.value.trim().slice(0, 140))) stDone("Enregistré.");
});

/* ===== Routage ===== */
/* ===== Page acteur : ses titres du catalogue + fiche TMDB (photo, naissance…) via /api/person ===== */
var curActor = "", personCache = {};
function actorTitles(name) {
  var key = fold(name);
  return scoped().filter(function (s) { return (s.cast || []).some(function (c) { return c && fold(c.name) === key; }); })
    .sort(function (a, b) { return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0); });
}
function actorEntry(s, key) {
  return (s.cast || []).filter(function (c) { return c && fold(c.name) === key; })[0] || {};
}
function frDate(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ""); if (!m) return "";
  return new Date(+m[1], +m[2] - 1, +m[3], 12).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}
function ageOf(birth, until) {
  var b = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birth || ""); if (!b) return null;
  var u = /^(\d{4})-(\d{2})-(\d{2})$/.exec(until || ""), y, mo, d, now = new Date();
  if (u) { y = +u[1]; mo = +u[2]; d = +u[3]; } else { y = now.getFullYear(); mo = now.getMonth() + 1; d = now.getDate(); }
  var age = y - +b[1]; if (mo < +b[2] || (mo === +b[2] && d < +b[3])) age--;
  return age >= 0 && age < 130 ? age : null;
}
function fillActor(p, key) {
  var box = $("#actinfo"); if (curActor !== key || !box) return;
  if (p.photo) $("#actphoto").innerHTML = '<img src="' + esc(IMG + "w342" + p.photo) + '" alt="' + esc(p.name || "") + '">';
  var nat = $("#actnative"); if (nat) nat.textContent = p.native || "";
  var rows = [], a1 = ageOf(p.birthday, p.deathday), fem = p.gender === 1;
  if (p.birthday) rows.push([fem ? "Née le" : "Né le", esc(frDate(p.birthday)) + (!p.deathday && a1 != null ? " · " + a1 + " ans" : "")]);
  if (p.deathday) rows.push([fem ? "Décédée le" : "Décédé le", esc(frDate(p.deathday)) + (a1 != null ? " · " + a1 + " ans" : "")]);
  if (p.place) rows.push(["Lieu", esc(p.place)]);
  if (p.department) rows.push(["Métier", esc(p.department === "Acting" ? (fem ? "Actrice" : "Acteur") : p.department)]);
  if (p.id) rows.push(["TMDB", '<a href="https://www.themoviedb.org/person/' + esc(p.id) + '" target="_blank" rel="noopener noreferrer">Voir le profil</a>']);
  var long = (p.bio || "").length > 330;
  box.innerHTML = (rows.length ? '<dl class="actfacts">' + rows.map(function (r) { return '<dt>' + r[0] + '</dt><dd>' + r[1] + '</dd>'; }).join("") + '</dl>' : "") +
    (p.bio ? '<p class="actbio' + (long ? " clamp" : "") + '" id="actbio">' + esc(p.bio) + '</p>' + (long ? '<button type="button" class="btn small ghost actmore" data-actmore>Lire la suite</button>' : "") : "");
}
/* Profil acteur : cache durable (14 jours, 60 acteurs max), requête partagée et préchargée dès qu'on survole ou touche le nom */
var PERSONTTL = 14 * 86400000, PERSONIDX = "noir.personIdx", PERSONMAX = 60, personWait = {}, personFail = {};
function personCached(key) {
  var hit = personCache[key];
  if (!hit) { try { var o = JSON.parse(localStorage.getItem("noir.person." + key) || "null"); if (o && o.p && o.p.id && Date.now() - o.t < PERSONTTL) hit = o.p; } catch (e) {} }
  if (hit && hit.id) { personCache[key] = hit; return hit; }
  return null;
}
function personStore(key, p) {
  try {
    var q = Object.assign({}, p); if (q.bio) q.bio = String(q.bio).slice(0, 2500);
    localStorage.setItem("noir.person." + key, JSON.stringify({ t: Date.now(), p: q }));
    var idx = readJSON(PERSONIDX, []); if (!Array.isArray(idx)) idx = [];
    idx = idx.filter(function (k) { return k !== key; }); idx.push(key);
    while (idx.length > PERSONMAX) localStorage.removeItem("noir.person." + idx.shift());
    localStorage.setItem(PERSONIDX, JSON.stringify(idx));
  } catch (e) {}
}
function personFetch(key, items) {
  var c = personCached(key); if (c) return Promise.resolve(c);
  if (personWait[key]) return personWait[key];
  var shown = actorEntry(items[0], key).name || "", pid = "";
  items.forEach(function (it) { var e = actorEntry(it, key); if (!pid && e && e.id) pid = e.id; });
  var titles = []; items.slice(0, 6).forEach(function (s) { titles.push(s.original_name || s.name); if (s.original_name && s.name) titles.push(s.name); });
  var pr = fetch("/api/person?name=" + encodeURIComponent(shown) + "&language=" + encodeURIComponent(CONFIG.LANG || "fr-FR") + "&titles=" + encodeURIComponent(titles.join("|")) + (pid ? "&id=" + encodeURIComponent(pid) : ""))
    .then(function (r) { if (!r.ok) throw new Error("x"); return r.json(); })
    .then(function (p) {
      if (!p || !p.id) throw new Error("x");
      personCache[key] = p; personStore(key, p); delete personWait[key]; return p;
    }, function (e) { delete personWait[key]; personFail[key] = Date.now(); throw e; });
  personWait[key] = pr;
  return pr;
}
function loadPerson(key, items) {
  var c = personCached(key);
  if (c) { fillActor(c, key); return; }
  personFetch(key, items).then(function (p) { fillActor(p, key); })
    .catch(function () { if (curActor === key && $("#actinfo")) $("#actinfo").innerHTML = ""; });
}
function prefetchActor(el) {
  var a = el && el.closest ? el.closest("a[href^='/acteur/']") : null; if (!a) return;
  var m = /^\/acteur\/(.+)$/.exec(a.getAttribute("href") || ""), name;
  if (!m) return;
  try { name = decodeURIComponent(m[1]); } catch (e) { return; }
  var key = fold(name), items = actorTitles(name);
  if (!items.length || personCached(key) || (personFail[key] && Date.now() - personFail[key] < 30000)) return;
  personFetch(key, items).catch(function () {});
}
document.addEventListener("mouseover", function (e) { prefetchActor(e.target); });
document.addEventListener("touchstart", function (e) { prefetchActor(e.target); }, { passive: true });
document.addEventListener("focusin", function (e) { prefetchActor(e.target); });
/* petit puzzle 2 x 2 : les quatre pièces glissent, s'emboîtent, puis recommencent */
function puzzleHTML() {
  var S = 40, R = 7;
  function piece(x, y, tp, rt, bt, lf) {
    var h = S / 2, d = "M" + x + " " + y;
    var arc = function (v, x2, y2) { return " A" + R + " " + R + " 0 0 " + (v > 0 ? 1 : 0) + " " + x2 + " " + y2; };
    if (tp) d += " H" + (x + h - R) + arc(tp, x + h + R, y);
    d += " H" + (x + S);
    if (rt) d += " V" + (y + h - R) + arc(rt, x + S, y + h + R);
    d += " V" + (y + S);
    if (bt) d += " H" + (x + h + R) + arc(bt, x + h - R, y + S);
    d += " H" + x;
    if (lf) d += " V" + (y + h + R) + arc(lf, x, y + h - R);
    return d + " Z";
  }
  var P = [
    ["a", 0, 0, 0, 1, 1, 0, -34, -30, -28],
    ["b", S, 0, 0, 0, -1, -1, 34, -30, 24],
    ["c", 0, S, -1, 1, 0, 0, -34, 30, 22],
    ["d", S, S, 1, 0, 0, -1, 34, 30, -26]
  ];
  return '<div class="pzl" role="status" aria-label="Chargement du profil"><svg viewBox="-10 -10 100 100" aria-hidden="true">' + P.map(function (q) {
    return '<path class="pzp pz-' + q[0] + '" style="--dx:' + q[7] + 'px;--dy:' + q[8] + 'px;--r:' + q[9] + 'deg" d="' + piece(q[1], q[2], q[3], q[4], q[5], q[6]) + '"/>';
  }).join("") + '</svg><div class="pzt"><b>Chargement du profil</b><small>Photo, biographie, naissance…</small></div></div>';
}
function viewActor(name) {
  var key = fold(name); curActor = key;
  var items = actorTitles(name);
  if (!items.length) { $("#app").innerHTML = emptyBox(esc(name || "Acteur"), "Aucun titre du catalogue avec cet acteur pour l'instant.", '<a class="btn" href="/">Retour à l\'accueil</a>'); return; }
  var shown = actorEntry(items[0], key).name || name;
  var films = items.filter(isMovie).length, series = items.length - films;
  var count = items.length + (items.length > 1 ? " titres" : " titre") + " au catalogue" + (films && series ? " · " + series + (series > 1 ? " séries" : " série") + " · " + films + (films > 1 ? " films" : " film") : "");
  $("#app").innerHTML =
    '<div class="wrap actor"><div class="actphoto" id="actphoto"><div class="ph">' + esc(shown.charAt(0)) + '</div></div>' +
    '<div class="actmain"><button type="button" class="btn small ghost" data-actback>‹ Retour</button>' +
    '<h1>' + esc(shown) + '</h1><p class="actnative" id="actnative"></p><p class="note">' + esc(count) + '</p>' +
    '<div id="actinfo">' + puzzleHTML() + '</div></div></div>' +
    '<div class="wrap"><div class="section-head"><h2>Dans le catalogue</h2></div><div class="grid" style="padding-top:8px">' +
    items.map(function (s, i) {
      var role = actorEntry(s, key).character;
      return '<div class="acard">' + card(s, i) + (role ? '<span class="role">' + esc(role) + '</span>' : '') + '</div>';
    }).join("") + '</div></div>';
  loadPerson(key, items);
}
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-actback]")) { e.preventDefault(); if (history.length > 1) history.back(); else go("/"); return; }
  var m = e.target.closest("[data-actmore]");
  if (m) { var bio = $("#actbio"); if (bio) { var open = bio.classList.toggle("clamp"); m.textContent = open ? "Lire la suite" : "Réduire"; } }
});

var NAVMAP = { "": "nav-home", series: "nav-series", films: "nav-films", ajouter: "nav-add", modifier: "nav-add", panel: "nav-panel", "ma-liste": "nav-list", collection: "nav-list", calendrier: "nav-cal", demande: "nav-req", demandes: "nav-req", statut: "nav-stat", parametres: "nav-set" };

/* ===== Partager une fiche (feuille de partage du téléphone, sinon copie du lien) ===== */
var SHICON = '<svg class="shic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle class="c" cx="18" cy="5" r="2.6"/><circle class="c" cx="6" cy="12" r="2.6"/><circle class="c" cx="18" cy="19" r="2.6"/><path d="m8.3 10.8 7.4-4.4M8.3 13.2l7.4 4.4"/></svg><svg class="shok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
function shareBtn(s) { return '<button class="btn ghost share" type="button" data-share="' + esc(s.id) + '">' + SHICON + '<span>Partager</span></button>'; }
function shareBurst(b) {
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  for (var i = 0; i < 12; i++) {
    var p = document.createElement("i"), a = (i / 12) * Math.PI * 2 + Math.random() * .4, d = 34 + Math.random() * 30;
    p.className = "shp"; p.style.setProperty("--x", Math.round(Math.cos(a) * d) + "px"); p.style.setProperty("--y", Math.round(Math.sin(a) * d) + "px");
    b.appendChild(p); setTimeout(function (n) { return function () { n.remove(); }; }(p), 900);
  }
}
function shareDone(b, label) {
  var sp = b.querySelector("span"), old = b.dataset.lbl || sp.textContent;
  b.dataset.lbl = old; sp.textContent = label;
  b.classList.remove("go"); void b.offsetWidth; b.classList.add("go", "ok"); shareBurst(b);
  clearTimeout(b._t); b._t = setTimeout(function () { b.classList.remove("go", "ok"); sp.textContent = old; }, 2300);
}
function shareCopy(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt);
  return new Promise(function (res, rej) {
    var ta = document.createElement("textarea"); ta.value = txt; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy") ? res() : rej(); } catch (e) { rej(e); }
    ta.remove();
  });
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-share]"); if (!b) return;
  var s = byId(b.dataset.share); if (!s) return;
  var url = location.origin + "/serie/" + encodeURIComponent(s.id);
  var data = { title: s.name + (s.year ? " (" + s.year + ")" : "") + " · DramaByM", text: "Regarde " + s.name + " sur DramaByM", url: url };
  var copy = function () { shareCopy(url).then(function () { shareDone(b, "Lien copié"); toast("Lien copié ✓"); }, function () { toast(url); }); };
  var touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  if (navigator.share && touch) navigator.share(data).then(function () { shareDone(b, "Partagé !"); }, function (err) { if (!err || err.name !== "AbortError") copy(); });
  else copy();
});

/* ===== Page Crédits (modifiable par le Head admin, publiée dans catalog.json > credits) ===== */
var credEditing = false;
function credSave() { try { localStorage.setItem(CREDKEY, JSON.stringify(CREDITS)); } catch (e) {} }
function adoptCredits(data) {
  var r = data && !Array.isArray(data) ? data.credits : null;
  if (r && typeof r.text === "string" && (!ADMIN || !CREDITS || (+r.at || 0) >= (+CREDITS.at || 0))) { CREDITS = { text: r.text.slice(0, 4000), at: +r.at || 0 }; credSave(); }
  if (curPath() === "/credits" && !credEditing) viewCredits();
}
function credInline(t) {
  return esc(t).replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (m, a, u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + a + '</a>'; });
}
function creditsHTML(text) {
  var secs = [], cur = null;
  String(text).split(/\r?\n/).forEach(function (l) {
    l = l.trim(); if (!l) return;
    var m = l.match(/^#+\s*(.+)$/);
    if (m) { cur = { t: m[1], items: [], note: [] }; secs.push(cur); return; }
    if (!cur) { cur = { t: "", items: [], note: [] }; secs.push(cur); }
    if (l.charAt(0) === ">") cur.note.push(l.replace(/^>\s*/, "")); else cur.items.push(l.replace(/^[-•*]\s+/, ""));
  });
  secs = secs.slice(0, 30);
  if (!secs.length) return '<p class="note">Rien pour l\'instant.</p>';
  return '<div class="crgrid">' + secs.map(function (s, i) {
    return '<section class="crsec" style="--i:' + Math.min(i, 12) + '">' + (s.t ? '<h2>' + credInline(s.t) + '</h2>' : '') +
      (s.items.length ? '<ul>' + s.items.slice(0, 60).map(function (it) {
        var p = it.split(/\s+[—–]\s+/), nm = p.shift();
        return '<li><b>' + credInline(nm) + '</b>' + (p.length ? '<span>' + credInline(p.join(" — ")) + '</span>' : '') + '</li>';
      }).join("") + '</ul>' : '') +
      s.note.map(function (n) { return '<p>' + credInline(n) + '</p>'; }).join("") + '</section>';
  }).join("") + '</div>';
}
function viewCredits() {
  var txt = CREDITS && typeof CREDITS.text === "string" ? CREDITS.text : CREDDEFAULT, head = isHead(), app = $("#app");
  if (credEditing && head) {
    app.innerHTML = '<div class="wrap"><section class="crhero"><span class="crtag">Head admin</span><h1>Modifier les crédits</h1></section>' +
      '<div class="credit"><p class="note" style="margin:0"><b>#</b> Titre pour une nouvelle section · une ligne = une personne · <b>Nom — rôle</b> · <b>&gt;</b> pour une phrase · <b>[texte](https://lien)</b> pour un lien.</p>' +
      '<textarea id="cred-txt" maxlength="4000" spellcheck="false">' + esc(txt) + '</textarea>' +
      '<div class="row"><button type="button" class="btn" data-cred="save">Enregistrer</button><button type="button" class="btn ghost" data-cred="cancel">Annuler</button><button type="button" class="btn ghost" data-cred="default">Remettre le texte de départ</button></div></div></div>';
    return;
  }
  app.innerHTML = '<div class="wrap"><section class="crhero"><span class="crtag">DramaByM</span><h1>Crédits</h1><p>Les personnes derrière le site, et celles qui le font vivre.</p>' +
    (head ? '<button type="button" class="btn small" data-cred="edit">Modifier les crédits</button>' : '') + '</section>' + creditsHTML(txt) + '</div>';
}
document.addEventListener("click", function (e) {
  var b = e.target.closest ? e.target.closest("[data-cred]") : null; if (!b || !isHead()) return;
  var a = b.dataset.cred;
  if (a === "edit") { credEditing = true; viewCredits(); return; }
  if (a === "cancel") { credEditing = false; viewCredits(); return; }
  if (a === "default") { var t0 = $("#cred-txt"); if (t0) t0.value = CREDDEFAULT; return; }
  if (a === "save") {
    var t = $("#cred-txt"); CREDITS = { text: (t ? t.value : "").slice(0, 4000), at: Date.now() }; credSave(); credEditing = false;
    toast(autoSyncOn() ? "Crédits enregistrés." : "Crédits enregistrés. Clique sur « Publier » pour que tout le monde les voie.");
    markDirty(); viewCredits();
  }
});

/* ===== VIP : codes créés par le Head admin (/headadmin), vérifiés sur /vip ; seules les empreintes sont publiées (catalog.json > vip) ===== */
function vipSaveReg() { try { localStorage.setItem(VIPREGKEY, JSON.stringify(VIPREG)); } catch (e) {} }
function vipSavePlain(m) { try { localStorage.setItem(VIPPLAINKEY, JSON.stringify(m)); } catch (e) {} }
function adoptVip(data) {
  var r = data && !Array.isArray(data) ? data.vip : null;
  if (r && Array.isArray(r.items) && (!ADMIN || !VIPREG || (+r.at || 0) >= (+VIPREG.at || 0))) {
    VIPREG = { at: +r.at || 0, items: r.items.filter(function (x) { return x && /^[0-9a-f]{64}$/.test(String(x.h || "")); }).map(function (x) { return { id: String(x.id || x.h.slice(0, 8)), n: String(x.n || "").slice(0, 30), h: x.h, at: +x.at || 0 }; }).slice(0, 500) };
    vipSaveReg();
  }
  applyPrefs();
  if (curPath() === "/vip") viewVip();
}
function viewVip() {
  var app = $("#app"), on = isVip();
  var perks = [[colIco(1), "Thèmes exclusifs", "Sept thèmes réservés (or, rose, émeraude, glace, feu, argent, citron), à choisir dans les paramètres."],
    [colIco(4), "Collections exclusives", "Des couleurs, des symboles, des effets animés (Éclat, Néon, Aurore) et ta propre image de couverture."],
    [colIco(12), "Ton nom aux crédits", "Les soutiens peuvent être cités sur la page Crédits."],
    ['<svg class="cico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/></svg>', "Couleur de fond libre", "L'accent est libre pour tous ; les VIP peuvent aussi choisir la couleur de fond du site."],
    [colIco(10), "Demande prioritaire", "Tes demandes de titres passent en premier : elles sont traitées en 12 h maximum."],
    [colIco(3), "Badge VIP", "Une petite couronne se pose sur la barre de recherche, en haut du site."]];
  var perkHTML = '<div class="vipperks">' + perks.map(function (p, i) { return '<div class="vipperk" style="--i:' + i + '"><i>' + p[0] + '</i><b>' + p[1] + '</b><span>' + p[2] + '</span></div>'; }).join("") + '</div>';
  var box;
  if (on) {
    var nm = VIP && VIP.n ? VIP.n : "";
    box = '<div class="vipbox"><span class="vipon">♛ VIP actif</span><h2>' + (ADMIN && !(VIP && VIP.h) ? 'Accès admin' : 'Merci' + (nm ? ' ' + esc(nm) : '') + ' !') + '</h2><p>' + (ADMIN && !(VIP && VIP.h) ? 'Les admins ont tous les avantages VIP.' : 'Ton code est activé sur cet appareil. Tes avantages sont débloqués.') + '</p>' +
      '<div class="row"><a class="btn" href="/parametres">Choisir un thème</a><a class="btn ghost" href="/ma-liste">Mes collections</a>' + (VIP && VIP.h ? '<button type="button" class="btn ghost" data-vipquit>Retirer mon code</button>' : '') + '</div></div>';
  } else {
    box = '<form class="vipbox" id="vipform" autocomplete="off"><h2>Ton code VIP</h2><p>Tu as reçu un code ? Entre-le ici pour débloquer les avantages VIP sur cet appareil.</p>' +
      '<input class="vipcode" id="vipcode" type="text" maxlength="24" placeholder="VIP-XXXX-XXXX" spellcheck="false" autocapitalize="characters" aria-label="Code VIP">' +
      '<p class="viperr" id="viperr" role="alert"></p><div class="row"><button class="btn" type="submit">Activer</button></div></form>';
  }
  app.innerHTML = '<div class="wrap"><section class="viphero"><span class="crtag">DramaByM</span><h1>VIP</h1><p>Pour remercier celles et ceux qui soutiennent le site.</p></section>' + box + perkHTML + '</div>';
}
document.addEventListener("submit", function (e) {
  if (e.target.id !== "vipform") return;
  e.preventDefault();
  var inp = $("#vipcode"), err = $("#viperr"), code = inp ? inp.value : "";
  if (vipNorm(code).length < 8) { err.textContent = "Entre ton code complet."; return; }
  if (!VIPREG || !Array.isArray(VIPREG.items)) { err.textContent = "Impossible de vérifier le code pour l'instant. Réessaie dans un instant."; return; }
  var h = vipHash(code), it = VIPREG.items.filter(function (x) { return x.h === h; })[0];
  if (!it) { err.textContent = "Code incorrect."; inp.select(); return; }
  VIP = { h: h, n: it.n || "" };
  try { localStorage.setItem(VIPKEY, JSON.stringify(VIP)); } catch (er) {}
  applyPrefs(); toast("VIP activé ✓"); viewVip();
});
document.addEventListener("click", function (e) {
  if (!(e.target.closest && e.target.closest("[data-vipquit]"))) return;
  VIP = null; try { localStorage.removeItem(VIPKEY); } catch (er) {}
  applyPrefs(); toast("Code VIP retiré de cet appareil."); viewVip();
});
/* ----- Head admin : générer / retirer des codes ----- */
function vipPlainMap() { var m = readJSON(VIPPLAINKEY, {}); return m && typeof m === "object" && !Array.isArray(m) ? m : {}; }
function vipHeadSection() {
  if (!isHead()) return "";
  var items = (VIPREG && VIPREG.items) || [], pm = vipPlainMap();
  var rows = items.length ? items.map(function (x) {
    var c = pm[x.id];
    return '<div class="vrow"><b>' + esc(x.n || "Sans nom") + '</b><span style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' + (c ? '<code>' + esc(c) + '</code><button class="btn ghost small" type="button" data-copy="' + esc(c) + '">Copier</button>' : '<span class="note" style="margin:0">code non conservé sur cet appareil</span>') + '<button class="btn danger small" type="button" data-vipdel="' + esc(x.id) + '">Retirer</button></span></div>';
  }).join("") : '<p class="note">Aucun code VIP pour l\'instant.</p>';
  return '<div class="vipadm"><h3 class="note" style="margin:0 0 6px;text-transform:uppercase;letter-spacing:.08em">Codes VIP (' + items.length + ')</h3>' + rows + '</div>' +
    '<form id="vipadd" style="display:grid;gap:12px"><h3 class="note" style="margin:0;text-transform:uppercase;letter-spacing:.08em">Générer un code VIP</h3>' +
    '<label class="f"><span>Nom de la personne (visible dans catalog.json)</span><input type="text" id="vipn" maxlength="30" autocomplete="off"></label><p class="note" id="autherr"></p>' +
    '<div class="row"><button class="btn ghost" type="submit">Générer</button></div>' +
    '<p class="note" style="margin:0">Le code s\'affiche ici, copie-le et envoie-le à la personne. Seule son empreinte est publiée : retirer un code le désactive pour tout le monde dès la publication. Le code reste visible seulement sur cet appareil.</p></form>';
}
document.addEventListener("submit", function (e) {
  if (e.target.id !== "vipadd") return;
  e.preventDefault();
  if (!isHead()) return;
  var nm = cleanName($("#vipn").value);
  if (!nm) { authError(e.target, "Donne un nom à cette personne"); return; }
  var code = vipGen(), items = ((VIPREG && VIPREG.items) || []).slice(), id = "v" + Date.now().toString(36);
  items.push({ id: id, n: nm, h: vipHash(code), at: Date.now() });
  VIPREG = { at: Date.now(), items: items }; vipSaveReg();
  var pm = vipPlainMap(); pm[id] = code; vipSavePlain(pm);
  toast(autoSyncOn() ? "Code créé : " + code : "Code créé : " + code + ". Clique sur « Publier » pour l'activer.");
  markDirty(); viewHead();
});
document.addEventListener("click", function (e) {
  var d = e.target.closest ? e.target.closest("[data-vipdel]") : null; if (!d || !isHead()) return;
  var id = d.dataset.vipdel, it = ((VIPREG && VIPREG.items) || []).filter(function (x) { return x.id === id; })[0]; if (!it) return;
  if (!window.confirm("Retirer le code VIP de « " + (it.n || "cette personne") + " » ?")) return;
  VIPREG = { at: Date.now(), items: VIPREG.items.filter(function (x) { return x.id !== id; }) }; vipSaveReg();
  var pm = vipPlainMap(); delete pm[id]; vipSavePlain(pm);
  toast("Code retiré."); markDirty(); viewHead();
});

/* ===== Collections : listes à thème créées par chaque visiteur (enregistrées sur l'appareil, partageables par lien) ===== */
var COLKEY = "noir.collections", COLID = /^[\w-]{1,24}$/, COLSID = /^[\w.-]{1,40}$/;
var COLPAL = [["#8b5cf6", "#312e81"], ["#f43f5e", "#7f1d1d"], ["#f59e0b", "#78350f"], ["#10b981", "#064e3b"], ["#38bdf8", "#0c4a6e"], ["#ec4899", "#701a75"], ["#a3e635", "#365314"], ["#e5e7eb", "#3f3f46"]];
var COLEMO = ["♥", "★", "☾", "✦", "❖", "☂", "♪", "⚔", "☕", "✿", "⚡", "☠"];
var COLFX = ["Aucun", "Éclat", "Néon", "Aurore"], COLFM = [["Affiche large", 20, 25], ["Affiche", 17, 25], ["Paysage", 28, 18]];
var VIPCOL_FROM = COLPAL.length, VIPEMO_FROM = COLEMO.length;
COLPAL.push(["#facc15", "#713f12"], ["#22d3ee", "#164e63"], ["#fb7185", "#4c0519"], ["#c084fc", "#3b0764"]);
COLEMO.push("♛", "♠", "♦", "☀", "❄", "✧");
var COLICO = ["<path d=\"M12 20.5S3 15 3 8.8a4.8 4.8 0 0 1 9-2.3 4.8 4.8 0 0 1 9 2.3C21 15 12 20.5 12 20.5z\"/>", "<path d=\"m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.5 2.9 1-6.1L3.1 9.5l6.1-.9z\"/>", "<path d=\"M20 14.5A8 8 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z\"/>", "<path d=\"M12 3c.8 4.6 2.4 7.2 9 9-6.6 1.8-8.2 4.4-9 9-.8-4.6-2.4-7.2-9-9 6.6-1.8 8.2-4.4 9-9z\"/>", "<path d=\"M12 3l3 3-3 3-3-3z\"/><path d=\"M12 15l3 3-3 3-3-3z\"/><path d=\"M3 12l3-3 3 3-3 3z\"/><path d=\"M15 12l3-3 3 3-3 3z\"/>", "<path d=\"M3 12a9 9 0 0 1 18 0z\"/><path d=\"M12 12v6.5a2 2 0 0 1-4 0\"/>", "<path d=\"M9 18V5l11-2v13\"/><circle cx=\"6.5\" cy=\"18\" r=\"2.5\"/><circle cx=\"17.5\" cy=\"16\" r=\"2.5\"/>", "<polyline points=\"14.5 17.5 3 6 3 3 6 3 17.5 14.5\"/><line x1=\"13\" x2=\"19\" y1=\"19\" y2=\"13\"/><line x1=\"16\" x2=\"20\" y1=\"16\" y2=\"20\"/><line x1=\"19\" x2=\"21\" y1=\"21\" y2=\"19\"/><polyline points=\"14.5 6.5 18 3 21 3 21 6 17.5 9.5\"/><line x1=\"5\" x2=\"9\" y1=\"14\" y2=\"18\"/><line x1=\"7\" x2=\"4\" y1=\"17\" y2=\"20\"/><line x1=\"3\" x2=\"5\" y1=\"19\" y2=\"21\"/>", "<path d=\"M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z\"/><path d=\"M17 11h1.5a2.5 2.5 0 0 1 0 5H17\"/><path d=\"M8 3v3\"/><path d=\"M12 3v3\"/>", "<circle cx=\"12\" cy=\"12\" r=\"2.2\"/><circle cx=\"12\" cy=\"6.2\" r=\"3\"/><circle cx=\"12\" cy=\"17.8\" r=\"3\"/><circle cx=\"6.2\" cy=\"12\" r=\"3\"/><circle cx=\"17.8\" cy=\"12\" r=\"3\"/>", "<path d=\"M13 2 4 14h7l-1 8 9-12h-7z\"/>", "<circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><path d=\"M8 20v2h8v-2\"/><path d=\"m12.5 17-.5-1-.5 1h1z\"/><path d=\"M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20\"/>", "<path d=\"M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z\"/><path d=\"M5 21.5h14\"/>", "<path d=\"M12 3c3 4 8 6.5 8 11a4 4 0 0 1-7 2.5c.2 1.8.8 3 2 4.5H9c1.2-1.5 1.8-2.7 2-4.5A4 4 0 0 1 4 14c0-4.5 5-7 8-11z\"/>", "<path d=\"M12 3l7 9-7 9-7-9z\"/>", "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4\"/>", "<path d=\"M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7\"/><path d=\"m9.5 3.5 2.5 2 2.5-2M9.5 20.5l2.5-2 2.5 2\"/>", "<path d=\"M10 4c.6 3.4 1.8 5 6 6-4.2 1-5.4 2.6-6 6-.6-3.4-1.8-5-6-6 4.2-1 5.4-2.6 6-6z\"/><path d=\"M18 15c.3 1.7.9 2.5 3 3-2.1.5-2.7 1.3-3 3-.3-1.7-.9-2.5-3-3 2.1-.5 2.7-1.3 3-3z\"/>"];
function colIco(k) { return '<svg class="cico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (COLICO[k] || COLICO[0]) + '</svg>'; }

NICONS["layers"] = '<path d="m12 3 9 5-9 5-9-5 9-5z"/><path d="m3 13 9 5 9-5"/><path d="m3 17.5 9 5 9-5" opacity=".5"/>';
NICONS["image"] = NICONS["image"] || '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/>';
NICONS["plus"] = '<path d="M12 5v14"/><path d="M5 12h14"/>';
NICONS["check"] = NICONS["check"] || '<path d="m5 12.5 4.5 4.5L19 7.5"/>';
var COLIMG = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+\/=]{20,220000}$/;
/* réduit une photo de la galerie en petit JPEG pour la garder dans le navigateur */
function colShrink(file) {
  return new Promise(function (ok, ko) {
    var url = URL.createObjectURL(file), im = new Image();
    im.onload = function () {
      try {
        var max = 720, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
        var cx = cv.getContext("2d"); cx.fillStyle = "#000"; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
        var q = .82, out = cv.toDataURL("image/jpeg", q);
        while (out.length > 200000 && q > .35) { q -= .1; out = cv.toDataURL("image/jpeg", q); }
        URL.revokeObjectURL(url);
        out.length <= 220000 ? ok(out) : ko(new Error("trop lourde"));
      } catch (e) { URL.revokeObjectURL(url); ko(e); }
    };
    im.onerror = function () { URL.revokeObjectURL(url); ko(new Error("illisible")); };
    im.src = url;
  });
}
function colHere(c) { return !!c.bl === BLMODE; }   /* une collection appartient à l'espace où elle a été créée */
function colClean(c) {
  if (!c || typeof c !== "object" || !COLID.test(String(c.id || ""))) return null;
  var seen = {}, ids = (Array.isArray(c.i) ? c.i : []).map(String).filter(function (x) { if (!COLSID.test(x) || seen[x]) return false; seen[x] = 1; return true; }).slice(0, 300);
  var ci = parseInt(c.c, 10), ei = parseInt(c.e, 10), fi = parseInt(c.f, 10), si = parseInt(c.s, 10), pv = String(c.p || "").trim();
  return { id: String(c.id), bl: c.bl ? 1 : 0, n: String(c.n || "").trim().slice(0, 40) || "Sans titre", d: String(c.d || "").trim().slice(0, 140), c: ci >= 0 && ci < COLPAL.length ? ci : 0, e: ei >= 0 && ei < COLEMO.length ? ei : 0, f: fi > 0 && fi < COLFX.length ? fi : 0, s: si > 0 && si < COLFM.length ? si : 0, o: c.o ? 1 : 0, p: (/^https:\/\/[^\s'"()<>\\]{4,290}$/.test(pv) || COLIMG.test(pv)) ? pv : "", i: ids, at: +c.at || 0 };
}
function readCols() { var l = readJSON(COLKEY, []); return Array.isArray(l) ? l.map(colClean).filter(Boolean) : []; }
function saveCols(l) { try { localStorage.setItem(COLKEY, JSON.stringify(l)); return true; } catch (e) { toast("Stockage plein ou bloqué par le navigateur"); return false; } }
function colGet(id) { return readCols().filter(function (c) { return c.id === id; })[0]; }
function colItems(c) { return c.i.map(function (id) { return byId(id); }).filter(Boolean); }
function colNewId() { return "k" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function colHas(c, sid) { return c.i.indexOf(String(sid)) > -1; }
function colToggle(cid, sid) {
  var l = readCols(), c = l.filter(function (x) { return x.id === cid; })[0]; if (!c) return null;
  sid = String(sid); var k = c.i.indexOf(sid);
  if (k > -1) c.i.splice(k, 1); else c.i.unshift(sid);
  c.at = Date.now(); saveCols(l); return k === -1;
}
function colStyle(c) { var p = c.o ? ["#71717a", "#18181b"] : (COLPAL[c.c] || COLPAL[0]); return "--c0:" + p[0] + ";--c1:" + p[1]; }
function colCard(c, i, tag, demo) {
  var items = colItems(c), posters = c.p ? [] : items.filter(function (s) { return s.poster; }).slice(0, 3), ghost = demo && !c.p && !posters.length ? 3 : 0, pc = posters.length || ghost;
  var n = c.i.length, t = tag || "a", href = t === "a" ? ' href="/collection/' + esc(c.id) + '"' : "";
  return '<' + t + ' class="colc fm' + (c.s || 0) + (c.f ? ' fx' + c.f : '') + '"' + href + ' style="' + colStyle(c) + ';--i:' + Math.min(i || 0, 14) + '"><div class="colcov' + (pc ? " hasp pn" + pc : "") + (c.p ? " hasc" : "") + '"><span class="colem">' + colIco(c.e) + '</span>' + (c.p ? '<i class="cpc" style="background-image:url(\'' + esc(c.p) + '\')"></i>' : '') +
    posters.map(function (s, k) { return '<i class="cp cp' + (k + 1) + '" style="background-image:url(\'' + esc(s.poster) + '\')"></i>'; }).join("") + (ghost ? '<i class="cp cp1 cpd"></i><i class="cp cp2 cpd"></i><i class="cp cp3 cpd"></i>' : "") + '</div>' +
    '<span class="colmeta"><b>' + esc(c.n) + '</b><span>' + n + (n > 1 ? " titres" : " titre") + '</span></span></' + t + '>';
}
function colGridHTML(arr, total) {
  if (!total) return '<div class="colgrid only"><button type="button" class="colnew" data-colnew style="--i:0">' + nsvg("plus") + 'Nouvelle collection</button></div>' +
    '<p class="note" style="margin-top:22px">Crée des listes à thème (« Romances », « À revoir », « Soirée entre amis »…) et retrouve-les ici. Tu peux les partager avec un lien.</p>';
  if (!arr.length) return '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucune collection trouvée</h3><p>Aucune de tes collections ne correspond à cette recherche.</p></div>';
  return '<div class="colgrid">' + arr.map(function (c, i) { return colCard(c, i); }).join("") + '</div>';
}
function colEncode(c) {
  var o = { n: c.n, d: c.d, c: c.c, e: c.e, f: c.f || 0, s: c.s || 0, o: c.o ? 1 : 0, p: /^https:/.test(c.p || "") ? c.p : "", i: c.i };
  return codeB64(new TextEncoder().encode(JSON.stringify(o)));
}
function colDecode(tok) {
  try {
    var o = JSON.parse(new TextDecoder().decode(codeBytes(String(tok || "").replace(/[^\w-]/g, ""))));
    o.id = "p"; return colClean(o);
  } catch (e) { return null; }
}
/* ----- fenêtre : créer / modifier ----- */
function colClose() { var o = $("#colov"); if (o) { o.remove(); document.documentElement.style.overflow = ""; } }
function colOpen(inner) {
  colClose();
  var o = document.createElement("div"); o.className = "colov"; o.id = "colov"; o.innerHTML = '<div class="colbox" role="dialog" aria-modal="true">' + inner + '</div>';
  o.addEventListener("mousedown", function (e) { if (e.target === o) colClose(); });
  document.body.appendChild(o); document.documentElement.style.overflow = "hidden";
  return o;
}
document.addEventListener("keydown", function (e) { if (e.key === "Escape" && $("#colov")) { e.stopPropagation(); colClose(); } }, true);
function vipCls(k, from) { return k >= from ? " vipx" + (isVip() ? "" : " lock") : ""; }
function colEdit(id, addSid) {
  var base = id ? colGet(id) : null;
  var cur = base ? JSON.parse(JSON.stringify(base)) : { id: "", n: "", d: "", c: Math.floor(Math.random() * VIPCOL_FROM), e: Math.floor(Math.random() * VIPEMO_FROM), f: 0, s: 0, o: 0, p: "", i: addSid ? [String(addSid)] : [] };
  var o = colOpen('<div class="cbh"><h2>' + (base ? "Modifier la collection" : "Nouvelle collection") + '</h2><button type="button" class="cbx" data-colx aria-label="Fermer">×</button></div>' +
    '<form class="cbb" id="colform" autocomplete="off"><div class="colprev" id="colprev"></div>' +
    '<label class="cf">Nom<input id="colname" maxlength="40" placeholder="Ex. : Romances qui font pleurer" required></label>' +
    '<label class="cf">Description (facultatif)<textarea id="coldesc" rows="2" maxlength="140" placeholder="Une phrase pour dire de quoi il s\'agit"></textarea></label>' +
    '<label class="cf">Image de couverture <em class="thvip">VIP</em><input id="colcov" type="url" maxlength="290" placeholder="' + (isVip() ? 'https://… (lien direct vers une image)' : 'Réservé aux VIP') + '"' + (isVip() ? '' : ' disabled') + '></label>' +
    '<div class="cimp"><button type="button" class="btn ghost small' + (isVip() ? '' : ' lock') + '" data-colimg>' + nsvg("image") + 'Importer depuis la galerie</button><button type="button" class="btn ghost small" data-colimgrm hidden>Retirer l\'image</button><span class="cimpn" id="colimgn"></span><input type="file" id="colfile" accept="image/*" hidden></div>' +
    '<div class="cf" style="display:grid;gap:8px;font-family:var(--mono);font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)">Couleur<div class="cswatch" id="colsw"></div><div class="cnone" id="colnone"></div></div>' +
    '<div class="cf" style="display:grid;gap:8px;font-family:var(--mono);font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)">Symbole<div class="cemo" id="colemo"></div></div>' +
    '<div class="cf" style="display:grid;gap:8px;font-family:var(--mono);font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)">Effet<div class="cemo cfx" id="colfx"></div></div>' +
    '<div class="cf" style="display:grid;gap:8px;font-family:var(--mono);font-size:11px;text-transform:uppercase;letter-spacing:.08em;color:var(--dim)">Format<div class="cemo cfm" id="colfm"></div></div></form>' +
    '<div class="cbf"><button type="button" class="btn ghost small" data-colx>Annuler</button><button type="submit" class="btn small" form="colform">' + (base ? "Enregistrer" : "Créer") + '</button></div>');
  var name = o.querySelector("#colname"), desc = o.querySelector("#coldesc");
  name.value = cur.n; desc.value = cur.d;
  var cov = o.querySelector("#colcov"), cfile = o.querySelector("#colfile"), cimn = o.querySelector("#colimgn"), cirm = o.querySelector("[data-colimgrm]");
  function covSync() {
    var local = /^data:/.test(cur.p || "");
    cov.value = local ? "" : (cur.p || "");
    cimn.textContent = local ? "✓ Image importée" : "";
    cirm.hidden = !local;
  }
  covSync();
  cfile.addEventListener("change", function () {
    var f = cfile.files && cfile.files[0]; cfile.value = ""; if (!f) return;
    if (!/^image\//.test(f.type || "")) { toast("Choisis un fichier image"); return; }
    cimn.textContent = "Import…";
    colShrink(f).then(function (d) { cur.p = d; covSync(); paint(); toast("Image importée ✓"); }, function () { covSync(); toast("Impossible de lire cette image"); });
  });
  cov.addEventListener("change", function () {
    var v = cov.value.trim();
    if (!v && /^data:/.test(cur.p || "")) return;
    if (v && !/^https:\/\/[^\s'"()<>\\]{4,290}$/.test(v)) { toast("Lien d'image invalide (il doit commencer par https://)"); cov.value = ""; cur.p = ""; } else cur.p = v;
    covSync(); paint();
  });
  function paint() {
    cur.n = name.value; cur.d = desc.value;
    o.querySelector("#colprev").innerHTML = colCard({ id: "x", n: cur.n.trim() || "Ma collection", d: cur.d, c: cur.c, e: cur.e, f: cur.f, s: cur.s || 0, o: cur.o ? 1 : 0, p: cur.p, i: cur.i }, 0, "div", true);
    o.querySelector("#colfm").innerHTML = COLFM.map(function (g, k) { return '<button type="button" class="' + (k === (cur.s || 0) ? "on" : "") + '" data-colfm="' + k + '"><i style="width:' + g[1] + 'px;height:' + g[2] + 'px"></i>' + g[0] + '</button>'; }).join("");
    o.querySelector("#colsw").innerHTML = COLPAL.map(function (p, k) { return '<button type="button" class="' + (k === cur.c && !cur.o ? "on" : "") + vipCls(k, VIPCOL_FROM) + '" data-colc="' + k + '" style="--c0:' + p[0] + ';--c1:' + p[1] + '" aria-label="Couleur ' + (k + 1) + '"></button>'; }).join("");
    o.querySelector("#colnone").innerHTML = '<button type="button" class="' + (cur.o ? "on" : "") + '" data-colno aria-pressed="' + (cur.o ? "true" : "false") + '"><i></i>Sans couleur</button>';
    o.querySelector("#colfx").innerHTML = COLFX.map(function (g, k) { return '<button type="button" class="' + (k === (cur.f || 0) ? "on" : "") + vipCls(k, 1) + '" data-colf="' + k + '">' + g + '</button>'; }).join("");
    o.querySelector("#colemo").innerHTML = COLEMO.map(function (g, k) { return '<button type="button" class="' + (k === cur.e ? "on" : "") + vipCls(k, VIPEMO_FROM) + '" data-cole="' + k + '" aria-label="Symbole ' + (k + 1) + '">' + colIco(k) + '</button>'; }).join("");
  }
  paint(); setTimeout(function () { name.focus(); }, 30);
  name.addEventListener("input", function () { cur.n = name.value; var b = o.querySelector(".colmeta b"); if (b) b.textContent = cur.n.trim() || "Ma collection"; });
  o.addEventListener("click", function (e) {
    if (e.target.closest("[data-colx]")) { colClose(); return; }
    if (e.target.closest("[data-colimg]")) { if (!isVip()) { toast("Image de couverture réservée aux VIP"); go("/vip"); colClose(); return; } cfile.click(); return; }
    if (e.target.closest("[data-colimgrm]")) { cur.p = ""; covSync(); paint(); return; }
    if (e.target.closest("[data-colno]")) { cur.o = cur.o ? 0 : 1; paint(); return; }
    var bm = e.target.closest("[data-colfm]"); if (bm) { cur.s = +bm.dataset.colfm || 0; paint(); return; }
    var bc = e.target.closest("[data-colc]"), be = e.target.closest("[data-cole]"), bf = e.target.closest("[data-colf]");
    if (bf) { if (+bf.dataset.colf >= 1 && !isVip()) { toast("Effet réservé aux VIP"); return; } cur.f = +bf.dataset.colf; paint(); return; }
    if (bc) { if (+bc.dataset.colc >= VIPCOL_FROM && !isVip()) { toast("Couleur réservée aux VIP"); return; } cur.c = +bc.dataset.colc; cur.o = 0; paint(); }
    else if (be) { if (+be.dataset.cole >= VIPEMO_FROM && !isVip()) { toast("Symbole réservé aux VIP"); return; } cur.e = +be.dataset.cole; paint(); }
  });
  o.querySelector("#colform").addEventListener("submit", function (e) {
    e.preventDefault(); cur.n = name.value; cur.d = desc.value;
    if (!cur.n.trim()) { name.focus(); return; }
    var l = readCols(), saved;
    if (base) { saved = l.filter(function (x) { return x.id === base.id; })[0]; if (!saved) return; saved.n = cur.n; saved.d = cur.d; saved.c = cur.c; saved.e = cur.e; saved.f = cur.f; saved.s = cur.s || 0; saved.o = cur.o ? 1 : 0; saved.p = cur.p || ""; saved.at = Date.now(); saved = colClean(saved); l = l.map(function (x) { return x.id === saved.id ? saved : x; }); }
    else { saved = colClean({ id: colNewId(), bl: BLMODE ? 1 : 0, n: cur.n, d: cur.d, c: cur.c, e: cur.e, f: cur.f, s: cur.s || 0, o: cur.o ? 1 : 0, p: cur.p || "", i: cur.i, at: Date.now() }); l.unshift(saved); }
    if (!saveCols(l)) return;
    colClose(); toast(base ? "Collection mise à jour" : "Collection créée ✓");
    if (addSid && !base) colRefreshBtn(addSid);
    var p = curPath();
    if (p === "/ma-liste") mlPatch(true); else if (/^\/collection\//.test(p)) { if (base) route(true); else go("/collection/" + saved.id); }
  });
}
/* ----- fenêtre : ajouter un titre à une ou plusieurs collections (depuis la fiche) ----- */
function colInAny(sid) { return readCols().some(function (c) { return colHas(c, sid); }); }
function colBtnHTML(sid) {
  var on = colInAny(sid);
  return '<button class="btn ghost' + (on ? " on" : "") + '" type="button" data-colpick="' + esc(sid) + '">' + (on ? "✓ En collection" : "+ Collection") + '</button>';
}
function colRefreshBtn(sid) {
  var b = document.querySelector('[data-colpick="' + String(sid).replace(/"/g, "") + '"]'); if (!b) return;
  var on = colInAny(sid); b.textContent = on ? "✓ En collection" : "+ Collection"; b.classList.toggle("on", on);
}
function colPickHTML(sid) {
  var l = readCols().filter(colHere);
  return '<div class="cpick">' + l.map(function (c) {
    var on = colHas(c, sid);
    return '<button type="button" class="cprow' + (on ? " on" : "") + '" data-colt="' + esc(c.id) + '" style="' + colStyle(c) + '"><span class="ce">' + colIco(c.e) + '</span><span class="ct"><b>' + esc(c.n) + '</b><em>' + c.i.length + (c.i.length > 1 ? " titres" : " titre") + '</em></span><span class="ck">' + nsvg("check") + '</span></button>';
  }).join("") + '</div><div class="cpnew"><button type="button" class="cprow" data-colnewadd><span class="ce">' + nsvg("plus") + '</span><span class="ct"><b>Nouvelle collection</b><em>Créer et y ajouter ce titre</em></span></button></div>';
}
function colPick(sid) {
  var s = byId(sid); if (!s) return;
  var o = colOpen('<div class="cbh"><h2>Ajouter à une collection</h2><button type="button" class="cbx" data-colx aria-label="Fermer">×</button></div><div id="colplist">' + colPickHTML(sid) + '</div><div class="cbf"><button type="button" class="btn small" data-colx>Terminé</button></div>');
  o.addEventListener("click", function (e) {
    if (e.target.closest("[data-colx]")) { colClose(); colRefreshBtn(sid); return; }
    if (e.target.closest("[data-colnewadd]")) { colEdit("", sid); return; }
    var r = e.target.closest("[data-colt]"); if (!r) return;
    var on = colToggle(r.dataset.colt, sid);
    var c = colGet(r.dataset.colt);
    toast(on ? "Ajouté à « " + (c ? c.n : "") + " »" : "Retiré de « " + (c ? c.n : "") + " »");
    o.querySelector("#colplist").innerHTML = colPickHTML(sid); colRefreshBtn(sid);
  });
}
/* ----- page d'une collection ----- */
var colSearchQ = "";
function colResults(c, q) {
  q = String(q || "").trim().toLowerCase(); if (!q) return "";
  var out = db.filter(function (s) { return !colHas(c, s.id) && (String(s.name || "").toLowerCase().indexOf(q) > -1 || String(s.original_name || "").toLowerCase().indexOf(q) > -1); }).slice(0, 6);
  if (!out.length) return '<div class="cres"><button type="button" disabled><span><b>Aucun titre trouvé</b></span></button></div>';
  return '<div class="cres">' + out.map(function (s) {
    return '<button type="button" data-coladd="' + esc(s.id) + '">' + (s.poster ? '<img src="' + esc(s.poster) + '" alt="" loading="lazy">' : '<i class="cph"></i>') + '<span><b>' + esc(s.name) + '</b><em>' + esc([isMovie(s) ? "Film" : "Série", s.year].filter(Boolean).join(" · ")) + '</em></span>' + nsvg("plus") + '</button>';
  }).join("") + '</div>';
}
function colBodyHTML(c, shared, q) {
  var items = colItems(c), qq = String(q || "").trim().toLowerCase();
  if (qq) items = items.filter(function (s) { return String(s.name || "").toLowerCase().indexOf(qq) > -1 || String(s.original_name || "").toLowerCase().indexOf(qq) > -1; });
  if (items.length) return '<div class="mlgrid' + (qq ? " still" : "") + '">' + items.map(function (s, i) { return mlCard(s, i, shared ? "colro" : "col"); }).join("") + '</div>';
  if (qq) return '<div class="mlempty">' + nsvg("search", "mlei") + '<h3>Aucun titre trouvé</h3><p>Rien dans cette collection ne correspond à « ' + esc(String(q).trim()) + ' ».</p></div>';
  return '<div class="mlempty">' + nsvg("layers", "mlei") + '<h3>Collection vide</h3><p>' + (shared ? "Aucun titre de cette collection n'est disponible sur le site." : "Ajoute des titres avec le bouton + ci-dessus, ou depuis n'importe quelle fiche avec « + Collection ».") + '</p></div>';
}
function colRefreshPage(cid) {
  var c = colGet(cid), bd = $("#colbody"); if (!c || !bd) return;
  var q = $("#colq"); bd.innerHTML = colBodyHTML(c, false, q ? q.value : "");
  var ct = $("#colcount"); if (ct) ct.textContent = c.i.length + (c.i.length > 1 ? " titres" : " titre");
}
/* fenêtre « Ajouter un titre » : recherche dans tout le site, un appui ajoute ou retire */
function colAddOpen(cid) {
  var c0 = colGet(cid); if (!c0) return;
  var o = colOpen('<div class="cbh"><h2>Ajouter un titre</h2><button type="button" class="cbx" data-colx aria-label="Fermer">×</button></div>' +
    '<div class="cmq"><label class="mlsearch">' + nsvg("search") + '<input id="colmq" type="search" placeholder="Nom du drama ou du film…" autocomplete="off" aria-label="Rechercher un titre à ajouter"></label></div>' +
    '<div class="cpick" id="colmres"></div><div class="cbf"><button type="button" class="btn small" data-colx>Terminé</button></div>');
  var inp = o.querySelector("#colmq"), res = o.querySelector("#colmres");
  function paint() {
    var c = colGet(cid); if (!c) { colClose(); return; }
    var q = inp.value.trim().toLowerCase();
    if (!q) { res.innerHTML = '<p class="note cmhint">Tape le nom d\'un titre pour l\'ajouter à « ' + esc(c.n) + ' ».</p>'; return; }
    var out = db.filter(function (s) { return String(s.name || "").toLowerCase().indexOf(q) > -1 || String(s.original_name || "").toLowerCase().indexOf(q) > -1; }).slice(0, 30);
    if (!out.length) { res.innerHTML = '<p class="note cmhint">Aucun titre trouvé.</p>'; return; }
    res.innerHTML = out.map(function (s) {
      var on = colHas(c, s.id);
      return '<button type="button" class="cprow cmres' + (on ? " on" : "") + '" data-colmadd="' + esc(s.id) + '" style="' + colStyle(c) + '">' + (s.poster ? '<img class="cmth" src="' + esc(s.poster) + '" alt="" loading="lazy">' : '<i class="cmth"></i>') +
        '<span class="ct"><b>' + esc(s.name) + '</b><em>' + esc([isMovie(s) ? "Film" : "Série", s.year].filter(Boolean).join(" · ")) + '</em></span><span class="ck">' + nsvg(on ? "check" : "plus") + '</span></button>';
    }).join("");
  }
  paint(); setTimeout(function () { inp.focus(); }, 40);
  inp.addEventListener("input", paint);
  o.addEventListener("click", function (e) {
    if (e.target.closest("[data-colx]")) { colClose(); return; }
    var r = e.target.closest("[data-colmadd]"); if (!r) return;
    var on = colToggle(cid, r.dataset.colmadd), s = byId(r.dataset.colmadd);
    toast(on ? "« " + (s ? s.name : "Titre") + " » ajouté" : "Retiré de la collection");
    paint(); colRefreshPage(cid);
  });
}
/* Partager toute « Ma liste » (À regarder, Suivis, Vus, Collections) par lien : l'ami ouvre /ma-liste/p, une vraie page Ma liste en lecture seule */
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-mlshare],[data-colmerge]") : null; if (!t) return;
  if (t.hasAttribute("data-colmerge")) {
    var sc = colDecode(location.hash.slice(1)); if (!sc) return;
    var add = sc.i.filter(function (id) { return byId(id) && !inList(id); });
    add.slice().reverse().forEach(function (id) { toggleList(id); });
    toast(add.length ? add.length + (add.length > 1 ? " titres ajoutés" : " titre ajouté") + " à ta liste ✓" : "Tout est déjà dans ta liste");
    return;
  }
  var url = location.origin + "/ma-liste/p#" + mlShareEncode();
  var data = { title: "Ma liste · DramaByM", text: "Ma liste de dramas et films sur DramaByM : à regarder, suivis, vus et collections", url: url };
  var copy = function () { shareCopy(url).then(function () { shareDone(t, "Lien copié"); toast("Lien de ta liste copié ✓"); }, function () { toast(url); }); };
  var touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
  if (navigator.share && touch) navigator.share(data).then(function () { shareDone(t, "Partagé !"); }, function (err) { if (!err || err.name !== "AbortError") copy(); });
  else copy();
});
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-mlsadd]") : null; if (!t || !mlShared) return;
  var add = mlShared.l.filter(function (id) { return byId(id) && !inList(id); });
  add.slice().reverse().forEach(function (id) { toggleList(id); });
  toast(add.length ? add.length + (add.length > 1 ? " titres ajoutés" : " titre ajouté") + " à ta liste ✓" : mlShared.l.length ? "Tout est déjà dans ta liste" : "Aucun titre « À regarder » à ajouter");
  mlRenderBody(mlData(), true, false);
});
function viewCollection(b) {
  var shared = b === "p", c = shared ? colDecode(location.hash.slice(1)) : colGet(b);
  if (!c) {
    $("#app").innerHTML = '<div class="wrap"><div class="mlempty" style="margin-top:60px">' + nsvg("layers", "mlei") + '<h3>Collection introuvable</h3><p>' + (shared ? "Ce lien de partage n'est pas valide." : "Elle a peut-être été supprimée, ou elle est sur un autre appareil.") + '</p><a class="btn" href="/ma-liste" data-colback>Mes collections</a></div></div>';
    return;
  }
  var items = colItems(c), n = c.i.length;
  var acts = shared ? '<button type="button" class="btn" data-colsave>' + nsvg("plus") + '<span>Enregistrer dans mes collections</span></button><button type="button" class="btn ghost" data-colmerge>' + nsvg("bookmark") + '<span>Ajouter à ma liste</span></button>'
    : '<button type="button" class="btn share" data-colshare="' + esc(c.id) + '">' + SHICON + '<span>Partager</span></button><button type="button" class="btn ghost" data-coledit="' + esc(c.id) + '">Modifier</button><button type="button" class="btn danger" data-coldel="' + esc(c.id) + '">Supprimer</button>';
  var body = colBodyHTML(c, shared, "");
  $("#app").innerHTML = '<div id="colroot"><section class="colhero" style="' + colStyle(c) + '">' + (c.p ? '<i class="colcover" style="background-image:url(\'' + esc(c.p) + '\')"></i>' : '') + '<div class="wrap"><a class="colback" href="/ma-liste" data-colback>' + nsvg("chev-left") + 'Mes collections</a>' +
    '<div class="colhead"><div class="colbadge">' + colIco(c.e) + '</div><div><h1>' + esc(c.n) + '</h1>' + (c.d ? '<p>' + esc(c.d) + '</p>' : '') + '<div class="cmeta"><i>' + (shared ? "Collection partagée" : "Collection perso") + '</i> · <span id="colcount">' + n + (n > 1 ? " titres" : " titre") + '</span></div></div></div><div class="colact">' + acts + '</div></div></section>' +
    '<div class="wrap">' + (shared ? '<div style="height:26px"></div>' : '<div class="coladd"><label class="colsearch">' + nsvg("search") + '<input id="colq" type="search" placeholder="Rechercher un titre…" autocomplete="off" aria-label="Rechercher dans cette collection"></label><button type="button" class="colplusbtn" data-coladdopen aria-label="Ajouter un titre" title="Ajouter un titre">' + nsvg("plus") + '<span>Ajouter</span></button></div><div style="height:18px"></div>') + '<div id="colbody">' + body + '</div></div></div>';
}
NICONS["chev-left"] = NICONS["chev-left"] || '<path d="m15 18-6-6 6-6"/>';
var colWantTab = "";
document.addEventListener("input", function (e) {
  if (!e.target || e.target.id !== "colq") return;
  var m = curPath().match(/^\/collection\/([^/]+)/), c = m && colGet(m[1]); if (!c) return;
  var bd = $("#colbody"); if (bd) bd.innerHTML = colBodyHTML(c, false, e.target.value);
});
document.addEventListener("click", function (e) {
  var t = e.target.closest ? e.target.closest("[data-colnew],[data-coledit],[data-coldel],[data-colshare],[data-colsave],[data-colrm],[data-coladd],[data-colpick],[data-colback],[data-coladdopen]") : null;
  if (!t) { var r = $("#colres"); if (r && r.innerHTML && !e.target.closest(".coladd")) r.innerHTML = ""; return; }
  var m = curPath().match(/^\/collection\/([^/]+)/), cid = m ? m[1] : "";
  if (t.hasAttribute("data-colback")) { e.preventDefault(); colWantTab = "cols"; if (curPath() === "/ma-liste") route(true); else go("/ma-liste"); return; }
  if (t.hasAttribute("data-colnew")) { colEdit(""); return; }
  if (t.hasAttribute("data-coladdopen")) { if (cid) colAddOpen(cid); return; }
  if (t.dataset.colpick) { colPick(t.dataset.colpick); return; }
  if (t.dataset.coledit) { colEdit(t.dataset.coledit); return; }
  if (t.dataset.coldel) {
    if (t.dataset.armed) { saveCols(readCols().filter(function (x) { return x.id !== t.dataset.coldel; })); toast("Collection supprimée"); colWantTab = "cols"; go("/ma-liste"); }
    else { t.dataset.armed = "1"; t.textContent = "Confirmer ?"; setTimeout(function () { if (t.isConnected) { delete t.dataset.armed; t.textContent = "Supprimer"; } }, 3000); }
    return;
  }
  if (t.dataset.colshare) {
    var c = colGet(t.dataset.colshare); if (!c) return;
    var url = location.origin + "/collection/p#" + colEncode(c);
    var data = { title: c.n + " · DramaByM", text: "Ma collection « " + c.n + " » sur DramaByM", url: url };
    var copy = function () { shareCopy(url).then(function () { shareDone(t, "Lien copié"); toast("Lien de la collection copié ✓"); }, function () { toast(url); }); };
    var touch = window.matchMedia && matchMedia("(pointer: coarse)").matches;
    if (navigator.share && touch) navigator.share(data).then(function () { shareDone(t, "Partagé !"); }, function (err) { if (!err || err.name !== "AbortError") copy(); });
    else copy();
    return;
  }
  if (t.hasAttribute("data-colsave")) {
    var sc = colDecode(location.hash.slice(1)); if (!sc) return;
    sc.id = colNewId(); sc.bl = BLMODE ? 1 : 0; sc.at = Date.now(); var l = readCols(); l.unshift(sc);
    if (saveCols(l)) { toast("Collection enregistrée ✓"); go("/collection/" + sc.id); }
    return;
  }
  if (t.dataset.colrm && cid) {
    var box = t.closest(".mlc"), sid = t.dataset.colrm;
    var done = function () { colToggle(cid, sid); toast("Retiré de la collection"); route(true); };
    if (box) { box.classList.add("out"); setTimeout(done, 260); } else done();
    return;
  }
  if (t.dataset.coladd && cid) { colToggle(cid, t.dataset.coladd); var s = byId(t.dataset.coladd); toast("« " + (s ? s.name : "Titre") + " » ajouté"); route(true); setTimeout(function () { var q = $("#colq"); if (q) q.focus(); }, 40); }
});

/* ===== Titre de l'onglet du navigateur selon la page ===== */
var PAGETITLES = { credits: "Crédits", vip: "VIP", series: "Séries", films: "Films", "ma-liste": "Ma liste", collection: "Collection", calendrier: "Calendrier", demande: "Faire une demande", demandes: "Demandes en cours", statut: "Statut des serveurs", parametres: "Paramètres", admin: "Connexion admin", panel: "Panneau admin", headadmin: "Head admin", ajouter: "Ajouter une fiche", motdepasse: "Mot de passe" };
function pageTitle(a, b) {
  var s;
  if (a === "serie") { s = byId(b); return s ? s.name + " · DramaByM" : "DramaByM"; }
  if (a === "modifier") { s = byId(b); return (s ? "Modifier " + s.name : "Modifier une fiche") + " · DramaByM"; }
  if ((a === "recherche" || a === "acteur") && b) return (a === "recherche" ? "« " + b + " »" : b) + " · DramaByM";
  return PAGETITLES[a] ? PAGETITLES[a] + " · DramaByM" : "DramaByM";
}

function route(force) {
  force = force === true;
  BLMODE = blOn();
  if (BLMODE && !blOpen()) { BLMODE = false; go("/", true, true); return; }   /* espace BL coupé par le Head admin */
  if (CATLOADING && !EDITOR && !db.length) { var ap = $("#app"); if (ap) ap.innerHTML = skeletonHTML(); return; }
  var parts = curPath().split("/");
  var a = (parts[1] || "").toLowerCase(), b = parts[2] || "";
  if (a === "recherche" || a === "acteur") { try { b = decodeURIComponent(parts.slice(2).join("/")); } catch (e) { b = parts.slice(2).join("/"); } }

  /* un titre décide de son espace : fiche BL → espace BL, sinon site principal (l'adresse est corrigée sans ajouter d'historique) */
  if ((a === "serie" || a === "modifier") && b) {
    var fx0 = byId(b);
    if (fx0 && !!fx0.bl !== BLMODE) { BLMODE = !!fx0.bl; try { history.replaceState(null, "", blPath("/" + a + "/" + b)); } catch (e) {} }
  }
  if (BLMODE && a === "calendrier") { go("/", true); return; }   /* pas de calendrier dans l'espace BL */

  /* accès : l'admin va partout ; l'uploadeur BL n'ajoute / modifie que des fiches BL, depuis l'espace BL */
  if (a === "ajouter" || a === "modifier") {
    if (!ADMIN) {
      if (!BLUP) { go("/admin", true); return; }
      var fx1 = a === "modifier" ? byId(b) : null;
      if (fx1 && !fx1.bl) { toast("Tu ne peux modifier que les fiches BL"); go("/serie/" + b, true); return; }
      if (!BLMODE) { go("/bl/" + a + (b ? "/" + b : ""), true); return; }
    }
  }
  if ((a === "motdepasse" || a === "panel") && !ADMIN) { go("/admin", true); return; }

  var flip = BLMODE !== lastBL;
  var changed = force || flip || a !== lastPage || a === "serie" || a === "modifier" || a === "acteur" || a === "collection";
  if (a !== lastPage || flip) { filter = ""; langFilter = ""; dlFilter = false; liveFilter = false; miniFilter = ""; newFilter = ""; kdFilter = ""; platFilter = ""; platOpen = false; fOpen = ""; typeFilter = ""; listTab = "list"; calWeek = 0; calType = ""; }
  lastPage = a; lastBL = BLMODE;
  if (flip) { var app0 = $("#app"); if (app0) app0.innerHTML = ""; }   /* on change d'espace : plus de vue ni de filtre de l'autre côté */
  document.body.classList.toggle("bl", BLMODE);
  if (flip || BLMODE) blChrome();

  var q = $("#q");
  if (q) q.placeholder = BLMODE ? "Rechercher un titre BL..." : "Rechercher un titre...";
  $("#sugg").hidden = true;
  $("header.top").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false");
  if (a !== "recherche" && q.value) q.value = "";
  if (a === "recherche" && q.value !== b && document.activeElement !== q) q.value = b;

  var navId = NAVMAP[a];
  if (a === "serie") { var it = byId(b); navId = it && isMovie(it) ? "nav-films" : "nav-series"; }
  document.querySelectorAll("nav a").forEach(function (x) { x.classList.toggle("on", (x.id || x.dataset.nav) === navId); });
  var sb = $("#setbtn"); if (sb) sb.classList.toggle("on", a === "parametres");
  $("#count").innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/></svg><span>' + scoped().length + (scoped().length > 1 ? " FICHES" : " FICHE") + '</span>';

  rerender = null;
  if (a === "serie") viewSerie(b);
  else if (a === "series") { rerender = function () { viewList("Séries", function (s) { return !isMovie(s); }); }; rerender(); }
  else if (a === "films") { rerender = function () { viewList("Films", isMovie); }; rerender(); }
  else if (a === "ma-liste") { rerender = viewMyList; rerender(); }
  else if (a === "collection") { rerender = function () { viewCollection(b); }; rerender(); }
  else if (a === "calendrier") { rerender = viewCalendar; rerender(); }
  else if (a === "acteur") { rerender = function () { viewActor(b); }; rerender(); }
  else if (a === "demande") viewRequest(b, parts[3]);
  else if (a === "demandes") { rerender = viewRequests; rerender(); }
  else if (a === "statut") { rerender = viewStatus; rerender(); }
  else if (a === "recherche") { curQ = b; rerender = function () { viewSearch(curQ); }; rerender(); }
  else if (a === "admin") viewLogin();
  else if (a === "credits") { rerender = viewCredits; rerender(); }
  else if (a === "vip") { rerender = viewVip; rerender(); }
  else if (a === "headadmin") viewHead();
  else if (a === "motdepasse") viewSetPassword(false);
  else if (a === "panel") viewPanel();
  else if (a === "ajouter") viewEditor();
  else if (a === "modifier") viewEditor(b);
  else if (a === "parametres") viewSettings();
  else viewHome();
  document.title = pageTitle(a, b);
  if (BLMODE) document.title = document.title.replace(/DramaByM$/, "DramaByM BL");

  if (changed) {
    window.scrollTo(0, 0);
    var app = $("#app");
    app.classList.remove("enter"); void app.offsetWidth; app.classList.add("enter");
  }
  setTimeout(updRails, 80);
  if (pendingScroll) { pendingScroll = false; setTimeout(scrollSeasons, 60); }
}
window.addEventListener("popstate", function () { route(); });

/* ===== Flèches des rangées (PC) ===== */
function updRails() {
  Array.prototype.forEach.call(document.querySelectorAll(".railwrap"), function (w) {
    var r = w.querySelector(".rail"), p = w.querySelector(".arw.prev"), n = w.querySelector(".arw.next");
    p.classList.toggle("off", r.scrollLeft < 4);
    n.classList.toggle("off", r.scrollLeft + r.clientWidth >= r.scrollWidth - 4);
  });
}
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-rail]"); if (!b) return;
  var r = b.parentNode.querySelector(".rail");
  r.scrollBy({ left: (b.dataset.rail === "next" ? 1 : -1) * Math.round(r.clientWidth * .85), behavior: "smooth" });
});
var railRaf = 0;
document.addEventListener("scroll", function (e) {
  if (railRaf || !(e.target.classList && e.target.classList.contains("rail"))) return;
  railRaf = requestAnimationFrame(function () { railRaf = 0; updRails(); });
}, { capture: true, passive: true });
window.addEventListener("resize", updRails);

/* ===== Recherche : suggestions sous la barre ===== */
function searchHits(q) {
  var n = fold(q) || q.trim().toLowerCase(); if (!n) return [];
  return sortedDb().filter(function (s) { return titleMatch(s, n); });
}
function showSugg(v) {
  var box = $("#sugg"), hits = searchHits(v);
  if (!v.trim()) { box.hidden = true; return; }
  box.innerHTML = hits.length ? hits.slice(0, 6).map(function (s) {
    return '<a class="sg" href="/serie/' + esc(s.id) + '"><span class="sgp">' + (s.poster ? '<img src="' + esc(s.poster) + '" alt="">' : '') + '</span><span class="sgt"><b>' + esc(s.name) + '</b><small>' + esc([isMovie(s) ? "Film" : "Série", s.year].filter(Boolean).join(" · ")) + '</small></span></a>';
  }).join("") + (hits.length > 6 ? '<a class="sg all" href="/recherche/' + encodeURIComponent(v.trim()) + '">Voir les ' + hits.length + ' résultats</a>' : "") : '<p class="sgn">Aucun titre trouvé</p>';
  box.hidden = false;
}
/* Clic sur la barre : on ouvre la page de recherche avec ses filtres, les résultats se mettent à jour en tapant */
function openSearch() {
  if (lastPage === "recherche") return;
  searchBack = curPath();
  curQ = $("#q").value.trim();
  go("/recherche/" + encodeURIComponent(curQ));
}
function liveSearch(v) {
  curQ = v;
  var h = "/recherche/" + encodeURIComponent(v.trim());
  if (lastPage !== "recherche") { searchBack = curPath(); go(h); return; }
  try { history.replaceState(null, "", blPath(h)); } catch (e) {}
  viewSearch(v);
}
$("#q").addEventListener("focus", openSearch);
$("#q").addEventListener("click", openSearch);
$("#q").addEventListener("keydown", function (e) {
  if (e.key === "Enter") this.blur();
  else if (e.key === "Escape") { if (!this.value.trim() && lastPage === "recherche") go(searchBack); this.blur(); }
});
document.addEventListener("click", function (e) { if (!e.target.closest(".search")) $("#sugg").hidden = true; });

/* ===== Événements ===== */
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-resumeclear]")) {
    e.preventDefault();
    if (window.confirm("Effacer tout l'historique « Reprendre » ?\n\nLes films et séries en cours disparaîtront de cette liste. Tes épisodes vus et ta liste ne sont pas touchés.")) { clearResume(); viewHome(); toast("Historique effacé"); }
    return;
  }
  var st = e.target.closest("[data-srctoggle]");
  if (st) { var sb = st.closest(".srcs"), so = sb.classList.toggle("open"); st.setAttribute("aria-expanded", so ? "true" : "false"); return; }
  var rd = e.target.closest("[data-resumedel]");
  if (rd) { e.preventDefault(); e.stopPropagation(); removeResume(rd.dataset.resumedel); viewHome(); return; }
  var t = e.target.closest("[data-resume],[data-watch],[data-movsrc],[data-playep],[data-src],[data-del],[data-list],[data-listtab],[data-seen],[data-seenseason],[data-genre],[data-langf],[data-newf],[data-livef],[data-minif],[data-fopen],[data-kdf],[data-platf],[data-platopen],[data-seasonopen],[data-seasontab],[data-dlf],[data-typef],[data-pick],[data-bulk],[data-dlbulk],[data-dltab],#save,#applytpl,#refreshall,#manual,#manualfilm,#refresh,#copyhash");
  if (!t) return;
  if (t.dataset.resume != null) { e.preventDefault(); resumeWatch(t.dataset.resume); }
  else if (t.dataset.watch != null) {
    var w = byId(t.dataset.watch); if (!w) return;
    if (isMovie(w)) { saveResume(w.id); play(w.sources, w.name, defaultSrc(w.sources), "", null, w.downloads, w.id); }
    else if (!(w.seasons || []).length) toast("Cette fiche n'a pas encore d'épisodes");
    else if (curPath() === "/serie/" + w.id) {
      dlMode = false;
      var secW = $("#seasons"); if (secW) secW.classList.remove("dlmode");
      document.querySelectorAll("[data-dltab]").forEach(function (x) {
        var on = x.dataset.dltab === "watch";
        x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false");
      });
      scrollSeasons();
    }
    else { dlMode = false; pendingScroll = true; go("/serie/" + w.id); }
  }
  else if (t.dataset.movsrc != null) {
    var m = t.dataset.movsrc.split("|"), mv = byId(m[0]);
    if (mv) { saveResume(mv.id); play(mv.sources, mv.name, +m[1], "", null, mv.downloads, mv.id); }
  }
  else if (t.dataset.playep != null) {
    var p = t.dataset.playep.split("|"), s2 = byId(p[0]), se = s2.seasons[+p[1]];
    playEp(s2, +p[1], p[2]);
  }
  else if (t.dataset.src != null) { cur.i = +t.dataset.src; rememberServer(); renderPlayer(); }
  else if (t.dataset.del != null) {
    var fx = byId(t.dataset.del);
    if (fx && !canEditFiche(fx)) return;
    if (fx && !canDeleteFiche(fx)) { toast("Cette fiche contient des liens d'autres admins : seul le Head admin peut la supprimer."); return; }
    if (t.dataset.armed) { journalAdd("del", t.dataset.del, fx ? fx.name : ""); tombAdd(t.dataset.del); db = db.filter(function (x) { return String(x.id) !== t.dataset.del; }); persist(); markDirty(); toast("Fiche supprimée"); go("/"); }
    else { t.dataset.armed = "1"; t.textContent = "Confirmer ?"; setTimeout(function () { if (t.isConnected) { delete t.dataset.armed; t.textContent = "Supprimer"; } }, 3000); }
  }
  else if (t.dataset.list != null) {
    var listOn = toggleList(t.dataset.list);
    t.textContent = listOn ? "✓ Dans ma liste" : "+ Ma liste";
    t.classList.toggle("on", listOn);
    if (listOn) popList(t);
    toast(listOn ? "Ajouté à ma liste" : "Retiré de ma liste");
  }
  else if (t.dataset.seen != null) {
    var sp = t.dataset.seen.split("|"), ss = byId(sp[0]); if (!ss) return;
    var sse = ss.seasons[+sp[1]], sep = sse && (sse.episodes || []).filter(function (x) { return String(x.number) === sp[2]; })[0];
    if (!sep) return;
    setSeen(ss.id, sse, sep, !isSeen(ss.id, sse, sep));
    refreshSeen(ss);
  }
  else if (t.dataset.seenseason != null) {
    var qs = t.dataset.seenseason.split("|"), s3 = byId(qs[0]); if (!s3) return;
    var se3 = s3.seasons[+qs[1]]; if (!se3) return;
    var allSeen = (se3.episodes || []).length > 0 && (se3.episodes || []).every(function (x) { return isSeen(s3.id, se3, x); });
    setSeenMany(s3.id, se3, !allSeen);
    refreshSeen(s3);
  }
  else if (t.dataset.dltab != null) {
    dlMode = t.dataset.dltab === "dl";
    var secEl = $("#seasons"); if (secEl) secEl.classList.toggle("dlmode", dlMode);
    document.querySelectorAll("[data-dltab]").forEach(function (x) {
      var on = (x.dataset.dltab === "dl") === dlMode;
      x.classList.toggle("on", on); x.setAttribute("aria-selected", on ? "true" : "false");
    });
  }
  else if (t.dataset.dlbulk != null) {
    var di = +t.dataset.dlbulk, dbox = document.querySelector('[data-dlbulkta="' + di + '"]'), dfrom = document.querySelector('[data-dlbulkfrom="' + di + '"]');
    var dlines = dbox.value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (!dlines.length) { toast("Colle d'abord un lien par ligne"); return; }
    var deps = draft.seasons[di].episodes, dstart = Math.max(1, parseInt(dfrom.value, 10) || 1), dfirst = deps.length;
    for (var dq = 0; dq < deps.length; dq++) { if (+deps[dq].number >= dstart) { dfirst = dq; break; } }
    var ddone = 0;
    dlines.forEach(function (line, k) {
      var ep = deps[dfirst + k]; if (!ep) return;
      var urls = line.match(/https?:\/\/[^\s;]+/g) || [];
      if (!urls.length) return;
      ep.downloads = urls.length === 1 ? textToSrc(line) : numberDupes(urls.map(function (u) { return { name: hostName(u), url: u }; }));
      ddone++;
    });
    keepOpenDl = di; renderEditor(); keepOpenDl = null;
    toast(ddone + " épisode" + (ddone > 1 ? "s" : "") + " rempli" + (ddone > 1 ? "s" : "") + (dlines.length > deps.length - dfirst ? " (trop de lignes, les derniers sont ignorés)" : ""));
  }
  else if (t.dataset.listtab != null) { listTab = t.dataset.listtab; if (listTab === "seen" && !mlShared) seenCat = seenCatAuto(seenTitles()); if (rerender) rerender(); }
  else if (t.dataset.genre != null) { filter = t.dataset.genre; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.langf != null) { langFilter = t.dataset.langf; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.kdf != null) { kdFilter = t.dataset.kdf; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.seasonopen != null) {
    var sp = t.closest(".seasonpick"), so = sp.classList.toggle("open");
    t.classList.toggle("open", so); t.setAttribute("aria-expanded", so ? "true" : "false");
  }
  else if (t.dataset.seasontab != null) {
    var sti = parseInt(t.dataset.seasontab, 10); seasonSel.i = sti;
    var spk = t.closest(".seasonpick");
    spk.querySelectorAll(".seasonall .chip").forEach(function (b, k) { b.classList.toggle("on", k === sti); b.setAttribute("aria-selected", k === sti ? "true" : "false"); });
    var tg = spk.querySelector(".seasontog"); tg.querySelector(".sl").textContent = t.dataset.nm || t.textContent; var cnE = tg.querySelector(".cnt"); if (cnE) cnE.textContent = t.dataset.cnt || ""; tg.classList.remove("open"); tg.setAttribute("aria-expanded", "false"); spk.classList.remove("open");
    document.querySelectorAll("details.season").forEach(function (d, k) { d.classList.toggle("cur", k === sti); d.open = k === sti; });
  }
  else if (t.dataset.platopen != null) { platOpen = !platOpen; if (rerender) rerender(); }
  else if (t.dataset.platf != null) { platFilter = t.dataset.platf; platOpen = false; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.newf != null) { newFilter = t.dataset.newf; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.fopen != null) {
    fOpen = fOpen === t.dataset.fopen ? "" : t.dataset.fopen; platOpen = false;
    var lf = $("#lsf");
    if (lf && lsCtx) lf.innerHTML = lsFilters(lsList(), lsCtx.title); else if ($("#srroot")) viewSearch(curQ); else if (rerender) rerender();
  }
  else if (t.dataset.minif != null) { miniFilter = t.dataset.minif; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.livef != null) { liveFilter = t.dataset.livef; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.dlf != null) { dlFilter = t.dataset.dlf === "1"; fOpen = ""; if (rerender) rerender(); }
  else if (t.dataset.typef != null) { typeFilter = t.dataset.typef; if (rerender) rerender(); }
  else if (t.dataset.pick != null) pick(t.dataset.pick);
  else if (t.id === "save") saveDraft();
  else if (t.id === "refreshall") refreshAll();
  else if (t.id === "refresh") pick((draft.type === "movie" ? "movie|" + String(draft.id).replace(/^m/, "") : "tv|" + draft.id), draft);
  else if (t.id === "manual") { draft = blank("tv"); renderEditor(); }
  else if (t.id === "manualfilm") { draft = blank("movie"); renderEditor(); }
  else if (t.id === "copyhash") {
    var txt = $("#hashline").textContent;
    try { navigator.clipboard.writeText(txt).then(function () { toast("Ligne copiée"); }, function () { selectNode($("#hashline")); toast("Sélectionnée, copie-la avec Ctrl+C"); }); }
    catch (err) { selectNode($("#hashline")); toast("Sélectionnée, copie-la avec Ctrl+C"); }
  }
  else if (t.dataset.bulk != null) {
    var si = +t.dataset.bulk, box = document.querySelector('[data-bulkta="' + si + '"]'), from = document.querySelector('[data-bulkfrom="' + si + '"]');
    var lines = box.value.split("\n").map(function (l) { return l.trim(); }).filter(Boolean);
    if (!lines.length) { toast("Colle d'abord un lien par ligne"); return; }
    var eps = draft.seasons[si].episodes, start = Math.max(1, parseInt(from.value, 10) || 1);
    var first = 0;
    for (var q = 0; q < eps.length; q++) { if (+eps[q].number >= start) { first = q; break; } first = eps.length; }
    var done = 0;
    lines.forEach(function (line, k) {
      var ep = eps[first + k]; if (!ep) return;
      var urls = line.match(/https?:\/\/[^\s;]+/g) || [];
      if (!urls.length) return;
      var news = urls.length === 1 ? textToSrc(line) : urls.map(function (u) { u = fixVidmoly(u); return { name: hostName(u), url: u }; });
      var cur2 = ep.sources || [];
      news.forEach(function (ns) {
        if (cur2.some(function (o) { return o.url === ns.url; })) return;
        var same = cur2.filter(function (o) { return hostName(o.url) === hostName(ns.url); })[0];
        if (same) same.url = ns.url;
        else cur2.push(ns);
      });
      ep.sources = capSrc(numberDupes(cur2));
      done++;
    });
    keepOpen = si; renderEditor(); keepOpen = null;
    toast(done + " épisode" + (done > 1 ? "s" : "") + " rempli" + (done > 1 ? "s" : "") + (lines.length > eps.length - first ? " (trop de lignes, les derniers sont ignorés)" : ""));
  }
  else if (t.id === "applytpl") {
    var tpls = textToSrc($("#tpl").value);
    if (!tpls.length) { toast("Écris d'abord au moins un modèle de source"); return; }
    draft.seasons.forEach(function (sea) {
      sea.episodes.forEach(function (epi) {
        epi.sources = capSrc(tpls.map(function (x) { var r = { name: x.name, url: x.url.replace(/\{s\}/g, sea.number).replace(/\{e\}/g, epi.number) }; if (x.fansub) r.fansub = x.fansub; return r; }));
      });
    });
    renderEditor(); toast("Sources remplies pour tous les épisodes");
  }
});

/* petit effet quand on ajoute à « Ma liste » : rebond, onde et étincelles */
function popList(b) {
  b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  for (var k = 0; k < 8; k++) { var sp = document.createElement("i"); sp.className = "spark"; sp.style.setProperty("--a", (k * 45) + "deg"); b.appendChild(sp); }
  setTimeout(function () { b.classList.remove("pop"); Array.prototype.forEach.call(b.querySelectorAll(".spark"), function (x) { x.remove(); }); }, 750);
}
function selectNode(n) { try { var r = document.createRange(); r.selectNodeContents(n); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); } catch (e) {} }

function authError(form, msg) {
  var er = (form && form.querySelector && form.querySelector("#autherr")) || $("#autherr");
  er.textContent = msg;
  form.classList.remove("shake"); void form.offsetWidth; form.classList.add("shake");
}

document.addEventListener("submit", function (e) {
  var id = e.target.id;
  if (id === "find") {
    e.preventDefault();
    var q = $("#fq").value.trim(); if (!q) return;
    $("#res").innerHTML = '<p class="note">Recherche…</p>';
    tmdb("/search/multi", { query: q, language: "en-US" }).then(function (r) {
      results = (r.results || []).filter(function (x) { return x.media_type === "tv" || x.media_type === "movie"; }).slice(0, 12);
      renderResults();
      if (!results.length) $("#res").innerHTML = '<p class="note">Aucun résultat.</p>';
    }).catch(function (err) { $("#res").innerHTML = '<p class="note">' + esc(err.message) + '</p>'; });
  } else if (id === "reqform") {
    e.preventDefault();
    var rf = e.target, fd = new FormData(rf);
    if (fd.get("_honey")) return;
    var lastReq = 0; try { lastReq = +localStorage.getItem("noir.reqAt") || 0; } catch (er) {}
    if (!ADMIN && Date.now() - lastReq < 30000) { authError(rf, "Patiente quelques secondes avant d'envoyer une autre demande"); return; }
    if (reqToday() >= reqMax()) { authError(rf, reqLimitMsg()); return; }
    if (!reqSel || String(fd.get("titre") || "").trim() !== reqSel.fill) { authError(rf, "Choisis ton titre dans la liste TMDB avant d'envoyer la demande."); var ti = $("#reqtitre"); if (ti) { ti.focus(); reqSuggest(ti.value, true); } return; }
    var rb = rf.querySelector("button[type=submit]"); rb.disabled = true; rb.textContent = "Envoi…";
    var titre = String(fd.get("titre") || "").trim();
    var emailErr = null, vid = ADMIN ? "adm" + Math.random().toString(16).slice(2, 7) : visitorId();   /* admin : ID « adm… » différent à chaque fois, jamais limité */
    var sendMail = function () { return fetch(REQ_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({
      _subject: (isVip() ? "[VIP · 12 h max] " : "") + (fd.get("bl") ? "[BL] " : "") + "DramaByM : demande « " + titre + " »", _captcha: "false", _template: "table",
      "Priorité": isVip() ? "VIP : à traiter sous 12 h" : "Normale", "Discord": String(fd.get("discord") || "").trim() || "non renseigné", "ID": vid, "Titre": titre, "Espace": fd.get("bl") ? "BL" : "Site principal", "Demande": ({ stream: "Streaming", dl: "Téléchargement", both: "Streaming + téléchargement" })[String(fd.get("type"))] || "Streaming", "Date de sortie": String(fd.get("date") || "").trim(),
      "Type": reqSel.media === "movie" ? "Film" : "Série", "Origine": reqSel.origin || "", "Titre anglais": reqSel.en || "", "Titre original": reqSel.orig || "",
      "Lien TMDB": "https://www.themoviedb.org/" + (reqSel.media === "movie" ? "movie/" : "tv/") + reqSel.id
    }) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok || j.success === false || j.success === "false") throw new Error(String(j.message || "refusé par le service")); });
    }).then(function () { return true; }, function (err) { emailErr = err; return false; }); };
    var discP = notifyDiscord({ vid: vid, kind: "request", titre: titre, media: reqSel.media, tmdbId: reqSel.id, date: String(fd.get("date") || "").trim(), origin: reqSel.origin || "", en: reqSel.en || "", orig: reqSel.orig || "", poster: reqSel.poster || "", demande: String(fd.get("type") || "stream"), bl: !!fd.get("bl"), vip: isVip(), discord: String(fd.get("discord") || "").trim() });
    discP.then(function (d) {
      if (d === "limit") {
        try { localStorage.setItem("noir.reqDay", JSON.stringify({ d: todayKey(), n: reqMax() })); } catch (er) {}
        var le = new Error(reqLimitMsg()); le.limit = true; throw le;
      }
      return sendMail().then(function (m) { if (!m && !d) throw emailErr || new Error("réessaie dans un moment."); });
    }).then(function () {
      try { localStorage.setItem("noir.reqAt", String(Date.now())); } catch (er) {}
      bumpReq();
      try { myReqAdd({ title: titre, media: reqSel && reqSel.media, tmdb: reqSel && reqSel.id, bl: !!fd.get("bl") }); } catch (er) {}
      $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>Merci</h1><p class="lead">Ta demande est bien envoyée. ' + (isVip() ? 'En tant que VIP, elle sera traitée en 12 h maximum.' : 'Je l\'ajoute dès que possible.') + '</p><div class="row"><a class="btn" href="/">Retour à l\'accueil</a><a class="btn ghost" href="/demande">Une autre demande</a></div></div></div>';
    }).catch(function (err) {
      rb.disabled = false; rb.textContent = "Envoyer";
      var m = err && err.message ? err.message : "";
      if (err && err.limit) { authError(rf, m); return; }
      authError(rf, "L'envoi a échoué : " + (err instanceof TypeError ? "connexion impossible (ouvre le site depuis son adresse en ligne, pas depuis le fichier sur ton ordinateur)." : (m || "réessaie dans un moment.")));
    });
  } else if (id === "login") {
    e.preventDefault();
    var pwv = $("#pw").value;
    var ph = pwHash(pwv), hit = "", unlock = false;
    if (adminHashes().indexOf(ph) > -1) { hit = ph; unlock = true; }
    else if (CONFIG.HEAD_HASH && pwHash("head:" + pwv) === CONFIG.HEAD_HASH) { hit = CONFIG.HEAD_HASH; unlock = true; }
    else if (blHashes().indexOf(ph) > -1) hit = ph;   /* uploadeur BL */
    if (!hit) { $("#pw").value = ""; authError(e.target, "Mot de passe incorrect"); return; }
    if (!pfAllowed(pfRole(hit))) { $("#pw").value = ""; authError(e.target, "Ton profil n'a pas accès à ce compte."); return; }   /* liste blanche */
    if (unlock) unlockToken(pwv).then(function () { loginAdmin(false, hit); });
    else loginAdmin(false, hit);
  } else if (id === "setpw") {
    e.preventDefault();
    if (!ADMIN) return;
    var p1 = $("#pw1").value, p2 = $("#pw2").value;
    if (p1.length < 6) { authError(e.target, "6 caractères minimum"); return; }
    if (p1 !== p2) { authError(e.target, "Les deux mots de passe sont différents"); return; }
    var h = pwHash(p1);
    try { localStorage.setItem(PWSTORE, h); } catch (err) {}
    viewPasswordDone(h);
  }
});

document.addEventListener("input", function (e) {
  var t = e.target;
  if (t.id === "q") {
    var qv = t.value; clearTimeout(window._liveT);
    window._liveT = setTimeout(function () { liveSearch(qv); }, 140);
    return;
  }
  if (!draft) return;
  if (t.dataset.bl != null) { draft.bl = !!t.checked; return; }
  if (t.dataset.lang) {
    var set = (draft.langs || []).filter(function (x) { return x !== t.dataset.lang; });
    if (t.checked) set.push(t.dataset.lang);
    draft.langs = set;
    return;
  }
  if (t.dataset.f) {
    var f = t.dataset.f, val = t.value;
    if (f === "genres") draft.genres = val.split(",").map(function (x) { return x.trim(); }).filter(Boolean);
    else if (f === "cast") { var oldIds = {}; (draft.cast || []).forEach(function (c) { if (c && c.id) oldIds[c.name] = c.id; }); draft.cast = val.split("\n").map(function (l) { var p = l.split(/\s+[—-]\s+/), nm = p[0].trim(); if (!nm) return null; var o = { name: nm, character: (p[1] || "").trim() }; if (oldIds[nm]) o.id = oldIds[nm]; return o; }).filter(Boolean); }
    else if (f === "sources") draft.sources = capSrc(textToSrc(val));
    else if (f === "downloads") draft.downloads = textToSrc(val);
    else { draft[f] = val; if (f === "poster") draft.posterCustom = !!val.trim(); }
  } else if (t.dataset.s != null) {
    draft.seasons[+t.dataset.s].episodes[+t.dataset.e].sources = capSrc(textToSrc(t.value));
  } else if (t.dataset.dlseason != null) {
    draft.seasons[+t.dataset.dlseason].downloads = textToSrc(t.value);
  } else if (t.dataset.dls != null) {
    draft.seasons[+t.dataset.dls].episodes[+t.dataset.dle].downloads = textToSrc(t.value);
  }
});


/* Quand on quitte un champ de téléchargement, la qualité et la taille sont mises en forme dans le champ */
document.addEventListener("focusout", function (e) {
  var t = e.target;
  if (!draft || !t || t.tagName !== "TEXTAREA") return;
  if (t.dataset.f === "sources" || t.dataset.s != null) { var o2 = textToSrc(t.value); if (o2.length) { var tx = srcToText(o2); if (tx !== t.value) t.value = tx; } return; }
  if (!(t.dataset.f === "downloads" || t.dataset.dlseason != null || t.dataset.dls != null)) return;
  var out = t.value.split("\n").map(tidySrcLine).join("\n");
  if (out !== t.value) t.value = out;
});

/* ===== Plein écran : réglage du format (Normal / Zoom / Étirer), barre visible 5 s ===== */
var FITKEY = "noir.fit", fitMode = "normal", barTimer = null, fsOn = false;
try { var sf = localStorage.getItem(FITKEY); if (sf === "zoom" || sf === "stretch") fitMode = sf; } catch (e) {}

/* Plein écran déclenché par le bouton du lecteur embarqué (l'iframe elle-même), pas par notre bouton */
function embedFs() {
  var fe = document.fullscreenElement || document.webkitFullscreenElement, f = $("#pframe");
  return !!(fe && f && fe !== f && f.contains(fe));
}
var lastFsExit = 0;
function inFullscreen() {
  var fsEl = document.fullscreenElement || document.webkitFullscreenElement;
  return !!(fsEl && fsEl === $("#pframe")) || $("#player").classList.contains("wide");
}
/* L'iframe est cross-origin : on ne peut pas toucher à la vidéo, on étire donc l'iframe entière.
   On suppose une vidéo 16:9 (cas normal) qui laisse des bandes noires dans l'iframe. */
function applyFit() {
  var st = $("#pstage"), fr = $("#pframe");
  var on = inFullscreen() && !embedFs(), W = fr.clientWidth, H = fr.clientHeight, r = 16 / 9, sx = 1, sy = 1;
  if (on && W && H && fitMode !== "normal") {
    if (W / H >= r) { sx = W / (H * r); sy = fitMode === "zoom" ? sx : 1; }
    else { sy = H / (W / r); sx = fitMode === "zoom" ? sy : 1; }
  }
  st.style.transform = "";
  var ifr = st.querySelector("iframe");
  if (ifr) { ifr.style.transformOrigin = "center center"; ifr.style.transform = (sx === 1 && sy === 1) ? "" : "scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")"; }
  Array.prototype.forEach.call(document.querySelectorAll("#fsbar [data-fit]"), function (b) {
    var o = b.dataset.fit === fitMode; b.classList.toggle("on", o); b.setAttribute("aria-pressed", o ? "true" : "false");
  });
}
function hideBar() {
  clearTimeout(barTimer);
  $("#pframe").classList.remove("bar");
  /* rend le focus à la page : le prochain toucher dans la vidéo déclenchera « blur » et réaffichera la barre */
  try { var ae = document.activeElement; if (ae && ae.tagName === "IFRAME") ae.blur(); window.focus(); } catch (e) {}
}
function showBar() {
  if (!fsOn) return;
  $("#pframe").classList.add("bar");
  clearTimeout(barTimer);
  barTimer = setTimeout(hideBar, 5000);
}
/* rotation auto : on passe en paysage en entrant en plein écran, et on rend la main en sortant
   (l'API n'est pas dispo partout, ex. iPhone/Safari : on ignore alors sans erreur) */
function lockLandscape() {
  try {
    var o = window.screen && screen.orientation;
    if (o && o.lock) { var p = o.lock("landscape"); if (p && p.catch) p.catch(function () {}); }
  } catch (e) {}
}
function unlockOrientation() {
  try { var o = window.screen && screen.orientation; if (o && o.unlock) o.unlock(); } catch (e) {}
}
function syncFs() {
  if (embedFs()) { applyFit(); return; }
  var on = inFullscreen() && $("#player").open !== false;
  var fr = $("#pframe");
  if (on === fsOn) { applyFit(); return; }
  fsOn = on;
  fr.classList.toggle("fsui", on);
  if (on) lockLandscape(); else unlockOrientation();
  applyFit();
  if (on) showBar(); else { clearTimeout(barTimer); fr.classList.remove("bar"); }
}
$("#fsbar").addEventListener("click", function (e) {
  var b = e.target.closest("[data-fit]"); if (!b) return;
  fitMode = b.dataset.fit;
  try { localStorage.setItem(FITKEY, fitMode); } catch (err) {}
  applyFit(); showBar();
});
["pointermove", "pointerdown", "touchstart"].forEach(function (ev) {
  $("#fsbar").addEventListener(ev, function () { if (fsOn) showBar(); }, { passive: true });
});
["pointerenter", "pointerdown", "touchstart"].forEach(function (ev) {
  $("#fswake").addEventListener(ev, function () { showBar(); }, { passive: true });
});
/* un toucher dans la vidéo fait perdre le focus à la page : on réaffiche la barre */
window.addEventListener("blur", function () {
  if (fsOn && !$("#pframe").classList.contains("bar") && document.activeElement && document.activeElement.tagName === "IFRAME") showBar();
});
window.addEventListener("resize", applyFit);
window.addEventListener("orientationchange", function () { setTimeout(applyFit, 250); });

$("#burger").addEventListener("click", function () {
  var o = $("header.top").classList.toggle("open");
  this.setAttribute("aria-expanded", o ? "true" : "false");
});
$("#pclose").addEventListener("click", closePlayer);
$("#pfold").addEventListener("click", function () { var b = $("#pbar"), o = b.classList.toggle("open"); this.setAttribute("aria-expanded", o ? "true" : "false"); sortPbar(); });
$("#pdemande").addEventListener("click", function () { closePlayer(); });
$("#pdemande2").addEventListener("click", function () { closePlayer(); });
$("#pdl").addEventListener("click", function (e) { if (e.target.closest("[data-reqdl]")) closePlayer(); });
$("#pprev").addEventListener("click", function () { if (cur.nav && cur.nav.prev) cur.nav.prev(); });
$("#pnext").addEventListener("click", function () { if (cur.nav && cur.nav.next) { markCurSeen(); cur.nav.next(); } });
$("#pfull").addEventListener("click", toggleFull);
function onFsChange() {
  var fe = document.fullscreenElement || document.webkitFullscreenElement;
  if (!fe) lastFsExit = Date.now();
  if (!$("#player").classList.contains("wide") && !embedFs()) setFullLbl(fe === $("#pframe"));
  syncFs();
}
document.addEventListener("fullscreenchange", onFsChange);
document.addEventListener("webkitfullscreenchange", onFsChange);
$("#player").addEventListener("click", function (e) { if (e.target === this) closePlayer(); });
$("#player").addEventListener("close", function () { watchToken++; clearTimeout(watchTimer); stopLoading(); closeEps(); clearInterval(tipTimer); document.documentElement.classList.remove("lock"); $("#pstage").innerHTML = ""; syncFs(); });

/* Fichier publié : en mode privé, les liens de téléchargement en sont retirés */
function stripDl(list) {
  list.forEach(function (x) {
    delete x.downloads;
    (x.seasons || []).forEach(function (se) { delete se.downloads; (se.episodes || []).forEach(function (ep) { delete ep.downloads; }); });
  });
  return list;
}
function saveJson(obj, name) {
  var a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
/* ===== Publication directe sur GitHub (sans re-uploader catalog.json) ===== */
var GHTOKEY = "noir.ghtoken", GHREPOKEY = "noir.ghrepo";
function ghToken() { try { return localStorage.getItem(GHTOKEY) || ""; } catch (e) { return ""; } }
function ghRepo() { var r = CONFIG.GITHUB_REPO || ""; if (!r) { try { r = localStorage.getItem(GHREPOKEY) || ""; } catch (e) {} } return r; }
/* Appels GitHub fiables : on réessaie tout seul (coupure réseau, « Failed to fetch », erreur 5xx, limite de débit) au lieu d'échouer une fois sur deux */
function ghFetch(url, opt, n) {
  n = n || 0;
  var pause = function (ms) { return new Promise(function (res) { setTimeout(res, ms); }); };
  var steps = [700, 1800, 3500, 6000];
  return fetch(url, opt).then(function (r) {
    if (r.ok || n >= steps.length) return r;
    if (r.status >= 500 || r.status === 429) return pause(steps[n]).then(function () { return ghFetch(url, opt, n + 1); });
    if (r.status === 403) {
      var ra = +(r.headers && r.headers.get ? r.headers.get("retry-after") : 0) || 0;
      return r.clone().text().then(function (t) {
        if (ra || /rate limit|abuse|secondary/i.test(t)) return pause(Math.min(ra ? ra * 1000 : steps[n], 15000)).then(function () { return ghFetch(url, opt, n + 1); });
        return r;
      }, function () { return r; });
    }
    return r;
  }, function (err) {
    if (n >= steps.length) throw err;
    return pause(steps[n]).then(function () { return ghFetch(url, opt, n + 1); });
  });
}
function ghMsg(e) {
  if (e instanceof TypeError) return "connexion instable avec GitHub (réseau coupé ou trop lent)";
  return e && e.message ? e.message : "GitHub";
}
function ghErr(r) {
  var m = r.status === 401 ? "Jeton GitHub refusé (expiré ou faux)"
    : r.status === 403 ? "GitHub refuse l'accès (droits du jeton, ou trop d'envois d'affilée : attends une minute)"
    : r.status === 404 ? "Dépôt ou branche introuvable (vérifie le nom et les droits « Contents : Read and write »)"
    : r.status === 409 || r.status === 422 ? "Conflit : le fichier a changé entre-temps, réessaie"
    : "Erreur GitHub " + r.status;
  var e = new Error(m); e.status = r.status; return e;
}
function ghHeaders(extra) {
  var h = { Authorization: "Bearer " + ghToken(), Accept: "application/vnd.github+json" };
  Object.keys(extra || {}).forEach(function (k) { h[k] = extra[k]; });
  return h;
}
function ghPublish(obj, tried, opts) {
  var gi = ghParse(ghRepo());
  if (!gi || !ghToken()) return Promise.reject(new Error("GitHub non lié"));
  var url = ghUrl(gi);
  var backupSrc = null;
  /* 1) on lit les suppressions déjà publiées, 2) on les applique au catalogue qu'on s'apprête à envoyer (une vieille copie locale ne peut plus rien ressusciter) */
  return ghFetch(url + "?ref=" + encodeURIComponent(gi.branch), { headers: ghHeaders({ Accept: "application/vnd.github.raw+json" }), cache: "no-store" }).then(function (r) {
    if (r.status === 404) return {};
    if (!r.ok) throw ghErr(r);
    return r.json();
  }).then(function (remote) {
    backupSrc = remote;
    var t = finalTombs({ links: (remote && remote.deletedLinks) || [], fiches: (remote && remote.deletedFiches) || [] });
    if (obj.series) {
      /* le fichier envoyé = ma copie + tout ce que l'autre admin a publié entre-temps (fiches, saisons, épisodes, liens) */
      var rs = Array.isArray(remote) ? remote : (remote && remote.series) || [];
      rs.forEach(function (r) {
        if (r && r.id) normalize(r);
        if (!r || !r.id || t.fiches.indexOf(String(r.id)) > -1) return;
        var l = null; obj.series.forEach(function (x) { if (String(x.id) === String(r.id)) l = x; });
        if (!l) obj.series.push(JSON.parse(JSON.stringify(r))); else mergeFiche(l, r);
      });
      obj.series = pruneList(obj.series, t).list;
    }
    obj.deletedLinks = t.links; obj.deletedFiches = t.fiches;
    if (remote && remote.team && (!TEAM || (+remote.team.at || 0) > (+TEAM.at || 0))) obj.team = remote.team; else if (TEAM) obj.team = TEAM;
    if (remote && remote.credits && typeof remote.credits.text === "string" && (!CREDITS || (+remote.credits.at || 0) > (+CREDITS.at || 0))) obj.credits = remote.credits; else if (CREDITS) obj.credits = CREDITS;
    if (remote && remote.vip && Array.isArray(remote.vip.items) && (!VIPREG || (+remote.vip.at || 0) > (+VIPREG.at || 0))) obj.vip = remote.vip; else if (VIPREG) obj.vip = VIPREG;
    if (remote && remote.hero && Array.isArray(remote.hero.ids) && (!HERO || (+remote.hero.at || 0) > (+HERO.at || 0))) obj.hero = remote.hero; else if (HERO) obj.hero = HERO;
    if (remote && remote.calx && Array.isArray(remote.calx.items) && (!CALX || (+remote.calx.at || 0) > (+CALX.at || 0))) obj.calx = remote.calx; else if (CALX) obj.calx = CALX;
    if (remote && remote.announce && typeof remote.announce === "object" && (!ANN || (+remote.announce.at || 0) > (+ANN.at || 0))) obj.announce = remote.announce; else if (ANN) obj.announce = ANN;
    if (remote && remote.inbox && Array.isArray(remote.inbox.items) && (+remote.inbox.at || 0) > (+INBOX.at || 0)) obj.inbox = remote.inbox; else if (INBOX && INBOX.at) obj.inbox = INBOX;
    if (remote && remote.requests && (+remote.requests.at || 0) > (+REQS.at || 0)) obj.requests = remote.requests;
    else if (REQS.at) {
      /* on garde aussi les demandes arrivées toutes seules (auto) depuis ma dernière modification de la liste */
      var rq = { items: REQS.items.slice(), at: REQS.at };
      ((remote && remote.requests && remote.requests.items) || []).forEach(function (r) { if (r && r.auto && (+r.at || 0) > (+REQS.at || 0) && !rq.items.some(function (x) { return x.id === r.id; })) rq.items.push(r); });
      obj.requests = rq;
    }
    if (remote && remote.avatars && Array.isArray(remote.avatars.items) && (+remote.avatars.at || 0) > (+AVT.at || 0)) obj.avatars = remote.avatars; else if (AVT.at) obj.avatars = AVT;
    if (remote && remote.founder && (+remote.founder.at || 0) > (+FND.at || 0)) obj.founder = remote.founder; else if (FND.at) obj.founder = FND;
    if (remote && remote.hosts && (+remote.hosts.at || 0) > (+STAT.at || 0)) obj.hosts = remote.hosts; else if (STAT.at) obj.hosts = STAT;
    var rps = remote && remote.settings;
    if (rps && "player" in rps && (+rps.playerAt || 0) > (+SETTINGS.playerAt || 0) && obj.settings) { obj.settings.player = rps.player; obj.settings.playerAt = rps.playerAt; }
    if (rps && Array.isArray(rps.order) && (+rps.orderAt || 0) > (+SETTINGS.orderAt || 0) && obj.settings) { obj.settings.order = rps.order; obj.settings.orderAt = rps.orderAt; }
    if (rps && (+rps.adsAt || 0) > (+SETTINGS.adsAt || 0) && obj.settings) { obj.settings.ads = rps.ads === "off" ? "off" : "on"; obj.settings.adsAt = rps.adsAt; }
    if (rps && (+rps.trailersAt || 0) > (+SETTINGS.trailersAt || 0) && obj.settings) { obj.settings.trailers = rps.trailers === "off" ? "off" : "on"; obj.settings.trailersAt = rps.trailersAt; }
    if (rps && vmValidTld(rps.vidmolyTld) && (+rps.vidmolyTldAt || 0) > (+SETTINGS.vidmolyTldAt || 0) && obj.settings) { obj.settings.vidmolyTld = rps.vidmolyTld; obj.settings.vidmolyTldAt = rps.vidmolyTldAt; }
    if (rps && (+rps.blAt || 0) > (+SETTINGS.blAt || 0) && obj.settings) { obj.settings.bl = rps.bl === "off" ? "off" : "on"; obj.settings.blAt = rps.blAt; }
    if (remote && !Array.isArray(remote) && remote.journal) { journalMerge(remote.journal); var jm = journalList(); if (jm.length) obj.journal = jm; }
    var rfa = Math.max(+(remote && remote.refreshAt) || 0, +readJSON(RFKEY, 0) || 0); if (rfa) obj.refreshAt = rfa;
    return ghFetch(url + "?ref=" + encodeURIComponent(gi.branch), { headers: ghHeaders(), cache: "no-store" });
  }).then(function (r) {
    if (r.status === 404) return null;
    if (!r.ok) throw ghErr(r);
    return r.json();
  }).then(function (cur) {
    return ghBackup(gi, backupSrc, tried, opts).then(function () { return cur; });
  }).then(function (cur) {
    /* JSON compact : ~40 % plus léger à envoyer (moins de coupures sur une connexion lente) */
    var body = { message: "Mise à jour du catalogue (" + myId() + ")", content: btoa(unescape(encodeURIComponent(JSON.stringify(obj)))), branch: gi.branch };
    if (cur && cur.sha) body.sha = cur.sha;
    return ghFetch(url, { method: "PUT", headers: ghHeaders({ "Content-Type": "application/json" }), body: JSON.stringify(body) });
  }).then(function (r) {
    if (!r.ok) {
      var e = ghErr(r), n = tried || 0;
      /* GitHub refuse d'écrire si la branche a bougé pendant l'envoi : on attend un peu (de plus en plus), on relit la version en ligne, on fusionne et on renvoie */
      if ((r.status === 409 || r.status === 422) && n < 5) return new Promise(function (res) { setTimeout(res, 800 * (n + 1)); }).then(function () { return ghPublish(obj, n + 1, opts); });
      throw e;
    }
    return r.json().then(function (j) { setTimeout(function () { bkPrune(gi); }, 6000); return j; });
  });
}
function ghPull() {
  var gi = ghParse(ghRepo());
  if (!gi || !ghToken()) { toast("Lie d'abord ton dépôt avec « GitHub »"); return; }
  toast("Récupération depuis GitHub…");
  fetch(ghUrl(gi) + "?ref=" + encodeURIComponent(gi.branch), { headers: ghHeaders({ Accept: "application/vnd.github.raw+json" }), cache: "no-store" })
    .then(function (r) { if (!r.ok) throw ghErr(r); return r.json(); })
    .then(function (data) { importCatalogData(data, "Catalogue récupéré depuis GitHub (tes liens sont conservés)"); })
    .catch(function (e) { toast(e && e.message ? e.message : "Impossible de lire le catalogue sur GitHub"); });
}
$("#btn-gh").addEventListener("click", function () {
  var r = window.prompt("Dépôt GitHub du site, au format pseudo/depot (ou pseudo/depot@branche).\nLaisse vide pour délier.", ghRepo());
  if (r == null) return;
  r = r.trim();
  if (r && !ghParse(r)) { toast("Format invalide : écris pseudo/depot"); return; }
  var t = r ? window.prompt("Colle ton jeton GitHub (droit « Contents : Read and write » sur ce dépôt uniquement).\nLaisse vide pour garder l'actuel.", "") : "";
  try {
    if (!r) { localStorage.removeItem(GHREPOKEY); localStorage.removeItem(GHTOKEY); toast("GitHub délié : « Publier » télécharge de nouveau le fichier"); return; }
    if (!CONFIG.GITHUB_REPO) localStorage.setItem(GHREPOKEY, r);
    if (t && t.trim()) localStorage.setItem(GHTOKEY, t.trim());
  } catch (e) {}
  toast(ghToken() ? "GitHub lié : « Publier » envoie directement catalog.json" : "Dépôt enregistré, il manque le jeton");
  if (curPath() === "/panel") viewPanel();
  blConnPaint();
});
function buildCatalogObj() {
  var priv = SETTINGS.downloads === "private";
  var list = JSON.parse(JSON.stringify(BLUP ? db.filter(function (x) { return x.bl; }) : db));
  if (priv) stripDl(list);
  var tt = finalTombs(null);
  var obj = { settings: { downloads: SETTINGS.downloads }, series: list, deletedLinks: tt.links, deletedFiches: tt.fiches };
  if (SETTINGS.player != null) { obj.settings.player = SETTINGS.player; obj.settings.playerAt = SETTINGS.playerAt || 0; }
  if (Array.isArray(SETTINGS.order)) { obj.settings.order = SETTINGS.order; obj.settings.orderAt = SETTINGS.orderAt || 0; }
  if (SETTINGS.adsAt) { obj.settings.ads = adsOn() ? "on" : "off"; obj.settings.adsAt = SETTINGS.adsAt; }
  if (SETTINGS.trailersAt) { obj.settings.trailers = trailersOn() ? "on" : "off"; obj.settings.trailersAt = SETTINGS.trailersAt; }
  if (vmValidTld(SETTINGS.vidmolyTld)) { obj.settings.vidmolyTld = SETTINGS.vidmolyTld; obj.settings.vidmolyTldAt = SETTINGS.vidmolyTldAt || 0; }
  if (SETTINGS.blAt) { obj.settings.bl = blEnabled() ? "on" : "off"; obj.settings.blAt = SETTINGS.blAt; }
  var rf0 = +readJSON(RFKEY, 0) || 0; if (rf0) obj.refreshAt = rf0;
  if (TEAM) obj.team = TEAM;
  if (CREDITS) obj.credits = CREDITS;
  if (VIPREG) obj.vip = VIPREG;
  if (HERO) obj.hero = HERO;
  if (CALX) obj.calx = CALX;
  if (ANN) obj.announce = ANN;
  if (INBOX && INBOX.at) obj.inbox = INBOX;
  if (REQS.at) obj.requests = REQS;
  if (AVT.at) obj.avatars = AVT;
  if (FND.at) obj.founder = FND;
  if (STAT.at) obj.hosts = STAT;
  var jl = journalList(); if (jl.length) obj.journal = jl;
  return obj;
}
function afterPublish(obj) {
  rtombSave({ links: obj.deletedLinks || [], fiches: obj.deletedFiches || [] });
  tombSave([]); linkTombSave([]); reviveClear();
  var pp = pruneList(db, curTombs()); if (pp.changed) { db = pp.list; persist(); }
}
/* Synchro automatique : chaque enregistrement est envoyé sur GitHub (après fusion avec ce que l'autre admin a publié), et chaque admin relit le catalogue toutes les 30 s */
function autoSyncOn() { return EDITOR && readJSON("noir.autosync", true) !== false && !!ghRepo() && !!ghToken(); }
var syncTimer = null, syncBusy = false, syncAgain = false;
function markDirty() { if (!autoSyncOn()) return; clearTimeout(syncTimer); syncTimer = setTimeout(runAutoSync, 2500); }
function runAutoSync() {
  if (syncBusy) { syncAgain = true; return; }
  syncBusy = true;
  var obj = buildCatalogObj();
  ghPublish(obj).then(function () {
    afterPublish(obj); syncBusy = false; toast("Synchronisé ✓");
    if (syncAgain) { syncAgain = false; markDirty(); } else setTimeout(pollCatalog, 800);
  }).catch(function (e) { syncBusy = false; toast("Synchro impossible (" + ghMsg(e) + ") : clique sur « Publier »"); });
}
$("#btn-export").addEventListener("click", function () {
  var priv = SETTINGS.downloads === "private";
  var obj = buildCatalogObj();
  var download = function () { saveJson(obj, "catalog.json"); };
  if (ghRepo() && ghToken()) {
    toast("Publication sur GitHub…");
    ghPublish(obj, 0, { manual: true }).then(function () {
      afterPublish(obj);
      toast("Publié sur GitHub ✓" + (priv ? " (liens de téléchargement retirés)" : "") + (CONFIG.GITHUB_REPO ? " Les visiteurs le voient dans quelques secondes." : " Visible après le redéploiement de GitHub Pages (environ 1 minute)."));
    }).catch(function (e) { download(); toast(ghMsg(e) + " : catalog.json téléchargé à la place"); });
    return;
  }
  download();
  toast("catalog.json téléchargé" + (priv ? " (téléchargements privés : liens retirés)" : "") + " : mets-le à côté de index.html sur ton hébergement. Astuce : lie ton dépôt avec « GitHub » pour publier en un clic.");
});
document.addEventListener("click", function (e) {
  if (e.target.closest("[data-reload]")) { location.reload(); return; }
  if (e.target.closest("[data-preview]")) { if (!REAL_ADMIN) return; e.preventDefault(); setPreview(true); go("/"); route(true); return; }
  if (e.target.closest("#preview-quit")) { e.preventDefault(); setPreview(false); go("/panel"); route(true); return; }
});
document.addEventListener("click", function (e) {
  if (!ADMIN) return;
  var t = e.target.closest("[data-setdl]");
  if (t) {
    SETTINGS.downloads = t.dataset.setdl === "private" ? "private" : "public";
    saveSettings(); viewPanel();
    toast("Téléchargements : " + (SETTINGS.downloads === "private" ? "privé" : "public") + ". Publie le catalogue pour l'appliquer aux visiteurs.");
    return;
  }
  var tt2 = e.target.closest("[data-settrailers]");
  if (tt2) {
    if (!isHead()) return;
    SETTINGS.trailers = tt2.dataset.settrailers === "off" ? "off" : "on"; SETTINGS.trailersAt = Date.now(); saveSettings(); viewPanel();
    toast("Bandes-annonces : " + (trailersOn() ? "activées" : "désactivées") + (autoSyncOn() ? " pour tout le monde" : ". Clique sur « Publier » pour l'appliquer aux visiteurs."));
    markDirty(); return;
  }
  var ad = e.target.closest("[data-avdel]");
  if (ad) {
    if (!isHead()) return;
    AVT = { items: AVT.items.filter(function (x) { return x.id !== ad.dataset.avdel; }), at: Date.now() }; avSave(); avRefresh(); viewPanel(); markDirty();
    toast("Photo retirée" + (autoSyncOn() ? "" : ". Clique sur « Publier » pour l'appliquer.")); return;
  }
  var tb = e.target.closest("[data-setbl]");
  if (tb) {
    if (!isHead()) return;
    SETTINGS.bl = tb.dataset.setbl === "off" ? "off" : "on"; SETTINGS.blAt = Date.now(); saveSettings(); applyPrefs(); viewPanel();
    toast("Espace BL : " + (blEnabled() ? "activé" : "désactivé") + (autoSyncOn() ? " pour tout le monde" : ". Clique sur « Publier » pour l'appliquer aux visiteurs."));
    markDirty(); return;
  }
  var ta = e.target.closest("[data-setads]");
  if (ta) {
    if (!isHead()) return;
    SETTINGS.ads = ta.dataset.setads === "off" ? "off" : "on"; SETTINGS.adsAt = Date.now(); saveSettings(); viewPanel();
    toast("Pub : " + (adsOn() ? "activée" : "désactivée") + (autoSyncOn() ? " pour tout le monde" : ". Clique sur « Publier » pour l'appliquer aux visiteurs."));
    markDirty(); return;
  }
  var c = e.target.closest("[data-clickid]");
  if (c) { var el = document.getElementById(c.dataset.clickid); if (el) el.click(); return; }
  if (e.target.id === "btn-pull") { ghPull(); return; }
  var mv = e.target.closest("[data-srcup],[data-srcdown]");
  if (mv) {
    if (!isHead()) return;
    var row = mv.closest(".srcrow"), lst = row && row.parentNode; if (!lst) return;
    if (mv.hasAttribute("data-srcup")) { if (row.previousElementSibling) lst.insertBefore(row, row.previousElementSibling); }
    else if (row.nextElementSibling) lst.insertBefore(row.nextElementSibling, row);
    Array.prototype.forEach.call(lst.querySelectorAll(".srcn"), function (b, k) { b.textContent = k + 1; });
    return;
  }
  if (e.target.id === "src-order-save") {
    if (!isHead()) return;
    SETTINGS.order = Array.prototype.map.call(document.querySelectorAll("#srclist .srcrow"), function (r) { return r.dataset.name; });
    SETTINGS.orderAt = Date.now(); saveSettings();
    toast(autoSyncOn() ? "Ordre des sources enregistré pour tout le monde" : "Ordre des sources enregistré. Clique sur « Publier » pour l'appliquer à tout le monde.");
    markDirty(); return;
  }
  if (e.target.id === "src-order-reset") {
    if (!isHead()) return;
    SETTINGS.order = []; SETTINGS.orderAt = Date.now(); saveSettings();
    toast(autoSyncOn() ? "Ordre réinitialisé pour tout le monde" : "Ordre réinitialisé. Clique sur « Publier » pour l'appliquer.");
    markDirty(); if (curPath() === "/panel") viewPanel(); return;
  }
  var vmc = e.target.closest ? e.target.closest("[data-vmtld]") : null;
  if (vmc) { var vi = $("#vm-tld"); if (vi) vi.value = vmc.dataset.vmtld; return; }
  if (e.target.id === "vm-apply") {
    if (!ADMIN) return;
    var tld = String(($("#vm-tld") || {}).value || "").trim().toLowerCase().replace(/^\.+/, "");
    if (!vmValidTld(tld)) { toast("Domaine invalide (exemple : org, live, me)"); return; }
    var nb = Object.keys(vmCount()).reduce(function (t, k) { return t + (k === tld ? 0 : vmCount()[k]); }, 0);
    if (!nb && vmTld() === tld) { toast("Tout est déjà en ." + tld); return; }
    if (!window.confirm("Remplacer le domaine de " + nb + " lien" + (nb > 1 ? "s" : "") + " Vidmoly par vidmoly." + tld + " ?\n\nLes nouveaux uploads utiliseront aussi ." + tld + ".")) return;
    var done = vmBulkTld(tld);
    SETTINGS.vidmolyTld = tld; SETTINGS.vidmolyTldAt = Date.now(); saveSettings();
    if (done) { persist(); journalAdd("edit", "", "Domaine Vidmoly : ." + tld, done + " lien" + (done > 1 ? "s" : "")); }
    toast(done + " lien" + (done > 1 ? "s" : "") + " passé" + (done > 1 ? "s" : "") + " en vidmoly." + tld + (autoSyncOn() ? ". Publication automatique en cours" : ". Clique sur « Publier » pour l'appliquer à tout le monde."));
    markDirty(); if (curPath() === "/panel") viewPanel(); return;
  }
  if (e.target.id === "def-player-save") {
    if (!isHead()) return;
    var sel = $("#def-player"); if (!sel) return;
    SETTINGS.player = sel.value === "__auto__" ? "" : sel.value; SETTINGS.playerAt = Date.now(); saveSettings();
    toast(autoSyncOn() ? "Lecteur par défaut enregistré pour tout le monde" : "Lecteur par défaut enregistré. Clique sur « Publier » pour l'appliquer à tout le monde.");
    markDirty(); return;
  }
  if (e.target.id === "btn-autosync") {
    var on = readJSON("noir.autosync", true) !== false;
    try { localStorage.setItem("noir.autosync", JSON.stringify(!on)); } catch (er) {}
    toast(!on ? (ghRepo() && ghToken() ? "Synchro auto activée : tes enregistrements sont publiés tout seuls" : "Synchro auto activée, mais lie d'abord GitHub") : "Synchro auto coupée : il faut cliquer sur « Publier »");
    if (curPath() === "/panel") viewPanel();
    return;
  }
  if (e.target.id === "btn-forcerefresh") {
    if (!isHead()) return;
    if (!(ghRepo() && ghToken())) { toast("Lie d'abord GitHub : le signal passe par catalog.json"); return; }
    if (!window.confirm("Tous les admins vont recharger leur page (ceux qui sont en train d'éditer une fiche attendent d'avoir fini).\n\nLe catalogue va être publié maintenant. Continuer ?")) return;
    var now = Date.now();
    try { localStorage.setItem(RFKEY, JSON.stringify(now)); localStorage.setItem(RFSEEN, JSON.stringify(now)); } catch (er) {}
    $("#btn-export").click();
    return;
  }
  if (e.target.id === "btn-backup") { saveJson({ settings: { downloads: SETTINGS.downloads }, series: db }, "catalog-sauvegarde.json"); toast("Sauvegarde complète téléchargée (avec les liens)"); }
});
/* Import : si le fichier n'a pas de liens de téléchargement, on garde ceux déjà présents */
function keepDl(n, o) {
  if (!n.downloads.length) n.downloads = o.downloads || [];
  (n.seasons || []).forEach(function (se) {
    var os = (o.seasons || []).filter(function (x) { return x.number === se.number; })[0];
    if (!os) return;
    if (!se.downloads.length) se.downloads = os.downloads || [];
    (se.episodes || []).forEach(function (ep) {
      var oe = (os.episodes || []).filter(function (x) { return x.number === ep.number; })[0];
      if (oe && !ep.downloads.length) ep.downloads = oe.downloads || [];
    });
  });
}
function importCatalogData(data, label) {
  ingestRemoteTombs(data);
  if (data && !Array.isArray(data) && Array.isArray(data.series)) data = data.series;
  if (!Array.isArray(data)) throw 0;
  data.forEach(function (s) { if (!s || !s.id || !s.name) return; normalize(s); var i = -1; db.forEach(function (x, k) { if (String(x.id) === String(s.id)) i = k; }); if (i > -1) { keepDl(s, db[i]); mergeOwn(db[i], s, true); db[i] = s; } else { mergeOwn(null, s, true); db.push(s); tombDrop(s.id); } });
  var pi = pruneList(db, curTombs()); db = pi.list;
  persist(); markDirty(); toast(label || "Catalogue importé"); route(true);
}
$("#btn-import").addEventListener("click", function () { $("#file").click(); });
$("#file").addEventListener("change", function () {
  var f = this.files[0]; if (!f) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      importCatalogData(JSON.parse(r.result));
    } catch (e) { toast("Fichier invalide"); }
  };
  r.readAsText(f); this.value = "";
});
$("#btn-key").addEventListener("click", function () {
  var k = window.prompt("Colle ton jeton TMDB");
  if (!k || !k.trim()) return;
  k = k.trim();
  try { localStorage.setItem(KEYSTORE, k); toast("Clé enregistrée sur ce navigateur"); } catch (e) {}
  blConnPaint();
  if (BLUP) return;
  if (!window.crypto || !crypto.subtle) return;
  var p = window.prompt("Pour que le site retienne la clé sur tous tes appareils, retape ton mot de passe admin (ou annule).");
  if (!p) return;
  if (adminHashes().indexOf(pwHash(p)) < 0) { toast("Mot de passe incorrect, la clé reste seulement sur ce navigateur"); return; }
  encToken(k, p).then(function (blob) {
    $("#app").innerHTML = '<div class="wrap"><div class="authbox"><h1>Clé TMDB retenue</h1>' +
      '<p class="lead">Colle cette ligne dans le fichier assets/config.js, dans CONFIG (à la place de la ligne TOKEN_ENC existante), puis remets le fichier en ligne. Ensuite la clé se débloque toute seule quand tu te connectes en admin, sur n\'importe quel appareil. Elle est chiffrée : personne ne peut la lire.</p>' +
      '<pre class="code" id="hashline">TOKEN_ENC: "' + esc(blob) + '",</pre>' +
      '<div class="row"><button class="btn ghost" type="button" id="copyhash">Copier la ligne</button><a class="btn" href="/">Continuer</a></div></div></div>';
  }).catch(function () { toast("Impossible de chiffrer la clé ici (ouvre le site en https)"); });
});
document.addEventListener("change", function (e) {   /* panneau admin : ajout d'une ou plusieurs photos de profil */
  var t = e.target; if (!t || t.id !== "avfile") return;
  var files = Array.prototype.slice.call(t.files || []); t.value = "";
  if (!files.length || !isHead()) return;
  var gi = ghParse(ghRepo());
  if (!gi || !ghToken()) { toast("Lie d'abord GitHub (volet admin) pour envoyer les photos"); return; }
  var base = (($("#avname") || {}).value || "").replace(/\s+/g, " ").trim().slice(0, 20), cat = ($("#avcat") || {}).value || "x";
  var stamp = Date.now(), done = 0, failed = "";
  var one = function (f, i) {
    var nm = base ? (files.length > 1 ? base + " " + (i + 1) : base) : (f.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Photo");
    return cropToJpeg(f, 256, .86).then(function (data) {
      var id = "a" + stamp.toString(36) + (i < 10 ? "0" : "") + i, path = "avatars/" + id + ".jpg";
      return fetch("https://api.github.com/repos/" + gi.repo + "/contents/" + path, { method: "PUT", headers: ghHeaders({ "Content-Type": "application/json" }), body: JSON.stringify({ message: "Photo de profil : " + nm, content: data.split(",")[1], branch: gi.branch }) }).then(function (r) {
        if (!r.ok) throw ghErr(r);
        AVT = { items: AVT.items.concat([{ id: id, name: nm, cat: cat, src: "https://raw.githubusercontent.com/" + gi.repo + "/" + gi.branch + "/" + path }]), at: Date.now() };
        avSave(); done++;
      });
    });
  };
  /* une par une : GitHub refuse les envois simultanés sur la même branche */
  var chain = Promise.resolve();
  files.forEach(function (f, i) {
    chain = chain.then(function () {
      if (failed) return;
      toast("Envoi de la photo " + (i + 1) + "/" + files.length + "…");
      return one(f, i).catch(function (er) { failed = (er && er.message ? er.message : "Impossible d'ajouter la photo") + " (" + f.name + ")"; });
    });
  });
  chain.then(function () {
    if (done) { avRefresh(); viewPanel(); markDirty(); }
    toast(failed ? (done ? done + " photo" + (done > 1 ? "s ajoutées" : " ajoutée") + ", puis erreur : " : "") + failed : done + " photo" + (done > 1 ? "s ajoutées" : " ajoutée"));
  });
});
/* Vu : changer de catégorie, abandonner / reprendre une série (avant le clic sur la ligne, qui ouvre la fiche) */
document.addEventListener("click", function (e) {
  var d = e.target.closest ? e.target.closest("[data-drop],[data-seencat],[data-mlview]") : null; if (!d) return;
  e.preventDefault(); e.stopPropagation();
  if (d.dataset.mlview) { mlViewSet(d.dataset.mlview); if ($("#mlroot")) mlPatch(true); return; }
  if (d.dataset.seencat) { seenCat = d.dataset.seencat; if ($("#mlroot")) mlPatch(true); return; }
  setDropped(d.dataset.drop, d.dataset.on === "1");
  toast(d.dataset.on === "1" ? "Rangé dans « Abandonnés »" : "Remis « En cours de visionnage »");
  if ($("#mlroot")) mlPatch(true);
}, true);
/* Onglet BL : confirmation avant d'entrer dans l'espace BL */
document.addEventListener("click", function (e) {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  var l = e.target.closest ? e.target.closest('a[href="/bl"]') : null;
  if (!l || BLMODE) return;
  var d = $("#bldlg"); if (!d || !d.showModal) return;
  e.preventDefault(); e.stopPropagation();
  $("header.top").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false");
  if (!d.open) d.showModal();
}, true);
$("#bl-go").addEventListener("click", function () { $("#bldlg").close(); go("/bl"); });
$("#bl-stay").addEventListener("click", function () { $("#bldlg").close(); });
$("#bldlg").addEventListener("click", function (e) { if (e.target === this) this.close(); });
document.addEventListener("click", function (e) {   /* boutons du bloc « uploadeur BL » : ils déclenchent les vrais boutons du volet */
  var t = e.target.closest ? e.target.closest("[data-blconn]") : null;
  if (!t || !BLUP || !/^btn-(key|gh)$/.test(t.dataset.blconn)) return;
  var el = document.getElementById(t.dataset.blconn); if (el) el.click();
});
$("#btn-quit").addEventListener("click", function () {
  try { localStorage.removeItem("noir.admin"); } catch (e) {}
  location.href = "/";
});

/* ===== Volet admin (pied de page) : ouvre / ferme le panneau latéral ===== */
(function () {
  var vo = $("#volet"), btn = $("#btn-volet"), timer;
  if (!vo || !btn) return;
  function open() {
    if (!ADMIN && !BLUP) return;
    vo.classList.toggle("blup", BLUP);   /* uploadeur BL : volet réduit à Clé TMDB et GitHub */
    clearTimeout(timer);
    var h = $("#vo-head"); if (h) h.hidden = !isHead();
    vo.hidden = false; void vo.offsetWidth; vo.classList.add("show");
    btn.setAttribute("aria-expanded", "true");
    document.documentElement.classList.add("lock");
  }
  function close() {
    if (vo.hidden) return;
    vo.classList.remove("show"); btn.setAttribute("aria-expanded", "false");
    document.documentElement.classList.remove("lock");
    timer = setTimeout(function () { vo.hidden = true; }, 380);
  }
  btn.addEventListener("click", open);
  vo.addEventListener("click", function (e) {
    if (e.target.closest("[data-voletclose]") || e.target.closest(".vo-item")) close();
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
})();

/* ===== Message d'accueil et copie ===== */
var WELKEY = "noir.welcome";
function openWelcome() { var d = $("#welcome"); if (d.showModal && !d.open) d.showModal(); }
function closeWelcome() { var d = $("#welcome"); if (d.open) d.close(); }
$("#welcome-ok").addEventListener("click", closeWelcome);
$("#welcome").addEventListener("click", function (e) { if (e.target === this || e.target.closest("a[href]")) closeWelcome(); });
$("#welcome").addEventListener("close", function () { try { localStorage.setItem(WELKEY, "1"); } catch (e) {} });
$("#btn-info").addEventListener("click", openWelcome);

/* Installer le site comme une application (Chrome, Edge, Android : bouton direct ; iPhone/iPad : explication) */
var deferredInstall = null, btnInstall = $("#btn-install");
var isStandalone = (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
if (isStandalone) document.documentElement.classList.add("standalone");
var isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
function showInstall(on) { if (btnInstall) btnInstall.hidden = !on; }
if (!isStandalone) {
  if (isIOS) showInstall(true);
  window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); deferredInstall = e; showInstall(true); });
  btnInstall.addEventListener("click", function () {
    if (deferredInstall) {
      deferredInstall.prompt();
      deferredInstall.userChoice.then(function () { deferredInstall = null; showInstall(false); });
    } else if (isIOS) {
      window.alert("Pour installer DramaByM sur iPhone ou iPad :\n\n1. Ouvre le site dans Safari\n2. Touche le bouton Partager\n3. Choisis « Sur l'écran d'accueil »");
    }
  });
}
window.addEventListener("appinstalled", function () { deferredInstall = null; showInstall(false); toast("Application installée"); });
/* Bandeau « Installer l'appli » : proposé à chaque ouverture du site, après le message d'accueil. La croix ou « Plus tard » le ferme jusqu'à la prochaine ouverture. */
var pwaBox = $("#pwa"), pwaClosed = false;
function pwaShow() {
  if (pwaClosed || isStandalone || !(deferredInstall || isIOS)) return;
  if ($("#welcome").open) return;
  if (!deferredInstall && isIOS) { $("#pwa-p").textContent = "Touche le bouton Partager de Safari, puis « Sur l'écran d'accueil » pour ajouter l'application web DramaByM à ton écran d'accueil."; $("#pwa-go").hidden = true; }
  pwaBox.hidden = false;
}
function pwaHide() { pwaClosed = true; pwaBox.hidden = true; }
$("#pwa-x").addEventListener("click", pwaHide);
$("#pwa-later").addEventListener("click", pwaHide);
$("#pwa-go").addEventListener("click", function () { if (btnInstall) btnInstall.click(); pwaHide(); });
$("#welcome").addEventListener("close", function () { setTimeout(pwaShow, 600); });
window.addEventListener("beforeinstallprompt", function () { setTimeout(pwaShow, 1500); });
window.addEventListener("appinstalled", pwaHide);
setTimeout(pwaShow, 2500);

/* Pseudo Discord des uploadeurs : petite bulle près du lien, avec bouton Copier */
function discClose() { var p = document.getElementById("discpop"); if (p) p.remove(); Array.prototype.forEach.call(document.querySelectorAll(".upd[aria-expanded=true]"), function (x) { x.setAttribute("aria-expanded", "false"); }); }
document.addEventListener("click", function (e) {
  var d = e.target.closest ? e.target.closest("[data-disc]") : null;
  if (!d) { if (!(e.target.closest && e.target.closest("#discpop"))) discClose(); return; }
  var was = d.getAttribute("aria-expanded") === "true"; discClose(); if (was) return;
  var p = document.createElement("div"); p.className = "discpop"; p.id = "discpop"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "Pseudo Discord");
  p.innerHTML = '<span>Discord</span><b>' + esc(d.dataset.disc) + '</b><button type="button" class="btn small ghost" data-copy="' + esc(d.dataset.disc) + '">Copier</button>';
  document.body.appendChild(p); d.setAttribute("aria-expanded", "true");
  var r = d.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight;
  p.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
  p.style.top = (r.top - h - 10 > 8 ? r.top - h - 10 : r.bottom + 10) + "px";
});
document.addEventListener("keydown", function (e) { if (e.key === "Escape") discClose(); });
window.addEventListener("scroll", discClose, { passive: true });
document.addEventListener("click", function (e) {
  var b = e.target.closest("[data-copy]"); if (!b) return;
  var txt = b.dataset.copy;
  try { navigator.clipboard.writeText(txt).then(function () { toast("Copié : " + txt); }, function () { toast(txt); }); } catch (err) { toast(txt); }
});

/* Les visiteurs voient le catalogue publié dans catalog.json, à côté de index.html */
function ghParse(spec) {
  var m = String(spec || "").trim().match(/^([\w.-]+\/[\w.-]+)(?:@(.+))?$/);
  return m ? { repo: m[1], branch: m[2] || CONFIG.GITHUB_BRANCH || "main" } : null;
}
function ghUrl(gi) { return "https://api.github.com/repos/" + gi.repo + "/contents/" + encodeURI(CONFIG.GITHUB_PATH || "catalog.json"); }
var CATFAIL = false, CATERR = "", CATCACHE = "noir.catcache", CATLOADING = true;
/* Vérifie qu'on a bien reçu un catalogue (et pas une page d'erreur, ni la fiche base64 de l'API GitHub) */
function catShape(d) {
  if (Array.isArray(d) || (d && Array.isArray(d.series))) return d;
  if (d && typeof d.content === "string" && d.encoding === "base64") {
    try { return catShape(JSON.parse(decodeURIComponent(escape(atob(d.content.replace(/\s/g, "")))))); } catch (e) {}
  }
  throw new Error("catalogue invalide");
}
function fetchCatalogData() {
  /* Plusieurs sources dans l'ordre, pour qu'un navigateur qui bloque l'une (bloqueur de pub, limite GitHub, réseau, VPN) passe par une autre */
  var tmo = function (p, ms) { return new Promise(function (ok, ko) { var t = setTimeout(function () { ko(new Error("timeout")); }, ms); p.then(function (v) { clearTimeout(t); ok(v); }, function (e) { clearTimeout(t); ko(e); }); }); };
  var jget = function (url, opt) { return tmo(fetch(url, opt).then(function (r) { if (!r.ok) throw new Error("http " + r.status); return r.json(); }), 8000); };
  var local = function () { return jget("/catalog.json?v=" + Date.now(), { cache: "no-store" }); };
  var gi = ghParse(CONFIG.GITHUB_REPO || (EDITOR ? ghRepo() : ""));
  var chain = [];
  if (gi) {
    var hd = EDITOR && ghToken() ? ghHeaders({ Accept: "application/vnd.github.raw+json" }) : { Accept: "application/vnd.github.raw+json" };
    chain.push(function () { return jget(ghUrl(gi) + "?ref=" + encodeURIComponent(gi.branch), { headers: hd, cache: "no-store" }); });
    /* sans limite de requêtes, contrairement à api.github.com */
    chain.push(function () { return jget("https://raw.githubusercontent.com/" + gi.repo + "/" + encodeURIComponent(gi.branch) + "/" + encodeURI(CONFIG.GITHUB_PATH || "catalog.json") + "?v=" + Math.floor(Date.now() / 60000), { cache: "no-store" }); });
  }
  chain.push(local);
  var good = function (d) {
    d = catShape(d);
    if (!EDITOR && !(Array.isArray(d) ? d : d.series).length) throw new Error("catalogue vide");
    return d;
  };
  var done = function (d) {
    CATFAIL = false;
    if (!EDITOR) { try { localStorage.setItem(CATCACHE, JSON.stringify(d)); } catch (e) {} }
    return d;
  };
  var fail = function (e) {
    var c = !EDITOR ? readJSON(CATCACHE, null) : null;
    if (c) { try { return good(c); } catch (e2) {} }
    CATFAIL = true; CATERR = "réseau : " + (e && e.message); throw e;
  };
  if (EDITOR) {
    /* admin ou uploadeur BL : dans l'ordre, GitHub d'abord (copie la plus fraîche) */
    var i = 0, next = function () {
      return chain[i++]().then(good).catch(function (e) { if (i < chain.length) return next(); throw e; });
    };
    return next().then(done, fail);
  }
  /* visiteur : toutes les sources en même temps, la première bonne réponse gagne (plus d'attente sur une source qui traîne) */
  var fns = chain.slice(), lastIdx = fns.length - 1;
  var lateLocal = fns[lastIdx]; fns[lastIdx] = function () { return new Promise(function (r) { setTimeout(r, gi ? 2500 : 0); }).then(lateLocal); };
  return new Promise(function (ok, ko) {
    var left = fns.length, lastErr = null;
    fns.forEach(function (f) {
      f().then(good).then(ok, function (e) { lastErr = e; if (--left === 0) ko(lastErr); });
    });
  }).then(done, fail);
}
/* Fiches supprimées ici mais pas encore publiées : on ne les ressuscite pas à la synchro */
var DELKEY = "noir.deleted";
function tombs() { var t = readJSON(DELKEY, []); return Array.isArray(t) ? t : []; }
function tombSave(t) { try { localStorage.setItem(DELKEY, JSON.stringify(t)); } catch (e) {} }
function tombAdd(id) { var t = tombs(); id = String(id); if (t.indexOf(id) < 0) { t.push(id); tombSave(t); } }
function tombDrop(id) {
  var t = tombs(); id = String(id);
  if (t.indexOf(id) > -1) tombSave(t.filter(function (x) { return x !== id; }));
  var r = rtomb(); if (r.fiches.indexOf(id) > -1) { r.fiches = r.fiches.filter(function (x) { return x !== id; }); rtombSave(r); reviveAdd("F" + id); }
}

/* Suppressions PARTAGÉES : elles sont publiées dans catalog.json (deletedLinks / deletedFiches).
   Ainsi un autre admin qui rafraîchit ou publie avec une vieille copie locale ne ressuscite plus ce que le Head admin a supprimé. */
var RTKEY = "noir.remoteTombs", REVKEY = "noir.revived";
function rtomb() { var t = readJSON(RTKEY, null); return t && typeof t === "object" ? { links: t.links || [], fiches: (t.fiches || []).map(String) } : { links: [], fiches: [] }; }
function rtombSave(t) { try { localStorage.setItem(RTKEY, JSON.stringify(t)); } catch (e) {} }
function revived() { var t = readJSON(REVKEY, []); return Array.isArray(t) ? t : []; }
function reviveAdd(k) { var r = revived(); if (r.indexOf(k) < 0) { r.push(k); try { localStorage.setItem(REVKEY, JSON.stringify(r)); } catch (e) {} } }
function reviveClear() { try { localStorage.removeItem(REVKEY); } catch (e) {} }
function uniq(a) { var o = {}, out = []; a.forEach(function (x) { if (!o[x]) { o[x] = 1; out.push(x); } }); return out; }
function lkey(fid, url) { return String(fid) + "\t" + url; }
function isRevivedEntry(e, rv) {
  if (rv.indexOf(e) > -1) return true;
  if (e.indexOf("\t") < 0) return rv.some(function (k) { return k.slice(-(e.length + 1)) === "\t" + e; });   /* ancien format : juste l'URL */
  return false;
}
function allLinkTombs() { return uniq(linkTombs().concat(rtomb().links)); }
function allFicheTombs() { return uniq(tombs().concat(rtomb().fiches)); }
function curTombs() { return { links: allLinkTombs(), fiches: allFicheTombs() }; }
function isLinkDead(fid, url, list) { list = list || allLinkTombs(); return list.indexOf(lkey(fid, url)) > -1 || list.indexOf(url) > -1; }
function reviveLink(fid, url) {
  var k = lkey(fid, url), keep = function (e) { return e !== k && e !== url; };
  linkTombSave(linkTombs().filter(keep));
  var r = rtomb(); r.links = r.links.filter(keep); rtombSave(r);
  reviveAdd(k);
}
/* Tombes à publier = celles déjà en ligne + les miennes, moins ce que j'ai volontairement remis */
function finalTombs(remote) {
  remote = remote || {}; var rv = revived();
  return {
    links: uniq(linkTombs().concat(rtomb().links, remote.links || [])).filter(function (e) { return !isRevivedEntry(e, rv); }),
    fiches: uniq(tombs().concat(rtomb().fiches, (remote.fiches || []).map(String))).filter(function (i) { return rv.indexOf("F" + i) < 0; })
  };
}
/* Signal « rafraîchir tous les admins » : le Head admin met une date dans catalog.json (refreshAt), les autres rechargent la page quand ils la voient */
var RFKEY = "noir.refreshAt", RFSEEN = "noir.refreshSeen";
function checkRefreshSignal(data) {
  if (!EDITOR || !data || Array.isArray(data)) return false;
  var at = +data.refreshAt || 0; if (!at) return false;
  var seen = readJSON(RFSEEN, null);
  if (seen != null && at <= +seen) return false;
  if (draft || teamEditing || heroEditing) return false;   /* je suis en train d'éditer une fiche : on ne perd rien, on réessaie plus tard */
  try { localStorage.setItem(RFSEEN, JSON.stringify(at)); } catch (e) {}
  if (seen == null) return false;
  toast("Mise à jour demandée par le Head admin : rechargement…");
  setTimeout(function () { location.reload(); }, 1200);
  return true;
}
function ingestRemoteTombs(data) {
  journalIngest(data);
  if (!data || Array.isArray(data) || (!("deletedLinks" in data) && !("deletedFiches" in data))) return;
  var rv = revived();
  rtombSave({
    links: (data.deletedLinks || []).filter(function (e) { return !isRevivedEntry(e, rv); }),
    fiches: (data.deletedFiches || []).map(String).filter(function (i) { return rv.indexOf("F" + i) < 0; })
  });
}
function pruneFiche(f, t) {
  var ch = false;
  var p = function (o, k) {
    if (!o || !o[k]) return;
    var n = o[k].filter(function (x) { return !(x && x.url && isLinkDead(f.id, x.url, t.links)); });
    if (n.length !== o[k].length) { o[k] = n; ch = true; }
  };
  var cap = function (o) { if (o && o.sources && o.sources.length > MAX_SRC) { o.sources = o.sources.slice(0, MAX_SRC); ch = true; } };   /* maximum 4 sources par film / épisode */
  p(f, "sources"); p(f, "downloads"); cap(f);
  (f.seasons || []).forEach(function (se) { p(se, "downloads"); (se.episodes || []).forEach(function (ep) { p(ep, "sources"); p(ep, "downloads"); cap(ep); }); });
  return ch;
}
function pruneList(list, t) {
  var ch = false;
  var out = list.filter(function (f) { if (t.fiches.indexOf(String(f.id)) > -1) { ch = true; return false; } return true; });
  out.forEach(function (f) { if (pruneFiche(f, t)) ch = true; });
  return { list: out, changed: ch };
}

/* Synchro admin : ajoute à ta copie locale les fiches, saisons, épisodes et liens publiés par les autres admins.
   Rien n'est retiré ni écrasé : tes modifications non publiées restent intactes. */
/* Liens supprimés ici (même ceux d'un autre admin) : la synchro ne les remet pas tant que ce n'est pas publié */
var DELLINKKEY = "noir.deletedlinks";
function linkTombs() { var t = readJSON(DELLINKKEY, []); return Array.isArray(t) ? t : []; }
function linkTombSave(t) { try { localStorage.setItem(DELLINKKEY, JSON.stringify(t)); } catch (e) {} }
function allUrls(f) {
  var out = [];
  var add = function (a) { (a || []).forEach(function (x) { if (x && x.url) out.push(x.url); }); };
  if (!f) return out;
  add(f.sources); add(f.downloads);
  (f.seasons || []).forEach(function (se) {
    add(se.downloads);
    (se.episodes || []).forEach(function (ep) { add(ep.sources); add(ep.downloads); });
  });
  return out;
}
function noteRemovedLinks(oldF, newF) {
  var keep = {}; allUrls(newF).forEach(function (u) { keep[u] = 1; });
  var gone = allUrls(oldF).filter(function (u) { return !keep[u]; });
  if (!gone.length) return;
  var t = linkTombs();
  gone.forEach(function (u) { var k = lkey(oldF.id, u); if (t.indexOf(k) < 0) t.push(k); });
  linkTombSave(t);
}
/* Une copie locale peut ne pas avoir la liste (sources / downloads) que la version en ligne a : on la crée au lieu de planter */
function ensureArr(o, k, rv) { if (o && Array.isArray(rv) && rv.length && !Array.isArray(o[k])) o[k] = []; }
function addMissingLinks(local, remote, fid) {
  if (!Array.isArray(local)) return false;
  var me = myId(), ch = false, dead = allLinkTombs();
  (remote || []).forEach(function (r) {
    if (!r || !r.url || r.by === me || findUrl(local, r.url) || isLinkDead(fid, r.url, dead)) return;
    local.push(r); ch = true;
  });
  return ch;
}
/* Sources d'un film / épisode : l'ordre publié passe en premier, puis les miennes pas encore publiées, le tout limité à 3 */
function syncSources(local, remote, fid) {
  if (!Array.isArray(local)) return false;
  var dead = allLinkTombs(), out = [];
  (remote || []).forEach(function (r) {
    if (!r || !r.url || isLinkDead(fid, r.url, dead) || findUrl(out, r.url)) return;
    out.push(findUrl(local, r.url) || r);
  });
  (local || []).forEach(function (x) { if (x && x.url && !isLinkDead(fid, x.url, dead) && !findUrl(out, x.url)) out.push(x); });
  out = out.slice(0, MAX_SRC);
  var same = out.length === local.length && out.every(function (x, i) { return local[i] === x; });
  if (same) return false;
  local.length = 0; out.forEach(function (x) { local.push(x); });
  return true;
}
function mergeFiche(l, r) {
  var ch = false, fid = l.id;
  if ((+r.updatedAt || 0) > (+l.updatedAt || 0)) {   /* fiche modifiée plus récemment par l'autre admin : on prend ses infos (les liens se fusionnent plus bas) */
    Object.keys(r).forEach(function (k) { if (k === "sources" || k === "downloads" || k === "seasons" || k === "trend") return; l[k] = r[k]; });
    ch = true;
  }
  /* affiche choisie avec la règle anglais / langue originale : elle remplace une ancienne affiche française */
  if (r.posterV >= 2 && !(l.posterV >= 2) && r.poster && r.poster !== l.poster && !customPoster(l)) { l.poster = r.poster; l.posterV = r.posterV; ch = true; }
  ensureArr(l, "sources", r.sources); ensureArr(l, "downloads", r.downloads);
  ch = syncSources(l.sources, r.sources, fid) || ch;
  ch = addMissingLinks(l.downloads, r.downloads, fid) || ch;
  (r.seasons || []).forEach(function (rs) {
    var ls = null; (l.seasons || []).forEach(function (x) { if (x.number === rs.number) ls = x; });
    if (!ls) { (l.seasons = l.seasons || []).push(rs); ch = true; return; }
    ensureArr(ls, "downloads", rs.downloads);
    ch = addMissingLinks(ls.downloads, rs.downloads, fid) || ch;
    (rs.episodes || []).forEach(function (re) {
      var le = null; (ls.episodes || []).forEach(function (x) { if (x.number === re.number) le = x; });
      if (!le) { (ls.episodes = ls.episodes || []).push(re); ch = true; return; }
      ensureArr(le, "sources", re.sources); ensureArr(le, "downloads", re.downloads);
      ch = syncSources(le.sources, re.sources, fid) || ch;
      ch = addMissingLinks(le.downloads, re.downloads, fid) || ch;
    });
  });
  return ch;
}
function mergeRemote(data) {
  var dead = allFicheTombs(), ch = false;
  data.forEach(function (s) {
    if (!s || !s.id || !s.name || dead.indexOf(String(s.id)) > -1) return;
    var l = byId(s.id);
    if (!l) { db.push(s); ch = true; } else if (mergeFiche(l, s)) ch = true;
  });
  return ch;
}
function loadCatalog() { return loadCatalogCore().then(notifRefresh, notifRefresh); }
function loadCatalogCore() {
  if (PREVIEW) return Promise.resolve();
  return fetchCatalogData().then(function (data) {
    var st = null, raw = data, safe = function (f) { try { f(); } catch (e) { CATERR = "traitement : " + (e && e.message); } };
    if (EDITOR) safe(function () { ingestRemoteTombs(raw); checkRefreshSignal(raw); });
    if (data && !Array.isArray(data) && Array.isArray(data.series)) { st = data.settings || null; data = data.series; }
    if (!Array.isArray(data)) return;
    /* Visiteur : les fiches passent AVANT le reste, et chaque étape est isolée (un souci sur la bannière, l'équipe, etc. ne doit jamais vider le catalogue) */
    var list = [];
    data.forEach(function (x) { try { list.push(normalize(x)); } catch (e) { CATERR = "fiche : " + (e && e.message); } });
    data = list;
    var priv = !!(st && st.downloads === "private");
    if (!EDITOR) db = data;
    if (!ADMIN) SETTINGS.downloads = priv ? "private" : "public";
    safe(function () { adoptTeam(raw); }); safe(function () { adoptHero(raw); }); safe(function () { adoptCalx(raw); }); safe(function () { adoptReqs(raw); }); safe(function () { adoptAvatars(raw); }); safe(function () { adoptFounder(raw); }); safe(function () { adoptStat(raw); }); safe(function () { adoptAnnounce(raw); }); safe(function () { adoptInbox(raw); }); safe(function () { adoptCredits(raw); }); safe(function () { adoptVip(raw); });
    safe(function () { adoptPlayer(st); });
    if (!EDITOR) { /* déjà posé plus haut */ }
    else if (!db.length) {
      db = data; persist();
      if (ADMIN && !readJSON(SETKEY, null)) { SETTINGS.downloads = priv ? "private" : "public"; saveSettings(); }
    } else {
      var chg = mergeRemote(data);
      var pr = pruneList(db, curTombs());   /* retire de ma copie locale ce qui a été supprimé en ligne */
      if (pr.changed) { db = pr.list; chg = true; }
      if (chg) persist();
    }
  }).catch(function (e) { if (!CATERR) CATERR = String(e && e.message || e); });
}

/* Admin : met à jour toutes les fiches venant de TMDB (infos, affiches, distribution, saisons, épisodes).
   Gardés tels quels : sources, liens de téléchargement, langues, date d'ajout, score tendance,
   ainsi que les saisons et épisodes ajoutés à la main qui ont des sources ou des liens. */
var refreshingAll = false;
function isTmdbFiche(s) { return isMovie(s) ? /^m\d+$/.test(String(s.id)) : /^\d+$/.test(String(s.id)); }
/* Affiche modifiée à la main : cochée dans l'éditeur, ou lien qui ne vient pas de TMDB. TMDB ne doit jamais la remplacer. */
function customPoster(s) { return !!s && (s.posterCustom === true || (!!s.poster && String(s.poster).indexOf(IMG) !== 0)); }
function filled(v) { return Array.isArray(v) ? v.length > 0 : (v !== "" && v != null && v !== 0); }
function hasContent(x) { return !!((x.sources && x.sources.length) || (x.downloads && x.downloads.length)); }

function tmdbFresh(s) {
  var movie = isMovie(s), id = String(s.id).replace(/^m/, "");
  var common = function (t) {
    return {
      genres: (t.genres || []).map(function (g) { return g.name; }),
      rating: t.vote_average ? t.vote_average.toFixed(1) : "", pop: t.popularity || 0,
      status: t.status || "", poster: img(bestPoster(t), "w500"), posterV: 2, backdrop: img(t.backdrop_path, "original"), videos: vidsFrom(t),
      cast: ((t.credits && t.credits.cast) || []).slice(0, 12).map(function (c) { return { name: c.name, character: c.character, id: c.id }; })
    };
  };
  if (movie) {
    return tmdb("/movie/" + id, { append_to_response: "credits,translations,alternative_titles,images,videos", include_video_language: "fr,en,ko,ja,zh,th,null", include_image_language: "en,ko,ja,zh,cn,th,vi,id,tl,hi,tr,es,fr,de,it,pt,ru,ar" }).then(withEnglish(true)).then(function (t) {
      var f = common(t);
      f.name = t.en_name || t.title || ""; f.original_name = t.original_title || ""; f.aka = akaFrom(t, true);
      f.year = (t.release_date || "").slice(0, 4); f.overview = t.overview || ""; f.runtime = t.runtime || "";
      return { fields: f };
    });
  }
  return tmdb("/tv/" + id, { append_to_response: "credits,translations,alternative_titles,images,videos", include_video_language: "fr,en,ko,ja,zh,th,null", include_image_language: "en,ko,ja,zh,cn,th,vi,id,tl,hi,tr,es,fr,de,it,pt,ru,ar" }).then(withEnglish(false)).then(function (t) {
    var seasons = (t.seasons || []).filter(function (x) { return x.season_number > 0; });
    var one = function (x, lang) { return tmdb("/tv/" + id + "/season/" + x.season_number, { language: lang }).catch(function () { return { episodes: [] }; }); };
    return Promise.all(seasons.map(function (x) {
      return Promise.all([one(x, CONFIG.LANG), one(x, "en-US")]).then(function (r) {
        var en = {};
        (r[1].episodes || []).forEach(function (e) { en[e.episode_number] = e; });
        (r[0].episodes || []).forEach(function (e) {
          var generic = !e.name || /^(épisode|episode)\s*\d+$/i.test(e.name.trim());
          var alt = en[e.episode_number];
          if (generic && alt && alt.name && !/^episode\s*\d+$/i.test(alt.name.trim())) e.name = alt.name;
          if (!e.overview && alt && alt.overview) e.overview = alt.overview;
        });
        return r[0];
      });
    })).then(function (full) {
      var f = common(t);
      f.name = t.en_name || t.name || ""; f.original_name = t.original_name || ""; f.origin_country = t.origin_country || []; f.networks = (t.networks || []).map(function (n) { return n.name; }).filter(Boolean); f.original_language = t.original_language || ""; f.aka = akaFrom(t, false);
      f.year = (t.first_air_date || "").slice(0, 4); f.overview = t.overview || ""; f.eprt = epRuntime(t, full);
      return {
        fields: f,
        seasons: seasons.map(function (x, i) {
          return { number: x.season_number, name: x.name, episodes: (full[i].episodes || []).map(function (e) { return tmdbEp(e); }) };
        })
      };
    });
  });
}

function mergeSeasons(oldS, newS, keepOv) {
  var out = newS.map(function (ns) {
    var os = oldS.filter(function (x) { return x.number === ns.number; })[0] || {};
    var oeps = os.episodes || [], eps;
    if (!ns.episodes.length && oeps.length) eps = oeps.slice();   /* TMDB n'a rien renvoyé : on ne touche pas aux épisodes */
    else {
      eps = ns.episodes.map(function (ne) {
        var oe = oeps.filter(function (x) { return x.number === ne.number; })[0];
        return oe ? Object.assign({}, oe, { name: ne.name || oe.name, overview: keepOv ? (oe.overview || ne.overview || "") : (ne.overview || oe.overview || ""), air_date: ne.air_date || oe.air_date || "", still: ne.still || oe.still, runtime: ne.runtime || oe.runtime, vote: ne.vote || oe.vote }) : ne;
      });
      oeps.forEach(function (oe) {
        if (hasContent(oe) && !ns.episodes.some(function (ne) { return ne.number === oe.number; })) eps.push(oe);
      });
    }
    eps.sort(function (a, b) { return a.number - b.number; });
    return Object.assign({}, os, { number: ns.number, name: ns.name || os.name, episodes: eps });
  });
  oldS.forEach(function (os) {
    if (!newS.some(function (ns) { return ns.number === os.number; }) && (hasContent(os) || (os.episodes || []).some(hasContent))) out.push(os);
  });
  out.sort(function (a, b) { return a.number - b.number; });
  return out;
}
function mergeFresh(old, fr, keepAll, keepOv) {
  var out = Object.assign({}, old);
  var keepPoster = keepAll ? !!old.poster : customPoster(old);
  Object.keys(fr.fields).forEach(function (k) { if (keepPoster && (k === "poster" || k === "posterV")) return; if (keepOv && k === "overview" && filled(old.overview)) return; if (filled(fr.fields[k])) out[k] = fr.fields[k]; });
  if (fr.seasons) out.seasons = mergeSeasons(old.seasons || [], fr.seasons, keepOv);
  out.updatedAt = Date.now();
  return normalize(out);
}

function refreshAll() {
  if (refreshingAll) return;
  if (!getToken()) { toast("Clé TMDB manquante : ajoute-la d'abord avec « Clé TMDB »"); return; }
  var todo = db.filter(isTmdbFiche).map(function (s) { return String(s.id); });
  var manual = db.length - todo.length;
  if (!todo.length) { toast("Aucune fiche TMDB à mettre à jour"); return; }
  if (!window.confirm("Mettre à jour " + todo.length + " fiche" + (todo.length > 1 ? "s" : "") + " depuis TMDB ?\n\nTitre, affiche, distribution, saisons et épisodes seront remplacés par les infos TMDB.\nTes sources, liens de téléchargement, langues et affiches modifiées à la main sont conservés.")) return;
  var keepAllPosters = window.confirm("Garder toutes les affiches actuelles ?\n\nOK : aucune affiche n'est touchée (recommandé si tu en as changé à la main).\nAnnuler : TMDB remplace les affiches, sauf celles que tu as modifiées à la main avec un lien hors TMDB.");
  var keepOverviews = !window.confirm("Remplacer aussi les synopsis ?\n\nOK : les synopsis (séries, films et épisodes) sont remplacés par ceux de TMDB.\nAnnuler : tes synopsis actuels sont gardés (un synopsis vide est quand même rempli).");
  refreshingAll = true;
  var total = todo.length, i = 0, ok = 0, posters = 0, fails = [], aborted = "";
  var show = function (msg) {
    var e = $("#refreshall-status"); if (e) e.textContent = msg;
    var b = $("#refreshall"); if (b) b.disabled = refreshingAll;
  };
  var finish = function () {
    refreshingAll = false;
    if (ok) journalAdd("tmdb", "", "Toutes les fiches", ok + " fiche" + (ok > 1 ? "s" : ""));
    persist(); markDirty();
    var msg = ok + " fiche" + (ok > 1 ? "s" : "") + " mise" + (ok > 1 ? "s" : "") + " à jour sur " + total + ".";
    if (manual) msg += " " + manual + " fiche" + (manual > 1 ? "s" : "") + " ajoutée" + (manual > 1 ? "s" : "") + " à la main ignorée" + (manual > 1 ? "s" : "") + ".";
    msg += " " + posters + " affiche" + (posters > 1 ? "s" : "") + " changée" + (posters > 1 ? "s" : "") + ".";
    if (aborted) msg += " Arrêt : " + aborted + ".";
    if (fails.length) msg += " Échec : " + fails.slice(0, 5).join(", ") + (fails.length > 5 ? " et " + (fails.length - 5) + " autre(s)" : "") + ".";
    if (ok) msg += " Clique sur « Publier » pour que les visiteurs voient les changements.";
    show(msg);
    toast(ok + " fiche" + (ok > 1 ? "s" : "") + " mise" + (ok > 1 ? "s" : "") + " à jour");
    if (curPath() === "/") viewHome();
  };
  (function next() {
    var id = todo.shift();
    if (!id) { finish(); return; }
    var s = byId(id);
    if (!s) { setTimeout(next, 0); return; }
    i++;
    show("Mise à jour " + i + " / " + total + " : " + s.name);
    tmdbFresh(s).then(function (fr) {
      var cur = byId(id), k = db.indexOf(cur);
      if (k > -1) { db[k] = mergeFresh(cur, fr, keepAllPosters, keepOverviews); if (db[k].poster !== cur.poster) posters++; ok++; if (ok % 10 === 0) persist(); }
    }).catch(function (e) {
      if (/401/.test(e.message)) { aborted = e.message; todo.length = 0; }
      else if (/404/.test(e.message)) fails.push(s.name + " (introuvable sur TMDB)");
      else fails.push(s.name);
    }).then(function () { setTimeout(next, 120); });
  })();
  show("Mise à jour 0 / " + total + "…");
}

/* Admin : ajoute les titres multilingues aux fiches déjà au catalogue (une seule fois par fiche) */
function backfillAka() {
  if (!ADMIN || !getToken()) return;
  var todo = db.filter(function (s) { return !Array.isArray(s.aka) && /^m?\d+$/.test(String(s.id)); });
  if (!todo.length) return;
  var done = 0;
  (function next() {
    var s = todo.shift();
    if (!s) { if (done) { persist(); toast("Recherche multilingue activée sur " + done + " titre(s) : ré-exporte le catalogue"); } return; }
    var movie = isMovie(s), id = String(s.id).replace(/^m/, "");
    tmdb((movie ? "/movie/" : "/tv/") + id, { append_to_response: "translations,alternative_titles" })
      .then(function (t) { s.aka = akaFrom(t, movie); done++; })
      .catch(function (e) { if (/404/.test(e.message)) { s.aka = []; done++; } })
      .then(function () { setTimeout(next, 150); });
  })();
}

/* Admin : ajoute la plateforme d'origine (TMDB « networks ») aux séries déjà au catalogue, une seule fois par fiche */
function backfillNetworks() {
  if (!ADMIN || !getToken()) return;
  var NETSYNC = "noir.netsync.v2", fullSync = !readJSON(NETSYNC, false);
  /* une fois : on relit les plateformes de TOUTES les séries TMDB (les listes enregistrées plus tôt peuvent être incomplètes) */
  var todo = db.filter(function (s) { return !isMovie(s) && /^\d+$/.test(String(s.id)) && (fullSync || !Array.isArray(s.networks)); });
  if (!todo.length) { if (fullSync) { try { localStorage.setItem(NETSYNC, "true"); } catch (e) {} } return; }
  var done = 0, changed = 0, failed = false;
  (function next() {
    var s = todo.shift();
    if (!s) {
      if (!failed) { try { localStorage.setItem(NETSYNC, "true"); } catch (e) {} }
      if (done) { persist(); }
      if (changed) { markDirty(); toast("Plateformes mises à jour sur " + changed + " série(s) : clique sur « Publier » pour que les visiteurs les voient"); }
      if (done && /^\/series/.test(curPath())) route(true);
      return;
    }
    tmdb("/tv/" + s.id, {})
      .then(function (t) {
        var nw = (t.networks || []).map(function (n) { return n.name; }).filter(Boolean);
        if (JSON.stringify(nw) !== JSON.stringify(s.networks || null)) { s.networks = nw; changed++; }
        done++;
      })
      .catch(function (e) { if (/404/.test(e.message)) { if (!Array.isArray(s.networks)) { s.networks = []; changed++; } done++; } else failed = true; })
      .then(function () { setTimeout(next, 150); });
  })();
}

document.addEventListener("click", function (e) {
  if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  var a = e.target.closest("a[href^='/']");
  if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
  var h = a.getAttribute("href");
  if (h.indexOf("//") === 0) return;
  e.preventDefault();
  var tgt = a.hasAttribute("data-nobl") ? h : blPath(h);   /* dans l'espace BL, les liens restent dans l'espace BL (sauf data-nobl) */
  if (tgt === rawPath()) route(true); else go(tgt, false, true);
});
/* ===== Onglet « Demande » : choisir entre faire une demande et voir les demandes en cours ===== */
var rm = $("#reqmenu"), rmBtn = $("#nav-req"), rmTimer;
rmBtn.setAttribute("aria-haspopup", "dialog"); rmBtn.setAttribute("aria-expanded", "false");
function rmOpen() {
  clearTimeout(rmTimer);
  $("header.top").classList.remove("open"); $("#burger").setAttribute("aria-expanded", "false");
  var card = rm.querySelector(".rm-card");
  rm.hidden = false;
  if (window.matchMedia("(min-width: 721px)").matches) {
    var r = rmBtn.getBoundingClientRect(), w = Math.min(340, window.innerWidth - 24);
    card.style.width = w + "px";
    card.style.left = Math.max(12, Math.min(r.left, window.innerWidth - w - 12)) + "px";
    card.style.top = (r.bottom + 12) + "px";
  } else { card.style.left = card.style.top = card.style.width = ""; }
  void rm.offsetWidth;
  rm.classList.add("show");
  rmBtn.setAttribute("aria-expanded", "true");
}
function rmClose() {
  if (rm.hidden || !rm.classList.contains("show")) return;
  rm.classList.remove("show");
  rmBtn.setAttribute("aria-expanded", "false");
  rmTimer = setTimeout(function () { rm.hidden = true; }, 300);
}
document.addEventListener("click", function (e) {
  if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  if (e.target.closest("#nav-req")) { e.preventDefault(); e.stopPropagation(); if (rm.classList.contains("show")) rmClose(); else rmOpen(); return; }
  if (rm.classList.contains("show") && (!e.target.closest(".rm-card") || e.target.closest(".rm-opt"))) rmClose();
}, true);
document.addEventListener("keydown", function (e) { if (e.key === "Escape") rmClose(); });
window.addEventListener("resize", rmClose);
window.addEventListener("popstate", rmClose);
/* Version du site : les admins qui ont encore une ancienne page en cache la rechargent automatiquement */
var BUILD = "2026-10-19-catalogue";
function checkBuild() {
  if (!EDITOR || draft || teamEditing || heroEditing) return;
  fetch(location.href, { cache: "reload" }).then(function (r) { return r.text(); }).then(function (t) {
    var m = t.match(/var BUILD = "([^"]+)"/);
    if (!m || m[1] === BUILD) return;
    var tried = ""; try { tried = sessionStorage.getItem("noir.buildTry") || ""; sessionStorage.setItem("noir.buildTry", m[1]); } catch (e) {}
    if (tried === m[1]) return;
    toast("Nouvelle version du site : rechargement…");
    setTimeout(function () { location.reload(); }, 1200);
  }).catch(function () {});
}
document.body.classList.toggle("admin", ADMIN);
document.body.classList.toggle("blup", BLUP);
document.body.classList.toggle("bl", BLMODE);
if (BLMODE) blChrome();
/* Écran de chargement : cartes grises animées, selon la page ouverte */
function skeletonHTML() {
  var p = curPath(), card = '<div class="skc"><div class="poster sk"></div><div class="sk sk-l"></div><div class="sk sk-l s"></div></div>';
  var many = function (n) { return new Array(n + 1).join(card); }, open = '<div role="status" aria-busy="true" aria-label="Chargement">', close = '</div>';
  if (p === "/") return open + '<div class="sk sk-hero"></div><div class="wrap"><div class="sk sk-h"></div><div class="sk-rail">' + many(8) + '</div><div class="sk sk-h"></div><div class="sk-rail">' + many(8) + '</div></div>' + close;
  if (p === "/statut") return open + '<div class="wrap"><div class="sk sk-h big"></div><div class="sk sk-row"></div><div class="grid">' + many(3) + '</div></div>' + close;
  if (p === "/calendrier") return open + '<div class="wrap"><div class="sk sk-h big"></div>' + new Array(6).join('<div class="sk sk-row"></div>') + '</div>' + close;
  if (p.indexOf("/serie/") === 0) return open + '<div class="wrap sk-detail"><div class="sk skposter"></div><div class="sk-col"><div class="sk sk-l t"></div><div class="sk sk-l s"></div><div class="sk sk-l"></div><div class="sk sk-l"></div><div class="sk sk-l"></div><div class="sk sk-btn"></div></div></div>' + close;
  return open + '<div class="wrap"><div class="sk sk-h big"></div><div class="grid">' + many(12) + '</div></div>' + close;
}
/* Écran de démarrage de l'appli installée : retiré dès que le catalogue est affiché (900 ms minimum pour ne pas clignoter) */
var splashGone = false;
function splashDone() {
  if (splashGone) return; splashGone = true;
  var sp = document.getElementById("splash"), root = document.documentElement;
  if (!sp || !root.classList.contains("splash-on")) return;
  var still = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
  var wait = Math.max(0, (still ? 500 : 2300) - (window.performance && performance.now ? performance.now() : 2300));   /* l'animation d'ouverture a le temps de se jouer en entier */
  setTimeout(function () {
    sp.classList.add("out");
    setTimeout(function () { root.classList.remove("splash-on"); if (sp.parentNode) sp.parentNode.removeChild(sp); }, 600);
  }, wait);
}
setTimeout(splashDone, 6000);
$("#app").innerHTML = skeletonHTML();
paintAnnounce(); notifPaint();
/* Visiteur : si le catalogue n'a pas pu être lu, on réessaie quelques fois avant d'afficher quoi que ce soit */
function bootLoad(n) {
  return loadCatalog().then(function () {
    if (!db.length && !EDITOR && n < 2) return new Promise(function (r) { setTimeout(r, 1500 * (n + 1)); }).then(function () { return bootLoad(n + 1); });
  });
}
/* Visiteur déjà venu : on affiche tout de suite la dernière copie du catalogue, puis on la met à jour en arrière-plan */
if (!EDITOR && !db.length) {
  try {
    var cc = catShape(readJSON(CATCACHE, null)), arr = Array.isArray(cc) ? cc : cc.series, pre = [];
    arr.forEach(function (x) { try { pre.push(normalize(x)); } catch (e) {} });
    if (pre.length) {
      db = pre;
      if (cc.settings) { SETTINGS.downloads = cc.settings.downloads === "private" ? "private" : "public"; SETTINGS.bl = cc.settings.bl === "off" ? "off" : "on"; }
      CATLOADING = false; applyPrefs(); route(true); splashDone();
    }
  } catch (e) {}
}
bootLoad(0).then(function () {
  CATLOADING = false;
  route(true); splashDone(); backfillAka(); backfillNetworks(); checkBuild();
  if (!db.length && !EDITOR) {
    var tries = 0, tm = setInterval(function () {
      tries++;
      loadCatalog().then(function () { if (db.length) { clearInterval(tm); route(true); } else if (tries >= 10) clearInterval(tm); });
    }, 6000);
  }
});
/* Admins : on regarde le catalogue publié toutes les 60 s (et quand l'onglet redevient visible) pour récupérer suppressions, sources et signal de rafraîchissement */
var polling = false;
function pollCatalog() {
  if (!EDITOR || polling || document.hidden || draft || teamEditing || heroEditing || refreshingAll) return;
  polling = true;
  var before = JSON.stringify([db, TEAM, HERO, ANN, INBOX]);
  loadCatalog().then(function () {
    polling = false;
    var pl = $("#player");
    if (!draft && !teamEditing && !heroEditing && !(pl && pl.open) && JSON.stringify([db, TEAM, HERO, ANN, INBOX]) !== before) route(true);
  }, function () { polling = false; });
}
setInterval(pollCatalog, 30000);
document.addEventListener("visibilitychange", function () { if (!document.hidden) pollCatalog(); });
/* Message « Bienvenue / site en bêta » : plus affiché automatiquement. Il reste ouvert par le bouton info du pied de page (btn-info). */
