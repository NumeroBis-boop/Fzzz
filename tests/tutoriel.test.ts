import { beforeEach, describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Tutoriel (demande du mainteneur, 05/12/2026) : parcours des bases et par rôle.
 * Il montre seulement : aucune requête, aucun clic sur le jeu ; une étape d'une
 * autre page s'ouvre au clic du joueur. happy-dom n'a pas de mise en page : les
 * emprises et la visibilité sont simulées.
 */
const PUBLIC = join(import.meta.dir, "..", "public");
const page = creerPage(
  ["js/class/Utils.js", "js/class/Tutoriel.js"],
  `var TOAST_INFO = { icon: "info" }, toasts = [], requetes = 0, ouvertes = [], prefs = [];
   var monProfil = { pseudo: "Alpha", parametre: { role: { valeur: 0 } } };
   var BoiteParametre = { ouvrirOnglet: (id) => prefs.push(id) };`,
  "https://s5.fourmizzz.fr/Reine.php",
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const simuler = () =>
  lire(`$.toast = (o) => toasts.push(o);
  $.ajax = () => { requetes++; return $.Deferred().promise(); };
  $.expr.pseudos.visible = () => true;
  Tutoriel._ouvrirPage = (p) => ouvertes.push(p.adresse);`);
const etapes = (id: string) => lire<any[]>(`TUTORIELS[${JSON.stringify(id)}].etapes`);
const titre = () => lire<string>(`$("#o_tutoBulle .o_tutoTitre").text()`);
const bouton = (c: string) => lire(`$("#o_tutoBulle ${c}").trigger("click")`);

beforeEach(() => {
  simuler();
  lire(`localStorage.clear(); toasts = []; requetes = 0; ouvertes = []; prefs = [];
    Tutoriel.fermer(); document.body.innerHTML = "";
    monProfil = { pseudo: "Alpha", parametre: { role: { valeur: 0 } } };
    document.documentElement.classList.remove("o_origineGenerale");`);
});

describe("proposition", () => {
  test("une fois par joueur, avec le parcours de son rôle", () => {
    lire(`monProfil.parametre.role.valeur = 2; Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
    expect(lire(`toasts[0].hideAfter`)).toBe(false);
    expect(lire(`toasts[0].text`)).toContain("data-parcours='grenier'");
    lire(`Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
    // un autre joueur du même navigateur la voit aussi
    lire(`monProfil.pseudo = "Bravo"; Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(2);
  });

  test("pas sur la page des nouveautés, ni sur les pages Armée et d'attaque", () => {
    lire(`Tutoriel.lancer({ nouveautes: true })`);
    expect(lire(`toasts.length`)).toBe(0);
    expect(lire(`Tutoriel.etat().propose`)).toBe(false);
    const armee = creerPage(
      ["js/class/Utils.js", "js/class/Tutoriel.js"],
      `var TOAST_INFO = {}, toasts = []; var monProfil = { pseudo: "Alpha", parametre: {} };`,
      "https://s5.fourmizzz.fr/Armee.php",
    );
    armee.lire(`$.toast = (o) => toasts.push(o); Tutoriel.lancer()`);
    expect(armee.lire(`toasts.length`)).toBe(0);
  });

  test("page décochée dans Préférences → Pages : ni proposition ni bulle", () => {
    lire(`document.documentElement.classList.add("o_originePage"); Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(0);
    lire(`document.documentElement.classList.remove("o_originePage"); Tutoriel.demarrer("base");
      Tutoriel.fermer(); document.documentElement.classList.add("o_originePage"); Tutoriel.lancer()`);
    expect(lire(`$("#o_tutoBulle").length`)).toBe(0);
    lire(`document.documentElement.classList.remove("o_originePage"); Tutoriel.lancer()`);
    expect(titre()).toBe(etapes("base")[0].titre);
  });

  test("« Plus tard » ferme la notification ; « Commencer » lance les bases", () => {
    lire(`document.body.innerHTML = "<div class='jq-toast-single'><span class='close-jq-toast-single'></span>" +
      "<button class='o_tutoDemarrer' data-parcours='base'></button><button class='o_tutoPlusTard'></button></div>";
      window.fermee = 0; $(".close-jq-toast-single").on("click", () => fermee++); Tutoriel.brancher()`);
    lire(`$(".o_tutoPlusTard").trigger("click")`);
    expect(lire(`fermee`)).toBe(1);
    expect(lire(`Tutoriel.etat().parcours`)).toBeNull();
    lire(`$(".o_tutoDemarrer").trigger("click")`);
    expect(lire(`fermee`)).toBe(2);
    expect(lire(`Tutoriel.etat().parcours`)).toBe("base");
    expect(titre()).toBe(etapes("base")[0].titre);
  });
});

describe("parcours", () => {
  test("Suivant, Précédent, Quitter ; l'étape reprend à la page suivante", () => {
    lire(`Tutoriel.demarrer("base")`);
    expect(lire(`$("#o_tutoBulle .o_tutoPrecedent").prop("disabled")`)).toBe(true);
    bouton(".o_tutoSuivant");
    expect(titre()).toBe(etapes("base")[1].titre);
    expect(lire(`Tutoriel.etat().etape`)).toBe(1);
    // nouvelle page : le parcours reprend où il en était
    lire(`Tutoriel.fermer(); Tutoriel.lancer()`);
    expect(titre()).toBe(etapes("base")[1].titre);
    bouton(".o_tutoPrecedent");
    expect(titre()).toBe(etapes("base")[0].titre);
    bouton(".o_tutoQuitter");
    expect(lire(`$("#o_tutoBulle, #o_tutoCadre").length`)).toBe(0);
    expect(lire(`Tutoriel.etat()`)).toEqual({
      propose: true,
      termines: [],
      parcours: null,
      etape: 0,
    });
    expect(lire(`toasts.length`)).toBe(1);
  });

  test("élément affiché : encadré ; onglet des Préférences ouvert pour son étape", () => {
    // emprise posée sur l'élément : les classes de happy-dom sont partagées entre fenêtres
    lire(`document.body.innerHTML = "<div class='o_sectionParam'><select id='role'></select></div>";
      $(".o_sectionParam")[0].getBoundingClientRect = () =>
        ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
      Tutoriel.demarrer("base"); Tutoriel.aller(${etapes("base").findIndex((e) => e.cible == "#role")}, 1)`);
    expect(lire(`prefs`)).toEqual(["General"]);
    expect(lire(`$("#o_tutoCadre").css("display")`)).toBe("block");
    expect(lire(`Tutoriel._cible.className`)).toBe("o_sectionParam");
  });

  test("dernière étape : Terminer, parcours marqué fini, boutons des autres parcours", () => {
    const n = etapes("base").length;
    lire(`Tutoriel.demarrer("base"); Tutoriel.aller(${n - 1}, 1)`);
    expect(lire(`$("#o_tutoBulle .o_tutoSuivant").text()`)).toBe("Terminer");
    expect(
      lire(
        `$("#o_tutoBulle .o_tutoAutres .o_tutoDemarrer").map((i, b) => $(b).data("parcours")).get()`,
      ),
    ).toEqual(["grenier", "passeur", "chasseur"]);
    bouton(".o_tutoSuivant");
    expect(lire(`Tutoriel.etat().termines`)).toEqual(["base"]);
    expect(lire(`Tutoriel.boutons()`)).toContain("Les bases ✓");
  });

  test("autre parcours lancé depuis la dernière étape : le parcours en cours est fini", () => {
    lire(`Tutoriel.demarrer("base"); Tutoriel.aller(${etapes("base").length - 2}, 1)`);
    lire(
      `$("<button class='o_tutoDemarrer' data-parcours='chasseur'>").appendTo(document.body).trigger("click")`,
    );
    expect(lire(`Tutoriel.etat().termines`)).toEqual([]);
    lire(`Tutoriel.demarrer("base"); Tutoriel.aller(${etapes("base").length - 1}, 1)`);
    lire(
      `$("#o_tutoBulle .o_tutoAutres .o_tutoDemarrer[data-parcours='grenier']").trigger("click")`,
    );
    expect(lire(`Tutoriel.etat()`)).toMatchObject({ termines: ["base"], parcours: "grenier" });
  });

  test("élément vide (sans hauteur) : pas encadré ; conteneur aux enfants placés en absolu : leur emprise", () => {
    lire(`document.body.innerHTML = "<div id='vide'></div><div id='boite'><p></p><p></p></div>";
      const rect = (l, t, w, h) => () => ({ left: l, top: t, right: l + w, bottom: t + h, width: w, height: h });
      $("#vide")[0].getBoundingClientRect = rect(10, 100, 500, 0);
      $("#boite")[0].getBoundingClientRect = rect(10, 300, 200, 0);
      $("#boite p")[0].getBoundingClientRect = rect(10, 300, 200, 30);
      $("#boite p")[1].getBoundingClientRect = rect(20, 330, 150, 90);`);
    expect(lire(`Tutoriel.trouver({ cible: "#vide" })`)).toBeNull();
    expect(lire(`Tutoriel.trouver({ cible: ["#vide", "#boite"] }).id`)).toBe("boite");
    expect(lire(`Tutoriel.emprise($("#boite")[0])`)).toEqual({
      left: 10,
      top: 300,
      right: 210,
      bottom: 420,
      width: 200,
      height: 120,
    });
  });

  test("élément hors de l'écran (menu du jeu fermé sur téléphone) : note, puis encadré dès qu'il vient, défilé une fois", async () => {
    lire(`document.body.innerHTML = "<div id='o_boiteExtension'></div>";
      window.haut = -1000; window.defile = 0;
      const boite = $("#o_boiteExtension")[0];
      boite.getBoundingClientRect = () => ({ left: 10, top: haut, right: 210, bottom: haut + 100, width: 200, height: 100 });
      boite.scrollIntoView = () => defile++;
      Tutoriel._sondes = 1; Tutoriel.demarrer("base"); $("#o_tutoBulle .o_tutoSuivant").trigger("click")`);
    expect(titre()).toBe("La boîte Extension OUAF");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toContain("première icône");
    expect(lire(`Tutoriel._cible`)).toBeNull();
    // le joueur ouvre le menu : la boîte entre dans l'écran
    lire(`haut = 48`);
    await new Promise((r) => setTimeout(r, lire(`MS_SONDE_LENTE_TUTORIEL`) + 50));
    expect(lire(`Tutoriel._cible && Tutoriel._cible.id`)).toBe("o_boiteExtension");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").css("display")`)).toBe("none");
    expect(lire(`defile`)).toBe(1);
    lire(`Tutoriel._sondes = SONDES_CIBLE_TUTORIEL`);
  });

  test("étape d'une autre page : ouverte au clic, jamais d'elle-même", () => {
    lire(`Tutoriel.demarrer("grenier")`);
    expect(lire(`ouvertes`)).toEqual(["/commerce.php"]);
    // revenu sur une autre page en cours de parcours : la bulle propose d'y aller
    lire(`ouvertes = []; Tutoriel.lancer()`);
    expect(lire(`ouvertes`)).toEqual([]);
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("page Convois");
    lire(`$("#o_tutoBulle .o_tutoAller").trigger("click")`);
    expect(lire(`ouvertes`)).toEqual(["/commerce.php"]);
  });

  test("page décochée dans Préférences → Pages : ses étapes sont passées", () => {
    lire(`localStorage.setItem("fzzz_origine_Convois", "1")`);
    // page Convois décochée : le parcours Grenier va droit au conseil de l'étable (Construction)
    const grenier = etapes("grenier");
    const etable = grenier.findIndex((e) => e.page == "construction");
    expect(lire(`Tutoriel.etapePossible("grenier", 0, 1)`)).toBe(etable);
    lire(`localStorage.setItem("fzzz_origine_Laboratoire", "1")`);
    expect(lire(`Tutoriel.etapePossible("grenier", 0, 1)`)).toBe(-1);
    lire(`Tutoriel.demarrer("grenier")`);
    expect(lire(`ouvertes`)).toEqual([]);
    expect(lire(`Tutoriel.etat().parcours`)).toBeNull();
    lire(`localStorage.setItem("fzzz_origine_Attaque", "1")`);
    const passeur = etapes("passeur");
    expect(lire(`Tutoriel.etapePossible("passeur", 3, 1)`)).toBe(-1);
    expect(passeur[2].page).toBe("membres");
    expect(lire(`Tutoriel.etapePossible("passeur", 5, -1)`)).toBe(2);
  });

  test("« Toutes les pages » décochée : rien, sinon une notification", () => {
    lire(`document.documentElement.classList.add("o_origineGenerale"); Tutoriel.demarrer("base")`);
    expect(lire(`Tutoriel.etat().parcours`)).toBeNull();
    expect(lire(`toasts[0].text`)).toContain("Toutes les pages");
  });

  test("aucune requête au jeu pendant un parcours", () => {
    lire(`Tutoriel.lancer(); Tutoriel.demarrer("base")`);
    for (let i = 0; i < etapes("base").length; i++) bouton(".o_tutoSuivant");
    expect(lire(`requetes`)).toBe(0);
    expect(lire(`Tutoriel.etat().termines`)).toEqual(["base"]);
  });
});

describe("contenu des parcours", () => {
  const tutoriel = readFileSync(join(PUBLIC, "js/class/Tutoriel.js"), "utf8");
  const sources = ["js/class", "js/page", "js/boite"]
    .flatMap((d) => readdirSync(join(PUBLIC, d)).map((f) => join(d, f)))
    .concat(["js/content.js"])
    .filter((f) => f.endsWith(".js") && !f.endsWith("Tutoriel.js"))
    .map((f) => readFileSync(join(PUBLIC, f), "utf8"))
    .join("\n");
  const onglets = [
    ...readFileSync(join(PUBLIC, "js/boite/Parametres.js"), "utf8").matchAll(/\bid: "(\w+)"/g),
  ].map((m) => m[1]);
  const tous = lire<Record<string, { etapes: any[] }>>(`TUTORIELS`);
  const pages = lire<string[]>(`Object.keys(PAGES_TUTORIEL)`);
  // éléments du jeu lui-même (page Convois enregistrée)
  const DU_JEU = ["input[name='convoi']"];

  test("chaque élément visé existe dans le code de l'extension", () => {
    const manquants: string[] = [];
    for (const [id, p] of Object.entries(tous))
      for (const e of p.etapes)
        for (const s of [...[].concat(e.cible || []), ...(e.proche ? [e.proche] : [])]) {
          if (DU_JEU.includes(s) || ["tr", "td", "div", "label"].includes(s)) continue;
          for (const [, signe, nom] of s.matchAll(/([#.])([\w-]+)/g)) {
            const trouve =
              signe == "#" && nom.startsWith("o_tabsParametre")
                ? onglets.includes(nom.slice("o_tabsParametre".length))
                : new RegExp(
                    `(['"\` ]|\\$\\{this\\._p\\})${nom}['"\` ]|new Parametre\\(\\s*"${nom}"`,
                  ).test(sources);
            if (!trouve) manquants.push(`${id} : ${s}`);
          }
        }
    expect(manquants).toEqual([]);
  });

  test("pages, onglets des Préférences et parcours cités existent", () => {
    for (const p of Object.values(tous))
      for (const e of p.etapes) {
        if (e.page) expect(pages).toContain(e.page);
        if (e.prefs) expect(onglets).toContain(e.prefs);
        for (const autre of e.parcours || []) expect(Object.keys(tous)).toContain(autre);
      }
    expect(lire(`Object.values(PARCOURS_ROLE).sort()`)).toEqual(["chasseur", "grenier", "passeur"]);
  });

  test("le réglage conseillé du parcours Chasseur est celui que pose le lanceur", () => {
    const lanceur = readFileSync(join(PUBLIC, "js/class/LanceurChasse.js"), "utf8");
    const conseil = Number(/const PERTES_CONSEILLEES = (\d+);/.exec(lanceur)![1]);
    const textes = tous.chasseur!.etapes.map((e) => e.texte).join(" ");
    expect(textes).toContain(`vers ${conseil} %`);
    expect(textes).toContain(`<b>${conseil}</b>`);
  });

  test("exemple de synchro du parcours Passeur : calcul juste", () => {
    // arrivée 21h43 → rapport 21h44 ; 21h44 − 1 h 12 min 30 s = 20h31m30s
    const exemple = tous.passeur!.etapes.find((e) => e.texte.includes("o_tutoExemple"))!.texte;
    const rapport = 21 * 3600 + 44 * 60,
      trajet = 3600 + 12 * 60 + 30,
      lancement = rapport - trajet;
    const hms = (s: number) =>
      `${Math.floor(s / 3600)}h${String(Math.floor((s % 3600) / 60)).padStart(2, "0")}m${String(s % 60).padStart(2, "0")}s`;
    expect(exemple).toContain("21h43");
    expect(exemple).toContain("<b>21h44</b>");
    expect(exemple).toContain("1 h 12 min 30 s");
    expect(exemple).toContain(`<b>${hms(lancement)}</b>`);
  });

  test("ni requête, ni clic sur un élément du jeu", () => {
    expect(tutoriel).not.toMatch(/\$\.(ajax|get|post|getJSON)\(|fetch\(|XMLHttpRequest|\.submit\(/);
    const clics = [
      ...tutoriel.matchAll(
        /\$\(([^()]*(?:\([^()]*\))?[^()]*)\)(?:\.\w+\([^()]*\))*\.(?:trigger\("click"\)|click\(\))/g,
      ),
    ].map((m) => m[1]);
    // la croix des Préférences et celle de la notification : rien du jeu
    expect(clics.length).toBeGreaterThan(0);
    expect([...new Set(clics)].sort()).toEqual(['"#o_boiteParametreClose"', "element"]);
    expect(tutoriel).toMatch(
      /\$\(element\)\.closest\("\.jq-toast-single"\)\.find\("\.close-jq-toast-single"\)\.trigger\("click"\)/,
    );
    expect(tutoriel).not.toMatch(/\.click\(\)/);
  });
});
