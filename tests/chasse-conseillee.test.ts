import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Réglage conseillé du lanceur de chasses (règle du mainteneur, 05/12/2026) :
 * pour les joueurs de la ligne « Chasseurs » des réglages de l'alliance, Ratio
 * en Auto et pertes acceptées fixées à 40 %, posés une fois par navigateur ;
 * ce que le joueur change ensuite reste. Pseudos inventés.
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/SimulationChasse.js",
    "js/class/LanceurChasse.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, TOAST_INFO = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"], NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines"];
   var heure = 1764900000000;
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure) };
   var monProfil = { pseudo: "Alpha" };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const listes = (chasseurs: string[]) =>
  lire(
    `localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { chasseurs: ${JSON.stringify(chasseurs)} } }))`,
  );
const reglages = () => lire<any>(`LanceurChasse.reglages()`);
const garder = (r: object) =>
  lire(`localStorage.setItem("fzzz_lanceurChasse", ${JSON.stringify(JSON.stringify(r))})`);

describe("réglage conseillé aux chasseurs de la liste", () => {
  beforeEach(() => lire(`localStorage.clear(); monProfil = { pseudo: "Alpha" }`));

  test("rien de mémorisé : Ratio en Auto, pertes acceptées fixées à 40", () => {
    listes(["alpha"]);
    const r = reglages();
    expect(r.auto).toEqual({ ratio: true, budget: false });
    expect(r.budget).toBe(40);
    expect(r.intervalle).toBe(2);
    expect(lire(`localStorage.getItem("fzzz_reglageChasseConseille")`)).toBe("1");
  });

  test("réglages déjà mémorisés : seuls le Ratio et les pertes changent", () => {
    listes(["Alpha"]);
    garder({
      auto: { ratio: false, budget: true },
      ratio: 8,
      budget: 25,
      intervalle: 30,
      marge: 1.5,
      reequilibrer: false,
      jsn: 100,
    });
    const r = reglages();
    expect(r.auto).toEqual({ ratio: true, budget: false });
    expect(r.budget).toBe(40);
    expect([r.ratio, r.intervalle, r.marge, r.reequilibrer, r.jsn]).toEqual([
      8,
      30,
      1.5,
      false,
      100,
    ]);
  });

  test("une seule fois : ce que le joueur change ensuite reste", () => {
    listes(["Alpha"]);
    reglages();
    garder({ auto: { ratio: false, budget: true }, ratio: 9, budget: 30 });
    expect(reglages().auto).toEqual({ ratio: false, budget: true });
    expect(reglages().budget).toBe(30);
  });

  test("hors liste, ou réglages de l'alliance pas encore lus : rien, posé à la première lecture", () => {
    let r = reglages();
    expect(r.auto).toEqual({ ratio: false, budget: true });
    expect(r.budget).toBe(30);
    expect(lire(`localStorage.getItem("fzzz_reglageChasseConseille")`)).toBeNull();
    listes(["Bravo"]);
    expect(reglages().auto).toEqual({ ratio: false, budget: true });
    listes(["Bravo", "Alpha"]);
    expect(reglages().auto).toEqual({ ratio: true, budget: false });
  });
});
