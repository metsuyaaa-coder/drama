/* Avis : 👍/👎, commentaires sur les fiches, onglet Modération du panel. */
(function () {
  var P = {
    up: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.500 2.500 3.500L13 9h6a2 2 0 012 2.300l-1.200 7A2 2 0 0117.800 20H7"/>',
    down: '<path d="M7 13V4H4v9zM7 13l4 8c2 0 3-1.500 2.500-3.500L13 15h6a2 2 0 002-2.300l-1.200-7A2 2 0 0017.800 4H7"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', reply: '<path d="M9 7l-5 5 5 5M4 12h10a6 6 0 016 6"/>', pen: '<path d="M4 20l4-1L19 8l-3-3L5 16z"/>',
    flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[n] + '</svg>'; }
  var css = document.createElement("style");
  css.textContent = ".seasons .epbar{flex-wrap:nowrap!important;gap:8px}.seasons .epbar .seasonpick{min-width:0}.seasons .epbar .seasontog{white-space:nowrap}.seasons .epbar>:last-child{flex:none}@media (max-width:420px){.seasons .seasonpick .seasontog{padding:10px;gap:7px}.seasons .seasonpick .seasontog .cnt{padding:3px 6px;font-size:11px}}@media (max-width:350px){.seasons .seasonpick .seasontog .cnt{display:none}}" +
    ".av{scroll-margin-top:90px}.av-b{transition:transform .15s,background .2s}.av-b:active{transform:scale(.9)}.av-b:disabled{opacity:.5}.av-b.pop{animation:avpop .5s}.av-b.pop svg{animation:avspin .6s}.av-c.new,.av-r.new{animation:avin .6s both,avglow 1.6s}.av-c.more{animation:avin .45s both}" +
    "@keyframes avpop{40%{transform:scale(1.25)}70%{transform:scale(.94)}}@keyframes avspin{40%{transform:rotate(-18deg) translateY(-3px)}}@keyframes avin{from{opacity:0;transform:translateY(18px) scale(.97)}}@keyframes avglow{30%{box-shadow:0 0 0 2px var(--acc)}}@media (prefers-reduced-motion:reduce){.av *,.av-b{animation:none!important}}html.noanim .av *,html.noanim .av-b{animation:none!important}" +
    ".av-b svg{width:18px;height:18px;flex:none}.av-pf{width:40px;height:40px;flex:none;border-radius:8px;overflow:hidden;background:var(--s1)}.av-pf img,.av-pf svg{display:block;width:100%!important;height:100%!important;object-fit:cover;border-radius:0!important}.av-r{margin:10px 0 0 20px;padding-left:14px;border-left:2px solid var(--line)}" +
    ".seasons details.season summary{display:none!important}.epc.soon{filter:grayscale(1);opacity:.4}.av{margin-top:40px;margin-bottom:40px}.av h2{font:900 30px var(--display);text-transform:uppercase;display:flex;gap:10px;align-items:center;margin:0 0 16px}.av svg{width:18px;height:18px;flex:none}" +
    ".av-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}.av-b{display:inline-flex;gap:8px;align-items:center;background:var(--s1);color:var(--fg);border:1px solid var(--line);border-radius:999px;padding:9px 16px;font:700 14px var(--body);cursor:pointer}.av-b.on{background:var(--acc);color:var(--on-acc)}.av-s{background:none;padding:5px 10px;font-size:12px;color:var(--dim)}" +
    ".av-in{width:100%;background:var(--panel);color:var(--fg);border:1px solid var(--line);border-radius:14px;padding:12px 14px;font:500 15px var(--body)}.av-box{display:grid;gap:10px;margin:16px 0;max-width:720px}" +
    ".av-c{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:14px 16px;max-width:720px;margin-top:10px;overflow-wrap:anywhere}.av-c p{margin:8px 0}.av-c small{color:var(--dim)}";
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
    if (p) { o.key = await pkey(p); o.pseudo = p.name; if (o.op === "post" || o.op === "reply") { o.avatar = p.avatar; o.photo = p.photo || ""; } }
    var r = await fetch("/api/avis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || "Erreur");
    return j;
  }

  /* ---- Fiche ---- */
  var sid = "", data = null, editing = false, replyTo = "", limit = 7, from = 99999;
  function pic(x) { return '<span class="av-pf">' + (PF.html ? PF.html(x.avatar, x.photo, 40) : ic("user")) + '</span>'; }
  function head(x) { return '<div class="av-row">' + pic(x) + '<div><b>' + esc(x.pseudo) + '</b><br><small>' + new Date(x.at).toLocaleDateString("fr-FR") + '</small></div></div><p>' + esc(x.body) + '</p>'; }
  function btn(a, icon, label, id, rid) { return '<button type="button" class="av-b av-s" data-av="' + a + '" data-id="' + (id || "") + '" data-rid="' + (rid || "") + '">' + ic(icon) + label + '</button>'; }
  function field(cls, max, hint, value, a, label, id) { return '<textarea class="av-in ' + cls + '" rows="3" maxlength="' + max + '" placeholder="' + hint + '">' + esc(value) + '</textarea><div class="av-row"><button type="button" class="btn" data-av="' + a + '" data-id="' + (id || "") + '">' + label + '</button></div>'; }
  function draw() {
    var el = document.getElementById("av"); if (!el || !data) return;
    var p = prof(), own = data.list.filter(function (c) { return c.mine; })[0];
    var keep = function (s, d) { var n = el.querySelector(s); return n ? n.value : d; };
    var draft = keep(".av-main", own ? own.body : ""), rdraft = keep(".av-rep", "");
    var vb = function (v, n, icon, label) { return '<button type="button" class="av-b' + (data.vote === v ? ' on' : '') + '" data-av="vote" data-v="' + v + '" aria-label="' + label + '" aria-pressed="' + (data.vote === v) + '">' + ic(icon) + n + '</button>'; };
    var top = document.getElementById("av-v");
    if (top) top.innerHTML = '<button type="button" class="av-b" data-av="goto">' + ic("chat") + 'Commentaires ' + data.list.length + '</button>' + vb(1, data.up, "up", "J'aime") + vb(-1, data.down, "down", "Je n'aime pas");
    var form = !p ? '<small class="note">Crée un profil pour commenter et voter.</small><div class="av-row"><button type="button" class="btn" data-av="profil">Créer un profil</button></div>'
      : (!own || editing) ? field("av-main", 600, "Ton commentaire, sans liens ni pub", draft, "post", own ? "Enregistrer" : "Publier") : "";
    el.innerHTML = '<h2>' + ic("chat") + 'Commentaires (' + data.list.length + ')</h2>' + (form ? '<div class="av-box">' + form + '</div>' : '') +
      (data.list.slice(0, limit).map(function (c, n) {
        return '<article class="av-c' + (n >= from ? ' more' : '') + '" data-c="' + c.id + '">' + head(c) + '<div class="av-row">' + btn("answer", "reply", "Répondre", c.id) + (c.mine ? btn("edit", "pen", "Modifier") + btn("del", "trash", "Supprimer", c.id) : btn("report", "flag", "Signaler", c.id)) + '</div>' +
          c.replies.map(function (r) { return '<div class="av-r">' + head(r) + (r.mine ? btn("delReply", "trash", "Supprimer", c.id, r.rid) : btn("report", "flag", "Signaler", c.id, r.rid)) + '</div>'; }).join("") +
          (replyTo === c.id ? '<div class="av-r av-box">' + field("av-rep", 300, "Ta réponse", rdraft, "reply", "Envoyer", c.id) + '</div>' : '') + '</article>';
      }).join("") || '<small class="note">Aucun commentaire. Lance la discussion !</small>') +
      (data.list.length > limit ? '<div class="av-row" style="margin-top:14px"><button type="button" class="av-b" data-av="plus">Afficher plus (' + (data.list.length - limit) + ')</button></div>' : '');
    from = 99999;
  }
  async function mount(id) {
    var app = document.getElementById("app"); if (!app.querySelector(".detail")) return;
    var el = document.getElementById("av");
    if (!el) { el = document.createElement("section"); el.id = "av"; el.className = "wrap av";
      var node = Array.from(app.querySelectorAll("h2,h3")).filter(function (n) { return /titres similaires/i.test(n.textContent); })[0];
      while (node && node.parentNode !== app) node = node.parentNode;
      app.insertBefore(el, node || null); }
    var row = app.querySelector(".detail .row");
    if (row && !document.getElementById("av-v")) row.insertAdjacentHTML("afterend", '<div id="av-v" class="av-row" style="margin-top:12px"></div>');
    sid = String(id); data = null; editing = false; replyTo = ""; limit = 7;
    try { var d = await api({ op: "list", show: sid }); if (sid === String(id)) { data = d; draw(); } } catch (e) { el.innerHTML = ""; }
  }

  /* ---- Modération ---- */
  async function modLoad(op, id, rid) {
    var el = document.getElementById("av-mod"); if (!el) return;
    if (!mod) { el.innerHTML = '<div class="av-box"><input class="av-in" id="av-m" type="password" placeholder="Mot de passe modération"><button type="button" class="btn" data-av="modin">Ouvrir</button></div>'; return; }
    try {
      var j = await api({ op: op || "modList", id: id, rid: rid, mod: mod });
      j.list.sort(function (a, b) { return b.reports.length - a.reports.length; });
      el.innerHTML = '<h2>' + ic("flag") + 'Commentaires (' + j.list.length + ')</h2>' + j.list.map(function (c) {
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

  document.addEventListener("click", async function (e) {
    var t = e.target.closest && e.target.closest("[data-av]"); if (!t) return;
    var a = t.dataset.av, id = t.dataset.id, val = function (s) { var n = document.querySelector(s); return n ? n.value : ""; };
    if (a === "modin") { mod = val("#av-m"); try { sessionStorage.setItem("dbm.mod", mod); } catch (x) {} return modLoad(); }
    if (/^mod/.test(a)) { /* 2 clics pour supprimer ou bannir */
      if (a !== "modShow" && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Confirmer ?"; return; }
      return modLoad(a, id, t.dataset.rid);
    }
    if (a === "profil" || (!prof() && /^(vote|answer|report)$/.test(a))) return openProfile();
    if (a === "goto") return document.getElementById("av").scrollIntoView({ behavior: "smooth" });
    if (a === "plus") { from = limit; limit += 7; return draw(); }
    if (a === "edit") { editing = true; return draw(); }
    if (a === "answer") { var o = document.querySelector(".av-rep"); if (o) o.value = ""; replyTo = replyTo === id ? "" : id; return draw(); }
    t.disabled = true;
    try {
      var h = document.querySelector(".detail h1"), v = +t.dataset.v;
      data = await api({ op: a, show: sid, id: id, name: h ? h.textContent.trim() : "", rid: t.dataset.rid, body: val(a === "reply" ? ".av-rep" : ".av-main"), v: data.vote === v ? 0 : v });
      if (a === "post" || a === "del" || a === "reply") { document.querySelectorAll(a === "reply" ? ".av-rep" : ".av-main").forEach(function (n) { n.remove(); }); if (a === "reply") replyTo = ""; else editing = false; }
      draw();
      var fx = a === "vote" ? data.vote === v && document.querySelector('#av-v [data-v="' + v + '"]') : a === "post" ? data.list.filter(function (c) { return c.mine; }).length && document.querySelector('#av [data-c="' + data.list.filter(function (c) { return c.mine; })[0].id + '"]') : a === "reply" ? Array.from(document.querySelectorAll('#av [data-c="' + id + '"] .av-r')).pop() : null;
      if (fx) fx.classList.add(a === "vote" ? "pop" : "new");
      if (a === "report") toast("Merci, c'est signalé");
    } catch (x) { toast(x.message); }
    t.disabled = false;
  });

  /* Épisodes : plus de badge « Diffusé » ; pas encore sorti (et sans lien) = grisé et inaccessible */
  var ec = epCardHtml;
  epCardHtml = function (s, i, ep) {
    var h = ec.apply(this, arguments).replace('<span class="bdg air">Diffusé</span>', "");
    if (ep.air_date > new Date().toISOString().slice(0, 10) && !(ep.sources || []).length) h = h.replace('<article class="epc', '<article inert class="epc soon');
    return h;
  };
  var vs = viewSerie; viewSerie = function (id) { var r = vs.apply(this, arguments); mount(id); return r; };
  var tl = panTabList; panTabList = function () { var l = tl(); l.push(["mod", "Modération", "key", 0]); return l; };
  var pb = panBody; panBody = function (t) { return t === "mod" ? '<div id="av-mod" class="av"></div>' : pb(t); };
  var pa = panAfter; panAfter = function () { pa(); modLoad(); };
  var m = curPath().match(/^\/serie\/([^\/]+)/);
  if (m) { if (document.querySelector("#app .detail")) viewSerie(decodeURIComponent(m[1])); } else if (curPath() === "/panel" && document.getElementById("panroot")) viewPanel();
})();
