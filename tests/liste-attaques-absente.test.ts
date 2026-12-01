import { describe, expect, test, beforeEach } from "bun:test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Page sans la liste des attaques en cours du jeu (signalé par un joueur le
 * 01/12/2026) : clic « Attaquer » sur un membre sorti de portée, le jeu
 * affiche « Cette fourmilière n'est pas à votre portée » à la place du
 * formulaire et de la liste. L'extension y lisait « aucune attaque » et
 * retirait du forum tous les floods partagés (« 4 floods annulés retirés »),
 * avec les captures et les troupes parties. Une attaque absente d'une page
 * sans liste n'est pas une attaque annulée. Joueurs inventés.
 */
const page = creerPage(
  ["js/class/Utils.js", "js/class/TroupesDehors.js", "js/class/AttaqueLancee.js"],
  `var heure = Date.now();
   var Horloge = { serveur: () => moment(heure), serveurA: () => moment(heure), maintenant: () => heure };
   var monProfil = { pseudo: "Moi" };
   var Armee = class { constructor() { this.unite = []; } };
   var RETIRES = [], PUBLIES = {}, NOTES = [];
   var PartageChasses = {
     floodsPartages: () => ({ ...PUBLIES }),
     partagerFloods: () => Promise.resolve(),
     retirerFloods(ids) { RETIRES.push(...ids); return Promise.resolve(); },
   };`,
  "https://s5.fourmizzz.fr/ennemie.php?Attaquer=12&lieu=1",
);
const lire = <T = any>(e: string) => page.lire<T>(e);

// ligne de la liste du jeu (même forme que tests/retour-attaques.test.ts)
const ligne = (id: number) =>
  `- Vous allez attaquer <span class="gras"><a href="Membre.php?Pseudo=Cible${id}">Cible${id}</a></span> (Terrain de chasse) dans <span class="gras" id="attaque_${id}">x</span><script language="JavaScript">reste(${3600 + id}, "attaque_${id}");</script> - <a href="/ennemie.php?annuler=${id}">Annuler</a><br />`;
const AVERTISSEMENT =
  "<div id='centre'><p>Cette fourmilière n'est pas à votre portée : vous ne pouvez attaquer que des joueurs dont le terrain de chasse est compris entre la moitié et le triple du vôtre.</p><p><a href='ennemie.php'>Retour à la liste des ennemies</a></p></div>";
const ATTAQUE = (...ids: number[]) =>
  `<div id='centre'><form><table id='tabChoixArmee'></table></form><h3>Attaque(s) en cours</h3>${ids.map(ligne).join("")}</div>`;
const GARNISON =
  "<table class='simulateur'><tr><td colspan=10><h3> Troupes en Garnison </h3></td></tr></table>";
const ARMEE = (...ids: number[]) =>
  `<div id='centre'>${GARNISON}${ids.length ? `<h3>Attaque(s) en cours</h3>${ids.map(ligne).join("")}` : ""}</div>`;
const CONNEXION = "<form action='index.php'><input name='pseudo'/><input type='password'/></form>";

/** Trois floods lancés d'ici, liés à leur ligne, partagés, leurs troupes dehors. */
beforeEach(() =>
  lire(`(() => {
    localStorage.clear();
    sessionStorage.clear();
    RETIRES = [];
    NOTES = [];
    Journal.info = (source, message) => NOTES.push(message);
    PUBLIES = { 7: 1, 8: 1, 9: 1 };
    let arrivee = heure + 3600000;
    AttaqueLancee.sauvegarder([7, 8, 9].map((id) => ({
      id, cible: "Cible" + id, lieu: "Terrain de Chasse", unite: { "Jeune Soldate Naine": 100 },
      lancee: heure - 600000, arrivee, terrainDepart: 100000, terrainCible: 80000,
    })));
    TroupesDehors.sauvegarder([7, 8, 9].map((id) => ({ type: "attaque", id, unite: [100], lancee: heure - 600000, retour: arrivee })));
  })()`),
);
const etat = () =>
  lire<{ retires: number[]; captures: number[]; dehors: number[]; notes: string[] }>(`({
    retires: RETIRES.slice(),
    captures: AttaqueLancee.charger().map((a) => a.id),
    dehors: TroupesDehors.charger().map((t) => t.id),
    notes: NOTES.slice(),
  })`);
const ouvrir = (html: string) =>
  lire(
    `(() => { document.body.innerHTML = ${JSON.stringify(html)}; AttaqueLancee.afficherTableaux(false); })()`,
  );

describe("page d'attaque sans la liste du jeu", () => {
  test("avertissement « pas à votre portée » : rien n'est retiré, ni du forum, ni des captures, ni des troupes parties", () => {
    ouvrir(AVERTISSEMENT);
    expect(etat()).toEqual({
      retires: [],
      captures: [7, 8, 9],
      dehors: [7, 8, 9],
      notes: ["liste des attaques absente de la page : 3 flood(s) partagé(s) gardé(s)"],
    });
  });

  test("puis une vraie page avec la liste : le flood annulé entre-temps est retiré, les autres restent", () => {
    ouvrir(AVERTISSEMENT);
    ouvrir(ATTAQUE(7, 9));
    expect(etat()).toEqual({
      retires: [8],
      captures: [7, 9],
      dehors: [7, 9],
      notes: ["liste des attaques absente de la page : 3 flood(s) partagé(s) gardé(s)"],
    });
  });

  test("deux floods sur la même cible : le second garde son TdC de départ (pas de prise « rendue »)", () => {
    lire(`(() => {
      let arrivee = heure + 3600000;
      AttaqueLancee.sauvegarder([
        { id: 7, cible: "Cible7", lieu: "Terrain de Chasse", unite: { "Jeune Soldate Naine": 20000 }, lancee: heure - 600000, arrivee, terrainDepart: 100000, terrainCible: 80000 },
        { id: 8, cible: "Cible7", lieu: "Terrain de Chasse", unite: { "Jeune Soldate Naine": 16000 }, lancee: heure - 500000, arrivee: arrivee + 60000, terrainDepart: 80000, terrainCible: 64000 },
      ]);
    })()`);
    ouvrir(AVERTISSEMENT);
    expect(
      lire(`AttaqueLancee.charger().map((a) => [a.id, a.terrainDepart, a.terrainCible])`),
    ).toEqual([
      [7, 100000, 80000],
      [8, 80000, 64000],
    ]);
  });

  test("page de connexion (session expirée) : rien n'est retiré", () => {
    ouvrir(CONNEXION);
    expect(etat().retires).toEqual([]);
    expect(etat().captures).toEqual([7, 8, 9]);
  });

  test("aucun flood partagé absent : pas de note", () => {
    lire(`PUBLIES = {}`);
    ouvrir(AVERTISSEMENT);
    expect(etat().notes).toEqual([]);
  });
});

describe("pages qui montrent la liste : comportement inchangé", () => {
  test("page d'attaque avec la liste : les floods absents (annulés) sont retirés", () => {
    ouvrir(ATTAQUE(9));
    expect(etat()).toEqual({ retires: [7, 8], captures: [9], dehors: [9], notes: [] });
  });

  test("page Armée sans aucune attaque : la liste vide est fiable, tout est retiré", () => {
    ouvrir(ARMEE());
    expect(etat()).toEqual({ retires: [7, 8, 9], captures: [], dehors: [], notes: [] });
  });

  test("flood partagé depuis un autre appareil (sans capture) puis annulé : retiré aussi", () => {
    lire(`PUBLIES = { 7: 1, 8: 1, 9: 1, 20: 1 }`);
    ouvrir(ATTAQUE(7, 8, 9));
    expect(etat().retires).toEqual([20]);
  });
});

describe("listeComplete", () => {
  const complete = (html: string) =>
    lire<boolean>(
      `(() => { let $p = Utils.parseHtml(${JSON.stringify(html)}); return AttaqueLancee.listeComplete($p, AttaqueLancee.extraireLignes($p)); })()`,
    );
  test("une ligne d'attaque suffit", () => expect(complete(ATTAQUE(7))).toBe(true));
  test("un renfort seul aussi (la liste est là)", () =>
    expect(
      complete(
        `<h3>Attaque(s) en cours</h3>- Des renforts arrivent dans <span class="gras" id="attaque_5">x</span><script>reste(600, "attaque_5");</script><br />`,
      ),
    ).toBe(true));
  test("page Armée vide : sa garnison le dit", () => expect(complete(ARMEE())).toBe(true));
  test("avertissement du jeu, formulaire seul, page de connexion : non", () => {
    expect(complete(AVERTISSEMENT)).toBe(false);
    expect(complete(ATTAQUE())).toBe(false);
    expect(complete(CONNEXION)).toBe(false);
  });
  test("page Armée dont le jeu a changé l'écriture des lignes (compte à rebours illisible) : non", () =>
    expect(
      complete(
        `${GARNISON}<h3>Attaque(s) en cours</h3>- Vous allez attaquer <span class="gras"><a href="Membre.php?Pseudo=Cible7">Cible7</a></span> dans <span class="gras" id="attaque_7">1h</span><br />`,
      ),
    ).toBe(false));
  test("« Troupes en Garnison » ailleurs qu'en titre (texte d'un message) : non", () =>
    expect(complete("<p>Troupes en Garnison</p>")).toBe(false));
});

describe("chaque synchronisation dit si la liste est là", () => {
  // une page qui retire des partages doit l'avoir vérifié : un appel sans ce
  // second argument retirerait tout sur une page sans liste
  test("tout appel d'AttaqueLancee.synchroniser passe listeComplete", () => {
    const racine = join(import.meta.dir, "..", "public", "js");
    const fichiers: string[] = [];
    const parcourir = (d: string) =>
      readdirSync(d).forEach((n) => {
        const f = join(d, n);
        if (statSync(f).isDirectory()) {
          if (n != "lib") parcourir(f);
        } else if (f.endsWith(".js")) fichiers.push(f);
      });
    parcourir(racine);
    const fautifs: string[] = [];
    let appels = 0;
    for (const f of fichiers) {
      const texte = readFileSync(f, "utf8");
      for (const m of texte.matchAll(/AttaqueLancee\.synchroniser\(/g)) {
        appels++;
        const suite = texte.slice(m.index!, m.index! + 200);
        if (!/listeComplete\(/.test(suite))
          fautifs.push(`${f.slice(racine.length)} : ${suite.slice(0, 80)}`);
      }
    }
    expect(appels).toBeGreaterThanOrEqual(2);
    expect(fautifs).toEqual([]);
  });
});
