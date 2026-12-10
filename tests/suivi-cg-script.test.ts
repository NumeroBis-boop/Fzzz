import { describe, expect, test } from "bun:test";
import { classeurSimule, feuille } from "./sheet-simule";

/**
 * Script du Google Sheet « Suivi CG » (google-sheet/suivi-cg.gs), sur un
 * fichier simulé : jeton, dédoublonnage (même seconde et même texte), onglet
 * rangé du plus récent au plus ancien, onglet et titres créés au besoin,
 * verrou, import de l'historique. Messages inventés.
 */
const JETON = "jeton-de-test";
const fichier = (onglets: Record<string, any> = {}, fuseau = "Europe/Paris", jeton = JETON) =>
  classeurSimule(onglets, fuseau, "suivi-cg.gs", jeton ? { JETON_CG: jeton } : {});
const envoi = (messages: { date: string; texte: string }[], jeton = JETON) => ({
  cg: { jeton, messages },
});
// lignes de « CG », dates relues à l'heure du fichier
const lignes = (f: ReturnType<typeof fichier>, fuseau = "Europe/Paris") =>
  f.onglets.CG.grille.slice(1).map((l: unknown[]) => [f.script.texteDate(l[0], fuseau), l[1]]);
// heure de Paris en décembre (UTC+1), comme une case date lue par getValues
const paris = (t: string) => {
  const [a, m, j, h, mi, s] = t.split(/[- :]/).map(Number);
  return new Date(Date.UTC(a!, m! - 1, j!, h! - 1, mi!, s!));
};
// appels de Range.sort sur l'onglet « CG »
const compterTris = (f: ReturnType<typeof fichier>) => {
  const cg = f.onglets.CG,
    plage = cg.getRange,
    tris = { n: 0 };
  cg.getRange = (...a: number[]) => {
    const p = plage(...a),
      trier = p.sort;
    p.sort = (o: unknown) => (tris.n++, trier(o));
    return p;
  };
  return tris;
};

const M1 = { date: "2026-12-09 22:14:03", texte: "Alpha(ABC) : bonsoir" };
const M2 = { date: "2026-12-09 22:15:40", texte: "Beta : salut 😀" };
const M3 = { date: "2026-12-10 08:01:12", texte: "Gamma(XYZ) : [i]Alpha : bonsoir[/i] // coucou" };
const M4 = { date: "2026-12-10 08:01:12", texte: "Delta(ABC) : même seconde, autre texte" };
const M5 = { date: "2026-12-10 09:30:00", texte: "Alpha(ABC) : [image]" };

describe("script du Suivi CG", () => {
  test("doGet : version, sans lire ni écrire de message", () => {
    const f = fichier();
    expect(f.doGet()).toMatchObject({ ok: true, cg: true, jeton: true, fuseau: "Europe/Paris" });
    expect(f.doGet().version).toMatch(/^suivi-cg /);
    expect(fichier({}, "Europe/Paris", "").doGet().jeton).toBe(false);
    expect(f.onglets.CG).toBeUndefined();
  });

  test("creerJeton : un jeton au hasard, gardé dans les propriétés, l'ancien remplacé", () => {
    const f = fichier({}, "Europe/Paris", "");
    const jeton = f.script.creerJeton();
    expect(jeton).toMatch(/^[0-9a-f]{64}$/);
    expect(f.journalScript[0]).toContain(jeton);
    expect(f.doPost(envoi([M1], jeton))).toMatchObject({ ok: true, ajoutees: 1 });
    const nouveau = f.script.creerJeton();
    expect(nouveau).not.toBe(jeton);
    expect(f.doPost(envoi([M2], jeton)).erreur).toBe("jeton refusé");
  });

  test("jeton absent des propriétés ou faux : rien n'est écrit", () => {
    const sansJeton = fichier({}, "Europe/Paris", "");
    expect(sansJeton.doPost(envoi([M1])).erreur).toMatch(/JETON_CG/);
    const f = fichier();
    expect(f.doPost(envoi([M1], "autre")).erreur).toBe("jeton refusé");
    expect(f.doPost({ cg: { messages: [M1] } }).erreur).toBe("jeton refusé");
    expect(f.doPostBrut("pas du json").erreur).toBe("requête illisible");
    expect(f.doPost({ messages: [M1] }).erreur).toBe("requête invalide");
    expect(f.onglets.CG).toBeUndefined();
    expect(f.verrous.pris).toBe(0);
  });

  test("messages invalides refusés en entier", () => {
    const f = fichier();
    expect(f.doPost(envoi([M1, { date: "10/12/2026 08:01:12", texte: "x" }])).erreur).toBe(
      "date du message 2 invalide",
    );
    expect(f.doPost(envoi([{ date: "2026-02-30 10:00:00", texte: "x" }])).erreur).toMatch(/date/);
    expect(f.doPost(envoi([{ date: M1.date, texte: "   " }])).erreur).toMatch(/texte/);
    expect(f.doPost({ cg: { jeton: JETON, messages: "x" } }).erreur).toBe("messages invalides");
    expect(f.onglets.CG).toBeUndefined();
  });

  test("premier envoi : onglet et titres créés, vraies dates, le plus récent en haut", () => {
    const f = fichier({ "Feuille 1": feuille("Feuille 1") });
    const r = f.doPost(envoi([M3, M1, M2]));
    expect(r).toMatchObject({ ok: true, ajoutees: 3, doublons: 0, total: 3 });
    expect(f.onglets.CG.grille[0]).toEqual(["Date et heure", "Texte"]);
    expect(f.onglets.CG.grille.slice(1).every((l: unknown[]) => l[0] instanceof Date)).toBe(true);
    expect(lignes(f)).toEqual([
      [M3.date, M3.texte],
      [M2.date, M2.texte],
      [M1.date, M1.texte],
    ]);
    expect(f.onglets.CG.formats["2,1"]).toBe("dd/MM/yyyy HH:mm:ss");
    expect(f.verrous).toMatchObject({ pris: 1, rendus: 1 });
  });

  test("envoi sans message (bouton « Tester ») : jeton vérifié, onglet et titres prêts", () => {
    const f = fichier();
    expect(f.doPost(envoi([]))).toMatchObject({
      ok: true,
      ajoutees: 0,
      doublons: 0,
      total: 0,
      fuseau: "Europe/Paris",
    });
    expect(f.onglets.CG.grille).toEqual([["Date et heure", "Texte"]]);
  });

  test("le même export envoyé deux fois : rien d'ajouté la seconde fois", () => {
    const f = fichier();
    f.doPost(envoi([M1, M2, M3]));
    expect(f.doPost(envoi([M1, M2, M3]))).toMatchObject({ ajoutees: 0, doublons: 3, total: 3 });
    expect(lignes(f)).toHaveLength(3);
  });

  test("deux messages différents à la même seconde restent distincts, le dernier écrit au-dessus", () => {
    const f = fichier();
    // l'extension envoie du plus ancien au plus récent : M4 a été écrit après M3
    expect(f.doPost(envoi([M3, M4]))).toMatchObject({ ajoutees: 2, doublons: 0 });
    expect(f.doPost(envoi([M4]))).toMatchObject({ ajoutees: 0, doublons: 1 });
    expect(lignes(f).map((l: unknown[]) => l[1])).toEqual([M4.texte, M3.texte]);
  });

  test("le même texte à deux secondes différentes fait deux messages", () => {
    const f = fichier();
    const lol = (date: string) => ({ date, texte: "Beta : lol" });
    expect(f.doPost(envoi([lol("2026-12-10 08:00:00"), lol("2026-12-10 08:00:01")]))).toMatchObject(
      {
        ajoutees: 2,
        doublons: 0,
      },
    );
  });

  test("deux messages identiques à la même seconde n'en font qu'un (accepté)", () => {
    const f = fichier();
    expect(f.doPost(envoi([M1, { ...M1 }]))).toMatchObject({ ajoutees: 1, doublons: 1 });
  });

  test("un export qui chevauche le précédent n'ajoute que les nouveaux, à leur place", () => {
    const f = fichier();
    f.doPost(envoi([M2, M3]));
    // page suivante du CG : plus ancienne, et une partie déjà exportée
    expect(f.doPost(envoi([M1, M2, M4, M5]))).toMatchObject({ ajoutees: 3, doublons: 1, total: 5 });
    // à la seconde de M3, le nouveau M4 passe au-dessus
    expect(lignes(f)).toEqual([
      [M5.date, M5.texte],
      [M4.date, M4.texte],
      [M3.date, M3.texte],
      [M2.date, M2.texte],
      [M1.date, M1.texte],
    ]);
    expect(f.onglets.CG.getLastColumn()).toBe(2);
  });

  test("espaces de bord et espaces multiples ne font pas un nouveau message", () => {
    const f = fichier();
    f.doPost(envoi([{ date: M1.date, texte: "Alpha(ABC) :  bonsoir   tout le monde " }]));
    expect(
      f.doPost(envoi([{ date: M1.date, texte: " Alpha(ABC) : bonsoir tout le monde" }])),
    ).toMatchObject({ ajoutees: 0, doublons: 1 });
    // texte gardé tel qu'envoyé, sans ses espaces de bord
    expect(lignes(f)[0][1]).toBe("Alpha(ABC) :  bonsoir   tout le monde");
  });

  test("un texte qui ressemble à une formule est écrit en texte et reste dédoublonné", () => {
    const f = fichier();
    const formule = { date: M1.date, texte: "=Alpha : =SOMME(1;2)" };
    f.doPost(envoi([formule]));
    expect(f.onglets.CG.grille[1][1]).toBe("'=Alpha : =SOMME(1;2)");
    expect(f.doPost(envoi([formule]))).toMatchObject({ ajoutees: 0, doublons: 1 });
  });

  test("onglet « CG » sans titres : titres insérés au-dessus, lignes gardées", () => {
    const ancienne = [new Date(Date.UTC(2026, 11, 9, 21, 14, 3)), M1.texte];
    const f = fichier({ CG: feuille("CG", [ancienne]) });
    expect(f.doPost(envoi([M1, M2]))).toMatchObject({ ajoutees: 1, doublons: 1, total: 2 });
    expect(f.onglets.CG.grille[0]).toEqual(["Date et heure", "Texte"]);
    expect(lignes(f)).toEqual([
      [M2.date, M2.texte],
      [M1.date, M1.texte],
    ]);
  });

  test("onglet plein : lignes ajoutées à la grille avant l'écriture", () => {
    const f = fichier({ CG: feuille("CG", [["Date et heure", "Texte"]], 2) });
    expect(f.doPost(envoi([M1, M2, M3]))).toMatchObject({ ajoutees: 3 });
    expect(f.onglets.CG.getMaxRows()).toBeGreaterThanOrEqual(4);
  });

  test("fichier à un autre fuseau : la case montre l'heure du serveur envoyée", () => {
    const f = fichier({}, "America/New_York");
    f.doPost(envoi([M1]));
    expect(lignes(f, "America/New_York")).toEqual([[M1.date, M1.texte]]);
    expect(f.doPost(envoi([M1]))).toMatchObject({ ajoutees: 0, doublons: 1 });
  });

  test("export plus récent que la ligne 2 : lignes insérées en haut, sans tri", () => {
    const f = fichier();
    f.doPost(envoi([M1, M2]));
    const cg = f.onglets.CG;
    // une note tapée à la main en colonne C suit sa ligne
    cg.grille[2][2] = "note sur M1";
    const tris = compterTris(f);
    expect(f.doPost(envoi([M2, M3, M4, M5]))).toMatchObject({ ajoutees: 3, doublons: 1, total: 5 });
    expect(tris.n).toBe(0);
    expect(lignes(f).map((l: unknown[]) => l[1])).toEqual([
      M5.texte,
      M4.texte,
      M3.texte,
      M2.texte,
      M1.texte,
    ]);
    expect(cg.grille[5][2]).toBe("note sur M1");
    // le format de date suit les lignes descendues et couvre les nouvelles
    expect(cg.formats["2,1"]).toBe("dd/MM/yyyy HH:mm:ss");
    expect(cg.formats["5,1"]).toBe("dd/MM/yyyy HH:mm:ss");
  });

  test("onglet rangé en ordre croissant (version précédente du script) : retourné, même seconde comprise", () => {
    const f = fichier({
      CG: feuille("CG", [
        ["Date et heure", "Texte"],
        [paris("2026-12-10 09:00:00"), "Alpha : premier", "note A"],
        [paris("2026-12-10 10:00:00"), "Beta : écrit avant Gamma"],
        [paris("2026-12-10 10:00:00"), "Gamma : écrit après Beta"],
        [paris("2026-12-10 11:00:00"), "Delta : dernier", "note D"],
      ]),
    });
    const tris = compterTris(f);
    expect(
      f.doPost(envoi([{ date: "2026-12-10 12:00:00", texte: "Epsilon : nouveau" }])),
    ).toMatchObject({ ajoutees: 1, total: 5 });
    expect(tris.n).toBe(1);
    expect(lignes(f)).toEqual([
      ["2026-12-10 12:00:00", "Epsilon : nouveau"],
      ["2026-12-10 11:00:00", "Delta : dernier"],
      ["2026-12-10 10:00:00", "Gamma : écrit après Beta"],
      ["2026-12-10 10:00:00", "Beta : écrit avant Gamma"],
      ["2026-12-10 09:00:00", "Alpha : premier"],
    ]);
    // notes suivies, colonne de rang vidée
    expect(f.onglets.CG.grille.map((l: unknown[]) => l[2] ?? "")).toEqual([
      "",
      "",
      "note D",
      "",
      "",
      "note A",
    ]);
    expect(f.onglets.CG.getLastColumn()).toBe(3);
    // rangé : l'export suivant passe en haut sans tri, sans doublon
    expect(
      f.doPost(envoi([{ date: "2026-12-10 12:00:00", texte: "Epsilon : nouveau" }])),
    ).toMatchObject({ ajoutees: 0, doublons: 1 });
    f.doPost(envoi([{ date: "2026-12-10 12:05:00", texte: "Zeta : encore" }]));
    expect(tris.n).toBe(1);
    expect(lignes(f)[0][1]).toBe("Zeta : encore");
  });

  test("onglet trié à la main dans un autre ordre : rangé, ordre de l'onglet gardé à date égale, date illisible en bas", () => {
    const f = fichier({
      CG: feuille("CG", [
        ["Date et heure", "Texte"],
        [paris("2026-12-10 10:00:00"), "Beta : un"],
        ["pas une date", "Illisible : gardé"],
        [paris("2026-12-10 11:00:00"), "Gamma : trois"],
        [paris("2026-12-10 09:00:00"), "Alpha : zéro"],
        [paris("2026-12-10 10:00:00"), "Beta : deux"],
      ]),
    });
    expect(
      f.doPost(envoi([{ date: "2026-12-10 08:00:00", texte: "Omega : plus ancien" }])),
    ).toMatchObject({ ajoutees: 1, total: 6 });
    expect(lignes(f).map((l: unknown[]) => l[1])).toEqual([
      "Gamma : trois",
      "Beta : un",
      "Beta : deux",
      "Alpha : zéro",
      "Omega : plus ancien",
      "Illisible : gardé",
    ]);
    expect(f.onglets.CG.grille[6][0]).toBe("pas une date");
  });

  test("verrou gardé par un autre export : refus, rien d'écrit", () => {
    const f = fichier();
    f.verrous.occupe = true;
    expect(f.doPost(envoi([M1])).erreur).toMatch(/autre export/);
    expect(f.onglets.CG).toBeUndefined();
  });
});

describe("importerHistorique", () => {
  // numéro de série de Sheets d'une heure affichée
  const serie = (a: number, m: number, j: number, h: number, mi: number, s: number) =>
    Date.UTC(a, m - 1, j, h, mi, s) / 86400000 + 25569;

  test("ajoute l'onglet « Import » à « CG », avec le même dédoublonnage", () => {
    const f = fichier({
      Import: feuille("Import", [
        ["Date et heure", "Texte"],
        ["19/11/2026 08:03:15", "Alpha(ABC) : premier message archivé"],
        // dates converties par Sheets à l'import : date ou numéro de série
        [new Date(Date.UTC(2026, 10, 20, 11, 0, 5)), "Beta : midi"],
        [serie(2026, 11, 21, 9, 30, 0), "Gamma : matin"],
        ["", ""],
        ["21/11/2026", "Delta : sans heure"],
        ["22/11/2026 10:00:00", ""],
        // déjà dans « CG » par un export
        ["09/12/2026 22:14:03", M1.texte],
      ]),
    });
    f.doPost(envoi([M1, M2]));
    const r = f.script.importerHistorique();
    expect(r).toMatchObject({ ajoutees: 3, doublons: 1, ignorees: 2, lignesIgnorees: [6, 7] });
    expect(lignes(f)).toEqual([
      [M2.date, M2.texte],
      [M1.date, M1.texte],
      ["2026-11-21 09:30:00", "Gamma : matin"],
      ["2026-11-20 12:00:05", "Beta : midi"],
      ["2026-11-19 08:03:15", "Alpha(ABC) : premier message archivé"],
    ]);
    expect(f.journalScript[0]).toMatch(
      /3 ligne\(s\) ajoutée\(s\), 1 doublon\(s\), 2 ligne\(s\) ignorée\(s\)/,
    );
    // relancé : tout est déjà là
    expect(f.script.importerHistorique()).toMatchObject({ ajoutees: 0, doublons: 4 });
  });

  test("historique plus ancien que l'onglet : rangé en dessous ; à la même seconde, l'ordre de l'import", () => {
    // un historique du plus ancien au plus récent : à la même seconde, la ligne
    // du dessous a été écrite après ; du plus récent au plus ancien, l'inverse
    for (const [sens, lignesImport] of [
      [
        "croissant",
        [
          ["10/12/2026 07:00:00", "Alpha : avant"],
          ["10/12/2026 07:30:00", "Beta : écrit en premier"],
          ["10/12/2026 07:30:00", "Gamma : écrit ensuite"],
        ],
      ],
      [
        "décroissant",
        [
          ["10/12/2026 07:30:00", "Gamma : écrit ensuite"],
          ["10/12/2026 07:30:00", "Beta : écrit en premier"],
          ["10/12/2026 07:00:00", "Alpha : avant"],
        ],
      ],
    ] as const) {
      const f = fichier({
        Import: feuille(
          "Import",
          lignesImport.map((l) => [...l]),
        ),
      });
      f.doPost(envoi([M5]));
      expect(f.script.importerHistorique(), sens).toMatchObject({ ajoutees: 3 });
      expect(
        lignes(f).map((l: unknown[]) => l[1]),
        sens,
      ).toEqual([M5.texte, "Gamma : écrit ensuite", "Beta : écrit en premier", "Alpha : avant"]);
    }
  });

  test("sans onglet « Import » : erreur claire", () => {
    expect(() => fichier().script.importerHistorique()).toThrow(/Import/);
  });
});
