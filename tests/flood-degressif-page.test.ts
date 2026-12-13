import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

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
    "js/page/Attaquer.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, TOAST_WARNING = {}, AttaqueLancee = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"],
     NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines"];`,
);

// lanceur de flood ouvert sur une cible à 100 000 cm², armée largement suffisante
function ouvrir(reglages: object) {
  page.lire(`(() => {
    // TdC à l'impact dès l'ouverture décoché (coché par défaut depuis 1.172.0) : rien n'est lu
    localStorage.setItem("fzzz_floodImpactCoche", "1");
    localStorage.setItem("outiiil_parametre", JSON.stringify({ reserveFlood: 0, reserveFloodAuto: false, floodImpactAuto: false, ...${JSON.stringify(reglages)} }));
    localStorage.setItem("fzzz_reserveEnPlus", "1");
    localStorage.setItem("fzzz_methodeDegressive", "1");
    window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
    document.body.innerHTML = '<span id="quantite_tdc">100000</span><table class="simulateur"></table>';
    window.p = Object.create(PageAttaquer.prototype);
    p._cible = { pseudo: "X", terrain: 100000, x: 0, y: 0 };
    p._armee = new Armee({ unite: { "Jeune Soldate Naine": 1000000 } });
    p._nbAttaque = 4;
    p.formulaireFlood();
    // happy-dom ignore l'option marquée selected (il renvoie toujours la 2e) :
    // la liste est remise sur la méthode réglée, comme l'afficherait un navigateur
    $("#o_methodeFlood").val(String(monProfil.parametre.methodeFlood.valeur)).trigger("change");
  })()`);
}
const attaques = () =>
  page.lire<number[]>(`[1, 2, 3].map((i) => $("#o_attaque" + i).spinner("value"))`);
const saisir = (ligne: number, valeur: number) =>
  page.lire(`$("#o_attaque${ligne}").spinner("value", ${valeur}).trigger("input")`);
// unités gardées par le bloc « Unités gardées pour cette attaque » du lanceur (la page
// d'attaque n'en affiche plus la liste, demande du 13/12/2026)
const gardees = () => page.lire<string>(`Armee.texteGardees(p._armee.gardeesFlood())`);
// case « Ajouter d'autres unités à garder » cochée
const cocherAutres = () =>
  page.lire(`(() => {
    let $c = $("#o_floodGardees .o_gardeesAutresCoche");
    if (!$c.prop("checked")) $c.prop("checked", true).trigger("change");
  })()`);
// 1re ligne d'autres unités gardées, ajoutée si besoin : n unités
const garderEnPlus = (n: number) =>
  page.lire(`(() => {
    let $b = $("#o_floodGardees"), $c = $b.find(".o_gardeesAutresCoche");
    if (!$c.prop("checked")) $c.prop("checked", true).trigger("change");
    if (!$b.find(".o_gardeesLigne").length) $b.find(".o_gardeesAjouter").trigger("click");
    $b.find(".o_gardeesNombre:first").spinner("value", ${n});
  })()`);
const nombre = (n: number) => page.lire<string>(`numeral(${n}).format()`);
// part prise par l'antisonde (0) et chaque attaque, en %
const pourcents = () =>
  page.lire<string[]>(`[0, 1, 2, 3].map((i) => $("#o_pourcentAttaque" + i).text())`);
// TdC de moi et de la cible après la ligne i (0 : antisonde)
const apres = (i: number) =>
  page.lire<string[]>(
    `$("#o_simulationFlood tr:eq(${i + 2}) td").slice(3, 5).map((k, td) => td.textContent).get()`,
  );
const portee = () => page.lire<string>(`$("#o_simulationFlood .o_floodPortee").text()`);
const changerMethode = (methode: number) =>
  page.lire(`$("#o_methodeFlood").val("${methode}").trigger("change")`);

describe("page d'attaque : flood dégressif réglable", () => {
  test("préférences par défaut : 20 % du TdC restant, comme avant", () => {
    ouvrir({ methodeFlood: 3 });
    expect(attaques()).toEqual([20000, 16000, 12800]);
  });

  test("écart fixe réglé à 25 % et 5 points : 25 000, 20 000, 15 000 en un clic", () => {
    ouvrir({ methodeFlood: 3, degressifBase: 25, degressifRegle: 1 });
    expect(attaques()).toEqual([25000, 20000, 15000]);
  });

  test("attaque 1 saisie au-dessus de la base : les suivantes en repartent", () => {
    ouvrir({ methodeFlood: 3, degressifBase: 25, degressifRegle: 1 });
    saisir(1, 30000);
    expect(attaques()).toEqual([30000, 25000, 20000]);
  });

  test("attaque suivante saisie : toutes les valeurs restent telles quelles", () => {
    ouvrir({ methodeFlood: 3, degressifBase: 25, degressifRegle: 1 });
    saisir(2, 22222);
    expect(attaques()).toEqual([25000, 22222, 15000]);
    // un autre changement (TdC de la cible) ne les écrase pas
    page.lire(`$("#o_floodTDCB").spinner("value", 100000).trigger("input")`);
    expect(attaques()).toEqual([25000, 22222, 15000]);
  });

  test("changer de méthode puis revenir en dégressive : valeurs recalculées", () => {
    ouvrir({ methodeFlood: 3, degressifBase: 25, degressifRegle: 1 });
    saisir(2, 22222);
    page.lire(`$("#o_methodeFlood").val("0").trigger("change")`);
    page.lire(`$("#o_methodeFlood").val("3").trigger("change")`);
    expect(attaques()).toEqual([25000, 20000, 15000]);
  });

  test("écart fixe arrivé à 0 % : les attaques en trop restent, à 0", () => {
    // 5 % puis 0 % : une seule attaque ; les autres lignes proposées n'envoient rien
    ouvrir({ methodeFlood: 3, degressifBase: 5, degressifRegle: 1 });
    expect(attaques()).toEqual([5000, 0, 0]);
    expect(page.lire<number[]>(`p._armee.floods`)).toEqual([0, 5000]);
  });

  test("Optimisée : les lignes en trop disparaissent toutes", () => {
    ouvrir({ methodeFlood: 1 });
    expect(attaques()).toEqual([20000, 13333, 13333]);
    // cible à la moitié de mon terrain : une seule attaque prévue
    page.lire(`$("#o_floodTDCB").spinner("value", 50000).trigger("input")`);
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(1);
  });

  test("« Reste » coché puis moins d'attaques calculées : le reste part sur la ligne cochée", () => {
    ouvrir({ methodeFlood: 1 });
    expect(attaques()).toEqual([20000, 13333, 13333]);
    page.lire(`$("#o_suppAttaque3").prop("checked", true).trigger("change")`);
    // cible à la moitié de mon terrain : l'Optimisée ne prévoit qu'une attaque
    page.lire(`$("#o_floodTDCB").spinner("value", 50000).trigger("input")`);
    expect(attaques()).toEqual([10000, 0, 990000]);
  });

  test("réserve : une attaque saisie ne prend pas les unités gardées", () => {
    ouvrir({ methodeFlood: 0, reserveFlood: 400000 });
    saisir(2, 100000);
    saisir(1, 700000);
    // plus d'unités pour l'attaque 2 : elle reste, à 0
    expect(attaques()).toEqual([600000, 0, 0]);
    expect(page.lire<number>(`p._armee.repartition[1][0]`)).toBe(600000);
  });

  test("unités gardées modifiables pour cette attaque, sans toucher aux préférences", () => {
    ouvrir({ methodeFlood: 0 });
    expect(gardees()).toBe("aucune");
    saisir(1, 700000);
    garderEnPlus(400000);
    expect(gardees()).toBe(nombre(400000) + " Jeunes Soldates Naines");
    expect(attaques()).toEqual([600000, 0, 0]);
    expect(page.lire<number>(`p._armee.repartition[1][0]`)).toBe(600000);
    // préférences inchangées, en mémoire comme enregistrées
    expect(page.lire<number>(`monProfil.parametre.reserveFlood.valeur`)).toBe(0);
    expect(
      page.lire<number>(`JSON.parse(localStorage.getItem("outiiil_parametre")).reserveFlood`),
    ).toBe(0);
    // rendues : le nombre d'attaques choisi est toujours là
    garderEnPlus(0);
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(3);
  });

  test("valeurs de départ : celles des préférences, qui ne changent plus l'attaque en cours", () => {
    ouvrir({ methodeFlood: 0, reserveFlood: 1000, reserveFloodType: 1 });
    expect(page.lire<number>(`$("#o_floodGardees .o_gardeesNombre:first").spinner("value")`)).toBe(
      1000,
    );
    expect(gardees()).toBe(nombre(1000) + " Jeunes Soldates Naines");
    page.lire(`monProfil.parametre.reserveFlood.valeur = 5000;
      monProfil.parametre.reserveFlood.sauvegarde()`);
    expect(gardees()).toBe(nombre(1000) + " Jeunes Soldates Naines");
  });

  test("bloc : le titre seul sur sa ligne, les antisondes sur la ligne juste dessous", () => {
    ouvrir({ methodeFlood: 0 });
    expect(
      page.lire<string[]>(
        `$("#o_floodGardees").children().slice(0, 2).map((i, l) => l.textContent.trim().replace(/\\s+/g, " ")).get()`,
      ),
    ).toEqual([
      "Unités gardées pour cette attaque :",
      "les antisondes (1 en terrain + 50 en dôme)",
    ]);
  });

  test("page d'attaque : ni la liste des unités gardées ni le lien « par défaut : Préférences » (demande du 13/12/2026)", () => {
    ouvrir({ methodeFlood: 0, reserveFloodAuto: true });
    expect(page.lire<number>(`$("#o_floodGardees .o_gardeesResultat").length`)).toBe(0);
    expect(page.lire<number>(`$("#o_floodGardees .o_gardeesDefaut").length`)).toBe(0);
    expect(page.lire<string>(`$("#o_floodGardees").text()`)).not.toContain("Préférences");
  });

  test("autres unités : « + ajouter une unité » seulement avec la case « Ajouter d'autres unités à garder » cochée", () => {
    ouvrir({ methodeFlood: 0 });
    const coche = () =>
      page.lire<boolean>(`$("#o_floodGardees .o_gardeesAutresCoche").prop("checked")`);
    const visibles = () =>
      page.lire<string>(`$("#o_floodGardees .o_gardeesAutres")[0].style.display`) != "none";
    expect(
      page.lire<string>(`$("#o_floodGardees .o_gardeesAutresCoche").parent().text().trim()`),
    ).toBe("Ajouter d'autres unités à garder");
    // préférences sans autre unité : case décochée, rien à ajouter en vue
    expect(coche()).toBe(false);
    expect(visibles()).toBe(false);
    saisir(1, 700000);
    garderEnPlus(400000);
    expect(coche()).toBe(true);
    expect(visibles()).toBe(true);
    expect(gardees()).toBe(nombre(400000) + " Jeunes Soldates Naines");
    expect(attaques()).toEqual([600000, 0, 0]);
    // décochée : ces unités ne sont plus gardées, la ligne reste pour un retour
    page.lire(
      `$("#o_floodGardees .o_gardeesAutresCoche").prop("checked", false).trigger("change")`,
    );
    expect(visibles()).toBe(false);
    expect(gardees()).toBe("aucune");
    saisir(1, 700000);
    expect(attaques()).toEqual([700000, 0, 0]);
    cocherAutres();
    expect(gardees()).toBe(nombre(400000) + " Jeunes Soldates Naines");
    expect(page.lire<number>(`$("#o_floodGardees .o_gardeesLigne").length`)).toBe(1);
  });

  test("préférences gardant d'autres unités : case cochée d'office, leurs lignes visibles", () => {
    ouvrir({ methodeFlood: 0, reserveFlood: 1000, reserveFloodType: 1 });
    expect(page.lire<boolean>(`$("#o_floodGardees .o_gardeesAutresCoche").prop("checked")`)).toBe(
      true,
    );
    expect(page.lire<string>(`$("#o_floodGardees .o_gardeesAutres")[0].style.display`)).toBe("");
  });

  test("antisondes gardées ou non pour cette attaque", () => {
    ouvrir({
      methodeFlood: 0,
      reserveFloodAuto: true,
      uniteAntisondeTerrain: 1,
      uniteAntisondeDome: 999,
    });
    expect(page.lire<string>(`$("#o_floodGardees .o_gardeesNbAntisondes").text()`)).toBe(
      "(1 en terrain + 999 en dôme)",
    );
    expect(gardees()).toBe(nombre(1000) + " Jeunes Soldates Naines");
    page.lire(`$("#o_floodGardees .o_gardeesAntisondes").prop("checked", false).trigger("change")`);
    expect(gardees()).toBe("aucune");
    expect(page.lire<boolean>(`monProfil.parametre.reserveFloodAuto.valeur`)).toBe(true);
  });

  test("dégressive : unités gardées agrandies puis rendues, les attaques reviennent", () => {
    ouvrir({ methodeFlood: 3 });
    garderEnPlus(2000000);
    expect(attaques()).toEqual([0, 0, 0]);
    garderEnPlus(0);
    expect(attaques()).toEqual([20000, 16000, 12800]);
  });

  test("plusieurs lignes : toutes retirées des unités comptées et envoyées", () => {
    ouvrir({ methodeFlood: 0 });
    saisir(1, 900000);
    cocherAutres();
    page.lire(`$("#o_floodGardees .o_gardeesAjouter").trigger("click")`);
    page.lire(`$("#o_floodGardees .o_gardeesNombre:eq(0)").spinner("value", 100000)`);
    // le bouton reste sous la dernière ligne : une 2e unité
    page.lire(`$("#o_floodGardees .o_gardeesAjouter").trigger("click")`);
    page.lire(`$("#o_floodGardees .o_gardeesNombre:eq(1)").spinner("value", 200000)`);
    expect(gardees()).toBe(nombre(300000) + " Jeunes Soldates Naines");
    expect(attaques()).toEqual([700000, 0, 0]);
    expect(page.lire<number>(`p._armee.repartition[1][0]`)).toBe(700000);
    // 1re ligne retirée : ses 100 000 unités sont de nouveau disponibles
    page.lire(`$("#o_floodGardees .o_gardeesRetirer:first").trigger("click")`);
    expect(gardees()).toBe(nombre(200000) + " Jeunes Soldates Naines");
    saisir(1, 900000);
    expect(attaques()).toEqual([800000, 0, 0]);
  });

  test("flood en cours d'envoi : les unités gardées ne bougent plus", () => {
    ouvrir({ methodeFlood: 0 });
    saisir(1, 700000);
    garderEnPlus(0);
    page.lire(`p._armee.envoyerFlood = () => {}; $("#o_lanceFlood").trigger("click")`);
    expect(
      page.lire<boolean>(
        `$("#o_floodGardees .o_gardeesNombre:first").spinner("option", "disabled")`,
      ),
    ).toBe(true);
    expect(page.lire<boolean>(`$("#o_floodGardees .o_gardeesAntisondes").prop("disabled")`)).toBe(
      true,
    );
    expect(page.lire<boolean>(`$("#o_floodGardees .o_gardeesAutresCoche").prop("disabled")`)).toBe(
      true,
    );
    expect(page.lire<string>(`$("#o_floodGardees .o_gardeesAjouter")[0].style.display`)).toBe(
      "none",
    );
    // même modifiées par programme, les attaques prévues ne changent pas
    garderEnPlus(400000);
    expect(page.lire<number>(`p._armee.repartition[1][0]`)).toBe(700000);
  });

  test("TdC des champs hors de portée : chaque méthode recalcule, rien n'est pris", () => {
    ouvrir({ methodeFlood: 3 });
    expect(portee()).toBe("");
    // signalé le 17/11/2026 : TdC à l'impact de la cible sous la moitié du mien
    // dans son champ, les montants restaient ceux d'avant, quelle que soit la méthode
    page.lire(`$("#o_floodTDCB").spinner("value", 40000).trigger("input")`);
    expect(portee()).toBe("Hors de portée");
    expect(attaques()).toEqual([8000, 6400, 5120]);
    expect(pourcents()).toEqual(["0", "0", "0", "0"]);
    // l'antisonde et chaque attaque partent des TdC des champs, sans rien prendre
    expect(apres(0)).toEqual([nombre(100000), nombre(40000)]);
    expect(apres(3)).toEqual([nombre(100000), nombre(40000)]);
    changerMethode(2);
    expect(attaques()).toEqual([8000, 8000, 8000]);
    page.lire(`$("#o_floodTDCB").spinner("value", 100000).trigger("input")`);
    expect(portee()).toBe("");
  });

  test("attaque arrivée quand la cible est hors de portée : 0 %, pas la part de la précédente", () => {
    ouvrir({ methodeFlood: 3 });
    // 100 000 contre 100 000 : après deux attaques, 64 000 contre 136 000, sous la moitié
    expect(attaques()).toEqual([20000, 16000, 12800]);
    expect(pourcents()).toEqual(["0", "20", "20", "0"]);
    expect(apres(2)).toEqual([nombre(136000), nombre(64000)]);
    expect(apres(3)).toEqual([nombre(136000), nombre(64000)]);
  });

  test("en quittant Optimisée, le nombre d'attaques proposé revient", () => {
    ouvrir({ methodeFlood: 1 });
    // cible à la moitié de mon terrain : Optimisée ne garde qu'une attaque
    page.lire(`$("#o_floodTDCB").spinner("value", 50000).trigger("input")`);
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(1);
    changerMethode(3);
    expect(attaques()).toEqual([10000, 8000, 6400]);
    changerMethode(2);
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(3);
  });

  test("nombre d'attaques proposées réglable, dans la limite des créneaux", () => {
    ouvrir({ methodeFlood: 0, floodAttaques: 2 });
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(2);
    ouvrir({ methodeFlood: 0, floodAttaques: 9 });
    expect(page.lire<number>(`$("input[id^='o_attaque']").length`)).toBe(3);
  });
});
