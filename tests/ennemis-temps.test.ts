import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

// Colonne « Temps » de la page Ennemies (14/12/2026) : le jeu affiche la
// distance arrondie au-dessus (10,296 → 11), le temps se calcule sur les
// coordonnées de l'export des joueurs. Cas relevé en jeu (VA 14, cibles à 10 et
// 10,296 de distance), joueurs inventés.
const page = creerPage(
  [
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/ExportJoueurs.js",
    "js/page/Attaquer.js",
  ],
  `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
   var METHODE_FLOOD = [], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, NOM_UNITE = [];
   var monProfil = { pseudo: "Moi", x: 68, y: 25, niveauRecherche: [0, 0, 0, 0, 0, 0, 14] };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

const HEURE = 3600000;
const BASE = { Proche: [68, 35, 1, 1, null, "TAG"], Decale: [63, 16, 1, 2, null, "TAG"] };
const garder = (age: number, joueurs: object) =>
  lire(
    `localStorage.setItem(ExportJoueurs.cle, ${JSON.stringify(JSON.stringify({ t: Date.now() - age, joueurs }))})`,
  );
// tableau du jeu : Alliance | Pseudo | épées | Terrain | (vide) | Distance | Etat
const tableau = (lignes: [string, number][]) =>
  lire(
    `document.body.innerHTML = '<table id="tabEnnemie"><tr><th>Alliance</th><th>Pseudo</th><th></th><th>Terrain</th><th></th><th>Distance</th><th>Etat</th></tr>${lignes
      .map(
        ([p, d]) =>
          `<tr><td>TAG</td><td><a>${p}</a></td><td></td><td>100 000</td><td></td><td>${d}</td><td>Fourmilière libre</td></tr>`,
      )
      .join("")}</table>'`,
  );
const temps = () =>
  lire<string[]>(`$("#tabEnnemie td.o_ennemiTemps").map((i, td) => $(td).text()).get()`);
const titres = () =>
  lire<(string | undefined)[]>(
    `$("#tabEnnemie td.o_ennemiTemps").map((i, td) => td.getAttribute("title") || "").get()`,
  );
// export simulé ; null : il ne répond pas
const exporter = (joueurs: object | null) =>
  lire(`(() => {
    window.APPELS = [];
    $.ajax = (o) => {
      APPELS.push(o.url);
      if (${joueurs === null}) return $.Deferred().reject({ status: 0 }).promise();
      return $.Deferred().resolve(o.url.endsWith("/api/exports/")
        ? { players: ["202612141500"], alliances: [] }
        : ${JSON.stringify(
          Object.entries(joueurs || {}).map(([pseudo, c]: [string, any], i) => ({
            id: i + 1,
            pseudo,
            x: c[0],
            y: c[1],
            field: 1,
          })),
        )}).promise();
    };
  })()`);
const appels = () => lire<string[]>("APPELS");
const remplir = () => lire<Promise<void>>(`PageAttaquer.tempsEnnemis($("#tabEnnemie tr:gt(0)"))`);

beforeEach(() => {
  lire(`localStorage.clear(); delete PageAttaquer._exportEnnemis;
    monProfil.x = 68; monProfil.y = 25; monProfil.niveauRecherche = [0, 0, 0, 0, 0, 0, 14];`);
  exporter(BASE);
});

describe("page Ennemies : colonne « Temps »", () => {
  test("calculée sur les coordonnées, pas sur la distance arrondie du jeu", async () => {
    garder(10 * 60000, BASE);
    tableau([
      ["Proche", 10],
      ["Decale", 11],
    ]);
    await remplir();
    // 1h 15m 10s sur la distance 11 du jeu ; 10,296 en vrai
    expect(temps()).toEqual(["1h 8m 26s", "1h 10m 26s"]);
    expect(titres()).toEqual(["", ""]);
    expect(appels()).toEqual([]);
    // la colonne suit la distance, l'état du jeu reste en dernier
    expect(lire(`$("#tabEnnemie tr:eq(2) td").map((i, td) => $(td).text()).get()`)).toEqual([
      "TAG",
      "Decale",
      "",
      "100 000",
      "",
      "11",
      "1h 10m 26s",
      "Fourmilière libre",
    ]);
  });
  test("pseudo sans casse, mes coordonnées inconnues lues dans l'export", async () => {
    garder(10 * 60000, { ...BASE, MOI: [68, 25, 1, 9, null, "TAG"] });
    lire("monProfil.x = -1; monProfil.y = -1;");
    tableau([["decale", 11]]);
    await remplir();
    expect(temps()).toEqual(["1h 10m 26s"]);
  });
  test("base gardée vieille de plus d'une heure : servie sans attendre, joueurs connus", async () => {
    garder(5 * HEURE, BASE);
    tableau([["Decale", 11]]);
    await remplir();
    expect(temps()).toEqual(["1h 10m 26s"]);
    expect(appels()).toEqual([]);
  });
  test("joueur absent d'une base récente : temps maximal « ≤ », sans requête", async () => {
    garder(10 * 60000, BASE);
    tableau([["Nouveau", 11]]);
    await remplir();
    expect(temps()).toEqual(["≤ 1h 15m 10s"]);
    expect(titres()[0]).toContain("arrondie au-dessus");
    expect(appels()).toEqual([]);
  });
  test("joueur absent d'une base ancienne : export relu une fois, cellules refaites", async () => {
    garder(2 * HEURE, BASE);
    exporter({ ...BASE, Nouveau: [63, 16] });
    tableau([
      ["Nouveau", 11],
      ["Proche", 10],
    ]);
    let attente = remplir();
    expect(temps()).toEqual(["≤ 1h 15m 10s", "1h 8m 26s"]);
    await attente;
    expect(temps()).toEqual(["1h 10m 26s", "1h 8m 26s"]);
    expect(titres()).toEqual(["", ""]);
    expect(appels()).toHaveLength(2);
    // « Charger toutes les pages » : un absent de plus, la base est récente
    lire(
      `$("#tabEnnemie").append('<tr><td>TAG</td><td>Inconnu</td><td></td><td>1</td><td></td><td>11</td><td>x</td></tr>')`,
    );
    await lire(`PageAttaquer.tempsEnnemis($("#tabEnnemie tr:last"))`);
    expect(temps()[2]).toBe("≤ 1h 15m 10s");
    expect(appels()).toHaveLength(2);
  });
  test("Vitesse d'attaque inconnue : « ? », jamais un temps calculé avec -1", async () => {
    garder(10 * 60000, BASE);
    lire("monProfil.niveauRecherche = new Array(10).fill(-1);");
    tableau([
      ["Decale", 11],
      ["Nouveau", 11],
    ]);
    await remplir();
    expect(temps()).toEqual(["?", "?"]);
    expect(titres()[0]).toContain("Laboratoire");
  });
  test("sans base ni export : temps maximal, une seule tentative par page", async () => {
    exporter(null);
    tableau([["Decale", 11]]);
    await remplir();
    expect(temps()).toEqual(["≤ 1h 15m 10s"]);
    let n = appels().length;
    expect(n).toBeGreaterThan(0);
    tableau([["Proche", 10]]);
    await remplir();
    expect(temps()).toEqual(["≤ 1h 8m 26s"]);
    expect(appels()).toHaveLength(n);
  });
});
