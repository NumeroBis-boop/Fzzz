import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Journal de l'extension (Journal) et sa boîte sous « Extension OUAF »
 * (BoiteJournal) : entrées gardées, masquage des adresses et des codes, texte
 * à copier, notes prises sur les notifications, la console et les erreurs
 * JavaScript.
 */
const page = creerPage(
  // Utils.js : ReglagesAlliance y lit la case « Sans config alliance »
  ["js/class/Utils.js", "js/class/Journal.js", "js/boite/Dock.js", "js/boite/Journal.js"],
  `var VERSION = "1.87.0", NOM_EXTENSION = "Extension OUAF";
   var Horloge = { maintenant: () => 1762600000000, serveur: () => moment(1762600000000) };
   var AFFICHES = [];
   $.toast = function (o) { AFFICHES.push(o); return {}; };
   $.toast.options = { position: "top-right" };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
// journal actif, comme au début de chaque page (content.js)
lire(`Journal.installer()`);
const SCRIPT = "https://script.google.com/macros/s/AKfycbVraieAdresse_123-abc/exec";

beforeEach(() => lire(`localStorage.clear(); document.body.innerHTML = ""; AFFICHES.length = 0;`));

describe("entrées du journal", () => {
  test("de la plus récente à la plus ancienne ; répétition comptée au lieu d'être recopiée", () => {
    lire(`Journal.info("Export", "début"); Journal.erreur("Export", "échec", new Error("panne"));
      Journal.erreur("Export", "échec");`);
    const e = lire<any[]>(`Journal.entrees()`);
    expect(e.map((x) => [x.n, x.m, x.x])).toEqual([
      ["erreur", "échec", 2],
      ["info", "début", 1],
    ]);
    expect(e[0].d).toContain("Error: panne");
    expect(e[0].v).toBe("1.87.0");
    expect(e[0].p).toBe("Armee.php");
  });

  test("au-delà de 200 entrées, les plus anciennes partent, les erreurs en dernier", () => {
    lire(`for (let i = 0; i < 150; i++) Journal.erreur("A", "erreur " + i);
      for (let i = 0; i < 100; i++) Journal.info("B", "info " + i);`);
    const e = lire<any[]>(`Journal.entrees()`);
    expect(e).toHaveLength(200);
    expect(e.filter((x) => x.n == "erreur")).toHaveLength(150);
    expect(e[0].m).toBe("info 99");
    expect(e.filter((x) => x.n == "info").at(-1).m).toBe("info 50");
  });

  test("message long raccourci ; « Effacer » vide le journal", () => {
    lire(`Journal.info("A", "x".repeat(2000))`);
    expect(lire<string>(`Journal.entrees()[0].m`).length).toBe(400);
    lire(`Journal.vider()`);
    expect(lire(`Journal.entrees()`)).toEqual([]);
  });
});

describe("boîte réservée aux joueurs de la ligne « Journal » des réglages de l'alliance", () => {
  test("pseudos de la dernière lecture gardée, casse ignorée ; pseudo lu sur la page par défaut", () => {
    const pour = (p: string) => lire<boolean>(`Journal.pourCeJoueur(${JSON.stringify(p)})`);
    // réglages pas encore lus dans ce navigateur : personne
    expect(pour("Alpha")).toBe(false);
    lire(
      `localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { journal: ["Alpha", "Bravo"] } }))`,
    );
    expect(pour("Alpha")).toBe(true);
    expect(pour("bravo ")).toBe(true);
    expect(pour("Charlie")).toBe(false);
    expect(pour("Alph")).toBe(false);
    expect(pour("")).toBe(false);
    lire(`document.body.innerHTML = '<span id="pseudo">Charlie</span>'`);
    expect(lire(`Journal.pourCeJoueur()`)).toBe(false);
    lire(`document.body.innerHTML = '<span id="pseudo">Alpha</span>'`);
    expect(lire(`Journal.pourCeJoueur()`)).toBe(true);
    // lecture gardée illisible : personne
    lire(`localStorage.setItem("fzzz_reglagesAlliance", "{")`);
    expect(pour("Alpha")).toBe(false);
  });

  test("journal tenu pour tous les joueurs ; la boîte seule reste réservée", () => {
    const content = readFileSync(join(import.meta.dir, "..", "public", "js", "content.js"), "utf8");
    // installé sans condition, et plus jamais effacé au chargement
    expect(content).toMatch(/^\s*Journal\.installer\(\);$/m);
    expect(content).not.toContain("Journal.vider(");
    // la boîte, elle, dépend toujours de la ligne « Journal » (dans la même condition)
    expect(content).toMatch(
      /Journal\.pourCeJoueur\(\)[^;]{0,80}new BoiteJournal\(\)\.afficher\(\)/,
    );
  });

  test("avant son installation (début de chaque page), rien n'est noté", () => {
    const p = creerPage(["js/class/Journal.js"], `var Horloge = { maintenant: () => 1 };`);
    p.lire(`Journal.erreur("Export", "échec"); Journal.info("Forum", "lu");`);
    expect(p.lire(`localStorage.getItem("fzzz_journal")`)).toBeNull();
    expect(p.lire(`Journal.entrees()`)).toEqual([]);
  });

  test("boîte toujours affichée pour son joueur : pas de case dans les Préférences (liste du mainteneur)", () => {
    const p = creerPage([
      "js/class/Utils.js",
      "js/boite/Boite.js",
      "js/class/Tutoriel.js",
      "js/boite/Parametres.js",
    ]);
    p.lire(`document.body.innerHTML = '<span id="pseudo">DoggyBag</span>'`);
    const toutes = p.lire<string>(
      `ONGLETS_PARAMETRE.map((o) => BoiteParametre.prototype.cases.call(BoiteParametre.prototype, o.id)).join("")`,
    );
    expect(toutes).toContain("data-affichage='horloge'");
    expect(toutes).not.toContain("data-affichage='journal'");
    // un choix enregistré avant est oublié au chargement
    p.lire(
      `localStorage.setItem("fzzz_affichage_journal", "0"); localStorage.setItem("fzzz_affichage_horloge", "0"); Utils.oublierAffichagesFixes()`,
    );
    expect(p.lire(`[Utils.affichage("journal"), Utils.affichage("horloge")]`)).toEqual([
      true,
      false,
    ]);
  });
});

describe("masquage : le texte copié peut être envoyé tel quel", () => {
  test("adresse et identifiant du script Google, codes et jetons d'adresse, mot de passe JSON", () => {
    const m = (t: string) => lire<string>(`Journal.masquer(${JSON.stringify(t)})`);
    expect(m(`POST ${SCRIPT} : erreur`)).toBe("POST [adresse du script masquée] : erreur");
    expect(m("https://script.googleusercontent.com/macros/echo?user_content_key=abc")).toBe(
      "[adresse du script masquée]",
    );
    expect(m("déploiement AKfycbVraieAdresse_123-abc")).toBe("déploiement [identifiant masqué]");
    expect(m("deconnexion.php?t=cgx4&code=secret")).toBe("deconnexion.php?t=…&code=…");
    expect(m(`{"mot_de_passe":"secret","ok":1}`)).toBe(`{"mot_de_passe":"…","ok":1}`);
    // cookie de connexion du site de suivi, qui porte le mot de passe
    expect(m(`Cookie: ouaf_mdp=secret%20x; autre=1`)).toBe(`Cookie: ouaf_mdp=…; autre=1`);
    expect(m(`{"cookie":"ouaf_mdp=secret","ok":1}`)).toBe(`{"cookie":"…","ok":1}`);
  });

  test("masqué dès l'entrée, et dans le texte copié", () => {
    lire(`Journal.erreur("Export", "refus de ${SCRIPT}", { url: "${SCRIPT}" })`);
    expect(lire(`localStorage.getItem("fzzz_journal")`)).not.toContain("AKfycb");
    expect(lire<string>(`Journal.texte()`)).not.toContain("script.google.com/macros");
  });
});

describe("texte à copier", () => {
  test("versions, navigateur, page, puis chaque entrée avec son détail", () => {
    lire(`Journal.info("Export", "début"); Journal.erreur("Export", "échec", "statut 500")`);
    const t = lire<string>(`Journal.texte()`);
    expect(t).toContain("Journal Extension OUAF v1.87.0");
    expect(t).toContain("Navigateur :");
    expect(t).toContain("Page : https://s5.fourmizzz.fr/Armee.php");
    expect(t).toContain("2 entrée(s)");
    expect(t).toMatch(
      /\[ERREUR\] Export \(Armee\.php, v1\.87\.0\)\n {2}échec\n {2}Détail : statut 500/,
    );
    expect(t.indexOf("échec")).toBeLessThan(t.indexOf("début"));
  });
});

describe("notes prises toutes seules", () => {
  test("notifications : niveau d'après l'icône, texte sans balises, notification toujours affichée", () => {
    lire(`Journal.installer();
      $.toast({ heading: "Erreur", icon: "error", text: "Export <b>impossible</b> : panne." });
      $.toast({ heading: "Extension OUAF mise à jour", icon: "info", text: "<p><b>v1.87.0</b></p><ul><li>Nouveau</li></ul>" });`);
    const e = lire<any[]>(`Journal.entrees()`);
    expect(e.map((x) => [x.n, x.s, x.m])).toEqual([
      ["info", "Extension OUAF mise à jour", "v1.87.0 Nouveau"],
      ["erreur", "Notification", "Export impossible : panne."],
    ]);
    expect(lire(`AFFICHES.length`)).toBe(2);
    expect(lire(`$.toast.options.position`)).toBe("top-right");
  });

  test("erreurs et avertissements écrits dans la console, toujours écrits", () => {
    lire(
      `window.ECRITS = []; console.error = (...a) => ECRITS.push(a); console.warn = (...a) => ECRITS.push(a);`,
    );
    const p = creerPage(["js/class/Journal.js"], `var Horloge = { maintenant: () => 1 };`);
    p.lire(`window.ECRITS = []; console.error = (...a) => ECRITS.push(a); console.warn = () => {};
      $.toast = undefined; Journal.installer();
      console.error("Fzzz : erreur sur cette page", new TypeError("x is undefined"));`);
    const e = p.lire<any[]>(`Journal.entrees()`);
    expect(e[0].n).toBe("erreur");
    expect(e[0].s).toBe("Console");
    expect(e[0].m).toBe("Fzzz : erreur sur cette page");
    expect(e[0].d).toContain("TypeError: x is undefined");
    expect(p.lire(`ECRITS.length`)).toBe(1);
  });

  test("erreur JavaScript non rattrapée : du jeu ou non, fichier et ligne", () => {
    const p = creerPage(["js/class/Journal.js"], `var Horloge = { maintenant: () => 1 };`);
    p.lire(`$.toast = undefined; Journal.installer();
      window.dispatchEvent(new ErrorEvent("error", { message: "creerMenu is not defined", filename: "https://s5.fourmizzz.fr/script/util.js?v=1", lineno: 12 }));
      const rejet = new Event("unhandledrejection"); rejet.reason = { status: 503, statusText: "Service Unavailable" };
      window.dispatchEvent(rejet);`);
    const e = p.lire<any[]>(`Journal.entrees()`);
    expect(e.map((x) => [x.n, x.s, x.m, x.d])).toEqual([
      [
        "erreur",
        "JavaScript",
        "promesse rejetée sans traitement",
        "requête HTTP 503 Service Unavailable",
      ],
      ["info", "JavaScript du jeu", "creerMenu is not defined", "util.js?v=1:12"],
    ]);
  });

  test("erreurs du jeu en « info » (page, script inline, jQuery de googleapis), celles de l'extension en « erreur »", () => {
    const p = creerPage(["js/class/Journal.js"], `var Horloge = { maintenant: () => 1 };`);
    p.lire(`$.toast = undefined; Journal.installer();
      const erreur = (message, filename) => window.dispatchEvent(new ErrorEvent("error", { message, filename, lineno: 3460 }));
      erreur("Cannot read properties of undefined (reading 'top')", "https://s5.fourmizzz.fr/messagerie.php");
      erreur("a", "https://ajax.googleapis.com/ajax/libs/jquery/1.11.0/jquery.min.js");
      erreur("b", "chrome-extension://abc/Extension%20OUAF.user.js#1");
      erreur("c", "https://cdn.jsdelivr.net/gh/NumeroBis-boop/Fzzz@0123abc/public/js/class/Utils.js");
      erreur("d", "");`);
    const e = p.lire<any[]>(`Journal.entrees()`);
    expect(e.map((x) => [x.m, x.n, x.s])).toEqual([
      ["d", "erreur", "JavaScript"],
      ["c", "erreur", "JavaScript"],
      ["b", "erreur", "JavaScript"],
      ["a", "info", "JavaScript du jeu"],
      ["Cannot read properties of undefined (reading 'top')", "info", "JavaScript du jeu"],
    ]);
  });
});

describe("boîte « Journal » sous « Extension OUAF »", () => {
  const afficher = () =>
    lire(`document.body.innerHTML = '<div id="o_boiteExtension" class="boite_compte_plus"><div class="titre_colonne_cliquable"><span class="titre_compte_plus">Extension OUAF</span></div><div class="contenu_boite_compte_plus"></div></div>';
      window.BOITE = new BoiteJournal().afficher();`);

  test("3 dernières entrées et nombre d'erreurs ; « Tout voir » montre tout, détails compris, et s'en souvient", () => {
    lire(
      `["a", "b", "c", "d"].forEach((m) => Journal.info("Export", m)); Journal.erreur("Export", "échec", "statut 500");`,
    );
    afficher();
    // heure du serveur, dans le fuseau de la machine qui lance les tests
    expect(
      lire<string[]>(
        `$("#o_boiteJournal .o_journalListe li").map((i, e) => $(e).text().slice(9)).get()`,
      ),
    ).toEqual(["· Export : échec", "· Export : d", "· Export : c"]);
    expect(lire<string>(`$("#o_boiteJournal .o_journalListe li").first().text()`)).toMatch(
      /^\d\d:\d\d:\d\d · /,
    );
    expect(lire(`$("#o_boiteJournal .o_journalCompte").text()`)).toBe("1 erreur");
    lire(`$("#o_boiteJournal .o_journalVoir").trigger("click")`);
    expect(lire(`$("#o_boiteJournal .o_journalListe li").length`)).toBe(5);
    expect(lire(`$("#o_boiteJournal .o_journalDetail").text()`)).toBe("statut 500");
    expect(lire(`$("#o_boiteJournal .o_journalVoir").text()`)).toBe("Réduire");
    expect(lire(`localStorage.getItem("fzzz_journalOuvert")`)).toBe("1");
  });

  test("entrée notée après l'affichage : la boîte suit ; « Effacer » la vide", () => {
    afficher();
    expect(lire(`$("#o_boiteJournal .o_journalListe").text()`)).toBe("Rien à signaler.");
    lire(`Journal.erreur("Forum", "écriture impossible")`);
    expect(lire(`$("#o_boiteJournal .o_journalListe li").first().text()`)).toContain(
      "Forum : écriture impossible",
    );
    lire(`$("#o_boiteJournal .o_journalEffacer").trigger("click")`);
    expect(lire(`Journal.entrees()`)).toEqual([]);
    expect(lire(`$("#o_boiteJournal .o_journalCompte").text()`)).toBe("");
  });

  test("« Copier » : tout le texte dans le presse-papiers, sinon sélectionné pour une copie à la main", async () => {
    lire(`Journal.erreur("Export", "échec")`);
    afficher();
    lire(`window.COPIE = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: (t) => { COPIE = t; return Promise.resolve(); } } });
      $("#o_boiteJournal .o_journalCopier").trigger("click")`);
    await lire(`new Promise((r) => setTimeout(r, 0))`);
    expect(lire<string>(`COPIE`)).toBe(lire<string>(`Journal.texte()`));
    expect(lire(`$("#o_boiteJournal .o_journalEtat").text()`)).toContain("Journal copié");
    lire(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      $("#o_boiteJournal .o_journalCopier").trigger("click")`);
    expect(lire<string>(`$("#o_boiteJournal .o_journalCopie").val()`)).toBe(
      lire<string>(`Journal.texte()`),
    );
  });

  test("sans presse-papiers (page en http) : copie par sélection, puis à la main si elle échoue", async () => {
    lire(`Journal.erreur("Export", "échec")`);
    afficher();
    // execCommand reçoit la zone invisible sélectionnée, retirée ensuite
    lire(`window.COPIE = null; Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
      document.execCommand = (c) => { COPIE = c == "copy" ? [...document.querySelectorAll("textarea")].pop().value : null; return true; }`);
    await lire(`BOITE.copier()`);
    expect(lire<string>(`COPIE`)).toBe(lire<string>(`Journal.texte()`));
    expect(lire(`$("textarea").length`)).toBe(0);
    expect(lire(`$("#o_boiteJournal .o_journalEtat").text()`)).toBe(
      "Journal copié (1 entrée) : colle-le dans ton message.",
    );
    // presse-papiers refusé et sélection impossible : texte montré sélectionné
    lire(`Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.reject(new Error("refus")) } });
      document.execCommand = () => false`);
    await lire(`BOITE.copier()`);
    expect(lire<string>(`$("#o_boiteJournal .o_journalCopie").val()`)).toBe(
      lire<string>(`Journal.texte()`),
    );
    expect(lire(`$("#o_boiteJournal .o_journalEtat").text()`)).toContain("Texte sélectionné");
    // une copie réussie ensuite retire le texte montré
    lire(
      `Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: () => Promise.resolve() } })`,
    );
    await lire(`BOITE.copier()`);
    expect(lire(`$("#o_boiteJournal .o_journalCopie").length`)).toBe(0);
    lire(`delete document.execCommand`);
  });

  test("une seule boîte, et aucune sans encadré « Extension OUAF »", () => {
    lire(`new BoiteJournal().afficher()`);
    expect(lire(`$("#o_boiteJournal").length`)).toBe(0);
    afficher();
    lire(`new BoiteJournal().afficher()`);
    expect(lire(`$("[id='o_boiteJournal']").length`)).toBe(1);
  });
});
