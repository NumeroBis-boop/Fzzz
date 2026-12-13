import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

// Préférences → Attaque, « Première unité envoyée au flood » (demande du mainteneur, 13/12/2026) :
// les floods prennent d'abord cette unité, puis les suivantes de l'armée, celles d'avant en dernier.
const NOM_UNITE = [
  "Ouvrière",
  "Jeune Soldate Naine",
  "Soldate Naine",
  "Naine d’Elite",
  "Jeune Soldate",
  "Soldate",
  "Concierge",
  "Concierge d’élite",
  "Artilleuse",
  "Artilleuse d’élite",
  "Soldate d’élite",
  "Tank",
  "Tank d’élite",
  "Tueuse",
  "Tueuse d’élite",
];
const NOM_UNITES = NOM_UNITE.map((n) => n + "s");
// indices d'Armee.unite (NOM_UNITE sans l'ouvrière)
const JSN = 0,
  SN = 1,
  NE = 2,
  JS = 3,
  TUE = 13;

const page = creerPage(
  ["js/class/Utils.js", "js/class/Parametre.js", "js/class/Joueur.js", "js/class/Armee.js"],
  `var METHODE_FLOOD = [], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, TOAST_ERROR = {};
   var NOM_UNITE = ${JSON.stringify(NOM_UNITE)}, NOM_UNITES = ${JSON.stringify(NOM_UNITES)};
   var AttaqueLancee = { contexteFlood: null };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

function regler(reglages: object = {}) {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("outiiil_parametre", JSON.stringify(${JSON.stringify({
      reserveFlood: 0,
      reserveFloodAuto: false,
      ...reglages,
    })}));
    localStorage.setItem("fzzz_reserveEnPlus", "1");
    window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
  })()`);
}

/** Unités de chaque flood, par type ; `armee` : {indice: nombre}. */
function repartir(armee: Record<number, number>, floods: number[], gardees = false): number[][] {
  return lire<number[][]>(`(() => {
    let a = new Armee();
    a.unite = new Array(14).fill(0);
    Object.entries(${JSON.stringify(armee)}).forEach(([i, n]) => (a.unite[i] = n));
    a.floods = ${JSON.stringify(floods)};
    a.repartirUniteFlood(${gardees ? "a.disponibleFlood()" : ""});
    return a.repartition;
  })()`);
}
const ligne = (parType: Record<number, number>) => {
  const l = new Array(14).fill(0);
  Object.entries(parType).forEach(([i, n]) => (l[Number(i)] = n));
  return l;
};

describe("ordre des unités envoyées au flood", () => {
  test("par défaut : l'ordre de l'armée, Jeunes Soldates Naines d'abord, comme avant", () => {
    regler();
    expect(lire(`Armee.ordreFlood()`)).toEqual([...Array(14).keys()]);
    expect(lire(`monProfil.parametre.uniteDepartFlood.valeur`)).toBe(0);
    // l'algorithme d'avant (forEach sur l'armée) donne la même répartition, armées et floods au hasard
    const avant = `(dispo, floods) => {
      let rep = [], u = dispo.slice(), f = floods.slice();
      f.forEach((x, i, tf) => {
        rep[i] = new Array(14).fill(0);
        u.forEach((n, j, tu) => {
          if (n) { rep[i][j] = tu[j] >= tf[i] ? tf[i] : tu[j]; tf[i] -= rep[i][j]; tu[j] -= rep[i][j]; }
        });
      });
      return rep;
    }`;
    const ecarts = lire<number>(`(() => {
      let avant = ${avant}, graine = 7, hasard = (n) => ((graine = (graine * 16807) % 2147483647) % n), ecarts = 0;
      for (let essai = 0; essai < 300; essai++) {
        let a = new Armee();
        a.unite = Array.from({ length: 14 }, () => (hasard(3) ? 0 : hasard(5000)));
        a.floods = Array.from({ length: 1 + hasard(6) }, () => hasard(8000));
        a.repartirUniteFlood();
        if (JSON.stringify(a.repartition) != JSON.stringify(avant(a.unite, a.floods))) ecarts++;
      }
      return ecarts;
    })()`);
    expect(ecarts).toBe(0);
  });

  test("à partir des Soldates Naines : puis Naines d'Elite, Jeunes Soldates…, les Jeunes Soldates Naines en dernier", () => {
    regler({ uniteDepartFlood: SN });
    expect(lire(`Armee.ordreFlood()`)).toEqual([
      ...Array.from({ length: 13 }, (_, k) => k + 1),
      JSN,
    ]);
    const armee = { [JSN]: 100, [SN]: 50, [NE]: 30, [JS]: 1000 };
    expect(repartir(armee, [60, 100])).toEqual([
      ligne({ [SN]: 50, [NE]: 10 }),
      ligne({ [NE]: 20, [JS]: 80 }),
    ]);
    // plus que les autres unités : les Jeunes Soldates Naines partent en dernier
    expect(repartir(armee, [1150])).toEqual([ligne({ [SN]: 50, [NE]: 30, [JS]: 1000, [JSN]: 70 })]);
    // sans Soldate Naine : l'unité suivante de l'armée
    expect(repartir({ [JSN]: 100, [NE]: 30 }, [40])).toEqual([ligne({ [NE]: 30, [JSN]: 10 })]);
  });

  test("à partir de la dernière unité : les Tueuses d'élite, puis toute l'armée dans l'ordre", () => {
    regler({ uniteDepartFlood: TUE });
    expect(lire(`Armee.ordreFlood()`)).toEqual([TUE, ...Array.from({ length: 13 }, (_, k) => k)]);
    expect(repartir({ [JSN]: 100, [SN]: 50, [TUE]: 20 }, [130])).toEqual([
      ligne({ [TUE]: 20, [JSN]: 100, [SN]: 10 }),
    ]);
  });

  test("une valeur gardée hors de la liste : l'ordre de l'armée", () => {
    for (const v of [-1, 14, 99, "abc"]) {
      regler({ uniteDepartFlood: v });
      expect(lire(`Armee.ordreFlood()`)).toEqual([...Array(14).keys()]);
    }
  });

  test("les unités gardées restent à la maison quel que soit l'ordre", () => {
    // antisondes gardées (1 + 50 de la première unité disponible, les Jeunes Soldates Naines)
    regler({
      uniteDepartFlood: SN,
      reserveFloodAuto: true,
      uniteAntisondeTerrain: 1,
      uniteAntisondeDome: 50,
    });
    const rep = repartir({ [JSN]: 100, [SN]: 50 }, [200], true);
    expect(rep).toEqual([ligne({ [SN]: 50, [JSN]: 49 })]);
  });

  test("le flood envoie ces unités : champs du formulaire d'attaque", () => {
    regler({ uniteDepartFlood: SN });
    const champs = lire<Record<string, number>>(`(() => {
      let a = new Armee();
      a.unite = new Array(14).fill(0);
      a.unite[${JSN}] = 100; a.unite[${SN}] = 50; a.unite[${JS}] = 10;
      a.floods = [70];
      a.repartirUniteFlood();
      return Armee.champsAttaque(a.repartition[0]);
    })()`);
    expect([champs.unite1, champs.unite2, champs.unite4]).toEqual([10, 50, 10]);
  });
});
