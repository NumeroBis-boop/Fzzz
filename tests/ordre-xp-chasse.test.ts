import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * XP des chasses (demandes du mainteneur, 02/12/2026), Préférences →
 * Ressources, « Lanceur de chasses » : l'ordre des unités envoyées en priorité
 * (répartition Normale), la répartition Mélangée et l'XP prévue. Loi mesurée
 * sur 1 972 RC de chasse de l'alliance : dans une chasse, chaque unité qui
 * évolue gagne la même part de ses survivantes, 2,68 × (difficulté ÷ attaque +
 * défense + vie de base des unités envoyées)^2,32. Armées inventées.
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/Combat.js",
    "js/class/SimulationChasse.js",
    "js/class/EnvoiReglages.js",
    "js/content.js",
  ],
  `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
   document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div>";`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

// indices d'Armee.unite : JSN 0, SN 1, NE 2, JS 3, S 4, C 5, CE 6, A 7, AE 8,
// SE 9, Tk 10, TkE 11, Tu 12, TuE 13
const JS = 3,
  S = 4,
  A = 7;
// JSN, SN, JS, S, A et des élites (AE, SE), qui n'évoluent plus
const ARMEE = [6000, 2000, 0, 6000, 3000, 0, 0, 8000, 4000, 1500, 0, 0, 0, 0];

describe("ordre d'envoi", () => {
  test("le défaut du réglage est ORDRE_XP_CHASSE de content.js", () => {
    const content = readFileSync(join(import.meta.dir, "..", "public", "js", "content.js"), "utf8");
    const constante = JSON.parse(content.match(/const ORDRE_XP_CHASSE = (\[[^\]]*\])/)![1]!);
    expect(lire(`new Joueur({ pseudo: "Moi" }).parametre["ordreXpChasse"].valeur`)).toEqual(
      constante,
    );
    expect(lire(`SimulationChasse.ordreUnites(undefined)`)).toEqual(lire(`ORDRE_UNITE_CHASSE`));
  });

  test("ordre choisi d'abord, unités oubliées à la fin, valeurs étrangères ou en double ignorées", () => {
    expect(lire(`SimulationChasse.ordreUnites([${JS}, ${S}])`)).toEqual([
      JS,
      S,
      12,
      10,
      A,
      5,
      1,
      13,
      11,
      9,
      8,
      6,
      2,
      0,
    ]);
    expect(lire(`SimulationChasse.ordreUnites([${JS}, ${JS}, 99, 0, "4"])`)).toEqual([
      JS,
      S,
      12,
      10,
      A,
      5,
      1,
      13,
      11,
      9,
      8,
      6,
      2,
      0,
    ]);
    expect(lire(`SimulationChasse.ordreUnites("JS")`)).toEqual(lire(`ORDRE_UNITE_CHASSE`));
  });
});

describe("répartition d'une salve", () => {
  const repartir = (ordre?: number[]) =>
    lire<{ unites: number[] }[]>(
      `JSON.parse(JSON.stringify(SimulationChasse.repartir(${JSON.stringify(ARMEE)}, 50000, 10000, 3, 8, 1, 2${ordre ? `, SimulationChasse.ordreUnites(${JSON.stringify(ordre)})` : ""})))`,
    );
  const total = (chasses: { unites: number[] }[]) =>
    chasses.reduce((s, c) => s.map((n, i) => n + c.unites[i]!), new Array(14).fill(0));

  test("par défaut : la dernière chasse, remplie d'abord, prend les Artilleuses, pas de JS ni de S", () => {
    const c = repartir();
    expect(c[2]!.unites[A]).toBeGreaterThan(0);
    expect([c[2]!.unites[JS], c[2]!.unites[S]]).toEqual([0, 0]);
    // les élites, en fin d'ordre, partent dans la chasse du reste
    expect([c[0]!.unites[8], c[0]!.unites[9]]).toEqual([4000, 1500]);
  });

  test("JS puis S en priorité : ils prennent la dernière chasse, les Artilleuses passent aux suivantes", () => {
    const defaut = repartir(),
      c = repartir([JS, S]);
    expect([c[2]!.unites[JS], c[2]!.unites[S]]).toEqual([6000, 3000]);
    expect(c[2]!.unites[A]).toBeLessThan(defaut[2]!.unites[A]!);
    // jamais d'élite avec eux : elles restent dans la chasse du reste
    expect([c[2]!.unites[8], c[2]!.unites[9]]).toEqual([0, 0]);
    expect([c[0]!.unites[8], c[0]!.unites[9]]).toEqual([4000, 1500]);
    // toute l'armée part, quel que soit l'ordre
    expect(total(c)).toEqual(ARMEE);
    expect(total(defaut)).toEqual(ARMEE);
  });

  test("le plan du lanceur suit ordreXp", () => {
    const plan = (ordreXp?: number[]) =>
      lire<{ chasses: { unites: number[] }[] }>(
        `JSON.parse(JSON.stringify(SimulationChasse.resoudre(${JSON.stringify({
          unites: ARMEE,
          armes: 2,
          bouclier: 1,
          vitesse: 3,
          tdcLancement: 50000,
          tdcArrivee: 50000,
          nombreMax: 3,
          nombre: 3,
          terrain: 10000,
          ordreXp,
        })})))`,
      );
    const derniere = (p: { chasses: { unites: number[] }[] }) => p.chasses[p.chasses.length - 1]!;
    expect(derniere(plan([JS, S])).unites[JS]).toBeGreaterThan(derniere(plan()).unites[JS]!);
    expect(derniere(plan([JS, S])).unites[A]).toBeLessThan(derniere(plan()).unites[A]!);
  });
});

describe("loi de l'XP", () => {
  test("puissance : attaque + défense + vie de base ; taux : la loi mesurée, au plus 100 %", () => {
    // JSN 3 + 2 + 8, Artilleuse 30 + 15 + 10
    expect(lire(`SimulationChasse.puissanceXp([10, 0, 0, 0, 0, 0, 0, 1])`)).toBe(185);
    const taux = lire<number>(`SimulationChasse.tauxXp(1000, [0, 0, 0, 0, 0, 0, 0, 100])`);
    expect(taux).toBeCloseTo(2.68 * Math.pow(1000 / 5500, 2.32), 12);
    // une chasse deux fois plus facile pour la même armée : 2^2,32 fois moins
    expect(lire<number>(`SimulationChasse.tauxXp(500, [0, 0, 0, 0, 0, 0, 0, 100])`)).toBeCloseTo(
      taux / Math.pow(2, 2.32),
      12,
    );
    expect(lire(`SimulationChasse.tauxXp(1e9, [1])`)).toBe(1);
    expect(lire(`[SimulationChasse.tauxXp(0, [1]), SimulationChasse.tauxXp(10, [])]`)).toEqual([
      0, 0,
    ]);
  });

  test("XP prévue : taux de chaque chasse, survivantes des unités qui évoluent seulement", () => {
    const r = lire<{ taux: number[]; unites: number[] }>(`(() => {
      let a = [1000, 100, 50, 200, 0, 0, 0, 300, 40, 30, 0, 0, 0, 0],
        b = [500, 0, 0, 0, 0, 0, 0, 100, 0, 0, 0, 0, 0, 0];
      return SimulationChasse.xpPrevue([
        { unites: a, difficulte: 4000, pertes: { AVG: 400, MAX: 800 } },
        { unites: b, difficulte: 2000, pertes: { AVG: 900, MAX: 1500 } },
      ]);
    })()`);
    const ta = lire<number>(
        `SimulationChasse.tauxXp(4000, [1000, 100, 50, 200, 0, 0, 0, 300, 40, 30])`,
      ),
      tb = lire<number>(`SimulationChasse.tauxXp(2000, [500, 0, 0, 0, 0, 0, 0, 100])`);
    expect(r.taux).toEqual([ta, tb]);
    // JSN : les pertes moyennes ôtées (pas plus que le stock), puis arrondi bas
    expect(r.unites[0]).toBe(Math.floor(ta * 600 + tb * 0));
    expect(r.unites[1]).toBe(Math.floor(ta * 100));
    expect(r.unites[3]).toBe(Math.floor(ta * 200));
    expect(r.unites[A]).toBe(Math.floor(ta * 300 + tb * 100));
    // NE, AE, SE n'évoluent plus
    expect([r.unites[2], r.unites[8], r.unites[9]]).toEqual([0, 0, 0]);
    expect(
      lire(
        `EVOLUTION_UNITE.map((e, i) => e < 0 ? -1 : NOM_RAC_UNITE[i + 1] + "→" + NOM_RAC_UNITE[e + 1]).filter((x) => x != -1)`,
      ),
    ).toEqual(["JSN→SN", "SN→NE", "JS→S", "S→SE", "C→CE", "A→AE", "Tk→TkE", "Tu→TuE"]);
  });

  test("répartition Normale : la chasse des seules Artilleuses a un taux plus haut que celle des JS et S (RC du 02/12/2026)", () => {
    const c = lire<{ taux: number; js: number; seulesA: boolean }[]>(
      `SimulationChasse.repartir(${JSON.stringify(ARMEE)}, 50000, 10000, 3, 8, 1, 2).map((c) => ({
        taux: SimulationChasse.tauxXp(c.difficulte, c.unites),
        js: c.unites[${JS}],
        seulesA: c.unites.every((n, u) => !n || u == 0 || u == ${A}),
      }))`,
    );
    const avecJs = c.find((x) => x.js > 0)!,
      seulesA = c.find((x) => x.seulesA)!;
    expect(seulesA.taux).toBeGreaterThan(1.5 * avecJs.taux);
  });
});

describe("répartition Mélangée", () => {
  const repartir = (armee: number[], facteur = 2) =>
    lire<{ unites: number[]; difficulte: number; pertes: { MAX: number } }[]>(
      `JSON.parse(JSON.stringify(SimulationChasse.repartir(${JSON.stringify(armee)}, 50000, 10000, 3, 8, 1, ${facteur}, ORDRE_UNITE_CHASSE, true)))`,
    );
  const total = (chasses: { unites: number[] }[]) =>
    chasses.reduce((s, c) => s.map((n, i) => n + c.unites[i]!), new Array(14).fill(0));

  test("toute l'armée part ; chaque unité au prorata de la difficulté, à une unité près", () => {
    const c = repartir(ARMEE),
      somme = c.reduce((s, x) => s + x.difficulte, 0);
    expect(total(c)).toEqual(ARMEE);
    for (let u = 1; u < 14; u++)
      c.forEach((x) =>
        expect(Math.abs(x.unites[u]! - (ARMEE[u]! * x.difficulte) / somme)).toBeLessThanOrEqual(1),
      );
    // les élites aussi : plus de chasse « du reste »
    expect(c.every((x) => x.unites[8]! > 0 && x.unites[9]! > 0)).toBe(true);
  });

  test("JSN : le tampon de chaque chasse, puis le reste au prorata ; réduit pour toutes si le stock manque", () => {
    const large = ARMEE.slice();
    large[0] = 60000;
    const c = repartir(large);
    expect(total(c)).toEqual(large);
    c.forEach((x) => expect(x.unites[0]!).toBeGreaterThanOrEqual(Math.round(2 * x.pertes.MAX)));
    const court = ARMEE.slice();
    court[0] = 10;
    const d = repartir(court);
    expect(total(d)[0]).toBe(10);
    expect(d.every((x) => x.unites[0]! >= 3)).toBe(true);
  });

  test("le même taux d'XP partout : plus d'XP pour les JS et S, moins pour les Artilleuses qu'en Normale", () => {
    const xp = (melange: boolean) =>
      lire<{ taux: number[]; unites: number[] }>(
        `SimulationChasse.xpPrevue(SimulationChasse.repartir(${JSON.stringify(ARMEE)}, 50000, 10000, 3, 8, 1, 2, ORDRE_UNITE_CHASSE, ${melange}))`,
      );
    const m = xp(true),
      n = xp(false);
    expect(Math.max(...m.taux) / Math.min(...m.taux)).toBeLessThan(1.02);
    expect(m.unites[JS]!).toBeGreaterThan(n.unites[JS]!);
    expect(m.unites[S]!).toBeGreaterThan(n.unites[S]!);
    expect(m.unites[A]!).toBeLessThan(n.unites[A]!);
  });

  test("le plan du lanceur suit melange, l'ordre n'y change rien", () => {
    const plan = (q: object) =>
      lire<{ chasses: { unites: number[] }[] }>(
        `JSON.parse(JSON.stringify(SimulationChasse.resoudre(${JSON.stringify({
          unites: ARMEE,
          armes: 2,
          bouclier: 1,
          vitesse: 3,
          tdcLancement: 50000,
          tdcArrivee: 50000,
          nombreMax: 3,
          nombre: 3,
          terrain: 10000,
          ...q,
        })})))`,
      );
    const m = plan({ melange: true });
    expect(m.chasses.every((c) => c.unites[JS]! > 0 && c.unites[A]! > 0)).toBe(true);
    expect(plan({ melange: true, ordreXp: [JS, S] }).chasses).toEqual(m.chasses);
    expect(plan({}).chasses).not.toEqual(m.chasses);
  });

  test("prorata : la somme vaut le stock, aucune part négative, poids nuls à 0", () => {
    expect(lire(`SimulationChasse.prorata(10, [1, 1, 1])`)).toEqual([3, 4, 3]);
    expect(lire(`SimulationChasse.prorata(7, [0, 2, 0, 5])`)).toEqual([0, 2, 0, 5]);
    expect(lire(`SimulationChasse.prorata(0, [1, 2])`)).toEqual([0, 0]);
    expect(lire(`SimulationChasse.prorata(5, [0, 0])`)).toEqual([5, 0]);
  });
});

describe("Préférences : liste rangée avec ▲ ▼", () => {
  const ouvrir = () =>
    lire(`(() => {
      localStorage.clear();
      window.monProfil = new Joueur({ pseudo: "Moi" });
      let p = monProfil.parametre["ordreXpChasse"];
      document.body.innerHTML = "<div id='boite'>" + p.getForm() + "</div>";
      p.ajouterEvent();
    })()`);
  const noms = () =>
    lire<string[]>(`$("#ordreXpChasse .o_ordreNom").map((i, e) => e.textContent).get()`);
  const cliquer = (nom: string, sens: "Monter" | "Descendre") =>
    lire(`$("#ordreXpChasse button[aria-label='${sens} ${nom}']").trigger("click")`);

  test("les 7 unités qui évoluent, dans l'ordre du réglage, premier ▲ et dernier ▼ inactifs", () => {
    ouvrir();
    expect(noms()).toEqual([
      "Tueuse",
      "Tank",
      "Artilleuse",
      "Concierge",
      "Soldate",
      "Jeune Soldate",
      "Soldate Naine",
    ]);
    expect(lire(`$("#ordreXpChasse li").first().find(".o_ordreMonter").prop("disabled")`)).toBe(
      true,
    );
    expect(lire(`$("#ordreXpChasse li").last().find(".o_ordreDescendre").prop("disabled")`)).toBe(
      true,
    );
    // la recherche des réglages lit la ligne du libellé, pas la liste
    expect(lire(`$("#boite .o_ligneParam").text()`)).toBe("Unités envoyées en priorité pour l'XP");
  });

  test("monter les Jeunes Soldates : liste, réglage et enregistrement suivent", () => {
    ouvrir();
    for (let i = 0; i < 5; i++) cliquer("Jeune Soldate", "Monter");
    expect(noms().slice(0, 2)).toEqual(["Jeune Soldate", "Tueuse"]);
    expect(lire(`monProfil.parametre["ordreXpChasse"].valeur`)).toEqual([JS, 12, 10, A, 5, S, 1]);
    expect(lire(`JSON.parse(localStorage.getItem("outiiil_parametre")).ordreXpChasse`)).toEqual([
      JS,
      12,
      10,
      A,
      5,
      S,
      1,
    ]);
    expect(lire(`$("#ordreXpChasse li").first().find(".o_ordreMonter").prop("disabled")`)).toBe(
      true,
    );
    expect(lire(`$("#ordreXpChasse li").eq(1).find(".o_ordreMonter").prop("disabled")`)).toBe(
      false,
    );
    cliquer("Jeune Soldate", "Descendre");
    expect(noms().slice(0, 2)).toEqual(["Tueuse", "Jeune Soldate"]);
  });

  test("relu au chargement suivant, une valeur abîmée remise d'aplomb à l'affichage", () => {
    lire(
      `localStorage.setItem("outiiil_parametre", JSON.stringify({ ordreXpChasse: [${S}, ${S}, 42] }))`,
    );
    lire(`(() => {
      window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
      document.body.innerHTML = monProfil.parametre["ordreXpChasse"].getForm();
    })()`);
    expect(noms()[0]).toBe("Soldate");
    expect(noms()).toHaveLength(7);
  });

  test("relevé des réglages : les noms dans l'ordre choisi", () => {
    expect(
      lire(
        `EnvoiReglages._valeurParametre({ type: "ordre", valeur: [${JS}, ${S}], valeurPossible: [12, 10, 7, 5, 4, 3, 1] })`,
      ),
    ).toBe("Jeune Soldate, Soldate, Tueuse, Tank, Artilleuse, Concierge, Soldate Naine");
  });
});
