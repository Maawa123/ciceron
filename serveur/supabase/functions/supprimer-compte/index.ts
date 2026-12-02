// Fonction « supprimer-compte » : efface le compte de la personne qui la demande,
// et avec lui toutes ses données (plumes, textes, classement, profil), grâce aux suppressions en cascade.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const jeton = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data } = await admin.auth.getUser(jeton);
  if (!data?.user) return new Response("compte", { status: 401, headers: CORS });
  const { error } = await admin.auth.admin.deleteUser(data.user.id);
  if (error) return new Response(error.message, { status: 500, headers: CORS });
  return new Response("ok", { headers: CORS });
});
