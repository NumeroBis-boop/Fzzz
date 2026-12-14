import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";
import { classeurSimule } from "./sheet-simule";

/**
 * Export automatique des chasses (règles du mainteneur, 14/12/2026) : à la
 * première page ouverte après un rendez-vous (mercredi et dimanche 22h, donc
 * deux fois par semaine au plus), les rapports de chasse de la messagerie pas
 * encore dans le fichier sont lus et envoyés, en requêtes de la priorité la
 * plus faible, pour les joueurs de la ligne « Chasseurs » des réglages de
 * l'alliance, sans clic, case ni annonce ; le bouton reste. Le jeu et le
 * forum sont simulés, le fichier l'est avec le vrai script
 * (google-sheet/export-rapports.gs). Rapports et pseudos inventés.
 */
const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/ExportRapports.js",
    "js/class/RappelExport.js",
    "js/class/SuiviMembres.js",
    "js/class/ExportAuto.js",
    "js/page/MessagerieFzzz.js",
    "js/page/PartageChasses.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"], NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines"];
   var TOAST_INFO = { icon: "info" }, TOAST_ERROR = { icon: "error" }, TOAST_SUCCESS = { icon: "success" }, TOAST_WARNING = { icon: "warning" };
   var heure = 0;
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure) };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const fenetre = page.window as any;
const URL_SCRIPT = "https://script.google.com/macros/s/AKfycbAuto_1/exec";
const reglage = (
  adresse = URL_SCRIPT,
  joueurs = "Canaille, DoggyBag, Grim",
  chasseurs = "DoggyBag, Grim",
) =>
  `Google Sheet des RC : ${adresse}\nJoueurs autorisés à partager des RC :\n${joueurs}\n\nChasseurs : ${chasseurs}`;
/** Dernière lecture des réglages gardée dans ce navigateur : sa ligne « Chasseurs ». */
const garderChasseurs = (chasseurs: string[]) =>
  lire(
    `localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { chasseurs: ${JSON.stringify(chasseurs)} } }))`,
  );

const chasse = (n: number) =>
  `Troupes en attaque : ${n} 000 Jeunes Soldates Naines.<br/>Troupes en défense : ${n} Petites araignées.<br/><br/>Vous infligez 9 000 (+ 9 000) dégâts et tuez ${n} ennemies.<br/>L’ennemie inflige 30 (+ 0) dégâts à vos fourmis et en tue ${n}.<br/><br/>Vos chasseuses ont conquis 1 000 cm², les carcasses des prédateurs vous rapportent 500 de nourriture`;
const ATTAQUE = `Vous attaquez la fourmilière de Canaille<br/>Troupes en attaque : 20 000 Jeunes Soldates Naines.<br/>Troupes en défense : 5 000 Jeunes Soldates Naines.<br/>Vous infligez 9 (+ 9) dégâts et tuez 4 000 ennemies.<br/>La troupe ennemie inflige 9 (+ 9) dégâts à vos fourmis et en tue 900.<br/>Vous avez gagné cette bataille !`;
const message = (id: number, texte: string, date = "11/11/26 à 21h00") =>
  `<tr id="message_${id}"><td class="expe">${date}</td><td class="message">${texte}</td></tr>`;

type Conversation = { titre: string; html: string; nonLue?: boolean };
const CHASSES: Record<number, Conversation> = {
  11: {
    titre: "Vos chasseuses ont conquis 3 000 cm² en 3 expéditions",
    html: message(101, chasse(1)) + message(102, chasse(2)) + message(103, chasse(3)),
  },
  12: {
    titre: "Chasse réussie : vos chasseuses ont conquis 1 000 cm² en 1 expédition",
    html: message(104, chasse(4)),
    nonLue: true,
  },
  // un combat : pas une chasse, jamais lu par l'export des chasses
  13: { titre: "Butin chez Canaille", html: message(105, ATTAQUE) },
};
// n conversations d'une chasse chacune, numérotées à partir de 201
const beaucoup = (n: number, nonLue = false) =>
  Object.fromEntries(
    Array.from({ length: n }, (_, k) => [
      201 + k,
      {
        titre: `Chasse réussie : vos chasseuses ont conquis ${k + 1} cm²`,
        html: message(900 + k, chasse(10 + k)),
        nonLue,
      },
    ]),
  ) as Record<number, Conversation>;

let fichier: ReturnType<typeof classeurSimule>;

// jeudi 12/11/2026, lendemain du rendez-vous du mercredi 22h
const JEUDI = "2026-11-12 08:00";
const regler = (quand: string) =>
  lire(`heure = moment(${JSON.stringify(quand)}, "YYYY-MM-DD HH:mm").valueOf()`);

/**
 * Compte, jeu, forum et fichier simulés. JEU.conversations : la messagerie du
 * joueur ; demander une conversation la marque lue, comme le fait le jeu.
 * Sauf `chasseur: false`, le joueur est dans la ligne « Chasseurs » des
 * réglages (lecture gardée et sujet du forum) ; `role` : celui des Préférences.
 */
function preparer(
  conversations: Record<number, Conversation> = CHASSES,
  { role = 3, chasseur = true } = {},
) {
  fichier = classeurSimule({});
  fenetre.__envoyer = (m: any) => {
    const jeu = lire<any>(`JEU`);
    jeu.fichier.push(m.corps && m.corps.verifier ? "verifier" : m.corps ? m.corps.onglet : "GET");
    if (jeu.panneFichier && jeu.panneFichier(m)) return { erreur: "reseau" };
    if (m.methode == "GET") return { ok: true, statut: 200, donnees: fichier.doGet() };
    return {
      ok: true,
      statut: 200,
      donnees: fichier.doPost(JSON.parse(JSON.stringify(m.corps))),
    };
  };
  fenetre.__conversations = JSON.parse(JSON.stringify(conversations));
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_reserveEnPlus", "1");
    localStorage.setItem("fzzz_methodeDegressive", "1");
    console.warn = () => {};
    window.monProfil = new Joueur({ pseudo: "DoggyBag" }).getParametre();
    monProfil.parametre.role.valeur = ${role};
    window.TOASTS = [];
    window.SANS_ALLIANCE = false;
    $.toast = (o) => { TOASTS.push(o); return {}; };
    window.NOTES = [];
    Journal.noter = (niveau, source, message) => { NOTES.push(niveau + " : " + message); };
    window.JEU = {
      conversations: __conversations,
      // requêtes au jeu, dans l'ordre : page de la messagerie, conversations lues, marquages
      requetes: [], lues: [], marquages: [],
      // celles qui ne sont pas de fond (Requetes.js : priorité la plus faible)
      normales: [],
      illisibles: [], session: true, marquageRefuse: false, enAttente: null,
      fichier: [], panneFichier: null,
    };
    window.listeMessagerie = () =>
      '<div id="liste_conversations"><table id="table_liste_conversations">' +
      Object.entries(JEU.conversations).map(([id, c]) =>
        '<tr id="conversation_' + id + '" class="en_tete_message"><td class="td_participants"><a>Fourmizzz</a></td><td class="td_objet"><span>21:00</span> <a class="intitule_message">' + c.titre + "</a>" + (c.nonLue ? '<span class="nbr_mess_non_lus_conv"></span>' : "") + "</td></tr>").join("") +
      "</table></div>";
    const lireJeu = (url, fond) => {
      JEU.requetes.push("GET " + url.replace(location.origin, ""));
      if (!fond) JEU.normales.push(JEU.requetes.at(-1));
      return Promise.resolve(JEU.session ? "<html><body><div id='centre'>" + listeMessagerie() + "</div></body></html>" : "<html><body><form id='loginForm'></form></body></html>");
    };
    const posterJeu = (url, d, fond) => {
      if (!fond) JEU.normales.push(d.traitement == "lecture" ? "lecture" : "conversation " + d.conversation);
      if (d.traitement == "lecture") {
        JEU.requetes.push("lecture");
        JEU.marquages.push({ ids: d.id_conversations.slice(), est_lu: d.est_lu });
        if (JEU.marquageRefuse) return Promise.resolve("<div class='action_invalide'></div>");
        d.id_conversations.forEach((id) => (JEU.conversations[id].nonLue = d.est_lu == 0));
        return Promise.resolve("<div class='action_valide'></div>");
      }
      JEU.requetes.push("conversation " + d.conversation);
      JEU.lues.push(d.conversation);
      // page quittée pendant cette lecture : la réponse n'arrive jamais
      if (JEU.enAttente == d.conversation) return new Promise(() => {});
      if (JEU.illisibles.includes(d.conversation)) return Promise.reject(new Error("jeu"));
      JEU.conversations[d.conversation].nonLue = false;
      return Promise.resolve(JEU.conversations[d.conversation].html);
    };
    $.get = (url) => lireJeu(url, false);
    $.post = (url, d) => posterJeu(url, d, false);
    $.ajax = (o) => (String(o.type).toLowerCase() == "post" ? posterJeu(o.url, o.data, !!o.fond) : lireJeu(o.url, !!o.fond));
    window.GARDE = {};
    window.chrome = {
      storage: { local: {
        get: (k) => Promise.resolve(k in GARDE ? { [k]: GARDE[k] } : {}),
        set: (o) => { Object.assign(GARDE, o); return Promise.resolve(); },
        remove: (k) => { delete GARDE[k]; return Promise.resolve(); },
      } },
      runtime: { sendMessage: (m) => Promise.resolve(__envoyer(m)) },
    };
    ExportRapports.enCours = false;
  })()`);
  garderChasseurs(chasseur ? ["DoggyBag", "Grim"] : ["Grim"]);
  const chasseurs = chasseur ? "DoggyBag, Grim" : "Grim";
  forum([
    {
      id: "1",
      titre: "Réglages de l'extension",
      messages: [reglage(URL_SCRIPT, undefined, chasseurs)],
    },
  ]);
  regler(JEUDI);
}

/** Forum caché simulé : sujets {id, titre, messages}, appels xajax notés. */
function forum(sujets: { id: string; titre: string; messages: string[] }[]) {
  fenetre.__sujets = sujets;
  lire(`(() => {
    window.FORUM = { sujets: __sujets, appels: [], normaux: [], echoue: false };
    PartageChasses.idSection = "7";
    PartageChasses._html = (d) => d;
    PartageChasses.oublierCache();
    PartageChasses._xajax = (f, args, options) => {
      FORUM.appels.push(f);
      if (!(options && options.fond)) FORUM.normaux.push(f);
      if (FORUM.echoue) return Promise.reject(new Error("forum"));
      // liste des sections (section cachée pas encore connue), puis sujets de la section
      if (f == "callGetForum" && args === undefined)
        return Promise.resolve('<div id="cat_forum"><span class="forum7">BDD partagée cachée</span></div>');
      if (f == "callGetForum")
        return Promise.resolve('<form id="form_cat"><table>' + FORUM.sujets.map((s) => '<tr><td><input name="topic[]" value="' + s.id + '"/></td><td>' + s.titre + '</td></tr>').join("") + '</table></form>');
      const s = FORUM.sujets.find((s) => s.id == args);
      return Promise.resolve(s ? s.messages.map((m) => '<div class="messageForum">' + m.replace(/\\n/g, "<br/>") + "</div>").join("") : "");
    };
  })()`);
}

/** Le joueur ouvre une page : comme content.js, l'export automatique y est lancé une fois. */
const ouvrir = (chemin = "/Ressources.php", quand = JEUDI, centre = "") => {
  regler(quand);
  return lire<Promise<string>>(`(() => {
    history.replaceState(null, "", ${JSON.stringify(chemin)});
    // nouvelle page : aucun export en cours, forum relu
    ExportRapports.enCours = false;
    PartageChasses.oublierCache();
    document.body.innerHTML = (window.SANS_ALLIANCE ? "" : "<span id='tag_alliance'>OUAF</span>") + (/^\\/messagerie\\.php/.test(${JSON.stringify(chemin)}) ? "<div id='messagerie'>" + listeMessagerie() + "</div>" : "<div id='centre'>" + ${JSON.stringify(centre)} + "</div>");
    return ExportAuto.lancer();
  })()`);
};
const jeu = <T = any>(champ: string) => lire<T>(`JSON.parse(JSON.stringify(JEU.${champ}))`);
const etat = () => lire<any>(`JSON.parse(JSON.stringify(ExportAuto.etat()))`);
const toasts = () => lire<{ text: string; hideAfter: any; icon: string }[]>(`TOASTS`);
const lignesChasse = () => (fichier.onglets["BDD chasse"]?.grille.length ?? 1) - 1;
const exportFait = () => lire<number>(`RappelExport.exportFait()`);
const aRappeler = () => lire<boolean>(`RappelExport.aRappeler()`);
const requetesAuJeu = () => jeu<string[]>("requetes");

describe("déclencheur : la première page ouverte après le rendez-vous, sans action du joueur (règle du mainteneur, 14/12/2026)", () => {
  const rienEnvoye = () =>
    expect([requetesAuJeu(), lire(`FORUM.appels`), jeu("fichier")]).toEqual([[], [], []]);

  test("avant le rendez-vous : rien ; à la première page après, l'export se fait sans clic sur « Envoyer », sans case ni annonce", async () => {
    preparer();
    // export fait le mardi : rien n'est dû avant mercredi 22h
    regler("2026-11-10 12:00");
    lire(`RappelExport.noterExport()`);
    expect(await ouvrir("/Ressources.php", "2026-11-11 21:59")).toBe("à jour");
    rienEnvoye();
    expect(await ouvrir("/Reine.php", "2026-11-11 22:00")).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    // seul message : le résultat
    expect(toasts().map((t) => t.text)).toEqual([
      "Export automatique des chasses : 4 lignes ajoutées dans « BDD chasse ».",
    ]);
    lire(`JEU.requetes = []`);
    expect(await ouvrir("/Ressources.php", "2026-11-11 22:01")).toBe("à jour");
    expect(requetesAuJeu()).toEqual([]);
  });

  test("joueur de la ligne « Chasseurs » : exporté quel que soit son rôle dans les Préférences ; hors de la ligne, même au rôle Chasseur : rien", async () => {
    for (const role of [0, 1, 2, 3]) {
      preparer(CHASSES, { role });
      expect(await ouvrir()).toBe("exporté");
      expect(lignesChasse()).toBe(4);
    }
    for (const role of [0, 3]) {
      preparer(CHASSES, { role, chasseur: false });
      expect(await ouvrir()).toBe("inactif");
      rienEnvoye();
    }
  });

  test("pseudo de la ligne sans tenir compte de la casse", async () => {
    preparer(CHASSES, { chasseur: false });
    garderChasseurs(["doggybag"]);
    expect(await ouvrir()).toBe("exporté");
  });

  test("réglages jamais lus dans ce navigateur, ou case « Sans config alliance » cochée : rien", async () => {
    preparer();
    lire(`localStorage.removeItem("fzzz_reglagesAlliance")`);
    expect(await ouvrir()).toBe("inactif");
    rienEnvoye();
    preparer();
    lire(`Utils.choisirSansConfigAlliance(true)`);
    expect(await ouvrir()).toBe("inactif");
    rienEnvoye();
  });

  test("état d'une version d'avant (case décochée, annonce pas montrée, chasse attendue) : sans effet", async () => {
    preparer();
    lire(
      `localStorage.setItem("fzzz_partage_exportChasses", "0"); localStorage.setItem("fzzz_exportAuto", JSON.stringify({ doggybag: { annonce: false, chasse: 0 } }))`,
    );
    expect(await ouvrir()).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    expect(toasts().length).toBe(1);
  });
});

describe("export automatique des chasses : à la première page après le rendez-vous", () => {
  test("joueur de la ligne « Chasseurs », rendez-vous passé : les chasses de la messagerie sont lues et envoyées, sans clic", async () => {
    preparer();
    expect(await ouvrir()).toBe("exporté");
    // la page de la messagerie une fois, puis les seules conversations de chasse
    expect(requetesAuJeu()).toEqual([
      "GET /messagerie.php",
      "conversation 11",
      "conversation 12",
      "lecture",
    ]);
    expect(lignesChasse()).toBe(4);
    expect(exportFait()).toBe(lire<number>(`heure`));
    expect(toasts().map((t) => [t.icon, t.text, t.hideAfter])).toEqual([
      ["success", "Export automatique des chasses : 4 lignes ajoutées dans « BDD chasse ».", 6000],
    ]);
    expect(etat().dernier).toEqual({ instant: lire<number>(`heure`), ajoutees: 4 });
    expect(lire(`ExportRapports.enCours`)).toBe(false);
    // chaque étape au journal, pour comprendre un export qui n'arrive pas
    expect(lire<string[]>(`NOTES`).filter((n) => /automatique/i.test(n))).toEqual([
      "info : Export automatique des chasses vers le fichier de l'alliance : 2 conversation(s) listée(s), 0 RC déjà exporté(s) dont 0 absent(s) du fichier, 2 conversation(s) à lire",
      "info : export automatique des chasses mené au bout : 2 conversation(s) lue(s), 4 ligne(s) ajoutée(s), 0 déjà présente(s)",
    ]);
  });

  test("déjà dans le fichier (exportées depuis un autre appareil) : lues, rien d'ajouté, aucun message", async () => {
    preparer();
    await ouvrir();
    // autre navigateur : rien de retenu, export pas noté
    lire(
      `Object.keys(localStorage).filter((k) => /^fzzz_exportCles_|^fzzz_exportChassesFait$/.test(k)).forEach((k) => localStorage.removeItem(k)); TOASTS = []; NOTES = []`,
    );
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    expect(toasts()).toEqual([]);
    expect(lire<string[]>(`NOTES`).at(-1)).toBe(
      "info : export automatique des chasses mené au bout : 2 conversation(s) lue(s), 0 ligne(s) ajoutée(s), 4 déjà présente(s)",
    );
  });

  test("export fait : plus rien avant le rendez-vous suivant, puis seulement les nouvelles chasses", async () => {
    preparer();
    await ouvrir();
    lire(`JEU.requetes = []; FORUM.appels = []; JEU.fichier = []; TOASTS = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:30")).toBe("à jour");
    expect(await ouvrir("/Reine.php", "2026-11-15 21:59")).toBe("à jour");
    // ni le jeu, ni le forum, ni le fichier
    expect([requetesAuJeu(), lire(`FORUM.appels`), jeu("fichier")]).toEqual([[], [], []]);
    // dimanche 22h passé : une chasse de plus dans la messagerie
    lire(
      `JEU.conversations[14] = { titre: "Chasse réussie : vos chasseuses ont conquis 9 cm²", html: ${JSON.stringify(message(106, chasse(5), "15/11/26 à 20h00"))} }`,
    );
    expect(await ouvrir("/Reine.php", "2026-11-15 22:05")).toBe("exporté");
    expect(requetesAuJeu()).toEqual(["GET /messagerie.php", "conversation 14"]);
    expect(lignesChasse()).toBe(5);
    expect(toasts().map((t) => t.text)).toEqual([
      "Export automatique des chasses : 1 ligne ajoutée dans « BDD chasse ».",
    ]);
  });

  test("rien de nouveau : export noté, aucun message", async () => {
    preparer();
    await ouvrir();
    lire(`TOASTS = []; JEU.requetes = []`);
    expect(await ouvrir("/Reine.php", "2026-11-15 22:10")).toBe("exporté");
    expect(requetesAuJeu()).toEqual(["GET /messagerie.php"]);
    expect(toasts()).toEqual([]);
    expect(exportFait()).toBe(lire<number>(`heure`));
  });

  test("un export au bouton dans les 24 h avant le rendez-vous compte : rien à faire", async () => {
    preparer();
    regler("2026-11-11 21:00");
    lire(`RappelExport.noterExport()`);
    expect(await ouvrir()).toBe("à jour");
    expect([requetesAuJeu(), lire(`FORUM.appels`)]).toEqual([[], []]);
  });

  test("pas sur les pages Armée et d'attaque, où l'armée se lance à la seconde près", async () => {
    preparer();
    expect(await ouvrir("/Armee.php")).toBe("page");
    expect(await ouvrir("/ennemie.php?Attaquer=12&lieu=1")).toBe("page");
    expect([requetesAuJeu(), lire(`FORUM.appels`)]).toEqual([[], []]);
    expect(etat().essais).toBeUndefined();
    expect(await ouvrir("/ennemie.php")).toBe("exporté");
  });

  test("joueur de la ligne « Chasseurs » hors de la liste des RC, avec son propre fichier : export vers ce fichier", async () => {
    preparer();
    forum([
      { id: "1", titre: "Réglages de l'extension", messages: [reglage(URL_SCRIPT, "Canaille")] },
    ]);
    lire(`GARDE.fzzz_exportSheet = ${JSON.stringify(URL_SCRIPT)}`);
    expect(await ouvrir()).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    expect(lire<string[]>(`NOTES`).some((n) => n.includes("vers le fichier personnel"))).toBe(true);
  });
});

describe("liste des conversations", () => {
  test("sur la messagerie (boîte de réception) : la liste de la page, sans la relire", async () => {
    preparer();
    expect(await ouvrir("/messagerie.php")).toBe("exporté");
    expect(requetesAuJeu()).toEqual(["conversation 11", "conversation 12", "lecture"]);
    expect(lignesChasse()).toBe(4);
  });

  test("messagerie ouverte sur un autre dossier (ancre) ou avec des paramètres : la boîte de réception est lue", async () => {
    for (const chemin of ["/messagerie.php#Envoi", "/messagerie.php?defaut=Ecrire"]) {
      preparer();
      expect(await ouvrir(chemin)).toBe("exporté");
      expect(requetesAuJeu()[0]).toBe("GET /messagerie.php");
      expect(lignesChasse()).toBe(4);
    }
  });

  test("page reçue sans liste (session finie) : un échec, pas « rien à exporter »", async () => {
    preparer();
    lire(`JEU.session = false`);
    expect(await ouvrir()).toBe("échec");
    expect(etat().raison).toBe("liste des conversations de la messagerie illisible");
    expect(exportFait()).toBe(0);
    expect(lire<string[]>(`NOTES`).at(-1)).toBe(
      "erreur : export automatique des chasses non mené au bout",
    );
  });
});

describe("conversations non lues : le joueur retrouve sa messagerie comme il l'a laissée", () => {
  test("celles qui n'étaient pas lues le redeviennent, par la requête « lecture » du jeu, elles seules", async () => {
    preparer();
    await ouvrir();
    expect(jeu("marquages")).toEqual([{ ids: [12], est_lu: 0 }]);
    expect(lire(`[JEU.conversations[11].nonLue, JEU.conversations[12].nonLue]`)).toEqual([
      false,
      true,
    ]);
    expect(etat().aRemettre).toEqual([]);
  });

  test("toutes déjà lues : aucune requête de marquage", async () => {
    preparer({ 11: CHASSES[11]! });
    await ouvrir();
    expect(requetesAuJeu()).toEqual(["GET /messagerie.php", "conversation 11"]);
  });

  test("le jeu refuse le marquage : noté au journal, l'export est mené au bout", async () => {
    preparer();
    lire(`JEU.marquageRefuse = true`);
    expect(await ouvrir()).toBe("exporté");
    expect(lire<string[]>(`NOTES`)).toContain(
      "alerte : 1 conversation(s) de chasse lue(s) par l'export automatique pas remise(s) « non lues »",
    );
    expect(exportFait()).toBe(lire<number>(`heure`));
  });

  test("fichier en panne après les lectures : les conversations redeviennent non lues quand même", async () => {
    preparer();
    lire(`JEU.panneFichier = (m) => m.corps && m.corps.onglet`);
    expect(await ouvrir()).toBe("échec");
    expect(jeu("marquages")).toEqual([{ ids: [12], est_lu: 0 }]);
    expect(lire(`JEU.conversations[12].nonLue`)).toBe(true);
  });

  test("page quittée pendant la lecture : à la page suivante, une requête les remet non lues, une seule fois ; l'export reprend une heure plus tard", async () => {
    preparer({ ...CHASSES, 11: { ...CHASSES[11]!, nonLue: true } });
    lire(`JEU.enAttente = 12`);
    // jamais finie : la page est quittée pendant la lecture de la conversation 12
    ouvrir();
    await new Promise((r) => setTimeout(r, 20));
    expect(requetesAuJeu()).toEqual(["GET /messagerie.php", "conversation 11", "conversation 12"]);
    expect(etat().aRemettre).toEqual([11, 12]);
    expect(lire(`JEU.conversations[11].nonLue`)).toBe(false);
    // page suivante, une minute plus tard : pas de nouvel essai, mais les non lues le redeviennent
    lire(`JEU.enAttente = null; JEU.requetes = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 08:01")).toBe("attente");
    expect(requetesAuJeu()).toEqual(["lecture"]);
    expect(jeu("marquages")).toEqual([{ ids: [11, 12], est_lu: 0 }]);
    expect(lire(`JEU.conversations[11].nonLue`)).toBe(true);
    // et pas une seconde fois
    expect(await ouvrir("/Reine.php", "2026-11-12 08:02")).toBe("attente");
    expect(requetesAuJeu()).toEqual(["lecture"]);
    // une heure après l'essai interrompu : l'export est mené au bout
    lire(`JEU.requetes = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    expect(lire(`[JEU.conversations[11].nonLue, JEU.conversations[12].nonLue]`)).toEqual([
      true,
      true,
    ]);
  });

  test("page quittée, puis joueur retiré de la ligne « Chasseurs » : les conversations redeviennent non lues quand même", async () => {
    preparer();
    lire(`JEU.enAttente = 12`);
    ouvrir();
    await new Promise((r) => setTimeout(r, 20));
    lire(`JEU.enAttente = null`);
    garderChasseurs(["Grim"]);
    expect(await ouvrir("/Reine.php", "2026-11-12 08:01")).toBe("inactif");
    expect(jeu("marquages")).toEqual([{ ids: [12], est_lu: 0 }]);
  });
});

describe("échecs : nouvel essai à une page ouverte plus tard, jamais à chaque page", () => {
  test("fichier sans réponse : rien de noté, un essai par heure, trois par jour, de nouveau le lendemain", async () => {
    preparer();
    lire(`JEU.panneFichier = () => true`);
    expect(await ouvrir()).toBe("échec");
    expect(etat().raison).toBe("le script du Google Sheet ne répond pas");
    expect(exportFait()).toBe(0);
    expect(toasts()).toEqual([]);
    // 59 minutes plus tard : pas de nouvel essai, aucune requête
    lire(`JEU.requetes = []; FORUM.appels = []; JEU.fichier = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 08:59")).toBe("attente");
    expect([requetesAuJeu(), lire(`FORUM.appels`), jeu("fichier")]).toEqual([[], [], []]);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("échec");
    expect(await ouvrir("/Reine.php", "2026-11-12 10:00")).toBe("échec");
    expect(etat().essais).toBe(3);
    // trois essais ce jour-là : plus rien jusqu'au lendemain
    expect(await ouvrir("/Reine.php", "2026-11-12 23:00")).toBe("attente");
    expect(await ouvrir("/Reine.php", "2026-11-13 00:05")).toBe("échec");
    // le fichier répond de nouveau
    lire(`JEU.panneFichier = null`);
    expect(await ouvrir("/Reine.php", "2026-11-13 01:05")).toBe("exporté");
    expect(lignesChasse()).toBe(4);
    expect(etat().raison).toBe("");
  });

  test("rendez-vous suivant : les essais repartent de zéro, sans attendre une heure", async () => {
    preparer();
    lire(`JEU.panneFichier = () => true`);
    // dimanche : trois essais en échec pour le rendez-vous du mercredi
    for (const h of ["19:00", "20:00", "21:30"])
      expect(await ouvrir("/Reine.php", `2026-11-15 ${h}`)).toBe("échec");
    expect(await ouvrir("/Reine.php", "2026-11-15 21:59")).toBe("attente");
    // dimanche 22h : nouveau rendez-vous, un essai tout de suite
    lire(`JEU.panneFichier = null`);
    expect(await ouvrir("/Reine.php", "2026-11-15 22:00")).toBe("exporté");
    expect(etat()).toMatchObject({ essais: 1, raison: "" });
  });

  test("conversation illisible : les autres sont exportées, l'export n'est pas noté, elle seule est relue à l'essai suivant", async () => {
    preparer();
    lire(`JEU.illisibles = [11]`);
    expect(await ouvrir()).toBe("échec");
    expect(lignesChasse()).toBe(1);
    expect(exportFait()).toBe(0);
    expect(etat().raison).toBe("1 conversation(s) de chasse illisible(s)");
    expect(toasts().map((t) => t.text)).toEqual([
      "Export automatique des chasses : 1 ligne ajoutée dans « BDD chasse ».",
    ]);
    lire(`JEU.illisibles = []; JEU.requetes = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
    expect(requetesAuJeu()).toEqual(["GET /messagerie.php", "conversation 11"]);
    expect(lignesChasse()).toBe(4);
  });

  test("par lots de 10 : une panne du fichier au 2e lot garde le 1er ; l'essai suivant ne lit que le reste", async () => {
    preparer(beaucoup(25, true));
    lire(
      `JEU.panneFichier = (m) => m.corps && m.corps.onglet && ++JEU.envois == 2; JEU.envois = 0`,
    );
    expect(await ouvrir()).toBe("échec");
    expect(lire<number>(`JEU.envois`)).toBe(2);
    // 20 conversations lues (deux lots), le 3e lot n'a pas été commencé
    expect(jeu<number[]>("lues").length).toBe(20);
    expect(lignesChasse()).toBe(10);
    // chaque lot rend ses non lues, panne ou pas
    expect(jeu<{ ids: number[] }[]>("marquages").map((m) => m.ids.length)).toEqual([10, 10]);
    lire(`JEU.panneFichier = null; JEU.lues = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
    expect(jeu<number[]>("lues")).toEqual(Array.from({ length: 15 }, (_, k) => 211 + k));
    expect(lignesChasse()).toBe(25);
    expect(toasts().map((t) => t.text)).toEqual([
      "Export automatique des chasses : 15 lignes ajoutées dans « BDD chasse ».",
    ]);
  });

  test("aucun fichier où exporter (hors de la liste des RC, sans adresse) : aucun message, un seul essai par jour", async () => {
    preparer();
    forum([
      { id: "1", titre: "Réglages de l'extension", messages: [reglage(URL_SCRIPT, "Canaille")] },
    ]);
    expect(await ouvrir()).toBe("sans fichier");
    expect(toasts()).toEqual([]);
    expect(requetesAuJeu()).toEqual([]);
    expect(etat().raison).toContain(
      "ton pseudo n'est pas dans la ligne « Joueurs autorisés à partager des RC »",
    );
    lire(`FORUM.appels = []`);
    expect(await ouvrir("/Reine.php", "2026-11-12 12:00")).toBe("attente");
    expect(lire(`FORUM.appels`)).toEqual([]);
    expect(await ouvrir("/Reine.php", "2026-11-13 08:00")).toBe("sans fichier");
  });

  test("forum illisible, sans lecture gardée : un échec comme un autre, repris une heure plus tard", async () => {
    preparer();
    lire(`FORUM.echoue = true`);
    expect(await ouvrir()).toBe("échec");
    expect(etat().raison).toContain("le forum de l'alliance n'a pas pu être lu");
    expect(etat().essais).toBe(1);
    lire(`FORUM.echoue = false`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
  });

  test("joueur sans alliance ni fichier à lui : un seul essai par jour, le forum n'est pas relu ; avec son fichier : exporté", async () => {
    preparer();
    lire(`SANS_ALLIANCE = true; FORUM.echoue = true`);
    expect(await ouvrir()).toBe("sans fichier");
    expect(etat().raison).toBe(
      "tu n'as pas d'alliance et aucune adresse de Google Sheet n'est renseignée dans Préférences → Partage de données",
    );
    expect(toasts()).toEqual([]);
    expect(await ouvrir("/Reine.php", "2026-11-12 12:00")).toBe("attente");
    lire(`GARDE.fzzz_exportSheet = ${JSON.stringify(URL_SCRIPT)}`);
    expect(await ouvrir("/Reine.php", "2026-11-13 08:00")).toBe("exporté");
    expect(lignesChasse()).toBe(4);
  });

  test("RC sans date lisible : message qui reste, avec la date lue", async () => {
    preparer({
      15: {
        titre: "Chasse réussie : vos chasseuses ont conquis 2 cm²",
        html: message(107, chasse(6), "date illisible"),
      },
    });
    expect(await ouvrir()).toBe("exporté");
    expect(toasts().map((t) => [t.icon, t.hideAfter])).toEqual([["warning", false]]);
    expect(toasts()[0]!.text).toBe(
      "Export automatique des chasses : 0 ligne ajoutée dans « BDD chasse ». 1 rapport sans date lisible, pas exporté : envoie ce message à la personne qui gère l'extension (date lue : « date illisible »).",
    );
  });
});

describe("le bouton reste : un seul export à la fois", () => {
  test("un export au bouton en cours : l'automatique attend, sans compter un essai", async () => {
    preparer();
    regler(JEUDI);
    lire(`history.replaceState(null, "", "/messagerie.php"); ExportRapports.enCours = true`);
    expect(await lire<Promise<string>>(`ExportAuto.lancer()`)).toBe("attente");
    expect(etat().essais).toBeUndefined();
    expect(requetesAuJeu()).toEqual([]);
  });

  test("pendant l'export automatique, le bouton répond qu'un export est en cours ; ensuite il marche", async () => {
    preparer();
    lire(`JEU.enAttente = 11`);
    ouvrir("/messagerie.php");
    await new Promise((r) => setTimeout(r, 20));
    expect(lire(`ExportRapports.enCours`)).toBe(true);
    await lire(`ExportRapports.exporter("chasse")`);
    expect(toasts().at(-1)!.text).toBe("Un export est déjà en cours, patiente un instant.");
    // l'export automatique fini ou la page rechargée : le bouton exporte tout de suite
    lire(`JEU.enAttente = null; ExportRapports.enCours = false; TOASTS = []`);
    await lire(`ExportRapports.exporter("chasse")`);
    expect(lignesChasse()).toBe(4);
    expect(toasts().at(-1)!.text).toBe(
      "Export des chasses : 4 lignes ajoutées dans « BDD chasse ».",
    );
    expect(exportFait()).toBe(lire<number>(`heure`));
  });
});

describe("rappel « Export des chasses à faire »", () => {
  test("pas de bandeau tant que l'export automatique s'en charge ; après un essai en échec, il revient", async () => {
    preparer();
    regler(JEUDI);
    expect(aRappeler()).toBe(false);
    lire(`JEU.panneFichier = () => true`);
    await ouvrir();
    expect(aRappeler()).toBe(true);
    // l'essai suivant réussit : plus de rappel
    lire(`JEU.panneFichier = null`);
    await ouvrir("/Reine.php", "2026-11-12 09:00");
    expect(aRappeler()).toBe(false);
  });

  test("essai en cours ou interrompu : pas de bandeau", async () => {
    preparer();
    lire(`JEU.enAttente = 11`);
    ouvrir();
    await new Promise((r) => setTimeout(r, 20));
    expect(aRappeler()).toBe(false);
  });

  test("bandeau : aucun tant que l'export automatique s'en charge ; après un essai en échec, ou hors de la ligne « Chasseurs », le bouton des Préférences, ou celui de la messagerie s'il y est", async () => {
    preparer();
    regler(JEUDI);
    const bandeau = (chemin: string) =>
      lire<string | null>(`(() => {
        history.replaceState(null, "", ${JSON.stringify(chemin)});
        document.body.innerHTML = "<div id='menu'></div><div id='centre'></div>";
        RappelExport.afficher();
        return $("#o_rappelExport").length ? $("#o_rappelExport .o_rappelExportTexte").text() : null;
      })()`);
    const ouvreLaMessagerie =
      "Export des chasses à faire : ouvre la messagerie et clique sur « Exporter mes chasses ».";
    const ouvreLesPreferences =
      "Export des chasses à faire : ouvre les Préférences (onglet « Partage de données ») et clique sur « Exporter mes chasses ».";
    expect([bandeau("/Reine.php"), bandeau("/messagerie.php")]).toEqual([null, null]);
    lire(`JEU.panneFichier = () => true`);
    expect(await ouvrir()).toBe("échec");
    // boutons de la messagerie décochés par défaut : celui des Préférences
    expect([bandeau("/Reine.php"), bandeau("/messagerie.php")]).toEqual([
      ouvreLesPreferences,
      ouvreLesPreferences,
    ]);
    lire(`localStorage.setItem("fzzz_affichage_messagerieExport", "1")`);
    expect(bandeau("/Reine.php")).toBe(ouvreLaMessagerie);
    expect(bandeau("/messagerie.php")).toBe(
      "Export des chasses à faire : clique sur « Exporter mes chasses ».",
    );
    lire(`JEU.panneFichier = null`);
    expect(await ouvrir("/Reine.php", "2026-11-12 09:00")).toBe("exporté");
    expect(bandeau("/Reine.php")).toBeNull();
    // retiré de la ligne « Chasseurs » : rien ne part tout seul, le bandeau revient au rendez-vous suivant
    garderChasseurs(["Grim"]);
    regler("2026-11-15 22:05");
    expect(bandeau("/Reine.php")).toBe(ouvreLaMessagerie);
  });

  test("hors de la ligne « Chasseurs » : le rappel au rôle Chasseur, comme avant ; rien aux autres rôles", () => {
    preparer(CHASSES, { chasseur: false });
    expect(aRappeler()).toBe(true);
    preparer(CHASSES, { chasseur: false, role: 0 });
    expect(aRappeler()).toBe(false);
  });

  test("échec d'un rendez-vous passé : le rendez-vous suivant repart sans bandeau", async () => {
    preparer();
    lire(`JEU.panneFichier = () => true`);
    await ouvrir();
    regler("2026-11-15 22:05");
    expect(aRappeler()).toBe(false);
  });
});

describe("Préférences : plus aucune mention de l'export automatique (règle du mainteneur, 14/12/2026)", () => {
  test("ni case, ni texte, ni état dans l'onglet Partage de données ; ni dans l'envoi des réglages", () => {
    const source = (f: string) => readFileSync(join(import.meta.dir, "..", "public", f), "utf8");
    for (const f of ["js/boite/Parametres.js", "js/class/EnvoiReglages.js"]) {
      expect(source(f)).not.toMatch(/ExportAuto|o_partageChasses|exportChasses/);
      expect(source(f)).not.toMatch(/(chasses|rapports)[^"`]{0,40}automatique/i);
    }
  });
});

describe("règles du s5", () => {
  const source = (f: string) => readFileSync(join(import.meta.dir, "..", "public", f), "utf8");

  test("aucune minuterie dans le module : tout part d'une page que le joueur ouvre", () => {
    expect(source("js/class/ExportAuto.js")).not.toMatch(
      /setTimeout|setInterval|requestAnimationFrame/,
    );
  });

  test("un seul appel : au démarrage de la page, après le relevé du jour", () => {
    const fichiers = readdirSync(join(import.meta.dir, "..", "public", "js"), {
      recursive: true,
    }) as string[];
    const appels = fichiers
      .filter((f) => f.endsWith(".js") && !f.startsWith("lib"))
      .map((f) => [
        f.replace(/\\/g, "/"),
        (source("js/" + f).match(/ExportAuto\.lancer\(/g) || []).length,
      ])
      .filter(([, n]) => n)
      .sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    expect(appels).toEqual([["content.js", 1]]);
    const demarrage = source("js/content.js");
    expect(demarrage.indexOf("ExportAuto.lancer()")).toBeGreaterThan(
      demarrage.indexOf("SuiviMembres.lancer()"),
    );
  });

  test("plus aucun lien avec le lanceur de chasses : ni clic noté, ni export à la fin d'un lancement", () => {
    expect(source("js/class/LanceurChasse.js")).not.toContain("ExportAuto");
    expect(source("js/class/ExportAuto.js")).not.toContain("noterChasse");
  });

  test("priorité la plus faible de toutes : chaque requête de l'export automatique au jeu et au forum est de fond", async () => {
    preparer();
    // section cachée pas encore connue : la liste des sections est lue aussi
    lire(`PartageChasses.idSection = null`);
    // forum, messagerie, conversations, non lues
    expect(await ouvrir()).toBe("exporté");
    expect(lire(`FORUM.appels.slice(0, 2)`)).toEqual(["callGetForum", "callGetForum"]);
    expect(requetesAuJeu()).toEqual([
      "GET /messagerie.php",
      "conversation 11",
      "conversation 12",
      "lecture",
    ]);
    expect(lire(`FORUM.appels.length`)).toBeGreaterThan(0);
    expect([jeu("normales"), lire(`FORUM.normaux`)]).toEqual([[], []]);
    // conversations remises « non lues » à la page suivante (page quittée en route) : de fond aussi
    preparer({ ...CHASSES, 11: { ...CHASSES[11]!, nonLue: true } });
    lire(`JEU.enAttente = 12`);
    ouvrir();
    await new Promise((r) => setTimeout(r, 20));
    lire(`JEU.enAttente = null`);
    await ouvrir("/Reine.php", "2026-11-12 08:01");
    expect(jeu("marquages").length).toBe(1);
    expect(jeu("normales")).toEqual([]);
  });

  test("le bouton « Exporter mes chasses » garde la priorité normale : tout de suite", async () => {
    preparer();
    // export noté dans les 24 h avant le rendez-vous du mercredi : rien n'est dû, seul le bouton exporte
    regler("2026-11-11 21:30");
    lire(`RappelExport.noterExport()`);
    expect(await ouvrir("/messagerie.php", JEUDI)).toBe("à jour");
    await lire(`ExportRapports.exporter("chasse")`);
    expect(lignesChasse()).toBe(4);
    expect(jeu("normales")).toEqual(["conversation 11", "conversation 12"]);
    expect(lire(`FORUM.normaux.length`)).toBeGreaterThan(0);
  });
});
