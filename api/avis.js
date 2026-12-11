/* Comptes, commentaires et votes (Redis ajouté depuis Vercel > Storage).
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
async function json() { var v = await db.apply(null, arguments); return v ? JSON.parse(v) : null; }
function pack(show, user) { return Buffer.from(JSON.stringify([show, user])).toString("base64url"); }
function unpack(id) { try { return JSON.parse(Buffer.from(String(id), "base64url").toString()); } catch (e) { return ["", ""]; } }
function view(c) { return { id: pack(c.show, c.user), body: c.body, show_id: c.show, show_name: c.name, hidden: c.hidden, reports: c.reports, created_at: c.at, users: { pseudo: c.pseudo } }; }
async function drop(show, user) { await db("HDEL", "c:" + show, user); await db("ZREM", "cidx", pack(show, user)); }
function mac(s) { return crypto.createHmac("sha256", "avis:" + KEY).update(s).digest("base64url"); }
function same(a, b) { return crypto.timingSafeEqual(Buffer.from(mac(a)), Buffer.from(mac(b))); }
function sign(id) { var p = id + "." + (Date.now() + 90 * 86400000); return p + "." + mac(p); }
function uid(t) { var p = String(t || "").split("."); return p.length === 3 && same(p[2], mac(p[0] + "." + p[1])) && +p[1] > Date.now() ? p[0] : null; }
function hash(pw, salt) { salt = salt || crypto.randomBytes(16).toString("hex"); return salt + ":" + crypto.scryptSync(pw, salt, 32).toString("hex"); }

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
    if (op === "register" || op === "login") {
      if (limited(op + ip, op === "login" ? 10 : 3, 3600000)) return out(429, { error: "Trop d'essais, réessaie plus tard" });
      var pseudo = String(b.pseudo || "").trim(), pw = String(b.password || ""), key = pseudo.toLowerCase();
      if (!/^[\p{L}\p{N}_ -]{3,20}$/u.test(pseudo) || clean(pseudo) !== pseudo) return out(400, { error: "Pseudo : 3 à 20 lettres ou chiffres" });
      if (pw.length < 6 || pw.length > 100) return out(400, { error: "Mot de passe : 6 caractères minimum" });
      var u;
      if (op === "register") {
        u = { pseudo: pseudo, pass: hash(pw) };
        if (!(await db("SET", "u:" + key, JSON.stringify(u), "NX"))) return out(409, { error: "Ce pseudo est déjà pris" });
      } else {
        u = await json("GET", "u:" + key);
        if (!u || !same(hash(pw, u.pass.split(":")[0]), u.pass)) return out(401, { error: "Pseudo ou mot de passe incorrect" });
      }
      return out(200, { token: sign(Buffer.from(key).toString("base64url")), pseudo: u.pseudo });
    }

    if (op.indexOf("mod") === 0) {
      if (limited("mod" + ip, 60, 600000)) return out(429, { error: "Trop d'essais" });
      if (!E.MOD_PASSWORD || !same(String(b.mod || ""), E.MOD_PASSWORD)) return out(401, { error: "Mot de passe modération incorrect" });
      var t = unpack(b.id), c = t[0] ? await json("HGET", "c:" + t[0], t[1]) : null;
      if (c && op === "modDel") await drop(c.show, c.user);
      if (c && op === "modShow") { c.hidden = false; c.reports = []; await db("HSET", "c:" + c.show, c.user, JSON.stringify(c)); }
      if (c && op === "modBan") {
        var bu = await json("GET", "u:" + c.user); bu.banned = true; await db("SET", "u:" + c.user, JSON.stringify(bu));
        for (var id of await db("ZRANGE", "cidx", 0, -1)) { var x = unpack(id); if (x[1] === c.user) await drop(x[0], x[1]); }
        for (var sh of await db("SMEMBERS", "uv:" + c.user)) await db("HDEL", "v:" + sh, c.user);
      }
      var all = [];
      for (var i of await db("ZRANGE", "cidx", 0, 199, "REV")) { var y = unpack(i), z = await json("HGET", "c:" + y[0], y[1]); if (z) all.push(view(z)); }
      return out(200, { list: all });
    }

    var t2 = uid(b.token), me = t2 ? Buffer.from(t2, "base64url").toString() : null, acc = null;
    if (op !== "list") {
      acc = me && await json("GET", "u:" + me);
      if (!acc) return out(401, { error: "Connecte-toi d'abord" });
      if (acc.banned) return out(403, { error: "Compte bloqué" });
      if (limited("w" + me, 20, 60000)) return out(429, { error: "Doucement, réessaie dans une minute" });
    }
    if (op === "post") {
      var text = clean(b.body).slice(0, 600);
      if (text.length < 2) return out(400, { error: "Commentaire vide (les liens sont retirés)" });
      if (PUB.test(text)) return out(400, { error: "La publicité n'est pas autorisée" });
      /* un champ par compte = un seul commentaire par fiche */
      var old = await json("HGET", "c:" + show, me) || { hidden: false, reports: [], at: new Date().toISOString() };
      Object.assign(old, { show: show, name: String(b.name || "").slice(0, 120), user: me, pseudo: acc.pseudo, body: text });
      await db("HSET", "c:" + show, me, JSON.stringify(old));
      await db("ZADD", "cidx", Date.parse(old.at), pack(show, me));
    }
    if (op === "del") await drop(show, me);
    if (op === "vote") {
      if (b.v === 1 || b.v === -1) { await db("HSET", "v:" + show, me, b.v); await db("SADD", "uv:" + me, show); }
      else await db("HDEL", "v:" + show, me);
    }
    if (op === "report") {
      var w = unpack(b.id), r = await json("HGET", "c:" + w[0], w[1]);
      if (r && r.reports.indexOf(me) < 0) { r.reports.push(me); if (r.reports.length >= 3) r.hidden = true; await db("HSET", "c:" + w[0], w[1], JSON.stringify(r)); }
    }
    var cm = (await db("HVALS", "c:" + show)).map(function (v) { return JSON.parse(v); }).sort(function (p, q) { return p.at < q.at ? 1 : -1; });
    var votes = (await db("HVALS", "v:" + show)).map(Number);
    return out(200, {
      up: votes.filter(function (v) { return v === 1; }).length, down: votes.filter(function (v) { return v === -1; }).length,
      vote: me ? +(await db("HGET", "v:" + show, me) || 0) : 0,
      list: cm.filter(function (c) { return !c.hidden || c.user === me; }).slice(0, 100).map(function (c) { return { id: pack(c.show, c.user), body: c.body, at: c.at, pseudo: c.pseudo, mine: c.user === me }; })
    });
  } catch (e) { console.error(e); return out(500, { error: "Erreur serveur" }); }
};
