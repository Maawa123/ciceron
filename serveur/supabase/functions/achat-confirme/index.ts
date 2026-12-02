// Fonction « achat-confirme » : RevenueCat l'appelle quand un achat de plumes est payé
// sur l'App Store ou Google Play. C'est le seul chemin qui crédite des plumes achetées.
// Secrets : REVENUECAT_WEBHOOK_SECRET (le même texte que dans le réglage « Authorization » du webhook RevenueCat).
import { createClient } from "npm:@supabase/supabase-js@2";

// Plumes par produit (mêmes identifiants que dans les stores et dans www/config.js).
const PLUMES: Record<string, number> = { plumes_120: 120, plumes_400: 400, plumes_1200: 1200, plumes_bienvenue_300: 300 };

Deno.serve(async (req) => {
  if (req.headers.get("Authorization") !== `Bearer ${Deno.env.get("REVENUECAT_WEBHOOK_SECRET")}`) {
    return new Response("refusé", { status: 401 });
  }
  const { event } = await req.json().catch(() => ({}));
  if (!event || !["NON_RENEWING_PURCHASE", "INITIAL_PURCHASE"].includes(event.type)) return new Response("ignoré");
  const plumes = PLUMES[event.product_id];
  if (!plumes) return new Response("produit inconnu");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // L'appli identifie la personne auprès de RevenueCat avec son identifiant de compte Supabase.
  const { error } = await admin.rpc("crediter_achat", {
    p_personne: event.app_user_id, p_plumes: plumes, p_transaction: event.transaction_id ?? event.id,
  });
  if (error) return new Response(error.message, { status: 500 });
  return new Response("ok");
});
