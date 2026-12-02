import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Unités envoyées en priorité pour l'XP (demande du mainteneur, 02/12/2026) :
 * Préférences → Ressources, « Lanceur de chasses ». Dans une chasse, chaque
 * unité qui évolue gagne le même pourcentage d'XP, plus élevé dans les
 * chasses d'une seule unité que dans celle qui prend le reste de l'armée (RC
 * lus le 02/12/2026) : l'ordre choisit les unités qui ont les meilleures
 * chasses. Armées inventées.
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
