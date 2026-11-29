import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Page Membres de l'alliance, « Gérer MF » (demande du mainteneur,
 * 29/11/2026) : à droite de « Rechercher : », choisir jusqu'à 5 membres à
 * portée, voir la prise d'un multi-flood sur chacun (TdC actuels et à
 * l'impact), puis les envoyer dans les cases de la vue Multi-flood opti. Les
 * membres hors de portée restent, atténués ; ma ligne aussi, sans bouton.
 * Joueurs inventés.
 */
const page = creerPage(
  [
    "js/lib/datatables_1.10.16.js",
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/class/ExportJoueurs.js",
    "js/page/PartageChasses.js",
    "js/page/AllianceFzzz.js",
    "js/page/MultiFlood.js",
  ],
  `var heure = moment("2026-11-29 10:00:20", "YYYY-MM-DD HH:mm:ss").valueOf();
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure), clic: () => moment(heure) };
   var monProfil = { pseudo: "Moi", parametre: { vueMembres: { valeur: "0" } } };
   var TOAST_ERROR = {};`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

// pseudo, TdC, temps de trajet (s) à ma vitesse d'attaque (null : inconnu) ;
// à portée de 100 000 : de 50 000 à 300 000
const MEMBRES: [string, number, number | null][] = [
  ["Moi", 100000, 0],
  ["Alpha", 200000, 3600],
  ["Beta", 150000, null],
  ["Gamma", 50000, 3600],
  ["Delta", 80000, 600],
  ["Epsilon", 60000, 1780],
  ["Theta", 120000, 900],
  ["Eta", 40000, 900],
  ["Zed", 310000, 900],
];
// un flood de moi sur Alpha arrive avant mon attaque (11h06), celui de Beta après
const PARTAGES = {
  chasses: {},
  floods: [
    {
      date: "2026-11-29 10:30",
      cible: "Alpha",
      unites: 10000,
      terrain: 10000,
      tdcCible: 200000,
      id: 1,
      lanceur: "Moi",
    },
    {
      date: "2026-11-29 12:00",
      cible: "Alpha",
      unites: 5000,
      terrain: 5000,
      tdcCible: 190000,
      id: 2,
      lanceur: "Beta",
    },
  ],
};

beforeEach(() => {
  lire(`(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.matchMedia = () => ({ matches: false });
    window.LECTURES = 0;
    window.OUVERT = [];
    window.EXPORT = 0;
    monProfil.niveauRecherche = undefined;
    PartageChasses.charger = () => (LECTURES++, Promise.resolve(${JSON.stringify(PARTAGES)}));
    ExportJoueurs.base = () => (EXPORT++, Promise.resolve({}));
    AllianceFzzz.ouvrir = (u) => OUVERT.push(u);
  })()`);
});

function ouvrir(avant = "") {
  lire(`(() => {
    ${avant}
    document.body.innerHTML = "<div id='centre'><table id='tabMembresAlliance'><thead><tr><th></th><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain</th><th></th></tr></thead><tbody>" +
      ${JSON.stringify(MEMBRES)}.map(([p, t], i) => "<tr><td>" + (i + 1) + "</td><td></td><td>Membre</td><td> " + p + " </td><td></td><td>" + numeral(t).format() + "</td><td></td></tr>").join("") +
      "</tbody></table></div>";
    AllianceFzzz.colonnes();
    $("#tabMembresAlliance").DataTable({ dom: "Bfrti", buttons: [], order: [], bPaginate: false, bInfo: false, bAutoWidth: false });
    let trajets = new Map(${JSON.stringify(MEMBRES.map(([p, , s]) => [p, s]))});
    AllianceFzzz.installer(() => Promise.resolve(), false, (p) => trajets.get(p));
  })()`);
}
const colonneVisible = () =>
  lire<boolean>(`(() => {
    let api = $("#tabMembresAlliance").DataTable();
    return api.column(api.settings()[0].aoColumns.length - 1).visible();
  })()`);
// par membre : contenu de la colonne « MF » et classes de la ligne
const lignes = () =>
  lire<Record<string, string>>(`(() => {
    let api = $("#tabMembresAlliance").DataTable(), n = api.settings()[0].aoColumns.length, r = {};
    api.rows()[0].forEach((i) => {
      let $tr = $(api.row(i).node()), $b = $(api.cell(i, n - 1).node()).find("button");
      r[$(api.cell(i, 3).node()).text().trim()] =
        ($b.length ? $b.text() + ($b.prop("disabled") ? " (grisé)" : "") : $(api.cell(i, n - 1).node()).text()) +
        ($tr.hasClass("o_allMFHors") ? " atténuée" : "") + ($tr.hasClass("o_allMFChoisi") ? " choisie" : "");
    });
    return r;
  })()`);
const choisir = (pseudo: string) =>
  lire(`$(".o_allMFChoix[data-pseudo='${pseudo}']").trigger("click")`);
const visibles = () =>
  lire<string[]>(
    `$("#o_allMFBoutons button").filter((i, b) => b.style.display != "none").map((i, b) => b.textContent).get()`,
  );
const recap = () =>
  lire<string[]>(
    `$("#o_allMFRecap tbody tr").map((i, tr) => $(tr).children().map((k, td) => $(td).clone().find("br").replaceWith(" ").end().text().replace(/[\\s  ]+/g, " ").trim()).get().join(" | ")).get()`,
  );

describe("« Gérer MF » sur la page Membres", () => {
  test("à droite de « Rechercher : » ; avant le clic, ni colonne, ni liste, ni lecture du forum", () => {
    ouvrir();
    expect(lire(`$("#tabMembresAlliance_filter #o_allMFBoutons").length`)).toBe(1);
    expect(visibles()).toEqual(["Gérer MF"]);
    expect(colonneVisible()).toBe(false);
    expect(lire(`$("#o_allMFRecap").css("display")`)).toBe("none");
    expect(lire(`LECTURES`)).toBe(0);
    // boutons de vue de DataTables, au vert du flood sur le terrain ; ligne non grossie par Firefox Android
    expect(
      lire(`$("#o_allMFBoutons button").map((i, b) => b.className).get()`).every(
        (c: string) => c.includes("dt-button") && c.includes("o_lieu1"),
      ),
    ).toBe(true);
    expect(lire(`$("#tabMembresAlliance_filter").hasClass("o_allFiltre")`)).toBe(true);
  });

  test("au clic : colonne « Ajouter », hors de portée atténués sans bouton, ma ligne sans bouton", async () => {
    ouvrir();
    lire(`$(".o_allMFGerer").trigger("click")`);
    await new Promise((r) => setTimeout(r, 0));
    expect(visibles()).toEqual(["Quitter la gestion MF", "Valider la sélection"]);
    expect(lire(`$(".o_allMFValider").prop("disabled")`)).toBe(true);
    expect(colonneVisible()).toBe(true);
    expect(lire(`$(".o_allMFChoix").first().is(".dt-button.o_lieu1")`)).toBe(true);
    expect(lignes()).toEqual({
      Moi: "—",
      Alpha: "Ajouter",
      Beta: "Ajouter",
      Gamma: "Ajouter",
      Delta: "Ajouter",
      Epsilon: "Ajouter",
      Theta: "Ajouter",
      Eta: "— atténuée",
      Zed: "— atténuée",
    });
    expect(lire<string>(`$("#o_allMFRecap p:first").text()`)).toBe(
      "Cibles du multi-flood (0 / 5) · lignes atténuées : hors de portée de ton TdC (de 50 000 à 300 000)",
    );
    expect(lire(`LECTURES`)).toBe(1);
  });

  test("choisie : « Retirer », ligne encadrée, dans la liste avec sa prise actuelle et à l'impact", async () => {
    ouvrir();
    lire(`$(".o_allMFGerer").trigger("click")`);
    await new Promise((r) => setTimeout(r, 0));
    choisir("Alpha");
    choisir("Delta");
    choisir("Beta");
    expect(lignes()).toMatchObject({
      Alpha: "Retirer choisie",
      Delta: "Retirer choisie",
      Beta: "Retirer choisie",
      Gamma: "Ajouter",
    });
    expect(lire(`$(".o_allMFValider").prop("disabled")`)).toBe(false);
    const prise = (t0: number, ti: number) =>
      lire<number>(`MultiFlood.attaquesCible(${t0}, ${ti}).total`);
    const f = (n: number) => lire<string>(`numeral(${n}).format()`).replace(/[  ]/g, " ");
    // Alpha à 11h01 : mon flood de 10h30 est arrivé (moi 110 000, lui 190 000), pas celui de Beta à 12h00
    expect(recap()).toEqual([
      `Alpha | 200 000 | ${f(prise(100000, 200000))} | ${f(prise(110000, 190000))} 29/11 à 11h01`,
      `Delta | 80 000 | ${f(prise(100000, 80000))} | ${f(prise(100000, 80000))} 29/11 à 10h11`,
      `Beta | 150 000 | ${f(prise(100000, 150000))} | ?`,
    ]);
    expect(lire(`$("#o_allMFRecap tbody tr:last td:last").attr("title")`)).toBe("trajet inconnu");
    // Vitesse d'attaque inconnue : pas de lecture de l'export des joueurs
    expect(lire(`EXPORT`)).toBe(0);
    choisir("Delta");
    expect(lignes().Delta).toBe("Ajouter");
    expect(recap().map((l) => l.split(" | ")[0])).toEqual(["Alpha", "Beta"]);
  });

  test("5 cibles au plus : les autres « Ajouter » grisés ; « Valider » les met dans les cases du Multi-flood", async () => {
    ouvrir();
    lire(`$(".o_allMFGerer").trigger("click")`);
    await new Promise((r) => setTimeout(r, 0));
    ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].forEach(choisir);
    expect(lignes().Theta).toBe("Ajouter (grisé)");
    expect(lire(`$(".o_allMFChoix[data-pseudo='Theta']").attr("title")`)).toBe("5 cibles au plus");
    // même bouton réactivé (page modifiée) : pas de 6e cible
    lire(`$(".o_allMFChoix[data-pseudo='Theta']").prop("disabled", false)`);
    choisir("Theta");
    expect(lire<string>(`$("#o_allMFRecap p:first").text()`)).toContain("(5 / 5)");
    lire(`$(".o_allMFValider").trigger("click")`);
    expect(lire(`OUVERT`)).toEqual(["ennemie.php#multiflood"]);
    expect(lire(`JSON.parse(sessionStorage.getItem("fzzz_multiFloodCibles"))`)).toEqual([
      "Alpha",
      "Beta",
      "Gamma",
      "Delta",
      "Epsilon",
    ]);
  });

  test("trajet inconnu avec une Vitesse d'attaque connue : export des joueurs lu une fois", async () => {
    ouvrir(`monProfil.niveauRecherche = [0, 0, 0, 0, 0, 0, 5];`);
    lire(`$(".o_allMFGerer").trigger("click")`);
    await new Promise((r) => setTimeout(r, 0));
    choisir("Beta");
    choisir("Alpha");
    await new Promise((r) => setTimeout(r, 0));
    expect(lire(`EXPORT`)).toBe(1);
  });

  test("« Quitter la gestion MF » : colonne cachée, lignes comme avant, sélection oubliée", async () => {
    ouvrir();
    lire(`$(".o_allMFGerer").trigger("click")`);
    await new Promise((r) => setTimeout(r, 0));
    choisir("Alpha");
    lire(`$(".o_allMFQuitter").trigger("click")`);
    expect(visibles()).toEqual(["Gérer MF"]);
    expect(colonneVisible()).toBe(false);
    expect(
      lire(`$("#tabMembresAlliance tr.o_allMFHors, #tabMembresAlliance tr.o_allMFChoisi").length`),
    ).toBe(0);
    expect(lire(`$("#o_allMFRecap").css("display")`)).toBe("none");
    lire(`$(".o_allMFGerer").trigger("click")`);
    expect(lignes().Alpha).toBe("Ajouter");
    // partages lus une seule fois
    expect(lire(`LECTURES`)).toBe(1);
  });

  test("groupe « Attaque » décoché dans Préférences → Pages : pas de vue Multi-flood, ni bouton ni colonne", () => {
    ouvrir(`localStorage.setItem(CLE_ORIGINE + "Attaque", "1");`);
    expect(lire(`$("#o_allMFBoutons").length`)).toBe(0);
    expect(lire(`$("#tabMembresAlliance th.o_allColMF").length`)).toBe(0);
  });
});
