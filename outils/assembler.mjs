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
function retouche(nom, avant, apres) {
  const n = html.split(avant).length - 1;
  if (n !== 1) throw new Error(`Retouche « ${nom} » : texte trouvé ${n} fois au lieu d'une.`);
  html = html.replace(avant, apres);
}

// 1. Pubs récompensées : la vidéo simulée devient une vraie pub quand l'appli tourne sur téléphone.
retouche(
  "pub récompensée",
  `zone.append(h("button",{class:"btn bonus",type:"button",onclick:()=>{zone.replaceChildren(`,
  `zone.append(h("button",{class:"btn bonus",type:"button",onclick:async()=>{if(window.CiceronNatif?.pubsReelles){const ok=await window.CiceronNatif.pubRecompensee();if(ok){S.pubs={d:today(),n:pubsDuJour()+1};S.plumes+=GAIN_PUB;save();renderHeader();toast(\`+\${GAIN_PUB} plumes\`);apres&&apres()}else toast("La pub n'a pas pu se charger. Réessaie dans un moment.");return}zone.replaceChildren(`
);

// 2. Achat de plumes : passe par l'App Store / Google Play quand c'est branché.
retouche(
  "achat de plumes",
  `onclick:()=>{S.plumes+=PACKS[choix].n;save();renderHeader();toast(\`+\${PACKS[choix].n} plumes (démo)\`);choix=null;draw()}`,
  `onclick:async()=>{const p=PACKS[choix];if(window.CiceronNatif?.achatsReels){const ok=await window.CiceronNatif.acheter(choix);if(!ok){toast("Achat annulé.");return}S.plumes+=p.n;save();renderHeader();toast(\`+\${p.n} plumes, merci !\`);choix=null;draw();return}S.plumes+=p.n;save();renderHeader();toast(\`+\${p.n} plumes (démo)\`);choix=null;draw()}`
);

// 3. Chaque sauvegarde prévient le compteur de plumes du serveur (s'il est branché).
retouche(
  "plumes serveur",
  `function save(){S.maj=Date.now();`,
  `function save(){try{window.CiceronPlumes&&window.CiceronPlumes(S)}catch(e){}S.maj=Date.now();`
);

// 4. Réglages : choix des pubs et suppression du compte (exigés par les stores).
retouche(
  "réglages en plus",
  `"Refaire le questionnaire")));`,
  `"Refaire le questionnaire")),window.CiceronReglagesEnPlus?window.CiceronReglagesEnPlus(h,toast):null);`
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
