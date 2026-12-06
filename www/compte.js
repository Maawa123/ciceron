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
  const sb = window.supabase.createClient(urlProjet, CFG.supabaseCle, { auth: { persistSession: true, autoRefreshToken: true, flowType: "pkce" } });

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
  const photo = (S) => ({ plumes: S.plumes || 0, pubs: S.pubs && S.pubs.d === jour() ? S.pubs.n : 0, lien: !!S.bonusLien });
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
    // Compte relié à Apple ou Google : le serveur vérifie lui-même et donne les plumes une seule fois.
    if (now.lien && !a.lien) { annonces.push(["lien"]); reste -= constante("GAIN_LIEN", 20); }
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


  /* ---------- Relier le compte anonyme à Apple ou Google ----------
   * La personne garde le même compte (mêmes plumes, même progression) : on y ajoute
   * simplement sa connexion Apple ou Google, pour le retrouver sur un autre téléphone.
   * Si ce compte Apple/Google sert déjà à un autre compte Cicéron, on propose de le reprendre. */
  const Cap = window.Capacitor;
  const natif = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plug = (nom) => (natif && Cap.Plugins && Cap.Plugins[nom]) || null;
  const RETOUR_NATIF = "app.ciceron.eloquence://auth";
  const EN_COURS = "ciceron-lien-en-cours";
  const nomDe = (f) => (f === "apple" ? "Apple" : "Google");
  const dire = (t) => { try { window.toast && window.toast(t); } catch (e) {} };
  const relie = (u, f) => !!(u && !u.is_anonymous && (u.identities || []).some((i) => i.provider === f));

  function choisir(titreTxt, texteTxt, oui, non) {
    return new Promise((ok) => {
      const fond = document.createElement("div");
      fond.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,18,30,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px";
      const carte = document.createElement("div");
      carte.style.cssText = "max-width:420px;width:100%;margin-bottom:24px;display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:20px;background:var(--surface,#F7F4EF);color:var(--ink,#1c1a24);box-shadow:0 18px 50px rgba(0,0,0,.25)";
      const t = document.createElement("h3"); t.textContent = titreTxt;
      const p = document.createElement("p"); p.className = "small"; p.textContent = texteTxt;
      const b1 = document.createElement("button"); b1.type = "button"; b1.className = "btn primary"; b1.textContent = oui;
      const b2 = document.createElement("button"); b2.type = "button"; b2.className = "btn ghost"; b2.textContent = non;
      const fermer = (r) => { fond.remove(); ok(r); };
      b1.onclick = () => fermer(true); b2.onclick = () => fermer(false);
      carte.append(t, p, b1, b2); fond.append(carte); document.body.append(fond);
    });
  }

  // Ouvre la page Apple/Google. Sur le téléphone : dans un navigateur intégré, puis retour par le lien
  // app.ciceron.eloquence://auth. Sur le web : la page part chez Apple/Google et revient ensuite.
  async function ouvrir(url) {
    if (!natif) { location.assign(url); return new Promise(() => {}); }
    const App = plug("App"), Browser = plug("Browser");
    if (!App || !Browser) throw new Error("navigateur indisponible");
    return new Promise((ok) => {
      let fini = false;
      const terminer = (r) => { if (fini) return; fini = true; ecoute.then((e) => e.remove()).catch(() => {}); fermeture.then((e) => e.remove()).catch(() => {}); ok(r); };
      const ecoute = App.addListener("appUrlOpen", ({ url: retour }) => {
        if (!retour || !retour.startsWith(RETOUR_NATIF)) return;
        Browser.close().catch(() => {});
        terminer(new URL(retour.replace(/#/, "?")));
      });
      // La personne a fermé la page sans se connecter.
      const fermeture = Browser.addListener("browserFinished", () => setTimeout(() => terminer(null), 800));
      Browser.open({ url, presentationStyle: "popover" }).catch(() => terminer(null));
    });
  }
  const erreurDe = (u) => u && (u.searchParams.get("error_description") || u.searchParams.get("error") || "");
  const dejaPris = (msg) => /already|exist|déjà/i.test(String(msg || ""));

  async function reprendreAutreCompte(f) {
    const ok = await choisir(
      "Ce compte " + nomDe(f) + " a déjà une progression",
      "Tu as déjà joué à Cicéron avec ce compte " + nomDe(f) + ". Veux-tu reprendre cette progression-là ? Celle de ce téléphone sera remplacée.",
      "Reprendre ma progression", "Garder celle de ce téléphone");
    if (!ok) return false;
    const retour = natif ? RETOUR_NATIF : location.origin + location.pathname;
    const { data, error } = await sb.auth.signInWithOAuth({ provider: f, options: { redirectTo: retour, skipBrowserRedirect: true } });
    if (error || !data || !data.url) { dire("La connexion n'a pas marché. Réessaie plus tard."); return false; }
    try { localStorage.setItem(EN_COURS, JSON.stringify({ f, reprise: true })); } catch (e) {}
    const u = await ouvrir(data.url);
    if (!u) { try { localStorage.removeItem(EN_COURS); } catch (e) {} return false; }
    const code = u.searchParams.get("code");
    if (!code) { try { localStorage.removeItem(EN_COURS); } catch (e) {} dire("La connexion n'a pas marché. Réessaie plus tard."); return false; }
    const { error: e2 } = await sb.auth.exchangeCodeForSession(code);
    if (e2) { try { localStorage.removeItem(EN_COURS); } catch (e) {} dire("La connexion n'a pas marché. Réessaie plus tard."); return false; }
    reprise();
    return false;
  }
  // Après avoir repris un ancien compte : la progression du compte remplace celle du téléphone.
  function reprise() {
    try {
      localStorage.removeItem(EN_COURS);
      const cle = constante("KEY", null);
      if (cle) { const e = JSON.parse(localStorage.getItem(cle) || "{}"); e.maj = 0; localStorage.setItem(cle, JSON.stringify(e)); }
    } catch (e) {}
    location.reload();
  }

  async function lier(f) {
    await pret;
    const { data: u0 } = await sb.auth.getUser().catch(() => ({ data: {} }));
    if (relie(u0 && u0.user, f)) return true;
    const retour = natif ? RETOUR_NATIF : location.origin + location.pathname;
    const { data, error } = await sb.auth.linkIdentity({ provider: f, options: { redirectTo: retour, skipBrowserRedirect: true } });
    if (error || !data || !data.url) { dire("La connexion " + nomDe(f) + " n'est pas encore disponible. Réessaie plus tard."); return false; }
    try { localStorage.setItem(EN_COURS, JSON.stringify({ f })); } catch (e) {}
    const u = await ouvrir(data.url);
    if (!u) { try { localStorage.removeItem(EN_COURS); } catch (e) {} return false; }
    const err = erreurDe(u);
    if (err) { try { localStorage.removeItem(EN_COURS); } catch (e) {} return dejaPris(err) ? reprendreAutreCompte(f) : (dire("La connexion n'a pas marché. Réessaie plus tard."), false); }
    const code = u.searchParams.get("code");
    if (code) { const { error: e2 } = await sb.auth.exchangeCodeForSession(code); if (e2 && !dejaPris(e2.message)) { dire("La connexion n'a pas marché. Réessaie plus tard."); return false; } }
    await sb.auth.refreshSession().catch(() => null);
    const { data: u1 } = await sb.auth.getUser().catch(() => ({ data: {} }));
    try { localStorage.removeItem(EN_COURS); } catch (e) {}
    return relie(u1 && u1.user, f);
  }

  // Sur le web, la page revient d'Apple/Google : on termine ce qui était en cours.
  if (!natif) {
    let attente = null;
    try { attente = JSON.parse(localStorage.getItem(EN_COURS) || "null"); } catch (e) {}
    if (attente) {
      const ici = new URL(location.href);
      const err = ici.searchParams.get("error_description") || ici.searchParams.get("error");
      const propre = () => history.replaceState(null, "", location.pathname + location.hash);
      pret.then(async () => {
        try { localStorage.removeItem(EN_COURS); } catch (e) {}
        propre();
        if (err) { if (!attente.reprise && dejaPris(err)) setTimeout(() => reprendreAutreCompte(attente.f), 1200); else dire("La connexion n'a pas marché. Réessaie plus tard."); return; }
        if (attente.reprise) { reprise(); return; }
        await sb.auth.refreshSession().catch(() => null);
        const { data } = await sb.auth.getUser().catch(() => ({ data: {} }));
        if (relie(data && data.user, attente.f)) {
          const fin = () => (typeof window.lierCompte === "function" ? window.lierCompte(attente.f, true) : setTimeout(fin, 300));
          setTimeout(fin, 1500);
        }
      });
    }
  }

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
    // Relie le compte à Apple ou Google. Renvoie true quand c'est fait.
    lier,
    client: sb,
  };
})();
