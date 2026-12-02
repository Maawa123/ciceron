-- À lancer une fois, APRÈS avoir déployé la fonction generer-contenu.
-- Chaque lundi à 4 h (heure de Paris en hiver), le serveur crée 10 nouveaux éléments par jeu,
-- les fait relire, et publie ceux qui passent la relecture.
-- Remplace les deux textes entre < > avant de lancer.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule(
  'ciceron-contenu-hebdo',
  '0 3 * * 1',
  $$
  select net.http_post(
    url := 'https://yhiihwdadsczobyjnyhj.supabase.co/functions/v1/generer-contenu',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-generateur', '<TON_GENERATEUR_SECRET>'),
    body := jsonb_build_object('tout', true, 'nombre', 10),
    timeout_milliseconds := 600000
  );
  $$
);
-- Pour arrêter : select cron.unschedule('ciceron-contenu-hebdo');
