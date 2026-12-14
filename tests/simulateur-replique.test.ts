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
  `L'attaque tue toute la défense au 1er tour${signe == ">" ? " et ses dégâts (bonus d'armes compris) dépassent" : ", mais ses dégâts (bonus d'armes compris) ne dépassent pas"} ` +
  `${seuil} fois la vie de la défense hors bonus (sans bouclier, dôme ni loge) : ${attaque} ${signe} ${limite}.`;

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

function ouvrir(html: string, formulaire = "") {
  const page = creerPage(
    [
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
      "js/class/Armee.js",
      // constantes des unités ; l'encart « Connexion » empêche le démarrage
      "js/content.js",
      "js/class/ExportRapports.js",
      "js/class/Combat.js",
      "js/page/Simulateur.js",
    ],
    `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
     document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div>" + ${JSON.stringify(formulaire + html)};`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);
  lire(`localStorage.removeItem("fzzz_journal"); Journal.installer()`);
  const ajoutee = lire<boolean>(`PageSimulateur.executer()`);
  return {
    lire,
    ajoutee,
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
      "L'attaque ne tue pas toute la défense au 1er tour (99 000 sur 100 000) : pas de réduction.",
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
      "Lue dans les dégâts rendus au 1er tour (120 000 pour 400 000 points de défense). La règle donnait 50 % : écart noté dans le journal de débug.",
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

  test("paliers de FdF avant la réplique : FdF manquante et équivalent en Tanks avec les Armes de l'attaquant", () => {
    // essai du mainteneur : 100 000 Jeunes Soldates, Armes 0, au terrain
    const p = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", SN, [
        [vous("1 000 000", "100 000"), ennemie("400 000", "25 000")],
      ]),
      niveaux(),
    );
    // nombres insécables (pas de retour à la ligne au milieu d'un nombre sur téléphone)
    expect(
      p.lire(`$(".o_simuReplique > div[data-palier] strong, .o_simuReplique").text()`),
    ).not.toMatch(/\d \d/);
    expect(
      p.lire(`$(".o_simuReplique > div").get().map((d) => d.textContent.replace(/\u00a0/g, " "))`),
    ).toEqual([
      // 2 000 001 / 55 = 36 363,65 : 36 364 Tanks
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 2 000 001 de FdF, soit 36 364 Tanks avec Armes 0)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 1 000 001 de FdF, soit 18 182 Tanks avec Armes 0)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (il manque 500 001 de FdF, soit 9 091 Tanks avec Armes 0)",
      "Réplique du défenseur : 100 %",
      tuee("1 000 000", "1,5", "≤", "1 500 000"),
    ]);
    // Armes 1 lu dans le rapport (+ 150 001 sur 1 500 000) : un Tank apporte 60,5
    expect(
      ouvrir(
        resultat(ATTAQUANT, "150 000 Jeunes Soldates", SN, [
          [vous("1 500 000", "100 000", "150 001"), ennemie("200 000", "12 500")],
        ]),
        niveaux({ armes: 1 }),
      ).paliers,
    ).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 1 350 000 de FdF, soit 22 315 Tanks avec Armes 1)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 350 000 de FdF, soit 5 786 Tanks avec Armes 1)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (atteint)",
    ]);
  });

  test("paliers : 1 Tank au singulier, palier atteint et palier dépassé", () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "299 999 Jeunes Soldates", SN, [
        [vous("2 999 990", "100 000"), ennemie("120 000", "7 500")],
      ]),
      niveaux(),
    );
    expect(p.paliers).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 11 de FdF, soit 1 Tank avec Armes 0)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (atteint)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (dépassé)",
    ]);
  });

  test("paliers : bouclier et loge du formulaire, 50 % impossible au-delà de +100 % de vie", () => {
    // Bouclier 5 + loge 2 : 1 000 000 + 500 000 + 600 000 = 2 100 000 de vie réelle
    const p = ouvrir(
      resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
        [vous("3 000 010", "100 000"), ennemie("40 000", "2 500")],
      ]),
      niveaux({ bouclier: 5, destination: "Loge", loge: 2, dome: 9 }),
    );
    expect(p.paliers).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (atteint)",
      "Réplique à 30 % : FdF de 2 100 000 à 3 000 000 (dépassé)",
      "Réplique à 50 % : impossible (tuer toute la défense demande 2 100 000 de FdF, plus que 2 000 000)",
    ]);
    // Bouclier 3 + dôme 1 : 1 450 000, sous 1,5 fois la vie hors bonus : paliers inchangés
    expect(
      ouvrir(
        resultat(ATTAQUANT, "150 001 Jeunes Soldates", SN, [
          [vous("1 500 010", "100 000"), ennemie("200 000", "12 500")],
        ]),
        niveaux({ bouclier: 3, destination: "Dome", dome: 1, loge: 30 }),
      ).paliers,
    ).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 1 499 991 de FdF, soit 27 273 Tanks avec Armes 0)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 499 991 de FdF, soit 9 091 Tanks avec Armes 0)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (atteint)",
    ]);
  });

  test("paliers sans le bouclier ni le lieu (formulaire absent ou contraire au combat) : note", () => {
    const NOTE =
      "Bouclier et lieu de la défense non lus : paliers comptés sans eux, l'attaque doit aussi tuer toute la défense au 1er tour.";
    const combat = resultat(ATTAQUANT, "150 001 Jeunes Soldates", SN, [
      [vous("1 500 010", "100 000"), ennemie("200 000", "12 500")],
    ]);
    const sans = ouvrir(combat);
    expect(sans.paliers.length).toBe(4);
    expect(sans.paliers[3]).toBe(NOTE);
    // loge 22 et Bouclier 10 : 5 600 000 de vie, que 1 500 010 n'aurait pas tuée
    const contraire = ouvrir(combat, niveaux({ bouclier: 10, destination: "Loge", loge: 22 }));
    expect(contraire.paliers).toEqual([
      "Réplique à 10 % : FdF à partir de 3 000 001 (il manque 1 499 991 de FdF, soit 27 273 Tanks avec Armes 0)",
      "Réplique à 30 % : FdF de 2 000 001 à 3 000 000 (il manque 499 991 de FdF, soit 9 091 Tanks avec Armes 0)",
      "Réplique à 50 % : FdF de 1 500 001 à 2 000 000 (atteint)",
      NOTE,
    ]);
    expect(contraire.lignes[0]).toBe("Réplique du défenseur : 50 %");
  });

  test("paliers sans one-shot : la vie avec bonus relève le minimum de chaque palier", () => {
    // loge 22 : 4 600 000 de vie ; 3 000 010 ne tue pas toute la défense
    const p = ouvrir(
      resultat(ATTAQUANT, "300 001 Jeunes Soldates", SN, [
        [vous("3 000 010", "65 218"), ennemie("400 000", "25 000")],
        [vous("2 250 000", "34 782"), ennemie("400 000", "25 000")],
      ]),
      niveaux({ destination: "Loge", loge: 22 }),
    );
    expect(p.paliers).toEqual([
      "Réplique à 10 % : FdF à partir de 4 600 000 (il manque 1 599 990 de FdF, soit 29 091 Tanks avec Armes 0)",
      "Réplique à 30 % : impossible (tuer toute la défense demande 4 600 000 de FdF, plus que 3 000 000)",
      "Réplique à 50 % : impossible (tuer toute la défense demande 4 600 000 de FdF, plus que 2 000 000)",
    ]);
    expect(p.lignes[0]).toBe("Réplique du défenseur, à chaque tour : 100 %");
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

  test("aucune requête, aucun minuteur (règles s5) ; routée sur simulateur.php hors page laissée au jeu", () => {
    const code = readFileSync(
      join(import.meta.dir, "..", "public", "js", "page", "Simulateur.js"),
      "utf8",
    );
    expect(code).not.toMatch(/\$\.(ajax|get|post)\b|fetch\(|XMLHttpRequest|setTimeout|setInterval/);
    const content = readFileSync(join(import.meta.dir, "..", "public", "js", "content.js"), "utf8");
    expect(content).toMatch(/case uri == "\/simulateur\.php":\s*PageSimulateur\.executer\(\);/);
  });
});
