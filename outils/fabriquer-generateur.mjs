// Fabrique la fonction serveur « generer-contenu » à partir de la maquette :
// pour chaque banque, on y range quelques exemples (pour le format) et la liste
// de ce qui existe déjà (pour ne pas le refaire). Un seul fichier, facile à coller dans Supabase.
// Usage : node outils/fabriquer-generateur.mjs
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import { BANQUES, cle } from "./banques.mjs";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(racine, "source/maquette.html"), "utf8");

function extraire(nom) {
  const debut = html.indexOf(`const ${nom}=[`);
  if (debut < 0) throw new Error(`Banque ${nom} introuvable dans la maquette`);
  let i = html.indexOf("[", debut), prof = 0, chaine = null;
  for (; i < html.length; i++) {
    const c = html[i];
    if (chaine) { if (c === "\\") i++; else if (c === chaine) chaine = null; continue; }
    if (c === '"' || c === "'" || c === "`") chaine = c;
    else if (c === "[" || c === "{") prof++;
    else if ((c === "]" || c === "}") && --prof === 0) break;
  }
  return vm.runInNewContext("(" + html.slice(html.indexOf("[", debut), i + 1) + ")");
}

const donnees = {};
for (const [nom, b] of Object.entries(BANQUES)) {
  const liste = extraire(nom);
  donnees[nom] = { ...b, exemples: liste.slice(0, 4), cles: liste.map(cle) };
}
// Une même famille (les trois niveaux des mots) : on évite aussi ce qui existe dans les autres banques.
for (const [nom, d] of Object.entries(donnees)) {
  d.evite = d.famille ? Object.entries(donnees).filter(([n, x]) => n !== nom && x.famille === d.famille).flatMap(([, x]) => x.cles) : [];
}

// La consigne de correction de l'appli (pour comparer les modèles dans l'atelier).
function gabarit(nom) {
  const debut = html.indexOf(`const ${nom}=\``);
  if (debut < 0) throw new Error(`${nom} introuvable dans la maquette`);
  const a = html.indexOf("`", debut) + 1;
  let i = a;
  for (; i < html.length; i++) { if (html[i] === "\\") { i++; continue; } if (html[i] === "`") break; }
  return vm.runInNewContext("`" + html.slice(a, i) + "`", { SEUIL: 7 });
}
const CORRECTION = { regles: gabarit("REGLES_BASE"), format: gabarit("FORMAT") };

const modele = readFileSync(join(racine, "outils/generateur.modele.ts"), "utf8");
const sortie = join(racine, "serveur/supabase/functions/generer-contenu/index.ts");
mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(sortie, modele.replace("/*BANQUES*/{}", JSON.stringify(donnees)).replace("/*CORRECTION*/{}", JSON.stringify(CORRECTION)));
console.log("generer-contenu fabriquée : " + Object.keys(donnees).length + " banques.");
