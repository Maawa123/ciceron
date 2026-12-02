// Fonction « corriger » : reçoit la consigne préparée par l'appli et la transmet à l'IA.
// La clé de l'IA reste ici, sur le serveur : elle n'est jamais dans l'appli.
// Secrets à définir dans Supabase : ANTHROPIC_API_KEY (et, fournis automatiquement,
// SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY).
import { createClient } from "npm:@supabase/supabase-js@2";

const MODELE_COMPLET = Deno.env.get("MODELE_COMPLET") ?? "claude-sonnet-5-5";
const MODELE_RAPIDE = Deno.env.get("MODELE_RAPIDE") ?? "claude-haiku-5-5";
const MAX_PAR_JOUR = Number(Deno.env.get("CORRECTIONS_MAX_PAR_JOUR") ?? "80");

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

  // 2. Garde-fou : pas plus de MAX_PAR_JOUR corrections par personne et par jour.
  const { data: permis } = await admin.rpc("compter_correction", { p_personne: qui.user.id, p_max: MAX_PAR_JOUR });
  if (permis === false) return reponse({ erreur: "limite" }, 429);

  // 3. La consigne.
  const { prompt, rapide } = await req.json().catch(() => ({}));
  if (typeof prompt !== "string" || !prompt.trim() || prompt.length > 30000) return reponse({ erreur: "consigne" }, 400);

  // 4. L'IA.
  const ia = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: rapide ? MODELE_RAPIDE : MODELE_COMPLET,
      max_tokens: 2000,
      messages: [{ role: "user", content: prompt }],
    }),
  });
  if (ia.status === 429) return reponse({ erreur: "occupé" }, 429);
  if (!ia.ok) return reponse({ erreur: "ia", detail: await ia.text() }, 502);
  const donnees = await ia.json();
  const texte = (donnees.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  return reponse({ texte });
});
