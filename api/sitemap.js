/* Plan du site pour Google : pages principales + une adresse par fiche du catalogue. Servi sur /sitemap.xml */
const SITE = process.env.SITE_URL || "https://dramabym.online";
const x = (v) => String(v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
module.exports = async (req, res) => {
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0];
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0];
  let liste = [];
  try { const cat = await (await fetch(proto + "://" + host + "/catalog.json")).json(); liste = Array.isArray(cat) ? cat : (cat && cat.series) || []; } catch (e) {}
  const u = [["/", "daily", "1.0"], ["/series", "daily", "0.8"], ["/films", "daily", "0.8"], ["/calendrier", "daily", "0.6"]]
    .map((p) => "  <url><loc>" + SITE + p[0] + "</loc><changefreq>" + p[1] + "</changefreq><priority>" + p[2] + "</priority></url>");
  liste.forEach((s) => {
    if (!s || !s.id || !s.name) return;
    const d = s.updatedAt ? new Date(s.updatedAt).toISOString().slice(0, 10) : "";
    u.push("  <url><loc>" + SITE + "/serie/" + x(encodeURIComponent(s.id)) + "</loc>" + (d ? "<lastmod>" + d + "</lastmod>" : "") + "<priority>0.7</priority></url>");
  });
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.status(200).end('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + u.join("\n") + "\n</urlset>\n");
};
