import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Place libre en stock du site de suivi (demande du mainteneur, 16/12/2026) :
 * - chaque membre suivi du Récapitulatif qui en a indiqué une : « (+montant) »
 *   dans « Convoi à faire » et « (Place libre) » dans « Statut des stocks », en
 *   bleu, sur une ligne à lui sous le convoi et l'avance (format choisi par le
 *   mainteneur le 13/12/2026) ; le site les donne dans le champ `places_stock`
 *   de /api/avances (son script avances.js, enregistré le 16/12/2026) ;
 * - ma place, lue dans mon profil du site et écrite au clic sur « Enregistrer »
 *   ou « Retirer », comme le champ « Place libre en stock » de sa page « Mon
 *   profil » (PUT /api/profil, son script profil.js) ;
 * - toute écriture du profil (case « Je ne souhaite pas recevoir de convois »)
 *   renvoie la place telle que le site la donne : sa page l'envoie à chaque
 *   « Enregistrer », et le site simulé ici l'efface quand elle manque.
 * Joueurs et montants inventés.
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
   var NOW = moment("2026-12-16T18:00:00").valueOf();
   var Horloge = { serveur: () => moment(NOW), maintenant: () => NOW, clic: () => moment(NOW) };
   var PartageChasses = {};`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const attendre = async () => {
  for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 5));
};

const MES = {
  vide: false,
  lignes: [
    { de: "Moi", vers: "Alpha", demande: 6000, envoye: 1000, sans_reception: false },
    { de: "Moi", vers: "Bravo", demande: 2500, envoye: 0, sans_reception: false },
  ],
  membres: ["Alpha", "Bravo", "Charlie", "Delta", "Moi"],
  pseudo: "Moi",
};
// Alpha : convoi, avance et place ; Bravo : convoi et place ; Charlie : place seule ;
// Delta n'est pas suivi ; casse du site différente de celle du Récapitulatif
const PLACES = [
  { pseudo: "alpha", place_stock: 1000000, sans_reception: false },
  { pseudo: "Bravo", place_stock: 300000000.0, sans_reception: false },
  { pseudo: "Charlie", place_stock: 750000, sans_reception: false },
  { pseudo: "Delta", place_stock: 600000000, sans_reception: false },
];
const PROFIL = {
  pseudo: "Moi",
  etable_puceron: 10,
  champi: 22,
  ouvriere: 406044,
  champi_max: 36,
  ouvrieres_actives: false,
  sans_reception: false,
  place_stock: 300000000,
};

/**
 * Page Convois ouverte, Alpha, Bravo et Charlie suivis. `places` : champ
 * `places_stock` de /api/avances (null : absent) ; `garde` : le site garde la
 * place envoyée.
 */
async function ouvrir({
  profil = PROFIL as object,
  places = PLACES as object[] | null,
  code = true,
  garde = true,
  mes = MES as object,
  balance = {} as object,
} = {}) {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_convoisMembres", JSON.stringify(["Alpha", "Bravo", "Charlie"]));
    localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { siteConvois: "http://convois.invalid" } }));
    $.toast = () => {};
    $(document).off(EVENEMENT_CONVOI_ENREGISTRE);
    window.requetes = [];
    window.envois = [];
    window.notes = [];
    Journal.info = (source, message) => notes.push("info " + message);
    Journal.erreur = (source, message) => notes.push("erreur " + message);
    window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0] });
    window.SITE_PROFIL = ${JSON.stringify(profil)};
    window.SITE_PLACES = ${JSON.stringify(places)};
    window.avancesSite = () => ({
      vide: false,
      lignes: [],
      demandes: [{ pseudo: "Alpha", montant: 200 }],
      ...(SITE_PLACES ? { places_stock: SITE_PLACES } : {}),
      ma_demande: null,
      pseudo: "Moi",
    });
    OuafSuivi.lireCode = () => Promise.resolve(${code} ? "secret" : "");
    OuafSuivi.connecter = () => Promise.resolve();
    OuafSuivi.requete = (methode, chemin, corps) => {
      requetes.push(methode + " " + chemin);
      if (chemin == "/api/mes") return Promise.resolve(${JSON.stringify(mes)});
      if (chemin == "/api/balance") return Promise.resolve(${JSON.stringify(balance)});
      if (chemin == "/api/avances") return Promise.resolve(avancesSite());
      if (chemin == "/api/profil" && methode == "GET") return Promise.resolve({ ...SITE_PROFIL });
      if (chemin == "/api/profil" && methode == "PUT") {
        envois.push(corps);
        // comme la page du site, qui envoie toujours la place : absente, elle est effacée
        let place = Number(corps.place_stock) || 0;
        if (${garde} || !("place_stock" in corps))
          SITE_PROFIL = { ...SITE_PROFIL, sans_reception: corps.sans_reception,
            ...("place_stock" in SITE_PROFIL ? { place_stock: place } : {}) };
        return Promise.resolve({ ...SITE_PROFIL });
      }
      return Promise.resolve({});
    };
    document.body.innerHTML = '<div id="data"><div id="pseudo">Moi</div><div id="tag_alliance">TAG</div></div><div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
    CommerceFzzz.membresSuivis();
  })()`);
  await attendre();
}
const nombre = (n: number) => lire<string>(`numeral(${n}).format()`).replace(/\s+/g, " ");
/** Texte de chaque ligne d'une cellule : ses sous-lignes, sinon la cellule entière. */
const lignes = (pseudo: string, col: number) =>
  lire<string[]>(
    `(() => {
      let $td = $("#o_convoisMembres tr[data-pseudo='${pseudo}'] td:eq(${col})"),
        $l = $td.find(".o_convoisSousLigne");
      return ($l.length ? $l.toArray() : $td.toArray()).map((e) => $(e).text().replace(/\\s+/g, " ").trim());
    })()`,
  );
const types = (pseudo: string, col: number) =>
  lire<string[]>(
    `$("#o_convoisMembres tr[data-pseudo='${pseudo}'] td:eq(${col}) .o_convoisSousLigne").map((i, e) => e.dataset.ligne).get()`,
  );
function feuille() {
  const doc = page.window.document;
  if (doc.getElementById("o_feuilleTest")) return;
  const style = doc.createElement("style");
  style.id = "o_feuilleTest";
  style.textContent = readFileSync(join(__dirname, "..", "public", "css", "outiiil.css"), "utf8");
  doc.head.appendChild(style);
}
const couleur = (selecteur: string) =>
  lire<string>(`getComputedStyle($("#o_convoisMembres ${selecteur}")[0]).color`);
const BLEU = "#31708f";
const ROUGE = "#b00020";

describe("places libres lues dans /api/avances", () => {
  test("montant par joueur, casse du pseudo ignorée, arrondi ; nul, négatif ou absent ignoré", () => {
    expect(
      lire(`[...OuafSuivi.placesStock([
        { pseudo: "Alpha", place_stock: 1000.4 },
        { pseudo: "BRAVO", place_stock: "250000" },
        { pseudo: "Charlie", place_stock: 0 },
        { pseudo: "Delta", place_stock: -5 },
        { pseudo: "Echo" },
        { place_stock: 9 },
      ])]`),
    ).toEqual([
      ["alpha", 1000],
      ["bravo", 250000],
    ]);
    expect(lire(`OuafSuivi.placesStock(undefined).size`)).toBe(0);
    expect(
      lire(
        `OuafSuivi.avances({ places_stock: [{ pseudo: "Moi", place_stock: 5 }] }).places.get("moi")`,
      ),
    ).toBe(5);
  });
});

describe("Récapitulatif : place libre de chaque membre suivi, en bleu sur sa ligne", () => {
  test("sous le convoi et l'avance : « (+montant) » et « (Place libre) », une ligne par statut", async () => {
    await ouvrir();
    expect(types("Alpha", 1)).toEqual(["convoi", "avance", "libre"]);
    expect(types("Alpha", 2)).toEqual(["convoi", "avance", "libre"]);
    expect(lignes("Alpha", 1)).toEqual([
      nombre(5000),
      `(+${nombre(200)})`,
      `(+${nombre(1000000)})`,
    ]);
    expect(lignes("Alpha", 2)).toEqual(["✅", "(+avance)", "(Place libre)"]);
    expect(lignes("Bravo", 1)).toEqual([nombre(2500), `(+${nombre(300000000)})`]);
    expect(lignes("Bravo", 2)).toEqual(["✅", "(Place libre)"]);
    // place seule, sans convoi prévu : une ligne, comme une avance seule
    expect(types("Charlie", 1)).toEqual([]);
    expect(lignes("Charlie", 1)).toEqual([`(+${nombre(750000)})`]);
    expect(lignes("Charlie", 2)).toEqual(["(Place libre)"]);
    expect(lire<number>(`$("#o_convoisMembres tr[data-pseudo='Delta']").length`)).toBe(0);
    // la place n'est ni un lien ni un montant de convoi
    expect(
      lire<number>(
        `$("#o_convoisMembres .o_convoisSousLigne[data-ligne='libre'] a, #o_convoisMembres .o_convoisPlaceLibre a").length`,
      ),
    ).toBe(0);
    expect(
      lire<string>(
        `$("#o_convoisMembres tr[data-pseudo='Charlie'] .o_convoisPlaceLibre").attr("title")`,
      ),
    ).toContain(`Place libre en stock indiquée par Charlie sur le site de suivi`);
    expect(lire<string>(`$("#o_convoisMembres thead th:eq(2)").attr("title")`)).toContain(
      "(Place libre) : a indiqué de la place en stock",
    );
    feuille();
    expect(couleur("tr[data-pseudo='Alpha'] .o_convoisPlaceLibre")).toBe(BLEU);
    expect(couleur("tr[data-pseudo='Alpha'] .o_convoisPlaceLibreStatut")).toBe(BLEU);
    expect(
      lire<string>(
        `getComputedStyle($("#o_convoisMembres tr[data-pseudo='Alpha'] .o_convoisPlaceLibreStatut")[0]).fontWeight`,
      ),
    ).toMatch(/bold|700/);
  });

  test("ne veut pas de convois : seule la ligne du convoi est barrée et rouge, la place reste bleue", async () => {
    const mes = {
      ...MES,
      lignes: MES.lignes.map((l) => (l.vers == "Bravo" ? { ...l, sans_reception: true } : l)),
    };
    await ouvrir({ mes });
    expect(lignes("Bravo", 2)).toEqual(["⚠️ Plein ⚠️", "(Place libre)"]);
    feuille();
    expect(couleur("tr[data-pseudo='Bravo'] .o_convoisMembreMontant")).toBe(ROUGE);
    expect(couleur("tr[data-pseudo='Bravo'] .o_convoisPlaceLibre")).toBe(BLEU);
    const barree = lire<boolean>(
      `/line-through/.test(getComputedStyle($("#o_convoisMembres tr[data-pseudo='Bravo'] .o_convoisSousLigne[data-ligne='libre']")[0]).getPropertyValue("text-decoration"))`,
    );
    expect(barree).toBe(false);
  });

  test("site sans champ « places_stock » : rien d'ajouté", async () => {
    await ouvrir({ places: null });
    expect(lignes("Bravo", 1)).toEqual([nombre(2500)]);
    expect(lire<number>(`$("#o_convoisMembres .o_convoisPlaceLibre").length`)).toBe(0);
  });

  test("relue avec « Mes convois » après un convoi enregistré", async () => {
    await ouvrir();
    lire(`SITE_PLACES = [{ pseudo: "Bravo", place_stock: 299997500 }]; requetes.length = 0`);
    lire(`$(document).trigger(EVENEMENT_CONVOI_ENREGISTRE)`);
    await attendre();
    expect(lire<string[]>(`requetes.slice().sort()`)).toEqual(["GET /api/avances", "GET /api/mes"]);
    expect(lignes("Bravo", 1)).toEqual([nombre(2500), `(+${nombre(299997500)})`]);
    expect(
      lire<number>(`$("#o_convoisMembres tr[data-pseudo='Charlie'] .o_convoisPlaceLibre").length`),
    ).toBe(0);
  });
});

describe("ma place libre en stock, écrite depuis le Récapitulatif", () => {
  const ligne = () =>
    lire<{ champ: string; etat: string; enregistrer: boolean; retirer: boolean; titre: string }>(`({
      champ: $(".o_convoisPlaceMontant").val(),
      etat: $(".o_convoisPlaceEtat").text(),
      enregistrer: $(".o_convoisIndiquerPlace").prop("disabled"),
      retirer: $(".o_convoisRetirerPlace").prop("disabled"),
      titre: $(".o_convoisPlaceEtat").attr("title") || "",
    })`);
  const enregistrer = async (montant: string) => {
    lire(
      `$(".o_convoisPlaceMontant").val(${JSON.stringify(montant)}); $(".o_convoisIndiquerPlace").trigger("click")`,
    );
    await attendre();
  };
  // ce que la page « Mon profil » du site envoie : niveaux en texte, indications du profil
  const corpsAttendu = (place: string | number, sans = false) => ({
    etable_puceron: "10",
    champi: "22",
    ouvriere: "406044",
    sans_reception: sans,
    place_stock: place,
  });

  test("ouverture : ma place lue dans mon profil, avec la case, une seule lecture", async () => {
    await ouvrir();
    expect(ligne()).toMatchObject({
      champ: nombre(300000000),
      etat: `indiquée : ${nombre(300000000)}`,
      enregistrer: false,
      retirer: false,
    });
    expect(lire<string[]>(`requetes.filter((r) => r.includes("/api/profil"))`)).toEqual([
      "GET /api/profil",
    ]);
  });

  test("sans place : champ vide, « Retirer » inactif", async () => {
    await ouvrir({ profil: { ...PROFIL, place_stock: 0 } });
    expect(ligne()).toMatchObject({ champ: "", etat: "aucune place indiquée", retirer: true });
  });

  test("« Enregistrer » : le profil relu renvoyé tel quel, seule la place change ; montant à la française accepté", async () => {
    await ouvrir({ profil: { ...PROFIL, place_stock: 0 } });
    await enregistrer("250 000 000");
    expect(lire(`envois`)).toEqual([corpsAttendu("250000000")]);
    expect(lire(`SITE_PROFIL.place_stock`)).toBe(250000000);
    expect(ligne()).toMatchObject({
      etat: `place de ${nombre(250000000)} enregistrée sur le site`,
      retirer: false,
    });
    expect(lire(`notes`)).toContain("info place libre en stock de 250000000 enregistrée");
  });

  test("« Retirer » : la place à 0, comme un champ vidé sur le site", async () => {
    await ouvrir();
    lire(`$(".o_convoisRetirerPlace").trigger("click")`);
    await attendre();
    expect(lire(`envois`)).toEqual([corpsAttendu(0)]);
    expect(lire(`SITE_PROFIL.place_stock`)).toBe(0);
    expect(ligne()).toMatchObject({ champ: "", etat: "place retirée du site", retirer: true });
  });

  test("montant vide, nul ou pas entier : rien n'est envoyé", async () => {
    await ouvrir();
    for (const m of ["", "0", "12,5", "abc", "-3"]) {
      await enregistrer(m);
      expect(ligne().etat).toBe("montant à indiquer (nombre entier)");
    }
    expect(lire(`envois`)).toEqual([]);
  });

  test("déjà cette place sur le site : rien n'est écrit", async () => {
    await ouvrir();
    await enregistrer("300000000");
    expect(lire(`envois`)).toEqual([]);
    expect(ligne().etat).toBe(`place de ${nombre(300000000)} enregistrée sur le site`);
  });

  test("le site ne garde pas la place : l'erreur est dite, l'état d'avant reste", async () => {
    await ouvrir({ garde: false });
    await enregistrer("5000");
    expect(ligne()).toMatchObject({
      champ: nombre(300000000),
      etat: "non enregistrée : Site de suivi des convois : le site n'a pas gardé cette place",
      retirer: false,
    });
    expect(lire(`notes`)).toContain("erreur place libre en stock non enregistrée");
  });

  test("profil du site sans place en stock : ligne inactive, rien n'est écrit", async () => {
    const { place_stock, ...sansPlace } = PROFIL;
    await ouvrir({ profil: sansPlace });
    expect(ligne()).toMatchObject({ etat: "—", enregistrer: true, retirer: true });
    expect(ligne().titre).toBe("Le site de suivi ne donne pas encore la place en stock");
    let erreur = "";
    await lire<Promise<any>>(`ProfilConvois.choisirPlace(5)`).catch(
      (e: Error) => (erreur = e.message),
    );
    expect(erreur).toBe("le site de suivi ne donne pas la place en stock dans le profil");
    expect(lire(`envois`)).toEqual([]);
  });

  test("sans mot de passe : ligne inactive, profil non lu", async () => {
    await ouvrir({ code: false });
    expect(ligne()).toMatchObject({ etat: "—", enregistrer: true, retirer: true });
    expect(ligne().titre).toBe(
      "Mot de passe du site de suivi à renseigner dans Préférences → Convois",
    );
    expect(lire<string[]>(`requetes`)).toEqual([]);
  });

  test("case « Je ne souhaite pas recevoir de convois » cochée : la place est renvoyée, pas effacée", async () => {
    await ouvrir();
    lire(`$("#o_convoisSansReceptionMoi").prop("checked", true).trigger("change")`);
    await attendre();
    expect(lire(`envois`)).toEqual([corpsAttendu("300000000", true)]);
    expect(lire(`SITE_PROFIL`)).toMatchObject({ sans_reception: true, place_stock: 300000000 });
  });
});
