-- Cicéron : les plumes sont comptées sur le serveur, pour que personne ne puisse s'en inventer.
-- L'appli annonce chaque mouvement (cadeau du jour, pub regardée, nouveau rang, partie payée) ;
-- le serveur applique les règles et renvoie le vrai solde. Les achats arrivent directement
-- des stores (via RevenueCat) et ne passent jamais par l'appli.

create table if not exists public.plumes (
  personne uuid primary key references auth.users(id) on delete cascade,
  solde    int not null default 0 check (solde >= 0),
  maj      timestamptz not null default now()
);
create table if not exists public.mouvements_plumes (
  id       bigint generated always as identity primary key,
  personne uuid not null references auth.users(id) on delete cascade,
  raison   text not null check (raison in ('bienvenue', 'cadeau', 'pub', 'rang', 'partie', 'achat', 'ajustement')),
  montant  int  not null,
  jour     date not null default current_date,
  detail   text,
  quand    timestamptz not null default now()
);
create index if not exists mouvements_personne_jour on public.mouvements_plumes (personne, jour, raison);
-- Un même achat ne peut pas être crédité deux fois.
create unique index if not exists mouvements_achat_unique on public.mouvements_plumes (detail) where raison = 'achat';

alter table public.plumes enable row level security;
alter table public.mouvements_plumes enable row level security;
create policy "voir mon solde" on public.plumes for select to authenticated using (personne = auth.uid());
create policy "voir mes mouvements" on public.mouvements_plumes for select to authenticated using (personne = auth.uid());
-- Aucune écriture directe : tout passe par les fonctions ci-dessous.

-- Les règles du jeu (à ajuster ici, sans toucher à l'appli).
create or replace function public.regles_plumes() returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'bienvenue', 60,   -- le tout premier jour
    'cadeau',    30,   -- chaque jour ensuite
    'pub',       15,   -- par pub regardée
    'pubs_jour', 5,    -- pubs récompensées par jour
    'rang',      30,   -- cadeau à chaque nouveau rang
    'rangs_jour', 3    -- garde-fou
  )
$$;

create or replace function public.solde_plumes() returns int
language plpgsql security definer set search_path = public as $$
declare s int;
begin
  insert into plumes (personne) values (auth.uid()) on conflict do nothing;
  select solde into s from plumes where personne = auth.uid();
  return s;
end $$;

-- Mouvement annoncé par l'appli. Renvoie le solde à jour (refusé = solde inchangé).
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

  if p_raison = 'cadeau' then
    if exists (select 1 from mouvements_plumes where personne = moi and jour = current_date and raison in ('cadeau', 'bienvenue')) then
      return s;
    end if;
    if exists (select 1 from mouvements_plumes where personne = moi and raison = 'bienvenue') then
      montant := (r->>'cadeau')::int;
    else
      montant := (r->>'bienvenue')::int; p_raison := 'bienvenue';
    end if;
  elsif p_raison = 'pub' then
    -- À terme, la confirmation viendra directement de Google AdMob (vérification côté serveur).
    select count(*) into n from mouvements_plumes where personne = moi and jour = current_date and raison = 'pub';
    if n >= (r->>'pubs_jour')::int then return s; end if;
    montant := (r->>'pub')::int;
  elsif p_raison = 'rang' then
    select count(*) into n from mouvements_plumes where personne = moi and jour = current_date and raison = 'rang';
    if n >= (r->>'rangs_jour')::int then return s; end if;
    montant := (r->>'rang')::int;
  elsif p_raison = 'partie' then
    if p_cout is null or p_cout <= 0 or p_cout > 50 then return s; end if;
    if s < p_cout then raise exception 'pas assez de plumes'; end if;
    montant := -p_cout;
  else
    raise exception 'mouvement inconnu';
  end if;

  insert into mouvements_plumes (personne, raison, montant, detail) values (moi, p_raison, montant, left(p_detail, 80));
  update plumes set solde = solde + montant, maj = now() where personne = moi returning solde into s;
  return s;
end $$;

-- Achat confirmé par le store : appelé seulement par le serveur (clé de service).
create or replace function public.crediter_achat(p_personne uuid, p_plumes int, p_transaction text)
returns int language plpgsql security definer set search_path = public as $$
declare s int;
begin
  insert into plumes (personne) values (p_personne) on conflict do nothing;
  begin
    insert into mouvements_plumes (personne, raison, montant, detail) values (p_personne, 'achat', p_plumes, p_transaction);
  exception when unique_violation then
    select solde into s from plumes where personne = p_personne; return s;  -- déjà crédité
  end;
  update plumes set solde = solde + p_plumes, maj = now() where personne = p_personne returning solde into s;
  return s;
end $$;

revoke all on function public.crediter_achat(uuid, int, text) from public, anon, authenticated;
revoke all on function public.mouvement_plumes(text, int, text) from public, anon;
revoke all on function public.solde_plumes() from public, anon;
grant execute on function public.mouvement_plumes(text, int, text) to authenticated;
grant execute on function public.solde_plumes() to authenticated;
