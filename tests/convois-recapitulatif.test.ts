import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Récapitulatif de la page Convois (demandes du mainteneur, 01/12/2026) :
 * - case « Je ne souhaite pas recevoir de convois », celle de « Mon profil » sur
 *   le site de suivi, lue à l'ouverture et écrite au clic (PUT /api/profil avec
 *   les autres champs du profil renvoyés tels quels) ;
 * - ligne « Total » de la colonne « Convoi à faire » : le total de « Mes convois »
 *   du site, à livrer ou, en négatif, à recevoir (02/12/2026) ;
 * - en négatif dans « Convoi à faire », ce qu'un membre doit encore me livrer
 *   (`receptions` de /api/mes, forme relevée le 02/12/2026) ;
 * - « + Ajouter tous les membres » : les membres de l'alliance lus au clic sur
 *   la page Membres du jeu, caché quand cette liste est toute suivie ;
 *   « − Retirer tous les membres », toujours là (02/12/2026).
 * Site simulé d'après ses réponses connues (tests/profil-convois.test.ts).
 * Joueurs et montants inventés.
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/ExportJoueurs.js",
    "js/class/OuafSuivi.js",
    "js/class/ProfilConvois.js",
    "js/page/Alliance.js",
    "js/page/CommerceFzzz.js",
  ],
  `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
   var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"];
   var NOW = moment("2026-12-01T09:00:00").valueOf();
   var Horloge = { serveur: () => moment(NOW), maintenant: () => NOW, clic: () => moment(NOW) };
   var PartageChasses = {};`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const attendre = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
};

const MES = {
  lignes: [
    { de: "Moi", vers: "Alpha", demande: 6000, envoye: 1000, sans_reception: false },
    { de: "Moi", vers: "Bravo", demande: 2500, envoye: 0, sans_reception: false },
    // Echo n'est pas suivi
    { de: "Moi", vers: "Echo", demande: 700, envoye: 0, sans_reception: false },
  ],
  membres: ["Alpha", "Bravo", "Charlie", "Echo", "Moi"],
  pseudo: "Moi",
};
const PROFIL = {
  pseudo: "Moi",
  etable_puceron: 10,
  champi: 22,
  ouvriere: 341578,
  champi_max: 22,
  ouvrieres_actives: false,
  sans_reception: false,
};

/**
 * Page Convois ouverte, Alpha, Bravo et Charlie suivis. `garde` : le site garde
 * la case envoyée (sinon il la laisse comme elle était).
 */
async function ouvrir({
  profil = PROFIL as object,
  code = true,
  garde = true,
  membres = { Alpha: 1, bravo: 1, Moi: 1, Echo: 1, Delta: 1 } as object,
  demande = null as number | null,
  gardeDemande = true,
  suivis = ["Alpha", "Bravo", "Charlie"],
  liste = null as object | null,
  confirme = true,
  mes = MES as object,
  reglages = {} as object,
  positions = null as object[] | null,
} = {}) {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_convoisMembres", JSON.stringify(${JSON.stringify(suivis)}));
    if (${JSON.stringify(liste)}) localStorage.setItem("fzzz_convoisMembresAlliance", JSON.stringify(${JSON.stringify(liste)}));
    window.confirmations = [];
    window.confirm = (texte) => { confirmations.push(texte); return ${confirme}; };
    localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { siteConvois: "http://convois.invalid", ...${JSON.stringify(reglages)} } }));
    window.toasts = [];
    $.toast = (t) => toasts.push(t.text);
    $(document).off(EVENEMENT_CONVOI_ENREGISTRE);
    window.requetes = [];
    window.envois = [];
    window.notes = [];
    Journal.info = (source, message) => notes.push("info " + message);
    Journal.erreur = (source, message) => notes.push("erreur " + message);
    window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0] });
    window.SITE_PROFIL = ${JSON.stringify(profil)};
    // page Avances du site, de la forme relevée le 01/12/2026 (réponse de GET
    // /api/avances comme de PUT /api/avances/demande)
    window.SITE_DEMANDE = ${JSON.stringify(demande)};
    window.envoisDemande = [];
    window.avancesSite = () => ({
      demandes: [{ pseudo: "Bravo", montant: 500 }, ...(SITE_DEMANDE == null ? [] : [{ pseudo: "Moi", montant: SITE_DEMANDE }])],
      ma_demande: SITE_DEMANDE == null ? null : { pseudo: "Moi", montant: SITE_DEMANDE },
      pseudo: "Moi",
    });
    OuafSuivi.lireCode = () => Promise.resolve(${code} ? "secret" : "");
    OuafSuivi.connecter = () => Promise.resolve();
    OuafSuivi.requete = (methode, chemin, corps) => {
      requetes.push(methode + " " + chemin);
      if (chemin == "/api/mes") return Promise.resolve(${JSON.stringify(mes)});
      if (chemin == "/api/avances") return Promise.resolve(avancesSite());
      if (chemin == "/api/avances/demande" && methode == "PUT") {
        envoisDemande.push(corps);
        if (${gardeDemande}) SITE_DEMANDE = corps.actif ? corps.montant : null;
        return Promise.resolve(avancesSite());
      }
      if (chemin == "/api/profil" && methode == "GET") return Promise.resolve({ ...SITE_PROFIL });
      if (chemin == "/api/profil" && methode == "PUT") {
        envois.push(corps);
        if (${garde}) SITE_PROFIL = { ...SITE_PROFIL, sans_reception: corps.sans_reception };
        return Promise.resolve({ ...SITE_PROFIL });
      }
      return Promise.resolve({});
    };
    window.LECTURES_MEMBRES = [];
    PartageChasses.tdcMembres = (frais) => {
      LECTURES_MEMBRES.push(frais);
      return Promise.resolve(${JSON.stringify(membres)});
    };
    document.body.innerHTML = '<div id="data"><div id="pseudo">Moi</div><div id="tag_alliance">TAG</div></div><div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
    if (${JSON.stringify(positions)}) localStorage.setItem("outiiil_carteAlliance_" + Utils.serveur + "_" + Utils.alliance, JSON.stringify({ members: ${JSON.stringify(positions)} }));
    CommerceFzzz.membresSuivis();
  })()`);
  await attendre();
}
const caseMoi = () =>
  lire<{ coche: boolean; inactive: boolean; etat: string; titre: string }>(`({
    coche: $("#o_convoisSansReceptionMoi").prop("checked"),
    inactive: $("#o_convoisSansReceptionMoi").prop("disabled"),
    etat: $(".o_convoisMoiEtat").text(),
    titre: $(".o_convoisMoiEtat").attr("title") || "",
  })`);
const cliquerCase = async () => {
  lire(
    `$("#o_convoisSansReceptionMoi").prop("checked", !$("#o_convoisSansReceptionMoi").prop("checked")).trigger("change")`,
  );
  await attendre();
};
const nombre = (n: number) => lire<string>(`numeral(${n}).format()`);
const texte = (selecteur: string) =>
  lire<string>(`$(${JSON.stringify(selecteur)}).text().replace(/\\s+/g, " ").trim()`);
const suivis = () => lire<string[]>(`JSON.parse(localStorage.getItem("fzzz_convoisMembres"))`);

describe("case « Je ne souhaite pas recevoir de convois »", () => {
  test("ouverture : la case reflète mon profil du site, une seule lecture", async () => {
    await ouvrir({ profil: { ...PROFIL, sans_reception: true } });
    expect(caseMoi()).toMatchObject({ coche: true, inactive: false, etat: "" });
    expect(lire<string[]>(`requetes.filter((r) => r.endsWith("/api/profil"))`)).toEqual([
      "GET /api/profil",
    ]);
  });

  test("cochée : le profil relu est renvoyé tel quel, seule la case change", async () => {
    await ouvrir();
    expect(caseMoi()).toMatchObject({ coche: false, inactive: false });
    await cliquerCase();
    expect(lire(`envois`)).toEqual([
      { etable_puceron: "10", champi: "22", ouvriere: "341578", sans_reception: true },
    ]);
    expect(caseMoi()).toMatchObject({
      coche: true,
      inactive: false,
      etat: "enregistré sur le site",
    });
    expect(lire(`notes`)).toEqual([
      "info « Je ne souhaite pas recevoir de convois » cochée sur le site",
    ]);
  });

  test("décochée : le site est remis à jour", async () => {
    await ouvrir({ profil: { ...PROFIL, sans_reception: true } });
    await cliquerCase();
    expect(lire(`envois.map((e) => e.sans_reception)`)).toEqual([false]);
    expect(caseMoi().coche).toBe(false);
    expect(lire(`SITE_PROFIL.sans_reception`)).toBe(false);
  });

  test("le site ne garde pas le choix : la case revient, l'erreur est dite et notée", async () => {
    await ouvrir({ garde: false });
    await cliquerCase();
    expect(caseMoi()).toMatchObject({
      coche: false,
      inactive: false,
      etat: "non enregistré : Site de suivi des convois : le site n'a pas gardé ce choix",
    });
    expect(lire(`notes`)).toEqual([
      "erreur « Je ne souhaite pas recevoir de convois » non enregistrée sur le site",
    ]);
  });

  test("déjà dans cet état sur le site (changé ailleurs entre-temps) : rien n'est écrit", async () => {
    await ouvrir();
    lire(`SITE_PROFIL.sans_reception = true`);
    await cliquerCase();
    expect(lire(`envois`)).toEqual([]);
    expect(caseMoi()).toMatchObject({ coche: true, etat: "enregistré sur le site" });
  });

  test("sans mot de passe : case inactive, profil non lu", async () => {
    await ouvrir({ code: false });
    expect(caseMoi()).toMatchObject({
      inactive: true,
      etat: "—",
      titre: "Mot de passe du site de suivi à renseigner dans Préférences → Convois",
    });
    expect(lire<string[]>(`requetes`)).toEqual([]);
  });

  test("mot de passe d'un autre joueur : case inactive, rien n'est écrit", async () => {
    await ouvrir({ profil: { ...PROFIL, pseudo: "Autre" } });
    const c = caseMoi();
    expect([c.inactive, c.etat]).toEqual([true, "?"]);
    expect(c.titre).toContain("celui de Autre sur le site");
  });
});

describe("ligne « Total » de la colonne « Convoi à faire »", () => {
  test("sans « totaux » du site : la somme de toutes ses lignes, membres du tableau ou non", async () => {
    await ouvrir();
    // Alpha 5 000 + Bravo 2 500 + Echo 700 (non suivi) ; Charlie : aucun convoi prévu
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(nombre(8200));
  });

  test("total du site (« totaux.restant ») : ce montant, quels que soient les membres du tableau", async () => {
    await ouvrir({
      mes: { ...MES, totaux: { lignes: 3, faits: 0, demande: 9200, envoye: 1000, restant: 9100 } },
    });
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(nombre(9100));
    lire(`$("#o_convoisMembres tr[data-pseudo='Bravo'] .o_convoisMembreRetirer").trigger("click")`);
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(nombre(9100));
  });

  test("site pas lu (sans mot de passe) : le même « — » que la colonne", async () => {
    await ouvrir({ code: false });
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe("—");
  });
});

describe("« + Ajouter tous les membres »", () => {
  test("membres de l'alliance lus au clic, moi et ceux déjà suivis exceptés (casse ignorée)", async () => {
    await ouvrir();
    expect(lire(`LECTURES_MEMBRES`)).toEqual([]);
    lire(`$("#o_convoisMembresTous").trigger("click")`);
    await attendre();
    expect(lire(`LECTURES_MEMBRES`)).toEqual([true]);
    expect(suivis()).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
    expect(
      lire<string[]>(
        `$("#o_convoisMembres tbody tr[data-pseudo]").map((i, tr) => $(tr).data("pseudo")).get()`,
      ),
    ).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
    // Echo suivi : son convoi rejoint le total
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(nombre(8200));
    expect(lire(`toasts`)).toEqual([]);
  });

  test("liste des membres illisible : rien n'est ajouté, l'erreur est dite", async () => {
    await ouvrir({ membres: {} });
    lire(`$("#o_convoisMembresTous").trigger("click")`);
    await attendre();
    expect(suivis()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(lire(`toasts`)).toEqual(["Membres non ajoutés : liste des membres illisible"]);
    expect(texte("#o_convoisMembresTous")).toBe("+ Ajouter tous les membres");
  });

  test("tous déjà suivis : rien ne change", async () => {
    await ouvrir({ membres: { Alpha: 1, Bravo: 1, Charlie: 1, Moi: 1 } });
    lire(`$("#o_convoisMembresTous").trigger("click")`);
    await attendre();
    expect(suivis()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(lire(`toasts`)).toEqual([]);
  });
});

describe("« + Ajouter tous les membres » caché quand tous sont suivis ; « − Retirer tous les membres » toujours là", () => {
  const affiche = (selecteur: string) =>
    lire<boolean>(
      `$(${JSON.stringify(selecteur)}).length > 0 && $(${JSON.stringify(selecteur)})[0].style.display != "none"`,
    );
  const actif = () =>
    !lire<boolean>(`$("#o_convoisMembresRetirer").hasClass("o_convoisLienInactif")`);
  const LISTE = { alliance: "TAG", membres: ["Alpha", "bravo", "Charlie", "Moi"] };

  test("jamais cliqué : les deux liens, rien n'est lu", async () => {
    await ouvrir();
    expect([
      affiche("#o_convoisMembresTous"),
      affiche("#o_convoisMembresRetirer"),
      actif(),
    ]).toEqual([true, true, true]);
    expect(lire(`LECTURES_MEMBRES`)).toEqual([]);
  });

  test("après le clic qui ajoute tout le monde : « Ajouter tous » disparaît, la liste lue est gardée", async () => {
    await ouvrir();
    lire(`$("#o_convoisMembresTous").trigger("click")`);
    await attendre();
    expect(affiche("#o_convoisMembresTous")).toBe(false);
    expect(affiche("#o_convoisMembresRetirer")).toBe(true);
    expect(lire(`JSON.parse(localStorage.getItem("fzzz_convoisMembresAlliance"))`)).toEqual({
      alliance: "TAG",
      membres: ["Alpha", "bravo", "Moi", "Echo", "Delta"],
    });
  });

  test("clic quand tous sont déjà suivis : rien d'ajouté, le lien disparaît aussi", async () => {
    await ouvrir({ membres: { Alpha: 1, Bravo: 1, Charlie: 1, Moi: 1 } });
    lire(`$("#o_convoisMembresTous").trigger("click")`);
    await attendre();
    expect(suivis()).toEqual(["Alpha", "Bravo", "Charlie"]);
    expect(affiche("#o_convoisMembresTous")).toBe(false);
  });

  test("ouverture : liste du dernier clic toute suivie (casse ignorée, moi excepté) : caché, sans requête", async () => {
    await ouvrir({ liste: LISTE });
    expect(affiche("#o_convoisMembresTous")).toBe(false);
    expect(lire(`LECTURES_MEMBRES`)).toEqual([]);
  });

  test("un membre de cette liste retiré (✕) : « Ajouter tous » revient", async () => {
    await ouvrir({ liste: LISTE });
    lire(`$("#o_convoisMembres tr[data-pseudo='Bravo'] .o_convoisMembreRetirer").trigger("click")`);
    expect(affiche("#o_convoisMembresTous")).toBe(true);
  });

  test("liste d'une autre alliance, ou membre non suivi : « Ajouter tous » reste", async () => {
    await ouvrir({ liste: { ...LISTE, alliance: "AUTRE" } });
    expect(affiche("#o_convoisMembresTous")).toBe(true);
    await ouvrir({ liste: { ...LISTE, membres: [...LISTE.membres, "Delta"] } });
    expect(affiche("#o_convoisMembresTous")).toBe(true);
  });

  test("« Retirer tous » : après confirmation, plus aucun membre suivi ; le lien reste, inactif", async () => {
    await ouvrir({ liste: LISTE });
    lire(`$("#o_convoisMembresRetirer").trigger("click")`);
    expect(lire(`confirmations`)).toEqual(["Ne plus suivre les 3 membre(s) du tableau ?"]);
    expect(suivis()).toEqual([]);
    expect(lire<number>(`$("#o_convoisMembres tbody tr[data-pseudo]").length`)).toBe(0);
    expect(lire<number>(`$("#o_convoisMembres .o_convoisMembreVide").length`)).toBe(1);
    expect([
      affiche("#o_convoisMembresTous"),
      affiche("#o_convoisMembresRetirer"),
      actif(),
    ]).toEqual([true, true, false]);
    // le total est celui du site, pas celui du tableau
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(nombre(8200));
  });

  test("« Retirer tous » refusé à la confirmation : rien ne change", async () => {
    await ouvrir({ confirme: false });
    lire(`$("#o_convoisMembresRetirer").trigger("click")`);
    expect(suivis()).toEqual(["Alpha", "Bravo", "Charlie"]);
  });

  test("aucun membre suivi à l'ouverture : « Retirer tous » affiché mais inactif, sans confirmation", async () => {
    await ouvrir({ suivis: [] });
    expect([affiche("#o_convoisMembresRetirer"), actif()]).toEqual([true, false]);
    lire(`$("#o_convoisMembresRetirer").trigger("click")`);
    expect(lire(`confirmations`)).toEqual([]);
  });
});

describe("convois à recevoir : en négatif dans « Convoi à faire »", () => {
  // joueur qui n'a rien à envoyer : le site donne « Tes convois à recevoir »
  // (forme relevée le 02/12/2026 ; joueurs et montants inventés)
  const RECOIT = {
    lignes: [],
    receptions: [
      {
        de: "Alpha",
        vers: "Moi",
        demande: 5000,
        envoye: 1200,
        sans_reception: false,
        restant: 3800,
        etat: "À recevoir",
      },
      {
        de: "Bravo",
        vers: "Moi",
        demande: 3000,
        envoye: 3000,
        sans_reception: false,
        restant: 0,
        etat: "reçu",
      },
      {
        de: "Echo",
        vers: "Moi",
        demande: 900,
        envoye: 0,
        sans_reception: false,
        restant: 900,
        etat: "À recevoir",
      },
    ],
    totaux: { lignes: 3, faits: 1, demande: 8900, envoye: 4200, restant: 4700 },
    membres: ["Alpha", "Bravo", "Charlie", "Echo", "Moi"],
    mode: "receptions",
    lecture_seule: true,
    pseudo: "Moi",
  };
  const cellule = (p: string) => texte(`#o_convoisMembres tr[data-pseudo='${p}'] td:eq(1)`);

  test("reste à recevoir de chacun en négatif, 0 quand tout est reçu, « — » sans convoi prévu", async () => {
    await ouvrir({ mes: RECOIT });
    expect(cellule("Alpha")).toBe(lire(`numeral(-3800).format()`));
    // Bravo a aussi demandé une avance : affichée comme avant
    expect(cellule("Bravo")).toBe(`0 (+${nombre(500)})`);
    expect(cellule("Charlie")).toBe("—");
    // pas un lien : rien à envoyer à Alpha
    expect(
      lire<number>(`$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisMembreMontant").length`),
    ).toBe(0);
    expect(
      lire<string>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisARecevoir").attr("title")`,
      ),
    ).toBe(`Alpha doit encore te livrer ${nombre(3800)}`);
  });

  test("Total : le total du site en négatif, Echo (hors tableau) compris", async () => {
    await ouvrir({ mes: RECOIT });
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(lire(`numeral(-4700).format()`));
  });

  test("sans « totaux » : la somme des réceptions, en négatif", async () => {
    await ouvrir({ mes: { ...RECOIT, totaux: undefined } });
    expect(texte("#o_convoisMembres .o_convoisTotalMontant")).toBe(lire(`numeral(-4700).format()`));
  });

  test("tri de la colonne : à livrer moins à recevoir, « — » en bas", async () => {
    await ouvrir({ mes: RECOIT });
    const ordre = () =>
      lire<string[]>(
        `$("#o_convoisMembres tbody tr[data-pseudo]").map((i, tr) => $(tr).data("pseudo")).get()`,
      );
    lire(`$("#o_convoisMembres th[data-tri='reste'] .o_triIcone").trigger("click")`);
    expect(ordre()).toEqual(["Alpha", "Bravo", "Charlie"]);
    // décroissant : 0 avant −3 800
    lire(`$("#o_convoisMembres th[data-tri='reste'] .o_triIcone").trigger("click")`);
    expect(ordre()).toEqual(["Bravo", "Alpha", "Charlie"]);
  });

  test("total du site : négatif quand le joueur reçoit, même sans le champ « mode »", () => {
    const total = (mes: object) => lire<number>(`OuafSuivi.totalSite(${JSON.stringify(mes)})`);
    const { mode, ...sansMode } = RECOIT;
    expect(total(sansMode)).toBe(-4700);
    expect(total({ ...sansMode, totaux: undefined })).toBe(-4700);
    expect(total({ lignes: [], receptions: [], totaux: { restant: 0 } })).toBe(0);
    expect(total({ ...MES, totaux: { restant: 9100 } })).toBe(9100);
  });

  test("joueur qui envoie : rien ne change (aucun montant négatif)", async () => {
    await ouvrir();
    expect(lire<number>(`$("#o_convoisMembres .o_convoisARecevoir").length`)).toBe(0);
    expect(cellule("Alpha")).toBe(nombre(5000));
  });
});

describe("demande d'avance", () => {
  const ligne = () =>
    lire<{ champ: string; etat: string; demander: boolean; retirer: boolean; titre: string }>(`({
      champ: $(".o_convoisDemandeMontant").val(),
      etat: $(".o_convoisDemandeEtat").text(),
      demander: $(".o_convoisDemander").prop("disabled"),
      retirer: $(".o_convoisRetirerDemande").prop("disabled"),
      titre: $(".o_convoisDemandeEtat").attr("title") || "",
    })`);
  const demander = async (montant: string) => {
    lire(
      `$(".o_convoisDemandeMontant").val(${JSON.stringify(montant)}); $(".o_convoisDemander").trigger("click")`,
    );
    await attendre();
  };

  test("ouverture : ma demande en cours, lue avec les autres demandes", async () => {
    await ouvrir({ demande: 1000 });
    expect(ligne()).toMatchObject({
      etat: `en cours : ${nombre(1000)}`,
      demander: false,
      retirer: false,
    });
    expect(ligne().champ).toBe(nombre(1000));
    expect(lire<string[]>(`requetes.filter((r) => r.includes("/api/avances"))`)).toEqual([
      "GET /api/avances",
    ]);
  });

  test("sans demande : « Retirer ma demande » inactif", async () => {
    await ouvrir();
    expect(ligne()).toMatchObject({
      etat: "aucune demande en cours",
      demander: false,
      retirer: true,
    });
  });

  test("« Demander » : la requête du site, montant écrit à la française accepté", async () => {
    await ouvrir();
    await demander("12 500");
    expect(lire(`envoisDemande`)).toEqual([{ actif: true, montant: 12500 }]);
    expect(ligne()).toMatchObject({
      etat: `demande de ${nombre(12500)} publiée sur le site`,
      retirer: false,
    });
    expect(lire(`notes`)).toContain("info demande d'avance de 12500 publiée");
  });

  test("« Retirer ma demande » : la même requête, inactive", async () => {
    await ouvrir({ demande: 1000 });
    lire(`$(".o_convoisRetirerDemande").trigger("click")`);
    await attendre();
    expect(lire(`envoisDemande`)).toEqual([{ actif: false, montant: 0 }]);
    expect(ligne()).toMatchObject({ etat: "demande retirée du site", retirer: true });
    expect(lire(`SITE_DEMANDE`)).toBe(null);
  });

  test("montant vide, nul ou pas entier : rien n'est envoyé", async () => {
    await ouvrir();
    for (const m of ["", "0", "12,5", "abc", "-3"]) {
      await demander(m);
      expect(ligne().etat).toBe("montant à indiquer (nombre entier)");
    }
    expect(lire(`envoisDemande`)).toEqual([]);
  });

  test("le site ne garde pas la demande : l'erreur est dite, l'état d'avant reste", async () => {
    await ouvrir({ gardeDemande: false });
    await demander("800");
    expect(ligne()).toMatchObject({
      etat: "non enregistrée : Site de suivi des convois : le site n'a pas gardé la demande",
      retirer: true,
      demander: false,
    });
    expect(lire(`notes`)).toContain("erreur demande d'avance non publiée");
  });

  test("les demandes des autres suivent la réponse du site", async () => {
    await ouvrir();
    lire(
      `SITE_DEMANDE = null; window.avancesSiteAvant = avancesSite; avancesSite = () => ({ ...avancesSiteAvant(), demandes: [{ pseudo: "Alpha", montant: 900 }, ...avancesSiteAvant().demandes.filter((d) => d.pseudo != "Bravo")] })`,
    );
    await demander("100");
    expect(texte("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisAvance")).toBe(
      `(+${nombre(900)})`,
    );
    expect(texte("#o_convoisMembres tr[data-pseudo='Bravo'] .o_convoisAvance")).toBe("");
  });

  test("sans mot de passe : ligne inactive, rien n'est lu", async () => {
    await ouvrir({ code: false });
    expect(ligne()).toMatchObject({ etat: "—", demander: true, retirer: true });
    expect(ligne().titre).toBe(
      "Mot de passe du site de suivi à renseigner dans Préférences → Convois",
    );
  });
});

describe("convoi de test des joueurs de la ligne « Journal » (demande du mainteneur, 08/12/2026)", () => {
  const POSITIONS = [
    { pseudo: "Alpha", x: 12, y: 10 },
    { pseudo: "HOTEL", x: 20, y: 30 },
  ];
  const premiere = () =>
    lire<{ classe: string; pseudo: string | undefined; texte: string; montant: string }>(`(() => {
      let $tr = $("#o_convoisMembres tbody tr").first();
      return { classe: $tr.attr("class") || "", pseudo: $tr.attr("data-pseudo"), texte: $tr.text().replace(/\\s+/g, " ").trim(), montant: $tr.find(".o_convoisTestMontant").attr("data-montant") };
    })()`);

  test("ligne « Convoi de test : hotel 12 500 » : en tête, orthographe du jeu, trajet connu, clic qui remplit", async () => {
    await ouvrir({
      reglages: { journal: ["moi"], convoiTest: ["hotel", "12", "500"] },
      positions: POSITIONS,
    });
    const l = premiere();
    expect(l.classe).toBe("o_convoisTest");
    // pas de data-pseudo : le tutoriel compte les membres suivis par tr[data-pseudo]
    expect(l.pseudo).toBeUndefined();
    expect(l.montant).toBe("12500");
    expect(l.texte).toStartWith(`HOTEL (test) ${nombre(12500)}`);
    expect(l.texte).not.toContain("?");
    expect(lire(`$("#o_convoisMembres tbody tr[data-pseudo]").length`)).toBe(3);
    // total du site : le convoi de test n'y est pas
    expect(texte(".o_convoisTotalMontant")).toBe(nombre(8200));
    lire(`window.REMPLIS = [];
      CommerceFzzz.remplirDestinataire = (p) => REMPLIS.push(["destinataire", p]);
      CommerceFzzz.remplirMateriaux = (m, t) => REMPLIS.push(["materiaux", m, t]);
      $(".o_convoisTestMontant").trigger("click")`);
    const remplis = lire<any[]>(`REMPLIS`);
    expect(remplis[0]).toEqual(["destinataire", "HOTEL"]);
    expect(remplis[1].slice(0, 2)).toEqual(["materiaux", 12500]);
    expect(remplis[1][2]).toBe(lire(`OuafSuivi.trajet("HOTEL")`));
    expect(remplis[1][2]).toBeGreaterThan(0);
    // un tri garde la ligne de test en tête
    lire(`$("th[data-tri='joueur'] .o_triIcone").trigger("click")`);
    expect(premiere().classe).toBe("o_convoisTest");
  });

  test("sans montant : 10 000 ; hors de la ligne « Journal », sans la ligne ou vers soi-même : rien", async () => {
    await ouvrir({ reglages: { journal: ["Moi"], convoiTest: ["Hotel"] }, positions: POSITIONS });
    expect(premiere().montant).toBe("10000");
    for (const reglages of [
      { journal: ["Autre"], convoiTest: ["Hotel", "10000"] },
      { journal: ["Moi"] },
      { journal: ["Moi"], convoiTest: ["moi", "10000"] },
      { journal: ["Moi"], convoiTest: ["10000"] },
    ]) {
      await ouvrir({ reglages, positions: POSITIONS });
      expect(lire(`$("#o_convoisMembres .o_convoisTest").length`)).toBe(0);
    }
  });
});
