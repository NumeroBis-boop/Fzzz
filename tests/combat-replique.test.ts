import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Réplique du défenseur dans la boîte Combat (simulateur et analyse de sonde)
 * et règle partagée PALIERS_REPLIQUE. Les cas sont les essais du mainteneur au
 * simulateur du jeu du 14/12/2026 : Jeunes Soldates (attaque 10) contre
 * 100 000 Soldates Naines (vie 1 000 000, défense 400 000) ; 2 et 3 fois la
 * vie tout juste sont des seuils stricts (le mainteneur, même jour).
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/Combat.js",
    "js/content.js",
  ],
  `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
   document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div>";
   // la boîte du rapport simulé : son contenu est gardé pour les tests
   var BoiteRapport = class { constructor(id, contenu) { window.contenuRapport = contenu; } afficher() {} };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

const JS = 3,
  SN = 1;

/**
 * Combat simulé : tours [att base, att bonus, tués, déf base, déf bonus, tués].
 */
const simuler = (
  js: number,
  sn: number,
  o: { armes?: number; bouclier?: number; lieu?: number; niveauLieu?: number } = {},
) =>
  lire<number[][]>(`(() => {
    let c = new Combat({ lieu: ${o.lieu || 0} });
    c.armee1.unite[${JS}] = ${js};
    c.armee2.unite[${SN}] = ${sn};
    c.attaquant.niveauRecherche[1] = 0; c.attaquant.niveauRecherche[2] = ${o.armes || 0};
    c.defenseur.niveauRecherche[1] = ${o.bouclier || 0}; c.defenseur.niveauRecherche[2] = 0;
    c.defenseur.niveauConstruction[9] = ${o.niveauLieu || 0};
    c.defenseur.niveauConstruction[10] = ${o.niveauLieu || 0};
    c.simuler();
    return c._tour.map((t) => t.slice());
  })()`);

describe("Combat.calculerReplique", () => {
  const r = (degats: number, vieTotale: number, vieHB: number) =>
    lire<number>(`new Combat({}).calculerReplique(${degats}, ${vieTotale}, ${vieHB})`);

  test("seuils stricts à 1,5, 2 et 3 fois la vie hors bonus", () => {
    const vie = 1000000;
    expect(r(1500000, vie, vie)).toBe(1);
    expect(r(1500010, vie, vie)).toBe(0.5);
    expect(r(2000000, vie, vie)).toBe(0.5);
    expect(r(2000010, vie, vie)).toBe(0.3);
    expect(r(3000000, vie, vie)).toBe(0.3);
    expect(r(3000010, vie, vie)).toBe(0.1);
  });

  test("sans one-shot : 100 %, même avec 3 fois la vie hors bonus", () => {
    // loge 22 : vie avec bonus 4,6 fois la vie hors bonus
    expect(r(3000010, 4600000, 1000000)).toBe(1);
    expect(r(4599999, 4600000, 1000000)).toBe(1);
    expect(r(4600000, 4600000, 1000000)).toBe(0.1);
  });

  test("bonus de vie hors du seuil : one-shot de 1 500 010 sur 1 450 000 de vie réelle, 50 %", () => {
    expect(r(1500010, 1450000, 1000000)).toBe(0.5);
  });

  test("dégâts non numériques : 100 %", () => {
    expect(r(NaN, 1000000, 1000000)).toBe(1);
    expect(r(2000010, NaN, 1000000)).toBe(1);
  });
});

describe("Combat.simuler : réplique au premier tour", () => {
  test("essais du mainteneur au terrain : 100, 50, 30 et 10 %", () => {
    const riposte = (js: number, armes = 0) => {
      const tours = simuler(js, 100000, { armes });
      expect(tours.length).toBe(1);
      expect(tours[0]?.[2]).toBe(100000);
      return tours[0]?.[3];
    };
    expect(riposte(150000)).toBe(400000);
    expect(riposte(150001)).toBe(200000);
    // Armes 1 : 1 500 000 (+ 150 000), le bonus compte
    expect(riposte(150000, 1)).toBe(200000);
    expect(riposte(200000)).toBe(200000);
    expect(riposte(200001)).toBe(120000);
    expect(riposte(300000)).toBe(120000);
    expect(riposte(300001)).toBe(40000);
  });

  test("bouclier 3 et dôme 1 (1 450 000 de vie) : 50 %, plus 10 % comme avant", () => {
    const tours = simuler(150001, 100000, { bouclier: 3, lieu: 1, niveauLieu: 1 });
    expect(tours.length).toBe(1);
    expect(tours[0]?.[2]).toBe(100000);
    expect(tours[0]?.[3]).toBe(200000);
  });

  test("loge 22 : pas de one-shot à 3 fois la vie, 100 % ; one-shot à 5 000 000, 10 %", () => {
    const sans = simuler(300001, 100000, { lieu: 2, niveauLieu: 22 });
    expect(sans.length).toBeGreaterThan(1);
    expect(sans[0]?.[3]).toBe(400000);
    const avec = simuler(500000, 100000, { lieu: 2, niveauLieu: 22 });
    expect(avec.length).toBe(1);
    expect(avec[0]?.[3]).toBe(40000);
  });

  test("défense pas tuée au premier tour : 100 % à chaque tour (99 000 JS)", () => {
    const tours = simuler(99000, 100000);
    expect(tours.length).toBe(2);
    expect(tours[0]?.[0]).toBe(990000);
    expect(tours[0]?.[3]).toBe(400000);
    // 1 000 Soldates Naines restantes, 74 fois leur vie : toujours 100 %
    expect(tours[1]?.[3]).toBe(4000);
  });
});

describe("boîte Combat : paliers de FdF et réplique sous le rapport simulé", () => {
  /** Lignes du bloc ajouté sous le rapport, et le rapport lui-même. */
  const rapport = (
    js: number,
    sn: number,
    o: { armes?: number; bouclier?: number; lieu?: number; niveauLieu?: number; vue?: number } = {},
  ) =>
    lire<{ lignes: string[]; rc: string; contenu: string }>(`(() => {
      let c = new Combat({ lieu: ${o.lieu || 0}, pointDeVue: ${o.vue || 0} });
      c.armee1.unite[${JS}] = ${js};
      c.armee2.unite[${SN}] = ${sn};
      c.attaquant.niveauRecherche[1] = 0; c.attaquant.niveauRecherche[2] = ${o.armes || 0};
      c.defenseur.niveauRecherche[1] = ${o.bouclier || 0}; c.defenseur.niveauRecherche[2] = 0;
      c.defenseur.niveauConstruction[9] = ${o.niveauLieu || 0};
      c.defenseur.niveauConstruction[10] = ${o.niveauLieu || 0};
      c.simuler().genererRC();
      let d = $("<div>").html(window.contenuRapport);
      return {
        lignes: d.find(".o_simuReplique > div").get().map((e) => e.textContent.replace(/\u00a0/g, " ")),
        rc: c._rc,
        contenu: window.contenuRapport,
      };
    })()`);

  test("essai du mainteneur à 1,5 fois tout juste : 100 %, et 1 Tank pour 50 %", () => {
    const r = rapport(150000, 100000);
    expect(r.lignes).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 1 500 001 de FdF, soit 27 273 Tanks avec Armes 0)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 500 001 de FdF, soit 9 091 Tanks avec Armes 0)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (il manque 1 de FdF, soit 1 Tank avec Armes 0)",
      "Réplique du défenseur : 100 %",
      "L'attaque tue toute la défense au 1er tour, mais ses dégâts (bonus d'armes compris) ne dépassent pas " +
        "1,5 fois la vie de la défense hors bonus (sans bouclier, dôme ni loge) : 1 500 000 ≤ 1 500 000.",
    ]);
    // le bloc suit le rapport sans en faire partie (copie du rapport inchangée)
    expect(r.contenu.startsWith(r.rc)).toBe(true);
    expect(r.rc).not.toContain("o_simuReplique");
  });

  test("Armes 1 : 50 % atteint, un Tank apporte 60,5 de FdF", () => {
    expect(rapport(150000, 100000, { armes: 1 }).lignes.slice(0, 4)).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 1 350 001 de FdF, soit 22 315 Tanks avec Armes 1)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 350 001 de FdF, soit 5 786 Tanks avec Armes 1)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (atteint)",
      "Réplique du défenseur : 50 %",
    ]);
  });

  test("10 % : les deux autres paliers dépassés ; message du défenseur, même bloc", () => {
    const lignes = [
      "Réplique à 10 % : FdF à partir de 3 000 001 (atteint)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (dépassé)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (dépassé)",
      "Réplique du défenseur : 10 %",
    ];
    expect(rapport(300001, 100000).lignes.slice(0, 4)).toEqual(lignes);
    expect(rapport(300001, 100000, { vue: 1 }).lignes.slice(0, 4)).toEqual(lignes);
  });

  test("loge 22 (+360 %) : pas de one-shot à 3 000 010, seule la réplique à 10 % est possible", () => {
    expect(rapport(300001, 100000, { lieu: 2, niveauLieu: 22 }).lignes).toEqual([
      "Réplique à 10 % : FdF à partir de 4 600 000 (il manque 1 599 990 de FdF, soit 29 091 Tanks avec Armes 0)",
      "Réplique à 30 % : impossible (tuer toute la défense demande 4 600 000 de FdF, plus que 3 000 000)",
      "Réplique à 50 % : impossible (tuer toute la défense demande 4 600 000 de FdF, plus que 2 000 000)",
      "Réplique du défenseur, à chaque tour : 100 %",
      "L'attaque ne tue pas toute la défense au 1er tour (65 217 sur 100 000) : pas de réduction.",
    ]);
  });
});

describe("Combat.paliersReplique", () => {
  const paliers = (attaque: number, vieHB: number, vie: number | null, armes: number) =>
    lire<
      Array<{ taux: number; min: number; max: number; etat: string; manque: number; tanks: number }>
    >(`Combat.paliersReplique(${attaque}, ${vieHB}, ${vie}, ${armes})`).map((p) => [
      p.taux,
      p.etat,
      p.min,
      p.max,
      p.etat == "manque" ? p.tanks : null,
    ]);

  test("seuils stricts sur la vie hors bonus, et vie avec bonus pour tuer toute la défense", () => {
    expect(paliers(1000000, 1000000, 1000000, 10)).toEqual([
      // 110 de FdF par Tank avec Armes 10
      [0.1, "manque", 3000001, Infinity, 18182],
      [0.3, "manque", 2000001, 3000000, 9091],
      [0.5, "manque", 1500001, 2000000, 4546],
    ]);
    // vie hors bonus impaire : 1,5 fois = 1 500 001,5
    expect(paliers(1500002, 1000001, 1000001, 0)[2]).toEqual([
      0.5,
      "atteint",
      1500002,
      2000002,
      null,
    ]);
    expect(paliers(1500001, 1000001, 1000001, 0)[2]).toEqual([0.5, "manque", 1500002, 2000002, 1]);
  });

  test("dégâts avec décimales (bonus d'armes de la boîte) : la règle décide du palier atteint", () => {
    expect(paliers(1500000.5, 1000000, 1000000, 1)[2]?.[1]).toBe("atteint");
    expect(paliers(2000000.5, 1000000, 1000000, 1).map((p) => p[1])).toEqual([
      "manque",
      "atteint",
      "depasse",
    ]);
  });

  test("vie avec bonus au-dessus de 2 et 3 fois la vie hors bonus : paliers impossibles", () => {
    expect(paliers(0, 1000000, 3000001, 0)).toEqual([
      [0.1, "manque", 3000001, Infinity, 54546],
      [0.3, "impossible", 3000001, 3000000, null],
      [0.5, "impossible", 3000001, 2000000, null],
    ]);
  });
});

describe("Combat.analyseSonde : FdF pour la réplique à 10 %", () => {
  const sonde = (degats: number) =>
    lire<{ vieHBx3: number; vieAB: number; fdfNecessaire: number }>(`(() => {
      let c = new Combat({});
      c._rc = "Vous infligez ${degats} (+ 0) dégâts et tuez 100 ennemies. L'ennemie inflige 800 (+ 0) dégâts à vos fourmis et en tue 50.";
      c._armeeEnnemieAv = new Armee(); c._armeeEnnemieAv.unite[${SN}] = 200;
      c._armeeEnnemieAp = new Armee(); c._armeeEnnemieAp.unite[${SN}] = 100;
      let s = c.analyseSonde();
      return { vieHBx3: s.vieHBx3, vieAB: s.vieAB, fdfNecessaire: s.fdfNecessaire };
    })()`);

  test("sans bonus de vie : 1 de plus que 3 fois la vie hors bonus (seuil strict)", () => {
    // 100 SN tuées (1 000 de vie) pour 1 000 dégâts : multiplicateur 1, vie 2 000
    expect(sonde(1000)).toEqual({ vieHBx3: 6000, vieAB: 2000, fdfNecessaire: 6001 });
  });

  test("bonus de vie au-delà de +200 % : la vie avec bonus (one-shot)", () => {
    // loge : 4 000 dégâts pour 1 000 de vie hors bonus, multiplicateur 4
    expect(sonde(4000)).toEqual({ vieHBx3: 6000, vieAB: 8000, fdfNecessaire: 8000 });
  });
});

describe("PALIERS_REPLIQUE : seule définition des paliers", () => {
  test("valeurs de la règle", () => {
    expect(lire(`PALIERS_REPLIQUE`)).toEqual([
      [3, 0.1],
      [2, 0.3],
      [1.5, 0.5],
    ]);
  });

  test("aucun autre fichier ne réécrit les paliers ni ne compare à leurs seuils en dur", () => {
    const racine = join(import.meta.dir, "..", "public", "js"),
      fichiers: string[] = [];
    const parcourir = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) {
          if (n != "lib") parcourir(p);
        } else if (n.endsWith(".js")) fichiers.push(p);
      }
    };
    parcourir(racine);
    const fautifs: string[] = [];
    for (const f of fichiers) {
      if (f.endsWith(join("js", "content.js"))) continue;
      readFileSync(f, "utf8")
        .split("\n")
        .forEach((l, i) => {
          if (/\[\s*(?:3|2|1\.5)\s*,\s*0\.[135]\s*\]/.test(l)) fautifs.push(`${f}:${i + 1}`);
        });
    }
    expect(fautifs).toEqual([]);
  });

  test("le scan reconnaît un palier écrit en dur", () => {
    expect(/\[\s*(?:3|2|1\.5)\s*,\s*0\.[135]\s*\]/.test("return [[3, 0.1], [0, 1]];")).toBe(true);
    expect(/\[\s*(?:3|2|1\.5)\s*,\s*0\.[135]\s*\]/.test("[1.5,0.5]")).toBe(true);
  });
});
