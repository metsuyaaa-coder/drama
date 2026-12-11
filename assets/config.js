
/* ===== Configuration ===== */
var CONFIG = {
  TOKEN: "",       /* jeton TMDB : à coller via « Clé TMDB » en mode admin */
  ADMIN_HASH: "",  /* ancien format (un seul admin) : laisse vide, les admins sont dans ADMINS */
  ADMINS: [{ name: "NEBULA", hash: "614d778ed0cba5ca0a8417fb496e2cb752f2e111ed385d663c6771cb040b9266" }],  /* liste des admins : gérée depuis /headadmin */
 BL_UPLOADERS: [{ name: "INZAGHI", hash: "f2b389cb62c7b7b2b6d0388e5cbf855f412d450b7d824000b000445f5e5ba926" }],  /* uploadeurs BL (accès limité à l'onglet BL) : gérés depuis /headadmin, colle ici la ligne BL_UPLOADERS qu'il te donne */
  ADMIN_PROFILES: [],  /* LISTE BLANCHE : IDs des profils autorisés à se connecter en admin / Head admin / uploadeur BL. Vide = pas de restriction. Chaque ID est dans Paramètres > Données > « Identifiant de profil ». Ex : [{ id: "A1B2-C3D4", name: "NEBULA" }, { id: "E5F6-A7B8", name: "INZAGHI", roles: ["bl"] }]  (roles facultatif : "head", "admin", "bl") */
  HEAD_HASH: "8f77bca5a1a27c6280500c94cbdc9ffd68628c87b6c71bb242a36dec52c0e2ce",   /* empreinte du mot de passe Head admin : à créer sur /headadmin puis à coller ici */
  TOKEN_ENC: "",   /* jeton TMDB chiffré avec ton mot de passe : se débloque tout seul à la connexion admin */
  GITHUB_REPO: "metsuyaaa-coder/drama", /* ex. "pseudo/depot" : si rempli, les visiteurs lisent catalog.json directement sur GitHub (mise à jour en direct) */
  GITHUB_BRANCH: "main",
  GITHUB_PATH: "catalog.json",
  LANG: "fr-FR",
  TMDB_PROXY: "/api/tmdb"  /* mini-serveur Vercel (api/tmdb.js) qui cherche sur TMDB pour les visiteurs sans exposer ta clé */
};
