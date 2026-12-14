import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Simulateur de combat du jeu (simulateur.php) : la réplique du défenseur
 * (100, 30 ou 10 % de la défense de ses troupes) lue dans le résultat que le
 * serveur affiche, posée après sa conclusion. Résultats inventés, au balisage
 * de la page du jeu enregistrée le 14/12/2026 (titre, texte, <br>, <strong>,
 * puis le bloc « Bas »).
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

const vous = (base: string, tues: string) =>
  `Vous infligez <strong>${base} (+ 0)</strong> dégâts et tuez <strong>${tues}</strong> ennemies.`;
const ennemie = (base: string, tues: string) =>
  `L’ennemie inflige <strong>${base} (+ 0)</strong> dégâts à vos fourmis et en tue <strong>${tues}</strong>.`;
const ATTAQUANT = "Message que recevrait l'attaquant:";

function ouvrir(html: string) {
  const page = creerPage(
    [
      "js/class/Utils.js",
      "js/class/Parametre.js",
      "js/class/Joueur.js",
      "js/class/Armee.js",
      // constantes des unités ; l'encart « Connexion » empêche le démarrage
      "js/content.js",
      "js/class/ExportRapports.js",
      "js/page/Simulateur.js",
    ],
    `var chrome = { runtime: { getManifest: () => ({ version: "0" }), getURL: (p) => p } };
     document.body.innerHTML = "<div class='boite_connexion_titre'>Connexion</div>" + ${JSON.stringify(html)};`,
  );
  const lire = <T = any>(e: string) => page.lire<T>(e);
  const ajoutee = lire<boolean>(`PageSimulateur.executer()`);
  return {
    lire,
    ajoutee,
    ligne: lire<string>(`$(".o_simuReplique").text()`),
    nombre: lire<number>(`$(".o_simuReplique").length`),
    // texte de la page autour de la ligne, sauts de ligne compris
    autour: lire<string>(
      `(() => { let d = $(".o_simuReplique")[0]; if (!d) return ""; let av = d.previousSibling, ap = d.nextSibling;
        let t = (n) => n ? (n.nodeName == "BR" ? "<br>" : n.textContent) : "";
        return t(av.previousSibling) + "|" + t(av) + "|[ligne]|" + t(ap) + "|" + t(ap.nextSibling); })()`,
    ),
  };
}

describe("réplique du défenseur sous le résultat du simulateur", () => {
  test("100 % : la page du 14/12/2026 (100 000 Jeunes Soldates contre 100 000 Soldates Naines toutes tuées)", () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", "100 000 Soldates Naines", [
        [vous("1 000 000", "100 000"), ennemie("400 000", "25 000")],
      ]),
    );
    expect(p.ajoutee).toBe(true);
    expect(p.ligne).toBe(
      "Réplique du défenseur : 100 % (400 000 dégâts de base pour 400 000 points de défense)",
    );
    // après la conclusion et son saut de ligne, avant la ligne vide et l'expérience
    expect(p.autour).toBe(
      "Vous avez gagné cette bataille !|<br>|[ligne]|<br>|Les unités survivantes ont appris de cette bataille :",
    );
  });

  test("10 % : armée du défenseur tuée au premier tour", () => {
    const p = ouvrir(
      resultat(ATTAQUANT, "100 000 Jeunes Soldates", "50 000 Soldates Naines", [
        [vous("1 000 000", "50 000"), ennemie("20 000", "1 250")],
      ]),
    );
    expect(p.ligne).toBe(
      "Réplique du défenseur : 10 % (20 000 dégâts de base pour 200 000 points de défense)",
    );
  });

  test("30 %, combat en plusieurs tours : mesurée au premier, unités d'élite et plusieurs unités lues", () => {
    // défense : 10 000 × 6 (Naine d’Élite) + 20 000 × 2 (JSN) + 1 000 × 23 (Soldate d’Élite) = 123 000
    const p = ouvrir(
      resultat(
        ATTAQUANT,
        "1 000 Jeunes Soldates",
        "20 000 Jeunes Soldates Naines, 10 000 Naines d’Élite, 1 000 Soldates d’Élite",
        [
          [vous("10 000", "1 250"), ennemie("36 900", "2 306")],
          [vous("10 000", "1 250"), ennemie("36 150", "2 260")],
        ],
      ),
    );
    expect(p.ligne).toBe(
      "Réplique du défenseur au 1er tour : 30 % (36 900 dégâts de base pour 123 000 points de défense)",
    );
  });

  test("message du défenseur : l'attaquant frappe le premier, « Vous infligez » est la réplique", () => {
    const p = ouvrir(
      resultat(
        "Message que recevrait le défenseur:",
        "100 000 Jeunes Soldates",
        "50 000 Soldates Naines",
        [[ennemie("1 000 000", "50 000"), vous("20 000", "1 250")]],
        "Vous avez perdu cette bataille !",
      ),
    );
    expect(p.ligne).toBe(
      "Réplique du défenseur : 10 % (20 000 dégâts de base pour 200 000 points de défense)",
    );
  });

  test("arrondi du jeu toléré ; des dégâts qui ne collent à aucune réplique sont donnés tels quels", () => {
    // 3 Soldates Naines : 12 de défense, 30 % = 3,6 → 4
    expect(
      ouvrir(
        resultat(ATTAQUANT, "10 Jeunes Soldates", "3 Soldates Naines", [
          [vous("100", "3"), ennemie("4", "0")],
        ]),
      ).ligne,
    ).toBe("Réplique du défenseur : 30 % (4 dégâts de base pour 12 points de défense)");
    expect(
      ouvrir(
        resultat(ATTAQUANT, "100 000 Jeunes Soldates", "100 000 Soldates Naines", [
          [vous("1 000 000", "100 000"), ennemie("190 000", "11 875")],
        ]),
      ).ligne,
    ).toBe(
      "Réplique du défenseur : ≈ 48 % (190 000 dégâts de base pour 400 000 points de défense : ni 100, ni 30, ni 10 %)",
    );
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
