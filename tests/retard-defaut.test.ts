import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Retard au hasard de l'heure des chasses et floods partagés : 0 par défaut
 * pour tout le monde (règle du mainteneur, 21/11/2026). La 1.149.0 mettait les
 * chasses à 5 min ; tous les réglages étant enregistrés ensemble, ce 5 gardé
 * ne dit pas que le joueur l'a choisi : seul un réglage du champ fixe la
 * valeur des chasses. Depuis la 1.173.5 (règle du mainteneur, 09/12/2026) :
 * 30 min au plus (59 avant), un champ sans curseur.
 */
const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/lib/globalize_0.1.1.js",
    "js/lib/globalize-locale-fr.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/UnitesGardees.js",
    "js/boite/Boite.js",
    "js/class/Tutoriel.js",
    "js/boite/Parametres.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière"], NOM_UNITES = ["Ouvrières"], VERSION = "1.173.5";
   var Horloge = { maintenant: () => 0, serveur: () => moment(0) };`,
);

/** Retards lus au chargement, réglages enregistrés et choix noté donnés. */
const retards = (enregistres: object, choisi = false) =>
  page.lire<number[]>(`(() => {
    localStorage.clear();
    localStorage.setItem("outiiil_parametre", ${JSON.stringify(JSON.stringify(enregistres))});
    if (${choisi}) localStorage.setItem(CLE_DECALAGE_CHASSES_CHOISI, "1");
    let p = new Joueur({ pseudo: "Moi" }).getParametre().parametre;
    return [p["decalageChasses"].valeur, p["decalageFloods"].valeur];
  })()`);

describe("retard des heures partagées par défaut", () => {
  test("0 pour les chasses et les floods, quel que soit le rôle", () => {
    for (const role of [0, 1, 2, 3]) expect(retards({ role })).toEqual([0, 0]);
    expect(retards({})).toEqual([0, 0]);
  });

  test("5 min des chasses enregistré avec les autres réglages, sans avoir été choisi : remis à 0", () => {
    expect(retards({ role: 0, decalageChasses: 5 })).toEqual([0, 0]);
    expect(retards({ role: 3, decalageChasses: 5 })).toEqual([0, 0]);
  });

  test("réglé par le joueur : gardé", () => {
    expect(retards({ role: 3, decalageChasses: 12, decalageFloods: 7 }, true)).toEqual([12, 7]);
    expect(retards({ role: 0, decalageChasses: 5 }, true)).toEqual([5, 0]);
    // les floods n'ont jamais eu d'autre défaut que 0 : une valeur gardée a été choisie
    expect(retards({ decalageFloods: 9 })).toEqual([0, 9]);
  });

  test("au-delà de 30 min (59 au plus jusqu'à la 1.173.4) : ramené à 30", () => {
    expect(retards({ decalageChasses: 45, decalageFloods: 59 }, true)).toEqual([30, 30]);
    expect(retards({ decalageChasses: 30, decalageFloods: 31 }, true)).toEqual([30, 30]);
    expect(retards({ decalageChasses: -4, decalageFloods: "x" }, true)).toEqual([0, 0]);
  });

  test("un réglage du champ note le choix, pas celui d'un autre réglage", () => {
    const choisi = (id: string) =>
      page.lire<string | null>(`(() => {
        localStorage.clear();
        let j = (window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre());
        Joueur.suivreChoixDecalage();
        j.parametre[${JSON.stringify(id)}].sauvegarde();
        return localStorage.getItem(CLE_DECALAGE_CHASSES_CHOISI);
      })()`);
    expect(choisi("alertePonte")).toBeNull();
    expect(choisi("decalageChasses")).toBe("1");
  });
});

describe("Préférences → Général : un champ par retard, sans curseur", () => {
  const ouvrir = (enregistres: object = {}) =>
    page.lire(`(() => {
      localStorage.clear();
      localStorage.setItem("outiiil_parametre", ${JSON.stringify(JSON.stringify(enregistres))});
      localStorage.setItem(CLE_DECALAGE_CHASSES_CHOISI, "1");
      window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
      document.body.innerHTML = "<div id='o_boiteParametre'><div id='o_tabsParametreGeneral'></div></div>";
      window.boite = new BoiteParametre();
      boite.ongletGeneral();
      for (const p of ["decalageChasses", "decalageFloods"]) monProfil.parametre[p].ajouterEvent();
    })()`);
  const enregistre = () =>
    page.lire<number[]>(`(() => {
      let d = JSON.parse(localStorage.getItem("outiiil_parametre"));
      return [d.decalageChasses, d.decalageFloods];
    })()`);
  const saisir = (id: string, texte: string) =>
    page.lire(`$("#${id}").val(${JSON.stringify(texte)}).trigger("spinchange")`);

  test("deux champs « min », aucun curseur", () => {
    ouvrir({ decalageChasses: 12, decalageFloods: 59 });
    for (const id of ["decalageChasses", "decalageFloods"]) {
      expect(page.lire<boolean>(`$("#${id}").is("input")`)).toBe(true);
      expect(
        page.lire<boolean>(`$("#${id}").closest(".o_ligneParam").text().includes("min")`),
      ).toBe(true);
    }
    expect(
      page.lire<number>(
        `$("#o_tabsParametreGeneral .ui-slider, #o_tabsParametreGeneral .o_sliderParam").length`,
      ),
    ).toBe(0);
    expect(page.lire<string>(`$("#decalageChasses").val()`)).toBe("12");
    // 59 enregistré avant la 1.173.5 : affiché 30
    expect(page.lire<string>(`$("#decalageFloods").val()`)).toBe("30");
  });

  test("saisie : entière, de 0 à 30, enregistrée et réécrite dans le champ", () => {
    ouvrir();
    saisir("decalageChasses", "45");
    expect(page.lire<string>(`$("#decalageChasses").val()`)).toBe("30");
    saisir("decalageFloods", "12");
    expect(enregistre()).toEqual([30, 12]);
    saisir("decalageFloods", "-3");
    expect(page.lire<string>(`$("#decalageFloods").val()`)).toBe("0");
    expect(enregistre()).toEqual([30, 0]);
    saisir("decalageFloods", "7,6");
    expect(enregistre()).toEqual([30, 8]);
  });

  test("flèches : bornées à 0 et 30", () => {
    ouvrir({ decalageChasses: 30, decalageFloods: 0 });
    page.lire(`$("#decalageChasses").spinner("stepUp")`);
    page.lire(`$("#decalageFloods").spinner("stepDown")`);
    expect(page.lire<string>(`$("#decalageChasses").val()`)).toBe("30");
    expect(page.lire<string>(`$("#decalageFloods").val()`)).toBe("0");
    page.lire(`$("#decalageChasses").spinner("stepDown")`);
    expect(enregistre()[0]).toBe(29);
  });
});
