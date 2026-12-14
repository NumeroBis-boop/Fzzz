import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Simulateur de combat du jeu (simulateur.php) : la réplique du défenseur sous
 * le résultat. Règle : aide du jeu « Les Combats » et essais du mainteneur au
 * simulateur du 14/12/2026 (les armées des tests sont celles de ces essais :
 * Jeunes Soldates contre 100 000 Soldates Naines, vie hors bonus 1 000 000,
 * défense 400 000), au balisage de la page du jeu enregistrée le même jour
 * (titre, texte, <br>, <strong>, puis le bloc « Bas »).
 */
const resultat = (
  titre: string,
  troupesAttaque: string,
  troupesDefense: string,
  tours: Array<[String, String]>,
  conclusion = "Vous avez gagné cette bataille !",
) =>
  `<div id="centre"><h2>${titre}</h2>Troupes en attaque : ${troupesAttaque}. <br>Troupes en défense : ${troupesDefense}. <br><br>` +
  tours.map(([a, b]) => `${a}<br>${b}<br><br>`).join("") +
  `L’adversaire y a cru, mais vous sortez victorieux de ce combat acharné.<br><strong>${conclusion}</strong><br><br>` +
  `Les unités survivantes ont appris de cette bataille :<br>- 9 906 Jeunes Soldates sont devenues des <strong>Soldates</strong><br>` +
  `<div class="Bas"></div></div>`;

const vous = (base: string, tues: string, bonus = "0") =>
  `Vous infligez <strong>${base} (+ ${bonus})</strong> dégâts et tuez <strong>${tues}</strong> ennemies.`;
const ennemie = (base: string, tues: string, bonus = "0") =>
  `L’ennemie inflige <strong>${base} (+ ${bonus})</strong> dégâts à vos fourmis et en tue <strong>${tues}</strong>.`;
const ATTAQUANT = "Message que recevrait l'attaquant:";
const SN = "100 000 Soldates Naines";
const tuee = (attaque: string, seuil: string, signe: string, limite: string) =>
  `One-shot${signe == ">" ? " et" : ", mais"} FdF ${signe} ${seuil} × vie HB : ${attaque} ${signe} ${limite}.`;

/** Champs de niveaux du formulaire du jeu (noms et ids de la page enregistrée). */
const niveaux = (
  o: { bouclier?: number; armes?: number; destination?: string; dome?: number; loge?: number } = {},
) =>
  // ATTtechArme n'est pas lu : les Armes de l'attaquant viennent de son bonus dans le rapport
  `<form><input id="ATTtechArme" value="${o.armes || 0}"><input id="DEFtechBouclier" value="${o.bouclier || 0}">` +
  ["Terrain", "Dome", "Loge"]
    .map(
      (d) =>
        `<input type="radio" name="Destination" value="${d}"${(o.destination || "Terrain") == d ? " checked" : ""}>`,
    )
    .join("") +
  `<input id="dome" value="${o.dome || 0}"><input id="loge" value="${o.loge || 0}"></form>`;

/**
 * Page Reine : une ligne par unité, son champ de quantité quand elle est
 * débloquée, un prérequis manquant sinon (balisage de ConseilRecherche.pondables).
 */
const reine = (debloquees: string[], bloquees: string[] = []) =>
  `<div class="icones_unite"></div><table>` +
  [...debloquees.map((n) => [n, true] as const), ...bloquees.map((n) => [n, false] as const)]
    .map(
      ([nom, ok], i) =>
        `<tr class="ligneAmelioration"><td><h2>${nom}</h2>${ok ? "" : `<a class="verificationNonOK">Caserne niveau 9</a>`}</td>` +
        `<td>${ok ? `<input type="tel" id="input_cout_nombre${i}"/>` : ""}</td></tr>`,
    )
    .join("") +
  `</table>`;
const REINE_TANKS = reine(["Jeune Soldate", "Artilleuse", "Tank"]);

function ouvrir(html: string, formulaire = "", pageReine: string | null = REINE_TANKS) {
  const page = creerPage(
    [
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
      "js/class/Armee.js",
      // constantes des unités ; l'encart « Connexion » empêche le démarrage
      "js/content.js",
      "js/class/ExportRapports.js",
      "js/class/ConseilRecherche.js",
      "js/class/Combat.js",
      "js/page/StatsMembres.js",
      "js/page/Simulateur.js",
    ],
    `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
     document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div>" + ${JSON.stringify(formulaire + html)};`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);
  lire(`localStorage.removeItem("fzzz_journal"); Journal.installer()`);
  // la page Reine (unités débloquées) : comptée, illisible quand null
  lire(`(() => { window.LECTURES = 0; Utils._pageReine = null;
    $.get = () => { LECTURES++; return ${pageReine == null ? `Promise.reject({ status: 0 })` : `Promise.resolve(${JSON.stringify(pageReine)})`}; }; })()`);
  const ajoutee = lire<boolean>(`PageSimulateur.executer()`);
  const texte = () =>
    lire<string[]>(
      `$(".o_simuReplique > div[data-palier]").get().map((d) => d.textContent.replace(/\u00a0/g, " "))`,
    );
  return {
    lire,
    ajoutee,
    /** Paliers une fois l'équivalent en unités écrit (page Reine lue). */
    complets: async () => {
      await lire(`PageSimulateur.equivalents`);
      return texte();
    },
    lectures: () => lire<number>(`LECTURES`),
    lignes: lire<string[]>(
      `$(".o_simuReplique > div:not([data-palier])").get().map((d) => d.textContent.replace(/\u00a0/g, " "))`,
    ),
    paliers: lire<string[]>(
      `$(".o_simuReplique > div[data-palier]").get().map((d) => d.textContent.replace(/\u00a0/g, " "))`,
    ),
    nombre: lire<number>(`$(".o_simuReplique").length`),
    journal: lire<Array<{ n: string; m: string; d: string }>>(
      `Journal.entrees().filter((e) => e.s == "Simulateur")`,
    ),
  };
}

describe("réplique du défenseur sous le résultat du simulateur", () => {
  test("en bas du rapport, après l'expérience et avant le bloc « Bas » du jeu", () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", SN, [
        [vous("1 000 000", "100 000"), ennemie("400 000", "25 000")],
      ]),
    );
    expect(p.ajoutee).toBe(true);
    expect(
      p.lire(`(() => { let d = $(".o_simuReplique"), av = d[0].previousSibling;
        return [av.nodeName, av.previousSibling.textContent, d.next().is(".Bas")]; })()`),
    ).toEqual(["BR", "Soldates", true]);
    // défense tuée mais dégâts égaux à sa vie : pas de réduction
    expect(p.lignes).toEqual([
      "Réplique du défenseur : 100 %",
      tuee("1 000 000", "1,5", "≤", "1 500 000"),
    ]);
    // les abréviations de la raison expliquées dans son info-bulle
    expect(p.lire(`$(".o_simuReplique > div:not([data-palier])").last().attr("title")`)).toBe(
      "One-shot : toute la défense tuée au 1er tour. FdF : dégâts de l'attaque au 1er tour, " +
        "bonus d'armes compris. Vie HB : vie de la défense sans bouclier, dôme ni loge.",
    );
    expect(p.journal).toEqual([]);
  });

  test("1,5 fois la vie tout juste : 100 % ; au-dessus, bonus d'armes compris : 50 %", () => {
    expect(
      ouvrir(
        resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
          [vous("1 500 000", "100 000"), ennemie("400 000", "25 000")],
        ]),
      ).lignes,
    ).toEqual(["Réplique du défenseur : 100 %", tuee("1 500 000", "1,5", "≤", "1 500 000")]);
    // Armes 1 : 1 500 000 de base, dépassé par le bonus seul
    expect(
      ouvrir(
        resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
          [vous("1 500 000", "100 000", "150 001"), ennemie("200 000", "12 500")],
        ]),
      ).lignes,
    ).toEqual(["Réplique du défenseur : 50 %", tuee("1 650 001", "1,5", ">", "1 500 000")]);
  });

  test("bouclier, dôme ou loge du défenseur hors du seuil : 50 % malgré 1 450 000 de vie réelle", () => {
    // essai du mainteneur : Bouclier 3, Fourmilière (dôme) 1 ; le résultat n'en dit rien
    const p = ouvrir(
      resultat(ATTAQUANT, "150 001 Jeunes Soldates", SN, [
        [vous("1 500 010", "100 000"), ennemie("200 000", "12 500")],
      ]),
    );
    expect(p.lignes).toEqual([
      "Réplique du défenseur : 50 %",
      tuee("1 500 010", "1,5", ">", "1 500 000"),
    ]);
  });

  test("plus de 2 fois : 30 % ; plus de 3 fois : 10 %", () => {
    expect(
      ouvrir(
        resultat(ATTAQUANT, "200 001 Jeunes Soldates", SN, [
          [vous("2 000 010", "100 000"), ennemie("120 000", "7 500")],
        ]),
      ).lignes,
    ).toEqual(["Réplique du défenseur : 30 %", tuee("2 000 010", "2", ">", "2 000 000")]);
    expect(
      ouvrir(
        resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
          [vous("3 000 010", "100 000"), ennemie("40 000", "2 500")],
        ]),
      ).lignes,
    ).toEqual(["Réplique du défenseur : 10 %", tuee("3 000 010", "3", ">", "3 000 000")]);
  });

  test("2 et 3 fois la vie tout juste : seuils stricts, 50 % et 30 % (le mainteneur, 14/12/2026)", () => {
    const deux = ouvrir(
      resultat(ATTAQUANT, "200 000 Jeunes Soldates", SN, [
        [vous("2 000 000", "100 000"), ennemie("200 000", "12 500")],
      ]),
    );
    expect(deux.lignes).toEqual([
      "Réplique du défenseur : 50 %",
      tuee("2 000 000", "1,5", ">", "1 500 000"),
    ]);
    expect(deux.journal).toEqual([]);
    const trois = ouvrir(
      resultat(ATTAQUANT, "300 000 Jeunes Soldates", SN, [
        [vous("3 000 000", "100 000"), ennemie("120 000", "7 500")],
      ]),
    );
    expect(trois.lignes).toEqual([
      "Réplique du défenseur : 30 %",
      tuee("3 000 000", "2", ">", "2 000 000"),
    ]);
    expect(trois.journal).toEqual([]);
  });

  test("défense pas tuée au premier tour : 100 % à chaque tour, même tuée au second avec 74 fois sa vie", () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "99 000 Jeunes Soldates", SN, [
        [vous("990 000", "99 000"), ennemie("400 000", "25 000")],
        [vous("740 000", "1 000"), ennemie("4 000", "250")],
      ]),
    );
    expect(p.lignes).toEqual([
      "Réplique du défenseur, à chaque tour : 100 %",
      "Pas de one-shot : 99 000 unités tuées sur 100 000.",
    ]);
  });

  test("message du défenseur : l'attaquant frappe le premier, « L’ennemie inflige » est l'attaque", () => {
    const p = ouvrir(
      resultat(
        "Message que recevrait le défenseur:",
        "300 001 Jeunes Soldates",
        SN,
        [[ennemie("3 000 010", "100 000"), vous("40 000", "2 500")]],
        "Vous avez perdu cette bataille !",
      ),
    );
    expect(p.lignes[0]).toBe("Réplique du défenseur : 10 %");
  });

  test("plusieurs unités, noms d'élite, et arrondi du jeu sur de petites armées", () => {
    // vie hors bonus : 20 000 × 8 + 10 000 × 13 + 1 000 × 27 = 317 000 ; défense : 123 000
    const elites = ouvrir(
      resultat(
        ATTAQUANT,
        "70 000 Jeunes Soldates",
        "20 000 Jeunes Soldates Naines, 10 000 Naines d’Élite, 1 000 Soldates d’Élite",
        [[vous("700 000", "31 000"), ennemie("36 900", "2 306")]],
      ),
    );
    expect(elites.lignes).toEqual([
      "Réplique du défenseur : 30 %",
      tuee("700 000", "2", ">", "634 000"),
    ]);
    // 3 Soldates Naines : 12 de défense, 30 % = 3,6, rendu 4
    const petite = ouvrir(
      resultat(ATTAQUANT, "7 Jeunes Soldates", "3 Soldates Naines", [
        [vous("70", "3"), ennemie("4", "0")],
      ]),
    );
    expect(petite.lignes[0]).toBe("Réplique du défenseur : 30 %");
    expect(petite.journal).toEqual([]);
  });

  test("dégâts rendus contraires à la règle : ils sont affichés, l'écart va au journal sans armée", () => {
    // 2 fois la vie tout juste : 50 % (seuil strict, le mainteneur le 14/12/2026) ;
    // des dégâts rendus à 30 % contrediraient la règle
    const p = ouvrir(
      resultat(ATTAQUANT, "200 000 Jeunes Soldates", SN, [
        [vous("2 000 000", "100 000"), ennemie("120 000", "7 500")],
      ]),
    );
    expect(p.lignes).toEqual([
      "Réplique du défenseur : 30 %",
      "Lue dans les dégâts du jeu (120 000 pour 400 000 de défense) ; la règle donnait 50 % : écart noté dans le journal.",
    ]);
    expect(p.journal.map((e) => [e.n, e.m])).toEqual([
      ["erreur", "réplique du défenseur différente de la règle"],
    ]);
    expect(p.journal[0]?.d).toBe(
      "règle 50 %, dégâts rendus 30,0 % de la défense, défense tuée au 1er tour, attaque / vie hors bonus 2,0000, 1 tour(s)",
    );
    const aucun = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", SN, [
        [vous("1 000 000", "100 000"), ennemie("190 000", "11 875")],
      ]),
    );
    expect(aucun.lignes[0]).toBe("Réplique du défenseur : ≈ 47,5 %");
  });

  test("paliers avant la réplique : ce qui manque en FdF abrégée, puis son équivalent en Tanks débloqués", async () => {
    // essai du mainteneur : 100 000 Jeunes Soldates, Armes 0, au terrain
    const p = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", SN, [
        [vous("1 000 000", "100 000"), ennemie("400 000", "25 000")],
      ]),
      niveaux(),
    );
    // avant la lecture de la page Reine : sans équivalent
    expect(
      p.lire(`$(".o_simuReplique > div").get().map((d) => d.textContent.replace(/\u00a0/g, " "))`),
    ).toEqual([
      "Réplique à 10 % : manque 2 M FdF",
      "Réplique à 30 % : manque 1 M FdF",
      "Réplique à 50 % : manque 500 k FdF",
      "Réplique du défenseur : 100 %",
      tuee("1 000 000", "1,5", "≤", "1 500 000"),
    ]);
    // 2 000 001 / 55 = 36 363,65 : 36 364 Tanks ; une lecture de la page Reine
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : manque 2 M FdF (36 364 Tk)",
      "Réplique à 30 % : manque 1 M FdF (18 182 Tk)",
      "Réplique à 50 % : manque 500 k FdF (9 091 Tk)",
    ]);
    expect(p.lectures()).toBe(1);
    // nombres insécables (pas de retour à la ligne au milieu d'un nombre sur téléphone)
    expect(p.lire(`$(".o_simuReplique").text()`)).not.toMatch(/\d \d|\d [kM]/);
    // valeurs exactes en info-bulle
    expect(
      p.lire<string[]>(
        `$(".o_simuReplique [data-etat='manque'], .o_simuReplique [data-equivalent]").get().map((e) => e.title.replace(/\u00a0/g, " "))`,
      ),
    ).toEqual([
      "FdF à partir de 3 000 001 : il manque 2 000 001 de FdF.",
      "36 364 Tanks avec Armes 0",
      "FdF de 2 000 001 à 3 000 000 : il manque 1 000 001 de FdF.",
      "18 182 Tanks avec Armes 0",
      "FdF de 1 500 001 à 2 000 000 : il manque 500 001 de FdF.",
      "9 091 Tanks avec Armes 0",
    ]);
    // Armes 1 lu dans le rapport (+ 150 001 sur 1 500 000) : un Tank apporte 60,5
    expect(
      await ouvrir(
        resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
          [vous("1 500 000", "100 000", "150 001"), ennemie("200 000", "12 500")],
        ]),
        niveaux({ armes: 1 }),
      ).complets(),
    ).toEqual([
      "Réplique à 10 % : manque 1,35 M FdF (22 315 Tk)",
      "Réplique à 30 % : manque 350 k FdF (5 786 Tk)",
      "Réplique à 50 % : Atteint",
    ]);
  });

  test("équivalent : Tanks débloqués, sinon Artilleuses, sinon Jeunes Soldates même bloquées ; rien sans page Reine", async () => {
    const combat = resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
      [vous("1 500 000", "100 000", "150 001"), ennemie("200 000", "12 500")],
    ]);
    const dix = async (pageReine: string | null) =>
      (await ouvrir(combat, niveaux({ armes: 1 }), pageReine).complets())[0];
    // 1 350 000 de FdF avec Armes 1 : Artilleuse 33, Jeune Soldate 11
    expect(await dix(reine(["Jeune Soldate", "Artilleuse"], ["Tank"]))).toBe(
      "Réplique à 10 % : manque 1,35 M FdF (40 910 A)",
    );
    expect(await dix(reine(["Jeune Soldate Naine"], ["Jeune Soldate", "Artilleuse", "Tank"]))).toBe(
      "Réplique à 10 % : manque 1,35 M FdF (122 728 JS)",
    );
    expect(await dix(reine(["Tank d’élite", "Artilleuse d’élite"]))).toBe(
      "Réplique à 10 % : manque 1,35 M FdF (122 728 JS)",
    );
    // page Reine illisible (connexion perdue, jeu occupé) : pas d'équivalent deviné
    expect(await dix(null)).toBe("Réplique à 10 % : manque 1,35 M FdF");
    expect(await dix("<form>Connexion</form>")).toBe("Réplique à 10 % : manque 1,35 M FdF");
  });

  test("paliers : 1 Tank, et « Atteint » pour la réplique obtenue comme pour les plus hautes", async () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "299 999 Jeunes Soldates", SN, [
        [vous("2 999 990", "100 000"), ennemie("120 000", "7 500")],
      ]),
      niveaux(),
    );
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : manque 11 FdF (1 Tk)",
      "Réplique à 30 % : Atteint",
      "Réplique à 50 % : Atteint",
    ]);
    expect(p.lire(`$(".o_simuReplique [data-equivalent]").attr("title")`)).toBe(
      "1 Tank avec Armes 0",
    );
  });

  test("tout atteint : la page Reine n'est pas lue", async () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
        [vous("3 000 010", "100 000"), ennemie("40 000", "2 500")],
      ]),
      niveaux(),
    );
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : Atteint",
      "Réplique à 30 % : Atteint",
      "Réplique à 50 % : Atteint",
    ]);
    expect(p.lectures()).toBe(0);
  });

  test("atteint en vert, manque en rouge (couleurs de l'extension)", async () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
        [vous("1 500 000", "100 000", "150 001"), ennemie("200 000", "12 500")],
      ]),
      niveaux({ armes: 1 }),
    );
    await p.complets();
    p.lire(`(() => { let s = document.createElement("style");
      s.textContent = ${JSON.stringify(readFileSync(join(import.meta.dir, "..", "public", "css", "outiiil.css"), "utf8"))};
      document.head.appendChild(s); })()`);
    const couleur = (selecteur: string) =>
      p.lire<string>(`getComputedStyle($(".o_simuReplique ${selecteur}")[0]).color`);
    // --fzzz-erreur et --fzzz-succes
    expect(couleur("[data-palier='10'] > span")).toBe("#b00020");
    expect(couleur("[data-equivalent]")).toBe("#b00020");
    expect(couleur("[data-palier='50'] > span")).toBe("#287a36");
    // « Réplique à 10 % : » garde la couleur du texte du jeu
    expect(couleur("[data-palier='10']")).not.toMatch(/#b00020|#287a36/);
  });

  test("paliers : bouclier et loge du formulaire, tout atteint avec la réplique à 10 % ; dôme sous 1,5 fois", async () => {
    // Bouclier 5 + loge 2 : 1 000 000 + 500 000 + 600 000 = 2 100 000 de vie réelle ;
    // 50 % est impossible, mais 10 % est obtenu : les trois sont atteints
    const p = ouvrir(
      resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
        [vous("3 000 010", "100 000"), ennemie("40 000", "2 500")],
      ]),
      niveaux({ bouclier: 5, destination: "Loge", loge: 2, dome: 9 }),
    );
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : Atteint",
      "Réplique à 30 % : Atteint",
      "Réplique à 50 % : Atteint",
    ]);
    // Bouclier 3 + dôme 1 : 1 450 000, sous 1,5 fois la vie hors bonus : paliers inchangés
    expect(
      await ouvrir(
        resultat(ATTAQUANT, "150 001 Jeunes Soldates", SN, [
          [vous("1 500 010", "100 000"), ennemie("200 000", "12 500")],
        ]),
        niveaux({ bouclier: 3, destination: "Dome", dome: 1, loge: 30 }),
      ).complets(),
    ).toEqual([
      // 1 499 991 et 499 991 : tronqués à trois chiffres, comme dans « Stats membres »
      "Réplique à 10 % : manque 1,49 M FdF (27 273 Tk)",
      "Réplique à 30 % : manque 499 k FdF (9 091 Tk)",
      "Réplique à 50 % : Atteint",
    ]);
  });

  test("paliers sans le bouclier ni le lieu (formulaire absent ou contraire au combat) : note", async () => {
    const NOTE = "Bouclier et lieu non lus : paliers comptés sans eux (il faut aussi le one-shot).";
    const combat = resultat(ATTAQUANT, "150 001 Jeunes Soldates", SN, [
      [vous("1 500 010", "100 000"), ennemie("200 000", "12 500")],
    ]);
    const sans = ouvrir(combat);
    expect((await sans.complets()).length).toBe(4);
    expect((await sans.complets())[3]).toBe(NOTE);
    // loge 22 et Bouclier 10 : 5 600 000 de vie, que 1 500 010 n'aurait pas tuée
    const contraire = ouvrir(combat, niveaux({ bouclier: 10, destination: "Loge", loge: 22 }));
    expect(await contraire.complets()).toEqual([
      "Réplique à 10 % : manque 1,49 M FdF (27 273 Tk)",
      "Réplique à 30 % : manque 499 k FdF (9 091 Tk)",
      "Réplique à 50 % : Atteint",
      NOTE,
    ]);
    expect(contraire.lignes[0]).toBe("Réplique du défenseur : 50 %");
    // défense pas toute tuée au-delà de 1,5 fois sa vie hors bonus, vie avec bonus
    // inconnue : ce qui manque pour 50 % dépend d'elle
    const bouclier = ouvrir(
      resultat(ATTAQUANT, "160 000 Jeunes Soldates", SN, [
        [vous("1 600 000", "99 000"), ennemie("400 000", "25 000")],
        [vous("1 600 000", "1 000"), ennemie("4 000", "250")],
      ]),
    );
    expect(await bouclier.complets()).toEqual([
      "Réplique à 10 % : manque 1,4 M FdF (25 455 Tk)",
      "Réplique à 30 % : manque 400 k FdF (7 273 Tk)",
      "Réplique à 50 % : manque ? FdF",
      NOTE,
    ]);
  });

  test("paliers sans one-shot : la vie avec bonus relève le minimum, les paliers qu'elle dépasse sont impossibles", async () => {
    // loge 22 : 4 600 000 de vie ; 3 000 010 ne tue pas toute la défense
    const p = ouvrir(
      resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
        [vous("3 000 010", "65 218"), ennemie("400 000", "25 000")],
        [vous("2 250 000", "34 782"), ennemie("400 000", "25 000")],
      ]),
      niveaux({ destination: "Loge", loge: 22 }),
    );
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : manque 1,59 M FdF (29 091 Tk)",
      "Réplique à 30 % : Impossible",
      "Réplique à 50 % : Impossible",
    ]);
    expect(
      p.lire(`$(".o_simuReplique [data-etat='impossible']").attr("title").replace(/\u00a0/g, " ")`),
    ).toBe(
      "Tuer toute la défense demande 4 600 000 de FdF et donne déjà une réplique plus basse (bonus de vie de la défense).",
    );
    expect(p.lignes[0]).toBe("Réplique du défenseur, à chaque tour : 100 %");
  });

  test("Bouclier 5 + loge 3 (+125 % de vie) : réplique à 50 % impossible, 30 % au mieux", async () => {
    // 1 000 000 × 2,25 = 2 250 000 de vie : tuer toute la défense dépasse déjà 2 fois sa vie hors bonus
    const p = ouvrir(
      resultat(ATTAQUANT, "180 000 Jeunes Soldates", SN, [
        [vous("1 800 000", "80 000"), ennemie("400 000", "25 000")],
        [vous("1 800 000", "20 000"), ennemie("80 000", "5 000")],
      ]),
      niveaux({ bouclier: 5, destination: "Loge", loge: 3 }),
    );
    expect(await p.complets()).toEqual([
      "Réplique à 10 % : manque 1,2 M FdF (21 819 Tk)",
      "Réplique à 30 % : manque 450 k FdF (8 182 Tk)",
      "Réplique à 50 % : Impossible",
    ]);
    expect(p.lignes).toEqual([
      "Réplique du défenseur, à chaque tour : 100 %",
      "Pas de one-shot : 80 000 unités tuées sur 100 000.",
    ]);
  });

  test("rien sans résultat (page ouverte sans simulation), ni sans troupes en défense", () => {
    const vide = ouvrir(
      `<div id="centre"><form><table></table></form><div class="Bas"></div></div>`,
    );
    expect([vide.ajoutee, vide.nombre]).toEqual([false, 0]);
    const sansDefense = ouvrir(
      `<div id="centre"><h2>${ATTAQUANT}</h2>Troupes en attaque : 10 Jeunes Soldates. <br><br><strong>Vous avez gagné cette bataille !</strong><br><div class="Bas"></div></div>`,
    );
    expect([sansDefense.ajoutee, sansDefense.nombre]).toEqual([false, 0]);
  });

  test("aucune requête sauf la page Reine (Combat.unitesDebloquees), aucun minuteur (règles s5) ; routée sur simulateur.php", () => {
    const code = readFileSync(
      join(import.meta.dir, "..", "public", "js", "page", "Simulateur.js"),
      "utf8",
    );
    expect(code).not.toMatch(/\$\.(ajax|get|post)\b|fetch\(|XMLHttpRequest|setTimeout|setInterval/);
    const combat = readFileSync(
      join(import.meta.dir, "..", "public", "js", "class", "Combat.js"),
      "utf8",
    );
    expect(combat).not.toMatch(
      /\$\.(ajax|get|post)\b|fetch\(|XMLHttpRequest|setTimeout|setInterval/,
    );
    expect(combat.match(/Utils\.pageReine\(\)/g)?.length).toBe(1);
    const content = readFileSync(join(import.meta.dir, "..", "public", "js", "content.js"), "utf8");
    expect(content).toMatch(/case uri == "\/simulateur\.php":\s*PageSimulateur\.executer\(\);/);
  });
});
