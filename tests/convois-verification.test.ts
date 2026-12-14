import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Vérification des convois (demande du mainteneur, 02/12/2026) : l'historique
 * du site de suivi (GET /api/historique, forme relevée le 02/12/2026) est
 * rapproché des convois arrivés dans la Messagerie du jeu (« Convoi reçu de … »,
 * « Convoi livré à … », une conversation pouvant grouper plusieurs convois),
 * au clic sur « Vérifier » de la page Convois. Les conformes restent affichés,
 * les autres sont mis en avant. Joueurs, montants et heures inventés.
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/ExportRapports.js",
    "js/class/OuafSuivi.js",
    "js/class/VerifConvois.js",
    "js/page/MessagerieFzzz.js",
  ],
  `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
   var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"];
   var heure = 0;
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure) };
   var CommerceFzzz = { calerSurCadreConvoi: () => {} };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const fenetre = page.window as any;
const ms = (quand: string) =>
  lire<number>(`moment(${JSON.stringify(quand)}, "YYYY-MM-DD HH:mm:ss").valueOf()`);
// mercredi 02/12/2026, 12h00
const MAINTENANT = "2026-12-02 12:00:00";

type Ligne = {
  action: string;
  de: string;
  vers: string;
  montant: number;
  quand: string;
  detail?: string;
};
const site = (l: Ligne) => ({
  quand: lire<string>(`moment(${JSON.stringify(l.quand)}, "YYYY-MM-DD HH:mm:ss").toISOString()`),
  action: l.action,
  pseudo: l.de,
  de: l.de,
  vers: l.vers,
  montant: l.montant + 0.0,
  detail: l.detail || "",
  stamp: "",
  sens: l.de == "Moi" ? "envoye" : "recu",
});

const HISTORIQUE: Ligne[] = [
  { action: "convoi", de: "Moi", vers: "Alpha", montant: 1000, quand: "2026-12-01 10:00:05" },
  // convoi prévu + avance notés ensemble par l'extension : un seul convoi dans le jeu
  { action: "convoi", de: "Moi", vers: "Alpha", montant: 2000, quand: "2026-12-01 14:00:00" },
  { action: "avance", de: "Moi", vers: "Alpha", montant: 500, quand: "2026-12-01 14:00:01" },
  // noté par Bravo après l'arrivée
  { action: "convoi", de: "Bravo", vers: "Moi", montant: 3000, quand: "2026-12-02 09:00:00" },
  // annulé sur le site, arrivé quand même
  { action: "avance", de: "Charlie", vers: "Moi", montant: 4000, quand: "2026-11-30 10:00:00" },
  {
    action: "avance_annule",
    de: "Charlie",
    vers: "Moi",
    montant: 4000,
    quand: "2026-11-30 10:05:00",
  },
  // un de moins dans le jeu
  { action: "convoi", de: "Moi", vers: "Delta", montant: 5000, quand: "2026-12-01 08:00:00" },
  // en route (40 min de trajet vers Alpha d'après les deux convois précédents)
  { action: "convoi", de: "Moi", vers: "Alpha", montant: 6000, quand: "2026-12-02 11:50:00" },
  // jamais arrivé
  { action: "convoi", de: "Moi", vers: "Alpha", montant: 7000, quand: "2026-12-01 20:00:00" },
  // avant la période : pas vérifié
  { action: "convoi", de: "Moi", vers: "Alpha", montant: 9000, quand: "2026-11-20 10:00:00" },
  // entre deux autres joueurs : pas le mien
  { action: "convoi", de: "Echo", vers: "Foxtrot", montant: 1000, quand: "2026-12-01 10:00:00" },
];

const recu = (id: number, quand: string, de: string, n: number, m: number) =>
  `<tr id="message_${id}"><td class="expe message_affiche"><span>${quand}</span></td><td class="message message_affiche"><div class="contenuJoueur"><a href="Membre.php?Pseudo=${de}">${de}</a> vient de vous livrer ${n.toLocaleString("fr-FR").replace(/ /g, " ")} <img alt="nourriture" class="icone_messagerie"> et ${m.toLocaleString("fr-FR").replace(/ /g, " ")} <img alt="matériaux" class="icone_messagerie">.</div></td></tr>`;
const livre = (id: number, quand: string, vers: string, n: number, m: number) =>
  `<tr id="message_${id}"><td class="expe message_affiche"><span>${quand}</span></td><td class="message message_affiche"><div class="contenuJoueur">Votre livraison de ${n.toLocaleString("fr-FR").replace(/ /g, " ")} <img alt="nourriture" class="icone_messagerie"> et ${m.toLocaleString("fr-FR").replace(/ /g, " ")} <img alt="matériaux" class="icone_messagerie"> est arrivée chez ${vers}. Vos ouvrières sont de retour.</div></td></tr>`;

type Conversation = { titre: string; heure: string; html: string; nonLue?: boolean };
const MESSAGERIE: Record<number, Conversation> = {
  101: {
    titre: 'Convoi livré à Alpha : 3 500 <img alt="nourriture">',
    heure: "hier 14h40",
    html:
      livre(1011, "01/12/26 à 10h40", "Alpha", 1000, 0) +
      livre(1012, "01/12/26 à 14h40", "Alpha", 2500, 0),
  },
  102: {
    titre: 'Convoi reçu de Bravo : 3 800 <img alt="matériaux">',
    heure: "08h50",
    html:
      recu(1021, "01/12/26 à 18h00", "Bravo", 0, 800) +
      recu(1022, "02/12/26 à 08h50", "Bravo", 0, 3000),
    nonLue: true,
  },
  103: {
    titre: 'Convoi reçu de Charlie : 4 000 <img alt="matériaux">',
    heure: "lundi 10h30",
    html: recu(1031, "30/11/26 à 10h30", "Charlie", 0, 4000),
  },
  104: {
    titre: 'Convoi livré à Delta : 4 999 <img alt="nourriture">',
    heure: "hier 08h30",
    html: livre(1041, "01/12/26 à 08h30", "Delta", 4999, 0),
  },
  // trop ancienne : pas ouverte
  105: {
    titre: 'Convoi reçu de Alpha : 100 <img alt="matériaux">',
    heure: "20 novembre 10h00",
    html: recu(1051, "20/11/26 à 10h00", "Alpha", 0, 100),
  },
};

/** Jeu et site simulés ; demander une conversation la marque lue, comme le jeu. */
function preparer({
  historique = HISTORIQUE,
  messagerie = MESSAGERIE,
  code = true,
  pseudoSite = "Moi",
  session = true,
}: {
  historique?: Ligne[];
  messagerie?: Record<number, Conversation>;
  code?: boolean;
  pseudoSite?: string;
  session?: boolean;
} = {}) {
  fenetre.__historique = { lignes: historique.map(site), pseudo: pseudoSite };
  fenetre.__messagerie = JSON.parse(JSON.stringify(messagerie));
  lire(`(() => {
    localStorage.clear();
    heure = moment(${JSON.stringify(MAINTENANT)}, "YYYY-MM-DD HH:mm:ss").valueOf();
    window.monProfil = new Joueur({ pseudo: "Moi" });
    window.NOTES = [];
    Journal.noter = (niveau, source, message) => NOTES.push(niveau + " " + message);
    Journal.info = (source, message) => NOTES.push("info " + message);
    Journal.erreur = (source, message) => NOTES.push("erreur " + message);
    window.JEU = { conversations: __messagerie, lues: [], marquages: [], requetes: [], session: ${session} };
    window.SITE = { requetes: [] };
    OuafSuivi.site = () => ({ origine: "http://convois.invalid", hote: "convois.invalid" });
    OuafSuivi.lireCode = () => Promise.resolve(${code} ? "secret" : "");
    OuafSuivi.connecter = () => (${code} ? Promise.resolve({ connecte: true }) : Promise.reject(Object.assign(new Error("aucun mot de passe enregistré"), { name: "code" })));
    OuafSuivi.requete = (methode, chemin, corps, delai) => {
      SITE.requetes.push(methode + " " + chemin);
      return Promise.resolve(JSON.parse(JSON.stringify(__historique)));
    };
    OuafSuivi.convoisJeu = () => [];
    OuafSuivi.trajet = () => null;
    const liste = () =>
      '<div id="liste_conversations"><table>' +
      Object.entries(JEU.conversations).map(([id, c]) =>
        '<tr id="conversation_' + id + '" class="en_tete_message" data-type="Commerce"><td class="td_participants"><a>Fourmizzz</a></td><td class="td_objet"><span class="message_affiche" style="float:right">' + c.heure + '</span> <a class="intitule_message">' + c.titre + "</a>" + (c.nonLue ? '<span class="nbr_mess_non_lus_conv">1</span>' : "") + "</td></tr>").join("") +
      '<tr id="conversation_106" class="en_tete_message" data-type="Chasses"><td class="td_participants"><a>Fourmizzz</a></td><td class="td_objet"><span>09h00</span> <a class="intitule_message">Chasse réussie : 1 000 cm²</a></td></tr>' +
      "</table></div>";
    const poster = (d) => {
      if (d.traitement == "lecture") {
        JEU.marquages.push({ ids: d.id_conversations.slice(), est_lu: d.est_lu });
        return Promise.resolve("<div class='action_valide'></div>");
      }
      JEU.requetes.push("conversation " + d.conversation);
      JEU.lues.push(d.conversation);
      JEU.conversations[d.conversation].nonLue = false;
      return Promise.resolve(JEU.conversations[d.conversation].html);
    };
    $.post = (url, d) => poster(d);
    $.ajax = (o) => {
      if (String(o.type).toLowerCase() == "post") return poster(o.data);
      JEU.requetes.push("GET " + o.url.replace(location.origin, ""));
      return Promise.resolve(JEU.session ? "<html><body><div id='centre'>" + liste() + "</div></body></html>" : "<html><body><form id='loginForm'></form></body></html>");
    };
  })()`);
}
const verifier = () => lire<Promise<any>>(`VerifConvois.verifier()`);
const etats = (r: any) => r.lignes.map((l: any) => `${l.etat} ${l.joueur} ${l.montant}`);

describe("historique du site", () => {
  test("mes déclarations seulement ; une annulation retire la dernière de même montant", () => {
    preparer();
    const h = lire<any>(`VerifConvois.historique(__historique.lignes, "moi")`);
    expect(h.declarations.map((d: any) => `${d.action} ${d.de}>${d.vers} ${d.montant}`)).toEqual([
      "convoi Moi>Alpha 9000",
      "convoi Moi>Delta 5000",
      "convoi Moi>Alpha 1000",
      "convoi Moi>Alpha 2000",
      "avance Moi>Alpha 500",
      "convoi Moi>Alpha 7000",
      "convoi Bravo>Moi 3000",
      "convoi Moi>Alpha 6000",
    ]);
    expect(h.annulees.map((d: any) => `${d.de}>${d.vers} ${d.montant}`)).toEqual([
      "Charlie>Moi 4000",
    ]);
  });

  test("« Annuler l'envoi » remet la ligne à 0 : les derniers envois dont la somme fait le montant", () => {
    preparer();
    const h = lire<any>(
      `VerifConvois.historique(${JSON.stringify(
        [
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 10:00:00",
          },
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 2000,
            quand: "2026-12-01 11:00:00",
          },
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 4000,
            quand: "2026-12-01 12:00:00",
          },
          {
            action: "convoi_annule",
            de: "Moi",
            vers: "Alpha",
            montant: 6000,
            quand: "2026-12-01 12:10:00",
            detail: "Annulé : 6000 → 0",
          },
          // fusion des avances de l'ancien site : pas une annulation
          {
            action: "avance_annule",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 12:20:00",
            detail: "Remplacée par 5000",
          },
          // rien à annuler de ce montant
          {
            action: "avance_annule",
            de: "Moi",
            vers: "Bravo",
            montant: 300,
            quand: "2026-12-01 12:30:00",
          },
        ].map(site),
      )}, "Moi")`,
    );
    expect(h.declarations.map((d: any) => d.montant)).toEqual([1000]);
    expect(h.annulees.map((d: any) => d.montant).sort()).toEqual([2000, 4000]);
    expect(h.nonRapprochees).toBe(1);
  });
});

describe("montants", () => {
  test("titre de la liste (icônes) et message lu (« de nourriture »)", () => {
    expect(
      lire(
        `VerifConvois.quantites("Convoi livré à X : 1 100 [nourriture] et 100 000 [matériaux]")`,
      ),
    ).toEqual({
      nourriture: 1100,
      materiaux: 100000,
    });
    expect(
      lire(
        `VerifConvois.quantites("Joueur12 vient de vous livrer 0 de nourriture et 10 898 398 de matériaux.")`,
      ),
    ).toEqual({ nourriture: 0, materiaux: 10898398 });
    expect(lire(`VerifConvois.quantites("Convoi reçu de X")`)).toBe(null);
  });
});

describe("rapprochement", () => {
  const rapprocher = (decl: Ligne[], messages: object[], options = "") =>
    lire<any[]>(`(() => {
      const h = VerifConvois.historique(${JSON.stringify(decl.map(site))}, "Moi");
      const t = (q) => moment(q, "YYYY-MM-DD HH:mm").valueOf();
      return VerifConvois.rapprocher({
        declarations: h.declarations, annulees: h.annulees,
        messages: ${JSON.stringify(messages)}.map((m) => ({ ...m, t: t(m.t) })),
        moi: "Moi", maintenant: heure, debut: heure - 7 * 86400000 ${options},
      });
    })()`).map((l) => `${l.gravite} ${l.etat} ${l.type} ${l.joueur} ${l.montant}`);

  test("même montant arrivé ensuite, et deux convois identiques ne sont pas un doublon", () => {
    preparer();
    expect(
      rapprocher(
        [
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 10:00:00",
          },
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 10:05:00",
          },
        ],
        [
          { de: "Moi", vers: "alpha", montant: 1000, t: "2026-12-01 10:40" },
          { de: "Moi", vers: "alpha", montant: 1000, t: "2026-12-01 10:45" },
        ],
      ),
    ).toEqual(["ok recu Convoi alpha 1000", "ok recu Convoi alpha 1000"]);
  });

  test("le second identique manque : une seule ligne en anomalie, en tête", () => {
    preparer();
    expect(
      rapprocher(
        [
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 10:00:00",
          },
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-01 10:05:00",
          },
        ],
        [{ de: "Moi", vers: "Alpha", montant: 1000, t: "2026-12-01 10:40" }],
      ),
    ).toEqual(["anomalie absent Convoi Alpha 1000", "ok recu Convoi Alpha 1000"]);
  });

  test("sans trajet connu : pas encore de message dans les 24 h, absent au-delà", () => {
    preparer();
    expect(
      rapprocher(
        [
          {
            action: "avance",
            de: "Bravo",
            vers: "Moi",
            montant: 300,
            quand: "2026-12-02 10:00:00",
          },
          {
            action: "avance",
            de: "Bravo",
            vers: "Moi",
            montant: 400,
            quand: "2026-11-30 10:00:00",
          },
        ],
        [],
      ),
    ).toEqual(["anomalie absent Avance Bravo 400", "attention inconnu Avance Bravo 300"]);
  });

  test("en route : d'après le temps de trajet, ou mon convoi en cours sur la page Convois", () => {
    preparer();
    expect(
      rapprocher(
        [
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-12-02 11:00:00",
          },
          {
            action: "convoi",
            de: "Moi",
            vers: "Bravo",
            montant: 2000,
            quand: "2026-12-02 06:00:00",
          },
          { action: "avance", de: "Moi", vers: "Bravo", montant: 50, quand: "2026-12-02 06:00:01" },
        ],
        [],
        `, trajet: (p) => (p == "Alpha" ? 3600000 : null),
          enCours: [{ vers: "bravo", montant: 2050, arrivee: heure + 600000 }]`,
      ),
    ).toEqual(["route route Convoi + avance Bravo 2050", "route route Convoi Alpha 1000"]);
  });

  test("convoi reçu : pas de temps de trajet à ma VA, c'est celle de l'expéditeur qui compte", () => {
    // trajet() donne le temps à MA Vitesse d'attaque : il ne vaut que pour mes envois
    preparer();
    const vus: string[] = [];
    expect(
      rapprocher(
        [
          {
            action: "convoi",
            de: "Bravo",
            vers: "Moi",
            montant: 700,
            quand: "2026-12-02 06:00:00",
          },
        ],
        [],
        `, trajet: (p) => (window.__vus = (window.__vus || []).concat(p), 60000)`,
      ),
    ).toEqual(["attention inconnu Convoi Bravo 700"]);
    vus.push(...(page.lire<string[] | undefined>("window.__vus") || []));
    expect(vus).toEqual([]);
  });

  test("déclaration des 24 h d'avant la période dont le message a disparu : elle ne prend pas celui d'une suivante", () => {
    // le jeu supprime les conversations lues au bout de 7 jours : le message de l'avance du 24/11
    // n'est plus dans la Messagerie (cas du 04/12/2026, chiffres inventés)
    preparer();
    const avance = (quand: string) => ({
      action: "avance",
      de: "Bravo",
      vers: "Moi",
      montant: 5000,
      quand,
    });
    expect(
      rapprocher(
        [
          avance("2026-11-24 18:00:00"),
          avance("2026-11-25 13:00:00"),
          avance("2026-11-25 18:00:00"),
        ],
        [
          { de: "Bravo", vers: "Moi", montant: 5000, t: "2026-11-25 13:40" },
          { de: "Bravo", vers: "Moi", montant: 5000, t: "2026-11-25 18:40" },
        ],
      ),
    ).toEqual(["ok recu Avance Bravo 5000", "ok recu Avance Bravo 5000"]);
    // celle d'avant la période garde le message de la période qui reste
    expect(
      rapprocher(
        [avance("2026-11-25 11:50:00"), avance("2026-11-25 12:05:00")],
        [
          { de: "Bravo", vers: "Moi", montant: 5000, t: "2026-11-25 12:30" },
          { de: "Bravo", vers: "Moi", montant: 5000, t: "2026-11-25 12:45" },
        ],
      ),
    ).toEqual(["ok recu Avance Bravo 5000", "ok recu Avance Bravo 5000"]);
  });

  test("message arrivé sans déclaration, et déclaration hors période ignorée", () => {
    preparer();
    expect(
      rapprocher(
        [
          {
            action: "convoi",
            de: "Moi",
            vers: "Alpha",
            montant: 1000,
            quand: "2026-11-20 10:00:00",
          },
        ],
        [
          { de: "Charlie", vers: "Moi", montant: 700, t: "2026-12-01 09:00" },
          { de: "Moi", vers: "Alpha", montant: 1000, t: "2026-11-20 10:40" },
        ],
      ),
    ).toEqual(["anomalie sans  Charlie 700"]);
  });
});

describe("vérification au clic", () => {
  test("historique et Messagerie rapprochés, anomalies en tête, conformes gardés", async () => {
    preparer();
    const r = await verifier();
    expect(etats(r)).toEqual([
      "absent Alpha 7000",
      "sans Bravo 800",
      "different Delta 5000",
      "annule Charlie 4000",
      "route Alpha 6000",
      "apres Bravo 3000",
      "recu Alpha 2500",
      "recu Alpha 1000",
    ]);
    expect(r.lignes.find((l: any) => l.etat == "recu" && l.montant == 2500).type).toBe(
      "Convoi + avance",
    );
    expect(r.lignes.find((l: any) => l.etat == "different").recu).toBe(4999);
    // en route : 39 min 55 s et 40 min de trajet observées vers Alpha (médiane)
    expect(r.lignes.find((l: any) => l.etat == "route").attendue).toBe(
      ms("2026-12-02 12:29:57") + 500,
    );
    expect(lire(`SITE.requetes`)).toEqual(["GET /api/historique"]);
    // la conversation trop ancienne et la chasse ne sont pas ouvertes
    expect(lire(`JEU.lues`)).toEqual([101, 102, 103, 104]);
    // ouverte par la vérification : de nouveau « non lue »
    expect(lire(`JEU.marquages`)).toEqual([{ ids: [102], est_lu: 0 }]);
    expect(r).toMatchObject({ lues: 4, gardees: 0, incompletes: 0, illisibles: 0, echecs: 0 });
  });

  test("second clic : conversations inchangées reprises de la mémoire, une changée relue", async () => {
    preparer();
    await verifier();
    lire(`JEU.lues = []; JEU.marquages = [];`);
    let r = await verifier();
    expect(lire(`JEU.lues`)).toEqual([]);
    expect(r).toMatchObject({ lues: 0, gardees: 4 });
    expect(r.lignes.length).toBe(8);
    // un convoi de plus dans la conversation de Delta : titre et heure changent
    lire(`(() => {
      const c = JEU.conversations[104];
      c.titre = 'Convoi livré à Delta : 5 999 <img alt="nourriture">';
      c.heure = "11h55";
      c.html += ${JSON.stringify(livre(1042, "02/12/26 à 11h55", "Delta", 1000, 0))};
    })()`);
    r = await verifier();
    expect(lire(`JEU.lues`)).toEqual([104]);
    expect(etats(r)).toContain("sans Delta 1000");
  });

  test("conversation lue en partie (total du titre différent) : signalée et relue au clic suivant", async () => {
    const m = JSON.parse(JSON.stringify(MESSAGERIE));
    m[103].titre = 'Convoi reçu de Charlie : 8 000 <img alt="matériaux">';
    preparer({ messagerie: m });
    const r = await verifier();
    expect(r.incompletes).toBe(1);
    lire(`JEU.lues = []`);
    await verifier();
    expect(lire(`JEU.lues`)).toEqual([103]);
  });

  test("mot de passe enregistré pour un autre joueur : refusé, rien n'est lu dans le jeu", async () => {
    preparer({ pseudoSite: "Bravo" });
    const e = await verifier().then(
      () => null,
      (e: any) => e,
    );
    expect([e.name, e.message]).toEqual([
      "identite",
      "le mot de passe enregistré est celui de Bravo",
    ]);
    expect(lire(`JEU.requetes`)).toEqual([]);
  });

  test("page de connexion à la place de la Messagerie : échec, pas « aucun convoi »", async () => {
    preparer({ session: false });
    const e = await verifier().then(
      () => null,
      (e: any) => e,
    );
    expect(e.message).toBe("liste des conversations de la Messagerie illisible");
  });
});

describe("bloc de la page Convois", () => {
  const ouvrir = (avecRecap = true) =>
    lire(`(() => {
      document.body.innerHTML = '<div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p>' +
        (${avecRecap} ? '<div id="o_convoisMembres"></div>' : '') + '<form><table></table></form></div>';
      VerifConvois.installer();
    })()`);
  const attendre = async () => {
    for (let i = 0; i < 30; i++) await new Promise((r) => setTimeout(r, 5));
  };

  test("sous le Récapitulatif, rien n'est lu avant le clic", async () => {
    preparer();
    ouvrir();
    await attendre();
    expect(lire(`$("#o_convoisMembres").next().attr("id")`)).toBe("o_verifConvois");
    expect(lire(`$("#o_verifLancer").prop("disabled")`)).toBe(false);
    expect(lire(`[SITE.requetes.length, JEU.requetes.length]`)).toEqual([0, 0]);
  });

  test("sans Récapitulatif : après les convois en cours", async () => {
    preparer();
    ouvrir(false);
    expect(lire(`$("#centre").children().last().attr("id")`)).toBe("o_verifConvois");
  });

  test("clic : tableau, non conformes en tête et mis en avant, conformes affichés", async () => {
    preparer();
    ouvrir();
    lire(`$("#o_verifLancer").trigger("click")`);
    await attendre();
    const lignes = lire<string[]>(
      `$("#o_verifConvois tbody tr").get().map((tr) => tr.className + " | " + $(tr).find("td").first().text())`,
    );
    expect(lignes.length).toBe(8);
    expect(lignes[0]).toBe("o_verif_anomalie | ❌ Aucun message dans la Messagerie");
    expect(lignes.filter((l) => l.startsWith("o_verif_anomalie")).length).toBe(4);
    expect(lignes.at(-1)).toBe("o_verif_ok | ✅ Livré");
    expect(lire(`$(".o_verifBilan").text()`)).toBe(
      "Du 25/11 au 02/12 : 4 à vérifier · 1 en route · 3 conforme(s).",
    );
    expect(lire(`NOTES`)).toEqual([
      "info 7 déclaration(s), 6 convoi(s) arrivé(s) ; 4 conversation(s) lue(s), 0 en mémoire ; 4 à vérifier, 0 sans trajet connu, 1 en route",
    ]);
  });

  test("sans mot de passe : bouton inactif et raison dite", async () => {
    preparer({ code: false });
    ouvrir();
    await attendre();
    expect(lire(`$("#o_verifLancer").prop("disabled")`)).toBe(true);
    expect(lire(`$(".o_verifEtat").text()`)).toBe(
      "Mot de passe du site de suivi à renseigner dans Préférences → Convois.",
    );
  });
});
