
/* ===== Configuration ===== */
var CONFIG = {
  TOKEN: "eyJhbGciOiJIUzI1NiJ9.eyJhdWQiOiI3NDMwMjYyOTkwY2U3NTE3ZDg1N2Q1YTYyZWNmZjMxNSIsIm5iZiI6MTc5MjIzMjM1Ny41OTIsInN1YiI6IjZhZDM0YmE1NDA4MDVhMTI2OGQ4MjI1MSIsInNjb3BlcyI6WyJhcGlfcmVhZCJdLCJ2ZXJzaW9uIjoxfQ.GdPo6vxmYBDdbvXResPQierhz8qru9RJF9GYNqqwMYU",   /* jeton TMDB (lecture seule) : utilisé par tous les admins et uploadeurs */
  ADMINS: [{ name: "Nebula", id: "EB96-3ED9" }],  /* admins : ID de profil de chacun (Paramètres > Données > Identifiant de profil). Gérée depuis /headadmin : colle ici la ligne ADMINS qu'il te donne */
  BL_UPLOADERS: [{ name: "INZAGHI", id: "" }],  /* uploadeurs BL (accès limité à l'onglet BL) : ID de profil de chacun, gérés depuis /headadmin */
  ADMIN_PROFILES: [],  /* LISTE BLANCHE : IDs des profils autorisés à se connecter en admin / Head admin / uploadeur BL. Vide = pas de restriction. Chaque ID est dans Paramètres > Données > « Identifiant de profil ». Ex : [{ id: "A1B2-C3D4", name: "NEBULA" }, { id: "E5F6-A7B8", name: "INZAGHI", roles: ["bl"] }]  (roles facultatif : "head", "admin", "bl") */
  HEAD_ID: "092C-F2DC",   /* ID du profil Head admin : ouvre /headadmin avec ton profil, copie la ligne HEAD_ID qu'il affiche et colle-la ici */
  TOKEN_ENC: "",   /* jeton TMDB chiffré avec ton mot de passe : se débloque tout seul à la connexion admin */
  GITHUB_REPO: "metsuyaaa-coder/drama", /* ex. "pseudo/depot" : si rempli, les visiteurs lisent catalog.json directement sur GitHub (mise à jour en direct) */
  GITHUB_TOKEN: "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",   /* jeton GitHub pour publier : ATTENTION, ce fichier est public, quiconque le lit peut modifier ton dépôt */
  GITHUB_BRANCH: "main",
  GITHUB_PATH: "catalog.json",
  LANG: "fr-FR",
  TMDB_PROXY: "/api/tmdb"  /* mini-serveur Vercel (api/tmdb.js) qui cherche sur TMDB pour les visiteurs sans exposer ta clé */
};
