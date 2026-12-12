/* Commentaires et votes liés aux profils du site (Redis ajouté depuis Vercel > Storage).
   Seule variable à créer : MOD_PASSWORD (modération). */
var crypto = require("crypto");
var E = process.env, hits = {};
var URL_ = E.KV_REST_API_URL || E.UPSTASH_REDIS_REST_URL, KEY = E.KV_REST_API_TOKEN || E.UPSTASH_REDIS_REST_TOKEN;
function limited(k, max, win) {
  var now = Date.now(); if (Object.keys(hits).length > 3000) hits = {};
  var a = (hits[k] || []).filter(function (t) { return now - t < win; });
  hits[k] = a; if (a.length >= max) return true; a.push(now); return false;
}
async function db() {
  var r = await fetch(URL_, { method: "POST", headers: { Authorization: "Bearer " + KEY }, body: JSON.stringify(Array.from(arguments)) });
  var j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.status);
  return j.result;
}
async function pipe(cmds) {
  var r = await fetch(URL_ + "/pipeline", { method: "POST", headers: { Authorization: "Bearer " + KEY }, body: JSON.stringify(cmds) });
  var j = await r.json(); if (!r.ok) throw new Error(r.status);
  return j.map(function (x) { return x.result; });
}
async function json() { var v = await db.apply(null, arguments); return v ? JSON.parse(v) : null; }
function pack(show, user) { return Buffer.from(JSON.stringify([show, user])).toString("base64url"); }
function unpack(id) { try { return JSON.parse(Buffer.from(String(id), "base64url").toString()); } catch (e) { return ["", ""]; } }
function view(c) { return { id: pack(c.show, c.user), body: c.body, show_id: c.show, show_name: c.name, hidden: c.hidden, reports: c.reports, created_at: c.at, users: { pseudo: c.pseudo } }; }
async function drop(show, user) { await db("HDEL", "c:" + show, user); await db("ZREM", "cidx", pack(show, user)); await db("DEL", "r:" + pack(show, user)); }
async function replies(cid) { return (await db("HVALS", "r:" + cid)).map(function (v) { return JSON.parse(v); }).sort(function (a, b) { return a.at < b.at ? -1 : 1; }); }
async function people(ids) {
  var set = Array.from(new Set(ids)), map = {};
  if (set.length) (await db.apply(null, ["MGET"].concat(set.map(function (i) { return "p:" + i; })))).forEach(function (v, n) { map[set[n]] = v ? JSON.parse(v) : {}; });
  return map;
}
function mac(s) { return crypto.createHmac("sha256", "avis:" + KEY).update(s).digest("base64url"); }
function same(a, b) { return crypto.timingSafeEqual(Buffer.from(mac(a)), Buffer.from(mac(b))); }
function sha(v) { return crypto.createHash("sha256").update(v).digest("hex"); }

/* Listes publiques d'un profil : uniquement des identifiants de fiches */
var KINDS = ["list", "going", "done", "drop", "films"];
function lists(v) {
  var o = {};
  KINDS.forEach(function (k) { o[k] = (v && Array.isArray(v[k]) ? v[k] : []).map(String).filter(function (i) { return /^[\w.-]{1,40}$/.test(i); }).slice(0, 200); });
  /* collections : texte nettoyé comme les commentaires, pas d'image personnalisée */
  var txt = function (t, max) { var s = clean(t).slice(0, max); return PUB.test(s) ? "" : s; };
  o.cols = (v && Array.isArray(v.cols) ? v.cols : []).slice(0, 20).map(function (c) {
    c = c || {};
    return { n: txt(c.n, 40), d: txt(c.d, 140), c: c.c | 0, e: c.e | 0, f: c.f | 0, s: c.s | 0, o: c.o ? 1 : 0,
      i: (Array.isArray(c.i) ? c.i : []).map(String).filter(function (i) { return /^[\w.-]{1,40}$/.test(i); }).slice(0, 100) };
  });
  return o;
}

/* Retire liens, domaines, invitations, e-mails et numéros. */
var TLD = "(?:com|net|org|fr|ma|io|co|tv|me|gg|xyz|app|site|online|shop|info|biz|ru|to|cc|link|live|top|vip|club|ly)";
function clean(v) {
  return String(v || "").normalize("NFKC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, " ")
    .replace(/\s*[\[(]\s*(?:\.|dot|point)\s*[\])]\s*/gi, ".")
    .replace(/\b[\w.+-]+@[\w-]+\.\w+\b/g, " ")
    .replace(/(?:https?|hxxps?)\s*:\s*\/\/\S+|\bwww\.\S+/gi, " ")
    .replace(new RegExp("\\b(?:[a-z0-9-]+\\.)+" + TLD + "\\b(?:\\/\\S*)?", "gi"), " ")
    .replace(/\b(?:discord(?:app)?|telegram|whatsapp)\s*(?:\.|\/)\S+/gi, " ")
    .replace(/\+?\d(?:[ .-]?\d){8,}/g, " ")
    .replace(/\s+/g, " ").trim();
}
var PUB = /code promo|parrainage|gagne[zr]? de l'argent|casino|1xbet|crypto|iptv|abonne[ -]?(toi|vous)|suis[ -]moi sur/i;

module.exports = async function (req, res) {
  function out(c, o) { res.status(c).json(o); }
  if (req.method !== "POST") return out(405, { error: "POST uniquement" });
  try { if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) return out(403, { error: "Origine refusée" }); } catch (e) { return out(403, { error: "Origine refusée" }); }
  if (!URL_ || !KEY) return out(501, { error: "Avis non configurés" });
  var b = req.body || {}; if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  var op = String(b.op), ip = String(req.headers["x-forwarded-for"] || "?").split(",")[0];
  var show = String(b.show || "").slice(0, 40);
  try {
    if (op.indexOf("mod") === 0) {
      if (limited("mod" + ip, 60, 600000)) return out(429, { error: "Trop d'essais" });
      if (!E.MOD_PASSWORD || !same(String(b.mod || ""), E.MOD_PASSWORD)) return out(401, { error: "Mot de passe modération incorrect" });
      /* le profil du Head admin reçoit le badge ADMIN dans les commentaires */
      if (op === "modOwner") {
        if (!/^[0-9a-f]{64}$/.test(String(b.key))) return out(401, { error: "Choisis d'abord un profil" });
        await db("SET", "owner", sha(b.key));
      }
      var t = unpack(b.id), c = t[0] ? await json("HGET", "c:" + t[0], t[1]) : null;
      if (c && op === "modDel") await drop(c.show, c.user);
      if (c && op === "modDelReply") await db("HDEL", "r:" + b.id, String(b.rid));
      if (c && op === "modShow") { c.hidden = false; c.reports = []; await db("HSET", "c:" + c.show, c.user, JSON.stringify(c)); }
      if (c && op === "modBan") {
        await db("SADD", "ban", c.user); await db("DEL", "p:" + c.user);
        for (var id of await db("ZRANGE", "cidx", 0, -1)) { var x = unpack(id); if (x[1] === c.user) await drop(x[0], x[1]);
          else for (var rr of await replies(id)) if (rr.user === c.user) await db("HDEL", "r:" + id, rr.rid); }
        for (var sh of await db("SMEMBERS", "uv:" + c.user)) await db("HDEL", "v:" + sh, c.user);
      }
      var all = [];
      for (var i of await db("ZRANGE", "cidx", 0, 199, "REV")) { var y = unpack(i), z = await json("HGET", "c:" + y[0], y[1]); if (z) all.push(Object.assign(view(z), { replies: (await replies(i)).map(function (q) { return { rid: q.rid, body: q.body, pseudo: q.pseudo, reports: q.reports.length }; }) })); }
      /* fiches avec au moins 1 like */
      var keys = [], cur = "0";
      do { var sc = await db("SCAN", cur, "MATCH", "v:*", "COUNT", 500); cur = sc[0]; keys = keys.concat(sc[1]); } while (cur !== "0" && keys.length < 2000);
      var likes = [];
      if (keys.length) (await pipe(keys.map(function (k) { return ["HVALS", k]; }))).forEach(function (vals, n) {
        var v = vals.map(Number), up = v.filter(function (x) { return x === 1; }).length;
        if (up > 0) likes.push({ show_id: keys[n].slice(2), up: up, down: v.length - up });
      });
      likes.sort(function (a, b) { return b.up - a.up; });
      return out(200, { list: all, likes: likes.slice(0, 100) });
    }

    if (op === "fixes") {   /* « Ça remarche » : liens signalés puis réparés, par identifiant d'appareil */
      if (limited("fx" + ip, 30, 60000) || !/^[0-9a-f]{8}$/.test(String(b.vid))) return out(200, { list: [] });
      return out(200, { list: (await db("LRANGE", "dn:" + b.vid, 0, 19)).map(function (v) { return JSON.parse(v); }) });
    }
    /* noms des profils, pour la page Head admin : l'ID est recalculé ici à partir de la base secrète du profil */
    if (op === "setName") {
      var nom = clean(b.pseudo).replace(/[<>"'\\`]/g, "").slice(0, 30);
      if (limited("sn" + ip, 20, 60000) || !nom || PUB.test(nom)) return out(400, { error: "Nom refusé" });
      for (var base of (Array.isArray(b.bases) ? b.bases : []).slice(0, 2)) if (/^[lc]:[\w-]{1,80}$/.test(String(base))) await db("SET", "nm:" + sha("dbm-profil:" + base).slice(0, 8).toUpperCase(), nom);
      return out(200, { ok: true });
    }
    if (op === "names") {
      if (limited("nm" + ip, 60, 60000)) return out(429, { error: "Doucement, réessaie dans une minute" });
      var ids = (Array.isArray(b.ids) ? b.ids : []).map(String).filter(function (i) { return /^[0-9A-F]{8}$/.test(i); }).slice(0, 100), noms = {};
      if (ids.length) (await db.apply(null, ["MGET"].concat(ids.map(function (i) { return "nm:" + i; })))).forEach(function (v, n) { if (v) noms[ids[n]] = v; });
      return out(200, { names: noms });
    }
    /* le profil envoie une clé secrète ; seule son empreinte est gardée */
    var me = /^[0-9a-f]{64}$/.test(String(b.key)) ? sha(b.key) : null;
    var pseudo = clean(b.pseudo).slice(0, 20);
    if (!pseudo || PUB.test(pseudo)) pseudo = "Anonyme";
    if (op === "profile") {
      if (limited("pr" + ip, 60, 60000)) return out(429, { error: "Doucement, réessaie dans une minute" });
      var uid = String(b.uid || ""), pr = /^[0-9a-f]{64}$/.test(uid) ? await json("GET", "p:" + uid) : null;
      if (!pr) return out(404, { error: "Profil pas encore synchronisé" });
      return out(200, { pseudo: pr.pseudo || "", avatar: pr.avatar || "", photo: pr.photo || "", owner: uid === await db("GET", "owner"), private: !!pr.private, lists: pr.private ? null : pr.lists || null });
    }
    if (op !== "list") {
      if (!me) return out(401, { error: "Crée un profil d'abord" });
      if (await db("SISMEMBER", "ban", me)) return out(403, { error: "Profil bloqué" });
      if (limited("w" + ip, 20, 60000)) return out(429, { error: "Doucement, réessaie dans une minute" });
    }
    if (op === "notifs") {
      var alive = [];
      for (var raw of await db("LRANGE", "n:" + me, 0, 19)) { var nt = JSON.parse(raw); if (await db("HEXISTS", "r:" + nt.cid, nt.rid)) alive.push(nt); }
      return out(200, { list: alive });
    }
    var ref = unpack(b.id), parent = (op === "reply" || op === "report" || op === "delReply") ? await json("HGET", "c:" + ref[0], ref[1]) : null;
    var rk = parent ? "r:" + pack(ref[0], ref[1]) : "";
    if (op === "post" || op === "reply" || op === "sync") {
      var was = await json("GET", "p:" + me);
      /* "sync" ne crée rien : seuls ceux qui ont déjà commenté ont un profil public */
      if (op === "sync" && !was) return out(200, { known: false });
      var av = /^[\w:]{1,40}$/.test(String(b.avatar || "")) ? String(b.avatar || "") : "";
      var photo = /^data:image\/jpeg;base64,[A-Za-z0-9+\/=]{20,160000}$/.test(String(b.photo)) ? b.photo : "";
      var prof = Object.assign({}, was, { pseudo: pseudo, avatar: av, photo: photo, private: !!b.private });
      if (prof.private) delete prof.lists; else if (op === "sync") prof.lists = lists(b.lists);
      await db("SET", "p:" + me, JSON.stringify(prof));
      if (op === "sync") return out(200, { known: true });
    }
    if (op === "reply") {
      var rt = clean(b.body).slice(0, 300);
      if (!parent || parent.hidden) return out(404, { error: "Commentaire introuvable" });
      if (rt.length < 2 || PUB.test(rt)) return out(400, { error: "Réponse vide ou publicitaire" });
      var have = await replies(pack(ref[0], ref[1]));
      if (have.length >= 50 || have.filter(function (q) { return q.user === me; }).length >= 20) return out(429, { error: "Limite de réponses atteinte" });
      /* réponse à une réponse : on garde à qui elle s'adresse */
      var to = b.rid ? have.filter(function (q) { return q.rid === String(b.rid); })[0] : null;
      if (b.rid && !to) return out(404, { error: "Ce message n'existe plus" });
      var rid = Date.now().toString(36) + crypto.randomBytes(4).toString("hex");
      await db("HSET", rk, rid, JSON.stringify({ rid: rid, user: me, pseudo: pseudo, body: rt, at: new Date().toISOString(), reports: [], to: to ? to.rid : undefined, toUid: to ? to.user : undefined, toName: to ? to.pseudo : undefined }));
      /* cloche : l'auteur du commentaire et la personne à qui on répond */
      for (var dest of new Set([parent.user, to ? to.user : parent.user])) if (dest !== me) {
        await db("LPUSH", "n:" + dest, JSON.stringify({ rid: rid, cid: pack(ref[0], ref[1]), sid: parent.show, name: parent.name, from: pseudo, text: rt.slice(0, 120), at: Date.now() }));
        await db("LTRIM", "n:" + dest, 0, 29);
      }
    }
    if (parent && (op === "delReply" || (op === "report" && b.rid))) {
      var q = await json("HGET", rk, String(b.rid));
      if (q && op === "delReply" && q.user === me) await db("HDEL", rk, q.rid);
      if (q && op === "report" && q.reports.indexOf(me) < 0) { q.reports.push(me); await db("HSET", rk, q.rid, JSON.stringify(q)); }
    }
    if (op === "post") {
      var text = clean(b.body).slice(0, 600);
      if (text.length < 2) return out(400, { error: "Commentaire vide (les liens sont retirés)" });
      if (PUB.test(text)) return out(400, { error: "La publicité n'est pas autorisée" });
      /* un champ par compte = un seul commentaire par fiche */
      var old = await json("HGET", "c:" + show, me) || { hidden: false, reports: [], at: new Date().toISOString() };
      Object.assign(old, { show: show, name: String(b.name || "").slice(0, 120), user: me, pseudo: pseudo, body: text });
      await db("HSET", "c:" + show, me, JSON.stringify(old));
      await db("ZADD", "cidx", Date.parse(old.at), pack(show, me));
    }
    if (op === "del") await drop(show, me);
    if (op === "vote") {
      if (b.v === 1 || b.v === -1) { await db("HSET", "v:" + show, me, b.v); await db("SADD", "uv:" + me, show); }
      else await db("HDEL", "v:" + show, me);
    }
    if (op === "report" && !b.rid) {
      var w = unpack(b.id), r = await json("HGET", "c:" + w[0], w[1]);
      if (r && r.reports.indexOf(me) < 0) { r.reports.push(me); if (r.reports.length >= 3) r.hidden = true; await db("HSET", "c:" + w[0], w[1], JSON.stringify(r)); }
    }
    var cm = (await db("HVALS", "c:" + show)).map(function (v) { return JSON.parse(v); }).sort(function (p, q) { return p.at < q.at ? 1 : -1; });
    var votes = (await db("HVALS", "v:" + show)).map(Number);
    var shown = cm.filter(function (c) { return !c.hidden || c.user === me; }).slice(0, 100);
    for (var c2 of shown) c2.replies = (await replies(pack(c2.show, c2.user))).filter(function (q) { return q.reports.length < 3 || q.user === me; });
    var who = await people([].concat.apply([], shown.map(function (c) { return [c.user].concat(c.replies.map(function (q) { return q.user; }), c.replies.map(function (q) { return q.toUid; }).filter(Boolean)); })));
    var owner = await db("GET", "owner");
    function face(x) { return { owner: x.user === owner, uid: x.user, pseudo: (who[x.user] || {}).pseudo || x.pseudo, avatar: (who[x.user] || {}).avatar || "", photo: (who[x.user] || {}).photo || "", body: x.body, at: x.at, mine: x.user === me }; }
    return out(200, {
      up: votes.filter(function (v) { return v === 1; }).length, down: votes.filter(function (v) { return v === -1; }).length,
      vote: me ? +(await db("HGET", "v:" + show, me) || 0) : 0,
      list: shown.map(function (c) { return Object.assign(face(c), { id: pack(c.show, c.user), replies: c.replies.map(function (q) { return Object.assign(face(q), { rid: q.rid, to: q.to, toName: q.to ? (who[q.toUid] || {}).pseudo || q.toName : undefined }); }) }); })
    });
  } catch (e) { console.error(e); return out(500, { error: "Erreur serveur" }); }
};
