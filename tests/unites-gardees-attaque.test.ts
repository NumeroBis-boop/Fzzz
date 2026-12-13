import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";
import { readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Page d'attaque : unités gardées proposées aussi sous le formulaire d'attaque du
 * jeu (demande du mainteneur, 13/12/2026). Le champ Armée de chaque unité vaut
 * l'armée (colonnes Terrain, Fourmilière, Loge) moins les unités gardées ; les
 * autres unités ne s'ajoutent qu'avec la case « Ajouter d'autres unités à
 * garder ». Armée inventée, formulaire réduit à ce que lit l'extension (page
 * enregistrée du 24/11/2026).
 */
const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/lib/moment-duration-format.js",
    "js/lib/globalize_0.1.1.js",
    "js/lib/globalize-locale-fr.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/UnitesGardees.js",
    "js/page/Attaquer.js",
  ],
  `var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"],
     AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, TOAST_WARNING = {}, AttaqueLancee = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine", "Soldate Naine", "Naine d’Elite", "Jeune Soldate", "Soldate", "Concierge", "Concierge d’élite", "Artilleuse", "Artilleuse d’élite", "Soldate d’élite", "Tank", "Tank d’élite", "Tueuse", "Tueuse d’élite"],
     NOM_UNITES = ["Ouvrières", "Jeunes Soldates Naines", "Soldates Naines", "Naines d’Elites", "Jeunes Soldates", "Soldates", "Concierges", "Concierges d’élites", "Artilleuses", "Artilleuses d’élites", "Soldates d’élites", "Tanks", "Tanks d’élites", "Tueuses", "Tueuses d’élites"];`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

/** Formulaire du jeu ; `jsn` : valeur du champ Armée des JSN (le jeu y met toute l'armée). */
function ouvrir(reglages: object = {}, jsn = "36 210", compteARebours = false) {
  lire(`(() => {
    localStorage.clear();
    // préférences déjà au format des unités gardées « en plus » (sinon remises à 0)
    localStorage.setItem("fzzz_reserveEnPlus", "1");
    localStorage.setItem("outiiil_parametre", JSON.stringify(${JSON.stringify(reglages)}));
    window.monProfil = new Joueur({ pseudo: "Moi" }).getParametre();
    document.body.innerHTML = \`<form id="formulaireChoixArmee" action="ennemie.php?Attaquer=1" method="post">
      <fieldset><select id="lieu" name="lieu"><option value="1">Terrain de Chasse</option></select></fieldset>
      <fieldset><table id="tabChoixArmee"><tbody>
        <tr><th>Unités</th><th>Terrain</th><th>Fourmilière</th><th>Loge</th><th>Armée</th></tr>
        <tr><td>Jeune Soldate Naine</td><td>1</td><td>50</td><td>36 159</td><td><input type="tel" id="unite1" name="unite1" value="${jsn}"></td></tr>
        <tr><td>Soldate Naine</td><td></td><td></td><td></td><td></td></tr>
        <tr><td>Jeune Soldate</td><td></td><td></td><td>2 517</td><td><input type="tel" id="unite4" name="unite4" value="2 517"></td></tr>
      </tbody></table><input type="hidden" name="t" id="t" value="x">
      <center><input type="submit" name="ChoixArmee" value="Attaquer X !"></center></fieldset></form>\`;
    // ligne réservée au compte à rebours, posée par ajouterBoutons avant le bloc
    if (${compteARebours}) $("#formulaireChoixArmee fieldset:eq(1)").append("<p id='o_syncA' class='centre o_syncReserve'>&nbsp;</p>");
    window.p = Object.create(PageAttaquer.prototype);
    window.stats = 0;
    p.majStatistique = () => stats++;
    p.gardeesFormulaire();
  })()`);
}
const champs = () => lire<string[]>(`[$("#unite1").val(), $("#unite4").val()]`);
const cocher = (classe: string, coche: boolean) =>
  lire(`$("#o_jeuGardees .${classe}").prop("checked", ${coche}).trigger("change")`);

describe("unités gardées sous le formulaire d'attaque du jeu", () => {
  test("sous la ligne de retour, sans espace vide : la ligne réservée au compte à rebours passe sous le bloc ; un espace avant le Lanceur de Flood (demande du 13/12/2026)", () => {
    ouvrir({}, "36 210", true);
    expect(
      lire<string[]>(
        `$("#formulaireChoixArmee fieldset:eq(1)").children().slice(-3).map((i, e) => e.id || e.tagName).get()`,
      ),
    ).toEqual(["CENTER", "o_jeuGardees", "o_syncA"]);
    const css = readFileSync(join(__dirname, "..", "public", "css", "outiiil.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    expect(css).toMatch(/#o_jeuGardees \+ #o_syncA \{\s*margin: 0;\s*\}/);
    expect(css).toMatch(/#o_prepaFlood \{\s*margin-top: 24px;\s*\}/);
  });

  test("à l'ouverture : antisondes des préférences gardées, champs Armée de l'armée moins elles", () => {
    ouvrir();
    // 1 en terrain + 50 en dôme (préférences par défaut), de la première unité disponible
    expect(champs()).toEqual(["36 159", "2 517"]);
    expect(lire<string>(`$("#o_jeuGardees .o_gardeesNbAntisondes").text()`)).toBe(
      "(1 en terrain + 50 en dôme)",
    );
    expect(lire<number>(`stats`)).toBe(1);
    // dans le cadre « Armée » du jeu, sous son bouton ; ni liste ni lien vers les Préférences
    expect(
      lire<boolean>(
        `$("#formulaireChoixArmee fieldset:eq(1)").children().last().is("#o_jeuGardees")`,
      ),
    ).toBe(true);
    expect(
      lire<number>(`$("#o_jeuGardees .o_gardeesResultat, #o_jeuGardees .o_gardeesDefaut").length`),
    ).toBe(0);
    expect(lire<string>(`$("#o_jeuGardees .o_gardeesTete:first").text().trim()`)).toBe(
      "Unités gardées pour cette attaque :",
    );
  });

  test("antisondes décochées puis recochées : les champs suivent", () => {
    ouvrir();
    cocher("o_gardeesAntisondes", false);
    expect(champs()).toEqual(["36 210", "2 517"]);
    cocher("o_gardeesAntisondes", true);
    expect(champs()).toEqual(["36 159", "2 517"]);
    expect(lire<number>(`stats`)).toBe(3);
    // réglage de cette attaque seulement : les préférences ne changent pas
    expect(lire<boolean>(`monProfil.parametre.reserveFloodAuto.valeur`)).toBe(true);
  });

  test("autres unités seulement avec la case « Ajouter d'autres unités à garder »", () => {
    ouvrir();
    const visibles = () =>
      lire<string>(`$("#o_jeuGardees .o_gardeesAutres")[0].style.display`) != "none";
    expect(lire<boolean>(`$("#o_jeuGardees .o_gardeesAutresCoche").prop("checked")`)).toBe(false);
    expect(visibles()).toBe(false);
    cocher("o_gardeesAutresCoche", true);
    expect(visibles()).toBe(true);
    lire(`(() => {
      $("#o_jeuGardees .o_gardeesAjouter").trigger("click");
      $("#o_jeuGardees .o_gardeesUnite:first").val("4").trigger("change");
      $("#o_jeuGardees .o_gardeesNombre:first").spinner("value", 100);
    })()`);
    expect(champs()).toEqual(["36 159", "2 417"]);
    cocher("o_gardeesAutresCoche", false);
    expect(visibles()).toBe(false);
    expect(champs()).toEqual(["36 159", "2 517"]);
    cocher("o_gardeesAutresCoche", true);
    expect(champs()).toEqual(["36 159", "2 417"]);
  });

  test("armée lue dans les colonnes, pas dans les champs : un champ remis par le navigateur ne compte pas deux fois", () => {
    // rechargement : un navigateur peut remettre la valeur écrite par l'extension
    ouvrir({}, "36 159");
    expect(champs()).toEqual(["36 159", "2 517"]);
    // et ne la remettra plus
    expect(
      lire<string[]>(`[$("#unite1").attr("autocomplete"), $("#unite4").attr("autocomplete")]`),
    ).toEqual(["off", "off"]);
  });

  test("dans le formulaire du jeu : rien d'envoyé avec l'attaque, Entrée dans le bloc ne la lance pas", () => {
    ouvrir({ reserveFlood: 10, reserveFloodType: 4 });
    expect(lire<number>(`$("#o_jeuGardees").find("input, select").filter("[name]").length`)).toBe(
      0,
    );
    expect(
      lire<boolean>(`(() => {
        let e = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
        $("#o_jeuGardees .o_gardeesNombre:first")[0].dispatchEvent(e);
        return e.defaultPrevented;
      })()`),
    ).toBe(true);
    // préférences gardant 10 Jeunes Soldates : case cochée d'office, champ réduit
    expect(lire<boolean>(`$("#o_jeuGardees .o_gardeesAutresCoche").prop("checked")`)).toBe(true);
    expect(champs()).toEqual(["36 159", "2 507"]);
  });
});

describe("bloc des unités gardées hors de la page d'attaque : inchangé", () => {
  test("multi-flood, boîte Combat : liste et « + ajouter une unité » sans case ; Préférences sans liste", () => {
    ouvrir();
    const bloc = (options: string) =>
      lire<{ case: number; ajouter: number; liste: number; lien: number }>(`(() => {
        let $b = $(new UnitesGardees("o_essai", () => {}, ${options}).html());
        return {
          case: $b.find(".o_gardeesAutresCoche").length,
          ajouter: $b.find(".o_gardeesAjouter").length,
          liste: $b.find(".o_gardeesResultat").length,
          lien: $b.find(".o_gardeesDefaut").length,
        };
      })()`);
    expect(bloc("{}")).toEqual({ case: 0, ajouter: 1, liste: 1, lien: 1 });
    expect(bloc("{ lienPreferences: false }")).toEqual({ case: 0, ajouter: 1, liste: 1, lien: 0 });
    expect(bloc("{ titre: null, preferences: true }")).toEqual({
      case: 0,
      ajouter: 1,
      liste: 0,
      lien: 0,
    });
  });
});

describe("ordre à l'ouverture de la page d'attaque", () => {
  test("l'armée du Lanceur de Flood est lue dans les champs avant que le bloc ne les réécrive", () => {
    const source = require("node:fs").readFileSync(
      require("node:path").join(__dirname, "..", "public", "js", "page", "Attaquer.js"),
      "utf8",
    );
    const executer = source.slice(
      source.indexOf("  executer() {"),
      source.indexOf("  extraitArmee() {"),
    );
    const lecture = executer.indexOf("this._armee = new Armee({ unite: this.extraitArmee() })");
    const bloc = executer.indexOf("this.gardeesFormulaire();");
    expect(lecture).toBeGreaterThan(0);
    expect(bloc).toBeGreaterThan(lecture);
    // après les boutons : le bloc va sous eux et sous la ligne réservée au compte à rebours
    expect(bloc).toBeGreaterThan(executer.indexOf("this.ajouterBoutons();"));
  });
});
