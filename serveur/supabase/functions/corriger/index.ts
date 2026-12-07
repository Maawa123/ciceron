// Fonction « corriger » : reçoit la consigne préparée par l'appli et la transmet à l'IA.
// La clé de l'IA reste ici, sur le serveur : elle n'est jamais dans l'appli.
// Secrets à définir dans Supabase : ANTHROPIC_API_KEY (et, fournis automatiquement,
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from "npm:@supabase/supabase-js@2";

// Correction du quotidien : rapide et peu chère. Correction fine : seulement pour les grands jeux à 8 plumes.
const MODELE_COMPLET = Deno.env.get("MODELE_COMPLET") ?? "claude-sonnet-5-5";
const MODELE_RAPIDE = Deno.env.get("MODELE_RAPIDE") ?? "claude-haiku-5-5";
// Corrections gratuites par personne et par jour ; au-delà, 1 plume par correction (si la personne accepte).
const GRATUITES = Number(Deno.env.get("CORRECTIONS_GRATUITES") ?? "30");

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reponse = (corps: unknown, statut = 200) =>
  new Response(JSON.stringify(corps), { status: statut, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return reponse({ erreur: "méthode" }, 405);

  // 1. Qui demande ? Il faut un compte (même anonyme).
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const url = Deno.env.get("SUPABASE_URL")!;
  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data: qui } = await admin.auth.getUser(jeton);
  if (!qui?.user) return reponse({ erreur: "compte" }, 401);

  // 2. La consigne : un texte (prompt) ou une conversation (messages).
  const { prompt, messages, payant, grand, plume } = await req.json().catch(() => ({}));
  let contenu: { role: string; content: string }[];
  if (typeof prompt === "string") contenu = [{ role: "user", content: prompt }];
  else if (Array.isArray(messages)) {
    contenu = messages.slice(-30).filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
      .map((m) => ({ role: m.role, content: m.content }));
    while (contenu.length && contenu[0].role !== "user") contenu.shift();
  } else contenu = [];
  const taille = contenu.reduce((n, m) => n + m.content.length, 0);
  if (!contenu.length || !contenu.some((m) => m.content.trim()) || taille > 30000) return reponse({ erreur: "consigne" }, 400);

  // 3. A-t-elle droit à cette correction ? (gratuites du jour, partie payée, ou 1 plume)
  const { data: droit, error: refus } = await admin.rpc("autoriser_correction", {
    p_personne: qui.user.id, p_payant: !!payant, p_grand: !!grand, p_plume: !!plume, p_gratuites: GRATUITES,
  });
  if (refus || !droit) return reponse({ erreur: "serveur" }, 500);
  if (!droit.ok) return reponse({ erreur: droit.raison, gratuites: GRATUITES }, 402);

  // 4. L'IA.
  const ia = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: droit.modele === "complet" ? MODELE_COMPLET : MODELE_RAPIDE,
      max_tokens: 2000,
      messages: contenu,
    }),
  });
  if (!ia.ok) {
    // La plume payée pour cette correction est rendue.
    if (typeof droit.solde === "number") await admin.rpc("rendre_plume_correction", { p_personne: qui.user.id });
    if (ia.status === 429) return reponse({ erreur: "occupé" }, 429);
    const detail = await ia.text();
    // Plus de crédit sur le compte Anthropic, ou clé absente / invalide : le service IA est en pause.
    if (ia.status === 401 || ia.status === 403 || /credit|billing|balance/i.test(detail)) {
      console.error("Service IA indisponible :", ia.status, detail.slice(0, 300));
      return reponse({ erreur: "indisponible" }, 503);
    }
    return reponse({ erreur: "ia", detail }, 502);
  }
  const donnees = await ia.json();
  const texte = (donnees.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  return reponse({ texte, solde: droit.solde });
});
