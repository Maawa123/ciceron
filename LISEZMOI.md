# Cicéron, l'application

Le jeu pour parler avec éloquence, trouver le mot juste et faire porter sa voix.

## Comment c'est rangé

- `source/maquette.html` : la maquette, qui reste **la référence du design**. On ne la réécrit pas.
- `outils/assembler.mjs` : fabrique l'appli (`www/`) à partir de la maquette, en ajoutant seulement le « pont » vers le téléphone. Si une nouvelle version de la maquette change un endroit retouché, l'outil s'arrête et le dit, au lieu de casser l'appli en silence.
- `www/` : l'appli elle-même (installable sur téléphone, fonctionne aussi hors connexion, sauf la correction).
  - `pont.js` : dictée et lecture à voix haute du téléphone, correction IA via le serveur, pubs et achats.
  - `compte.js` : compte (anonyme au départ) et sauvegarde en ligne.
  - `config.js` : les réglages à remplir (adresses et identifiants). Vide = mode démo pour ce point.
- `android/` et `ios/` : l'appli emballée pour Google Play et l'App Store (Capacitor).
- `serveur/supabase/` : la base de données et la fonction `corriger`, qui garde la clé de l'IA secrète.

## Mettre à jour depuis une nouvelle maquette

```
npm install
node outils/assembler.mjs /chemin/vers/ciceron.html
npx cap sync
```

## Essayer sur un ordinateur

```
npm run essayer
```
puis ouvrir http://localhost:5173.

## Ce qui est prêt, ce qui attend

| Partie | État |
| --- | --- |
| Design et jeux (maquette v45) | prêt, inchangé |
| Appli installable (PWA) + icônes | prêt |
| Dictée et voix en français (téléphone) | prêt |
| Correction IA via le serveur | prêt, attend le compte Supabase et la clé IA |
| Comptes et sauvegarde en ligne | prêt, attend le compte Supabase |
| Pubs récompensées (AdMob) | branché, attend les identifiants AdMob |
| Achats de plumes (App Store / Google Play via RevenueCat) | branché, attend les comptes des stores |
| Plumes comptées côté serveur (anti-triche) | prêt, attend le compte Supabase (règles dans `0002_plumes.sql`) |
| Contenu qui se renouvelle (19 jeux, relu par une seconde IA, sans doublon) | prêt, attend le crédit Anthropic (`0003_contenus.sql`, fonction `generer-contenu`, `planifier-contenu.sql`) |

## Mise en route du serveur (une fois le compte Supabase créé)

1. Créer un projet Supabase, activer la connexion anonyme (Authentication > Sign In / Providers > Anonymous).
2. Lancer dans l'éditeur SQL, dans l'ordre, les fichiers de `serveur/supabase/migrations/` (0001 à 0004).
3. Déployer les fonctions : `supabase functions deploy corriger` (secret `ANTHROPIC_API_KEY`) et `supabase functions deploy achat-confirme --no-verify-jwt` (secret `REVENUECAT_WEBHOOK_SECRET`).
4. Remplir `www/config.js` : `serveur` = `https://<projet>.supabase.co/functions/v1`, `supabaseCle` = la clé publique « anon ».

## Contenu qui se renouvelle

- `outils/banques.mjs` liste les 19 listes de jeux qui peuvent grandir, avec la consigne de chacune.
- `npm run assembler` fabrique aussi la fonction `generer-contenu` à partir de la maquette (exemples de format et éléments déjà présents).
- La fonction crée des éléments, une seconde IA les relit (français, faits vérifiables, bienveillance) ; seuls les éléments `verifie` arrivent dans l'appli.
- L'appli les ajoute aux listes au démarrage et garde une copie pour le hors-connexion. La maquette évite déjà de reproposer ce qui a été vu.
- Pour retirer un élément : `update contenus set statut = 'retire' where id = …;`

## Ancienne grille des plumes (remplacée le 3 décembre 2026, voir plus bas)

60 plumes le premier jour, puis 15 par jour ; 10 par pub (3 par jour) ; +20 plumes à chaque série de 7 jours ; 30 par nouveau rang.
Packs : 120 / 0,99 € · 400 / 2,99 € · 1 200 / 6,99 €, et une offre de bienvenue unique (300 / 0,99 €) à partir du 3e jour.
Identifiants des produits dans les stores : `plumes_120`, `plumes_400`, `plumes_1200`, `plumes_bienvenue_300` (consommables).
Les chiffres côté serveur sont dans `regles_plumes()` (0004_grille.sql) ; côté appli, dans `outils/assembler.mjs` (retouches « grille » et « packs »).

## L'atelier (page d'administration)

`https://ciceron-one.vercel.app/admin.html` : stock de chaque jeu, estimation du nombre de semaines avant répétition,
bouton « + 10 » pour créer de nouveaux éléments (création puis relecture par une seconde IA), et retrait des éléments.
Protégée par le secret `GENERATEUR_SECRET` (à définir dans Supabase > Edge Functions > Secrets).
Les joueurs n'ont plus de bouton qui fait créer du contenu à l'IA (« Thème sur mesure », « mots inédits », « Nouveaux objets »).

## Économie des plumes

Réglée dans la maquette (chemin du jour gratuit, coffre +10, semaine +30, pub +5 ×3, packs 100/350/1000, offre de bienvenue).
Le serveur (`0005_economie_chemin.sql`) vérifie seulement des plafonds : gain de 60 au plus d'un coup, 150 par jour, 3 pubs, dépense de 50 au plus.
