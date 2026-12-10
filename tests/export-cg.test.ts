import { beforeEach, describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";
import { classeurSimule } from "./sheet-simule";

/**
 * Export du chat général (ExportCG) : date complète des heures du CG, texte des
 * lignes, adresse et jeton gardés par serveur, envoi au vrai script du fichier
 * « Suivi CG » (google-sheet/suivi-cg.gs) sur un fichier simulé. Messages inventés.
 */
const FICHIERS = [
  // heures du jeu à l'heure de Paris, quel que soit le fuseau de la machine de test
  "js/lib/moment-timezone_0.5.48.js",
  "js/class/Fuseau.js",
  "js/class/Utils.js",
  "js/class/ExportRapports.js",
  "js/class/ExportCG.js",
  "js/page/Chat.js",
];
const AVANT = `var monProfil = { pseudo: "DoggyBag", parametre: {} };
  window.TOASTS = [];
  $.toast = (o) => TOASTS.push(o);
  var TOAST_INFO = {}, TOAST_ERROR = {}, TOAST_SUCCESS = {}, TOAST_WARNING = {};
  window.GARDE = {};
  window.chrome = {
    storage: { local: {
      get: (k) => Promise.resolve(k in GARDE ? { [k]: GARDE[k] } : {}),
      set: (o) => { Object.assign(GARDE, o); return Promise.resolve(); },
      remove: (k) => { delete GARDE[k]; return Promise.resolve(); },
    } },
  };`;
const page = creerPage(FICHIERS, AVANT);
const lire = <T = any>(e: string) => page.lire<T>(e);
const URL_SCRIPT = "https://script.google.com/macros/s/AKfycbTest_cg-123/exec";
const JETON = "jeton-de-test";

// instant d'une heure de Paris
const paris = (texte: string) => lire<number>(`moment.tz("${texte}", "Europe/Paris").valueOf()`);
const date = (heure: string, maintenant: string) =>
  lire<string>(`ExportCG.date(${JSON.stringify(heure)}, ${paris(maintenant)})`);

describe("joueur autorisé", () => {
  test("DoggyBag seul, casse et espaces ignorés", () => {
    expect(lire(`ExportCG.autorise()`)).toBe(true);
    expect(lire(`ExportCG.autorise("doggybag")`)).toBe(true);
    expect(lire(`ExportCG.autorise(" DOGGYBAG ")`)).toBe(true);
    expect(lire(`ExportCG.autorise("DoggyBag2")`)).toBe(false);
    expect(lire(`ExportCG.autorise("")`)).toBe(false);
  });
});

describe("date complète des heures du CG", () => {
  test("message du jour : « HH:MM:SS »", () => {
    expect(date("08:01:12", "2026-12-10 10:00:00")).toBe("2026-12-10 08:01:12");
    // horloge un peu en retard sur le serveur : encore du jour
    expect(date("10:30:00", "2026-12-10 10:00:00")).toBe("2026-12-10 10:30:00");
  });

  test("page restée ouverte après minuit : l'heure de la veille reste de la veille", () => {
    expect(date("23:58:40", "2026-12-10 00:05:00")).toBe("2026-12-09 23:58:40");
    expect(date("11:00:01", "2026-12-10 10:00:00")).toBe("2026-12-09 11:00:01");
  });

  test("horloge en retard juste avant minuit : un message après minuit est du lendemain", () => {
    expect(date("00:00:10", "2026-12-09 23:59:30")).toBe("2026-12-10 00:00:10");
  });

  test("message d'hier : « JJ-MM HH:MM:SS »", () => {
    expect(date("09-12 22:14:03", "2026-12-10 10:00:00")).toBe("2026-12-09 22:14:03");
    expect(date("9-12 2:14:03", "2026-12-10 10:00:00")).toBe("2026-12-09 02:14:03");
  });

  test("changement d'année : décembre lu en janvier est de l'année d'avant", () => {
    expect(date("28-12 21:00:00", "2027-01-02 10:00:00")).toBe("2026-12-28 21:00:00");
    expect(date("31-12 23:59:59", "2027-01-01 00:00:30")).toBe("2026-12-31 23:59:59");
    expect(date("01-01 09:00:00", "2027-01-02 10:00:00")).toBe("2027-01-01 09:00:00");
    // horloge en retard le 31 décembre juste avant minuit
    expect(date("01-01 00:00:05", "2026-12-31 23:59:50")).toBe("2027-01-01 00:00:05");
  });

  test("29 février : la dernière année bissextile", () => {
    expect(date("29-02 12:00:00", "2027-03-01 10:00:00")).toBe("2024-02-29 12:00:00");
  });

  test("changement d'heure : un message reste à son jour", () => {
    // passage à l'heure d'été le 28/03/2027 à 2h
    expect(date("01:59:59", "2027-03-28 12:00:00")).toBe("2027-03-28 01:59:59");
    expect(date("03:00:00", "2027-03-28 03:00:30")).toBe("2027-03-28 03:00:00");
    // retour à l'heure d'hiver le 31/10/2027 à 3h
    expect(date("02:30:00", "2027-10-31 02:45:00")).toBe("2027-10-31 02:30:00");
  });

  test("heure illisible : rien", () => {
    expect(date("25:00:00", "2026-12-10 10:00:00")).toBe("");
    expect(date("31-11 10:00:00", "2026-12-10 10:00:00")).toBe("");
    expect(date("10h00", "2026-12-10 10:00:00")).toBe("");
    expect(date("", "2026-12-10 10:00:00")).toBe("");
  });
});

describe("texte d'une ligne", () => {
  test("pseudo, alliance entre parenthèses, message", () => {
    expect(lire(`ExportCG.texte("Alpha", "ABC", "bonsoir")`)).toBe("Alpha(ABC) : bonsoir");
    expect(lire(`ExportCG.texte("Beta", "", "salut")`)).toBe("Beta : salut");
  });

  test("émojis et citations gardés, espaces réduits", () => {
    expect(lire(`ExportCG.texte("Beta", "", "  salut 😀\\n  [i]Alpha : bonsoir[/i] // ok ")`)).toBe(
      "Beta : salut 😀 [i]Alpha : bonsoir[/i] // ok",
    );
  });

  test("message sans texte : texte alternatif de l'image, sinon « [image] » ; sans image : « [message vide] »", () => {
    expect(lire(`ExportCG.texte("Alpha", "ABC", "  ", ["", ":)"])`)).toBe("Alpha(ABC) : :)");
    expect(lire(`ExportCG.texte("Alpha", "ABC", "", ["", " "])`)).toBe("Alpha(ABC) : [image]");
    // une balise de couleur vide, vue sur la page du CG du 10/12/2026
    expect(lire(`ExportCG.texte("Alpha", "ABC", "")`)).toBe("Alpha(ABC) : [message vide]");
  });
});

describe("adresse et jeton", () => {
  beforeEach(() => lire(`Object.keys(GARDE).forEach((k) => delete GARDE[k])`));

  test("gardés dans le stockage de l'extension, effacés ensemble", async () => {
    expect(await lire(`ExportCG.reglage()`)).toEqual({ adresse: "", jeton: "" });
    await lire(`ExportCG.garder("${URL_SCRIPT}", "${JETON}")`);
    expect(await lire(`ExportCG.reglage()`)).toEqual({ adresse: URL_SCRIPT, jeton: JETON });
    expect(lire(`Object.keys(GARDE)`)).toEqual(["fzzz_exportCg"]);
    await lire(`ExportCG.garder("", "")`);
    expect(lire(`Object.keys(GARDE)`)).toEqual([]);
  });

  test("un autre serveur a sa propre clé", async () => {
    const s1 = creerPage(FICHIERS, AVANT, "https://s1.fourmizzz.fr/chat.php");
    await s1.lire(`ExportCG.garder("${URL_SCRIPT}", "${JETON}")`);
    expect(s1.lire(`Object.keys(GARDE)`)).toEqual(["fzzz_exportCg_s1"]);
  });

  test("le journal masque le jeton", () => {
    expect(lire(`Journal.masquer('{"cg":{"jeton":"secret","messages":[]}}')`)).toBe(
      '{"cg":{"jeton":"…","messages":[]}}',
    );
    expect(lire(`Journal.masquer("https://exemple.fr/?jeton=secret&x=1")`)).toBe(
      "https://exemple.fr/?jeton=…&x=1",
    );
  });
});

describe("envoi au fichier « Suivi CG »", () => {
  let fichier: ReturnType<typeof classeurSimule>;
  beforeEach(async () => {
    fichier = classeurSimule({}, "Europe/Paris", "suivi-cg.gs", { JETON_CG: JETON });
    lire(`Object.keys(GARDE).forEach((k) => delete GARDE[k]); window.REQUETES = [];`);
    // le background (ou le script utilisateur) transmet le JSON au script du fichier
    (page.window as any).SCRIPT_CG = (corps: unknown) =>
      fichier.doPost(JSON.parse(JSON.stringify(corps)));
    lire(`chrome.runtime = { sendMessage: (m) => {
      REQUETES.push(m);
      return Promise.resolve({ ok: true, statut: 200, donnees: SCRIPT_CG(m.corps) });
    } }`);
    await lire(`ExportCG.garder("${URL_SCRIPT}", "${JETON}")`);
  });
  const m = (date: string, texte: string) => ({ date, texte });
  const envoyer = (messages: object[]) => lire(`ExportCG.envoyer(${JSON.stringify(messages)})`);
  const A = m("2026-12-09 22:14:03", "Alpha(ABC) : bonsoir");
  const B = m("2026-12-10 08:01:12", "Beta : salut");
  const C = m("2026-12-10 08:01:12", "Gamma(XYZ) : même seconde");
  const D = m("2026-12-10 09:00:00", "Delta : [image]");

  test("sans adresse ou sans jeton : rien n'est envoyé", async () => {
    await lire(`ExportCG.garder("", "")`);
    await expect(envoyer([A])).rejects.toThrow(/Préférences → Partage de données/);
    expect(lire(`REQUETES.length`)).toBe(0);
  });

  test("le même export envoyé deux fois : ajoutées puis doublons", async () => {
    expect(await envoyer([A, B, C])).toEqual({ ajoutees: 3, doublons: 0 });
    expect(await envoyer([A, B, C])).toEqual({ ajoutees: 0, doublons: 3 });
    expect(fichier.onglets.CG.grille).toHaveLength(4);
    const r = lire<any[]>(`REQUETES`)[0];
    expect(r).toMatchObject({ type: "fzzz_sheet", url: URL_SCRIPT, methode: "POST" });
    expect(r.corps.cg.jeton).toBe(JETON);
  });

  test("un export qui chevauche le précédent : le plus récent en haut", async () => {
    await envoyer([B, C]);
    expect(await envoyer([A, B, D])).toEqual({ ajoutees: 2, doublons: 1 });
    // B et C de la même seconde : C, écrit après, au-dessus
    expect(fichier.onglets.CG.grille.slice(1).map((l: unknown[]) => l[1])).toEqual([
      D.texte,
      C.texte,
      B.texte,
      A.texte,
    ]);
  });

  test("beaucoup de messages : par lots, totaux additionnés", async () => {
    const beaucoup = Array.from({ length: 2500 }, (_, i) =>
      m(
        `2026-12-10 ${String(Math.floor(i / 60) % 24).padStart(2, "0")}:${String(i % 60).padStart(2, "0")}:00`,
        `Alpha : message ${i}`,
      ),
    );
    expect(await envoyer(beaucoup)).toEqual({ ajoutees: 2500, doublons: 0 });
    expect(lire(`REQUETES.map((r) => r.corps.cg.messages.length)`)).toEqual([1000, 1000, 500]);
  });

  test("jeton refusé par le script : erreur pour le joueur", async () => {
    await lire(`ExportCG.garder("${URL_SCRIPT}", "faux")`);
    await expect(envoyer([A])).rejects.toThrow(/le script refuse : jeton refusé/);
    expect(fichier.onglets.CG).toBeUndefined();
  });
});

// page du CG telle que le jeu l'écrit (du plus récent au plus ancien), messages
// et pseudos inventés ; « jt » est le jeton d'adresse du jeu
const MEMBRE = (p: string) =>
  `<strong><a href="https://s5.fourmizzz.fr/Membre.php?Pseudo=${p}&amp;jt=1.5">${p}</a></strong>`;
const TAG = (t: string) =>
  `(<a href="https://s5.fourmizzz.fr/classementAlliance.php?alliance=${t}&amp;jt=1.5">${t}</a>)`;
const CG = `<form id="formulaireChat"><input type="text" id="message">
  <input type="button" id="actualiser" value="Actualiser"></form>
<div id="erreurChat" style="color:red"></div>
<div id="chatAlliance" class="chatAlliance">
<div id="nouveauxMessages"><p id="206">10:02:03 ${MEMBRE("Zeta")}${TAG("ZZ")}: tout nouveau</p></div>
<div id="anciensMessages">
<p id="205">09:15:00 ${MEMBRE("Alpha_1")}${TAG("AB-C")}: bonjour <em>à tous</em> 😀</p>
<p id="204">09-12 23:59:59 ${MEMBRE("Beta.b")}: <img src="https://exemple.org/a.gif"></p>
<p id="203">09-12 22:00:00 ${MEMBRE("Gamma")}${TAG("XYZ")}: voir <a href="https://exemple.org/p">ce lien</a> : <font color="red">rouge</font><br>ligne 2</p>
<p id="202">09-12 21:00:00 ${MEMBRE("Delta")}: <img src="https://exemple.org/s.png" alt=":)"> ok</p>
<p id="201">08-12 20:00:00 ${MEMBRE("Eps")}${TAG("EP")}: « 08-12 19:00:00 Alpha_1(AB-C): avant »</p>
<p id="207">08-12 19:30:00 ${MEMBRE("Eta")}: <font color="red"> </font></p>
<p id="200">ligne sans pseudo</p>
</div></div>
<p style="margin-top:15px;"><a href="https://s5.fourmizzz.fr/chat.php?abus">Signaler un abus</a></p>`;
const MAINTENANT = "2026-12-10 10:05:00";
const ATTENDUS = [
  { date: "2026-12-08 19:30:00", texte: "Eta : [message vide]" },
  { date: "2026-12-08 20:00:00", texte: "Eps(EP) : « 08-12 19:00:00 Alpha_1(AB-C): avant »" },
  { date: "2026-12-09 21:00:00", texte: "Delta : ok" },
  { date: "2026-12-09 22:00:00", texte: "Gamma(XYZ) : voir ce lien : rouge ligne 2" },
  { date: "2026-12-09 23:59:59", texte: "Beta.b : [image]" },
  { date: "2026-12-10 09:15:00", texte: "Alpha_1(AB-C) : bonjour à tous 😀" },
  { date: "2026-12-10 10:02:03", texte: "Zeta(ZZ) : tout nouveau" },
];

describe("lecture de la page du CG", () => {
  const lirePage = () => lire(`ExportCG.lire(document, ${paris(MAINTENANT)})`);
  beforeEach(() => {
    lire(`document.body.innerHTML = ${JSON.stringify(CG)}; TOASTS.length = 0;`);
  });

  test("messages du plus ancien au plus récent, liens réduits à leur texte", () => {
    const r = lirePage();
    expect(r.illisibles).toEqual(["200"]);
    // « Delta » : l'image a un texte alternatif, mais le message a aussi du texte
    expect(r.messages).toEqual(ATTENDUS);
  });

  test("même résultat avec les « citer » de l'extension", () => {
    lire(`new PageChat().afficheMessage()`);
    expect(lire(`$("#anciensMessages span[id^='o_cite']").length`)).toBe(6);
    expect(lire(`document.getElementById("o_cite205").parentNode.textContent`)).toContain(
      "citer :",
    );
    const r = lirePage();
    expect(r.messages).toEqual(ATTENDUS);
    // la page n'est pas modifiée par la lecture
    expect(lire(`$("span[id^='o_cite']").length`)).toBe(7);
  });

  test("image seule avec texte alternatif : ce texte", () => {
    lire(
      `$("#202").html('09-12 21:00:00 ${MEMBRE("Delta").replace(/"/g, '\\"')}: <img src="s.png" alt=":)">')`,
    );
    expect(lirePage().messages[2]).toEqual({ date: "2026-12-09 21:00:00", texte: "Delta : :)" });
  });

  test("heure ou séparateur illisible : message non envoyé", () => {
    lire(`$("#205").html("9h15 " + $("#205").html().replace(/^[^<]*/, ""))`);
    lire(`$("#204").html($("#204").html().replace("</strong>:", "</strong> dit"))`);
    // autre chose que « ) » et des espaces avant le « : »
    lire(`$("#203").html($("#203").html().replace("</a>):", "</a>) dit :"))`);
    expect(lirePage().illisibles).toEqual(["205", "204", "203", "200"]);
  });
});

describe("bouton « Exporter le CG »", () => {
  let fichier: ReturnType<typeof classeurSimule>;
  beforeEach(async () => {
    lire(`document.body.innerHTML = ${JSON.stringify(CG)}; TOASTS.length = 0;
      Object.keys(GARDE).forEach((k) => delete GARDE[k]); window.REQUETES = [];
      monProfil.pseudo = "DoggyBag";
      window.Horloge = { serveur: () => moment(${paris(MAINTENANT)}) };`);
    fichier = classeurSimule({}, "Europe/Paris", "suivi-cg.gs", { JETON_CG: JETON });
    (page.window as any).SCRIPT_CG = (corps: unknown) =>
      fichier.doPost(JSON.parse(JSON.stringify(corps)));
    lire(`chrome.runtime = { sendMessage: (m) => {
      REQUETES.push(m);
      return Promise.resolve({ ok: true, statut: 200, donnees: SCRIPT_CG(m.corps) });
    } }`);
    await lire(`ExportCG.garder("${URL_SCRIPT}", "${JETON}")`);
  });

  test("seulement pour le joueur autorisé, une fois, sous la zone d'erreur du chat", () => {
    lire(`monProfil.pseudo = "Alpha_1"; ExportCG.installer()`);
    expect(lire(`$("#o_exportCg").length`)).toBe(0);
    lire(`monProfil.pseudo = "DoggyBag"; ExportCG.installer(); ExportCG.installer()`);
    expect(lire(`$("#o_exportCg").length`)).toBe(1);
    expect(lire(`$("#erreurChat").next().is(".o_exportCgLigne")`)).toBe(true);
    expect(lire(`$("#o_exportCg").attr("type")`)).toBe("button");
  });

  test("sans zone d'erreur : au-dessus des messages", () => {
    lire(`$("#erreurChat").remove(); ExportCG.installer()`);
    expect(lire(`$("#nouveauxMessages").prev().is(".o_exportCgLigne")`)).toBe(true);
  });

  test("un clic envoie les messages affichés ; le second n'ajoute que des doublons", async () => {
    lire(`ExportCG.installer()`);
    await lire(`ExportCG.exporter(document.getElementById("o_exportCg"))`);
    expect(lire(`REQUETES.length`)).toBe(1);
    expect(fichier.onglets.CG.grille.slice(1).map((l: unknown[]) => l[1])).toEqual(
      ATTENDUS.map((m) => m.texte).reverse(),
    );
    expect(lire(`TOASTS[0].text`)).toBe(
      "CG exporté : 7 message(s) ajouté(s), 0 doublon(s) ignoré(s). 1 message(s) illisible(s) non envoyé(s).",
    );
    expect(lire(`$("#o_exportCg").prop("disabled")`)).toBe(false);
    expect(lire(`$("#o_exportCg").text()`)).toBe("Exporter le CG");
    await lire(`ExportCG.exporter(document.getElementById("o_exportCg"))`);
    expect(lire(`TOASTS[1].text`)).toMatch(/^CG exporté : 0 message\(s\) ajouté\(s\), 7 doublon/);
    expect(fichier.onglets.CG.grille).toHaveLength(8);
  });

  test("bouton désactivé pendant l'envoi", async () => {
    lire(`ExportCG.installer()`);
    const fin = lire(`ExportCG.exporter(document.getElementById("o_exportCg"))`);
    expect(lire(`$("#o_exportCg").prop("disabled")`)).toBe(true);
    expect(lire(`$("#o_exportCg").text()`)).toBe("Export en cours…");
    await fin;
    expect(lire(`$("#o_exportCg").prop("disabled")`)).toBe(false);
  });

  test("sans réglage : message d'erreur, rien d'envoyé", async () => {
    await lire(`ExportCG.garder("", "")`);
    lire(`ExportCG.installer()`);
    await lire(`ExportCG.exporter(document.getElementById("o_exportCg"))`);
    expect(lire(`REQUETES.length`)).toBe(0);
    expect(lire(`TOASTS[0].text`)).toMatch(/^Export du CG impossible : adresse ou jeton/);
    expect(lire(`$("#o_exportCg").prop("disabled")`)).toBe(false);
    expect(lire(`$("#o_exportCg").text()`)).toBe("Exporter le CG");
  });

  test("aucun message lisible : rien d'envoyé", async () => {
    lire(`$("#nouveauxMessages, #anciensMessages").empty(); ExportCG.installer()`);
    await lire(`ExportCG.exporter(document.getElementById("o_exportCg"))`);
    expect(lire(`REQUETES.length`)).toBe(0);
    expect(lire(`TOASTS[0].text`)).toBe("Aucun message lisible sur la page.");
  });
});

describe("règle du s5 : un clic, un envoi au fichier", () => {
  test("ExportCG ne lit pas le jeu et n'a pas de minuterie", () => {
    const code = readFileSync(join(import.meta.dir, "..", "public/js/class/ExportCG.js"), "utf8");
    expect(code).not.toMatch(
      /\$\.(ajax|get|post|getJSON)\b|xajax|fetch\(|XMLHttpRequest|setTimeout|setInterval|requestAnimationFrame/,
    );
    // l'export n'est lancé que par le clic sur son bouton
    const appels = code.match(/ExportCG\.exporter\(/g) || [];
    expect(appels).toHaveLength(1);
    expect(code).toContain(`.on("click", (e) => ExportCG.exporter(e.currentTarget))`);
  });
});
