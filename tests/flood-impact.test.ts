import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Lanceur de Flood : TdC de moi et de la cible à l'impact d'un flood lancé
 * maintenant, d'après les floods et chasses partagés, mes attaques en cours
 * (liste du jeu) et mes chasses (Ressources.php). Joueurs inventés.
 */
const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/lib/moment-duration-format.js",
    "js/lib/globalize_0.1.1.js",
    "js/lib/globalize-locale-fr.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/UnitesGardees.js",
    "js/page/PartageChasses.js",
    "js/page/Attaquer.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, TOAST_WARNING = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"], NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines"];
   var heure = moment("2026-11-09 10:00:20", "YYYY-MM-DD HH:mm:ss").valueOf();
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure), clic: () => moment(heure), latence: 0 };
   var AttaqueLancee = { zoneLieu: () => "Terrain" };
   var PageRessource = {
     lireChasses: () => ["chasses lues"],
     grouperChasses: (c) => c,
     aPartager: () => [{ impact: moment("2026-11-09 10:50", "YYYY-MM-DD HH:mm"), terrain: 700 }],
   };`,
);

// partages du forum : une chasse et un flood de moi déjà partagés (remplacés
// par la page), un flood d'Alpha sur la cible, un flood de Beta sur moi
const PARTAGES = {
  chasses: { moi: [{ date: "2026-11-09 10:30", terrain: 1000 }] },
  floods: [
    {
      date: "2026-11-09 10:40",
      cible: "Cible",
      unites: 5000,
      terrain: 5000,
      tdcCible: 100000,
      id: 7,
      lanceur: "Alpha",
    },
    {
      date: "2026-11-09 11:30",
      cible: "Moi",
      unites: 2000,
      terrain: 2000,
      tdcCible: 60000,
      id: 8,
      lanceur: "Beta",
    },
    {
      date: "2026-11-09 10:35",
      cible: "Cible",
      unites: 999,
      terrain: 999,
      tdcCible: 100000,
      id: 3,
      lanceur: "Moi",
    },
  ],
};
const CONNUS = { Moi: 60000, Cible: 100000 };
const simuler = (partages: object, depuis = "null") =>
  `PartageChasses.simuler(${JSON.stringify(partages)}, ${JSON.stringify(CONNUS)}, ${depuis})`;

describe("TdC à l'impact : calcul", () => {
  test("TdC de départ + variations arrivées à la minute d'impact ou avant", () => {
    const impact = (cle: string) =>
      page.lire(
        `PageAttaquer.tdcImpact(${simuler({ ...PARTAGES, floods: PARTAGES.floods.slice(0, 2) })}, "Moi", "Cible", "${cle}")`,
      );
    expect(impact("2026-11-09 10:20")).toEqual({
      moi: { tdc: 60000, ecart: 0 },
      cible: { tdc: 100000, ecart: 0 },
    });
    // la chasse de 10h30 et le flood d'Alpha de 10h40 (minute égale comptée)
    expect(impact("2026-11-09 10:40")).toEqual({
      moi: { tdc: 61000, ecart: 1000 },
      cible: { tdc: 95000, ecart: -5000 },
    });
    // le flood de Beta sur moi à 11h30 : 2 000 pris
    expect(impact("2026-11-09 12:00")).toEqual({
      moi: { tdc: 59000, ecart: -1000 },
      cible: { tdc: 95000, ecart: -5000 },
    });
  });

  test("relecture plus tard : les mouvements arrivés depuis l'ouverture restent comptés", () => {
    const apres = (depuis: string) =>
      page.lire(`(() => {
        heure = moment("2026-11-09 10:50", "YYYY-MM-DD HH:mm").valueOf();
        let r = PageAttaquer.tdcImpact(${simuler({ ...PARTAGES, floods: PARTAGES.floods.slice(0, 2) }, depuis)}, "Moi", "Cible", "2026-11-09 11:00");
        heure = moment("2026-11-09 10:00:20", "YYYY-MM-DD HH:mm:ss").valueOf();
        return r;
      })()`);
    // TdC de la page lus à 10h00 : la chasse de 10h30 et le flood de 10h40 sont rejoués
    expect(apres(`moment("2026-11-09 10:00", "YYYY-MM-DD HH:mm")`)).toEqual({
      moi: { tdc: 61000, ecart: 1000 },
      cible: { tdc: 95000, ecart: -5000 },
    });
    // sans heure de lecture, ils seraient perdus
    expect(apres("null")).toEqual({
      moi: { tdc: 60000, ecart: 0 },
      cible: { tdc: 100000, ecart: 0 },
    });
  });

  test("mes floods : ceux de la liste du jeu ; mes chasses : celles de Ressources.php si lues", () => {
    const d = page.lire<{
      chasses: Record<string, object[]>;
      floods: { id: number; lanceur: string }[];
    }>(
      `PartageChasses.avecMesMouvements(${JSON.stringify(PARTAGES)}, "Moi", [{ date: "2026-11-09 10:45", cible: "Cible", terrain: 4000, id: 9 }], [{ date: "2026-11-09 10:50", terrain: 700 }])`,
    );
    expect(d.floods.map((f) => [f.id, f.lanceur])).toEqual([
      [7, "Alpha"],
      [8, "Beta"],
      [9, "Moi"],
    ]);
    expect(d.chasses.moi).toEqual([{ date: "2026-11-09 10:50", terrain: 700 }]);
    // Ressources.php illisible : les chasses partagées restent
    expect(
      page.lire(
        `PartageChasses.avecMesMouvements(${JSON.stringify(PARTAGES)}, "Moi", [], null).chasses.moi`,
      ),
    ).toEqual([{ date: "2026-11-09 10:30", terrain: 1000 }]);
  });

  test("mon attaque de la liste du jeu que la page ne sait pas décrire (lancée ailleurs) : sa ligne du forum est gardée", () => {
    const avecLesMiens = {
      ...PARTAGES,
      floods: [
        ...PARTAGES.floods,
        {
          date: "2026-11-09 10:42",
          cible: "Cible",
          unites: 900,
          terrain: 900,
          id: 11,
          lanceur: "moi",
        },
        {
          date: "2026-11-09 10:43",
          cible: "Cible",
          unites: 800,
          terrain: 800,
          id: 12,
          lanceur: "Moi",
        },
        {
          date: "2026-11-09 10:44",
          cible: "Cible",
          unites: 700,
          terrain: 700,
          id: 13,
          lanceur: "Moi",
        },
      ],
    };
    // liste du jeu : 9 (décrite par la page), 11 et 13 ; la 12 n'y est plus (annulée)
    const floods = page.lire<{ id: number; lanceur: string; terrain: number }[]>(
      `PartageChasses.avecMesMouvements(${JSON.stringify(avecLesMiens)}, "Moi", [{ date: "2026-11-09 10:45", cible: "Cible", terrain: 4000, id: 9 }, { date: "2026-11-09 10:44", cible: "Cible", terrain: 650, id: 13 }], null, [9, 11, 13]).floods`,
    );
    expect(floods.map((f) => [f.id, f.lanceur, f.terrain])).toEqual([
      [7, "Alpha", 5000],
      [8, "Beta", 2000],
      [11, "moi", 900],
      [9, "Moi", 4000],
      // décrite par la page : la ligne du forum ne fait pas doublon
      [13, "Moi", 650],
    ]);
  });
});

// lanceur ouvert sur Cible (100 000 cm²), moi à 60 000 cm², 1 h de trajet ;
// auto : option « TdC à l'impact dès l'ouverture » cochée ; tdc : TdC lus à l'ouverture
function ouvrir(auto = false, tdc = { moi: 60000, cible: 100000 }) {
  page.lire(`(() => {
    // lanceur du test précédent : sa mise à jour de chaque seconde écrirait
    // ses TdC à l'impact dans la page de ce test
    if (window.p && p._suiviImpact) clearInterval(p._suiviImpact);
    localStorage.clear();
    if (!window.AJAX_ORIGINE) window.AJAX_ORIGINE = $.ajax;
    $.ajax = AJAX_ORIGINE;
    localStorage.setItem("outiiil_parametre", JSON.stringify({ reserveFlood: 0, reserveFloodAuto: false, methodeFlood: 0, floodImpactAuto: ${auto} }));
    // case déjà recochée une fois dans ce navigateur : la valeur enregistrée vaut choix
    localStorage.setItem("fzzz_floodImpactCoche", "1");
    window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
    monProfil.getTempsParcours2 = () => 3600;
    document.body.innerHTML = '<span id="quantite_tdc">${tdc.moi}</span><table class="simulateur"></table>';
    window.p = Object.create(PageAttaquer.prototype);
    p._cible = { pseudo: "Cible", terrain: ${tdc.cible}, x: 0, y: 0, id: 5 };
    p._armee = new Armee({ unite: { "Jeune Soldate Naine": 1000000 } });
    p._armee.envoyerFlood = () => {};
    p._nbAttaque = 4;
    p._ouverture = moment(heure);
    window.preparations = 0;
    let preparer = p.preparerFlood;
    p.preparerFlood = function () { preparations++; return preparer.apply(this, arguments); };
    // mon flood en cours (liste du jeu de la page) : 4 000 cm² sur Cible à 10h45
    AttaqueLancee.extraireLignes = () => [{ cible: "Cible", id: 9 }];
    AttaqueLancee.charger = () => [{ id: 9, cible: "Cible", lieu: "Terrain de Chasse", arrivee: moment("2026-11-09 10:44:30", "YYYY-MM-DD HH:mm:ss").valueOf(), unite: { "Jeune Soldate Naine": 4000 }, terrainDepart: 100000, terrainCible: 96000, terrainConnu: 100000 }];
    AttaqueLancee.pourPartage = (a) => ({ ...a.capture });
    window.lectures = 0;
    PartageChasses.charger = () => (lectures++, Promise.resolve(${JSON.stringify(PARTAGES)}));
    $.get = () => Promise.resolve("<html></html>");
    p.formulaireFlood();
  })()`);
}
// fin des lectures en cours (TdC à l'impact, « Relire » du TdC actuel) : leurs
// promesses plutôt qu'un délai fixe, trop court quand toute la suite tourne
const attendre = async () => {
  await page.lire(`p._lectureImpact`);
  await page.lire(`p._lectureActuel`);
};
const texte = (s: string) =>
  page
    .lire<string>(`$(${JSON.stringify(s)}).text()`)
    .replace(/[\s  ]+/g, " ")
    .trim();

describe("TdC à l'impact : lanceur de flood", () => {
  test("boutons à gauche des TdC à l'impact, sous « Supprimer / Ajouter une attaque »", () => {
    ouvrir();
    expect(page.lire(`$("#o_simulationFlood tr:last").prev().hasClass("o_floodImpactLigne")`)).toBe(
      true,
    );
    expect(page.lire(`$("#o_floodActions").next().hasClass("o_floodImpactLigne")`)).toBe(true);
    expect(page.lire(`$(".o_floodBoutonsCase .o_floodBoutons #o_lanceFlood").length`)).toBe(1);
    // le flood part toujours sur le TdC : les deux boutons en vert « terrain »
    expect(page.lire(`$("#o_lanceFlood, #o_lanceFloodPartager").filter(".o_lieu1").length`)).toBe(
      2,
    );
    expect(texte(".o_floodImpact")).toBe("Calculer le TdC à l'impact");
    // une attaque ajoutée passe avant « Supprimer / Ajouter », pas après les TdC à l'impact
    const lignes = page.lire<number>(`$("input[id^='o_attaque']").length`);
    page.lire(`p.ajouterAttaque()`);
    // case « Sans config alliance » : « Flooder » seul
    page.lire(
      `(() => { localStorage.setItem("fzzz_sansConfigAlliance", "1"); $("#o_prepaFlood").remove(); p.formulaireFlood(); localStorage.removeItem("fzzz_sansConfigAlliance"); })()`,
    );
    expect(page.lire(`[$("#o_lanceFlood").length, $("#o_lanceFloodPartager").length]`)).toEqual([
      1, 0,
    ]);
    ouvrir();
    page.lire(`p.ajouterAttaque()`);
    expect(page.lire(`$("input[id^='o_attaque']").length`)).toBe(lignes + 1);
    expect(page.lire(`$("#o_floodActions").prev().find("input[id^='o_attaque']").length`)).toBe(1);
    expect(page.lire(`$("#o_simulationFlood tr:last").hasClass("o_floodImpactLigne")`)).toBe(true);
  });

  test("clic sur « Calculer » : TdC à l'impact et écart, mes mouvements compris", async () => {
    ouvrir();
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    // impact à 11h01 : ma chasse de Ressources (10h50, +700), mon flood (10h45, 4 000 pris),
    // le flood d'Alpha (10h40, 5 000) ; mon ancien flood partagé #3 n'est plus compté
    expect(page.lire(`$(".o_tdcImpact").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "64700",
      "91000",
    ]);
    expect(texte(".o_floodImpact")).toBe("64 700 (+4 700)91 000 (-9 000)");
    expect(texte(".o_floodImpactInfo")).toBe("TdC à l'impact (09/11 11h01) · Relire");
    // une minute plus tard, l'impact suit l'horloge, sans nouvelle lecture
    page.lire(`heure += 60000; p.afficherImpact();`);
    expect(texte(".o_floodImpactInfo")).toContain("(09/11 11h02)");
    page.lire(`heure -= 60000;`);
  });

  test("clic sur un TdC : il va dans son champ et la simulation se recalcule", async () => {
    ouvrir();
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    const avant = page.lire<number>(`preparations`);
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCB']").click()`);
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(91000);
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCA']").click()`);
    expect(page.lire(`$("#o_floodTDCA").spinner("value")`)).toBe(64700);
    expect(page.lire<number>(`preparations`)).toBe(avant + 2);
  });

  test("au lancement, le forum garde le TdC de la cible connu au lancement", async () => {
    ouvrir();
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCB']").click(); $("#o_lanceFlood").click();`);
    expect(page.lire(`AttaqueLancee.contexteFlood.terrain`)).toBe(100000);
    // valeur tapée à la main : elle compte comme TdC plus frais au lancement
    ouvrir();
    page.lire(`$("#o_floodTDCB").spinner("value", 98000); $("#o_lanceFlood").click();`);
    expect(page.lire(`AttaqueLancee.contexteFlood.terrain`)).toBe(98000);
  });

  test("cible hors portée à l'impact : mention en rouge", async () => {
    ouvrir(false, { moi: 60000, cible: 25000 });
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    expect(texte(".o_floodHorsPortee")).toBe(
      "Hors portée à l'impact : le flood ne prendrait rien.",
    );
  });

  test("option « dès l'ouverture », cible hors de portée à l'impact : changer de méthode recalcule quand même", async () => {
    // à portée à l'ouverture (36 000 contre 60 000), plus à l'impact : avant,
    // les montants restaient ceux de l'ouverture, quelle que soit la méthode
    ouvrir(true, { moi: 60000, cible: 36000 });
    await attendre();
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([64700, 27000]);
    expect(texte(".o_floodPortee")).toBe("Hors de portée");
    const attaques = () =>
      page.lire<number[]>(`[1, 2, 3].map((i) => $("#o_attaque" + i).spinner("value"))`);
    page.lire(`$("#o_methodeFlood").val("3").trigger("change")`);
    expect(attaques()).toEqual([5400, 4320, 3456]);
    expect(page.lire(`[1, 2, 3].map((i) => $("#o_pourcentAttaque" + i).text())`)).toEqual([
      "0",
      "0",
      "0",
    ]);
    page.lire(`$("#o_methodeFlood").val("2").trigger("change")`);
    expect(attaques()).toEqual([5400, 5400, 5400]);
    // retour au TdC actuel d'un clic : de nouveau à portée
    page.lire(`$(".o_tdcActuel[data-champ='o_floodTDCA']").click()`);
    page.lire(`$(".o_tdcActuel[data-champ='o_floodTDCB']").click()`);
    expect(texte(".o_floodPortee")).toBe("");
  });

  test("option « dès l'ouverture » : lu sans clic, mis dans les champs, flood recalculé", async () => {
    ouvrir(true);
    const avant = page.lire<number>(`preparations`);
    await attendre();
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([64700, 91000]);
    expect(page.lire<number>(`preparations`)).toBe(avant + 1);
    expect(texte(".o_floodImpactInfo")).toBe("TdC à l'impact (09/11 11h01) · Relire");
    // au lancement, le forum garde le TdC de la cible connu au lancement
    page.lire(`$("#o_lanceFlood").click()`);
    expect(page.lire(`AttaqueLancee.contexteFlood.terrain`)).toBe(100000);
  });

  test("option : un champ non touché suit l'impact, une valeur tapée est gardée", async () => {
    ouvrir(true);
    // tapé avant la fin de la lecture : gardé
    page.lire(`$("#o_floodTDCB").spinner("value", 98000)`);
    await attendre();
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([64700, 98000]);
    // 30 min plus tard, l'impact passe après le flood de Beta sur moi (11h30)
    page.lire(`heure += 30 * 60000; p.afficherImpact();`);
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([62700, 98000]);
    // ma propre valeur dans « Mon Terrain » : elle reste quand l'impact change
    page.lire(
      `$("#o_floodTDCA").spinner("value", 50000); heure -= 30 * 60000; p.afficherImpact();`,
    );
    expect(page.lire(`$("#o_floodTDCA").spinner("value")`)).toBe(50000);
    // un clic sur la valeur à l'impact : le champ la reprend et la suit de nouveau
    page.lire(
      `$(".o_tdcImpact[data-champ='o_floodTDCB']").click(); heure += 30 * 60000; p.afficherImpact(); heure -= 30 * 60000;`,
    );
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(91000);
  });

  test("option décochée : rien n'est lu à l'ouverture", async () => {
    ouvrir();
    await attendre();
    expect(page.lire<number>(`lectures`)).toBe(0);
    expect(texte(".o_floodImpact")).toBe("Calculer le TdC à l'impact");
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([60000, 100000]);
  });

  test("cochée par défaut (mainteneur, 06/12/2026) ; décochée enregistrée : recochée une fois par navigateur", () => {
    const valeur = (avant: string) =>
      page.lire(
        `(() => { ${avant}; return new Joueur({ pseudo: "X" }).getParametre().parametre.floodImpactAuto.valeur; })()`,
      );
    expect(valeur(`localStorage.clear()`)).toBe(true);
    // ancien défaut enregistré avec les autres réglages sans avoir été choisi
    expect(
      valeur(
        `localStorage.clear(); localStorage.setItem("outiiil_parametre", JSON.stringify({ floodImpactAuto: false }))`,
      ),
    ).toBe(true);
    expect(page.lire(`JSON.parse(localStorage.getItem("outiiil_parametre")).floodImpactAuto`)).toBe(
      true,
    );
    // décochée ensuite par le joueur : elle reste
    expect(
      valeur(
        `localStorage.setItem("outiiil_parametre", JSON.stringify({ floodImpactAuto: false }))`,
      ),
    ).toBe(false);
  });

  test("flood d'un autre membre hors portée à l'impact : il ne compte pas (TdC lu sur la page Membres)", async () => {
    ouvrir(false, { moi: 130008, cible: 81824 });
    // moi à 130 008, ma chasse de +40 433 (Ressources, 10h20), trois floods de
    // Lanceur (232 643 sur la page Membres) sur moi à 10h30 : le 3e est hors
    // portée (moi 109 083, lui 294 001) ; compté à 20 %, j'étais à 87 267
    const membres = `<table id="tabMembresAlliance"><tr><th>Pseudo</th></tr><tr><td></td><td></td><td></td><td><a>Lanceur</a></td><td></td><td>232 643</td></tr></table>`;
    const floods = [39002, 31202, 24961].map((unites, i) => ({
      date: "2026-11-09 10:30",
      cible: "Moi",
      unites,
      terrain: unites,
      tdcCible: 130008,
      id: 101 + i,
      lanceur: "Lanceur",
    }));
    page.lire(`(() => {
      AttaqueLancee.extraireLignes = () => [];
      window.aPartager = PageRessource.aPartager;
      PageRessource.aPartager = () => [{ impact: moment("2026-11-09 10:20", "YYYY-MM-DD HH:mm"), terrain: 40433 }];
      PartageChasses.charger = (de, avecFloods = true) => Promise.resolve({ chasses: {}, floods: avecFloods ? ${JSON.stringify(floods)} : [] });
      $.get = (url) => Promise.resolve(String(url).includes("alliance.php?Membres") ? ${JSON.stringify(membres)} : "<html></html>");
      $(".o_floodImpactLire").click();
    })()`);
    await attendre();
    page.lire(`PageRessource.aPartager = aPartager`);
    expect(page.lire(`$(".o_tdcImpact").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "109083",
      "81824",
    ]);
  });

  test("ligne « TdC actuel » : les TdC de l'ouverture, un clic remet la valeur et le forum la garde", async () => {
    ouvrir();
    expect(page.lire(`$(".o_tdcActuel").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "60000",
      "100000",
    ]);
    expect(texte(".o_floodActuelInfo")).toBe("TdC actuel (lu à 10h00) · Relire");
    // sous le TdC à l'impact
    expect(
      page.lire(`$(".o_floodImpactInfo").closest("tr").nextAll().find(".o_floodActuel").length`),
    ).toBe(2);
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCB']").click()`);
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(91000);
    // retour au TdC actuel : le champ le reprend, le flood se recalcule
    const avant = page.lire<number>(`preparations`);
    page.lire(`$(".o_tdcActuel[data-champ='o_floodTDCB']").click()`);
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(100000);
    expect(page.lire<number>(`preparations`)).toBe(avant + 1);
    // au lancement, le forum garde ce TdC, même égal à une valeur à l'impact déjà cliquée
    page.lire(`p._cible.terrain = 99000; $("#o_lanceFlood").click()`);
    expect(page.lire(`AttaqueLancee.contexteFlood.terrain`)).toBe(100000);
  });

  test("option « dès l'ouverture » : un clic sur le TdC actuel arrête le suivi de l'impact", async () => {
    ouvrir(true);
    await attendre();
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(91000);
    page.lire(`$(".o_tdcActuel[data-champ='o_floodTDCB']").click()`);
    // 30 min plus tard, l'impact change : le champ garde le TdC actuel
    page.lire(`heure += 30 * 60000; p.afficherImpact();`);
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([62700, 100000]);
    // un clic sur la valeur à l'impact : le champ la suit de nouveau
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCB']").click()`);
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(91000);
    page.lire(`heure -= 30 * 60000;`);
  });

  test("« Relire » : la page du membre visé, lue au clic, donne son TdC et le mien", async () => {
    ouvrir();
    page.lire(`(() => {
      window.profils = [];
      $.ajax = (o) => (profils.push(o.url), Promise.resolve(
        "<div><div id='data' style='display:none'><div id='quantite_tdc'>61000</div></div><div class='boite_membre'><a href='carte.php?x=3&y=4'>x=3 et y=4</a></div>" +
        "<table class='tableau_score'><tr><td>Score</td></tr><tr><td>Terrain</td><td>95 000</td></tr></table></div>"));
      heure += 4 * 60000;
    })()`);
    page.lire(`$(".o_floodActuelLire").click()`);
    expect(texte(".o_floodActuelInfo")).toBe("TdC actuel (lu à 10h00) · Lecture…");
    // un second clic pendant la lecture ne relit pas
    page.lire(`$(".o_floodActuelInfo span").click()`);
    await attendre();
    expect(page.lire(`profils`)).toEqual(["https://s5.fourmizzz.fr/Membre.php?Pseudo=Cible"]);
    expect(page.lire(`$(".o_tdcActuel").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "61000",
      "95000",
    ]);
    expect(texte(".o_floodActuel")).toBe("61 00095 000");
    expect(texte(".o_floodActuelInfo")).toBe("TdC actuel (lu à 10h04) · Relire");
    // les champs ne changent qu'au clic sur une valeur
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(100000);
    page.lire(`$(".o_tdcActuel[data-champ='o_floodTDCB']").click()`);
    expect(page.lire(`$("#o_floodTDCB").spinner("value")`)).toBe(95000);
    // page illisible : message et nouvel essai possible
    page.lire(
      `$.ajax = () => Promise.reject(new Error("hors ligne")); $(".o_floodActuelLire").click()`,
    );
    await attendre();
    expect(texte(".o_floodActuelInfo")).toBe("TdC actuel illisible : réessayer");
    expect(page.lire(`$(".o_floodActuelLire").length`)).toBe(1);
    page.lire(`heure -= 4 * 60000;`);
  });

  // page du membre visé, lue par « Relire » de la ligne « TdC actuel » : Cible à
  // 95 000 cm², moi à 61 000 cm² (encart de la page), 4 min après l'ouverture
  const relireActuel = () =>
    page.lire(`(() => {
      $.ajax = (o) => /Membre\.php/.test(o.url) ? Promise.resolve(
        "<div><div id='data' style='display:none'><div id='quantite_tdc'>61000</div></div>" +
        "<table class='tableau_score'><tr><td>Score</td></tr><tr><td>Terrain</td><td>95 000</td></tr></table></div>") : AJAX_ORIGINE(o);
      heure += 4 * 60000;
      $(".o_floodActuelLire").click();
    })()`);

  test("« Relire » du TdC actuel : le TdC à l'impact repart des TdC relus, sans relire les partages", async () => {
    ouvrir();
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    expect(page.lire(`$(".o_tdcImpact").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "64700",
      "91000",
    ]);
    const lues = page.lire<number>(`lectures`);
    relireActuel();
    await attendre();
    // impact à 11h05 : mêmes mouvements, depuis 61 000 et 95 000
    expect(page.lire<number>(`lectures`)).toBe(lues);
    expect(page.lire(`$(".o_tdcImpact").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "65700",
      "86000",
    ]);
    expect(texte(".o_floodImpact")).toBe("65 700 (+4 700)86 000 (-9 000)");
    expect(texte(".o_floodImpactInfo")).toBe("TdC à l'impact (09/11 11h05) · Relire");
    // au lancement avec la valeur à l'impact, les partages gardent le TdC relu
    page.lire(`$(".o_tdcImpact[data-champ='o_floodTDCB']").click(); $("#o_lanceFlood").click();`);
    expect(page.lire(`AttaqueLancee.contexteFlood.terrain`)).toBe(95000);
    page.lire(`heure -= 4 * 60000;`);
  });

  test("« Relire » avant le calcul : le TdC à l'impact part des TdC relus", async () => {
    ouvrir();
    relireActuel();
    await attendre();
    page.lire(`$(".o_floodImpactLire").click()`);
    await attendre();
    expect(page.lire(`$(".o_tdcImpact").map((i, e) => e.dataset.valeur).get()`)).toEqual([
      "65700",
      "86000",
    ]);
    page.lire(`heure -= 4 * 60000;`);
  });

  test("option « dès l'ouverture » : après « Relire », les champs qui suivent l'impact prennent le nouveau", async () => {
    ouvrir(true);
    await attendre();
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([64700, 91000]);
    relireActuel();
    await attendre();
    expect(
      page.lire(`[$("#o_floodTDCA").spinner("value"), $("#o_floodTDCB").spinner("value")]`),
    ).toEqual([65700, 86000]);
    page.lire(`heure -= 4 * 60000;`);
  });

  test("case décochée : ni lien ni lignes, boutons sous le tableau", () => {
    page.lire(`localStorage.setItem("fzzz_affichage_floodImpact", "0")`);
    ouvrir();
    page.lire(`localStorage.setItem("fzzz_affichage_floodImpact", "0")`);
    page.lire(`$("#o_prepaFlood").remove(); p.formulaireFlood();`);
    expect(page.lire(`$(".o_floodImpactLigne").length`)).toBe(0);
    expect(page.lire(`$("#o_simulationFlood").next().hasClass("o_floodBoutons")`)).toBe(true);
  });
});
