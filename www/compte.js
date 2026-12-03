/* Comptes et sauvegarde en ligne (Supabase).
 * Au premier lancement, la personne reçoit un compte anonyme, sans rien remplir :
 * ses progrès sont sauvegardés tout de suite. Plus tard, elle pourra le relier à Apple,
 * Google ou un e-mail pour les retrouver sur un autre téléphone.
 * On fournit à la maquette les mêmes outils « db » et « user » qu'elle utilisait déjà.
 */
(function () {
  "use strict";
  const CFG = window.CICERON_CONFIG || {};
  if (!CFG.serveur || !CFG.supabaseCle || !window.supabase) return;
  const urlProjet = CFG.serveur.replace(/\/functions\/v1\/?$/, "");
  const sb = window.supabase.createClient(urlProjet, CFG.supabaseCle, { auth: { persistSession: true, autoRefreshToken: true } });

  const pret = (async () => {
    let { data } = await sb.auth.getSession();
    if (!data.session) ({ data } = await sb.auth.signInAnonymously());
    return data.session;
  })().catch(() => null);

  const instantane = (lignes) => ({
    docs: lignes.map((l) => ({ id: l.id, exists: true, data: () => l.data })),
  });
  function requete(collection, ordre, limite) {
    return {
      orderBy: (champ, sens) => requete(collection, { champ, sens }, limite),
      limit: (n) => requete(collection, ordre, n),
      async get() {
        await pret;
        let q = sb.from("documents").select("id,data").eq("collection", collection);
        if (ordre) q = q.order("data->>" + ordre.champ, { ascending: ordre.sens !== "desc" });
        if (limite) q = q.limit(limite);
        const { data, error } = await q;
        if (error) throw error;
        return instantane(data);
      },
    };
  }
  function docRef(collection, id) {
    const cle = { collection, id: String(id) };
    return {
      id: String(id),
      async get() {
        await pret;
        const { data, error } = await sb.from("documents").select("data").match(cle).maybeSingle();
        if (error) throw error;
        return { id: cle.id, exists: !!data, data: () => (data ? data.data : undefined) };
      },
      async set(valeur) {
        await pret;
        const { error } = await sb.from("documents").upsert({ ...cle, data: valeur, maj: new Date().toISOString() });
        if (error) throw error;
      },
      async update(patch) {
        await pret;
        const { error } = await sb.rpc("completer_document", { p_collection: collection, p_id: cle.id, p_patch: patch });
        if (error) throw error;
      },
      async delete() {
        await pret;
        const { error } = await sb.from("documents").delete().match(cle);
        if (error) throw error;
      },
    };
  }
  const db = {
    collection(chemin) {
      return {
        ...requete(chemin),
        doc: (id) => docRef(chemin, id),
        async add(valeur) {
          await pret;
          const { data, error } = await sb.from("documents").insert({ collection: chemin, data: valeur }).select("id").single();
          if (error) throw error;
          return { id: data.id };
        },
      };
    },
  };
  const user = {
    async id() { const s = await pret; return s ? s.user.id : null; },
    async profiles(ids) {
      await pret;
      const { data } = await sb.from("profils").select("id,nom").in("id", ids);
      return Object.fromEntries((data || []).map((p) => [p.id, { name: p.nom }]));
    },
  };

  /* ---------- Plumes comptées sur le serveur ----------
   * La maquette change S.plumes elle-même ; à chaque sauvegarde, on regarde ce qui a bougé,
   * on l'annonce au serveur, et on reprend le solde qu'il renvoie (c'est lui qui a raison). */
  const jour = () => new Date().toISOString().slice(0, 10);
  let avant = null, file = Promise.resolve(), S_ref = null;
  const photo = (S) => ({ plumes: S.plumes || 0, pubs: S.pubs && S.pubs.d === jour() ? S.pubs.n : 0 });
  function appliquer(solde) {
    if (typeof solde !== "number" || !S_ref) return;
    if (S_ref.plumes !== solde) { S_ref.plumes = solde; try { window.renderHeader && window.renderHeader(); } catch (e) {} }
    avant = photo(S_ref);
  }
  const rpc = (raison, cout) => sb.rpc("mouvement_plumes", { p_raison: raison, p_cout: cout || 0 }).then(({ data }) => data);
  const constante = (nom, defaut) => { try { return new Function("return typeof " + nom + " !== 'undefined' ? " + nom + " : null")() ?? defaut; } catch (e) { return defaut; } };
  window.CiceronPlumes = function (S) {
    S_ref = S;
    if (!avant) return;
    const now = photo(S), a = avant;
    const annonces = [];
    let reste = now.plumes - a.plumes;
    const gainPub = constante("GAIN_PUB", 5);
    for (let i = a.pubs; i < now.pubs; i++) { annonces.push(["pub"]); reste -= gainPub; }
    if (window.CiceronNatif && window.CiceronNatif._achat) { window.CiceronNatif._achat = false; reste = 0; setTimeout(rafraichir, 4000); setTimeout(rafraichir, 15000); }
    if (reste < 0) annonces.push(["partie", -reste]);
    else if (reste > 0) annonces.push(["gain", reste]);
    avant = now;
    if (!annonces.length) return;
    file = file.then(async () => {
      await pret;
      let solde;
      for (const [r, c] of annonces) solde = await rpc(r, c).catch(() => undefined);
      appliquer(solde);
    });
  };
  async function rafraichir() {
    await pret;
    // eslint-disable-next-line no-undef
    if (!S_ref && typeof S !== "undefined") S_ref = S; // l'état de la maquette
    let { data } = await sb.rpc("solde_plumes");
    // Tout premier lancement : les plumes gagnées avant que le compte soit prêt sont annoncées au serveur.
    if (data === 0 && S_ref && S_ref.plumes > 0 && !S_ref.plumesServeur) {
      S_ref.plumesServeur = true;
      data = await rpc("gain", S_ref.plumes).catch(() => data);
    }
    if (S_ref) S_ref.plumesServeur = true;
    appliquer(data);
  }
  pret.then(() => setTimeout(rafraichir, 500));

  /* ---------- Contenu qui se renouvelle ----------
   * Les nouveaux éléments relus et validés sur le serveur sont ajoutés aux listes des jeux.
   * Une copie est gardée sur le téléphone pour le prochain lancement, même hors connexion. */
  const BANQUES = ["MOTS", "MOTS_COURANT", "MOTS_APPRENTI", "MOTS_CONSUL", "REGISTRES", "EXPR", "HISTOIRES", "AUTEURS", "MOTJUSTE", "DEBATS", "SUJETS", "THEMES",
    "PRODUITS", "CLIENTS", "INVITES", "LIVRESQUES", "QUESTIONS_DIFF", "PIQUES", "ACCUSES", "INTERDITS", "VIRELANGUES"];
  const CACHE = "ciceron-contenus";
  const cleDe = (x) => {
    if (typeof x === "string") return x.trim().toLowerCase();
    if (Array.isArray(x)) return String(x[0]).trim().toLowerCase();
    const v = x.m ?? x.x ?? x.n ?? x.f ?? x.t ?? Object.values(x)[0];
    return String(v).trim().toLowerCase();
  };
  function ajouter(lignes) {
    let listes;
    // Les listes de la maquette sont des « const » globales : on les atteint par leur nom.
    try { listes = new Function("return {" + BANQUES.map((b) => b + ": typeof " + b + " !== 'undefined' ? " + b + " : null").join(",") + "}")(); } catch (e) { return; }
    const connues = {};
    for (const l of lignes) {
      const liste = listes[l.banque];
      if (!Array.isArray(liste)) continue;
      connues[l.banque] = connues[l.banque] || new Set(liste.map(cleDe));
      const k = cleDe(l.donnees);
      if (!connues[l.banque].has(k)) { liste.push(l.donnees); connues[l.banque].add(k); }
    }
  }
  async function chargerContenus() {
    await pret;
    const toutes = [];
    for (let de = 0; de < 20000; de += 1000) {
      const { data, error } = await sb.from("contenus").select("banque,donnees").eq("statut", "verifie").order("id").range(de, de + 999);
      if (error || !data) return;
      toutes.push(...data);
      if (data.length < 1000) break;
    }
    ajouter(toutes);
    try { localStorage.setItem(CACHE, JSON.stringify(toutes)); } catch (e) {}
  }
  const demarrerContenus = () => {
    try { ajouter(JSON.parse(localStorage.getItem(CACHE) || "[]")); } catch (e) {}
    chargerContenus().catch(() => {});
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", demarrerContenus);
  else demarrerContenus();

  window.CiceronCompte = {
    db, user,
    // Solde renvoyé par le serveur après une dépense faite par lui (correction payée en plume).
    soldeServeur(solde) { file = file.then(() => appliquer(solde)); },
    async jeton() { const s = await pret; return s ? s.access_token : ""; },
    // Efface le compte et toutes ses données sur le serveur (plumes, textes, classement…).
    async supprimer() {
      try {
        const s = await pret;
        if (!s) return false;
        const r = await fetch(CFG.serveur.replace(/\/$/, "") + "/supprimer-compte", {
          method: "POST", headers: { apikey: CFG.supabaseCle, Authorization: "Bearer " + s.access_token },
        });
        if (!r.ok) return false;
        await sb.auth.signOut().catch(() => null);
        return true;
      } catch (e) { return false; }
    },
    client: sb,
  };
})();
