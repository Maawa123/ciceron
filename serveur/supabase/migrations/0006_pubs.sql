-- Pubs (3 décembre 2026, choix de Maawa) : plus de pubs possibles, moins de plumes par pub.
-- 3 plumes par pub, jusqu'à 6 pubs par jour (avant : 5 plumes, 3 pubs).
create or replace function public.regles_plumes() returns jsonb language sql immutable as $$
  select jsonb_build_object(
    'pub',        3,    -- par pub regardée
    'pubs_jour',  6,
    'gain_max',   60,   -- plus gros gain d'un coup (semaine + rang le même jour)
    'gains_jour', 150,  -- total des gains « en jouant » par jour
    'depense_max', 50   -- plus grosse dépense d'un coup
  )
$$;
