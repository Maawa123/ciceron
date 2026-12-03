// Les banques de contenu de la maquette qui peuvent grandir avec de nouveaux éléments.
// « factuel » : l'élément contient des faits (auteurs, origines…) qui doivent être vérifiés avant publication.
// titre : nom affiché dans la page d'administration.
// famille : banques qui ne doivent pas se répéter entre elles (les trois niveaux des mots du jour).
// parSemaine : combien d'éléments une personne qui joue chaque jour utilise environ par semaine
// (sert à estimer dans combien de temps le contenu se répète).
export const BANQUES = {
  MOTS_APPRENTI: { titre: "Mots du jour · Apprenti", famille: "mots", parSemaine: 25, desc: "Niveau Apprenti : mots du français courant soigné, faciles à retenir et à placer, un cran au-dessus du langage de tous les jours. Reprends exactement tous les champs des exemples.", factuel: true },
  MOTS_COURANT: { titre: "Mots du jour · courant (Apprenti)", famille: "mots", parSemaine: 25, desc: "Mots du français COURANT soigné, précis et utiles au travail comme au quotidien, avec nature (n), définition (d) et deux exemples (e).", factuel: true },
  MOTS: { titre: "Mots du jour · Orateur", famille: "mots", parSemaine: 25, desc: "Niveau Orateur : mots du français SOUTENU, rares mais utiles, avec nature (n), définition (d) et deux exemples (e).", factuel: true },
  MOTS_CONSUL: { titre: "Mots du jour · Consul", famille: "mots", parSemaine: 25, desc: "Niveau Consul : mots du français soutenu les plus rares et raffinés, littéraires mais encore employables à l'oral. Reprends exactement tous les champs des exemples.", factuel: true },
  REGISTRES: { titre: "Les trois registres", parSemaine: 5, desc: "Une même phrase en registre familier (f), courant (c) et soutenu (s). Le sens doit rester identique.", factuel: false },
  EXPR: { titre: "Expressions", parSemaine: 5, desc: "Expressions françaises idiomatiques (x), leur sens exact (s) et un exemple d'emploi (e).", factuel: true },
  HISTOIRES: { titre: "Histoires d'expressions", parSemaine: 3, desc: "Expressions françaises avec leur origine historique ou littéraire vérifiable : époque (ep), œuvre ou source d'origine (or) et la petite histoire (hi). Reprends exactement tous les champs des exemples.", factuel: true },
  AUTEURS: { titre: "Auteurs et anecdotes", parSemaine: 3, desc: "Auteurs et orateurs célèbres : nom (n), dates de vie (v), œuvres principales (o) et une anecdote vraie et vérifiable (a). Reprends exactement tous les champs des exemples.", factuel: true },
  MOTJUSTE: { titre: "Le mot juste", parSemaine: 5, desc: "Phrase plate ou maladroite (t) et sa réécriture avec le mot juste (r). k est la catégorie, à choisir parmi celles des exemples.", factuel: false },
  DEBATS: { titre: "Sujets de joute", parSemaine: 2, desc: "Affirmations courtes et discutables pour une joute pour/contre, sans sujet blessant ni politique partisane.", factuel: false },
  SUJETS: { titre: "Sujets de discussion", parSemaine: 3, desc: "Sujets de discussion courts, au format des exemples (groupe nominal en minuscules).", factuel: false },
  THEMES: { titre: "Thèmes de culture générale", parSemaine: 3, desc: "Thèmes de culture générale pour une prise de parole d'une minute (groupe nominal en minuscules).", factuel: false },
  PRODUITS: { titre: "Objets à vendre (comptoir)", parSemaine: 3, desc: "Objets élégants à vendre en un pitch : catégorie (k), nom avec un petit nom entre guillemets (t), description sensorielle (d).", factuel: false },
  CLIENTS: { titre: "Clients à convaincre", parSemaine: 3, desc: "Clients à convaincre : nom (n), initiale (i), et personnalité avec ses attentes (d).", factuel: false },
  INVITES: { titre: "Convives du dîner en ville", parSemaine: 3, desc: "Répliques d'un convive lors d'un dîner, au format exact des exemples (qui parle : « réplique »).", factuel: false },
  LIVRESQUES: { titre: "Convives littéraires", parSemaine: 2, desc: "Répliques d'un convive lors d'un dîner, sur les livres et les écrivains, au format exact des exemples.", factuel: false },
  QUESTIONS_DIFF: { titre: "Questions difficiles", parSemaine: 3, desc: "Questions difficiles d'entretien ou de débat, posées avec le vouvoiement.", factuel: false },
  PIQUES: { titre: "Piques (du tac au tac)", parSemaine: 5, desc: "Piques taquines mais jamais blessantes (pas de physique, d'origine, de handicap ni de bégaiement), pour s'entraîner à la repartie.", factuel: false },
  ACCUSES: { titre: "Accusés (procès d'un objet)", parSemaine: 2, desc: "Objets ou petites choses du quotidien à accuser ou défendre dans un procès comique.", factuel: false },
  INTERDITS: { titre: "Mot interdit", parSemaine: 5, desc: "Un mot à faire deviner et trois mots interdits très proches, au format [mot, [interdit1, interdit2, interdit3]].", factuel: false },
  VIRELANGUES: { titre: "Virelangues", parSemaine: 5, desc: "Virelangues français pour la diction, vrais et connus ou nouveaux mais bien sonnants.", factuel: false },
};

// Clé d'un élément, pour éviter les doublons.
export function cle(x) {
  if (typeof x === "string") return x.trim().toLowerCase();
  if (Array.isArray(x)) return String(x[0]).trim().toLowerCase();
  const v = x.m ?? x.x ?? x.n ?? x.f ?? x.t ?? Object.values(x)[0];
  return String(v).trim().toLowerCase();
}
