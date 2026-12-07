// Assemble l'appli à partir de la maquette.
// La maquette (source/maquette.html) reste la référence du design :
// on la copie telle quelle et on ajoute seulement le « pont » vers le téléphone.
// Usage : node outils/assembler.mjs [chemin/vers/ciceron.html]
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = process.argv[2] || join(racine, "source/maquette.html");
if (process.argv[2]) copyFileSync(source, join(racine, "source/maquette.html"));
let html = readFileSync(source, "utf8");

// Chaque retouche doit trouver son texte exactement une fois, sinon on s'arrête :
// cela évite de casser l'appli en silence quand la maquette change.
function retoucheToutes(nom, avant, apres, attendu) {
  const n = html.split(avant).length - 1;
  if (n !== attendu) throw new Error(`Retouche « ${nom} » : texte trouvé ${n} fois au lieu de ${attendu}.`);
  html = html.split(avant).join(apres);
}
function retouche(nom, avant, apres) {
  const n = html.split(avant).length - 1;
  if (n !== 1) throw new Error(`Retouche « ${nom} » : texte trouvé ${n} fois au lieu d'une.`);
  html = html.replace(avant, apres);
}

// Les plumes (prix, gains, packs, offre de bienvenue) sont réglées dans la maquette :
// l'appli les reprend telles quelles. Le serveur ne fait que vérifier les plafonds.

// 0. Pubs : 3 plumes par pub, jusqu'à 6 par jour, réglé dans la maquette (le serveur applique les mêmes chiffres).

// 0 bis. Messages des corrections au-delà des gratuites du jour.
retouche("message plumes manquantes", `cancelled:"Correction annulée."`,
  `cancelled:"Correction annulée.",refuse:"Pas de correction cette fois : tes corrections gratuites reviennent demain.",plumes:"Il te faut 1 plume pour cette correction. Regarde une pub ou passe à la boutique.",limite:"Tu as beaucoup écrit aujourd'hui ! Les corrections reviennent demain.",indisponible:"La correction est en pause pour le moment. Ce que tu as dit est bien écrit : réessaie un peu plus tard.",serveur:"La correction n'a pas abouti. Ta réponse est bien là : réessaie dans un moment."`);
retouche("message micro refusé", `not_granted:"Le micro est refusé pour cette page. Autorise-le dans le menu Autorisations de la page, ou écris ta réponse."`,
  `not_granted:window.Capacitor?.isNativePlatform?.()?"Le micro est refusé. Autorise-le dans les Réglages du téléphone (Cicéron : Micro et Reconnaissance vocale), ou écris ta réponse.":"Le micro est refusé pour cette page. Autorise-le dans les réglages du navigateur, ou écris ta réponse."`);

// 1. Pubs récompensées : la vidéo simulée devient une vraie pub quand l'appli tourne sur téléphone.
retouche(
  "pub récompensée",
  `zone.append(h("button",{class:"btn bonus",type:"button",onclick:()=>{zone.replaceChildren(`,
  `zone.append(h("button",{class:"btn bonus",type:"button",onclick:async()=>{if(window.CiceronNatif?.pubsReelles){const ok=await window.CiceronNatif.pubRecompensee();if(ok){S.pubs={d:today(),n:pubsDuJour()+1};S.plumes+=GAIN_PUB;save();renderHeader();toast(\`+\${GAIN_PUB} plumes\`);apres&&apres()}else toast("La pub n'a pas pu se charger. Réessaie dans un moment.");return}zone.replaceChildren(`
);

// 2. Achat de plumes : passe par l'App Store / Google Play quand c'est branché.
//    (le même bouton existe à deux endroits de la maquette)
retoucheToutes(
  "achat de plumes",
  `onclick:()=>{S.plumes+=PACKS[choix].n;save();renderHeader();toast(\`+\${PACKS[choix].n} plumes (démo)\`);`,
  `onclick:async()=>{if(!window.CiceronNatif?.achatsReels){toast("Les plumes s'achètent dans l'appli Cicéron, sur iPhone ou Android.");return}if(!await window.CiceronNatif.acheter(PACKS[choix])){toast("Achat annulé.");return}S.plumes+=PACKS[choix].n;save();renderHeader();toast(window.CiceronNatif?.achatsReels?\`+\${PACKS[choix].n} plumes, merci !\`:\`+\${PACKS[choix].n} plumes (démo)\`);`,
  2
);
// 2 a. Dans les stores, plus de « démo » : on paie vraiment. Sur le site web, pas d'achat (il se fait dans l'appli).
retoucheToutes("textes prototype achat",
  `"Ceci est un prototype : aucun paiement n'est demandé. Dans l'application, le paiement passera par l'App Store ou Google Play."`,
  `(window.CiceronNatif?.achatsReels?"Paiement sécurisé par l'App Store ou Google Play. Les plumes arrivent tout de suite dans ta bourse.":"Les plumes s'achètent dans l'appli Cicéron, sur iPhone ou Android.")`, 3);
retoucheToutes("bouton acheter", `},"Acheter (démo)")`, `},window.CiceronNatif?.achatsReels?"Acheter":"Disponible dans l'appli")`, 2);
retouche("bouton offre de bienvenue", "`Prendre l'offre · ${BIENVENUE.prix} (démo)`", "`Prendre l'offre · ${BIENVENUE.prix}`");
retouche("message offre de bienvenue", "toast(`+${BIENVENUE.plumes} plumes (démo)`)", "toast(`+${BIENVENUE.plumes} plumes, merci !`)");

// 2 bis. Offre de bienvenue.
retouche(
  "offre de bienvenue",
  `onclick:()=>{S.plumes=(S.plumes||0)+BIENVENUE.plumes;`,
  `onclick:async()=>{if(!window.CiceronNatif?.achatsReels){toast("L'offre se prend dans l'appli Cicéron, sur iPhone ou Android.");return}if(!await window.CiceronNatif.acheter({bienvenue:true})){toast("Achat annulé.");return}S.plumes=(S.plumes||0)+BIENVENUE.plumes;`
);

// 2 quater. « Se connecter avec Apple / Google » : la vraie connexion (window.CiceronCompte.lier, dans compte.js)
//    relie le compte anonyme. La démo de la maquette ne s'applique qu'une fois la connexion réussie
//    (lierCompte(f, true)), et les +20 plumes sont vérifiés par le serveur (raison « lien »).
//    Sans connexion disponible, les boutons et les textes qui en parlent sont masqués.
retouche("lier compte", `function lierCompte(fournisseur){`,
  `function lierCompte(fournisseur,_fait){if(window.CiceronCompte?.lier&&!_fait){window.CiceronCompte.lier(fournisseur).then(ok=>{if(ok)lierCompte(fournisseur,true)}).catch(()=>toast("La connexion n'a pas marché. Réessaie plus tard."));return}if(!_fait)return;`);
retouche("lier compte (texte)", "toast(`Compte relié à ${fournisseur===\"apple\"?\"Apple\":\"Google\"} (démo)`)", "toast(`Compte relié à ${fournisseur===\"apple\"?\"Apple\":\"Google\"}`)");
retouche("boutons lier", `function boutonsLier(){`, `function boutonsLier(){if(!window.CiceronCompte?.lier)return null;`);
retouche("bloc lien onboarding", `function blocLienOnb(){`, `function blocLienOnb(){if(!window.CiceronCompte?.lier)return null;`);
retouche("profil anonyme",
  `h("div",{class:"stack",style:"gap:8px"},h("p",{class:"small muted"},"Ton compte est anonyme.`,
  `!window.CiceronCompte?.lier?null:h("div",{class:"stack",style:"gap:8px"},h("p",{class:"small muted"},"Ton compte est anonyme.`);
retouche("proposition lier", `const propose=!o.lie&&!o.propose&&sem>=2?`, `const propose=window.CiceronCompte?.lier&&!o.lie&&!o.propose&&sem>=2?`);

// 2 ter. Les boutons qui font créer du contenu par l'IA pendant le jeu sont retirés :
//    le nouveau contenu se crée depuis la page d'administration (admin.html).
retouche("bouton thème IA", `function themeIA(){`, `function themeIA(){return null;`);
retouche("bouton mots IA", `function aiSerieBtn(draw){`, `function aiSerieBtn(draw){return null;`);
retouche("bouton objets IA", `const ia=h("button",{class:"btn ghost",type:"button"},"Nouveaux objets (IA)");`, `const ia=h("span",{hidden:true});`);

// 3. Chaque sauvegarde prévient le compteur de plumes du serveur (s'il est branché).
retouche(
  "plumes serveur",
  `function save(){S.maj=Date.now();`,
  `function save(){try{window.CiceronPlumes&&window.CiceronPlumes(S)}catch(e){}try{window.CiceronRappel&&window.CiceronRappel(S)}catch(e){}S.maj=Date.now();`
);

// 4. Réglages : choix des pubs et suppression du compte (exigés par les stores).
retoucheToutes(
  "réglages en plus",
  `"Personnaliser mon programme")));`,
  `"Personnaliser mon programme")),window.CiceronReglagesEnPlus?window.CiceronReglagesEnPlus(h,toast):null);`,
  2
);

// 5. Message d'erreur de la correction : on ne parle plus de « Claude » mais de connexion.
retouche(
  "message correction absente",
  `absent:"La correction par IA fonctionne quand la page est ouverte dans Claude."`,
  `absent:"La correction n'est pas disponible pour le moment. Vérifie ta connexion internet, puis renvoie ta réponse."`
);

const tete = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#ECE7DF">
<meta name="description" content="Cicéron : le jeu pour parler avec éloquence, trouver le mot juste et faire porter sa voix.">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icones/icone-192.png">
<link rel="apple-touch-icon" href="icones/icone-180.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Cicéron">
<script src="config.js"></script>
<script src="vendor/supabase.js"></script>
<script src="compte.js"></script>
<script src="pont.js"></script>
`;
// La maquette commence par <title> : on l'insère dans l'en-tête puis on ouvre le corps
// juste avant le premier élément qui n'appartient pas à l'en-tête.
const finTete = html.search(/<\/style>\s*(?!<style|<link|<meta)/);
if (finTete < 0) throw new Error("Fin de l'en-tête introuvable dans la maquette.");
const coupe = html.indexOf("</style>", finTete) + "</style>".length;
html = tete + html.slice(0, coupe) + "\n</head>\n<body>\n" + html.slice(coupe) +
  `\n<script>if("serviceWorker" in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});</script>\n</body>\n</html>\n`;

writeFileSync(join(racine, "www/index.html"), html);
mkdirSync(join(racine, "www/vendor"), { recursive: true });
copyFileSync(join(racine, "node_modules/@supabase/supabase-js/dist/umd/supabase.js"), join(racine, "www/vendor/supabase.js"));
console.log("www/index.html assemblé (" + Math.round(html.length / 1024) + " Ko).");
