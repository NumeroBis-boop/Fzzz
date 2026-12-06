import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Tutoriel Passeur (demande du mainteneur, 06/12/2026) : une ligne inventée,
 * « joueur_fictif », ajoutée au tableau des membres pendant les étapes de la
 * synchro, avec une chasse et un flood à venir, pour montrer une heure de
 * synchro même sans partage en cours. Elle n'entre dans aucun calcul, aucune
 * lecture, aucun multi-flood. Joueurs inventés.
 */
const page = creerPage(
  [
    "js/lib/datatables_1.10.16.js",
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/class/ExportJoueurs.js",
    "js/page/PartageChasses.js",
    "js/page/AllianceFzzz.js",
    "js/page/MultiFlood.js",
    "js/class/Tutoriel.js",
  ],
  `var heure = moment("2026-11-29 10:00:20", "YYYY-MM-DD HH:mm:ss").valueOf();
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure), clic: () => moment(heure) };
   var monProfil = { pseudo: "Moi", parametre: { vueMembres: { valeur: "0" }, role: { valeur: 0 } } };
   var TOAST_ERROR = {}, TOAST_INFO = {};
   var BoiteParametre = { ouvrirOnglet: () => {} };`,
  "https://s5.fourmizzz.fr/alliance.php?Membres",
);
const lire = <T = any>(e: string) => page.lire<T>(e);

// pseudo, TdC, temps de trajet (s) ; tous connus : un inconnu lirait l'export des joueurs
const MEMBRES: [string, number][] = [
  ["Moi", 100000],
  ["Alpha", 120000],
  ["Beta", 90000],
];
// un flood partagé de Beta sur Alpha : la vue « Floods » remplit les vraies lignes
const PARTAGES = {
  chasses: {},
  floods: [
    {
      date: "2026-11-29 11:30",
      cible: "Alpha",
      unites: 5000,
      terrain: 5000,
      tdcCible: 120000,
      id: 1,
      lanceur: "Beta",
    },
  ],
};

beforeEach(() => {
  lire(`(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.matchMedia = () => ({ matches: false });
    window.LECTURES = 0;
    window.EXPORT = 0;
    window.REQUETES = 0;
    monProfil.niveauRecherche = [0, 0, 0, 0, 0, 0, 5];
    $.ajax = () => (REQUETES++, $.Deferred().promise());
    PartageChasses.charger = () => (LECTURES++, Promise.resolve(${JSON.stringify(PARTAGES)}));
    PartageChasses.tdcCibles = () => Promise.resolve({});
    ExportJoueurs.base = () => (EXPORT++, Promise.resolve({}));
    AllianceFzzz.ouvrir = () => {};
    Tutoriel.fermer();
    $("#o_allInfobulle").remove();
    document.body.innerHTML = "<div id='centre'><table id='tabMembresAlliance'><thead><tr><th></th><th></th><th>Rang</th><th>Pseudo</th><th></th><th>Terrain</th><th></th></tr></thead><tbody>" +
      ${JSON.stringify(MEMBRES)}.map(([p, t], i) => "<tr><td>" + (i + 1) + "</td><td></td><td>Membre</td><td>" + p + "</td><td></td><td>" + numeral(t).format() + "</td><td></td></tr>").join("") +
      "</tbody></table></div>";
    AllianceFzzz.colonnes();
    $("#tabMembresAlliance").DataTable({ dom: "Bfrti", buttons: [], order: [], bPaginate: false, bInfo: false, bAutoWidth: false });
    AllianceFzzz.installer(() => Promise.resolve(), false, () => 3600);
  })()`);
});

const api = `$("#tabMembresAlliance").DataTable()`;
// texte de chaque cellule de la ligne fictive, par titre de colonne
const ligneFictive = () =>
  lire<Record<string, string> | null>(`(() => {
    let a = ${api}, r = a.rows(".o_allFictif");
    if (!r.count()) return null;
    let i = r[0][0], o = {};
    a.settings()[0].aoColumns.forEach((c, k) => {
      let titre = a.column(k).header().innerHTML.replace(/<br[^>]*>/g, " ").replace(/<[^>]*>/g, "").trim();
      o[titre || "#" + k] = $(a.cell(i, k).node()).text().trim();
    });
    return o;
  })()`);
const attendre = () => new Promise((r) => setTimeout(r, 0));
// happy-dom n'a pas de mise en page : « :visible » n'y dit rien
const infoVisible = () => lire<boolean>(`$("#o_allInfobulle").css("display") != "none"`);

describe("ligne de joueur_fictif dans le tableau des membres", () => {
  test("ajoutée une fois, colonnes remplies de données inventées", () => {
    expect(lire(`AllianceFzzz.ajouterFictif()`)).toBe(true);
    expect(lire(`AllianceFzzz.ajouterFictif()`)).toBe(true);
    expect(lire(`${api}.rows(".o_allFictif").count()`)).toBe(1);
    const l = ligneFictive()!;
    expect(l.Pseudo).toBe("joueur_fictif");
    expect(l.Rang).toBe("Fictif");
    // mon TdC (100 000) arrondi au millier ; chasse +10 % à 12h00, flood +5 % à 12h45
    expect(l.Terrain).toBe(lire(`numeral(100000).format()`));
    expect(l["Date dernier mouvement"]).toBe("29/11 12:45");
    expect(l["Date du prochain mouvement"]).toBe("29/11 12:00");
    expect(l["Variation totale de TdC"]).toBe(`+${lire(`numeral(15000).format()`)}`);
    expect(l["Prochaine variation de TdC"]).toBe(`+${lire(`numeral(10000).format()`)}`);
    expect(l["TdC final"]).toBe(lire(`numeral(115000).format()`));
    expect(l["Temps de trajet"]).toBe(lire(`Utils.intToTime(4350)`));
    expect(l.Retour).toBe(lire(`Utils.roundMinute(4350, moment(heure)).format("D MMM à HH[h]mm")`));
    expect(l.MF).toBe("—");
  });

  test("tout en haut du tableau : après l'ajout, un tri, une vue, une recherche", async () => {
    // pseudo de chaque ligne affichée, dans l'ordre de la page
    const ordre = () =>
      lire<string[]>(
        `$("#tabMembresAlliance tbody tr").map((i, tr) => $(${api}.cell(${api}.row(tr).index(), 3).node()).text().trim()).get()`,
      );
    lire(`AllianceFzzz.ajouterFictif()`);
    expect(ordre()).toEqual(["joueur_fictif", "Moi", "Alpha", "Beta"]);
    // tri par pseudo : sans la remise en tête, elle serait entre Beta et Moi
    lire(`${api}.order([3, "desc"]).draw()`);
    expect(ordre()).toEqual(["joueur_fictif", "Moi", "Beta", "Alpha"]);
    lire(`${api}.order([3, "asc"]).draw()`);
    expect(ordre()).toEqual(["joueur_fictif", "Alpha", "Beta", "Moi"]);
    lire(`$(".o_allVue[data-vue='floods']").trigger("click")`);
    for (let k = 0; k < 5; k++) await attendre();
    expect(ordre()[0]).toBe("joueur_fictif");
    // une recherche qui l'ôte ne la remet pas
    lire(`${api}.search("Alpha").draw()`);
    expect(ordre()).toEqual(["Alpha"]);
    lire(`${api}.search("").draw()`);
    expect(ordre()).toEqual(["joueur_fictif", "Alpha", "Beta", "Moi"]);
    // retirée : plus de remise en tête, le tri reprend la main
    lire(`AllianceFzzz.retirerFictif()`);
    const evenements = lire<string[]>(
      `(($._data(${api}.table().node(), "events") || {}).draw || []).map((h) => h.namespace)`,
    );
    expect(evenements.filter((n) => n.includes("o_allFictif"))).toEqual([]);
    lire(`${api}.order([3, "desc"]).draw()`);
    expect(ordre()).toEqual(["Moi", "Beta", "Alpha"]);
  });

  test("info-bulle au survol : évolution et heures de synchro, comme un membre", () => {
    lire(`AllianceFzzz.ajouterFictif()`);
    lire(`$(${api}.row(".o_allFictif").node()).trigger("mouseenter")`);
    expect(infoVisible()).toBe(true);
    expect(lire(`$("#o_allInfobulle").data("ligne")`)).toBe("fictif");
    const synchro = lire<string[]>(
      `$("#o_allInfobulle .o_synchroLancement").map((i, td) => td.textContent).get()`,
    );
    // 12h00 − 1 h 12 min 30 s, 12h45 − 1 h 12 min 30 s ; à portée : ni « passée » ni HdP
    expect(synchro).toEqual(["10h47m30s", "11h32m30s"]);
    expect(lire(`$("#o_allInfobulle").text()`)).toContain("joueur_fictif");
    expect(lire(`$("#o_allInfobulle").text()`)).toContain("Membre fictif du tutoriel");
    // une attaque lancée à l'ouverture arrive à 11h13, avant la chasse : « Actuellement »
    expect(lire(`$("#o_allInfobulle tr.o_ligneArrivee td:first").text()`)).toBe("Actuellement");
    lire(`$(${api}.row(".o_allFictif").node()).trigger("mouseleave")`);
    expect(infoVisible()).toBe(false);
  });

  test("le texte du tutoriel donne l'heure de sa cellule « Synchro »", () => {
    lire(
      `AllianceFzzz.ajouterFictif(); $(${api}.row(".o_allFictif").node()).trigger("mouseenter")`,
    );
    const cellule = lire<string>(`$("#o_allInfobulle .o_synchroLancement").first().text()`);
    const texte = lire<string>(
      `TUTORIELS.passeur.etapes.find((e) => e.titre == "Exemple de synchro").texte()`,
    );
    expect(texte).toContain("« Arrivée à 11h59 »");
    expect(texte).toContain("<b>12h00</b>");
    expect(texte).toContain("Trajet 1 h 12 min 30 s");
    expect(texte).toContain(`Synchro <b>${cellule}</b>`);
    // le trajet écrit est bien celui de la ligne
    expect(lire(`AllianceFzzz.exempleFictif().trajet`)).toBe("1 h 12 min 30 s");
    expect(lire(`TRAJET_FICTIF`)).toBe(3600 + 12 * 60 + 30);
  });

  test("hors de tout calcul : TdC, vue « Floods », lectures, Gérer MF", async () => {
    lire(`AllianceFzzz.ajouterFictif()`);
    expect(Object.keys(lire(`AllianceFzzz._tdcTableau(${api})`))).toEqual(["Moi", "Alpha", "Beta"]);
    expect(lire(`PartageChasses.lireTdcMembres($(document), 3, 5)`)).not.toHaveProperty(
      "joueur_fictif",
    );
    const avant = ligneFictive();
    // la vue « Floods » remplit les vraies lignes, pas la sienne ; pas d'export lu pour son trajet
    lire(`$(".o_allVue[data-vue='floods']").trigger("click")`);
    for (let k = 0; k < 5; k++) await attendre();
    expect(lire(`LECTURES`)).toBe(1);
    expect(lire(`EXPORT`)).toBe(0);
    expect(ligneFictive()).toEqual(avant);
    // Gérer MF : pas de bouton « Ajouter » sur elle
    lire(`$(".o_allMFGerer").trigger("click")`);
    for (let k = 0; k < 5; k++) await attendre();
    expect(lire(`$(${api}.row(".o_allFictif").node()).find(".o_allMFChoix").length`)).toBe(0);
    expect(lire(`$(".o_allMFChoix").map((i, b) => b.dataset.pseudo).get()`)).toEqual([
      "Alpha",
      "Beta",
    ]);
    expect(lire(`REQUETES`)).toBe(0);
  });

  test("retirée avec son info-bulle ; le tableau revient à ses membres", () => {
    lire(
      `AllianceFzzz.ajouterFictif(); $(${api}.row(".o_allFictif").node()).trigger("mouseenter")`,
    );
    lire(`AllianceFzzz.retirerFictif()`);
    expect(ligneFictive()).toBeNull();
    expect(infoVisible()).toBe(false);
    expect(lire(`${api}.rows().count()`)).toBe(MEMBRES.length);
    expect(lire(`AllianceFzzz._fictif`)).toBeNull();
    // déjà retirée, ou sans tableau : rien
    lire(`AllianceFzzz.retirerFictif(); document.body.innerHTML = ""`);
    expect(lire(`AllianceFzzz.ajouterFictif()`)).toBe(false);
    lire(`AllianceFzzz.retirerFictif()`);
  });

  test("écran tactile : au toucher, refermée en touchant ailleurs", () => {
    lire(
      `AllianceFzzz.retirerFictif(); window.matchMedia = () => ({ matches: true }); AllianceFzzz.ajouterFictif()`,
    );
    lire(`$(${api}.row(".o_allFictif").node()).trigger("click")`);
    expect(infoVisible()).toBe(true);
    lire(`$("#centre").trigger("click")`);
    expect(infoVisible()).toBe(false);
    lire(`AllianceFzzz.retirerFictif()`);
    expect(lire(`($._data(document, "events") || {}).click || []`).length).toBe(0);
  });
});

describe("parcours Passeur : la ligne n'existe que pendant les étapes de la synchro", () => {
  test("ajoutée à « L'heure de synchro », retirée à « Gérer MF » et en quittant", () => {
    lire(`$.toast = () => {};
      $.expr.pseudos.visible = () => true;
      ReglagesAlliance.garde = () => ({ reglages: { ...ReglagesAlliance.vides(), passeurs: ["MOI"] } });
      Tutoriel._ouvrirPage = () => {};`);
    const etapes = lire<any[]>(`TUTORIELS.passeur.etapes`);
    const rang = (t: string) => etapes.findIndex((e) => e.titre == t);
    lire(`Tutoriel.demarrer("passeur")`);
    expect(ligneFictive()).toBeNull();
    lire(`Tutoriel.aller(${rang("L'heure de synchro")}, 1)`);
    expect(ligneFictive()!.Pseudo).toBe("joueur_fictif");
    lire(`Tutoriel.aller(${rang("Exemple de synchro")}, 1)`);
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").html()`)).toContain("<b>10h47m30s</b>");
    lire(`Tutoriel.aller(${rang("Lancer à la seconde")}, 1)`);
    expect(lire(`${api}.rows(".o_allFictif").count()`)).toBe(1);
    lire(`Tutoriel.aller(${rang("Gérer MF")}, 1)`);
    expect(ligneFictive()).toBeNull();
    lire(`Tutoriel.aller(${rang("Exemple de synchro")}, -1)`);
    expect(lire(`${api}.rows(".o_allFictif").count()`)).toBe(1);
    lire(`Tutoriel.quitter()`);
    expect(ligneFictive()).toBeNull();
    expect(lire(`REQUETES`)).toBe(0);
  });
});
