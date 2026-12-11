/* Avis : 👍/👎, commentaires sur les fiches, onglet Modération du panel. */
(function () {
  var P = {
    up: '<path d="M7 11v9H4v-9zM7 11l4-8c2 0 3 1.500 2.500 3.500L13 9h6a2 2 0 012 2.300l-1.200 7A2 2 0 0117.800 20H7"/>',
    down: '<path d="M7 13V4H4v9zM7 13l4 8c2 0 3-1.500 2.500-3.500L13 15h6a2 2 0 002-2.300l-1.200-7A2 2 0 0017.800 4H7"/>',
    chat: '<path d="M4 5h16v11H9l-5 4z"/>', flag: '<path d="M5 21V4h13l-3 4 3 4H5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>'
  };
  function ic(n) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + P[n] + '</svg>'; }
  var css = document.createElement("style");
  css.textContent = ".seasons details.season summary{display:none!important}.epc.soon{filter:grayscale(1);opacity:.4}.av{margin-top:40px;margin-bottom:40px}.av h2{font:900 30px var(--display);text-transform:uppercase;display:flex;gap:10px;align-items:center;margin:0 0 16px}.av svg{width:18px;height:18px;flex:none}" +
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
    if (p) { o.key = await pkey(p); o.pseudo = p.name; }
    var r = await fetch("/api/avis", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(o) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok) throw new Error(j.error || "Erreur");
    return j;
  }

  /* ---- Fiche ---- */
  var sid = "", data = null;
  function draw() {
    var el = document.getElementById("av"); if (!el || !data) return;
    var own = data.list.filter(function (c) { return c.mine; })[0];
    var old = el.querySelector("textarea"), draft = old ? old.value : (own ? own.body : "");
    var vb = function (v, n, icon, label) { return '<button type="button" class="av-b' + (data.vote === v ? ' on' : '') + '" data-av="vote" data-v="' + v + '" aria-label="' + label + '" aria-pressed="' + (data.vote === v) + '">' + ic(icon) + n + '</button>'; };
    var p = prof(), top = document.getElementById("av-v");
    if (top) top.innerHTML = vb(1, data.up, "up", "J'aime") + vb(-1, data.down, "down", "Je n'aime pas");
    el.innerHTML = '<h2>' + ic("chat") + 'Avis (' + data.list.length + ')</h2><div class="av-box">' +
      (p ? '<div class="av-row">' + ic("user") + '<b>' + esc(p.name) + '</b></div><textarea class="av-in" rows="3" maxlength="600" placeholder="Ton avis (1 par fiche, sans liens ni pub)">' + esc(draft) + '</textarea><div class="av-row"><button type="button" class="btn" data-av="post">' + (own ? "Modifier" : "Publier") + '</button></div>'
        : '<small class="note">Crée un profil pour commenter et voter.</small><div class="av-row"><button type="button" class="btn" data-av="profil">Créer un profil</button></div>') + '</div>' +
      (data.list.map(function (c) {
        return '<article class="av-c"><div class="av-row">' + ic("user") + '<b>' + esc(c.pseudo) + '</b><small>' + new Date(c.at).toLocaleDateString("fr-FR") + '</small></div><p>' + esc(c.body) + '</p><button type="button" class="av-b av-s" data-av="' + (c.mine ? "del" : "report") + '" data-id="' + c.id + '">' + ic(c.mine ? "trash" : "flag") + (c.mine ? "Supprimer" : "Signaler") + '</button></article>';
      }).join("") || '<small class="note">Aucun commentaire. Lance la discussion !</small>');
  }
  async function mount(id) {
    var app = document.getElementById("app"); if (!app.querySelector(".detail")) return;
    var el = document.getElementById("av");
    if (!el) { el = document.createElement("section"); el.id = "av"; el.className = "wrap av"; app.appendChild(el); }
    var row = app.querySelector(".detail .row");
    if (row && !document.getElementById("av-v")) row.insertAdjacentHTML("afterend", '<div id="av-v" class="av-row" style="margin-top:12px"></div>');
    sid = String(id); data = null;
    try { var d = await api({ op: "list", show: sid }); if (sid === String(id)) { data = d; draw(); } } catch (e) { el.innerHTML = ""; }
  }

  /* ---- Modération ---- */
  async function modLoad(op, id) {
    var el = document.getElementById("av-mod"); if (!el) return;
    if (!mod) { el.innerHTML = '<div class="av-box"><input class="av-in" id="av-m" type="password" placeholder="Mot de passe modération"><button type="button" class="btn" data-av="modin">Ouvrir</button></div>'; return; }
    try {
      var j = await api({ op: op || "modList", id: id, mod: mod });
      j.list.sort(function (a, b) { return b.reports.length - a.reports.length; });
      el.innerHTML = '<h2>' + ic("flag") + 'Commentaires (' + j.list.length + ')</h2>' + j.list.map(function (c) {
        var b = function (a, n, t) { return '<button type="button" class="av-b av-s" data-av="' + a + '" data-id="' + c.id + '">' + ic(n) + t + '</button>'; };
        return '<article class="av-c"><b>' + esc(c.users.pseudo) + '</b> · <a href="/serie/' + esc(c.show_id) + '">' + esc(c.show_name || c.show_id) + '</a> <small>' + (c.reports.length ? "· " + c.reports.length + " signalement(s)" : "") + (c.hidden ? " · masqué" : "") + '</small><p>' + esc(c.body) + '</p><div class="av-row">' + b("modDel", "trash", "Supprimer") + (c.reports.length || c.hidden ? b("modShow", "up", "Valider") : "") + b("modBan", "user", "Bannir") + '</div></article>';
      }).join("");
    } catch (e) { toast(e.message); mod = ""; modLoad(); }
  }

  document.addEventListener("click", async function (e) {
    var t = e.target.closest && e.target.closest("[data-av]"); if (!t) return;
    var a = t.dataset.av, id = t.dataset.id, val = function (s) { var n = document.querySelector(s); return n ? n.value : ""; };
    if (a === "modin") { mod = val("#av-m"); try { sessionStorage.setItem("dbm.mod", mod); } catch (x) {} return modLoad(); }
    if (/^mod/.test(a)) { /* 2 clics pour supprimer ou bannir */
      if (a !== "modShow" && !t.dataset.sure) { t.dataset.sure = 1; t.textContent = "Confirmer ?"; return; }
      return modLoad(a, id);
    }
    if (a === "profil" || (a === "vote" && !prof())) return PF.open("choose");
    t.disabled = true;
    try {
      var h = document.querySelector(".detail h1"), v = +t.dataset.v;
      data = await api({ op: a, show: sid, id: id, name: h ? h.textContent.trim() : "", body: val("#av textarea"), v: data.vote === v ? 0 : v });
      if (a === "post" || a === "del") { var ta = document.querySelector("#av textarea"); if (ta) ta.remove(); }
      draw(); if (a === "report") toast("Merci, c'est signalé");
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
