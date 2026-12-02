// Réglages de l'appli. Tant qu'une valeur est vide, l'appli fonctionne en mode démo pour ce point.
window.CICERON_CONFIG = {
  // Adresse du serveur de correction (fonctions Supabase), par ex. "https://xxxx.supabase.co/functions/v1"
  serveur: "https://yhiihwdadsczobyjnyhj.supabase.co/functions/v1",
  // Clé publique Supabase (« anon key »), pour les comptes et la sauvegarde
  supabaseCle: "sb_publishable_rYrJajrtNZR7sgLM35jpQg_F1jzGpUV",
  // Pubs récompensées (Google AdMob) : identifiants des blocs d'annonces
  admob: { android: "ca-app-pub-7435062455237610/2359706388", ios: "ca-app-pub-7435062455237610/1154435922" },
  // Achats de plumes (App Store / Google Play via RevenueCat) : clés publiques
  revenuecat: { android: "", ios: "" },
  // Identifiants des packs dans les stores, dans le même ordre que les PACKS de la maquette
  packs: ["plumes_100", "plumes_350", "plumes_1000"],
};
