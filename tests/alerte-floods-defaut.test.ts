import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Délai par défaut de l'alerte des floods sur moi (page Ressources) : 3 h
 * (mainteneur, 02/12/2026). Tous les réglages étant enregistrés ensemble,
 * l'ancien défaut, 1 h, passe à 3 h une fois par navigateur ; un autre choix,
 * ou 1 h choisie après ce passage, reste.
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
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"], NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines"];`,
);

// délai (rang dans ALERTE_FLOODS_HEURES) lu au chargement
function delai(enregistre: object | null, passageFait = false) {
  return page.lire<{ heures: number; stockee: number | null; marque: string | null }>(`(() => {
    localStorage.clear();
    if (${passageFait}) localStorage.setItem("fzzz_alerteFloods3h", "1");
    let r = ${JSON.stringify(enregistre)};
    if (r) localStorage.setItem("outiiil_parametre", JSON.stringify(r));
    window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
    let stocke = JSON.parse(localStorage.getItem("outiiil_parametre") || "null");
    return {
      heures: ALERTE_FLOODS_HEURES[Number(monProfil.parametre.alerteFloods.valeur)],
      stockee: stocke && stocke.alerteFloods != null ? ALERTE_FLOODS_HEURES[Number(stocke.alerteFloods)] : null,
      marque: localStorage.getItem("fzzz_alerteFloods3h"),
    };
  })()`);
}

describe("alerte des floods : 3 h par défaut", () => {
  test("rien d'enregistré : 3 h", () => {
    expect(delai(null)).toMatchObject({ heures: 3, marque: "1" });
  });

  test("1 h enregistrée (l'ancien défaut) : passe à 3 h, une fois", () => {
    expect(delai({ alerteFloods: 1, methodeFlood: 3 })).toEqual({
      heures: 3,
      stockee: 3,
      marque: "1",
    });
    // valeur d'une liste lue comme texte
    expect(delai({ alerteFloods: "1" }).heures).toBe(3);
    // rechoisie après le passage : elle reste
    expect(delai({ alerteFloods: 1 }, true).heures).toBe(1);
  });

  test("un autre délai, choisi exprès : gardé", () => {
    expect(delai({ alerteFloods: 0 }).heures).toBe(0.5);
    expect(delai({ alerteFloods: 8 }).heures).toBe(24);
    expect(delai({ alerteFloods: 2 }).heures).toBe(2);
  });
});
