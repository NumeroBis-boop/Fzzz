import { afterAll, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Récapitulatif de la page Convois : les lectures du site de suivi partent
 * ensemble et le bloc ne s'affiche qu'une fois toutes revenues, avec le temps
 * de chargement (mainteneur, 15/12/2026 : « le mieux c'est de tout afficher
 * quand tout est prêt et non pas par morceau. Affiche le temps de
 * chargement »). Avant, « Mes convois » s'affichait d'abord, la page Soldes
 * ensuite. Joueurs et montants inventés.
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
   var NOW = moment("2026-12-15T09:00:00").valueOf();
   var Horloge = { serveur: () => moment(NOW), maintenant: () => NOW, clic: () => moment(NOW) };
   var PartageChasses = {};`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const MES = {
  lignes: [{ de: "Moi", vers: "Alpha", demande: 5000, envoye: 0, restant: 5000 }],
  membres: ["Alpha", "Bravo", "Moi"],
  receptions: [],
  mode: "envois",
  pseudo: "Moi",
};
const SOLDES = {
  membres: [
    { pseudo: "Alpha", sans_reception: false },
    { pseudo: "Bravo", sans_reception: true },
  ],
};
const AVANCES = { demandes: [{ pseudo: "Bravo", montant: 700 }], ma_demande: null };
const PROFIL = { pseudo: "Moi", sans_reception: false };
// instant (ms) donné par performance.now() quand chaque lecture revient : d'autres
// fichiers de test remplacent cette horloge, partagée ; celle-ci rend les durées exactes
const TEMPS = { "/api/mes": 400, "/api/avances": 700, "/api/balance": 2300, "/api/profil": 500 };
afterAll(() => lire(`performance.now = VRAI_PERFORMANCE`));

/**
 * Page Convois ouverte, Alpha et Bravo suivis ; chaque chemin répond après
 * son délai (ms), `erreur` : « Mes convois » refusé.
 */
function ouvrir(delais: Record<string, number>, erreur = false) {
  lire(`(() => {
    localStorage.clear();
    // un seul Récapitulatif par page : les écouteurs des tests précédents partent
    $(document).off(EVENEMENT_CONVOI_ENREGISTRE);
    localStorage.setItem("fzzz_convoisMembres", JSON.stringify(["Alpha", "Bravo"]));
    localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { siteConvois: "http://convois.invalid" } }));
    $.toast = () => {};
    window.SIGNALE = [];
    CommerceFzzz.signalerSuiviOuaf = (t) => SIGNALE.push(t);
    window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0] });
    OuafSuivi.lireCode = () => Promise.resolve("secret");
    OuafSuivi.connecter = () => Promise.resolve();
    window.VRAI_PERFORMANCE = window.VRAI_PERFORMANCE || performance.now;
    window.FAUX = 0;
    performance.now = () => FAUX;
    const temps = ${JSON.stringify(TEMPS)};
    window.CHEMINS = [];
    const reponses = { "/api/mes": ${JSON.stringify(MES)}, "/api/balance": ${JSON.stringify(SOLDES)}, "/api/avances": ${JSON.stringify(AVANCES)}, "/api/profil": ${JSON.stringify(PROFIL)} };
    const delais = ${JSON.stringify(delais)};
    OuafSuivi.requete = (methode, chemin) => {
      CHEMINS.push(chemin);
      return new Promise((ok, ko) =>
        setTimeout(() => {
          FAUX = temps[chemin] ?? FAUX;
          ${erreur} && chemin == "/api/mes" ? ko(new Error("erreur 403")) : ok(reponses[chemin]);
        }, delais[chemin] || 0),
      );
    };
    document.body.innerHTML = '<div id="data"><div id="pseudo">Moi</div><div id="tag_alliance">TAG</div></div><div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
    CommerceFzzz.membresSuivis();
  })()`);
}
const cellules = (pseudo: string) =>
  lire<string[]>(
    `$("#o_convoisMembres tr[data-pseudo='${pseudo}'] td").slice(1, 3).map((i, td) => $(td).text().replace(/\\s+/g, " ").trim()).get()`,
  );
const chargement = () => lire<string>(`$("#o_convoisMembres .o_convoisChargement").text()`);
const titreChargement = () =>
  lire<string>(`$("#o_convoisMembres .o_convoisChargement").attr("title")`);
async function attendre(condition: () => boolean) {
  for (let i = 0; i < 200 && !condition(); i++) await pause(5);
  expect(condition()).toBe(true);
}

describe("Récapitulatif : tout s'affiche quand tout est prêt", () => {
  test("« Mes convois » revenu, la page Soldes pas encore : rien ne s'affiche par morceau", async () => {
    ouvrir({ "/api/balance": 120 });
    await attendre(() => lire<string[]>(`CHEMINS`).length >= 4);
    await pause(40);
    // « Mes convois », Avances et profil revenus : le tableau attend encore la page Soldes
    expect(cellules("Alpha")).toEqual(["…", "…"]);
    expect(cellules("Bravo")).toEqual(["…", "…"]);
    expect(lire<string>(`$(".o_convoisMoiEtat").text()`)).toBe("…");
    expect(lire<string>(`$(".o_convoisDemandeEtat").text()`)).toBe("…");
    expect(chargement()).toMatch(/^Chargement du site de suivi… 0 s$/);
    await attendre(() => /lu en/.test(chargement()));
    // tout d'un coup : montant, choix de la page Soldes, avance, profil, demande
    expect(cellules("Alpha")).toEqual(["5 000", "✅"]);
    // une sous-ligne par statut : le convoi, puis l'avance
    expect(cellules("Bravo")).toEqual(["—(+700)", "⚠️ Plein ⚠️(+avance)"]);
    expect(lire<string>(`$(".o_convoisMoiEtat").text()`)).toBe("");
    expect(lire<string>(`$(".o_convoisDemandeEtat").text()`)).toBe("aucune demande en cours");
    expect(lire<string>(`$(".o_convoisTotalMontant").text()`)).toBe("5 000");
  });

  test("temps de chargement : total à la dernière lecture, détail de chacune dans l'info-bulle", async () => {
    ouvrir({ "/api/mes": 10, "/api/avances": 30, "/api/balance": 150 });
    await attendre(() => /lu en/.test(chargement()));
    // total : la dernière lecture revenue, ici la page Soldes
    expect(chargement()).toBe("Site de suivi lu en 2,3 s");
    expect(titreChargement()).toBe(
      "Connexion : 0,0 s · Mes convois : 0,4 s · Mon profil : 0,5 s · Avances : 0,7 s · Soldes : 2,3 s (depuis le début du chargement ; tout s'affiche à la dernière)",
    );
  });

  test("« Mes convois » refusé : échec dit avec son temps, signalé une fois", async () => {
    ouvrir({ "/api/balance": 20 }, true);
    await attendre(() => /échec/.test(chargement()));
    expect(chargement()).toBe("Site de suivi : échec après 2,3 s");
    expect(cellules("Alpha")).toEqual(["?", "?"]);
    expect(lire<string[]>(`SIGNALE`)).toHaveLength(1);
  });

  test("convoi enregistré : l'affichage reste jusqu'à la relecture complète, sans relire Soldes ni profil", async () => {
    ouvrir({});
    await attendre(() => /lu en/.test(chargement()));
    lire(`(() => {
      CHEMINS.length = 0;
      const avant = OuafSuivi.requete;
      OuafSuivi.requete = (methode, chemin) =>
        chemin == "/api/mes"
          ? CHEMINS.push(chemin) && new Promise((ok) => setTimeout(() => ok({ ...${JSON.stringify(MES)}, lignes: [{ de: "Moi", vers: "Alpha", demande: 5000, envoye: 2000, restant: 3000 }] }), 60))
          : avant(methode, chemin);
      $(document).trigger(EVENEMENT_CONVOI_ENREGISTRE);
    })()`);
    await attendre(() => /Actualisation/.test(chargement()));
    // l'ancien montant reste affiché pendant la relecture
    expect(cellules("Alpha")).toEqual(["5 000", "✅"]);
    await attendre(() => /lu en/.test(chargement()));
    expect(cellules("Alpha")).toEqual(["3 000", "✅"]);
    expect(lire<string[]>(`CHEMINS`).sort()).toEqual(["/api/avances", "/api/mes"]);
  });

  test("convoi enregistré pendant le chargement : la lecture la plus récente l'emporte", async () => {
    ouvrir({ "/api/mes": 80, "/api/balance": 120 });
    await attendre(() => lire<string[]>(`CHEMINS`).length >= 4);
    // relecture partie après la première, revenue avant elle
    lire(`(() => {
      const avant = OuafSuivi.requete;
      OuafSuivi.requete = (methode, chemin) =>
        chemin == "/api/mes"
          ? Promise.resolve({ ...${JSON.stringify(MES)}, lignes: [{ de: "Moi", vers: "Alpha", demande: 5000, envoye: 2000, restant: 3000 }] })
          : avant(methode, chemin);
      $(document).trigger(EVENEMENT_CONVOI_ENREGISTRE);
    })()`);
    await attendre(() => /lu en/.test(chargement()));
    expect(cellules("Alpha")[0]).toBe("3 000");
    // la première revient ensuite avec la page Soldes : son « Mes convois », plus ancien, n'est pas repris
    await attendre(() => (cellules("Bravo")[1] || "").startsWith("⚠️"));
    expect(cellules("Alpha")[0]).toBe("3 000");
  });

  test("sans mot de passe : pas de ligne de chargement", async () => {
    ouvrir({});
    lire(`(() => {
      OuafSuivi.lireCode = () => Promise.resolve("");
      document.body.innerHTML = '<div id="data"><div id="pseudo">Moi</div><div id="tag_alliance">TAG</div></div><div id="centre"><h3>Convois en cours:</h3><p>Aucun convoi</p></div>';
      CommerceFzzz.membresSuivis();
    })()`);
    await attendre(() => lire<string>(`$(".o_convoisMoiEtat").text()`) == "—");
    expect(lire<string>(`$("#o_convoisMembres .o_convoisChargement").css("display")`)).toBe("none");
  });
});
