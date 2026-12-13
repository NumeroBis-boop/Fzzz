import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Récapitulatif de la page Convois : les demandes d'avance du site de suivi
 * (page Avances, « Demandes d'avance ») après le convoi à faire, « (+montant) »
 * en vert, et « (+avance) » en vert et en gras dans la colonne « Statut des
 * stocks » (demandes du mainteneur, 26/11/2026). Le site les donne dans le champ
 * `demandes` de /api/avances (réponse relevée par le mainteneur le
 * 26/11/2026). Un joueur à plusieurs statuts a une ligne par statut, le convoi
 * sur la première (demande du 13/12/2026), et des lignes fictives en montrent
 * les cas au seul DoggyBag. Joueurs et montants inventés.
 */
const page = creerPage(
  [
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
    "js/class/ExportJoueurs.js",
    "js/class/OuafSuivi.js",
    "js/class/ProfilConvois.js",
    "js/page/Alliance.js",
    "js/page/CommerceFzzz.js",
  ],
  `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
   var METHODE_FLOOD = ["Standard", "Optimisée", "Uniforme", "Dégressive"], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
   var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"];
   var NOW = moment("2026-11-26T09:00:00").valueOf();
   var Horloge = { serveur: () => moment(NOW), maintenant: () => NOW, clic: () => moment(NOW) };
   var PartageChasses = {};`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

const MES = {
  vide: false,
  lignes: [
    { de: "Moi", vers: "Alpha", demande: 6452503, envoye: 0, sans_reception: false },
    { de: "Moi", vers: "Bravo", demande: 1231594, envoye: 0, sans_reception: false },
  ],
  membres: ["Alpha", "Bravo", "Charlie", "Delta", "Moi"],
  pseudo: "Moi",
};

/** Réponse de /api/avances, de la forme relevée sur le site. */
const AVANCES = {
  vide: false,
  lignes: [],
  membres: ["Alpha", "Bravo", "Charlie", "Delta", "Moi"],
  suggestions: [{ pseudo: "Bravo", solde: -7888174.05, besoin: 7888174.05 }],
  // casse du site différente de celle du Récapitulatif ; Delta n'est pas suivi
  demandes: [
    { pseudo: "alpha", montant: 31000000.0 },
    { pseudo: "Charlie", montant: 1500.0 },
    { pseudo: "Delta", montant: 2000.0 },
    { pseudo: "Moi", montant: 1.0 },
  ],
  totaux: { lignes: 0, montant: 0, recues: 0, recu: 0 },
  recues: [],
  pseudo: "Moi",
  ma_demande: { pseudo: "Moi", montant: 1.0 },
};

/**
 * Page Convois ouverte, Alpha, Bravo et Charlie suivis (Charlie : aucun convoi
 * prévu vers lui). `avances` : réponse de /api/avances, ou "erreur" (refusée).
 */
async function ouvrir(
  avances: object | "erreur" = AVANCES,
  mesEnAttente = false,
  { mes = MES as object, colonne = true, balance = {} as object, pseudo = "Moi" } = {},
) {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_convoisMembres", JSON.stringify(["Alpha", "Bravo", "Charlie"]));
    if (!${colonne}) localStorage.setItem("fzzz_affichage_convoisSansReceptionColonne", "0");
    localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { siteConvois: "http://convois.invalid" } }));
    $.toast = () => {};
    // une page par test : pas les écouteurs des pages d'avant
    $(document).off(EVENEMENT_CONVOI_ENREGISTRE);
    window.lectures = [];
    window.notes = [];
    Journal.info = (source, message) => notes.push(source + " : " + message);
    window.monProfil = new Joueur({ pseudo: ${JSON.stringify(pseudo)}, x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0] });
    OuafSuivi.lireCode = () => Promise.resolve("secret");
    OuafSuivi.connecter = () => Promise.resolve();
    OuafSuivi.requete = (methode, chemin) => {
      lectures.push(methode + " " + chemin);
      if (chemin == "/api/mes")
        return ${mesEnAttente} ? new Promise(() => {}) : Promise.resolve(${JSON.stringify(mes)});
      if (chemin == "/api/balance") return Promise.resolve(${JSON.stringify(balance)});
      if (chemin == "/api/avances")
        return ${JSON.stringify(avances)} == "erreur"
          ? Promise.reject(Object.assign(new Error("HTTP 500"), { name: "reseau" }))
          : Promise.resolve(${JSON.stringify(avances)});
      return Promise.resolve({});
    };
    document.body.innerHTML = '<div id="data"><div id="pseudo">Moi</div><div id="tag_alliance">TAG</div></div><div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
    CommerceFzzz.membresSuivis();
  })()`);
  // les deux lectures du site finies (succès ou refus)
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
  if (!mesEnAttente)
    expect(
      lire<string>(`$("#o_convoisMembres tr[data-pseudo='Alpha'] td:eq(1)").text().trim()`),
    ).not.toBe("…");
}
const cellule = (pseudo: string) =>
  lire<string>(
    `$("#o_convoisMembres tr[data-pseudo='${pseudo}'] td:eq(1)").text().replace(/\\s+/g, " ").trim()`,
  );
const avance = (pseudo: string) =>
  lire<string | null>(
    `$("#o_convoisMembres tr[data-pseudo='${pseudo}'] .o_convoisAvance").text() || null`,
  );
/** Colonne « Statut des stocks » (3e colonne quand elle est cochée). */
const statut = (pseudo: string) =>
  lire<string>(
    `$("#o_convoisMembres tr[data-pseudo='${pseudo}'] td:eq(2)").text().replace(/\s+/g, " ").trim()`,
  );
/** Texte de chaque ligne d'une cellule : ses sous-lignes, sinon la cellule entière. */
const lignes = (pseudo: string, col: number) =>
  lire<string[]>(
    `(() => {
      let $td = $("#o_convoisMembres tr[data-pseudo='${pseudo}'] td:eq(${col})"),
        $l = $td.find(".o_convoisSousLigne");
      return ($l.length ? $l.toArray() : $td.toArray()).map((e) => $(e).text().replace(/\\s+/g, " ").trim());
    })()`,
  );
const nombre = (n: number) => lire<string>(`numeral(${n}).format()`).replace(/\s+/g, " ");

describe("demandes d'avance lues dans /api/avances", () => {
  test("montant par joueur, casse du pseudo ignorée ; montant nul, négatif ou absent ignoré", () => {
    expect(
      lire(`[...OuafSuivi.demandesAvance([
        { pseudo: "Alpha", montant: 31000000.0 },
        { pseudo: "bravo", montant: 0 },
        { pseudo: "Charlie", montant: -5 },
        { pseudo: "Delta" },
        { montant: 12 },
        null,
        { pseudo: "Echo", montant: "2500" },
      ])]`),
    ).toEqual([
      ["alpha", 31000000],
      ["echo", 2500],
    ]);
    expect(lire(`OuafSuivi.demandesAvance(undefined).size`)).toBe(0);
    expect(lire(`OuafSuivi.demandesAvance({}).size`)).toBe(0);
  });
});

describe("Récapitulatif : « (+montant) » en vert après le convoi à faire", () => {
  test("convoi à faire puis l'avance demandée ; sans demande, rien ; sans convoi prévu, l'avance à la place du « — »", async () => {
    await ouvrir();
    // la case « Je ne souhaite pas recevoir de convois » : mon profil, lu une fois ;
    // le choix des autres membres : la page Soldes, lue une fois (1.176.0)
    expect(lire(`lectures.slice().sort()`)).toEqual([
      "GET /api/avances",
      "GET /api/balance",
      "GET /api/mes",
      "GET /api/profil",
    ]);
    // convoi sur la première ligne, avance dessous (demande du 13/12/2026)
    expect(lignes("Alpha", 1)).toEqual([nombre(6452503), `(+${nombre(31000000)})`]);
    expect(avance("Alpha")).toBe(`(+${lire<string>(`numeral(31000000).format()`)})`);
    expect(cellule("Bravo")).toBe(nombre(1231594));
    expect(avance("Bravo")).toBeNull();
    // demande du mainteneur, 26/11/2026 : sans montant de convoi, l'avance remplace le tiret
    expect(cellule("Charlie")).toBe(`(+${nombre(1500)})`);
    expect(
      lire<number>(`$("#o_convoisMembres tr[data-pseudo='Charlie'] .o_convoisAvance").length`),
    ).toBe(1);
    // un joueur qui n'est pas suivi n'ajoute pas de ligne
    expect(lire<number>(`$("#o_convoisMembres tr[data-pseudo]").length`)).toBe(3);
  });

  test("convoi prévu déjà tout livré (« 0 ») : le 0 reste, l'avance après lui", async () => {
    const mes = {
      ...MES,
      lignes: MES.lignes.map((l) => (l.vers == "Bravo" ? { ...l, envoye: l.demande } : l)),
    };
    const avances = {
      ...AVANCES,
      demandes: [...AVANCES.demandes, { pseudo: "Bravo", montant: 700.0 }],
    };
    await ouvrir(avances, false, { mes });
    expect(lignes("Bravo", 1)).toEqual(["0", `(+${nombre(700)})`]);
  });

  test("info-bulle de l'avance ; le clic sur le convoi à faire garde son montant, pas celui de l'avance", async () => {
    await ouvrir();
    const $a = `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisAvance")`;
    expect(lire<string>(`${$a}.attr("title")`)).toContain("Avance demandée par Alpha");
    expect(
      lire<number>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisMembreMontant").data("montant")`,
      ),
    ).toBe(6452503);
    // l'avance n'est pas un lien
    expect(lire<number>(`${$a}.closest("a").length`)).toBe(0);
  });

  test("convoi sur la première ligne du joueur, avance dessous, chaque statut sur sa ligne (demande du 13/12/2026)", async () => {
    await ouvrir();
    const sousLignes = (p: string, col: number) =>
      lire<string[]>(
        `$("#o_convoisMembres tr[data-pseudo='${p}'] td:eq(${col}) .o_convoisSousLigne").map((i, e) => e.dataset.ligne).get()`,
      );
    const classe = (p: string) =>
      lire<string>(`$("#o_convoisMembres tr[data-pseudo='${p}']").attr("class") || ""`);
    // Alpha : convoi et avance, deux lignes alignées d'une colonne à l'autre
    expect(sousLignes("Alpha", 1)).toEqual(["convoi", "avance"]);
    expect(sousLignes("Alpha", 2)).toEqual(["convoi", "avance"]);
    expect(lignes("Alpha", 2)).toEqual(["✅", "(+avance)"]);
    expect(classe("Alpha")).toBe("o_convoisPlusieurs");
    // le lien du convoi à faire sur la première ligne, l'avance sur la deuxième
    expect(
      lire<number>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisSousLigne[data-ligne='convoi'] .o_convoisMembreMontant").length`,
      ),
    ).toBe(1);
    expect(
      lire<number>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisSousLigne[data-ligne='avance'] .o_convoisAvance").length`,
      ),
    ).toBe(1);
    // un seul statut (Bravo : le convoi ; Charlie : l'avance seule) : une ligne, comme avant
    for (const p of ["Bravo", "Charlie"]) {
      expect(sousLignes(p, 1)).toEqual([]);
      expect(sousLignes(p, 2)).toEqual([]);
      expect(classe(p)).toBe("");
    }
    expect(lignes("Charlie", 1)).toEqual([`(+${nombre(1500)})`]);
    expect(lignes("Charlie", 2)).toEqual(["(+avance)"]);
    const css = readFileSync(join(__dirname, "..", "public", "css", "outiiil.css"), "utf8").replace(
      /\/\*[\s\S]*?\*\//g,
      "",
    );
    // les lignes d'un joueur ne se replient pas (alignement), le joueur et ses temps sur la première
    expect(css).toMatch(/\.o_convoisMembres \.o_convoisSousLigne \{\s*white-space: nowrap;/);
    expect(css).toMatch(
      /\.o_convoisMembres tr\.o_convoisPlusieurs > td \{\s*vertical-align: baseline;/,
    );
    // cellules des membres sur une ligne, sauf « Statut des stocks » (« ⚠️ Plein ⚠️ ») ; liens du pied
    expect(css).toMatch(
      /\.o_convoisMembres td,\s*\.o_convoisMembres th \{[^}]*white-space: nowrap;/,
    );
    const replis = [...css.matchAll(/([^{}]*)\{[^}]*white-space: normal;[^}]*\}/g)]
      .map((m) => (m[1] ?? "").trim())
      .filter((sel) => /\.o_convoisMembres\b[^,]*\btd\b/.test(sel));
    expect(replis).toEqual([
      ".o_convoisMembres tfoot td[colspan]",
      ".o_convoisMembres td.o_convoisMembreStatut",
    ]);
    expect(css).toMatch(/\.o_convoisMembres \.o_convoisAvance \{\s*color: var\(--fzzz-succes\);/);
  });

  test("colonne « Statut des stocks » : « (+avance) » en vert et en gras ; « ✅ » reste sur la ligne du convoi, l'avance seule le remplace", async () => {
    await ouvrir();
    // forme demandée par le mainteneur le 26/11/2026 : « (+avance) » ; la coche sur la ligne
    // du convoi d'Alpha (demande du 13/12/2026), « (+avance) » sur celle de son avance
    expect(lignes("Alpha", 2)).toEqual(["✅", "(+avance)"]);
    expect(statut("Charlie")).toBe("(+avance)");
    expect(statut("Bravo")).toBe("✅");
    const $mot = `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisAvanceStatut")`;
    expect(lire<string>(`${$mot}.attr("title")`)).toContain(
      `avance de ${lire<string>(`numeral(31000000).format()`)}`,
    );
    const css = readFileSync(join(__dirname, "..", "public", "css", "outiiil.css"), "utf8");
    expect(css).toMatch(
      /\.o_convoisMembres \.o_convoisAvanceStatut \{\s*color: var\(--fzzz-succes\);\s*font-weight: bold;/,
    );
    expect(lire<string>(`$("#o_convoisMembres thead th:eq(2)").attr("title")`)).toContain(
      "(+avance) : a demandé une avance",
    );
  });

  test("ne veut pas de convois et a demandé une avance : « ⚠️ Plein ⚠️ » sur la ligne du convoi, « (+avance) » sur la sienne ; sans convoi, les deux sur la seule ligne", async () => {
    const mes = {
      ...MES,
      lignes: MES.lignes.map((l) => (l.vers == "Alpha" ? { ...l, sans_reception: true } : l)),
    };
    // Charlie (aucun convoi prévu) : son choix par la page Soldes
    const balance = { membres: [{ pseudo: "Charlie", sans_reception: true }] };
    await ouvrir(AVANCES, false, { mes, balance });
    expect(lignes("Alpha", 2)).toEqual(["⚠️ Plein ⚠️", "(+avance)"]);
    expect(
      lire<number>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisSousLigne[data-ligne='convoi'] .o_convoisPlein").length`,
      ),
    ).toBe(1);
    expect(lignes("Charlie", 1)).toEqual([`(+${nombre(1500)})`]);
    expect(lignes("Charlie", 2)).toEqual(["⚠️ Plein ⚠️ (+avance)"]);
  });

  test("colonne décochée dans les Préférences : pas de colonne, le « (+montant) » reste", async () => {
    await ouvrir(AVANCES, false, { colonne: false });
    expect(lire<number>(`$("#o_convoisMembres .o_convoisAvanceStatut").length`)).toBe(0);
    expect(lignes("Alpha", 1)).toEqual([nombre(6452503), `(+${nombre(31000000)})`]);
  });

  test("demandes illisibles : le convoi à faire s'affiche quand même, sans avance, et le journal le note", async () => {
    await ouvrir("erreur");
    expect(cellule("Alpha")).toBe(nombre(6452503));
    expect(avance("Alpha")).toBeNull();
    expect(statut("Alpha")).toBe("✅");
    expect(lire<string[]>(`notes`)).toEqual(["Convois : demandes d'avance du site non lues"]);
  });

  test("demandes lues avant « Mes convois » : « … » seul tant que le convoi à faire n'est pas lu", async () => {
    await ouvrir(AVANCES, true);
    expect(cellule("Alpha")).toBe("…");
    expect(
      lire<string>(`$("#o_convoisMembres tr[data-pseudo='Alpha'] td:eq(1)").attr("class") || ""`),
    ).toBe("");
  });

  test("site sans champ « demandes » : rien d'ajouté", async () => {
    await ouvrir({ vide: false, lignes: [] });
    expect(cellule("Alpha")).toBe(nombre(6452503));
    expect(avance("Charlie")).toBeNull();
  });

  test("relues avec « Mes convois » après un convoi enregistré", async () => {
    await ouvrir();
    lire(`lectures = []; $(document).trigger(EVENEMENT_CONVOI_ENREGISTRE)`);
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
    expect(lire(`lectures.slice().sort()`)).toEqual(["GET /api/avances", "GET /api/mes"]);
  });
});

describe("lignes fictives du Récapitulatif, pour DoggyBag seulement (demande du 13/12/2026)", () => {
  const fictives = () =>
    lire<
      { nom: string; montants: string[]; statuts: string[]; types: string[]; cellules: number }[]
    >(`$("#o_convoisMembres tbody tr.o_convoisFictive").map((i, tr) => ({
      nom: $(tr).find("td:eq(0)").text(),
      montants: $(tr).find("td:eq(1) .o_convoisSousLigne").map((j, e) => $(e).text().replace(/\\s+/g, " ").trim()).get(),
      statuts: $(tr).find("td.o_convoisMembreStatut .o_convoisSousLigne").map((j, e) => $(e).text().replace(/\\s+/g, " ").trim()).get(),
      types: $(tr).find("td:eq(1) .o_convoisSousLigne").map((j, e) => e.dataset.ligne).get(),
      cellules: $(tr).children("td").length,
    })).get()`);

  test("les quatre cas en tête du tableau : convoi, avance et place libre ; convoi et avance ; convoi et place libre ; place libre et avance", async () => {
    await ouvrir(AVANCES, false, { pseudo: "DoggyBag" });
    const f = fictives();
    expect(f.map((l) => l.types)).toEqual([
      ["convoi", "avance", "libre"],
      ["convoi", "avance"],
      ["convoi", "libre"],
      ["avance", "libre"],
    ]);
    // la coche sur chaque ligne de convoi ; la place libre entre parenthèses avec un +, comme
    // l'avance (demandes du 13/12/2026)
    expect(f.map((l) => l.statuts)).toEqual([
      ["✅", "(+avance)", "(Place libre)"],
      ["✅", "(+avance)"],
      ["✅", "(Place libre)"],
      ["(+avance)", "(Place libre)"],
    ]);
    expect(f[0]!.montants).toEqual([
      nombre(2500000),
      `(+${nombre(1000000)})`,
      `(+${nombre(750000)})`,
    ]);
    expect(f[2]!.montants).toEqual([nombre(2500000), `(+${nombre(750000)})`]);
    expect(f[3]!.montants).toEqual([`(+${nombre(1000000)})`, `(+${nombre(750000)})`]);
    expect(f.map((l) => l.nom)).toEqual(["Fictif 1", "Fictif 2", "Fictif 3", "Fictif 4"]);
    // en tête, avant les membres suivis
    expect(
      lire<boolean[]>(
        `$("#o_convoisMembres tbody tr").slice(0, 5).map((i, tr) => $(tr).hasClass("o_convoisFictive")).get()`,
      ),
    ).toEqual([true, true, true, true, false]);
    // ni pseudo (tutoriel, Total, tri), ni lien qui remplit un convoi, ni ✕
    const $f = `$("#o_convoisMembres tbody tr.o_convoisFictive")`;
    expect(lire<number>(`${$f}.filter("[data-pseudo]").length`)).toBe(0);
    expect(lire<number>(`${$f}.find("a").length`)).toBe(0);
    expect(lire<number>(`${$f}.find(".o_convoisMembreRetirer").length`)).toBe(0);
    expect(lire<number>(`$("#o_convoisMembres tbody tr[data-pseudo]").length`)).toBe(3);
    expect(lire<string>(`${$f}.first().attr("title")`)).toContain("Ligne fictive");
    // un tri les laisse en tête
    lire(`$("#o_convoisMembres th[data-tri='reste'] .o_triIcone").click()`);
    expect(
      lire<boolean[]>(
        `$("#o_convoisMembres tbody tr").slice(0, 5).map((i, tr) => $(tr).hasClass("o_convoisFictive")).get()`,
      ),
    ).toEqual([true, true, true, true, false]);
    lire(`localStorage.removeItem("fzzz_triConvoisMembres")`);
  });

  test("casse du pseudo ignorée ; aucun autre joueur ne les voit ; le Total ne les compte pas", async () => {
    await ouvrir(AVANCES, false, { pseudo: "doggybag" });
    expect(fictives()).toHaveLength(4);
    const total = lire<string>(`$("#o_convoisMembres .o_convoisTotalMontant").text()`);
    await ouvrir(AVANCES, false, { pseudo: "Moi" });
    expect(fictives()).toHaveLength(0);
    expect(lire<string>(`$("#o_convoisMembres .o_convoisTotalMontant").text()`)).toBe(total);
  });

  test("colonne « Statut des stocks » décochée : pas de cellule de statut, les lignes du convoi à faire restent", async () => {
    await ouvrir(AVANCES, false, { pseudo: "DoggyBag", colonne: false });
    const f = fictives();
    expect(f.map((l) => l.cellules)).toEqual([5, 5, 5, 5]);
    expect(f.map((l) => l.types)[0]).toEqual(["convoi", "avance", "libre"]);
  });
});
