-- Compte relié à Apple ou Google (6 décembre 2026, choix de Maawa) : +20 plumes, une seule fois.
-- Le serveur vérifie lui-même que le compte n'est plus anonyme : impossible de tricher depuis l'appli.

alter table public.mouvements_plumes drop constraint if exists mouvements_plumes_raison_check;
alter table public.mouvements_plumes add constraint mouvements_plumes_raison_check
  check (raison in ('bienvenue', 'cadeau', 'serie', 'pub', 'rang', 'gain', 'partie', 'achat', 'ajustement', 'correction', 'lien'));

create or replace function public.regles_plumes() returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'pub',        3,    -- par pub regardée
    'pubs_jour',  6,
    'gain_max',   60,   -- plus gros gain d'un coup (semaine + rang le même jour)
    'gains_jour', 150,  -- total des gains « en jouant » par jour
    'depense_max', 50,  -- plus grosse dépense d'un coup
    'lien',       20    -- compte relié à Apple ou Google (une fois)
  )
$$;

create or replace function public.mouvement_plumes(p_raison text, p_cout int default 0, p_detail text default null)
returns int language plpgsql security definer set search_path = public as $$
declare
  r jsonb := regles_plumes();
  moi uuid := auth.uid();
  n int;
  montant int := 0;
  s int;
begin
  if moi is null then raise exception 'compte requis'; end if;
  insert into plumes (personne) values (moi) on conflict do nothing;
  select solde into s from plumes where personne = moi for update;

  if p_raison = 'pub' then
    select count(*) into n from mouvements_plumes where personne = moi and jour = current_date and raison = 'pub';
    if n >= (r->>'pubs_jour')::int then return s; end if;
    montant := (r->>'pub')::int;
  elsif p_raison = 'gain' then
    if p_cout is null or p_cout <= 0 then return s; end if;
    select coalesce(sum(m.montant), 0) into n from mouvements_plumes m where m.personne = moi and m.jour = current_date and m.raison = 'gain';
    montant := least(p_cout, (r->>'gain_max')::int, greatest((r->>'gains_jour')::int - n, 0));
    if montant <= 0 then return s; end if;
  elsif p_raison = 'lien' then
    if exists (select 1 from mouvements_plumes where personne = moi and raison = 'lien') then return s; end if;
    if coalesce((select u.is_anonymous from auth.users u where u.id = moi), true) then return s; end if;
    montant := (r->>'lien')::int;
  elsif p_raison = 'partie' then
    if p_cout is null or p_cout <= 0 or p_cout > (r->>'depense_max')::int then return s; end if;
    if s < p_cout then raise exception 'pas assez de plumes'; end if;
    montant := -p_cout;
  else
    return s;  -- anciennes raisons (cadeau, rang…) : plus utilisées
  end if;

  insert into mouvements_plumes (personne, raison, montant, detail) values (moi, p_raison, montant, left(p_detail, 80));
  update plumes set solde = solde + montant, maj = now() where personne = moi returning solde into s;
  return s;
end $$;
