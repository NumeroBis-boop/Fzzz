import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Sonde et antisondes par défaut (mainteneur, 06/12/2026) : 1 en terrain et 50
 * en dôme de la première unité disponible, sonde de 100 de la première unité
 * disponible. Tous les réglages étant enregistrés ensemble, les anciens défauts
 * (0 en dôme, sonde de 1 Jeune Soldate Naine) passent aux nouveaux une fois par
 * navigateur ; l'unité de sonde devient un indice de NOM_UNITE (0 : la première
 * disponible), l'ancien indice comptant sans l'ouvrière.
 */
const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine", "Soldate Naine", "Naine d’Elite"],
     NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines", "Soldates Naines", "Naines d’Elite"];`,
);

type Lu = { unite: number; quantite: number; dome: number; terrain: number; stocke: any };
function charger(enregistre: object | null, passageFait = false) {
  return page.lire<Lu>(`(() => {
    localStorage.clear();
    if (${passageFait}) localStorage.setItem("fzzz_defautsSondes", "1");
    let r = ${JSON.stringify(enregistre)};
    if (r) localStorage.setItem("outiiil_parametre", JSON.stringify(r));
    let p = new Joueur({ pseudo: "Moi" }).getParametre().parametre;
    return {
      unite: Number(p.sondeUnite.valeur),
      quantite: Number(p.sondeQuantite.valeur),
      dome: Number(p.uniteAntisondeDome.valeur),
      terrain: Number(p.uniteAntisondeTerrain.valeur),
      stocke: JSON.parse(localStorage.getItem("outiiil_parametre") || "null"),
    };
  })()`);
}

describe("sonde et antisondes par défaut", () => {
  test("rien d'enregistré : 1 en terrain, 50 en dôme, sonde de 100 de la première disponible", () => {
    expect(charger(null)).toMatchObject({ unite: 0, quantite: 100, dome: 50, terrain: 1 });
  });

  test("anciens défauts enregistrés : nouveaux défauts, une fois", () => {
    const lu = charger({
      sondeUnite: 0,
      sondeQuantite: 1,
      uniteAntisondeDome: 0,
      uniteAntisondeTerrain: 1,
    });
    expect(lu).toMatchObject({ unite: 0, quantite: 100, dome: 50, terrain: 1 });
    expect(lu.stocke).toMatchObject({ sondeUnite: 0, sondeQuantite: 100, uniteAntisondeDome: 50 });
    // rechoisis après le passage : ils restent
    expect(charger({ sondeQuantite: 1, uniteAntisondeDome: 0 }, true)).toMatchObject({
      quantite: 1,
      dome: 0,
    });
  });

  test("une unité de sonde choisie garde son unité ; d'autres nombres restent", () => {
    // ancien indice 1 (sans l'ouvrière) : Soldate Naine, NOM_UNITE[2]
    expect(charger({ sondeUnite: 1, sondeQuantite: 25, uniteAntisondeDome: 7 })).toMatchObject({
      unite: 2,
      quantite: 25,
      dome: 7,
    });
    expect(charger({ sondeUnite: "2" }).unite).toBe(3);
    // déjà au nouveau sens : pas décalée une seconde fois
    expect(charger({ sondeUnite: 2 }, true).unite).toBe(2);
  });
});
