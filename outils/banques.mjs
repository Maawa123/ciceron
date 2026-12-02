// Les banques de contenu de la maquette qui peuvent grandir avec de nouveaux éléments.
// « factuel » : l'élément contient des faits (auteurs, origines…) qui doivent être vérifiés avant publication.
export const BANQUES = {
  MOTS: { desc: "Mots du français SOUTENU, rares mais utiles, avec nature (n), définition (d) et deux exemples (e).", factuel: true },
  MOTS_COURANT: { desc: "Mots du français COURANT soigné, précis et utiles au travail comme au quotidien, avec nature (n), définition (d) et deux exemples (e).", factuel: true },
  REGISTRES: { desc: "Une même phrase en registre familier (f), courant (c) et soutenu (s). Le sens doit rester identique.", factuel: false },
  EXPR: { desc: "Expressions françaises idiomatiques (x), leur sens exact (s) et un exemple d'emploi (e).", factuel: true },
  HISTOIRES: { desc: "Expressions françaises avec leur origine historique ou littéraire vérifiable : époque (ep), œuvre ou source d'origine (or) et la petite histoire (hi). Reprends exactement tous les champs des exemples.", factuel: true },
  AUTEURS: { desc: "Auteurs et orateurs célèbres : nom (n), dates de vie (v), œuvres principales (o) et une anecdote vraie et vérifiable (a). Reprends exactement tous les champs des exemples.", factuel: true },
  MOTJUSTE: { desc: "Phrase plate ou maladroite (t) et sa réécriture avec le mot juste (r). k est la catégorie, à choisir parmi celles des exemples.", factuel: false },
  DEBATS: { desc: "Affirmations courtes et discutables pour une joute pour/contre, sans sujet blessant ni politique partisane.", factuel: false },
  SUJETS: { desc: "Sujets de discussion courts, au format des exemples (groupe nominal en minuscules).", factuel: false },
  THEMES: { desc: "Thèmes de culture générale pour une prise de parole d'une minute (groupe nominal en minuscules).", factuel: false },
  PRODUITS: { desc: "Objets élégants à vendre en un pitch : catégorie (k), nom avec un petit nom entre guillemets (t), description sensorielle (d).", factuel: false },
  CLIENTS: { desc: "Clients à convaincre : nom (n), initiale (i), et personnalité avec ses attentes (d).", factuel: false },
  INVITES: { desc: "Répliques d'un convive lors d'un dîner, au format exact des exemples (qui parle : « réplique »).", factuel: false },
  LIVRESQUES: { desc: "Répliques d'un convive lors d'un dîner, sur les livres et les écrivains, au format exact des exemples.", factuel: false },
  QUESTIONS_DIFF: { desc: "Questions difficiles d'entretien ou de débat, posées avec le vouvoiement.", factuel: false },
  PIQUES: { desc: "Piques taquines mais jamais blessantes (pas de physique, d'origine, de handicap ni de bégaiement), pour s'entraîner à la repartie.", factuel: false },
  ACCUSES: { desc: "Objets ou petites choses du quotidien à accuser ou défendre dans un procès comique.", factuel: false },
  INTERDITS: { desc: "Un mot à faire deviner et trois mots interdits très proches, au format [mot, [interdit1, interdit2, interdit3]].", factuel: false },
  VIRELANGUES: { desc: "Virelangues français pour la diction, vrais et connus ou nouveaux mais bien sonnants.", factuel: false },
};

// Clé d'un élément, pour éviter les doublons.
export function cle(x) {
  if (typeof x === "string") return x.trim().toLowerCase();
  if (Array.isArray(x)) return String(x[0]).trim().toLowerCase();
  const v = x.m ?? x.x ?? x.n ?? x.f ?? x.t ?? Object.values(x)[0];
  return String(v).trim().toLowerCase();
}
