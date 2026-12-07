/* Pont entre la maquette Cicéron et le téléphone.
 *
 * La maquette appelle window.claude.use("sample" | "tts" | "dictation" | "db" | "user").
 * Ici, on fournit les mêmes outils avec ce que le téléphone sait faire :
 *  - sample    : correction IA, via notre serveur (qui garde la clé IA secrète)
 *  - tts       : lecture à voix haute (voix du téléphone, en français)
 *  - dictation : dictée (reconnaissance vocale du téléphone, en français)
 *  - db, user  : comptes et sauvegarde en ligne (Supabase), plus tard ; en attendant,
 *                la maquette garde tout sur l'appareil, comme elle le fait déjà.
 * Et window.CiceronNatif pour les pubs récompensées et les achats de plumes.
 */
(function () {
  "use strict";
  // La maquette passe parfois « null » à replaceChildren / append pour dire « rien ici ».
  // Le navigateur l'écrirait en toutes lettres (« null ») : on ignore ces valeurs vides.
  for (const nom of ["replaceChildren", "append", "prepend"]) {
    const orig = Element.prototype[nom];
    Element.prototype[nom] = function (...enfants) {
      return orig.apply(this, enfants.filter((e) => e != null && e !== false));
    };
  }
  const CFG = window.CICERON_CONFIG || {};
  const Cap = window.Capacitor;
  const natif = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  // Dans l'appli, la page ne se charge qu'une fois par lancement : l'ouverture animée (#splash) se joue à chaque lancement.
  if (natif) { try { sessionStorage.removeItem("ciceron-splash"); } catch (e) {} }
  const plugin = (nom) => (natif && Cap.Plugins && Cap.Plugins[nom]) || null;
  const erreur = (code, message) => Object.assign(new Error(message || code), { code });

  /* ---------- Correction IA ---------- */
  function extraireJson(texte) {
    const t = String(texte || "").trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
    try { return JSON.parse(t); } catch (e) {}
    const debut = t.search(/[[{]/);
    const fin = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
    if (debut >= 0 && fin > debut) return JSON.parse(t.slice(debut, fin + 1));
    throw erreur("format", "Réponse illisible");
  }
  async function jetonSession() {
    try { return (await window.CiceronCompte?.jeton?.()) || ""; } catch (e) { return ""; }
  }
  // Ce que la maquette sait de la partie en cours : payée en plumes ? grand jeu (8 plumes) ?
  function partieEnCours() {
    try {
      const id = new Function("return typeof entreePayee !== 'undefined' ? entreePayee : null")();
      const cout = id ? new Function("i", "return typeof COUT !== 'undefined' ? COUT[i] : 0")(id) : 0;
      return { payant: !!id, grand: (cout || 0) >= 8 };
    } catch (e) { return { payant: false, grand: false }; }
  }
  // Au-delà des corrections gratuites du jour : on propose de corriger pour 1 plume.
  const CLE_ACCORD = "ciceron-corriger-en-plumes";
  const accordDuJour = () => { try { return localStorage.getItem(CLE_ACCORD) === new Date().toDateString(); } catch (e) { return false; } };
  function demanderPlume(gratuites) {
    if (accordDuJour()) return Promise.resolve(true);
    return new Promise((ok) => {
      const fond = document.createElement("div");
      fond.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(20,18,30,.45);display:flex;align-items:flex-end;justify-content:center;padding:16px";
      const carte = document.createElement("div");
      carte.style.cssText = "max-width:420px;width:100%;margin-bottom:24px;display:flex;flex-direction:column;gap:12px;padding:22px;border-radius:20px;background:var(--surface,#F7F4EF);color:var(--ink,#1c1a24);box-shadow:0 18px 50px rgba(0,0,0,.25)";
      const titre = document.createElement("h3"); titre.textContent = "Tes corrections gratuites du jour sont utilisées";
      const texte = document.createElement("p"); texte.className = "small";
      texte.textContent = "Tu en as eu " + gratuites + " aujourd'hui, elles reviennent demain. Les jeux payés en plumes restent toujours corrigés. Tu peux aussi faire corriger cette réponse pour 1 plume.";
      const etiquette = document.createElement("label"); etiquette.className = "small muted";
      etiquette.style.cssText = "display:flex;gap:8px;align-items:center";
      const coche = document.createElement("input"); coche.type = "checkbox";
      etiquette.append(coche, "Ne plus me demander aujourd'hui");
      const oui = document.createElement("button"); oui.type = "button"; oui.className = "btn primary"; oui.textContent = "Corriger pour 1 plume";
      const non = document.createElement("button"); non.type = "button"; non.className = "btn ghost"; non.textContent = "Pas maintenant";
      const fermer = (r) => { fond.remove(); ok(r); };
      oui.onclick = () => { if (coche.checked) { try { localStorage.setItem(CLE_ACCORD, new Date().toDateString()); } catch (e) {} } fermer(true); };
      non.onclick = () => fermer(false);
      carte.append(titre, texte, etiquette, oui, non);
      fond.append(carte);
      document.body.append(fond);
    });
  }
  async function appelServeur(corps, signal) {
    const entetes = { "Content-Type": "application/json" };
    if (CFG.supabaseCle) entetes.apikey = CFG.supabaseCle;
    const jeton = await jetonSession();
    entetes.Authorization = "Bearer " + (jeton || CFG.supabaseCle || "");
    const envoyer = async (plume) => {
      try {
        return await fetch(CFG.serveur.replace(/\/$/, "") + "/corriger", {
          method: "POST", headers: entetes, signal, body: JSON.stringify({ ...corps, ...partieEnCours(), plume }),
        });
      } catch (e) { throw erreur(e && e.name === "AbortError" ? "cancelled" : "absent"); }
    };
    let rep = await envoyer(false);
    if (rep.status === 402) {
      const { erreur: raison, gratuites } = await rep.json().catch(() => ({}));
      if (raison === "plumes") throw erreur("plumes");
      if (!(await demanderPlume(gratuites || 30))) throw erreur("refuse");
      rep = await envoyer(true);
      if (rep.status === 402) throw erreur((await rep.json().catch(() => ({}))).erreur === "plumes" ? "plumes" : "limite");
    }
    if (rep.status === 429) throw erreur("rate_limited");
    if (rep.status === 503) throw erreur("indisponible");
    if (!rep.ok) throw erreur("serveur", "Erreur " + rep.status);
    const { texte, solde } = await rep.json();
    if (typeof solde === "number" && window.CiceronCompte?.soldeServeur) window.CiceronCompte.soldeServeur(solde);
    return texte || "";
  }
  // La maquette appelle sample(messages, options) pour les conversations (débat, dîner…)
  // et sample.json(consigne, options) pour les corrections.
  let sample = null;
  if (CFG.serveur) {
    sample = async function (messages, options = {}) {
      const text = await appelServeur({ messages }, options.signal);
      if (options.onText) { try { options.onText({ text }); } catch (e) {} }
      return { text };
    };
    sample.json = async (prompt, options = {}) => extraireJson(await appelServeur({ prompt }, options.signal));
  }

  /* ---------- Lecture à voix haute ---------- */
  function ttsWeb() {
    if (!("speechSynthesis" in window)) return null;
    const synth = window.speechSynthesis;
    let voixFr = [];
    const charger = () => { voixFr = synth.getVoices().filter((v) => /^fr/i.test(v.lang)); };
    charger();
    if (synth.addEventListener) synth.addEventListener("voiceschanged", charger);
    // Les « voix » de la maquette (chaude, claire, nette, ronde) choisissent parmi les voix françaises du téléphone.
    const ordre = { buttery: 0, airy: 1, glassy: 2, rounded: 3 };
    const choisir = (nom) => {
      if (!voixFr.length) return null;
      const bonnes = voixFr.filter((v) => /fr-FR/i.test(v.lang));
      const liste = bonnes.length ? bonnes : voixFr;
      return liste[(ordre[nom] || 0) % liste.length];
    };
    return {
      speak(lignes, opts = {}) {
        synth.cancel();
        return lignes.reduce((p, l) => p.then(() => new Promise((ok) => {
          const u = new SpeechSynthesisUtterance(l.text);
          u.lang = "fr-FR";
          const v = choisir(l.voice || opts.voice);
          if (v) u.voice = v;
          u.rate = opts.rate || 1;
          u.onend = u.onerror = () => ok();
          synth.speak(u);
        })), Promise.resolve());
      },
    };
  }
  function ttsNatif() {
    const p = plugin("TextToSpeech");
    if (!p) return null;
    return {
      async speak(lignes, opts = {}) {
        for (const l of lignes) await p.speak({ text: l.text, lang: "fr-FR", rate: opts.rate || 1, pitch: 1, volume: 1, category: "playback" });
      },
    };
  }

  /* ---------- Dictée ---------- */
  function fabriqueDictee(moteur) {
    const ecouteurs = { partiel: [], final: [], etat: [] };
    let etat = "idle";
    const emettre = (type, val) => ecouteurs[type].forEach((f) => { try { f(val); } catch (e) {} });
    const changer = (s, raison) => { etat = s; emettre("etat", { state: s, reason: raison }); };
    const api = {
      onPartial: (f) => ecouteurs.partiel.push(f),
      onFinal: (f) => ecouteurs.final.push(f),
      onState: (f) => ecouteurs.etat.push(f),
      active: () => etat !== "idle",
      start: () => moteur.demarrer({ changer, partiel: (t) => emettre("partiel", { text: t }), final: (t) => emettre("final", { text: t }) }),
      stop: () => moteur.arreter(changer),
    };
    return api;
  }
  function dicteeWeb() {
    const Reco = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Reco) return null;
    let reco = null, voulu = false;
    return fabriqueDictee({
      demarrer({ changer, partiel, final }) {
        return new Promise((ok, ko) => {
          reco = new Reco();
          reco.lang = "fr-FR";
          reco.interimResults = true;
          // Pas de minuterie : la dictée reste ouverte tant que la personne n'appuie pas sur Arrêter,
          // même si elle marque des pauses ou bute sur un mot.
          reco.continuous = true;
          voulu = true;
          changer("starting");
          reco.onstart = () => { changer("listening"); ok(); };
          reco.onresult = (ev) => {
            let enCours = "";
            for (let i = ev.resultIndex; i < ev.results.length; i++) {
              const r = ev.results[i];
              if (r.isFinal) final(r[0].transcript); else enCours += r[0].transcript;
            }
            if (enCours) partiel(enCours);
          };
          reco.onerror = (ev) => {
            const code = ev.error === "not-allowed" || ev.error === "service-not-allowed" ? "not_granted" : ev.error === "no-speech" ? null : "unavailable";
            if (code) { voulu = false; changer("idle", code); ko(erreur(code)); }
          };
          reco.onend = () => {
            // Le navigateur coupe parfois tout seul après un silence : on relance, sans presser personne.
            if (voulu) { try { reco.start(); return; } catch (e) {} }
            changer("idle");
          };
          try { reco.start(); } catch (e) { voulu = false; changer("idle", "unavailable"); ko(erreur("unavailable")); }
        });
      },
      async arreter(changer) {
        voulu = false;
        if (reco) { changer("finishing"); try { reco.stop(); } catch (e) { changer("idle"); } }
      },
    });
  }
  function dicteeNatif() {
    const p = plugin("SpeechRecognition");
    if (!p) return null;
    // La dictée reste ouverte jusqu'à « Arrêter », même si le téléphone coupe après un silence
    // (Android le fait vite) : on relance alors tout seul, sans perdre ce qui a été dit.
    // Après « Arrêter », l'iPhone envoie souvent les derniers mots un peu plus tard : on les attend.
    let voulu = false, dernier = "", relances = 0, ecouteurs = [], fin = null, secours = null, rappels = null;
    const nettoyer = () => { ecouteurs.forEach((e) => e.then((x) => x.remove()).catch(() => {})); ecouteurs = []; };
    async function lancer() {
      await p.start({ language: "fr-FR", partialResults: true, popup: false });
    }
    return fabriqueDictee({
      async demarrer({ changer, partiel, final }) {
        rappels = { changer, partiel, final };
        changer("starting");
        const perm = await p.requestPermissions().catch(() => ({}));
        if (perm.speechRecognition && perm.speechRecognition !== "granted") { changer("idle", "not_granted"); throw erreur("not_granted"); }
        nettoyer(); clearTimeout(fin); clearTimeout(secours); fin = null;
        voulu = true; dernier = ""; relances = 0;
        ecouteurs.push(p.addListener("partialResults", (d) => {
          const t = (d.matches && d.matches[0]) || "";
          if (t) { dernier = t; partiel(t); }
        }));
        ecouteurs.push(p.addListener("listeningState", (d) => {
          if (d.status !== "stopped") return;
          if (voulu && relances < 30) {
            // Coupure du téléphone, pas de la personne : on garde le morceau et on relance.
            const morceau = dernier; dernier = "";
            if (morceau) final(morceau);
            relances++;
            setTimeout(() => { if (voulu) lancer().catch(() => { voulu = false; nettoyer(); changer("idle"); }); }, 250);
            return;
          }
          clearTimeout(fin); clearTimeout(secours);
          fin = setTimeout(() => { fin = null; const morceau = dernier; dernier = ""; if (morceau) final(morceau); nettoyer(); changer("idle"); }, 1200);
        }));
        try { await lancer(); }
        catch (e) {
          voulu = false; nettoyer();
          const refus = /permission|denied|refus/i.test(String(e && (e.message || e)));
          changer("idle", refus ? "not_granted" : "unavailable");
          throw erreur(refus ? "not_granted" : "unavailable");
        }
        changer("listening");
      },
      async arreter(changer) {
        voulu = false;
        changer("finishing");
        await p.stop().catch(() => null);
        // Filet de sécurité si le téléphone n'annonce pas la fin.
        if (!fin) secours = setTimeout(() => { const morceau = dernier; dernier = ""; if (morceau && rappels) rappels.final(morceau); nettoyer(); changer("idle"); }, 2500);
      },
    });
  }


  /* ---------- Témoin d'enregistrement du micro ----------
   * On voit toujours clairement si Cicéron écoute : micro rouge qui respire, ondes qui bougent
   * à chaque mot entendu, « Je t'écoute… » (sans chrono : aucune pression), petite vibration au début et à la fin,
   * puis « C'est noté » quand le texte est écrit. Ton doux : on prend tout son temps. */
  const Vibreur = plugin("Haptics");
  const vibrer = (fort) => {
    if (Vibreur) Vibreur.impact({ style: fort ? "MEDIUM" : "LIGHT" }).catch(() => {});
    else if (navigator.vibrate) { try { navigator.vibrate(fort ? 25 : 12); } catch (e) {} }
  };
  (function styleTemoin() {
    const css = `
.temoin-micro{display:flex;flex-direction:column;align-items:center;gap:6px;margin:6px auto 0;text-align:center;font-family:Cinzel,serif;letter-spacing:.12em;font-size:.78rem;font-weight:700;color:#9E2A22;animation:temoinEntre .35s ease-out}
.temoin-micro .ligne{display:flex;align-items:center;gap:8px}
.temoin-micro .tm-point{width:10px;height:10px;border-radius:50%;background:#C8463B;box-shadow:0 0 0 0 rgba(200,70,59,.6);animation:temoinPoint 1.4s ease-out infinite}
.temoin-micro .ondes{display:flex;align-items:center;gap:4px;height:26px}
.temoin-micro .ondes i{display:block;width:5px;height:8px;border-radius:3px;background:linear-gradient(#E8C66A,#B8892E);animation:temoinOnde 1.1s ease-in-out infinite}
.temoin-micro .ondes i:nth-child(2){animation-delay:.15s}.temoin-micro .ondes i:nth-child(3){animation-delay:.3s}
.temoin-micro .ondes i:nth-child(4){animation-delay:.45s}.temoin-micro .ondes i:nth-child(5){animation-delay:.6s}
.temoin-micro.entend .ondes i{animation-duration:.45s}
.temoin-micro .tm-etat{color:#9E2A22!important;font:700 .8rem/1.2 Cinzel,serif!important;letter-spacing:.12em!important}
.temoin-micro.fini .tm-etat{color:#5E7A3A!important}
.temoin-micro .tm-point::before,.temoin-micro .tm-point::after{content:none!important}
.temoin-micro .doux{font:italic 500 .95rem/1.3 "Cormorant Garamond",serif;letter-spacing:0;color:var(--muted,#7a6a55)}
.temoin-micro.fini{color:#5E7A3A}
.temoin-micro.fini .tm-point{background:#5E7A3A;animation:none}
.mic.live,.grosmic.live{animation:temoinRespire 1.6s ease-in-out infinite!important}
.mic.live::before,.grosmic.live::before{content:"";position:absolute;inset:-8px;border-radius:50%;border:3px solid rgba(200,70,59,.55);animation:temoinHalo 1.6s ease-out infinite;pointer-events:none}
.btn.mic.live::before{border-radius:999px}
@keyframes temoinHalo{from{opacity:.9;transform:scale(1)}to{opacity:0;transform:scale(1.35)}}
@keyframes temoinRespire{50%{transform:scale(1.06)}}
@keyframes temoinPoint{70%{box-shadow:0 0 0 8px rgba(200,70,59,0)}100%{box-shadow:0 0 0 0 rgba(200,70,59,0)}}
@keyframes temoinOnde{50%{height:24px}}
@keyframes temoinEntre{from{opacity:0;transform:translateY(-4px)}}
@media (prefers-reduced-motion:reduce){.temoin-micro *,.mic.live,.grosmic.live{animation:none!important}}`;
    const st = document.createElement("style"); st.textContent = css;
    (document.head || document.documentElement).appendChild(st);
  })();
  function temoinMicro(d) {
    if (!d) return d;
    let bouton = null, temoin = null, chrono = null, debut = 0, entendu = false, finT = null, calmeT = null;
    const retirer = () => { clearInterval(chrono); clearTimeout(finT); if (temoin) temoin.remove(); temoin = null; };
    function afficher() {
      retirer();
      bouton = document.querySelector(".grosmic.live, .mic.live") || bouton;
      if (!bouton || !bouton.parentNode) return;
      temoin = document.createElement("div");
      temoin.className = "temoin-micro"; temoin.setAttribute("role", "status"); temoin.setAttribute("aria-live", "polite");
      temoin.innerHTML = '<div class="ligne"><span class="tm-point"></span><span class="tm-etat">JE T\'ÉCOUTE…</span></div><div class="ondes"><i></i><i></i><i></i><i></i><i></i></div><div class="doux" hidden></div>';
      bouton.insertAdjacentElement("afterend", temoin);
      debut = Date.now();
    }
    function terminer() {
      clearInterval(chrono);
      if (!temoin) return;
      temoin.classList.remove("entend");
      temoin.classList.add("fini");
      temoin.querySelector(".tm-etat").textContent = entendu ? "C'EST NOTÉ ✓" : "MICRO ARRÊTÉ";
      const o = temoin.querySelector(".ondes"); if (o) o.remove();
      const doux = temoin.querySelector(".doux"); doux.hidden = false;
      doux.textContent = entendu ? "Ton texte est écrit. Tu peux le relire, puis l'envoyer." : "Je n'ai rien entendu cette fois. Réessaie quand tu veux.";
      finT = setTimeout(retirer, 4000);
    }
    d.onState(({ state }) => setTimeout(() => {
      if (state === "listening") { entendu = false; afficher(); vibrer(true); }
      else if (state === "finishing" && temoin) { temoin.querySelector(".tm-etat").textContent = "J'ÉCRIS TES DERNIERS MOTS…"; clearInterval(chrono); }
      else if (state === "idle") { if (temoin) vibrer(false); terminer(); }
    }, 0));
    d.onPartial(() => {
      entendu = true;
      if (!temoin) return;
      temoin.classList.add("entend");
      clearTimeout(calmeT); calmeT = setTimeout(() => temoin && temoin.classList.remove("entend"), 700);
    });
    d.onFinal(({ text }) => { if (text && text.trim()) entendu = true; });
    return d;
  }

  /* ---------- Pubs récompensées et achats ---------- */
  const AdMob = plugin("AdMob");
  const Achats = plugin("Purchases");
  const plateforme = natif ? Cap.getPlatform() : "web";
  const idPub = CFG.admob && CFG.admob[plateforme];
  const clePaiement = CFG.revenuecat && CFG.revenuecat[plateforme];
  let pretPubs = null, pretAchats = null;
  // Avant toute pub : en Europe, on demande d'abord le consentement (formulaire officiel de Google).
  if (AdMob && idPub) pretPubs = AdMob.initialize({ initializeForTesting: false })
    .then(() => AdMob.requestConsentInfo())
    .then((info) => (info && info.isConsentFormAvailable && info.status === "REQUIRED" ? AdMob.showConsentForm() : info))
    // Sur iPhone, Apple exige ensuite sa propre demande (« Autoriser le suivi ? »). Refusé = pubs non personnalisées.
    .then(async () => {
      if (plateforme !== "ios") return;
      const { status } = await AdMob.trackingAuthorizationStatus().catch(() => ({}));
      if (status === "notDetermined") await AdMob.requestTrackingAuthorization().catch(() => null);
    })
    .catch(() => null);
  if (Achats && clePaiement) pretAchats = Achats.configure({ apiKey: clePaiement }).catch(() => null);

  window.CiceronNatif = {
    pubsReelles: !!(AdMob && idPub),
    achatsReels: !!(Achats && clePaiement),
    async pubRecompensee() {
      if (!AdMob || !idPub) return false;
      await pretPubs;
      try {
        let recompense = false;
        const ecoute = await AdMob.addListener("onRewardedVideoAdReward", () => { recompense = true; });
        await AdMob.prepareRewardVideoAd({ adId: idPub });
        await AdMob.showRewardVideoAd();
        ecoute.remove();
        return recompense;
      } catch (e) { return false; }
    },
    async acheter(pack) {
      if (!Achats || !clePaiement) return false;
      await pretAchats;
      try {
        const id = (CFG.packs || {})[pack.bienvenue ? "bienvenue" : pack.n];
        const { products } = await Achats.getProducts({ productIdentifiers: [id], type: "INAPP" });
        if (!products || !products[0]) return false;
        const moi = await window.CiceronCompte?.user?.id?.();
        if (moi) await Achats.logIn({ appUserID: moi }).catch(() => null);
        await Achats.purchaseStoreProduct({ product: products[0] });
        // Les plumes achetées sont créditées par le serveur, dès que le store confirme le paiement.
        window.CiceronNatif._achat = true;
        return true;
      } catch (e) { return false; }
    },
  };

  /* ---------- Rappel du jour (vraie notification sur le téléphone) ----------
   * La maquette garde l'heure choisie dans S.prefs.rappel. On prévoit une notification
   * pour chacun des 7 prochains jours à cette heure, sauf aujourd'hui si le chemin est déjà fait. */
  const Notifs = plugin("LocalNotifications");
  let dernierRappel = "";
  window.CiceronRappel = async function (S) {
    if (!Notifs) return;
    try {
      const heure = S && S.prefs ? S.prefs.rappel : null;
      let fini = false;
      try { fini = new Function("try{const t=today();return casesDu(t).every(id=>faitLe(t,id))}catch(e){return false}")(); } catch (e) {}
      const cle = heure + "|" + fini + "|" + new Date().toDateString();
      if (cle === dernierRappel) return;
      dernierRappel = cle;
      const prevues = await Notifs.getPending().catch(() => ({ notifications: [] }));
      if (prevues.notifications && prevues.notifications.length) await Notifs.cancel({ notifications: prevues.notifications.map((n) => ({ id: n.id })) });
      if (heure == null) return;
      const perm = await Notifs.checkPermissions();
      if (perm.display !== "granted" && (await Notifs.requestPermissions()).display !== "granted") return;
      const textes = ["Quelques minutes pour parler avec élégance ?", "Tes mots du jour t'attendent.", "Un petit pas sur ton chemin aujourd'hui ?"];
      const liste = [];
      for (let j = 0; j < 7; j++) {
        const quand = new Date(); quand.setDate(quand.getDate() + j); quand.setHours(heure, 0, 0, 0);
        if (quand <= new Date() || (j === 0 && fini)) continue;
        liste.push({ id: 100 + j, title: "Cicéron", body: textes[j % textes.length], schedule: { at: quand, allowWhileIdle: true } });
      }
      if (liste.length) await Notifs.schedule({ notifications: liste });
    } catch (e) { /* le rappel est un plus : jamais bloquant */ }
  };

  /* ---------- Réglages ajoutés : pubs et compte ---------- */
  window.CiceronReglagesEnPlus = function (h, toast) {
    const boutons = [];
    if (AdMob && idPub) {
      boutons.push(h("button", { class: "btn ghost", type: "button", onclick: () => AdMob.showPrivacyOptionsForm().catch(() => toast("Ce réglage n'est pas disponible pour le moment.")) }, "Mes choix pour les pubs"));
    }
    if (window.CiceronCompte && window.CiceronCompte.supprimer) {
      let armé = false;
      const b = h("button", { class: "btn ghost", type: "button" }, "Supprimer mon compte");
      b.onclick = async () => {
        if (!armé) { armé = true; b.textContent = "Touche encore pour tout effacer"; setTimeout(() => { armé = false; b.textContent = "Supprimer mon compte"; }, 5000); return; }
        b.disabled = true; b.textContent = "Suppression…";
        const ok = await window.CiceronCompte.supprimer();
        if (ok) { try { localStorage.clear(); } catch (e) {} location.reload(); }
        else { b.disabled = false; b.textContent = "Supprimer mon compte"; toast("La suppression n'a pas abouti. Vérifie ta connexion et réessaie."); }
      };
      boutons.push(b);
    }
    if (!boutons.length) return null;
    return h("div", { class: "row", style: "margin-top:14px" }, ...boutons,
      h("a", { class: "btn ghost", href: "confidentialite.html", target: "_blank", rel: "noopener" }, "Confidentialité"));
  };

  /* ---------- Ce que la maquette demande ---------- */
  const outils = {
    sample: () => sample,
    tts: () => ttsNatif() || ttsWeb(),
    dictation: () => temoinMicro(dicteeNatif() || dicteeWeb()),
    db: () => window.CiceronCompte?.db || null,
    user: () => window.CiceronCompte?.user || null,
  };
  window.claude = window.claude || {
    use: (nom) => Promise.resolve(outils[nom] ? outils[nom]() : null),
  };
})();
