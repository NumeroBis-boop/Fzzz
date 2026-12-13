import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage, type Page } from "./harnais";

/**
 * Extension sur les serveurs s1 à s5 (17/11/2026), pour toute alliance
 * (18/11/2026) : rien de l'alliance n'est écrit dans le code, ses réglages
 * sont lus dans son forum (tests/reglages-alliance.test.ts). Le stockage de
 * l'extension, commun à tous les serveurs au contraire du localStorage du jeu,
 * est rangé par serveur. Joueurs et sites inventés.
 */
const S1 = "https://s1.fourmizzz.fr/commerce.php";
const S5 = "https://s5.fourmizzz.fr/commerce.php";
const SITE = "http://convois.example.org";
const AUTRE_SITE = "https://autre.example.org";
const RACINE = join(import.meta.dir, "..");

// stockage de l'extension (ou du gestionnaire de scripts) : le même pour les
// pages de tous les serveurs
function stockageCommun() {
  const valeurs: Record<string, unknown> = {};
  return {
    valeurs,
    storage: {
      local: {
        get: (c: string) => Promise.resolve(c in valeurs ? { [c]: valeurs[c] } : {}),
        set: (o: Record<string, unknown>) => (Object.assign(valeurs, o), Promise.resolve()),
        remove: (c: string) => (delete valeurs[c], Promise.resolve()),
      },
    },
  };
}
function avecStockage(page: Page, chrome: ReturnType<typeof stockageCommun>) {
  (page.window as any).chrome = { storage: chrome.storage };
  return page;
}
// réglages de l'alliance déjà lus sur cette page (localStorage du jeu, propre au serveur)
const reglagesLus = (page: Page, reglages: Record<string, unknown>) =>
  page.lire(
    `localStorage.setItem("fzzz_reglagesAlliance", ${JSON.stringify(JSON.stringify({ lu: 0, section: true, sujet: true, reglages }))})`,
  );

describe("stockage commun à tous les serveurs", () => {
  test("clés : celles d'avant sur le s5, une par serveur ailleurs", () => {
    expect(
      creerPage(["js/class/Utils.js"], "", S5).lire(`Utils.cleServeur("fzzz_exportSheet")`),
    ).toBe("fzzz_exportSheet");
    expect(
      creerPage(["js/class/Utils.js"], "", S1).lire(`Utils.cleServeur("fzzz_exportSheet")`),
    ).toBe("fzzz_exportSheet_s1");
  });

  test("feuilles Google : un même pseudo sur deux serveurs ne mélange pas les adresses", async () => {
    const commun = stockageCommun(),
      scripts = ["js/class/Utils.js", "js/class/ExportRapports.js"],
      s5 = avecStockage(creerPage(scripts, "", S5), commun),
      s1 = avecStockage(creerPage(scripts, "", S1), commun),
      adresse = (n: string) => `https://script.google.com/macros/s/${n}/exec`;
    await s5.lire(`ExportRapports.enregistrerAdresse("${adresse("AAA")}")`);
    expect(await s1.lire(`ExportRapports.adressePersonnelle()`)).toBe("");
    await s1.lire(`ExportRapports.enregistrerAdresse("${adresse("BBB")}")`);
    expect(await s5.lire(`ExportRapports.adressePersonnelle()`)).toBe(adresse("AAA"));
    expect(await s1.lire(`ExportRapports.adressePersonnelle()`)).toBe(adresse("BBB"));
    // dernière lecture du forum de l'alliance (adresse de son fichier) : par serveur aussi
    await s1.lire(`ExportRapports._garder(CLE_EXPORT_SHEET_ALLIANCE, "{}")`);
    expect(Object.keys(commun.valeurs).sort()).toEqual([
      "fzzz_exportSheet",
      "fzzz_exportSheetAlliance_s1",
      "fzzz_exportSheet_s1",
    ]);
  });
});

describe("site de suivi des convois : celui des réglages, accepté par le joueur", () => {
  const SCRIPTS = ["js/class/Utils.js", "js/class/OuafSuivi.js"];

  test("sans site dans les réglages : aucun site, rien n'est demandé au site", async () => {
    const p = avecStockage(creerPage(SCRIPTS, "", S1), stockageCommun());
    expect(p.lire(`OuafSuivi.site()`)).toBeNull();
    expect(
      await p.lire(`OuafSuivi.requete("GET", "/api/mes").then(() => "ok", (e) => e.name)`),
    ).toBe("site");
  });

  test("mot de passe envoyé seulement au site accepté ; accord et mot de passe propres au serveur", async () => {
    const commun = stockageCommun(),
      s5 = avecStockage(creerPage(SCRIPTS, "", S5), commun),
      s1 = avecStockage(creerPage(SCRIPTS, "", S1), commun);
    reglagesLus(s5, { siteConvois: SITE + "/" });
    reglagesLus(s1, { siteConvois: SITE });
    expect(s5.lire(`OuafSuivi.site()`)).toEqual({
      url: SITE + "/",
      origine: SITE,
      hote: "convois.example.org",
    });
    await s5.lire(`OuafSuivi.enregistrerCode("code-invente")`);
    // pas encore accepté : le mot de passe reste, mais n'est pas donné pour un envoi
    expect(await s5.lire(`OuafSuivi.lireCode()`)).toBe("");
    expect(await s5.lire(`OuafSuivi.codeEnregistre()`)).toBe("code-invente");
    await s5.lire(`OuafSuivi.accepterSite()`);
    expect(await s5.lire(`OuafSuivi.lireCode()`)).toBe("code-invente");
    // l'autre serveur : ni l'accord ni le mot de passe du s5
    expect(await s1.lire(`OuafSuivi.siteAccepte()`)).toBe(false);
    expect(await s1.lire(`OuafSuivi.codeEnregistre()`)).toBe("");
    expect(Object.keys(commun.valeurs).sort()).toEqual([
      "fzzz_ouafCode",
      "fzzz_siteConvoisAccepte",
    ]);
  });

  test("réglages changés pour un autre site : plus accepté ; l'accepter efface le mot de passe", async () => {
    const commun = stockageCommun(),
      p = avecStockage(creerPage(SCRIPTS, "", S5), commun);
    reglagesLus(p, { siteConvois: SITE });
    await p.lire(`OuafSuivi.accepterSite().then(() => OuafSuivi.enregistrerCode("code-invente"))`);
    reglagesLus(p, { siteConvois: AUTRE_SITE });
    expect(await p.lire(`OuafSuivi.siteAccepte()`)).toBe(false);
    expect(await p.lire(`OuafSuivi.lireCode()`)).toBe("");
    await p.lire(`OuafSuivi.accepterSite()`);
    expect(await p.lire(`OuafSuivi.siteAccepte()`)).toBe(true);
    expect(await p.lire(`OuafSuivi.codeEnregistre()`)).toBe("");
    // revenu au même site : rien n'est effacé
    await p.lire(`OuafSuivi.enregistrerCode("nouveau")`);
    await p.lire(`OuafSuivi.accepterSite()`);
    expect(await p.lire(`OuafSuivi.codeEnregistre()`)).toBe("nouveau");
  });

  test("même site passé en https : toujours accepté, mot de passe et cookie gardés, l'accord suit la nouvelle adresse", async () => {
    const commun = stockageCommun(),
      p = avecStockage(creerPage(SCRIPTS, "", S5), commun),
      https = SITE.replace("http:", "https:");
    reglagesLus(p, { siteConvois: SITE });
    await p.lire(`OuafSuivi.accepterSite().then(() => OuafSuivi.enregistrerCode("code-invente"))`);
    p.lire(`localStorage.setItem("fzzz_ouafCookieEnvoye", ${JSON.stringify(SITE)})`);
    reglagesLus(p, { siteConvois: https + "/" });
    expect(await p.lire(`OuafSuivi.siteAccepte()`)).toBe(true);
    expect(await p.lire(`OuafSuivi.lireCode()`)).toBe("code-invente");
    expect(commun.valeurs.fzzz_siteConvoisAccepte).toBe(https);
    expect(p.lire(`localStorage.getItem("fzzz_ouafCookieEnvoye")`)).toBe(https);
    // « Accepter ce site » ensuite (Préférences) : rien n'est effacé
    await p.lire(`OuafSuivi.accepterSite()`);
    expect(commun.valeurs.fzzz_ouafCode).toBe("code-invente");
    // « Accepter ce site » avant toute autre lecture de l'accord : rien n'est effacé non plus
    const q = avecStockage(creerPage(SCRIPTS, "", S5), stockageCommun());
    reglagesLus(q, { siteConvois: SITE });
    await q.lire(`OuafSuivi.accepterSite().then(() => OuafSuivi.enregistrerCode("code-invente"))`);
    reglagesLus(q, { siteConvois: https });
    await q.lire(`OuafSuivi.accepterSite()`);
    expect(await q.lire(`OuafSuivi.lireCode()`)).toBe("code-invente");
    // la requête part vers https
    p.lire(
      `window.ENVOIS = []; chrome.runtime = { sendMessage: (m) => { ENVOIS.push(m.site); return Promise.resolve({ ok: true, statut: 200, donnees: {} }); } }`,
    );
    await p.lire(`OuafSuivi.requete("GET", "/api/mes")`);
    expect(p.lire(`ENVOIS`)).toEqual([https]);
  });

  test("jamais de https vers http, ni vers un autre hôte ou un autre port : à accepter de nouveau, mot de passe effacé", async () => {
    const cas: Array<[string, string]> = [
      ["https://convois.example.org", "http://convois.example.org"],
      ["http://convois.example.org", "https://autre.example.org"],
      ["http://convois.example.org", "https://convois.example.org:8443"],
      ["http://convois.example.org:8080", "https://convois.example.org"],
      ["http://convois.example.org", "https://www.convois.example.org"],
    ];
    for (const [avant, apres] of cas) {
      const commun = stockageCommun(),
        p = avecStockage(creerPage(SCRIPTS, "", S5), commun);
      reglagesLus(p, { siteConvois: avant });
      await p.lire(
        `OuafSuivi.accepterSite().then(() => OuafSuivi.enregistrerCode("code-invente"))`,
      );
      reglagesLus(p, { siteConvois: apres });
      expect([avant, apres, await p.lire(`OuafSuivi.siteAccepte()`)]).toEqual([
        avant,
        apres,
        false,
      ]);
      expect(await p.lire(`OuafSuivi.lireCode()`)).toBe("");
      expect(commun.valeurs.fzzz_siteConvoisAccepte).toBe(avant);
      await p.lire(`OuafSuivi.accepterSite()`);
      expect(commun.valeurs.fzzz_ouafCode).toBeUndefined();
    }
    const p = creerPage(SCRIPTS, "", S5);
    expect(p.lire(`OuafSuivi.passeEnHttps("http://a.example", "https://a.example")`)).toBe(true);
    for (const [a, b] of [
      ["", "https://a.example"],
      ["http://a.example", ""],
      ["http://a.example/", "https://a.example"],
      ["https://a.example", "https://a.example"],
    ])
      expect(p.lire(`OuafSuivi.passeEnHttps(${JSON.stringify(a)}, ${JSON.stringify(b)})`)).toBe(
        false,
      );
  });

  test("site qui répond depuis une autre adresse (http redirigé vers https) : noté au journal, connexion refusée expliquée", async () => {
    const commun = stockageCommun(),
      p = avecStockage(creerPage(SCRIPTS, "", S5), commun),
      https = SITE.replace("http:", "https:");
    commun.valeurs.fzzz_ouafCode = "code-invente";
    p.lire(`Journal.installer(); Journal.vider()`);
    reglagesLus(p, { siteConvois: SITE });
    await p.lire(`OuafSuivi.accepterSite()`);
    // 301 ou 302 : le POST de connexion arrive en GET, sans le mot de passe
    p.lire(
      `chrome.runtime = { sendMessage: (m) => Promise.resolve({ ok: true, statut: 200, donnees: { connecte: false }, redirection: ${JSON.stringify(https)} }) }`,
    );
    const e = await p.lire<{ nom: string; message: string }>(
      `OuafSuivi.connecter().then(() => null, (e) => ({ nom: e.name, message: e.message }))`,
    );
    expect(e.nom).toBe("site");
    expect(e.message).toBe(
      `le site de suivi répond depuis ${https} : un chef doit écrire cette adresse sur la ligne « Site de suivi des convois » du sujet « Réglages de l'extension »`,
    );
    const notes = p.lire<any[]>(`Journal.entrees().filter((n) => n.s == "Suivi des convois")`);
    expect(notes.map((n) => [n.n, n.m])).toEqual([
      [
        "erreur",
        `POST /api/session : le site répond depuis ${https}, les réglages de l'alliance donnent ${SITE}`,
      ],
    ]);
  });

  test("requête : vers l'origine du site accepté, jamais vers un site non accepté", async () => {
    const commun = stockageCommun(),
      p = avecStockage(creerPage(SCRIPTS, "", S5), commun);
    p.lire(
      `window.ENVOIS = []; chrome.runtime = { sendMessage: (m) => { ENVOIS.push(m); return Promise.resolve({ ok: true, statut: 200, donnees: {} }); } }`,
    );
    reglagesLus(p, { siteConvois: SITE + "/suivi/" });
    expect(
      await p.lire(`OuafSuivi.requete("GET", "/api/mes").then(() => "ok", (e) => e.name)`),
    ).toBe("site");
    await p.lire(`OuafSuivi.accepterSite()`);
    expect(await p.lire(`OuafSuivi.requete("GET", "/api/mes").then(() => "ok")`)).toBe("ok");
    expect(p.lire(`ENVOIS`)).toEqual([
      { type: "fzzz_ouaf", site: SITE, methode: "GET", chemin: "/api/mes", corps: undefined },
    ]);
  });

  const page = (url: string, reglages: Record<string, unknown> | null, accepte = "") => {
    const p = creerPage(
      [
        "js/class/Utils.js",
        "js/class/OuafSuivi.js",
        "js/class/VerifConvois.js",
        "js/page/CommerceFzzz.js",
      ],
      "var TOAST_INFO = {}; var Horloge = { maintenant: () => 0 };",
      url,
    );
    const commun = stockageCommun();
    if (accepte)
      commun.valeurs[url == S5 ? "fzzz_siteConvoisAccepte" : "fzzz_siteConvoisAccepte_s1"] =
        accepte;
    avecStockage(p, commun);
    if (reglages) reglagesLus(p, reglages);
    p.lire(`(() => {
      window.lus = [];
      document.body.innerHTML = '<div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
      OuafSuivi.convoisJeu = () => (lus.push("convois"), []);
      CommerceFzzz.membresSuivis = () => lus.push("récapitulatif");
      ReglagesAlliance.charger = () => (lus.push("forum"), Promise.resolve(ReglagesAlliance.garde() || { section: true, sujet: false, reglages: ReglagesAlliance.vides() }));
    })()`);
    return p;
  };
  const attendre = () => new Promise((r) => setTimeout(r, 0));

  test("page Convois : rien sans site ; site pas accepté : la demande d'accord, sans suivi ; accepté : le suivi", async () => {
    const sans = page(S1, {});
    await sans.lire(`CommerceFzzz.suivi()`);
    expect(sans.lire(`lus`)).toEqual([]);
    expect(
      sans.lire(`$(".o_convoisSite, .o_ouafLigne, #o_convoisMembres, #o_verifConvois").length`),
    ).toBe(0);
    // réglages jamais lus dans ce navigateur : lus d'abord
    const jamais = page(S1, null);
    await jamais.lire(`CommerceFzzz.suivi()`);
    expect(jamais.lire(`lus`)).toEqual(["forum"]);

    const propose = page(S1, { siteConvois: SITE });
    await propose.lire(`CommerceFzzz.suivi()`);
    expect(propose.lire(`lus`)).toEqual([]);
    expect(propose.lire(`$("#o_verifConvois").length`)).toBe(0);
    expect(propose.lire<string>(`$(".o_convoisSite").text()`)).toContain(
      "ses réglages donnent le site convois.example.org",
    );
    propose.lire(`$(".o_convoisSite button").trigger("click")`);
    await attendre();
    await attendre();
    expect(propose.lire(`lus`)).toEqual(["convois", "récapitulatif"]);
    expect(propose.lire(`$(".o_convoisSite").length`)).toBe(0);
    expect(propose.lire(`$("#o_verifConvois").length`)).toBe(1);

    const accepte = page(S5, { siteConvois: SITE }, SITE);
    await accepte.lire(`CommerceFzzz.suivi()`);
    expect(accepte.lire(`lus`)).toEqual(["convois", "récapitulatif"]);
    // vérification des convois : le bloc, rien n'est lu avant son clic
    expect(accepte.lire(`$("#o_verifConvois #o_verifLancer").length`)).toBe(1);
  });

  test("page Convois : site accepté en http, réglages passés en https : le suivi sans nouvelle demande d'accord", async () => {
    const p = page(S5, { siteConvois: SITE.replace("http:", "https:") + "/" }, SITE);
    await p.lire(`CommerceFzzz.suivi()`);
    expect(p.lire(`lus`)).toEqual(["convois", "récapitulatif"]);
    expect(p.lire(`$(".o_convoisSite").length`)).toBe(0);
    expect(p.lire(`$("#o_verifConvois").length`)).toBe(1);
  });

  test("Préférences → Convois : sans site, une phrase qui renvoie aux réglages de l'alliance", () => {
    const p = creerPage(
      [
        "js/class/Utils.js",
        "js/class/OuafSuivi.js",
        "js/boite/Boite.js",
        "js/class/Tutoriel.js",
        "js/boite/Parametres.js",
      ],
      "",
      S1,
    );
    p.lire(`document.body.innerHTML = '<div id="o_tabsParametreConvois"></div>';
      BoiteParametre.prototype.ongletConvois.call(BoiteParametre.prototype)`);
    expect(p.lire<string>(`$("#o_tabsParametreConvois").text()`)).toBe(
      "Aucun site de suivi des convois dans les réglages de ton alliance : un chef l'écrit sur la ligne « Site de suivi des convois » du sujet « Réglages de l'extension » (onglet Partage de données, section « Fonctionnement sur les autres serveurs »).",
    );
    expect(p.lire(`$("#o_ouafCode").length`)).toBe(0);
  });
});

describe("aucune information de l'alliance dans le code publié", () => {
  // fichiers injectés dans le jeu ou qui construisent le script publié
  const fichiers = (dossier: string): string[] =>
    readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory()
        ? e.name == "lib"
          ? []
          : fichiers(join(dossier, e.name))
        : /\.(js|ts|html|css)$/.test(e.name)
          ? [join(dossier, e.name)]
          : [],
    );
  const PUBLIES = [
    ...fichiers("public"),
    ...fichiers("userscript"),
    ...fichiers("entrypoints"),
    "scripts/userscript.ts",
    "wxt.config.ts",
  ];

  test("ni le site de suivi d'une alliance, ni l'adresse d'un script Google, ni une liste de joueurs", () => {
    const trouves = PUBLIES.flatMap((f) => {
      const texte = readFileSync(join(RACINE, f), "utf8");
      return [
        /ouafchaine/i,
        /macros\/s\/AKfy[\w-]{8,}/,
        /CHASSEURS_PAR_DEFAUT|JOURNAL_JOUEURS|SERVEUR_OUAF/,
      ]
        .filter((motif) => motif.test(texte))
        .map((motif) => `${f} : ${motif}`);
    });
    expect(trouves).toEqual([]);
  });
});

describe("aucune adresse Google réelle dans le dépôt (public), tests et documentation compris", () => {
  // l'adresse d'un script Google permet d'écrire dans le fichier : elle vient des
  // réglages de l'alliance ou du navigateur du joueur. Les adresses inventées des
  // tests sont bien plus courtes que les vraies (id de déploiement d'environ 72
  // caractères, id de fichier de 44)
  const ADRESSES_GOOGLE = [
    /AKfy[\w-]{30,}/, // application Web Apps Script (…/macros/s/<id>/exec)
    /google\.com\/(?:[\w.-]+\/)*d\/(?:e\/)?[\w-]{25,}/, // fichier Docs, Sheets ou Drive, projet Apps Script
    /user_content_key=[\w-]{40,}/, // page de réponse d'un script
    /["'`]1[\w-]{43}["'`]/, // identifiant nu d'un fichier
  ];
  const trouvees = (texte: string): string[] =>
    ADRESSES_GOOGLE.filter((motif) => motif.test(texte)).map(String);

  test("les motifs attrapent les vraies formes, pas les adresses inventées des tests", () => {
    const id = (n: number) => "Ab1-_".repeat(Math.ceil(n / 5)).slice(0, n);
    for (const vraie of [
      `https://script.google.com/macros/s/AKfycb${id(66)}/exec`,
      `https://script.google.com/a/macros/exemple.org/s/AKfycb${id(66)}/exec`,
      `https://docs.google.com/spreadsheets/d/1${id(43)}/edit#gid=0`,
      `https://docs.google.com/spreadsheets/d/e/2PACX-${id(80)}/pubhtml`,
      `https://drive.google.com/file/d/1${id(32)}/view`,
      `https://script.google.com/d/1${id(56)}/edit`,
      `https://script.googleusercontent.com/macros/echo?user_content_key=${id(120)}&lib=M${id(30)}`,
      `SpreadsheetApp.openById("1${id(43)}")`,
    ])
      expect(trouvees(vraie).length).toBeGreaterThan(0);
    for (const inventee of [
      "https://script.google.com/macros/s/AKfyInventeePourLesTests/exec",
      "https://docs.google.com/spreadsheets/d/fichierInvente/edit",
      "https://script.googleusercontent.com/macros/echo?user_content_key=abc",
    ])
      expect(trouvees(inventee)).toEqual([]);
  });

  test("dans aucun fichier suivi par git", () => {
    const git = Bun.spawnSync({ cmd: ["git", "ls-files", "-z"], cwd: RACINE });
    expect(git.exitCode).toBe(0);
    const suivis = git.stdout.toString().split("\0").filter(Boolean);
    expect(suivis.length).toBeGreaterThan(100);
    const trouves = suivis.flatMap((f) => {
      const contenu = readFileSync(join(RACINE, f));
      if (contenu.includes(0)) return []; // image
      return trouvees(contenu.toString("utf8")).map((motif) => `${f} : ${motif}`);
    });
    expect(trouves).toEqual([]);
  });
});
