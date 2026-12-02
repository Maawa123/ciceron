-- Grille des plumes du lancement (choisie le 2 décembre 2026) :
-- 60 plumes le premier jour, puis 15 par jour ; 10 par pub, 3 pubs par jour ;
-- bonus de 20 plumes à chaque série de 7 jours d'affilée ; 30 par nouveau rang.
-- Pour changer un chiffre plus tard : modifier cette fonction et la relancer (rien à changer dans l'appli serveur).
create or replace function public.regles_plumes() returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'bienvenue', 60,
    'cadeau',    15,
    'pub',       10,
    'pubs_jour', 3,
    'rang',      30,
    'rangs_jour', 3,
    'serie',     20,   -- bonus quand on a ouvert l'appli 7 jours d'affilée
    'serie_jours', 7
  )
$$;

alter table public.mouvements_plumes drop constraint if exists mouvements_plumes_raison_check;
alter table public.mouvements_plumes add constraint mouvements_plumes_raison_check
  check (raison in ('bienvenue', 'cadeau', 'serie', 'pub', 'rang', 'partie', 'achat', 'ajustement'));

-- Après chaque cadeau du jour : si les 7 derniers jours ont tous eu leur cadeau et
-- qu'aucun bonus de série n'a été donné sur cette période, on ajoute le bonus.
create or replace function public.bonus_serie() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := regles_plumes(); n int;
begin
  if new.raison not in ('cadeau', 'bienvenue') then return new; end if;
  select count(distinct jour) into n from mouvements_plumes
    where personne = new.personne and raison in ('cadeau', 'bienvenue')
      and jour > new.jour - (r->>'serie_jours')::int;
  if n >= (r->>'serie_jours')::int and not exists (
    select 1 from mouvements_plumes where personne = new.personne and raison = 'serie'
      and jour > new.jour - (r->>'serie_jours')::int) then
    insert into mouvements_plumes (personne, raison, montant, jour) values (new.personne, 'serie', (r->>'serie')::int, new.jour);
    update plumes set solde = solde + (r->>'serie')::int, maj = now() where personne = new.personne;
  end if;
  return new;
end $$;
drop trigger if exists bonus_serie on public.mouvements_plumes;
create trigger bonus_serie after insert on public.mouvements_plumes for each row execute function public.bonus_serie();
