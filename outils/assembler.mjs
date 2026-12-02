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

// 0. Grille des plumes du lancement (choisie par Maawa le 2 décembre 2026).
//    Le serveur applique les mêmes chiffres (serveur/supabase/migrations/0004_grille.sql).
retouche("grille", `const CADEAU_JOUR=30,GAIN_PUB=15,PUBS_JOUR=5;`, `const CADEAU_JOUR=15,GAIN_PUB=10,PUBS_JOUR=3,BIENVENUE=60;`);
retouche("packs",
  `const PACKS=[{n:100,prix:"0,99 €"},{n:350,prix:"2,99 €",badge:"+18 %"},{n:1000,prix:"6,99 €",badge:"Meilleure offre"}];`,
  `const PACKS=[{n:120,prix:"0,99 €"},{n:400,prix:"2,99 €",badge:"+10 %"},{n:1200,prix:"6,99 €",badge:"Meilleure offre · +42 %"}];`);
retouche("premier cadeau", `CADEAU_JOUR*(premier?2:1)`, `(premier?BIENVENUE:CADEAU_JOUR)`);
html = html.split("CADEAU_JOUR*2}").join("BIENVENUE}");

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
  `onclick:async()=>{const p=PACKS[choix];const fin=()=>{if(p.bienvenue){S.offreBienvenue=true;PACKS.splice(PACKS.indexOf(p),1)}save();renderHeader();choix=null;draw()};if(window.CiceronNatif?.achatsReels){const ok=await window.CiceronNatif.acheter(p);if(!ok){toast("Achat annulé.");return}S.plumes+=p.n;toast(\`+\${p.n} plumes, merci !\`);fin();return}S.plumes+=p.n;toast(\`+\${p.n} plumes (démo)\`);fin()}`
);

// 2 bis. Offre de bienvenue : une seule fois, à partir du 3e jour de jeu.
retouche("offre de bienvenue", `const pubsDuJour=`, `if(!S.offreBienvenue&&Object.keys(S.days||{}).length>=3)PACKS.unshift({n:300,prix:"0,99 €",badge:"Offre de bienvenue · une seule fois",bienvenue:true});\nconst pubsDuJour=`);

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
