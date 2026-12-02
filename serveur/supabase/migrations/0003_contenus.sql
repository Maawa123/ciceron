-- Cicéron : contenu qui se renouvelle.
-- De nouveaux éléments pour chaque jeu (mots, expressions, sujets, convives…) sont créés par l'IA,
-- relus par une seconde IA, et seuls les éléments « verifie » arrivent dans l'appli.
-- L'appli les ajoute aux listes de la maquette ; elle évite déjà de reproposer ce qui a été vu.
create table if not exists public.contenus (
  id      bigint generated always as identity primary key,
  banque  text not null,
  cle     text not null,
  donnees jsonb not null,
  statut  text not null default 'verifie' check (statut in ('verifie', 'rejete', 'retire')),
  raison  text,
  cree    timestamptz not null default now(),
  unique (banque, cle)
);
create index if not exists contenus_publies on public.contenus (banque) where statut = 'verifie';
alter table public.contenus enable row level security;
create policy "lire le contenu publié" on public.contenus for select to authenticated using (statut = 'verifie');
-- Pour retirer un élément qui ne te plaît pas : update contenus set statut = 'retire' where id = …;
