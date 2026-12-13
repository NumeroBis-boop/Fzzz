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
 * sur la première (demande du 13/12/2026). Joueurs et montants inventés.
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
  {
    mes = MES as object,
    colonne = true,
    marques = true,
    balance = {} as object,
    pseudo = "Moi",
  } = {},
) {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_convoisMembres", JSON.stringify(["Alpha", "Bravo", "Charlie"]));
    if (!${colonne}) localStorage.setItem("fzzz_affichage_convoisSansReceptionColonne", "0");
    // ligne barrée et ligne en rouge décochées
    if (!${marques})
      ["Barree", "Rouge"].forEach((m) => localStorage.setItem("fzzz_affichage_convoisSansReception" + m, "0"));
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
/** Feuille de l'extension dans la page : styles calculés (trait, couleurs) des cellules. */
function feuille() {
  const doc = page.window.document;
  if (doc.getElementById("o_feuilleTest")) return;
  const style = doc.createElement("style");
  style.id = "o_feuilleTest";
  style.textContent = readFileSync(join(__dirname, "..", "public", "css", "outiiil.css"), "utf8");
  doc.head.appendChild(style);
}
/**
 * Morceaux de la ligne d'un joueur (chaque sous-ligne, sinon la cellule) répartis selon qu'ils
 * sont barrés ou non : le trait d'un élément passe sur tout son contenu, celui d'une cellule
 * sur toutes ses sous-lignes.
 */
const traits = (pseudo: string) =>
  lire<{ barres: string[]; nets: string[] }>(`(() => {
    let $tr = $("#o_convoisMembres tr[data-pseudo='${pseudo}']"),
      barre = (e) => {
        for (; e && e != $tr[0].parentNode; e = e.parentNode)
          if (/line-through/.test(getComputedStyle(e).getPropertyValue("text-decoration"))) return true;
        return false;
      },
      res = { barres: [], nets: [] };
    $tr.children("td").each((i, td) => {
      let $l = $(td).children(".o_convoisSousLigne");
      ($l.length ? $l.toArray() : [td]).forEach((e) =>
        res[barre(e) ? "barres" : "nets"].push($(e).text().replace(/\\s+/g, " ").trim()),
      );
    });
    return res;
  })()`);
const couleur = (selecteur: string) =>
  lire<string>(`getComputedStyle($("#o_convoisMembres ${selecteur}")[0]).color`);
const ROUGE = "#b00020";
const VERT = "#287a36";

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

  test("ne veut pas de convois et a demandé une avance : « ⚠️ Plein ⚠️ » sur la ligne du convoi, « (+avance) » sur la sienne ; sans convoi prévu, une ligne « — » pour lui au-dessus de l'avance", async () => {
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
    // demande du 13/12/2026 : « ⚠️ Plein ⚠️ » vise les convois classiques, l'avance garde sa ligne
    expect(lignes("Charlie", 1)).toEqual(["—", `(+${nombre(1500)})`]);
    expect(lignes("Charlie", 2)).toEqual(["⚠️ Plein ⚠️", "(+avance)"]);
    expect(
      lire<string[]>(
        `$("#o_convoisMembres tr[data-pseudo='Charlie'] td:eq(1) .o_convoisSousLigne").map((i, e) => e.dataset.ligne).get()`,
      ),
    ).toEqual(["convoi", "avance"]);
    expect(
      lire<string>(`$("#o_convoisMembres tr[data-pseudo='Charlie']").attr("class")`)
        .split(" ")
        .sort(),
    ).toEqual(["o_convoisBarree", "o_convoisPlusieurs", "o_convoisRouge"]);
  });

  test("ne veut pas de convois : seule la ligne du convoi classique est barrée et rouge, l'avance reste en vert et non barrée (demande du 13/12/2026)", async () => {
    const mes = {
      ...MES,
      lignes: MES.lignes.map((l) =>
        l.vers == "Alpha" || l.vers == "Bravo" ? { ...l, sans_reception: true } : l,
      ),
    };
    const balance = { membres: [{ pseudo: "Charlie", sans_reception: true }] };
    await ouvrir(AVANCES, false, { mes, balance });
    feuille();
    // joueur, temps de trajet et horaire de retour sont sur la première ligne, celle du convoi ;
    // « ⚠️ Plein ⚠️ » et la croix ne sont jamais barrés
    expect(traits("Alpha")).toEqual({
      barres: ["Alpha", nombre(6452503), "?", "—"],
      nets: [`(+${nombre(31000000)})`, "⚠️ Plein ⚠️", "(+avance)", "✕"],
    });
    expect(traits("Charlie")).toEqual({
      barres: ["Charlie", "—", "?", "—"],
      nets: [`(+${nombre(1500)})`, "⚠️ Plein ⚠️", "(+avance)", "✕"],
    });
    // sans avance : une seule ligne, barrée sauf « ⚠️ Plein ⚠️ » et la croix, comme avant
    expect(traits("Bravo")).toEqual({
      barres: ["Bravo", nombre(1231594), "?", "—"],
      nets: ["⚠️ Plein ⚠️", "✕"],
    });
    expect(couleur("tr[data-pseudo='Alpha'] .o_convoisMembreMontant")).toBe(ROUGE);
    expect(couleur("tr[data-pseudo='Alpha'] td:eq(0) a")).toBe(ROUGE);
    expect(couleur("tr[data-pseudo='Alpha'] .o_convoisAvance")).toBe(VERT);
    expect(couleur("tr[data-pseudo='Alpha'] .o_convoisAvanceStatut")).toBe(VERT);
    expect(couleur("tr[data-pseudo='Charlie'] .o_convoisSousLigne[data-ligne='convoi']")).toBe(
      ROUGE,
    );
    expect(couleur("tr[data-pseudo='Charlie'] .o_convoisAvance")).toBe(VERT);
  });

  test("aucune marque cochée : rien de signalé, une avance sans convoi seule sur sa ligne comme avant", async () => {
    const mes = {
      ...MES,
      lignes: MES.lignes.map((l) => (l.vers == "Alpha" ? { ...l, sans_reception: true } : l)),
    };
    const balance = { membres: [{ pseudo: "Charlie", sans_reception: true }] };
    await ouvrir(AVANCES, false, { mes, balance, colonne: false, marques: false });
    expect(lire(`lectures`)).not.toContain("GET /api/balance");
    expect(lignes("Charlie", 1)).toEqual([`(+${nombre(1500)})`]);
    const classe = (p: string) =>
      lire<string>(`$("#o_convoisMembres tr[data-pseudo='${p}']").attr("class") || ""`);
    expect(classe("Charlie")).toBe("");
    expect(lignes("Alpha", 1)).toEqual([nombre(6452503), `(+${nombre(31000000)})`]);
    expect(classe("Alpha")).toBe("o_convoisPlusieurs");
  });

  test("colonne « Statut des stocks » seule : la ligne « — » et « ⚠️ Plein ⚠️ » au-dessus de l'avance, rien de barré ni de rouge", async () => {
    const balance = { membres: [{ pseudo: "Charlie", sans_reception: true }] };
    await ouvrir(AVANCES, false, { balance, marques: false });
    expect(lignes("Charlie", 1)).toEqual(["—", `(+${nombre(1500)})`]);
    expect(lignes("Charlie", 2)).toEqual(["⚠️ Plein ⚠️", "(+avance)"]);
    expect(lire<string>(`$("#o_convoisMembres tr[data-pseudo='Charlie']").attr("class")`)).toBe(
      "o_convoisPlusieurs",
    );
    feuille();
    expect(traits("Charlie").barres).toEqual([]);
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
      lire<number>(
        `$("#o_convoisMembres tr[data-pseudo='Alpha'] td:eq(1)").find(".o_convoisSousLigne, .o_convoisAvance").length`,
      ),
    ).toBe(0);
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

describe("lignes fictives du Récapitulatif, retirées (demande du mainteneur, 13/12/2026)", () => {
  test("DoggyBag ne les voit plus : le tableau commence par les membres suivis", async () => {
    await ouvrir(AVANCES, false, { pseudo: "DoggyBag" });
    const lignes = lire<{ pseudo: string | null; texte: string }[]>(
      `$("#o_convoisMembres tbody tr").map((i, tr) => ({ pseudo: tr.getAttribute("data-pseudo"), texte: $(tr).find("td:eq(0)").text() })).get()`,
    );
    expect(lignes.some((l) => /Fictif/.test(l.texte))).toBe(false);
    expect(lignes.slice(0, 3).every((l) => l.pseudo != null)).toBe(true);
    expect(lire<number>(`$("#o_convoisMembres tbody tr[data-pseudo]").length`)).toBe(3);
    expect(
      lire<number>(
        `$("#o_convoisMembres .o_convoisPlaceLibre, #o_convoisMembres .o_convoisPlaceLibreStatut").length`,
      ),
    ).toBe(0);
  });
});
