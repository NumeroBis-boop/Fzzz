import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { creerPage } from "./harnais";

/**
 * Règle du jeu « distances et temps de trajet » (CLAUDE.md, 14/12/2026) :
 * distance exacte entre les fourmilières, temps = arrondi(0,9^VA × 637 200 ×
 * (1 − e^(−d / 350))) s à la VA de celui qui envoie ; le jeu affiche la
 * distance arrondie au-dessus, qui ne sert jamais au calcul. Valeurs relevées
 * sur des pages du jeu, données en écart de coordonnées (sans les positions).
 */
const page = creerPage(
  [
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/class/Parametre.js",
    "js/class/Joueur.js",
  ],
  `var TOAST_SUCCESS = {}, TOAST_ERROR = {}, TOAST_INFO = {}, TOAST_WARNING = {};
   var METHODE_FLOOD = [], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {}, NOM_UNITE = [];`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const temps = (dx: number, dy: number, va: number) =>
  lire<number>(`Joueur.tempsTrajet({ x: 0, y: 0 }, { x: ${dx}, y: ${dy} }, ${va})`);
const brut = (dx: number, dy: number, va: number) =>
  0.9 ** va * 637200 * (1 - Math.exp(-Math.hypot(dx, dy) / 350));

// [écart x, écart y, VA, temps du jeu en secondes, distance affichée par le jeu]
const RELEVES: [number, number, number, number, number][] = [
  // trois pages membres vues du même joueur : 6H 58m 49s, 7H 5m 23s, 6H 49m 31s
  [59, -1, 13, 25129, 60],
  [59, -11, 13, 25523, 61],
  [54, -20, 13, 24571, 58],
  // SerPounce (VA 14) : 1h 8m 26s à 10 pile, 1h 10m 26s à 10,296 (affiché 11)
  [0, 10, 14, 4106, 10],
  [5, 9, 14, 4226, 11],
];

describe("temps de trajet : formule du jeu", () => {
  test("temps des pages du jeu reproduits à la seconde", () => {
    expect(RELEVES.map(([dx, dy, va]) => temps(dx, dy, va))).toEqual(RELEVES.map((r) => r[3]));
  });
  test("arrondi à la seconde la plus proche (ni troncature ni plafond)", () => {
    const vus = RELEVES.slice(0, 3);
    // 25 129,2 → 25 129 et 25 522,8 → 25 523 : seul l'arrondi au plus proche donne les deux
    expect(vus.some(([dx, dy, va, t]) => Math.floor(brut(dx, dy, va)) != t)).toBe(true);
    expect(vus.some(([dx, dy, va, t]) => Math.ceil(brut(dx, dy, va)) != t)).toBe(true);
    expect(vus.every(([dx, dy, va, t]) => Math.round(brut(dx, dy, va)) == t)).toBe(true);
  });
  test("le jeu affiche la distance arrondie au-dessus ; le temps vient de la distance exacte", () => {
    expect(RELEVES.map(([dx, dy]) => Math.ceil(Math.hypot(dx, dy)))).toEqual(
      RELEVES.map((r) => r[4]),
    );
    // la distance affichée donnerait 1h 15m 10s au lieu de 1h 10m 26s
    expect(temps(0, 11, 14)).toBe(4510);
    expect(temps(5, 9, 14)).toBe(4226);
  });
  test("symétrique en distance, à la VA de celui qui envoie", () => {
    expect(lire(`Joueur.tempsTrajet({ x: 20, y: 30 }, { x: 25, y: 39 }, 14)`)).toBe(
      lire(`Joueur.tempsTrajet({ x: 25, y: 39 }, { x: 20, y: 30 }, 14)`),
    );
    expect(
      lire(`new Joueur({ pseudo: "Envoie", x: 20, y: 30,
        niveauRecherche: [0, 0, 0, 0, 0, 0, 14, 0, 0, 0] }).getTempsParcours2({ x: 25, y: 39 })`),
    ).toBe(4226);
  });
  test("chaîne de la carte : temps en VA 0, la même formule", () => {
    expect(temps(5, 9, 0)).toBe(Math.round(brut(5, 9, 0)));
  });
});

describe("minute du RC", () => {
  test("arrivée arrondie à la minute au-dessus, une minute pleine reste la sienne", () => {
    const minute = (iso: string) =>
      lire<string>(`Utils.minuteRC(moment("${iso}")).format("YYYY-MM-DD HH:mm")`);
    expect(minute("2026-12-15T00:37:30")).toBe("2026-12-15 00:38");
    expect(minute("2026-12-15T00:44:25")).toBe("2026-12-15 00:45");
    expect(minute("2026-12-15T00:38:00")).toBe("2026-12-15 00:38");
    // départ + temps de trajet, comme les lignes « Retour le » et « Rapport » d'une page membre
    expect(
      lire<string>(
        `Utils.roundMinute(24571, moment("2026-12-14T17:39:12")).format("YYYY-MM-DD HH:mm")`,
      ),
    ).toBe("2026-12-15 00:29");
  });
});

describe("une seule formule de temps de trajet", () => {
  const JS = join(import.meta.dir, "..", "public", "js");
  const fichiers = (dossier: string): string[] =>
    readdirSync(dossier).flatMap((nom) => {
      const chemin = join(dossier, nom);
      if (statSync(chemin).isDirectory()) return nom == "lib" ? [] : fichiers(chemin);
      return nom.endsWith(".js") ? [chemin] : [];
    });
  // commentaires retirés (les « // » d'une adresse http:// restent)
  const code = (source: string) =>
    source
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .split("\n")
      .map((l) => l.replace(/(^|[^:"'])\/\/.*$/, "$1"))
      .join("\n");
  const FORMULE = /637\s?200|TRAJET_MAX|TRAJET_DISTANCE|\/\s*350\b|Math\.exp\(/g;
  // Tout temps de trajet passe par Joueur.tempsTrajet. Restent, en nombre connu :
  const ATTENDUS: Record<string, number> = {
    "class/Joueur.js": 6, // la définition (constantes et Joueur.tempsTrajet)
    "page/Alliance.js": 5, // formule Excel de l'export des trajets et son explication écrite
    "boite/Combat.js": 4, // trajet maximal (distance infinie) ; estimateur de VA, la formule inversée
  };
  test("pas de formule de trajet écrite ailleurs", () => {
    const vus: Record<string, number> = {};
    for (const f of fichiers(JS)) {
      const n = (code(readFileSync(f, "utf8")).match(FORMULE) || []).length;
      if (n) vus[relative(JS, f)] = n;
    }
    // un écart : un temps de trajet calculé à part. Passer par Joueur.tempsTrajet,
    // ou l'ajouter à ATTENDUS avec sa raison
    expect(vus).toEqual(ATTENDUS);
  });
  test("le scan voit chaque forme d'écriture", () => {
    for (const s of [
      "x * 637200",
      "637 200 s",
      "TRAJET_MAX * f",
      "d / TRAJET_DISTANCE",
      "-(d / 350)",
      "Math.exp(-d)",
    ])
      expect(code(s).match(FORMULE)).not.toBeNull();
    expect(code("// 637200 en commentaire").match(FORMULE)).toBeNull();
  });
});

describe("boîte Combat : trajet maximal et estimateur de VA", () => {
  const combat = creerPage(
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
    ],
    `var METHODE_FLOOD = [], AFFECTATION_RESSOURCE = [], RATIO_RECOLTE = {};
     var NOM_UNITE = ["Ouvrière", "Jeune Soldate Naine"];`,
  );
  const lireC = <T = any>(e: string) => combat.lire<T>(e);
  test("trajet maximal (distance infinie) : 0,9^VA × 637 200 s, arrondi", () => {
    expect(lireC(`Object.create(BoiteCombat.prototype).calculerLimiteTemps(0)`)).toBe("7J 9h");
    expect(lireC(`Object.create(BoiteCombat.prototype).calculerLimiteTemps(14)`)).toBe(
      "1J 16h 29m 31s",
    );
  });
  // pas de trajet de retour : T2 − T1 = temps en loge + t(VA, d2), d1 n'y entre pas
  const estimer = (pos: Record<string, { x: number; y: number }>, ecart: string, loge = 120) =>
    lireC<Promise<any>>(`(() => {
      let pos = ${JSON.stringify(pos)}, lus = [];
      Joueur.prototype.getProfil = function () { lus.push(this.pseudo); return Promise.resolve(this.pseudo); };
      Joueur.prototype.chargerProfil = function (p) { this.x = pos[p].x; this.y = pos[p].y; };
      let t = (c, va) => Joueur.tempsTrajet(pos.E, pos[c], va),
        t1 = moment("2026-12-14T10:00:00"),
        t2 = t1.clone().add(${ecart}, "s");
      return new Promise((ok) => {
        let b = Object.create(BoiteCombat.prototype);
        b._afficherResultatVa = (va, arrondi, erreur) => ok({ va, arrondi, erreur, lus });
        b.estimerVitesseAttaque("E", "C2", t1.format("DD-MM-YYYY HH:mm"), t2.format("DD-MM-YYYY HH:mm"), ${loge});
      });
    })()`);
  test("estimateur : sans trajet de retour, retrouve la VA de l'écart loge + t(VA, d2)", async () => {
    for (const va of [0, 9, 14, 22]) {
      // écart à la seconde : les heures saisies sont à la minute, d'où T1 et T2 sur une minute pleine
      const pos = { E: { x: 10, y: 10 }, C2: { x: 40, y: 50 } };
      const t2 = 120 + Math.round(brut(30, 40, va));
      for (const ecart of [Math.floor(t2 / 60) * 60, Math.ceil(t2 / 60) * 60]) {
        const r = await estimer(pos, String(ecart));
        expect([r.arrondi, r.erreur]).toEqual([va, null]);
        expect(r.lus).toEqual(["E", "C2"]);
      }
    }
  });
  test("estimateur : un trajet de retour ajouté à l'écart ne donne plus la même VA", async () => {
    // l'ancienne hypothèse (T2 − T1 = t(d1) + loge + t(d2)) donnait 14 sur cet écart
    const pos = { E: { x: 10, y: 10 }, C2: { x: 40, y: 50 } };
    const r = await estimer(pos, `120 + ${temps(5, 9, 14)} + ${temps(30, 40, 14)}`);
    expect(r.arrondi).toBeLessThan(14);
  });
  test("estimateur : coordonnées inconnues, pas d'estimation", async () => {
    for (const inconnue of [
      { x: 0, y: 0 },
      { x: -1, y: -1 },
    ]) {
      const r = await estimer({ E: { x: 0, y: 7 }, C2: inconnue }, "3600");
      expect(r.arrondi).toBeNull();
      expect(r.erreur).toContain("coordonnées");
    }
  });
  // « Dernier mouvement » = heure du RC de sa dernière attaque (mainteneur, 15/12/2026) ;
  // ses troupes sont rentrées à ce RC, il relance aussitôt vers une cible possible,
  // et rentre à l'arrivée de cette attaque (pas de trajet de retour)
  test("calculatrice : « Retour le » = RC + t(sa VA, cible), « Lancer à » = retour + délai − t(ma VA, lui)", async () => {
    const r = await lireC<Promise<any>>(`(() => {
      window.Horloge = { clic: () => moment("14-12-2026 07:00", "DD-MM-YYYY HH:mm") };
      window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 5, 0, 0, 0] });
      monProfil.parametre = { couleur2: { valeur: "#eee" } };
      let pos = { Ennemi: { x: 20, y: 20 }, Cible: { x: 40, y: 50 } };
      window.ExportJoueurs = { completer: (js) => { js.forEach((j) => Object.assign(j, pos[j.pseudo])); return Promise.resolve([]); } };
      let lignes = null;
      $.fn.DataTable = function () {
        return { clear() { return this; }, rows: { add(r) { lignes = r; return { draw() {} }; } } };
      };
      let ref = new Joueur({ pseudo: "Ennemi" });
      // le spinner de la calculatrice donne du texte
      ref.niveauRecherche[6] = "9";
      Object.create(BoiteCombat.prototype).calculerTemps(ref, [new Joueur({ pseudo: "Cible" })], "14-12-2026 08:00", 120);
      let rc = moment("14-12-2026 08:00", "DD-MM-YYYY HH:mm"),
        retour = rc.clone().add(Joueur.tempsTrajet(pos.Ennemi, pos.Cible, 9), "s"),
        lancer = retour.clone().add(120, "s").subtract(Joueur.tempsTrajet(monProfil, pos.Ennemi, 5), "s"),
        f = "D MMM à HH[h]mm[m]ss[s]";
      return new Promise((ok) => setTimeout(() => ok({
        cellules: lignes.map((tr) => $(tr).find("td").map((i, td) => $(td).text()).get()),
        classe: $(lignes[0]).attr("class"),
        attendu: ["Cible", "-1", Utils.intToTime(Joueur.tempsTrajet(pos.Ennemi, pos.Cible, 9)), retour.format(f), lancer.format(f)],
      }), 0));
    })()`);
    expect(r.cellules).toEqual([r.attendu]);
    expect(r.classe).toBe("o_capFaisable");
  });
  test("onglet Multi-flood : sans coordonnées, pas de temps de trajet, la cible en dernier", () => {
    const r = lireC<any>(`(() => {
      window.monProfil = new Joueur({ pseudo: "Moi", x: 10, y: 10, niveauRecherche: [0, 0, 0, 0, 0, 0, 14, 0, 0, 0] });
      let b = Object.create(BoiteCombat.prototype);
      b._mfCibles = [];
      b._mfRenderForm = () => {};
      b.simulerMultiFlood = () => {};
      // _mfFetchProfil donne 0 / 0 quand la page du membre n'a pas de coordonnées
      b.ajouterCibleMultiFlood({ pseudo: "Inconnue", terrain: 1000, x: 0, y: 0 });
      b.ajouterCibleMultiFlood({ pseudo: "Proche", terrain: 1000, x: 10, y: 20 });
      document.body.innerHTML = "<div id='o_mfResultats'></div>";
      b.afficherResultatsMultiFlood(b._mfParDistance().map((cible) => ({ cible, tropBasse: true, tdcAttDebut: 1000, tdcAttFin: 1000 })));
      return {
        ordre: b._mfParDistance().map((c) => [c.pseudo, c.tempsParcours]),
        titres: $(".o_mfResultatCible thead th:first-child").map((i, e) => $(e).text().trim()).get(),
      };
    })()`);
    expect(r.ordre).toEqual([
      ["Proche", 4106],
      ["Inconnue", null],
    ]);
    expect(r.titres).toEqual(["Proche (1h 8m 26s)", "Inconnue (?)"]);
  });
});
