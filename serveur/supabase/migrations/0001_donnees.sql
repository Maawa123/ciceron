-- Cicéron : sauvegarde en ligne, profils, classement, duels, et garde-fou sur les corrections IA.
-- Chaque personne a un compte (d'abord anonyme, puis Apple / Google / e-mail si elle le souhaite).

-- Documents rangés par « collection », comme dans la maquette :
--   data/users/<id>                 -> progression (privée)
--   data/users/<id>/journal/textes  -> textes corrigés (privés)
--   classement                      -> score de la semaine (visible par tous, chacun écrit le sien)
--   duels                           -> duels entre amis (visibles et complétables par les participants)
create table if not exists public.documents (
  collection   text not null,
  id           text not null default gen_random_uuid()::text,
  data         jsonb not null default '{}'::jsonb,
  proprietaire uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cree         timestamptz not null default now(),
  maj          timestamptz not null default now(),
  primary key (collection, id)
);
create index if not exists documents_proprietaire on public.documents (proprietaire);

alter table public.documents enable row level security;

create or replace function public.est_prive_a_moi(c text) returns boolean
language sql stable as $$
  select c = 'data/users/' || auth.uid()::text or c like 'data/users/' || auth.uid()::text || '/%'
$$;

create policy "lire" on public.documents for select to authenticated using (
  public.est_prive_a_moi(collection) or collection in ('classement', 'duels'));
create policy "ajouter" on public.documents for insert to authenticated with check (
  proprietaire = auth.uid() and (
    public.est_prive_a_moi(collection)
    or (collection = 'classement' and id = auth.uid()::text)
    or collection = 'duels'));
create policy "modifier" on public.documents for update to authenticated using (
  public.est_prive_a_moi(collection)
  or (collection = 'classement' and id = auth.uid()::text)
  or collection = 'duels');
create policy "supprimer" on public.documents for delete to authenticated using (
  public.est_prive_a_moi(collection)
  or (collection = 'classement' and id = auth.uid()::text)
  or (collection = 'duels' and proprietaire = auth.uid()));

-- Fusion « en profondeur » : quand deux amis répondent au même duel, aucune réponse n'écrase l'autre.
create or replace function public.fusion_jsonb(a jsonb, b jsonb) returns jsonb
language sql immutable as $$
  select case
    when jsonb_typeof(a) = 'object' and jsonb_typeof(b) = 'object' then (
      select coalesce(jsonb_object_agg(k, case
        when a ? k and b ? k then public.fusion_jsonb(a -> k, b -> k)
        when b ? k then b -> k else a -> k end), '{}'::jsonb)
      from (select jsonb_object_keys(a) k union select jsonb_object_keys(b)) cles)
    else b end
$$;

create or replace function public.completer_document(p_collection text, p_id text, p_patch jsonb)
returns void language sql security invoker as $$
  update public.documents set data = public.fusion_jsonb(data, p_patch), maj = now()
  where collection = p_collection and id = p_id
$$;

-- Profils : le prénom affiché au classement et dans les duels.
create table if not exists public.profils (
  id  uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  nom text not null default 'Orateur' check (char_length(nom) between 1 and 40)
);
alter table public.profils enable row level security;
create policy "voir les profils" on public.profils for select to authenticated using (true);
create policy "mon profil" on public.profils for all to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- Garde-fou sur le coût de l'IA : nombre de corrections par personne et par jour.
create table if not exists public.corrections_du_jour (
  personne uuid not null references auth.users(id) on delete cascade,
  jour     date not null default current_date,
  nombre   int  not null default 0,
  primary key (personne, jour)
);
alter table public.corrections_du_jour enable row level security;
-- (aucune règle : seul le serveur, avec sa clé de service, lit et écrit ce compteur)

create or replace function public.compter_correction(p_personne uuid, p_max int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  insert into corrections_du_jour (personne, jour, nombre) values (p_personne, current_date, 1)
  on conflict (personne, jour) do update set nombre = corrections_du_jour.nombre + 1
  returning nombre into n;
  return n <= p_max;
end $$;
revoke all on function public.compter_correction(uuid, int) from public, anon, authenticated;
