import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { creerPage } from "./harnais";

/**
 * Règle du jeu « distances et temps de trajet » (CLAUDE.md) : sans Vitesse
 * d'attaque connue (-1 tant que le Laboratoire n'a jamais été lu) ou sans
 * coordonnées (-1 / -1, 0 / 0), pas de temps (« ? ») : 0,9^−1 donnerait 11 %
 * de trop (mainteneur, 14/12/2026 : « oui » à « ? » partout). Joueurs inventés.
 */
const SOCLE = `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
  var METHODE_FLOOD = [], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"];`;
const VA = (va: number) => `[0, 0, 0, 0, 0, 0, ${va}, 0, 0, 0]`;

describe("Joueur : temps de trajet inconnu", () => {
  const page = creerPage(
    [
      "js/lib/moment-duration-format.js",
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
    ],
    `${SOCLE} var Horloge = { clic: () => moment(Date.UTC(2026, 11, 14, 9, 0, 0)) };`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);

  test("Joueur.tempsTrajet : null pour une VA inconnue, un nombre dès la VA 0", () => {
    expect(
      lire(
        `[-1, undefined, null, "", NaN, "abc"].map((va) => Joueur.tempsTrajet({ x: 1, y: 1 }, { x: 4, y: 5 }, va))`,
      ),
    ).toEqual([null, null, null, null, null, null]);
    expect(lire(`Joueur.tempsTrajet({ x: 1, y: 1 }, { x: 4, y: 5 }, 0)`)).toBe(
      Math.round(637200 * (1 - Math.exp(-5 / 350))),
    );
    // le champ VA de la boîte Combat donne du texte
    expect(lire(`Joueur.tempsTrajet({ x: 1, y: 1 }, { x: 4, y: 5 }, "7")`)).toBe(
      lire(`Joueur.tempsTrajet({ x: 1, y: 1 }, { x: 4, y: 5 }, 7)`),
    );
  });

  test("position connue : ni -1 / -1, ni 0 / 0, ni vide ; un seul axe à 0 reste une position", () => {
    expect(
      lire(
        `[{ x: -1, y: -1 }, { x: 0, y: 0 }, { x: -1, y: 5 }, { x: null, y: null }, {}, null, { x: "a", y: 2 }].map(Joueur.positionConnue)`,
      ),
    ).toEqual([false, false, false, false, false, false, false]);
    expect(
      lire(`[{ x: 0, y: 7 }, { x: 3, y: 0 }, { x: "12", y: "40" }].map(Joueur.positionConnue)`),
    ).toEqual([true, true, true]);
  });

  test("getTempsParcours2 : null sans VA ou sans l'une des positions, avec la raison", () => {
    const r = lire<any>(`(() => {
      let moi = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: ${VA(-1)} }),
        neuf = new Joueur({ pseudo: "Neuf" }),
        connu = new Joueur({ pseudo: "Connu", x: 10, y: 10, niveauRecherche: ${VA(9)} });
      return {
        vaInconnue: moi.getTempsParcours2({ x: 13, y: 14 }),
        raisonVa: moi.raisonSansTemps(),
        // Joueur neuf : niveaux à -1, position -1 / -1
        neuf: neuf.getTempsParcours2({ x: 13, y: 14 }),
        cible00: connu.getTempsParcours2({ x: 0, y: 0 }),
        departInconnu: new Joueur({ pseudo: "X", niveauRecherche: ${VA(9)} }).getTempsParcours2({ x: 13, y: 14 }),
        raisonPosition: connu.raisonSansTemps(),
        ok: connu.getTempsParcours2({ x: 13, y: 14 }),
        okBis: connu.getTempsParcours(13, 14),
      };
    })()`);
    expect(r).toEqual({
      vaInconnue: null,
      raisonVa: "Vitesse d'attaque inconnue : ouvre la page Laboratoire.",
      neuf: null,
      cible00: null,
      departInconnu: null,
      raisonPosition: "Coordonnées inconnues.",
      ok: Math.round(0.9 ** 9 * 637200 * (1 - Math.exp(-5 / 350))),
      okBis: Math.round(0.9 ** 9 * 637200 * (1 - Math.exp(-5 / 350))),
    });
  });

  test("Synchroniser : pas d'attente calculée sans temps de trajet", () => {
    expect(
      lire(`(() => {
        window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: ${VA(-1)} });
        return new Joueur({ pseudo: "Cible", x: 40, y: 50 }).attenteSynchro();
      })()`),
    ).toBeNull();
    expect(
      lire(`(() => {
        monProfil.niveauRecherche[6] = 7;
        return typeof new Joueur({ pseudo: "Cible", x: 40, y: 50 }).attenteSynchro();
      })()`),
    ).toBe("number");
  });
});

describe("page d'attaque : VA inconnue", () => {
  const page = creerPage(
    [
      "js/lib/moment-duration-format.js",
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
      "js/page/Attaquer.js",
    ],
    `${SOCLE} var AFFICHAGES_ONGLET = {};
     var Horloge = { clic: () => moment(Date.UTC(2026, 11, 14, 9, 0, 0)), serveur: () => moment(Date.UTC(2026, 11, 14, 9, 0, 0)), maintenant: () => Date.UTC(2026, 11, 14, 9, 0, 0), libelleLatence: () => "" };
     var AttaqueLancee = { enregistrer: () => {} };`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);
  const ouvrir = (va: number) =>
    lire<any>(`(() => {
      localStorage.clear();
      Utils.incrementTime = () => { window.SUIVI = true; };
      window.SUIVI = false;
      window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: ${VA(va)} });
      monProfil.parametre = { sondeUnite: { valeur: 0 }, sondeQuantite: { valeur: 1 }, sondeLieu: { valeur: 0 } };
      document.body.innerHTML = \`<form id="formulaireChoixArmee"><fieldset><select id="lieu"><option value="1">Terrain de Chasse</option></select></fieldset>
        <fieldset><table id="tabChoixArmee"></table><center><input type="submit" name="ChoixArmee" value="Attaquer Cible !"/></center></fieldset></form>
        <table id="o_simulationFlood"><tr class="o_floodImpactLigne"><td colspan="2" class="o_floodImpact">Calculer</td></tr><tr class="o_floodImpactLigne"><td colspan="2" class="o_floodImpactInfo"></td></tr></table>\`;
      let p = Object.create(PageAttaquer.prototype);
      p._cible = new Joueur({ pseudo: "Cible", x: 40, y: 50, terrain: 1000 });
      p.ajouterBoutons();
      p.activerBoutons();
      p._simImpact = {};
      PageAttaquer.tdcImpact = () => ({ moi: { tdc: 100, ecart: 0 }, cible: { tdc: 200, ecart: 0 } });
      p.afficherImpact();
      window.p = p;
      let t = (s) => [$(s).text(), $(s).attr("title") || ""];
      return {
        trajet: t("#o_tempsTrajet"),
        retour: t("#o_retourArmee"),
        rc: t("#o_retourArmeeRC"),
        suivi: SUIVI,
        synchro: [$("#o_synchro").prop("disabled"), $("#o_synchro").attr("title")],
        synchroSonde: $("#o_synchroSonde").prop("disabled"),
        lancer: $("#o_lancerPartager").prop("disabled"),
        impact: $("#o_simulationFlood .o_floodImpact").map((i, e) => $(e).text()).get(),
        info: $("#o_simulationFlood .o_floodImpactInfo").text(),
      };
    })()`);

  test("trajet, retour et RC « ? » ; Synchroniser grisé ; TdC à l'impact sans minute", () => {
    const VA_INCONNUE = "Vitesse d'attaque inconnue : ouvre la page Laboratoire.";
    expect(ouvrir(-1)).toEqual({
      trajet: ["?", VA_INCONNUE],
      retour: ["?", VA_INCONNUE],
      rc: ["?", VA_INCONNUE],
      suivi: false,
      synchro: [true, VA_INCONNUE],
      synchroSonde: true,
      lancer: false,
      impact: ["?", "?"],
      info: `TdC à l'impact : ${VA_INCONNUE} · Relire`,
    });
    // un clic sur Synchroniser (bouton réactivé à la main) ne lance aucun compte à rebours
    lire(`$("#o_synchro").prop("disabled", false).trigger("click")`);
    expect(lire(`$("#o_syncA").text().trim()`)).toBe("");
  });

  test("VA connue : temps, retour, synchro actifs", () => {
    const r = ouvrir(7);
    expect(r.trajet[0]).toBe("11h 16m 12s");
    expect(r.retour[0]).not.toBe("?");
    expect(r.suivi).toBe(true);
    expect(r.synchro[0]).toBe(false);
    expect(r.impact).not.toContain("?");
  });
});

describe("page d'un membre et boîte Combat : VA inconnue", () => {
  const page = creerPage(
    [
      "js/lib/moment-duration-format.js",
      "js/lib/jquery-ui_1.12.1.js",
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
      "js/class/Armee.js",
      "js/class/UnitesGardees.js",
      "js/boite/Boite.js",
      "js/boite/Combat.js",
      "js/page/Profil.js",
    ],
    `${SOCLE} var Horloge = { clic: () => moment(Date.UTC(2026, 11, 14, 9, 0, 0)), serveur: () => moment(Date.UTC(2026, 11, 14, 9, 0, 0)) };`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);

  test("page d'un membre, sans Compte+ : « Temps de trajet : ? » avec la raison", () => {
    expect(
      lire(`(() => {
        window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: ${VA(-1)} });
        document.body.innerHTML = "<div class='boite_membre'><div><table></table></div></div>";
        let p = Object.create(PageProfil.prototype);
        p._profil = new Joueur({ pseudo: "Cible", x: 40, y: 50 });
        p.plus();
        let td = $(".boite_membre td:last");
        return [td.text(), td.attr("title")];
      })()`),
    ).toEqual(["?", "Vitesse d'attaque inconnue : ouvre la page Laboratoire."]);
  });

  test("boîte Combat : trajet maximal « ? » sans VA ; calculatrice sans temps inventé", async () => {
    expect(
      lire(
        `[-1, "", null].map((v) => Object.create(BoiteCombat.prototype).calculerLimiteTemps(v))`,
      ),
    ).toEqual(["?", "?", "?"]);
    const lignes = await lire<Promise<string[][]>>(`(() => {
      window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: ${VA(-1)} });
      monProfil.parametre = { couleur2: { valeur: "#eee" } };
      let pos = { Ennemi: { x: 20, y: 20 }, Cible: { x: 40, y: 50 } };
      window.ExportJoueurs = { completer: (js) => { js.forEach((j) => Object.assign(j, pos[j.pseudo])); return Promise.resolve([]); } };
      let lignes = null;
      $.fn.DataTable = function () {
        return { clear() { return this; }, rows: { add(r) { lignes = r; return { draw() {} }; } } };
      };
      let b = Object.create(BoiteCombat.prototype);
      // champ VA vide pour l'ennemi, ma VA inconnue
      let ref = new Joueur({ pseudo: "Ennemi" });
      ref.niveauRecherche[6] = "";
      b.calculerTemps(ref, [new Joueur({ pseudo: "Cible" })], "14-12-2026 08:00", 60);
      return new Promise((ok) => setTimeout(() => ok(lignes.map((tr) => $(tr).find("td").map((i, td) => $(td).text()).get())), 0));
    })()`);
    expect(lignes).toEqual([["Cible", "-1", "?", "?", "?"]]);
  });
});

describe("chaque appel de temps de trajet traite le temps inconnu", () => {
  const JS = join(import.meta.dir, "..", "public", "js");
  const fichiers = (dossier: string): string[] =>
    readdirSync(dossier).flatMap((nom) => {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) return nom == "lib" ? [] : fichiers(chemin);
      return nom.endsWith(".js") ? [chemin] : [];
    });
  const APPEL =
    /getTempsParcours2?\(|Joueur\.tempsTrajet\(|OuafSuivi\.trajet\(|AllianceFzzz\.trajet\(|attenteSynchro\(/g;
  // Ces fonctions rendent null sans VA ou sans coordonnées. Chaque appel ci-dessous
  // a été relu pour ce cas (« ? », « N/C », bouton grisé, pas de minute d'impact) ;
  // un nouvel appel fait échouer ce test tant qu'il n'est pas relu et compté ici.
  const ATTENDUS: Record<string, number> = {
    "class/Joueur.js": 7, // définitions, attenteSynchro (null), radar (« ? »)
    "class/AttaqueLancee.js": 1, // reconstitution : lancée à l'arrivée, sert à l'ordre
    "class/OuafSuivi.js": 1, // trajet d'un convoi que j'envoie (null)
    "class/VerifConvois.js": 1, // mes envois seulement ; reçu : délai de la paire
    "page/Alliance.js": 6, // Tdt / Retour « N/C » ; carte « ? » ; Excel VA 10 ; chaîne VA 0
    "page/AllianceFzzz.js": 3, // vue Floods « N/C »
    "page/Attaquer.js": 8, // Ennemis « ? » ; trajet, retour, RC, Lanceur, impact « ? » ; synchro grisée
    "page/CommerceFzzz.js": 1, // Récapitulatif « ? » ; convoi avant la récolte sans trajet connu
    "page/MultiFlood.js": 1, // titre « ? », cible en dernier, pas de minute d'impact
    "page/Profil.js": 2, // Temps de trajet, Retour le, Rapport « ? » ; synthèse sans « Synchro »
    "boite/Combat.js": 3, // Multi-flood « ? » ; calculatrice « ? »
  };
  test("appels comptés par fichier", () => {
    const vus: Record<string, number> = {};
    for (const f of fichiers(JS)) {
      const n = (readFileSync(f, "utf8").match(APPEL) || []).length;
      if (n) vus[relative(JS, f)] = n;
    }
    expect(vus).toEqual(ATTENDUS);
  });
});
