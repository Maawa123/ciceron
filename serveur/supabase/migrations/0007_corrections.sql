-- Corrections (3 décembre 2026, choix de Maawa) :
--  * le chemin du jour : 30 corrections gratuites par jour (correction rapide, Haiku) ;
--  * les jeux payés en plumes : toujours corrigés, sans toucher aux 30 gratuites
--    (les grands jeux à 8 plumes ont la correction la plus fine, Sonnet) ;
--  * au-delà des 30 gratuites : la personne peut « corriger pour 1 plume ».
alter table public.corrections_du_jour add column if not exists payees int not null default 0;
alter table public.corrections_du_jour add column if not exists en_plumes int not null default 0;

alter table public.mouvements_plumes drop constraint if exists mouvements_plumes_raison_check;
alter table public.mouvements_plumes add constraint mouvements_plumes_raison_check
  check (raison in ('bienvenue', 'cadeau', 'serie', 'pub', 'rang', 'gain', 'partie', 'achat', 'ajustement', 'correction'));

-- Appelée par la fonction « corriger » (clé de service) avant chaque correction.
-- Renvoie {"ok": true, "modele": "rapide" | "complet", "solde": …} ou {"ok": false, "raison": "limite" | "plumes"}.
create or replace function public.autoriser_correction(
  p_personne uuid, p_payant boolean, p_grand boolean, p_plume boolean, p_gratuites int
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  paye boolean; grand boolean; c corrections_du_jour; s int;
begin
  insert into corrections_du_jour (personne, jour) values (p_personne, current_date) on conflict do nothing;
  select * into c from corrections_du_jour where personne = p_personne and jour = current_date for update;

  -- Une partie payée dans l'heure : ses corrections sont comprises dans le prix.
  if p_payant then
    select bool_or(m.montant < 0), bool_or(m.montant <= -8) into paye, grand
    from mouvements_plumes m
    where m.personne = p_personne and m.raison = 'partie' and m.quand > now() - interval '60 minutes';
    if coalesce(paye, false) and c.payees < 150 then
      update corrections_du_jour set payees = payees + 1 where personne = p_personne and jour = current_date;
      return jsonb_build_object('ok', true, 'modele', case when p_grand and coalesce(grand, false) then 'complet' else 'rapide' end);
    end if;
  end if;

  -- Les corrections gratuites du jour.
  if c.nombre < p_gratuites then
    update corrections_du_jour set nombre = nombre + 1 where personne = p_personne and jour = current_date;
    return jsonb_build_object('ok', true, 'modele', 'rapide');
  end if;

  -- Au-delà : 1 plume par correction, si la personne le veut.
  if not p_plume then return jsonb_build_object('ok', false, 'raison', 'limite', 'gratuites', p_gratuites); end if;
  if c.en_plumes >= 300 then return jsonb_build_object('ok', false, 'raison', 'limite', 'gratuites', p_gratuites); end if;
  insert into plumes (personne) values (p_personne) on conflict do nothing;
  select solde into s from plumes where personne = p_personne for update;
  if s < 1 then return jsonb_build_object('ok', false, 'raison', 'plumes'); end if;
  insert into mouvements_plumes (personne, raison, montant, detail) values (p_personne, 'correction', -1, 'correction au-delà des gratuites');
  update plumes set solde = solde - 1, maj = now() where personne = p_personne returning solde into s;
  update corrections_du_jour set en_plumes = en_plumes + 1 where personne = p_personne and jour = current_date;
  return jsonb_build_object('ok', true, 'modele', 'rapide', 'solde', s);
end $$;
revoke all on function public.autoriser_correction(uuid, boolean, boolean, boolean, int) from public, anon, authenticated;

-- Si l'IA ne répond pas, la plume payée pour la correction est rendue.
create or replace function public.rendre_plume_correction(p_personne uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  insert into mouvements_plumes (personne, raison, montant, detail) values (p_personne, 'ajustement', 1, 'correction non aboutie');
  update plumes set solde = solde + 1, maj = now() where personne = p_personne;
  update corrections_du_jour set en_plumes = greatest(en_plumes - 1, 0) where personne = p_personne and jour = current_date;
end $$;
revoke all on function public.rendre_plume_correction(uuid) from public, anon, authenticated;
