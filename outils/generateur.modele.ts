// Fonction « generer-contenu » (fichier fabriqué par outils/fabriquer-generateur.mjs : ne pas modifier à la main).
// Elle crée de nouveaux éléments pour une banque de jeu, les fait relire par une seconde IA
// (justesse du français, faits vérifiables, ton bienveillant), et ne publie que ceux qui passent.
// Appel réservé : en-tête « x-generateur » égal au secret GENERATEUR_SECRET.
// Corps : { "banque": "EXPR", "nombre": 20 }  ou  { "tout": true, "nombre": 10 } pour toutes les banques.
// Page d'administration : { "stats": true }, { "liste": "EXPR" }, { "retirer": 123 },
// { "comparer": { "consigne": "…", "texte": "…" } } (même correction par Haiku et Sonnet, avec le coût de chacune).
import { createClient } from "npm:@supabase/supabase-js@2";

type Banque = { titre: string; famille?: string; parSemaine: number; desc: string; factuel: boolean; exemples: unknown[]; cles: string[]; evite: string[] };
const BANQUES: Record<string, Banque> = /*BANQUES*/{};

// La consigne de correction utilisée par l'appli, pour comparer les modèles.
const CORRECTION: { regles: string; format: string } = /*CORRECTION*/{};
// Prix en dollars par million de jetons (entrée, sortie).
const PRIX: Record<string, [number, number]> = { "claude-sonnet-5-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5], "claude-opus-5-5": [4, 20] };

const MODELE_CREATION = Deno.env.get("MODELE_CREATION") ?? "claude-sonnet-5-5";
const MODELE_VERIF = Deno.env.get("MODELE_VERIF") ?? "claude-opus-5-5";

function cle(x: unknown): string {
  if (typeof x === "string") return x.trim().toLowerCase();
  if (Array.isArray(x)) return String(x[0]).trim().toLowerCase();
  const o = x as Record<string, unknown>;
  const v = o.m ?? o.x ?? o.n ?? o.f ?? o.t ?? Object.values(o)[0];
  return String(v).trim().toLowerCase();
}

async function ia(modele: string, consigne: string): Promise<unknown> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: modele, max_tokens: 8000, messages: [{ role: "user", content: consigne }] }),
  });
  if (!r.ok) throw new Error("IA " + r.status + " " + (await r.text()));
  const d = await r.json();
  const t = (d.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  const debut = t.search(/[[{]/), fin = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  return JSON.parse(t.slice(debut, fin + 1));
}

// deno-lint-ignore no-explicit-any
async function remplir(sb: any, nom: string, nombre: number) {
  const b = BANQUES[nom];
  const famille = b.famille ? Object.keys(BANQUES).filter((n) => BANQUES[n].famille === b.famille) : [nom];
  const { data: deja } = await sb.from("contenus").select("cle").in("banque", famille);
  const connues = new Set([...b.cles, ...b.evite, ...(deja ?? []).map((d: { cle: string }) => d.cle)]);

  const propositions = await ia(MODELE_CREATION, `Tu enrichis le contenu de Cicéron, une appli bienveillante pour apprendre à parler avec éloquence en français.
Banque : ${nom}. ${b.desc}
Voici des exemples, dont il faut reprendre EXACTEMENT le format (mêmes champs, même style, même longueur) :
${JSON.stringify(b.exemples, null, 1)}
N'en reprends aucun déjà existant. Voici le début de ce qui existe déjà : ${[...connues].slice(0, 400).join(" | ")}
Crée ${nombre} éléments nouveaux, variés, justes et élégants. Orthographe et typographie françaises impeccables (guillemets « », espaces avant : ; ? !).
${b.factuel ? "Uniquement des faits certains et vérifiables. En cas de doute sur une date, une origine ou une anecdote, n'utilise pas l'élément." : ""}
Réponds uniquement par un tableau JSON de ${nombre} éléments.`) as unknown[];

  const neufs = (Array.isArray(propositions) ? propositions : []).filter((x) => x && !connues.has(cle(x)));
  if (!neufs.length) return { banque: nom, publies: 0, rejetes: 0 };

  const verif = await ia(MODELE_VERIF, `Tu es relecteur exigeant pour Cicéron, une appli d'éloquence française destinée à tous, y compris des personnes qui bégaient.
Banque : ${nom}. ${b.desc}
Vérifie chaque élément : français correct et naturel, sens exact, ${b.factuel ? "FAITS EXACTS ET VÉRIFIABLES (dates, auteurs, origines : au moindre doute, refuse), " : ""}format identique aux exemples ${JSON.stringify(b.exemples.slice(0, 2))}, ton bienveillant, rien de blessant, de politique partisan ou de sexuel.
Éléments :
${neufs.map((x, i) => i + ". " + JSON.stringify(x)).join("\n")}
Réponds uniquement en JSON : [{"i": numéro, "ok": true ou false, "raison": "courte raison si refusé"}]`) as { i: number; ok: boolean; raison?: string }[];

  const avis = new Map((Array.isArray(verif) ? verif : []).map((v) => [v.i, v]));
  const lignes = neufs.map((x, i) => {
    const v = avis.get(i);
    return { banque: nom, cle: cle(x), donnees: x, statut: v?.ok === true ? "verifie" : "rejete", raison: v?.ok ? null : (v?.raison ?? "non relu") };
  });
  const { error } = await sb.from("contenus").upsert(lignes, { onConflict: "banque,cle", ignoreDuplicates: true });
  if (error) throw error;
  return { banque: nom, publies: lignes.filter((l) => l.statut === "verifie").length, rejetes: lignes.filter((l) => l.statut === "rejete").length };
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "x-generateur, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (x: unknown, status = 200) => new Response(JSON.stringify(x), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.headers.get("x-generateur") !== Deno.env.get("GENERATEUR_SECRET")) return json({ erreur: "code" }, 401);
  const { banque, tout, nombre = 10, stats, liste, retirer, comparer } = await req.json().catch(() => ({}));
  const n = Math.max(1, Math.min(40, Number(nombre) || 10));
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

  if (stats) {
    const { data } = await sb.from("contenus").select("banque,statut,cree");
    return json(Object.entries(BANQUES).map(([nom, b]) => {
      const lignes = (data ?? []).filter((l: { banque: string }) => l.banque === nom);
      const ajoutes = lignes.filter((l: { statut: string }) => l.statut === "verifie");
      const total = b.cles.length + ajoutes.length;
      return {
        banque: nom, titre: b.titre, base: b.cles.length, ajoutes: ajoutes.length,
        rejetes: lignes.filter((l: { statut: string }) => l.statut === "rejete").length,
        total, semaines: Math.floor(total / Math.max(1, b.parSemaine)),
        dernier: ajoutes.map((l: { cree: string }) => l.cree).sort().pop() ?? null,
      };
    }));
  }
  if (liste) {
    const { data } = await sb.from("contenus").select("id,donnees,statut,raison,cree").eq("banque", liste).order("id", { ascending: false }).limit(60);
    return json(data ?? []);
  }
  if (comparer) {
    const { consigne, texte } = comparer as { consigne: string; texte: string };
    const prompt = `${CORRECTION.regles}\n- Objectif choisi par la personne : le français SOUTENU, élégant.\n\n${consigne}\nSa réponse : """${texte}"""\n\n${CORRECTION.format}`;
    const essais = await Promise.all(["claude-haiku-5-5", "claude-sonnet-5-5"].map(async (modele) => {
      const debut = Date.now();
      const r = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
        body: JSON.stringify({ model: modele, max_tokens: 4000, messages: [{ role: "user", content: prompt }] }),
      });
      if (!r.ok) return { modele, erreur: await r.text() };
      const d = await r.json();
      const t = (d.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
      const [pe, ps] = PRIX[modele];
      const cout = (d.usage.input_tokens * pe + d.usage.output_tokens * ps) / 1e6;
      let reponse: unknown = t;
      try { reponse = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)); } catch (_) { /* texte brut */ }
      return { modele, reponse, entree: d.usage.input_tokens, sortie: d.usage.output_tokens, centimes: Math.round(cout * 100 * 0.93 * 1000) / 1000, secondes: Math.round((Date.now() - debut) / 100) / 10 };
    }));
    return json(essais);
  }
  if (retirer) {
    const { error } = await sb.from("contenus").update({ statut: "retire" }).eq("id", retirer);
    return json({ ok: !error });
  }
  const noms = tout ? Object.keys(BANQUES) : [banque].filter((b) => b in BANQUES);
  if (!noms.length) return json({ erreur: "banque inconnue", banques: Object.keys(BANQUES) }, 400);
  const resultats = [];
  for (const nom of noms) {
    try { resultats.push(await remplir(sb, nom, n)); } catch (e) { resultats.push({ banque: nom, erreur: String(e) }); }
  }
  return json(resultats);
});
