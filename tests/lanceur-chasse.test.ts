import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Le lanceur de chasses de la page Ressources, dans le DOM : les deux usages
 * principaux (difficulté choisie, pertes acceptées), les verrous entre les
 * cases Auto, le clic qui fixe un champ, l'heure de retour, les réglages
 * mémorisés et le verrou de lancement quand l'armée simulée n'est pas la vraie.
 * Rien ne part : Armee.posterChasse n'est jamais appelé.
 */
const page = creerPage(
  [
    "js/lib/globalize_0.1.1.js",
    "js/lib/globalize-locale-fr.js",
    "js/lib/moment-duration-format.js",
    "js/lib/jquery-ui_1.12.1.js",
    "js/lib/jquery-datetimepicker_1.6.3.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/Armee.js",
    "js/class/Combat.js",
    "js/class/SimulationChasse.js",
    "js/class/LanceurChasse.js",
    "js/boite/ImportArmee.js",
    "js/page/PartageChasses.js",
    "js/page/Ressource.js",
    "js/content.js",
  ],
  `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
   var Horloge = { serveur: () => moment(), maintenant: () => Date.now() };
   // export automatique des chasses : clics notés, exports demandés
   var ExportAuto = { notes: 0, exports: 0, noterChasse() { this.notes++; }, lancer() { this.exports++; } };
   document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div><span id='pseudo'>Test</span><span id='tag_alliance'>OUAF</span><span id='quantite_tdc'>1000000</span><div id='boite_tdc'>TdC</div>";`,
);

const ARMEE = "5000000 jsn, 400000 sn, 100000 ne, 50000 js, 20000 s, 30000 a, 2000 tk, 1000 tu";

/** Un lanceur neuf sur la page, avec le profil et l'armée du test ; `avant` s'exécute entre les deux. */
function creerLanceur(avant = "") {
  page.lire(`
    localStorage.removeItem("fzzz_affichage_lanceurChasse");
    $("#o_prepaChasse").remove();
    var monProfil = new Joueur({
      pseudo: "Test",
      niveauRecherche: [15, 8, 10, 0, 0, 8, 0, 0, 0, 0],
      niveauConstruction: [0, 0, 0, 20, 10, 0, 0, 0, 0, 0, 0, 0, 0],
    });
    ${avant}
    var armee = new Armee().parseArmee(${JSON.stringify(ARMEE)});
    armee._nbrJSN = armee.unite[0];
    var lanceur = new LanceurChasse(armee, 9).afficher($("#boite_tdc"));
  `);
}
const lire = <T = any>(expr: string) => page.lire<T>(expr);
const valeur = (id: string) => lire<number>(`$("#${id}").spinner("value")`);
const coche = (id: string) => lire<boolean>(`$("#${id}").is(":checked")`);
const cocher = (id: string, etat: boolean) =>
  lire(`$("#${id}").prop("checked", ${etat}).trigger("change")`);
const saisir = (id: string, v: number) =>
  lire(`$("#${id}").spinner("value", ${v}); $("#${id}").trigger("input")`);
const plan = () =>
  lire(`JSON.parse(JSON.stringify({ ...lanceur._simu, chasses: lanceur._simu.chasses.length }))`);
const reglages = () => JSON.parse(lire<string>(`localStorage.getItem("fzzz_lanceurChasse")`));

beforeEach(() => {
  lire(`localStorage.removeItem("fzzz_lanceurChasse")`);
  creerLanceur();
});

describe("lanceur : difficulté choisie (défaut)", () => {
  test("nombre et terrain calculés au meilleur rendement, le reste affiché", () => {
    expect(coche("o_chasseDiffAuto")).toBe(false);
    expect(valeur("o_chasseDiff")).toBe(9);
    for (const id of [
      "o_chasseNbrAuto",
      "o_chasseTDCRepAuto",
      "o_chasseBudgetAuto",
      "o_chasseRendementAuto",
    ])
      expect(coche(id)).toBe(true);
    const p = plan();
    expect(p.limite).toBe("ratio");
    expect(p.ratio).toBeGreaterThanOrEqual(9);
    expect(p.nombre).toBeGreaterThanOrEqual(1);
    expect(p.nombre).toBeLessThanOrEqual(9);
    expect(valeur("o_chasseNbr")).toBe(p.nombre);
    expect(valeur("o_chasseTDCRep")).toBe(p.terrain);
    expect(valeur("o_chasseBudget")).toBeCloseTo(Math.round(p.budget * 1000) / 10, 5);
    expect(valeur("o_chasseRendement")).toBe(Math.round(p.rendement * 3600));
    expect(lire(`$("#o_chasseDateArrivee").val()`)).toMatch(/^\d\d-\d\d-\d{4} \d\d:\d\d$/);
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(false);
    expect(lire(`$("#o_simulationChasse tr").length`)).toBe(p.nombre + 1);
    // la cible est le rendement
    expect(lire(`$("#o_chasseCibleRendement")[0].style.display`)).not.toBe("none");
    expect(lire(`$("#o_chasseCiblePertes")[0].style.display`)).toBe("none");
  });

  test("difficulté saisie entre deux valeurs de référence : gardée, référence du dessous", () => {
    saisir("o_chasseDiff", 8.3);
    expect(valeur("o_chasseDiff")).toBe(8.3);
    const p = plan();
    expect(p.ratio).toBeGreaterThanOrEqual(8.3);
    expect(lire(`$("#o_chasseDiffRep").text()`)).toMatch(/Rep10% : \d+ %/);
  });

  test("un clic sur un champ calculé le fixe à la valeur affichée", () => {
    const n = valeur("o_chasseNbr");
    lire(`$("#o_chasseNbr").trigger("focus")`);
    expect(coche("o_chasseNbrAuto")).toBe(false);
    expect(valeur("o_chasseNbr")).toBe(n);
    expect(lire(`$("#o_chasseNbr").prop("readonly")`)).toBe(false);
    expect(plan().nombre).toBe(n);
  });

  test("nombre et terrain fixés : le reste passe en Auto et se verrouille", () => {
    cocher("o_chasseNbrAuto", false);
    cocher("o_chasseTDCRepAuto", false);
    for (const id of ["o_chasseDiffAuto", "o_chasseBudgetAuto", "o_chasseRendementAuto"]) {
      expect(coche(id)).toBe(true);
      expect(lire(`$("#${id}").prop("disabled")`)).toBe(true);
    }
    expect(plan().limite).toBe("fixe");
    expect(lire(`$("#o_chasseCibleRendement")[0].style.display`)).toBe("none");
    // un clic sur un champ verrouillé ne le fixe pas
    lire(`$("#o_chasseBudget").trigger("focus")`);
    expect(coche("o_chasseBudgetAuto")).toBe(true);
    // déverrouillé : sans coût fixé, la difficulté redevient fixée
    cocher("o_chasseNbrAuto", true);
    expect(coche("o_chasseDiffAuto")).toBe(false);
    expect(lire(`$("#o_chasseDiffAuto").prop("disabled")`)).toBe(false);
  });

  test("heure de retour saisie : fixe le terrain par chasse", () => {
    // à 1 M cm² et vitesse 8, une chasse dure au moins 5 jours : retour dans 6 jours
    const dans = lire<string>(`moment().add(6, "days").format("DD-MM-YYYY HH:mm")`);
    lire(`$("#o_chasseDateArrivee").val(${JSON.stringify(dans)}).trigger("change")`);
    expect(coche("o_chasseTDCRepAuto")).toBe(false);
    const terrain = valeur("o_chasseTDCRep"),
      attendu = lire<number>(`Math.round(6 * 86400 / Math.pow(0.9, 8) - 1000000)`);
    // l'heure est à la minute : 60 s / 0,9^8 = 139 cm² d'écart possible
    expect(Math.abs(terrain - attendu)).toBeLessThanOrEqual(140);
    expect(plan().terrain).toBe(terrain);
    expect(plan().limite).toBe("terrain");
  });
});

describe("lanceur : pertes acceptées", () => {
  test("difficulté Auto fixe les pertes acceptées à la valeur mémorisée (30 %)", () => {
    cocher("o_chasseDiffAuto", true);
    expect(coche("o_chasseBudgetAuto")).toBe(false);
    expect(valeur("o_chasseBudget")).toBe(30);
    const p = plan();
    expect(["budget", "plancher"]).toContain(p.limite);
    expect(p.ratio).toBeGreaterThanOrEqual(7.2);
    if (!p.plafonne) expect(p.budget).toBeLessThanOrEqual(0.3);
    expect(valeur("o_chasseDiff")).toBeCloseTo(Math.round(p.ratio * 100) / 100, 5);
    expect(lire(`$("#o_chasseBudgetInfo").text()`)).toContain("JSN / jour");
  });

  test("pertes acceptées saisies : respectées au plus juste", () => {
    cocher("o_chasseDiffAuto", true);
    saisir("o_chasseBudget", 10);
    const p = plan();
    expect(p.limite).toBe("budget");
    expect(p.budget).toBeLessThanOrEqual(0.1);
    expect(p.budget).toBeGreaterThan(0.08);
  });

  test("remettre les pertes en Auto sans autre coût refixe la difficulté", () => {
    cocher("o_chasseDiffAuto", true);
    cocher("o_chasseBudgetAuto", true);
    expect(coche("o_chasseDiffAuto")).toBe(false);
    expect(plan().limite).toBe("ratio");
  });

  test("rendement fixé : la cible devient les pertes", () => {
    const r = valeur("o_chasseRendement");
    cocher("o_chasseRendementAuto", false);
    saisir("o_chasseRendement", Math.round(r * 0.8));
    const p = plan();
    expect(p.limite).toBe("rendement");
    expect(p.rendement * 3600).toBeGreaterThanOrEqual(Math.round(r * 0.8));
    expect(lire(`$("#o_chasseCiblePertes")[0].style.display`)).not.toBe("none");
  });
});

describe("lanceur : réglages mémorisés", () => {
  test("mode et valeurs stables reviennent, le reste repart en Auto", () => {
    cocher("o_chasseDiffAuto", true);
    saisir("o_chasseBudget", 12);
    cocher("o_chasseNbrAuto", false);
    saisir("o_chasseNbr", 2);
    lire(`$("#o_chasseInt").val("60").trigger("change")`);
    saisir("o_chasseMarge", 1.5);
    const r = reglages();
    expect(r.auto).toEqual({ ratio: true, budget: false });
    expect(r.budget).toBe(12);
    expect(r.intervalle).toBe(60);
    expect(r.marge).toBe(1.5);
    expect(r.nombre).toBeUndefined();
    creerLanceur();
    expect(coche("o_chasseDiffAuto")).toBe(true);
    expect(coche("o_chasseBudgetAuto")).toBe(false);
    expect(valeur("o_chasseBudget")).toBe(12);
    expect(coche("o_chasseNbrAuto")).toBe(true);
    expect(lire(`$("#o_chasseInt").val()`)).toBe("60");
    expect(valeur("o_chasseMarge")).toBe(1.5);
    expect(plan().limite).toBe("budget");
  });

  test("intervalles « Minimal » (0) et 1 seconde : proposés, mémorisés et restaurés ; 2 secondes par défaut", () => {
    expect(lire(`$("#o_chasseInt").val()`)).toBe("2");
    expect(lire(`$("#o_chasseInt option").map((i, o) => o.value).get().join()`)).toBe(
      "0,1,2,30,60,120",
    );
    lire(`$("#o_chasseInt").val("0").trigger("change")`);
    expect(reglages().intervalle).toBe(0);
    creerLanceur();
    expect(lire(`$("#o_chasseInt").val()`)).toBe("0");
    expect(lire(`$("#o_chasseInt option:selected").text()`)).toBe("Minimal");
    lire(`$("#o_chasseInt").val("1").trigger("change")`);
    expect(reglages().intervalle).toBe(1);
    creerLanceur();
    expect(lire(`$("#o_chasseInt").val()`)).toBe("1");
  });
});

describe("lanceur : terrain à l'arrivée", () => {
  test("par défaut le TdC courant, au plus le paramètre tdcArriveeMax (2 000 000)", () => {
    lire(`$("#quantite_tdc").text("2500000")`);
    creerLanceur();
    expect(valeur("o_chasseTDCDep")).toBe(2000000);
    creerLanceur(`monProfil.parametre["tdcArriveeMax"].valeur = 3000000;`);
    expect(valeur("o_chasseTDCDep")).toBe(2500000);
    expect(plan().difficulte).toBeCloseTo(
      lire(
        `SimulationChasse.difficulteTotale(2500000, lanceur._simu.terrain, lanceur._simu.nombre)`,
      ),
      6,
    );
    lire(`$("#quantite_tdc").text("1000000")`);
  });
});

describe("lanceur : armée et niveaux utilisés", () => {
  test("préremplis avec le compte, lancement possible", () => {
    expect(lire(`$("input[name='o_cpUnite'][data-i='0']").spinner("value")`)).toBe(5000000);
    expect(valeur("o_cpArmes")).toBe(10);
    expect(valeur("o_cpVitesse")).toBe(8);
    expect(valeur("o_cpTdcLancement")).toBe(1000000);
    expect(valeur("o_cpPlaces")).toBe(9);
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(false);
  });

  test("modifiés : lancement possible, mais sur confirmation qui liste les écarts", () => {
    lire(`$("#o_cpArmes").spinner("value", 12); $("#o_cpArmes").trigger("input")`);
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(false);
    expect(lire(`$("#o_chasseAlerte").text()`)).toContain("demandera confirmation");
    // refus : rien ne part ; les unités saisies au-delà du stock sont signalées
    lire(`$("input[name='o_cpUnite'][data-i='0']").spinner("value", 6000000).trigger("input")`);
    const message = lire<string>(`lanceur._confirmationModifies()`);
    expect(message).toContain("Armes : 12 au lieu de 10");
    expect(message).toContain("le jeu refusera");
    lire(
      `window.confirm = () => false; window.envois = 0; Armee.posterChasse = () => { window.envois++; return Promise.resolve(""); };`,
    );
    const notes = lire<number>(`ExportAuto.notes`);
    lire(`$("#o_chasseEnvoyer").trigger("click")`);
    expect(lire(`window.envois`)).toBe(0);
    // confirmation refusée : rien n'est lancé, rien n'est noté pour l'export automatique
    expect(lire(`ExportAuto.notes`)).toBe(notes);
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(false);
    expect(plan().attArmee).toBeCloseTo(
      lire(`SimulationChasse.attaqueArmee(lanceur._parametres().unites, 12)`),
      6,
    );
    lire(`$("#o_chasseParamRetablir").trigger("click")`);
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(false);
    expect(valeur("o_cpArmes")).toBe(10);
  });

  test("JSN gardées : retirées de l'armée envoyée", () => {
    saisir("o_chasseJSN", 100000);
    const jsn = lire<number>(`lanceur._armee.repartition.reduce((s, u) => s + u[0], 0)`);
    expect(jsn).toBeLessThanOrEqual(4900000);
  });
});

describe("lanceur : saisie décimale à la française", () => {
  test("« 7,2 » vaut 7.2, pas 72", () => {
    lire(`$("#o_chasseDiff").val("7,2").trigger("input")`);
    expect(valeur("o_chasseDiff")).toBe(7.2);
    expect(plan().ratio).toBeGreaterThanOrEqual(7.2);
    expect(plan().ratio).toBeLessThan(7.5);
  });

  test("« 7, » en cours de saisie vaut 7, le champ n'est pas vidé", () => {
    lire(`$("#o_chasseDiff").val("7,").trigger("input")`);
    expect(valeur("o_chasseDiff")).toBe(7);
    expect(lire(`$("#o_chasseDiff").val()`)).toBe("7,");
  });
});

describe("lanceur : saisie décimale caractère par caractère", () => {
  const champ = (id: string) => lire<string>(`$("#${id}").val()`);
  const frappe = (id: string, texte: string) =>
    lire(`$("#${id}").val(${JSON.stringify(texte)}).trigger("input")`);

  test("« 7.5 » : le point n'est pas effacé en cours de frappe", () => {
    for (const t of ["7", "7.", "7.5"]) frappe("o_chasseDiff", t);
    expect(champ("o_chasseDiff")).toBe("7.5");
    expect(valeur("o_chasseDiff")).toBe(7.5);
    expect(plan().ratio).toBeGreaterThanOrEqual(7.5);
  });

  test("« 7,5 » : la virgule reste, la frappe continue", () => {
    for (const t of ["7", "7,", "7,5"]) frappe("o_chasseDiff", t);
    expect(champ("o_chasseDiff")).toBe("7,5");
    expect(valeur("o_chasseDiff")).toBe(7.5);
  });

  test("« 7.05 » : le zéro intermédiaire tient", () => {
    for (const t of ["7", "7.", "7.0", "7.05"]) frappe("o_chasseDiff", t);
    expect(valeur("o_chasseDiff")).toBe(7.05);
  });

  test("hors bornes : ramené au minimum ; budget et marge pareil", () => {
    frappe("o_chasseDiff", "0");
    expect(champ("o_chasseDiff")).toBe("1");
    cocher("o_chasseBudgetAuto", false);
    for (const t of ["2", "2.", "2.5"]) frappe("o_chasseBudget", t);
    expect(valeur("o_chasseBudget")).toBe(2.5);
    for (const t of ["1", "1.", "1.5"]) frappe("o_chasseMarge", t);
    expect(valeur("o_chasseMarge")).toBe(1.5);
    expect(reglages().marge).toBe(1.5);
  });

  test("champ vidé : rien n'explose, la valeur vaut 0 en attendant", () => {
    frappe("o_chasseDiff", "");
    expect(champ("o_chasseDiff")).toBe("");
    expect(valeur("o_chasseDiff")).toBeNull();
  });
});

describe("lanceur : navigateur en français (toLocaleString donne « 9,1 »)", () => {
  // le navigateur formate 9.1 en « 9,1 » ; les champs décimaux ne doivent
  // pas passer par là (Globalize relit « 9,1 » comme 91 en culture « en »)
  const enFrancais = (code: string) =>
    lire(`(() => {
      const natif = Number.prototype.toLocaleString;
      Number.prototype.toLocaleString = function () { return new Intl.NumberFormat("fr-FR").format(this); };
      try { ${code} } finally { Number.prototype.toLocaleString = natif; }
    })()`);

  test("les flèches du ratio avancent d'un dixième, pas d'un facteur dix", () => {
    enFrancais(`$("#o_chasseDiff").spinner("stepUp"); $("#o_chasseDiff").spinner("stepUp");`);
    expect(valeur("o_chasseDiff")).toBeCloseTo(9.2, 5);
    expect(lire(`$("#o_chasseDiff").val()`)).toBe("9,2");
  });

  test("budget et marge : même chose", () => {
    cocher("o_chasseBudgetAuto", false);
    enFrancais(`for (const id of ["#o_chasseBudget", "#o_chasseMarge"]) {
      $(id).spinner("value", 2); $(id).spinner("stepUp");
    }`);
    expect(valeur("o_chasseBudget")).toBeCloseTo(2.1, 5);
    expect(valeur("o_chasseMarge")).toBeCloseTo(2.1, 5);
  });

  test("ratio de référence choisi dans la liste et ratio Auto : relus tels quels", () => {
    enFrancais(`$("#o_chasseDiffMenu .o_chasseDiffItem").eq(1).trigger("click")`);
    expect(valeur("o_chasseDiff")).toBe(
      lire(`parseFloat($("#o_chasseDiffMenu .o_chasseDiffItem").eq(1).data("ratio"))`),
    );
    enFrancais(`$("#o_chasseDiffAuto").prop("checked", true).trigger("change")`);
    expect(valeur("o_chasseDiff")).toBeCloseTo(Math.round(plan().ratio * 100) / 100, 5);
  });

  test("les entiers gardent leur séparateur de milliers et se relisent", () => {
    cocher("o_chasseRendementAuto", false);
    enFrancais(
      `$("#o_chasseRendement").spinner("value", 1443); $("#o_chasseRendement").trigger("input")`,
    );
    expect(valeur("o_chasseRendement")).toBe(1443);
  });

  test("navigateur allemand (« 1.804 ») : les entiers se relisent aussi", () => {
    lire(`(() => {
      const natif = Number.prototype.toLocaleString;
      Number.prototype.toLocaleString = function () { return new Intl.NumberFormat("de-DE").format(this); };
      try {
        $("#o_chasseTDCDep").spinner("value", 1804000); $("#o_chasseTDCDep").trigger("input");
        $("#o_chasseTDCDep").spinner("stepUp");
      } finally { Number.prototype.toLocaleString = natif; }
    })()`);
    expect(valeur("o_chasseTDCDep")).toBe(1804001);
    expect(lire(`$("#o_chasseTDCDep").val()`)).toBe("1 804 001");
  });
});

describe("lanceur : nombres entiers affichés avec séparateur de milliers", () => {
  test("« 1 443 » dans Rendement vaut 1443, quelle que soit la langue du navigateur", () => {
    cocher("o_chasseRendementAuto", false);
    saisir("o_chasseRendement", 1443);
    expect(lire(`$("#o_chasseRendement").val()`)).toBe("1 443");
    expect(valeur("o_chasseRendement")).toBe(1443);
    expect(plan().rendement * 3600).toBeGreaterThanOrEqual(1443);
  });
});

describe("lanceur : réglages par défaut", () => {
  test("oublie les réglages mémorisés et revient à l'état initial", () => {
    cocher("o_chasseDiffAuto", true);
    saisir("o_chasseBudget", 12);
    saisir("o_chasseMarge", 1.5);
    expect(reglages().budget).toBe(12);
    expect(lire(`$("#o_chasseReglagesDefaut").text()`)).toBe("Réinitialiser les réglages");
    lire(`$("#o_chasseReglagesDefaut").trigger("click")`);
    expect(lire(`localStorage.getItem("fzzz_lanceurChasse")`)).toBeNull();
    expect(coche("o_chasseDiffAuto")).toBe(false);
    expect(valeur("o_chasseDiff")).toBe(9);
    expect(coche("o_chasseBudgetAuto")).toBe(true);
    expect(valeur("o_chasseMarge")).toBe(2);
    expect(plan().limite).toBe("ratio");
    expect(lire(`$("#o_chasseRendementInfo").text()`)).toMatch(/cm² \/ jour$/);
  });
});

describe("lanceur : plusieurs instances dans la page", () => {
  test("second lanceur préfixé à côté du premier : ids distincts, calculs indépendants", () => {
    lire(`
      $("#o_tabsChasse3").remove();
      $("body").append("<div id='o_tabsChasse3'></div>");
      var armee2 = new Armee().parseArmee("300000 jsn, 20000 sn");
      armee2._nbrJSN = armee2.unite[0];
      var simu = new LanceurChasse(armee2, 4, { prefixe: "s_", cadre: false }).afficher($("#o_tabsChasse3"), "append");
    `);
    expect(lire(`$("#o_chasseNbr").length`)).toBe(1);
    expect(lire(`$("#s_o_chasseNbr").length`)).toBe(1);
    expect(lire(`$("#s_o_prepaChasse").hasClass("boite_amelioration")`)).toBe(false);
    expect(lire(`$("#s_o_prepaChasse h2").length`)).toBe(0);
    expect(lire(`$("#s_o_chasseEnvoyer").length`)).toBe(1);
    expect(lire(`$("#o_chasseEnvoyer").length`)).toBe(1);
    expect(lire(`simu._simu.attArmee`)).not.toBe(lire(`lanceur._simu.attArmee`));
    // une action dans la simulation ne touche pas le lanceur
    lire(`$("#s_o_chasseNbr").trigger("focus")`);
    expect(lire(`$("#s_o_chasseNbrAuto").is(":checked")`)).toBe(false);
    expect(coche("o_chasseNbrAuto")).toBe(true);
    lire(`$("#s_o_cpArmes").spinner("value", 12); $("#s_o_cpArmes").trigger("input")`);
    expect(lire(`$("#s_o_chasseAlerte").text()`)).toContain("demandera confirmation");
    expect(lire(`$("#o_chasseAlerte").text()`)).not.toContain("demandera confirmation");
    lire(`$("#o_tabsChasse3").remove()`);
  });
});

describe("lanceur : liste des ratios de référence", () => {
  test("le bouton ▾ ouvre la liste, un choix remplit et fixe la difficulté", () => {
    cocher("o_chasseDiffAuto", true);
    expect(lire(`$("#o_chasseDiffMenu")[0].style.display`)).toBe("none");
    lire(`$("#o_chasseDiffBouton").trigger("click")`);
    expect(lire(`$("#o_chasseDiffMenu")[0].style.display`)).not.toBe("none");
    expect(lire(`$("#o_chasseDiffMenu .o_chasseDiffItem").length`)).toBe(13);
    expect(lire(`$("#o_chasseDiffMenu .o_chasseDiffItem[data-ratio='7.5']").text()`)).toMatch(
      /^7,5 → Rep10% : (\d+,\d\d|< 20) %$/,
    );
    lire(`$("#o_chasseDiffMenu .o_chasseDiffItem[data-ratio='7.5']").trigger("click")`);
    expect(lire(`$("#o_chasseDiffMenu")[0].style.display`)).toBe("none");
    expect(valeur("o_chasseDiff")).toBe(7.5);
    expect(coche("o_chasseDiffAuto")).toBe(false);
    expect(plan().limite).toBe("ratio");
    expect(plan().ratio).toBeGreaterThanOrEqual(7.5);
    // la valeur libre reste possible
    saisir("o_chasseDiff", 8.3);
    expect(valeur("o_chasseDiff")).toBe(8.3);
  });
});

describe("lanceur : difficulté plancher (Paramètres)", () => {
  test("7,2 par défaut ; à 6, le mode budget descend jusqu'à 6", () => {
    cocher("o_chasseDiffAuto", true);
    saisir("o_chasseBudget", 500);
    expect(plan().plafonne).toBe(true);
    expect(plan().ratioMin).toBe(7.2);
    expect(lire(`SimulationChasse.RATIO_PLANCHER`)).toBe(7.2);
    expect(plan().ratio).toBeGreaterThanOrEqual(7.2);
    // ratio écrit à la française : « 7,2 », pas « 7.2 »
    expect(lire(`$("#o_chasseAlerte").text()`)).toContain("plafonné à 7,2 :");
    expect(lire(`$("#o_chasseLimite").text()`)).toBe("le ratio plancher 7,2");
    creerLanceur(`monProfil.parametre["ratioPlancher"].valeur = 6;`);
    cocher("o_chasseDiffAuto", true);
    saisir("o_chasseBudget", 500);
    expect(plan().ratioMin).toBe(6);
    expect(plan().ratio).toBeGreaterThanOrEqual(6);
    expect(plan().ratio).toBeLessThan(7.2);
    expect(lire(`$("#o_chasseAlerte").text()`)).toContain("plafonné à 6 :");
  });
});

describe("lanceur : difficulté et pertes fixées ensemble", () => {
  test("la limite qui tient s'affiche, l'autre champ garde sa valeur et montre le réel", () => {
    expect(lire(`$("#o_chasseDiffQualif").text()`)).toBe("");
    cocher("o_chasseBudgetAuto", false);
    saisir("o_chasseBudget", 5);
    // les deux fixées : les libellés disent le sens de chaque limite
    expect(lire(`$("#o_chasseDiffQualif").text()`)).toBe(" (au moins)");
    expect(lire(`$("#o_chasseBudgetQualif").text()`)).toBe(" (au plus)");
    // difficulté 9 fixée et pertes 5 % fixées : les pertes tiennent avant, le ratio réel dépasse 9
    const p = plan();
    expect(p.limite).toBe("budget");
    expect(valeur("o_chasseDiff")).toBe(9);
    expect(p.ratio).toBeGreaterThan(9.05);
    expect(lire(`$("#o_chasseDiffRep").text()`)).toContain("réel");
    expect(valeur("o_chasseBudget")).toBe(5);
    // l'inverse : pertes 500 % et difficulté 9 : la difficulté tient, les pertes réelles sont en dessous
    saisir("o_chasseBudget", 500);
    expect(plan().limite).toBe("ratio");
    expect(valeur("o_chasseBudget")).toBe(500);
    expect(lire(`$("#o_chasseBudgetInfo").text()`)).toContain("réel");
  });
});

describe("lanceur : terrain à l'arrivée vide", () => {
  test("rien à lancer : boutons désactivés, plan oublié", () => {
    saisir("o_chasseTDCDep", 0);
    expect(lire(`lanceur._simu`)).toBeNull();
    expect(lire(`$("#o_chasseEnvoyer").prop("disabled")`)).toBe(true);
    expect(lire(`$("#o_chasseAlerte").text()`)).toContain("terrain à l'arrivée");
  });
});

describe("lanceur : rendement affiché puis fixé", () => {
  test("la valeur affichée reste atteignable une fois fixée", () => {
    for (const tdc of [1500000, 1234567, 999999]) {
      saisir("o_chasseTDCDep", tdc);
      lire(`$("#o_chasseRendement").trigger("focus")`);
      expect(plan().infaisable).toBe(false);
      cocher("o_chasseRendementAuto", true);
    }
  });
});

describe("lanceur : dans la boîte (page: false)", () => {
  test("bilan sans rechargement, partage par lecture de la page Ressources", () => {
    lire(`
      $("#o_tabsChasse4").remove();
      $("body").append("<div id='o_tabsChasse4'></div>");
      var armee3 = new Armee().parseArmee("3000000 jsn, 100000 sn");
      armee3._nbrJSN = armee3.unite[0];
      var boite = new LanceurChasse(armee3, 4, { prefixe: "b_", cadre: false, page: false }).afficher($("#o_tabsChasse4"), "append");
      window.toasts = []; $.toast = (t) => window.toasts.push(t.text);
      // export des chasses dû : tenté à la fin de l'envoi, la page n'étant pas rechargée
      ExportAuto.exports = 0;
    `);
    expect(lire(`$("#b_o_chasseEnvoyerPartager").length`)).toBe(1);
    // case « Sans config alliance » : « Envoyer » seul
    lire(`(() => {
      localStorage.setItem("fzzz_sansConfigAlliance", "1");
      $("body").append("<div id='o_tabsChasse5'></div>");
      new LanceurChasse(armee3, 4, { prefixe: "c_", cadre: false, page: false }).afficher($("#o_tabsChasse5"), "append");
      localStorage.removeItem("fzzz_sansConfigAlliance");
    })()`);
    expect(
      lire(`[$("#c_o_chasseEnvoyer").length, $("#c_o_chasseEnvoyerPartager").length]`),
    ).toEqual([1, 0]);
    lire(`$("#o_tabsChasse5").remove()`);
    // le clic sur « Envoyer » a noté le lancement : l'export suit la fin de l'envoi, même refusé par le jeu
    lire(`boite._finLancement(0, 3)`);
    expect(lire(`ExportAuto.exports`)).toBe(1);
    lire(`window.toasts = []; boite._finLancement(2, 3)`);
    expect(lire(`ExportAuto.exports`)).toBe(2);
    expect(lire(`window.toasts[0]`)).toContain("2 chasses lancées sur 3");
    expect(lire(`$("#b_o_chasseEnvoyer").prop("disabled")`)).toBe(true);
    // avec partage : la page Ressources est lue puis publiée
    lire(`
      window.lectures = []; window.publie = null;
      $.ajax = (o) => { window.lectures.push(o.url); return { then: (ok) => ok("<html><body><div id='boite_tdc'></div></body></html>") }; };
      PageRessource.partagerChassesDe = (html) => { window.publie = html; };
      boite._finLancement(3, 3, true);
    `);
    expect(lire(`window.lectures[0]`)).toContain("/Ressources.php");
    expect(lire(`window.publie`)).toContain("boite_tdc");
    expect(lire(`ExportAuto.exports`)).toBe(3);
    lire(`$("#o_tabsChasse4").remove()`);
  });
});

describe("lanceur : « Envoyer + partager » sur la page Ressources", () => {
  test("l'ordre de partage est posé, puis la page est relue sans renvoyer de formulaire", () => {
    creerLanceur();
    lire(`
      sessionStorage.clear();
      window.relue = 0;
      PageRessource.recharger = () => window.relue++;
      ExportAuto.notes = 0; ExportAuto.exports = 0;
      lanceur._armee.envoyerChasse = (terrain, nombre, indice, intervalle, fin) => { window.fin = fin; window.notesAvantEnvoi = ExportAuto.notes; };
      $("#o_chasseEnvoyerPartager").trigger("click");
    `);
    // le clic est noté pour l'export automatique avant l'envoi des chasses ; l'export part sur la page relue
    expect(lire(`[window.notesAvantEnvoi, ExportAuto.exports]`)).toEqual([1, 0]);
    expect(lire(`Number(sessionStorage.getItem(CLE_PARTAGE_CHASSES_APRES)) > Date.now()`)).toBe(
      true,
    );
    // fin des envois (toutes lancées ou une refusée) : nouvelle lecture de la page
    lire(`window.fin(9, 9)`);
    expect(lire(`window.relue`)).toBe(1);
  });

  test("« Envoyer » aussi : le clic est noté pour l'export automatique, avant l'envoi", () => {
    creerLanceur();
    lire(`
      ExportAuto.notes = 0;
      PageRessource.recharger = () => {};
      lanceur._armee.envoyerChasse = () => { window.notesAvantEnvoi = ExportAuto.notes; };
      $("#o_chasseEnvoyer").trigger("click");
    `);
    expect(lire(`[window.notesAvantEnvoi, ExportAuto.notes]`)).toEqual([1, 1]);
    // les deux boutons sont désactivés pendant l'envoi : pas de second clic
    expect(
      lire(
        `$("#o_chasseEnvoyer").prop("disabled") && $("#o_chasseEnvoyerPartager").prop("disabled")`,
      ),
    ).toBe(true);
  });
});

describe("lanceur : unités envoyées en priorité pour l'XP (Préférences)", () => {
  // la répartition elle-même est vérifiée dans tests/ordre-xp-chasse.test.ts ;
  // ici, le réglage du joueur arrive bien au calcul de la salve
  test("l'ordre de Préférences est passé au calcul, le défaut sinon", () => {
    lire(`(() => {
      window.ordresVus = [];
      let resoudre = SimulationChasse.resoudre;
      SimulationChasse.resoudre = (p) => (ordresVus.push(p.ordreXp), resoudre(p));
    })()`);
    creerLanceur();
    expect(lire(`ordresVus.at(-1)`)).toEqual([12, 10, 7, 5, 4, 3, 1]);
    creerLanceur(`monProfil.parametre["ordreXpChasse"].valeur = [3, 4, 12, 10, 7, 5, 1];`);
    expect(lire(`ordresVus.at(-1)`)).toEqual([3, 4, 12, 10, 7, 5, 1]);
  });

  test("la répartition de Préférences : Normale par défaut, Mélangée choisie", () => {
    lire(`(() => {
      window.melangesVus = [];
      let resoudre = SimulationChasse.resoudre;
      SimulationChasse.resoudre = (p) => (melangesVus.push(p.melange), resoudre(p));
    })()`);
    creerLanceur();
    expect(lire(`melangesVus.at(-1)`)).toBe(false);
    // valeur d'une liste lue comme texte
    creerLanceur(`monProfil.parametre["repartitionChasse"].valeur = "1";`);
    expect(lire(`melangesVus.at(-1)`)).toBe(true);
  });

  test("XP prévue : une colonne par chasse dans le tableau, une ligne au récapitulatif", () => {
    creerLanceur();
    const taux = lire<number[]>(`SimulationChasse.xpPrevue(lanceur._simu.chasses).taux`);
    expect(lire(`$("#o_simulationChasse tr:first td:last").text()`)).toBe("XP");
    expect(
      lire<string[]>(
        `$("#o_simulationChasse tr:not(:first)").map((i, tr) => $(tr).find("td:last").text()).get()`,
      ),
    ).toEqual(taux.map((t) => lire<string>(`Utils.decimal(${100 * t}, 2)`) + " %"));
    expect(lire(`$("#o_simulationChasse tr:first td:last").attr("title")`)).toBe(
      lire(`TITRE_XP_CHASSE`),
    );
    const xp = lire<number[]>(`SimulationChasse.xpPrevue(lanceur._simu.chasses).unites`),
      attendu = lire<string>(
        `UNITES_XP_CHASSE.filter((u) => ${JSON.stringify(xp)}[u] > 0).map((u) => NOM_RAC_UNITE[u + 1] + " → " + NOM_RAC_UNITE[EVOLUTION_UNITE[u] + 1] + " " + numeral(${JSON.stringify(xp)}[u]).format()).join(" · ")`,
      );
    expect(attendu).toContain("JSN → SN");
    expect(lire(`$("#o_chasseXp").text()`)).toBe(attendu);
    // texte de l'info-bulle sans guillemet double : l'attribut n'est pas coupé
    expect(lire<string>(`TITRE_XP_CHASSE`)).not.toContain('"');
  });

  /** En-tête du tableau des chasses, puis les cellules « JSN min » et JSN de chaque chasse. */
  const tableau = () =>
    lire<{ tete: string[]; min: string[]; rouges: boolean[] }>(`({
      tete: $("#o_simulationChasse tr:first td").map((i, td) => $(td).text()).get(),
      min: $("#o_simulationChasse tr:not(:first) td.o_chasseJsnMin").map((i, td) => $(td).text()).get(),
      rouges: $("#o_simulationChasse tr:not(:first) td.o_chasseJsnMin").map((i, td) => $(td).hasClass("red")).get(),
    })`);

  test("colonne « JSN min » (demande du mainteneur, 09/12/2026) : masquée par défaut", () => {
    expect(lire(`Utils.affichage("lanceurChasseJsnMin")`)).toBe(false);
    const t = tableau();
    expect(t.tete).not.toContain("JSN min");
    expect(t.min).toEqual([]);
    // le reste du tableau ne bouge pas : Chasse, les unités de l'armée, XP
    expect(t.tete[0]).toBe("Chasse");
    expect(t.tete[1]).toBe("JSN");
    expect(t.tete.at(-1)).toBe("XP");
  });

  test("colonne « JSN min » cochée : pertes max de chaque chasse, après les JSN, en rouge sous ce minimum", () => {
    lire(`localStorage.setItem("fzzz_affichage_lanceurChasseJsnMin", "1")`);
    try {
      creerLanceur();
      let t = tableau();
      const attendu = (): string[] =>
        lire(`lanceur._simu.chasses.map((c) => numeral(Math.round(c.pertes.MAX)).format())`);
      expect(t.tete.slice(0, 3)).toEqual(["Chasse", "JSN", "JSN min"]);
      expect(t.tete.at(-1)).toBe("XP");
      expect(lire(`$("#o_simulationChasse tr:first td.o_chasseJsnMin").attr("title")`)).toBe(
        lire(`TITRE_JSN_MIN`),
      );
      expect(lire<string>(`TITRE_JSN_MIN`)).not.toContain('"');
      expect(t.min).toEqual(attendu());
      // marge × 2 par défaut : toutes les chasses au-dessus de leur minimum
      expect(t.rouges.every((r) => !r)).toBe(true);
      // une chasse sous son minimum ressort en rouge, et seulement elle (au minimum : pas rouge)
      lire(
        `lanceur.majSimulation([[149, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], [50, 9, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], [199, 18, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], { chasses: [{ unites: [], difficulte: 1, pertes: { MAX: 150.2 } }, { unites: [], difficulte: 1, pertes: { MAX: 49.6 } }] })`,
      );
      t = tableau();
      expect(t.tete).toEqual(["Chasse", "JSN", "JSN min", "SN", "XP"]);
      expect(t.min).toEqual(["150", "50"]);
      expect(t.rouges).toEqual([true, false]);
      // armée sans JSN : la colonne suit « Chasse »
      lire(
        `lanceur.majSimulation([[0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]], [0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], { chasses: [{ unites: [], difficulte: 1, pertes: { MAX: 12.4 } }] })`,
      );
      t = tableau();
      expect(t.tete.slice(0, 3)).toEqual(["Chasse", "JSN min", "SN"]);
      expect(t.min).toEqual(["12"]);
      expect(t.rouges).toEqual([true]);
    } finally {
      lire(`localStorage.removeItem("fzzz_affichage_lanceurChasseJsnMin")`);
    }
  });
});
