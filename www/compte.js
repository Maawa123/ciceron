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
  function document(collection, id) {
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
        doc: (id) => document(chemin, id),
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
  window.CiceronCompte = {
    db, user,
    async jeton() { const s = await pret; return s ? s.access_token : ""; },
    client: sb,
  };
})();
