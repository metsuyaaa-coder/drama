/* Avis : 👍/👎, commentaires sur les fiches, onglet Modération du panel. */
(function () {
  var P = {
    up: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.500 2.500 3.500L13 9h6a2 2 0 012 2.300l-1.200 7A2 2 0 0117.800 20H7"/>',
    down: '<path d="M7 13V4H4v9zM7 13l4 8c2 0 3-1.500 2.500-3.500L13 15h6a2 2 0 002-2.300l-1.200-7A2 2 0 0017.800 4H7"/>',
    check: '<path d="M4 12l5 5L20 6"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', reply: '<path d="M9 7l-5 5 5 5M4 12h10a6 6 0 016 6"/>', pen: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>',
    to: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    send: '<path d="M4 12l16-8-6 16-3-7z"/>',
    flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[n] + '</svg>'; }
  var css = document.createElement("style");
  css.textContent = [
    ".seasons details.season{border:0}.seasons details.season>summary,.seasons.multi details.season>summary,.seasons details.season>summary:hover{display:flex;justify-content:flex-start;gap:8px;background:none;border:0;padding:0 0 12px;font:400 14px var(--body);color:var(--dim);text-transform:none;letter-spacing:0;pointer-events:none}.seasons details.season>summary i{border:0;padding:0;font:inherit}.seasons details.season>summary .sm::after{content:none}",
    ".seasons .epplay{display:none!important}.seasons .epth::after{content:'';position:absolute;inset:-7px;z-index:3;pointer-events:none;opacity:0;transform:scale(1.05);transition:opacity .2s,transform .25s;--c:linear-gradient(var(--fg),var(--fg));background:var(--c) 0 0/24% 3px,var(--c) 0 0/3px 22%,var(--c) 100% 0/24% 3px,var(--c) 100% 0/3px 22%,var(--c) 0 100%/24% 3px,var(--c) 0 100%/3px 22%,var(--c) 100% 100%/24% 3px,var(--c) 100% 100%/3px 22%;background-repeat:no-repeat}.seasons .epc.next .epth::after,.seasons .epimg:focus-visible+*::after{opacity:1;transform:none}@media (hover:hover){.seasons .epc:hover .epth::after{opacity:1;transform:none}}",
    ".seasons .epbar *,.seasons .epimg,.seasons .bdg{border-radius:0!important}.seasons .epc.next .epimg{border:2px solid #22c55e;box-shadow:0 0 0 1px rgba(34,197,94,.35),0 8px 26px rgba(34,197,94,.2)}.seasons .epc.next .bdg.st{background:#16a34a;color:#fff}.seasons .epc.soon{filter:grayscale(1) opacity(.4)}.seasons .epc.soon .bdg.st{display:none}",
    ".seasons .epbar{flex-wrap:nowrap!important;gap:8px}.seasons .epbar .seasonpick{min-width:0}.seasons .epbar .seasontog{white-space:nowrap}.seasons .epbar>:last-child{flex:none}",
    "@media (max-width:420px){.seasons .seasonpick .seasontog{padding:10px;gap:7px}.seasons .seasonpick .seasontog .cnt{padding:3px 6px;font-size:11px}}@media (max-width:350px){.seasons .seasonpick .seasontog .cnt{display:none}}",
    ".av{margin-top:40px;margin-bottom:40px;scroll-margin-top:90px}.av svg,.av-b svg{width:18px;height:18px;flex:none}.av h2{font:900 30px var(--display);text-transform:uppercase;display:flex;gap:10px;align-items:center;margin:0 0 18px}",
    ".av-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.av-b{display:inline-flex;gap:8px;align-items:center;background:var(--s1);color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:9px 16px;font:700 14px var(--body);cursor:pointer;transition:transform .15s,background .2s,color .2s}.av-b.on{background:var(--acc);color:var(--on-acc)}.av-b:active{transform:scale(.92)}.av-b:disabled{opacity:.5}.av-s{background:none;padding:6px 12px;font-size:12px;color:var(--dim)}",
    ".av-in{width:100%;background:var(--panel);color:var(--fg);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font:500 15px var(--body)}.av-box{display:grid;gap:10px;margin:16px 0;max-width:720px}",
    ".av-pf{width:42px;height:42px;flex:none;border-radius:10px;overflow:hidden;background:var(--s1)}.av-r .av-pf{width:32px;height:32px;border-radius:8px}.av .av-pf img,.av .av-pf svg{display:block;width:100%;height:100%;object-fit:cover;border-radius:0}",
    ".av-comp{display:flex;gap:12px;max-width:720px;margin-bottom:18px}.av-cm{flex:1;min-width:0;background:var(--panel);border:1px solid var(--line);border-radius:18px;transition:border-color .2s}.av-cm:focus-within{border-color:var(--fg)}",
    ".av-cm textarea{display:block;width:100%;min-height:52px;max-height:220px;resize:none;background:none;border:0;outline:0;box-shadow:none;color:var(--fg);font:500 15px var(--body);padding:15px 16px 4px}",
    ".av-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:6px 8px 8px 16px}.av-n{color:var(--dim);font:500 11px var(--mono)}",
    ".av-c{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:16px;max-width:720px;margin-top:10px;overflow-wrap:anywhere}.av-c p{margin:6px 0 10px;line-height:1.5}.av-c small{color:var(--dim);font-size:12px}",
    ".av-f,.av-r{display:flex;gap:12px;align-items:flex-start}.av-bd{flex:1;min-width:0}.av-hd{display:flex;flex-wrap:wrap;gap:8px;align-items:baseline}.av-act{display:flex;flex-wrap:wrap;gap:16px}.av-act .av-b{background:none;border:0;padding:2px 0;font-size:12px;color:var(--dim)}.av-act .av-b:hover{color:var(--fg)}.av-act svg{width:15px;height:15px}",
    ".av-adm{background:#e5252a;color:#fff;border-radius:0;padding:2px 6px;font:800 11px/1.3 var(--body);letter-spacing:.06em;align-self:center}",
    ".av-u{background:none;border:0;padding:0;color:inherit;font:inherit;cursor:pointer;flex:none}.av-hd .av-u:hover{text-decoration:underline}",
    ".av-pf{display:block}.av-user{padding-bottom:40px}.av-title .av-pf{width:76px;height:76px;border-radius:14px}.av-title .av-pf img,.av-title .av-pf svg{display:block;width:100%;height:100%;object-fit:cover}.av-title .av-adm{vertical-align:middle}.av-user .mlgrid,.av-cols{margin-top:24px}",
    ".mltabs.four.five{grid-template-columns:repeat(5,1fr);max-width:1100px}.mltabs.four.five .mlind{width:20%}.mltabs.five[data-i='4'] .mlind{transform:translateX(400%)}@media (max-width:640px){.av-user .mltabs.five .mlt{flex-direction:column;justify-content:center;gap:2px;padding:10px 2px;min-width:0}.av-user .mltabs.five .l{font-size:9px;letter-spacing:0}}",
    ".av-r{margin-top:14px;padding-top:14px;border-top:1px solid var(--line)}.av-r p{margin-bottom:6px}.av-c .av-comp{margin:14px 0 0}.av-c .av-cm{background:var(--bg)}",
    ".av-lks{display:grid;gap:8px;max-width:720px}.av-lk{display:flex;align-items:center;gap:14px;padding:12px 16px;background:var(--panel);border:1px solid var(--line);color:var(--fg);text-decoration:none}.av-lk span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:700}.av-lk b,.av-lk small{display:inline-flex;gap:6px;align-items:center;font-size:14px}.av-lk small{color:var(--dim)}.av-lk:hover{border-color:var(--fg)}",
    ".av-b.av-pop{animation:avpop .5s}.av-b.av-pop svg{animation:avspin .6s}.av-new{animation:avin .6s both}.av-more{animation:avin .45s both}",
    ".av .av-row>.av-b:not(.av-send){justify-content:center;border-radius:0;border:1px solid var(--acc);background:transparent;color:var(--fg);padding:11px 22px;font-weight:700;font-size:14px;letter-spacing:.06em;text-transform:uppercase}@media (hover:hover){.av .av-row>.av-b:not(.av-send):hover{background:var(--acc);color:var(--on-acc)}}",
    "#av-v{margin-top:20px}.av-bar{display:inline-flex;border:1px solid var(--line);background:var(--panel)}.av-bar .av-b{justify-content:center;border:0;border-right:1px solid var(--line);border-radius:0;background:none;color:var(--fg);padding:12px 18px;font:700 13px var(--body);letter-spacing:.06em;text-transform:uppercase}.av-bar .av-b:last-child{border-right:0}.av-nb{font-family:var(--mono);letter-spacing:0}",
    "@media (hover:hover){.av-bar .av-b:hover{box-shadow:inset 0 0 0 999px rgba(127,127,127,.14)}}.av-bar .av-b.on{color:#fff}.av-bar .av-b.on[data-v='1']{background:#16a34a}.av-bar .av-b.on[data-v='-1']{background:#e5252a}",
    "@media (max-width:620px){.av-bar{display:flex;width:100%}.av-bar .av-b{flex:1 1 60px;padding:12px 8px}.av-bar .av-b[data-av=goto]{flex:3 1 170px}}",
    ".av-top{position:relative}.av-top.av-has::after,.av-rs .av-it:not(:last-child)::after{content:'';position:absolute;width:2px;background:var(--line);bottom:0}.av-top.av-has::after{left:20px;top:48px}",
    ".av-rs{margin-left:54px}.av-it{position:relative;padding-top:14px}.av-it::before{content:'';position:absolute;left:-34px;top:0;width:28px;height:31px;border-left:2px solid var(--line);border-bottom:2px solid var(--line);border-bottom-left-radius:14px}.av-rs .av-it:not(:last-child)::after{left:-34px;top:0}",
    ".av-rs .av-r{margin:0;padding:0;border:0}.av-c .av-rs .av-comp{margin:0}.av-it>.av-r+.av-comp{padding:12px 0 0 44px}.av-rs .av-send,.av-rs .av-n{white-space:nowrap}@media (max-width:520px){.av-it>.av-r+.av-comp{padding-left:0}.av-rs .av-comp .av-pf{display:none}}.av-rs .av-comp .av-pf{width:32px;height:32px;border-radius:8px}",
    ".av-to{display:inline-flex;gap:4px;align-items:center;align-self:center;background:none;border:0;padding:0;color:var(--dim);font:700 13px var(--body);cursor:pointer}.av-to:hover{color:var(--fg)}.av .av-to svg{width:13px;height:13px}.av-r.av-hl{animation:avhl 1.6s}@keyframes avhl{0%,60%{background:rgba(127,127,127,.22);box-shadow:0 0 0 6px rgba(127,127,127,.22)}}",
    "@keyframes avpop{40%{transform:scale(1.25)}70%{transform:scale(.94)}}@keyframes avspin{40%{transform:rotate(-18deg) translateY(-3px)}}@keyframes avin{from{opacity:0;transform:translateY(18px) scale(.97)}}",
    "@media (prefers-reduced-motion:reduce){.av *,.av-b{animation:none!important}}html.noanim .av *,html.noanim .av-b{animation:none!important}"
  ].join("");
  document.head.appendChild(css);

  var mod = "";
  try { mod = sessionStorage.getItem("dbm.mod") || ""; } catch (e) {}
  function prof() { return window.PF && PF.current(); }
  /* clé du profil : la même sur tous les appareils si le profil est sauvegardé en ligne */
  async function pkey(p) {
    var hex = function (u) { return Array.from(new Uint8Array(u), function (x) { return ("0" + x.toString(16)).slice(-2); }).join(""); };
    if (p.cloud) return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("avis|" + p.cloud.id + p.cloud.auth)));
    var k = localStorage.getItem("dbm.avis.k." + p.id);
    if (!k) { k = hex(crypto.getRandomValues(new Uint8Array(32))); localStorage.setItem("dbm.avis.k." + p.id, k); }
    return k;
  }
  async function api(o) {
    var p = prof();
    if (p) { o.key = await pkey(p); o.pseudo = p.name; o.private = !!PREFS.private; if (o.op === "post" || o.op === "reply" || o.op === "sync") { o.avatar = p.avatar; o.photo = p.photo || ""; } }
    var r = await fetch("/api/avis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || "Erreur");
    return j;
  }

  /* ---- Fiche ---- */
  var sid = "", data = null, editing = false, replyTo = "", replyRid = "", limit = 7, from = 99999;
  function pic(x) { return '<span class="av-pf">' + (PF.html ? PF.html(x.avatar, x.photo, 42) : ic("user")) + '</span>'; }
  function ago(d) {
    var m = Math.floor((Date.now() - new Date(d)) / 60000);
    return m < 1 ? "à l'instant" : m < 60 ? "il y a " + m + " min" : m < 1440 ? "il y a " + Math.floor(m / 60) + " h" : m < 10080 ? "il y a " + Math.floor(m / 1440) + " j" : new Date(d).toLocaleDateString("fr-FR");
  }
  function who(x, inner) { return '<button type="button" class="av-u" data-av="view" data-id="' + x.uid + '" aria-label="Voir le profil de ' + esc(x.pseudo) + '">' + inner + '</button>'; }
  var ADM = '<span class="av-adm">ADMIN</span>';

  /* ---- Synchro du profil public (pseudo, photo, listes) ---- */
  function publicLists() {
    var o = { list: [], going: [], done: [], drop: [], films: [] }, seen = readSeen(), res = readResume(), drop = readDropped();
    function ok(id) { var f = byId(id); return f && !f.bl ? f : null; }   /* les fiches BL ne sont jamais publiées */
    o.list = readList().filter(ok);
    Object.keys(Object.assign({}, res, seen)).forEach(function (id) {
      var f = ok(id); if (!f) return;
      if (drop[id]) return o.drop.push(id);
      if (isMovie(f)) return o.films.push(id);
      var n = 0, t = 0;
      (f.seasons || []).forEach(function (se) { (se.episodes || []).forEach(function (ep) { t++; if (seen[id] && seen[id][epKey(se, ep)]) n++; }); });
      (t && n >= t ? o.done : o.going).push(id);
    });
    o.cols = readCols().filter(function (c) { return !c.bl; }).slice(0, 20).map(function (c) { return { n: c.n, d: c.d, c: c.c, e: c.e, f: c.f, s: c.s, o: c.o, i: c.i.filter(ok) }; });
    return o;
  }
  var syncing = false;
  async function sync() {
    var p = prof(); if (!p || syncing || !db.length) return false;
    syncing = true; var changed = false;
    try {
      var l = publicLists(), k = "dbm.avis.sync." + p.id;
      var sig = JSON.stringify([p.name, p.avatar, p.photo || "", !!PREFS.private, l]);
      var h = 5381; for (var i = 0; i < sig.length; i++) h = ((h << 5) + h + sig.charCodeAt(i)) | 0;
      if (localStorage.getItem(k) !== String(h)) {
        var j = await api({ op: "sync", lists: PREFS.private ? null : l });
        localStorage.setItem(k, String(h)); changed = !!j.known;
      }
    } catch (e) {}
    syncing = false; return changed;
  }
  async function refresh() {
    if (!(await sync()) || !sid || !document.getElementById("av")) return;
    try { var id = sid, d = await api({ op: "list", show: id }); if (id === sid) { data = d; draw(); } } catch (e) {}
  }
  setTimeout(refresh, 2500); setInterval(function () { if (!document.hidden) refresh(); }, 15000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) refresh(); });

  /* ---- Page Ma liste d'un autre profil : /ma-liste/u/<id> ---- */
  var UTABS = [["list", "Ma liste", "bookmark"], ["going", "En cours", "eye"], ["done", "Terminés", "check"], ["drop", "Abandonnés", "x"], ["cols", "Collections", "layers"]];
  var user = { uid: "", data: null, tab: "list", at: 0 };
  function userItems(k) {
    if (k === "cols") return ((user.data.lists || {}).cols || []).map(function (c) { return colClean(Object.assign({}, c, { id: "p" })); }).filter(Boolean);
    var l = user.data.lists || {}, ids = (l[k] || []).concat(k === "done" ? l.films || [] : []);
    return ids.map(function (id) { return byId(id); }).filter(function (f) { return f && !f.bl; });
  }
  function userPaint() {
    var j = user.data, app = document.getElementById("app");
    var tabs = UTABS.map(function (t) { return '<button type="button" class="mlt' + (t[0] === user.tab ? " on" : "") + '" role="tab" aria-selected="' + (t[0] === user.tab) + '" data-avtab="' + t[0] + '">' + nsvg(t[2]) + '<b>' + (j.private ? 0 : userItems(t[0]).length) + '</b><span class="l">' + t[1] + '</span></button>'; }).join("");
    var items = j.private ? [] : userItems(user.tab);
    var empty = '<div class="mlempty"><h3>' + (j.private ? "Profil privé" : "Rien ici") + '</h3><p>' + (j.private ? "Cette personne a caché sa liste et ses collections." : "Cet onglet est vide pour l\'instant.") + '</p></div>';
    var n = 0; UTABS.forEach(function (t, i) { if (t[0] === user.tab) n = i; });
    app.innerHTML = '<div class="av-user"><div class="mlhero"><div class="wrap"><div class="mltitle av-title">' + pic(j) +
      '<div class="mlhead"><h1>' + esc(j.pseudo) + (j.owner ? ' ' + ADM : '') + '</h1><p class="note">Sa liste · lecture seule</p></div></div>' +
      (j.private ? '' : '<div class="mltabs four five" data-i="' + n + '" role="tablist"><span class="mlind"></span>' + tabs + '</div>') +
      '</div></div><div class="wrap">' + (items.length && user.tab === "cols" ? '<div class="av-cols">' + mlSharedCols(items, items.length) + '</div>' : items.length ? '<div class="mlgrid">' + items.map(function (f, i) { return mlCard(f, i, "ro"); }).join("") + '</div>' : empty) + '</div></div>';
    document.title = j.pseudo + " · DramaByM";
  }
  async function userPage(uid) {
    if (user.uid === uid && user.data && Date.now() - user.at < 60000) return userPaint();
    if (user.uid !== uid) { user.uid = uid; user.tab = "list"; }
    user.data = null;
    var app = document.getElementById("app");
    app.innerHTML = '<div class="wrap"><p class="note" style="margin-top:60px">Chargement…</p></div>';
    var here = function () { return curPath() === "/ma-liste/u/" + uid; };
    try {
      await sync();
      var j = await api({ op: "profile", uid: uid });
      if (!here() || user.uid !== uid) return;
      user.data = j; user.at = Date.now(); userPaint();
    } catch (e) { if (here()) app.innerHTML = '<div class="wrap"><p class="note" style="margin-top:60px">' + esc(e.message) + '</p></div>'; }
  }
  var USERPATH = /^\/ma-liste\/u\/([0-9a-f]{64})\/?$/;
  var ml = viewMyList;
  viewMyList = function () { var m = curPath().match(USERPATH); return m ? userPage(m[1]) : ml.apply(this, arguments); };
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-avtab]");
    if (t && user.data) { user.tab = t.dataset.avtab; userPaint(); }
  });

  function body(x, actions) { return who(x, pic(x)) + '<div class="av-bd"><div class="av-hd">' + who(x, '<b>' + esc(x.pseudo) + '</b>') + (x.owner ? ADM : '') + (x.to ? '<button type="button" class="av-to" data-av="voir" data-rid="' + esc(x.to) + '" aria-label="En réponse à ' + esc(x.toName) + '">' + ic("to") + '@' + esc(x.toName) + '</button>' : '') + '<small>' + ago(x.at) + '</small></div><p>' + esc(x.body) + '</p><div class="av-act">' + actions + '</div></div>'; }
  function btn(a, icon, label, id, rid) { return '<button type="button" class="av-b" data-av="' + a + '" data-id="' + (id || "") + '" data-rid="' + (rid || "") + '">' + ic(icon) + label + '</button>'; }
  function comp(me, cls, max, hint, value, a, label, id, rid) {
    return '<div class="av-comp">' + pic(me) + '<div class="av-cm"><textarea class="' + cls + '" rows="1" maxlength="' + max + '" placeholder="' + hint + '">' + esc(value) + '</textarea><div class="av-foot"><span class="av-n">' + value.length + '/' + max + '</span><button type="button" class="av-b av-send" data-av="' + a + '" data-id="' + (id || "") + '" data-rid="' + (rid || "") + '">' + ic("send") + label + '</button></div></div></div>';
  }
  function size(t) { t.style.height = "auto"; t.style.height = t.scrollHeight + "px"; }
  document.addEventListener("input", function (e) {
    var box = e.target.closest && e.target.closest(".av-cm"); if (!box) return;
    box.querySelector(".av-n").textContent = e.target.value.length + "/" + e.target.maxLength; size(e.target);
  });
  function draw() {
    var el = document.getElementById("av"); if (!el || !data) return;
    var p = prof(), own = data.list.filter(function (c) { return c.mine; })[0];
    var keep = function (s, d) { var n = el.querySelector(s); return n ? n.value : d; };
    var draft = keep(".av-main", own ? own.body : ""), rdraft = keep(".av-rep", "");
    var vb = function (v, n, icon, label) { return '<button type="button" class="av-b' + (data.vote === v ? ' on' : '') + '" data-av="vote" data-v="' + v + '" aria-label="' + label + '" aria-pressed="' + (data.vote === v) + '">' + ic(icon) + '<span class="av-nb">' + n + '</span></button>'; };
    var top = document.getElementById("av-v");
    if (top) top.innerHTML = '<div class="av-bar">' + vb(1, data.up, "up", "J'aime") + vb(-1, data.down, "down", "Je n'aime pas") + '<button type="button" class="av-b" data-av="goto">' + ic("chat") + 'Commentaires (<span class="av-nb">' + data.list.length + '</span>)</button></div>';
    var form = !p ? '<div class="av-box"><small class="note">Crée un profil pour commenter et voter.</small><div class="av-row"><button type="button" class="av-b av-send" data-av="profil">' + ic("user") + 'Créer un profil</button></div></div>'
      : (!own || editing) ? comp(p, "av-main", 600, "Écris un commentaire…", draft, "post", own ? "Enregistrer" : "Publier") : "";
    el.innerHTML = '<h2>' + ic("chat") + 'Commentaires (' + data.list.length + ')</h2>' + form +
      (data.list.slice(0, limit).map(function (c, n) {
        var write = function (rid, name) { return replyTo === c.id && replyRid === rid && p ? comp(p, "av-rep", 300, "Répondre à " + esc(name) + "…", rdraft, "reply", "Envoyer", c.id, rid) : ""; };
        var items = c.replies.map(function (r) { return '<div class="av-it"><div class="av-r" data-r="' + r.rid + '">' + body(r, btn("answer", "reply", "Répondre", c.id, r.rid) + (r.mine ? btn("delReply", "trash", "Supprimer", c.id, r.rid) : btn("report", "flag", "Signaler", c.id, r.rid))) + '</div>' + write(r.rid, r.pseudo) + '</div>'; }).join("");
        var last = write("", c.pseudo); if (last) items += '<div class="av-it">' + last + '</div>';
        return '<article class="av-c' + (n >= from ? ' av-more' : '') + '" data-c="' + c.id + '"><div class="av-f av-top' + (items ? ' av-has' : '') + '">' + body(c, btn("answer", "reply", "Répondre", c.id) + (c.mine ? btn("edit", "pen", "Modifier") + btn("del", "trash", "Supprimer", c.id) : btn("report", "flag", "Signaler", c.id))) + '</div>' + (items ? '<div class="av-rs">' + items + '</div>' : '') + '</article>';
      }).join("") || '<small class="note">Aucun commentaire. Lance la discussion !</small>') +
      (data.list.length > limit ? '<div class="av-row" style="margin-top:14px"><button type="button" class="av-b" data-av="plus">Afficher plus (' + (data.list.length - limit) + ')</button></div>' : '');
    from = 99999;
    el.querySelectorAll(".av-cm textarea").forEach(size);
  }
  async function mount(id) {
    var app = document.getElementById("app"); if (!app.querySelector(".detail")) return;
    var el = document.getElementById("av");
    if (!el) { el = document.createElement("section"); el.id = "av"; el.className = "wrap av";
      var node = Array.from(app.querySelectorAll("h2,h3")).filter(function (n) { return /titres similaires/i.test(n.textContent); })[0];
      while (node && node.parentNode !== app) node = node.parentNode;
      app.insertBefore(el, node || null); }
    var row = app.querySelector(".detail .row");
    if (row && !document.getElementById("av-v")) row.insertAdjacentHTML("afterend", '<div id="av-v"></div>');
    sid = String(id); data = null; editing = false; replyTo = ""; replyRid = ""; limit = 7;
    await sync();
    try { var d = await api({ op: "list", show: sid }); if (sid === String(id)) { data = d; draw(); goReply(); } } catch (e) { el.innerHTML = ""; }
  }

  /* ---- Modération ---- */
  async function modLoad(op, id, rid) {
    var el = document.getElementById("av-mod"); if (!el) return;
    if (!mod) { el.innerHTML = '<div class="av-box"><input class="av-in" id="av-m" type="password" placeholder="Mot de passe modération"><button type="button" class="btn" data-av="modin">Ouvrir</button></div>'; return; }
    try {
      var j = await api({ op: op || "modList", id: id, rid: rid, mod: mod });
      j.list.sort(function (a, b) { return b.reports.length - a.reports.length; });
      var tops = (j.likes || []).map(function (l) { var f = byId(l.show_id); return '<a class="av-lk" href="/serie/' + esc(l.show_id) + '"><span>' + esc(f ? f.name : l.show_id) + '</span><b>' + ic("up") + l.up + '</b><small>' + ic("down") + l.down + '</small></a>'; }).join("");
      if (op === "modOwner") toast("Badge ADMIN activé sur ce profil");
      var mine = isHead() && prof() ? '<div class="av-row" style="margin-bottom:24px"><button type="button" class="av-b" data-av="modOwner">' + ic("user") + 'Mettre le badge ADMIN sur mon profil</button></div>' : '';
      el.innerHTML = mine + '<h2>' + ic("up") + 'Fiches likées (' + (j.likes || []).length + ')</h2><div class="av-lks">' + (tops || '<small class="note">Aucune fiche likée pour l\'instant.</small>') + '</div><h2 style="margin-top:36px">' + ic("flag") + 'Commentaires (' + j.list.length + ')</h2>' + j.list.map(function (c) {
        var b = function (a, n, t) { return '<button type="button" class="av-b av-s" data-av="' + a + '" data-id="' + c.id + '">' + ic(n) + t + '</button>'; };
        return '<article class="av-c"><b>' + esc(c.users.pseudo) + '</b> · <a href="/serie/' + esc(c.show_id) + '">' + esc(c.show_name || c.show_id) + '</a> <small>' + (c.reports.length ? "· " + c.reports.length + " signalement(s)" : "") + (c.hidden ? " · masqué" : "") + '</small><p>' + esc(c.body) + '</p>' + c.replies.map(function (r) { return '<div class="av-r"><b>' + esc(r.pseudo) + '</b> <small>' + (r.reports ? r.reports + " signalement(s)" : "") + '</small><p>' + esc(r.body) + '</p><button type="button" class="av-b av-s" data-av="modDelReply" data-id="' + c.id + '" data-rid="' + r.rid + '">' + ic("trash") + 'Supprimer</button></div>'; }).join("") + '<div class="av-row">' + b("modDel", "trash", "Supprimer") + (c.reports.length || c.hidden ? b("modShow", "up", "Valider") : "") + b("modBan", "user", "Bannir") + '</div></article>';
      }).join("");
    } catch (e) { toast(e.message); mod = ""; modLoad(); }
  }

  /* Profil créé depuis une fiche : on y revient et la page se recharge */
  var BACK = "dbm.avis.back";
  function openProfile() {
    sessionStorage.setItem(BACK, location.pathname);
    PF.open("choose");
    var root = document.documentElement, watch = new MutationObserver(function () {
      if (root.classList.contains("pfopen")) return;
      watch.disconnect();
      if (prof()) setTimeout(back, 1500); else sessionStorage.removeItem(BACK);
    });
    watch.observe(root, { attributes: true, attributeFilter: ["class"] });
  }
  function back() {
    var to = sessionStorage.getItem(BACK); if (!to || !prof()) return;
    sessionStorage.removeItem(BACK);
    if (to === location.pathname) location.reload(); else location.replace(to);
  }
  if (sessionStorage.getItem(BACK) && prof()) setTimeout(back, 900);

  /* ---- Cloche : réponses à mes commentaires ---- */
  var asked = 0;
  async function bell() {
    if (document.hidden || Date.now() - asked < 60000) return;
    asked = Date.now();
    var p = prof(), items = null, changed = false;
    function got() { if (!items) items = nArr(NITEMKEY); return items; }
    try {
      if (p) {
        var j = await api({ op: "notifs" }), k = "dbm.avis.seen." + p.id;
        var seen = JSON.parse(localStorage.getItem(k) || "[]");
        j.list.filter(function (n) { return seen.indexOf(n.rid) < 0; }).forEach(function (n) { got().unshift({ id: "rp:" + n.rid, kind: "reply", sid: n.sid, cid: n.cid, name: n.name, from: n.from, text: n.text, at: n.at, read: false }); seen.push(n.rid); changed = true; });
        localStorage.setItem(k, JSON.stringify(seen.slice(-100)));
      }
    } catch (e) {}
    try {   /* lien signalé puis réparé */
      var f = await api({ op: "fixes", vid: visitorId() }), fk = "dbm.avis.seen.fx";
      var fs = JSON.parse(localStorage.getItem(fk) || "[]");
      f.list.filter(function (n) { return fs.indexOf(n.rid) < 0; }).forEach(function (n) { got().unshift({ id: "fx:" + n.rid, kind: "fixed", name: n.title, sub: n.sub, text: n.note, at: n.at, read: false }); fs.push(n.rid); changed = true; });
      localStorage.setItem(fk, JSON.stringify(fs.slice(-100)));
    } catch (e) {}
    if (changed) { nSave(NITEMKEY, items.sort(function (x, y) { return y.at - x.at; }).slice(0, 60)); notifPaint(); }
  }
  var ni = nItemHTML;
  nItemHTML = function (x) {
    var n = x.n;
    if (n && n.kind === "fixed") return '<div class="nitem' + (x.read ? "" : " unread") + '"><span class="ni">' + ic("check") + '</span><span class="nt"><b>' + (n.text ? "Le support t\'a laissé une note" : "Ça remarche !") + '</b><p>' + (n.text ? "À propos de ton signalement : « " + esc(n.text) + " »" : "Le lien que tu as signalé a été réparé.") + '</p><small>' + (n.text ? "Ça remarche · " : "") + esc(nAgo(n.at)) + ' · ' + esc(n.name + (n.sub ? " · " + n.sub : "")) + '</small></span><button type="button" class="nx" data-nrm="' + esc(x.id) + '" aria-label="Supprimer la notification">' + nsvg("x") + '</button></div>';
    if (!n || n.kind !== "reply") return ni.apply(this, arguments);
    return '<div class="nitem lk' + (x.read ? "" : " unread") + '"><span class="ni">' + ic("reply") + '</span><span class="nt"><b>' + esc(n.from) + ' t\'a répondu</b><p>' + esc(n.text) + '</p><small>' + esc(nAgo(n.at)) + ' · ' + esc(n.name) + '</small></span>' +
      '<button type="button" class="nx" data-nrm="' + esc(x.id) + '" aria-label="Supprimer la notification">' + nsvg("x") + '</button>' +
      '<a class="nstretch" href="/serie/' + esc(n.sid) + '" data-nopen="' + esc(x.id) + '" data-avgo="' + esc(n.cid) + '" aria-label="Voir la réponse"></a></div>';
  };
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-avgo]"); if (a) sessionStorage.setItem("dbm.avis.go", a.dataset.avgo);
  }, true);
  function goReply() {
    var c = sessionStorage.getItem("dbm.avis.go"); if (!c || !data) return;
    var i = data.list.map(function (x) { return x.id; }).indexOf(c); if (i < 0) return;
    sessionStorage.removeItem("dbm.avis.go");
    if (i >= limit) { limit = i + 1; draw(); }
    setTimeout(function () { var n = document.querySelector('#av [data-c="' + c + '"]'); if (n) { n.classList.add("av-new"); n.scrollIntoView({ behavior: "smooth", block: "center" }); } }, 500);
  }
  setTimeout(bell, 1500); setInterval(bell, 180000);
  document.addEventListener("visibilitychange", bell);

  document.addEventListener("click", async function (e) {
    var t = e.target.closest && e.target.closest("[data-av]"); if (!t) return;
    var a = t.dataset.av, id = t.dataset.id, val = function (s) { var n = document.querySelector(s); return n ? n.value : ""; };
    if (a === "view") return go("/ma-liste/u/" + id);
    if (a === "modin") { mod = val("#av-m"); try { sessionStorage.setItem("dbm.mod", mod); } catch (x) {} return modLoad(); }
    if (/^mod/.test(a)) { /* 2 clics pour supprimer ou bannir */
      if (a !== "modShow" && a !== "modOwner" && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Confirmer ?"; return; }
      return modLoad(a, id, t.dataset.rid);
    }
    if (a === "profil" || (!prof() && /^(vote|answer|report)$/.test(a))) return openProfile();
    if (a === "goto") return document.getElementById("av").scrollIntoView({ behavior: "smooth" });
    if (a === "plus") { from = limit; limit += 7; return draw(); }
    if (a === "edit") { editing = true; return draw(); }
    if (a === "answer") { var o = document.querySelector(".av-rep"); if (o) o.value = ""; var r = t.dataset.rid || "", same = replyTo === id && replyRid === r; replyTo = same ? "" : id; replyRid = r; draw(); var f = document.querySelector("#av .av-rep"); if (f) f.focus(); return; }
    if (a === "voir") { var q = t.closest(".av-c").querySelector('[data-r="' + t.dataset.rid + '"]'); if (!q) return toast("Ce message n'est plus là"); q.classList.remove("av-hl"); void q.offsetWidth; q.classList.add("av-hl"); return q.scrollIntoView({ behavior: "smooth", block: "center" }); }
    t.disabled = true;
    try {
      var h = document.querySelector(".detail h1"), v = +t.dataset.v;
      data = await api({ op: a, show: sid, id: id, name: h ? h.textContent.trim() : "", rid: t.dataset.rid, body: val(a === "reply" ? ".av-rep" : ".av-main"), v: data.vote === v ? 0 : v });
      if (a === "post" || a === "del" || a === "reply") { document.querySelectorAll(a === "reply" ? ".av-rep" : ".av-main").forEach(function (n) { n.remove(); }); if (a === "reply") replyTo = ""; else editing = false; }
      if (a === "post" || a === "reply") { localStorage.removeItem("dbm.avis.sync." + prof().id); sync(); }
      draw();
      var fx = a === "vote" ? data.vote === v && document.querySelector('#av-v [data-v="' + v + '"]') : a === "post" ? data.list.filter(function (c) { return c.mine; }).length && document.querySelector('#av [data-c="' + data.list.filter(function (c) { return c.mine; })[0].id + '"]') : a === "reply" ? Array.from(document.querySelectorAll('#av [data-c="' + id + '"] .av-r')).pop() : null;
      if (fx) fx.classList.add(a === "vote" ? "av-pop" : "av-new");
      if (a === "report") toast("Merci, c'est signalé");
    } catch (x) { toast(x.message); }
    t.disabled = false;
  });

  /* Épisodes : plus de badge « Diffusé » ; pas encore sorti (et sans lien) = grisé et inaccessible */
  var ec = epCardHtml;
  epCardHtml = function (s, i, ep) {
    var h = ec.apply(this, arguments).replace('<span class="bdg air">Diffusé</span>', "").replace("À suivre", "En cours").replace(/^(<article class="epc[^"]*?) next"/, '$1"');
    /* « En cours » = dernier épisode lancé sur cette série */
    var r = readResume()[s.id];
    if (r && String(r.si) === String(arguments[1]) && String(r.n) === String(ep.number)) h = h.replace(/^(<article class="epc[^"]*)"/, '$1 next"');
    /* sans lien, et sans date ou date future = Bientôt */
    if (!(ep.sources || []).length && (!ep.air_date || ep.air_date > new Date().toISOString().slice(0, 10))) {
      h = h.replace('<article class="epc', '<article inert class="epc soon');
      if (!ep.air_date) h = h.replace('En cours</span>', 'En cours</span><span class="bdg air">Bientôt</span>');
    }
    return h;
  };
  /* le badge se place tout de suite sur l'épisode lancé */
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".seasons [data-playep]"); if (!b) return;
    document.querySelectorAll(".seasons .epc.next").forEach(function (c) { c.classList.remove("next"); });
    b.closest(".epc").classList.add("next");
  }, true);
  var sb = stBody;
  stBody = function (t) {
    var h = sb.apply(this, arguments);
    if (t !== "general") return h;
    return h + '<div class="stsec"><div class="stlbl">Profil public</div><p class="stnote">Quand tu commentes, les autres peuvent ouvrir ton profil et voir ta liste, tes collections et ce que tu as regardé (jamais les fiches BL).</p><div class="stlist">' +
      stSwitch("private", "Rendre mon profil privé", "Ta liste, tes collections et tes vus sont cachés aux autres.", PREFS.private, "lang", 0) + '</div></div>';
  };
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-pref="private"]')) setTimeout(sync, 0); });
  if (curPath() === "/parametres") viewSettings();
  if (USERPATH.test(curPath())) viewMyList();
  var vs = viewSerie; viewSerie = function (id) { var r = vs.apply(this, arguments); mount(id); return r; };
  var tl = panTabList; panTabList = function () { var l = tl(); l.push(["mod", "Modération", "key", 0]); return l; };
  var pb = panBody; panBody = function (t) { return t === "mod" ? '<div id="av-mod" class="av"></div>' : pb(t); };
  var pa = panAfter; panAfter = function () { pa(); modLoad(); };
  var m = curPath().match(/^\/serie\/([^\/]+)/);
  if (m) { if (document.querySelector("#app .detail")) viewSerie(decodeURIComponent(m[1])); } else if (curPath() === "/panel" && document.getElementById("panroot")) viewPanel();
})();
