/* Page « Marquer comme réparé » (lien dans le message Discord) : confirmation + petite note facultative,
   puis la personne qui a signalé reçoit « Ça remarche » dans sa cloche. */
var crypto = require("crypto");
var URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL, KEY = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
async function db() {
  var r = await fetch(URL_, { method: "POST", headers: { Authorization: "Bearer " + KEY }, body: JSON.stringify(Array.from(arguments)) });
  var j = await r.json(); if (!r.ok || j.error) throw new Error(j.error || r.status);
  return j.result;
}
function sig(rid) { return crypto.createHmac("sha256", "fix:" + KEY).update(rid).digest("base64url").slice(0, 22); }
function same(a, b) { a = Buffer.from(String(a)); b = Buffer.from(String(b)); return a.length === b.length && crypto.timingSafeEqual(a, b); }
var esc = (v) => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
function page(res, code, body) {
  res.setHeader("Content-Type", "text/html; charset=utf-8"); res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Frame-Options", "DENY");
  res.status(code).end('<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Lien réparé</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#000;color:#fff;font:16px/1.5 system-ui,sans-serif}main{width:min(440px,92vw);border:1px solid #333;padding:28px}h1{margin:0 0 8px;font-size:22px;text-transform:uppercase}p{color:#aaa}textarea{width:100%;box-sizing:border-box;margin:8px 0 16px;padding:12px;background:#111;color:#fff;border:1px solid #333;font:inherit}button{background:#fff;color:#000;border:0;padding:12px 22px;font:700 14px inherit;text-transform:uppercase;cursor:pointer}</style></head><body><main>' + body + "</main></body></html>");
}
module.exports = async function (req, res) {
  if (!URL_ || !KEY) return page(res, 501, "<h1>Non configuré</h1><p>La base Redis n'est pas connectée.</p>");
  var q = req.method === "POST" ? (typeof req.body === "string" ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {}) : req.query || {};
  var rid = String(q.r || "").replace(/[^0-9a-f]/g, "").slice(0, 12);
  if (!rid || !same(q.s || "", sig(rid))) return page(res, 403, "<h1>Lien invalide</h1><p>Ce lien n'est pas valable.</p>");
  try {
    var raw = await db("GET", "rp:" + rid);
    if (!raw) return page(res, 404, "<h1>Introuvable</h1><p>Ce signalement a expiré (30 jours) ou n'existe plus.</p>");
    var rp = JSON.parse(raw), what = esc(rp.title + (rp.sub ? " · " + rp.sub : ""));
    if (rp.fixed) return page(res, 200, "<h1>Déjà traité ✓</h1><p>" + what + "</p>");
    if (req.method !== "POST")
      return page(res, 200, '<h1>Lien réparé ?</h1><p>' + what + '</p><form method="post"><input type="hidden" name="r" value="' + rid + '"><input type="hidden" name="s" value="' + esc(q.s) + '"><label for="n">Un mot pour la personne (facultatif)</label><textarea id="n" name="note" rows="3" maxlength="200" placeholder="Ex. Nouveau lien mis, ça passe en VF"></textarea><button type="submit">Confirmer</button></form>');
    var note = String(q.note || "").replace(/https?:\/\/\S+/gi, "").replace(/\s+/g, " ").trim().slice(0, 200);
    rp.fixed = true; await db("SET", "rp:" + rid, JSON.stringify(rp), "EX", 2592000);
    await db("LPUSH", "dn:" + rp.vid, JSON.stringify({ rid: rid, title: rp.title, sub: rp.sub, note: note, at: Date.now() }));
    await db("LTRIM", "dn:" + rp.vid, 0, 29); await db("EXPIRE", "dn:" + rp.vid, 2592000);
    return page(res, 200, "<h1>C'est envoyé ✓</h1><p>La personne le verra dans sa cloche (avec ta note si tu en as mis une) à sa prochaine visite.</p>");
  } catch (e) { console.error(e); return page(res, 500, "<h1>Erreur</h1><p>Réessaie dans un instant.</p>"); }
};
