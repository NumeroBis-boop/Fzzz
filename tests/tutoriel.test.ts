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
/** Heure du serveur des tests. */
const T0 = Date.UTC(2026, 11, 6, 16, 0, 0);
const page = creerPage(
  // AllianceFzzz : exemple de synchro du parcours Passeur (ligne de joueur_fictif)
  ["js/class/Utils.js", "js/page/AllianceFzzz.js", "js/class/Tutoriel.js"],
  `var T0 = ${T0}, TOAST_INFO = { icon: "info" }, toasts = [], requetes = 0, ouvertes = [], prefs = [];
   var monProfil = { pseudo: "Alpha", parametre: { role: { valeur: 0 } } };
   var BoiteParametre = { ouvrirOnglet: (id) => prefs.push(id) };
   var heure = T0 + 3600000, Horloge = { maintenant: () => heure, clic: () => moment(heure) };`,
  "https://s5.fourmizzz.fr/Reine.php",
);
const lire = <T = any>(e: string) => page.lire<T>(e);
// le harnais charge la vraie classe ReglagesAlliance : sa dernière lecture est simulée
const ROLES = `{ chasseurs: ["ALPHA"] }`;
const simuler = () =>
  lire(`$.toast = (o) => toasts.push(o);
  $.ajax = () => { requetes++; return $.Deferred().promise(); };
  $.expr.pseudos.visible = () => true;
  ReglagesAlliance.garde = () => (roles ? { reglages: { ...ReglagesAlliance.vides(), ...roles } } : null);
  Tutoriel._ouvrirPage = (p) => ouvertes.push(p.adresse);`);
const etapes = (id: string) => lire<any[]>(`TUTORIELS[${JSON.stringify(id)}].etapes`);
const titre = () => lire<string>(`$("#o_tutoBulle .o_tutoTitre").text()`);
const bouton = (c: string) => lire(`$("#o_tutoBulle ${c}").trigger("click")`);
const suivant = () => lire<string>(`$("#o_tutoBulle .o_tutoSuivant").text()`);
/**
 * Pages du parcours ouvertes comme par le joueur : l'adresse change, la page
 * repart vide et la bulle reprend ; la page Ennemies a une icône Attaquer.
 */
const pagesSimulees = () =>
  lire(`Tutoriel._ouvrirPage = (p) => { ouvertes.push(p.adresse); allerA(p.adresse); };
    window.allerA = (adresse) => {
      happyDOM.setURL(location.origin + adresse);
      Tutoriel.fermer(); document.body.innerHTML = "";
      if (location.pathname == "/ennemie.php" && !location.search && !location.hash)
        $("<table id='tabEnnemie'><tr><td><a href='/ennemie.php?Attaquer=7'>Attaquer</a></td></tr></table>")
          .appendTo(document.body);
      Tutoriel.lancer();
    };`);
/** Clic du joueur sur l'icône Attaquer de la liste, puis sa page d'attaque. */
const attaquer = () =>
  lire(`$("#tabEnnemie a").one("click", (e) => e.preventDefault())[0].click();
    allerA("/ennemie.php?Attaquer=7")`);

beforeEach(() => {
  lire(`window.roles = ${ROLES}`);
  simuler();
  lire(`localStorage.clear(); toasts = []; requetes = 0; ouvertes = []; prefs = []; heure = T0 + 3600000;
    Tutoriel.fermer(); document.body.innerHTML = ""; happyDOM.setURL("https://s5.fourmizzz.fr/Reine.php");
    monProfil = { pseudo: "Alpha", parametre: { role: { valeur: 0 } } };
    document.documentElement.classList.remove("o_origineGenerale");`);
});

describe("réservé aux joueurs des lignes de rôles des réglages de l'alliance (demande du mainteneur, 06/12/2026)", () => {
  test("lignes « Chasseurs », « Greniers » et « Passeurs », casse ignorée ; pas les autres listes", () => {
    for (const ligne of ["chasseurs", "greniers", "passeurs"]) {
      lire(`roles = { ${ligne}: ["alpha", "Bravo"] }`);
      expect([ligne, lire(`Tutoriel.actif()`)]).toEqual([ligne, true]);
    }
    lire(
      `roles = { journal: ["Alpha"], chefs: ["Alpha"], autorisesRc: ["Alpha"], chasseurs: ["Bravo"] }`,
    );
    expect(lire(`Tutoriel.actif()`)).toBe(false);
  });

  test("hors des lignes : ni proposition, ni parcours repris, ni démarrage, à toute heure", () => {
    lire(`Tutoriel.demarrer("base")`);
    expect(titre()).toBe(etapes("base")[0].titre);
    lire(`Tutoriel.fermer(); roles = { greniers: ["Bravo"] }; Tutoriel.lancer()`);
    expect(lire(`$("#o_tutoBulle").length`)).toBe(0);
    lire(`heure = T0 + 30 * 86400000; Tutoriel.lancer(); Tutoriel.demarrer("chasseur")`);
    expect(lire(`$("#o_tutoBulle").length`)).toBe(0);
    expect(lire(`toasts.length`)).toBe(0);
    expect(lire(`Tutoriel.etat().parcours`)).toBe("base");
    // de nouveau sur une ligne : le parcours reprend
    lire(`roles = { passeurs: ["Alpha"] }; Tutoriel.lancer()`);
    expect(titre()).toBe(etapes("base")[0].titre);
  });

  test("un autre joueur du même navigateur, hors des lignes : rien", () => {
    lire(`monProfil.pseudo = "Bravo"; Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(0);
    expect(lire(`Tutoriel.actif()`)).toBe(false);
  });

  test("réglages jamais lus dans ce navigateur, ou « Sans config alliance » cochée : fermé", () => {
    lire(`roles = null; Tutoriel.lancer()`);
    expect(lire(`Tutoriel.actif()`)).toBe(false);
    expect(lire(`toasts.length`)).toBe(0);
  });

  test("sans horloge du serveur ou sans pseudo : fermé", () => {
    const sans = creerPage(
      ["js/class/Utils.js", "js/class/Tutoriel.js"],
      `var TOAST_INFO = {}, toasts = []; var monProfil = { pseudo: "Alpha", parametre: {} };`,
    );
    sans.lire(
      `ReglagesAlliance.garde = () => ({ reglages: { ...ReglagesAlliance.vides(), chasseurs: ["Alpha"] } })`,
    );
    expect(sans.lire(`Tutoriel.actif()`)).toBe(false);
    sans.lire(`var Horloge = { maintenant: () => 0 }`);
    expect(sans.lire(`Tutoriel.actif()`)).toBe(true);
    sans.lire(`monProfil.pseudo = ""`);
    expect(sans.lire(`Tutoriel.actif()`)).toBe(false);
  });

  test("proposition et parcours des versions 1.167 à 1.169.0 oubliés : proposé une fois à l'ouverture", () => {
    lire(
      `localStorage.setItem(CLE_TUTORIEL, JSON.stringify({ alpha: { propose: true, termines: ["base"], parcours: "grenier", etape: 3 } }))`,
    );
    expect(lire(`Tutoriel.etat()`)).toEqual({
      propose: false,
      proposeLe: null,
      termines: ["base"],
      parcours: null,
      etape: 0,
      vues: [],
    });
    lire(`Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
    expect(lire(`$("#o_tutoBulle").length`)).toBe(0);
    lire(`Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
  });

  test("lancé depuis les Préférences sans proposition : compté comme proposé", () => {
    lire(`Tutoriel.demarrer("base")`);
    expect(lire(`Tutoriel.etat().propose`)).toBe(true);
    expect(lire(`Tutoriel.etat().proposeLe`)).toBe(lire(`heure`));
    lire(`Tutoriel.fermer(); Tutoriel.lancer()`);
    expect(titre()).toBe(etapes("base")[0].titre);
    expect(lire(`toasts.length`)).toBe(0);
  });
});

describe("proposition", () => {
  test("une fois par joueur, avec le parcours de son rôle", () => {
    lire(`monProfil.parametre.role.valeur = 2; Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
    expect(lire(`toasts[0].hideAfter`)).toBe(false);
    expect(lire(`toasts[0].text`)).toContain("data-parcours='grenier'");
    lire(`Tutoriel.lancer()`);
    expect(lire(`toasts.length`)).toBe(1);
    // un autre joueur du même navigateur, sur une ligne de rôle, la voit aussi
    lire(
      `roles = { chasseurs: ["Alpha"], greniers: ["Bravo"] }; monProfil.pseudo = "Bravo"; Tutoriel.lancer()`,
    );
    expect(lire(`toasts.length`)).toBe(2);
  });

  test("pas sur la page des nouveautés, ni sur les pages Armée et d'attaque", () => {
    lire(`Tutoriel.lancer({ nouveautes: true })`);
    expect(lire(`toasts.length`)).toBe(0);
    expect(lire(`Tutoriel.etat().propose`)).toBe(false);
    const armee = creerPage(
      ["js/class/Utils.js", "js/class/Tutoriel.js"],
      `var TOAST_INFO = {}, toasts = []; var monProfil = { pseudo: "Alpha", parametre: {} };
       var Horloge = { maintenant: () => ${T0} };`,
      "https://s5.fourmizzz.fr/Armee.php",
    );
    armee.lire(`$.toast = (o) => toasts.push(o);
      ReglagesAlliance.garde = () => ({ reglages: { ...ReglagesAlliance.vides(), chasseurs: ["Alpha"] } });
      Tutoriel.lancer()`);
    expect(armee.lire(`Tutoriel.actif()`)).toBe(true);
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
      proposeLe: lire(`T0 + 3600000`),
      termines: [],
      parcours: null,
      etape: 0,
      vues: [],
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

  test("bases : Préférences ouvertes par le joueur ; rôle déjà choisi : montré, l'étape passe seule s'il change", async () => {
    const prefs = etapes("base").findIndex((e) => e.titre == "Les Préférences");
    lire(`document.body.innerHTML = "<div class='o_toolbarOutil'><span id='o_itemParametre'></span></div>";
      $(".o_toolbarOutil")[0].getBoundingClientRect = () =>
        ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
      Tutoriel.demarrer("base"); Tutoriel.aller(${prefs}, 1)`);
    expect(titre()).toBe("Les Préférences");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toBe("");
    lire(`$("<div id='o_boiteParametre'></div>").appendTo(document.body)`);
    await new Promise((r) => setTimeout(r, 0));
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toBe("✓ Préférences ouvertes.");
    lire(`Tutoriel.fermer(); monProfil.parametre.role.valeur = 3;
      document.body.innerHTML = "<div class='o_sectionParam'><select id='role'><option value='0'>Aucun</option>" +
        "<option value='1'>Passeur</option><option value='3'>Chasseur</option></select></div>";
      $("#role").val("3");
      $(".o_sectionParam")[0].getBoundingClientRect = () =>
        ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
      Tutoriel.demarrer("base"); Tutoriel.aller(${prefs}, 1)`);
    bouton(".o_tutoSuivant");
    expect(titre()).toBe("Ton rôle");
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("Change-le ici si besoin");
    await new Promise((r) => setTimeout(r, lire(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("Ton rôle");
    lire(`$("#role").val("1")[0].dispatchEvent(new Event("change", { bubbles: true }))`);
    await new Promise((r) => setTimeout(r, 0));
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toBe("✓ Rôle choisi.");
    await new Promise((r) => setTimeout(r, lire(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("Autre moyen de mettre à jour");
    lire(`Tutoriel.fermer(); document.body.innerHTML = ""`);
    // le rôle choisi dans les Préférences ouvertes compte avant d'être enregistré
    lire(`monProfil.parametre.role.valeur = 0;
      $("<select id='role'><option value='0'>Aucun</option><option value='2' selected>Grenier</option></select>").appendTo(document.body)`);
    expect(lire(`Tutoriel.parcoursRole()`)).toBe("grenier");
  });

  test("« Précédent » vers une action déjà faite : ✓ sans repartir seul (signalé par le mainteneur, 06/12/2026)", async () => {
    const prefs = etapes("base").findIndex((e) => e.titre == "Les Préférences");
    // Préférences ouvertes : l'étape est faite dès qu'elle s'affiche
    lire(`document.body.innerHTML = "<div class='o_toolbarOutil'><span id='o_itemParametre'></span></div><div id='o_boiteParametre'></div>";
      $(".o_toolbarOutil")[0].getBoundingClientRect = () =>
        ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
      monProfil.parametre.role.valeur = 3;
      Tutoriel.demarrer("base"); Tutoriel.aller(${prefs + 1}, 1)`);
    expect(titre()).toBe("Ton rôle");
    bouton(".o_tutoPrecedent");
    expect(titre()).toBe("Les Préférences");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toBe("✓ Préférences ouvertes.");
    await new Promise((r) => setTimeout(r, lire(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("Les Préférences");
    // une DOM qui bouge ensuite (horloge…) ne la fait pas repartir non plus
    lire(`$("<span>").appendTo(document.body)`);
    await new Promise((r) => setTimeout(r, lire(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("Les Préférences");
    // en avançant, une étape déjà faite passe seule à la suivante
    bouton(".o_tutoPrecedent");
    expect(titre()).toBe("Ta version");
    bouton(".o_tutoSuivant");
    await new Promise((r) => setTimeout(r, lire(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("Ton rôle");
  });

  test("numérotation sans trou : une étape passée ne compte pas (signalé par le mainteneur, 06/12/2026)", async () => {
    const progres = async () => {
      for (let k = 0; k < 3; k++) await new Promise((r) => setTimeout(r, 0));
      return lire<string>(`$("#o_tutoBulle .o_tutoProgres").text()`).replace(/^.* · /, "");
    };
    // sans site de suivi : l'étape du mot de passe est passée ; la page
    // d'attaque est ouverte par l'icône Attaquer, les autres par « Suivant »
    pagesSimulees();
    lire(`monProfil.parametre.role.valeur = 3; Tutoriel.demarrer("base")`);
    const n = etapes("base").length - 1;
    const vus: string[] = [];
    for (let k = 0; k < n; k++) {
      vus.push(await progres());
      if (k == n - 1) break;
      if (titre() == "Ouvre une attaque") attaquer();
      else bouton(".o_tutoSuivant");
    }
    expect(vus).toEqual(Array.from({ length: n }, (_, k) => `étape ${k + 1} / ${n}`));
    // retour en arrière, puis en avant : mêmes numéros
    bouton(".o_tutoPrecedent");
    expect(await progres()).toBe(`étape ${n - 1} / ${n}`);
    bouton(".o_tutoSuivant");
    expect(await progres()).toBe(`étape ${n} / ${n}`);
    // site de suivi sans mot de passe : l'étape compte
    lire(`happyDOM.setURL("https://s5.fourmizzz.fr/Reine.php"); window.OuafSuivi = { site: () => ({}), siteAccepte: () => Promise.resolve(true),
      codeEnregistre: () => Promise.resolve("") }; Tutoriel.demarrer("base")`);
    try {
      expect(await progres()).toBe(`étape 1 / ${n + 1}`);
    } finally {
      lire(`delete window.OuafSuivi`);
    }
  });

  test("une étape montrée garde sa place même faite depuis : pas de trou après un retour", async () => {
    const progres = async () => {
      for (let k = 0; k < 3; k++) await new Promise((r) => setTimeout(r, 0));
      return lire<string>(`$("#o_tutoBulle .o_tutoProgres").text()`).replace(/^.* · /, "");
    };
    try {
      lire(`window.essaiSi = true; TUTORIELS.essai = { titre: "Essai", etapes: [
          { titre: "A", texte: "a" },
          { titre: "B", texte: "b", si: () => Promise.resolve(window.essaiSi) },
          { titre: "C", texte: "c" } ] };
        Tutoriel.demarrer("essai")`);
      expect(await progres()).toBe("étape 1 / 3");
      bouton(".o_tutoSuivant");
      expect(await progres()).toBe("étape 2 / 3");
      expect(titre()).toBe("B");
      // B faite : son « si » devient faux, elle reste montrée dans ce parcours
      lire(`window.essaiSi = false`);
      bouton(".o_tutoSuivant");
      expect(await progres()).toBe("étape 3 / 3");
      expect(lire(`$("#o_tutoBulle .o_tutoPrecedent").prop("disabled")`)).toBe(false);
      bouton(".o_tutoPrecedent");
      expect(titre()).toBe("B");
      bouton(".o_tutoPrecedent");
      expect(titre()).toBe("A");
      bouton(".o_tutoSuivant");
      expect(titre()).toBe("B");
      expect(await progres()).toBe("étape 2 / 3");
      bouton(".o_tutoSuivant");
      expect(await progres()).toBe("étape 3 / 3");
      // nouveau parcours : B passée, sans trou
      lire(`Tutoriel.demarrer("essai")`);
      expect(await progres()).toBe("étape 1 / 2");
      bouton(".o_tutoSuivant");
      for (let k = 0; k < 3; k++) await new Promise((r) => setTimeout(r, 0));
      expect(titre()).toBe("C");
      expect(await progres()).toBe("étape 2 / 2");
    } finally {
      lire(`Tutoriel.fermer(); delete TUTORIELS.essai; delete window.essaiSi`);
    }
  });

  test("« Précédent » grisé quand les étapes d'avant sont passées (déjà faites)", async () => {
    try {
      lire(`TUTORIELS.essai = { titre: "Essai", etapes: [
          { titre: "A", texte: "a", si: () => false },
          { titre: "B", texte: "b", si: () => Promise.resolve(false) },
          { titre: "C", texte: "c" },
          { titre: "D", texte: "d" } ] };
        Tutoriel.demarrer("essai")`);
      await new Promise((r) => setTimeout(r, 0));
      expect(titre()).toBe("C");
      for (let k = 0; k < 3; k++) await new Promise((r) => setTimeout(r, 0));
      expect(lire(`$("#o_tutoBulle .o_tutoPrecedent").prop("disabled")`)).toBe(true);
      bouton(".o_tutoSuivant");
      expect(titre()).toBe("D");
      expect(lire(`$("#o_tutoBulle .o_tutoPrecedent").prop("disabled")`)).toBe(false);
      bouton(".o_tutoPrecedent");
      expect(titre()).toBe("C");
      for (let k = 0; k < 3; k++) await new Promise((r) => setTimeout(r, 0));
      expect(lire(`$("#o_tutoBulle .o_tutoPrecedent").prop("disabled")`)).toBe(true);
    } finally {
      lire(`Tutoriel.fermer(); delete TUTORIELS.essai`);
    }
  });

  test("bases : mot de passe du site de suivi demandé tant que le site n'est pas accepté ou le mot de passe absent", async () => {
    const etape = etapes("base").findIndex((e) => e.titre == "Ton mot de passe du site de suivi");
    const si = (accepte: boolean, code: string, site = true) =>
      lire<Promise<boolean> | boolean>(`(window.OuafSuivi = { site: () => (${site} ? {} : null),
        siteAccepte: () => Promise.resolve(${accepte}), codeEnregistre: () => Promise.resolve("${code}") },
        TUTORIELS.base.etapes[${etape}].si())`);
    try {
      expect(await si(true, "x")).toBe(false);
      expect(await si(false, "x")).toBe(true);
      expect(await si(true, "")).toBe(true);
      expect(await si(false, "", false)).toBe(false);
      lire(`document.body.innerHTML = "<span id='o_siteConvoisEtat'><span class='green'>(accepté)</span></span>" +
        "<p id='o_ouafCodeEtat'><span class='red'>Aucun mot de passe enregistré.</span></p>"`);
      expect(lire(`TUTORIELS.base.etapes[${etape}].fait()`)).toBe(false);
      lire(`$("#o_ouafCodeEtat").html("<span class='green'>Mot de passe enregistré.</span>")`);
      expect(lire(`TUTORIELS.base.etapes[${etape}].fait()`)).toBe(true);
    } finally {
      lire(`delete window.OuafSuivi`);
    }
  });

  test("fin de parcours : celui du rôle du joueur mis en avant", () => {
    lire(`monProfil.parametre.role.valeur = 1; Tutoriel.demarrer("base");
      Tutoriel.aller(${etapes("base").length - 1}, 1)`);
    expect(
      lire(`$("#o_tutoBulle .o_tutoAutres .f_info").map((i, b) => $(b).data("parcours")).get()`),
    ).toEqual(["passeur"]);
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
    lire(`document.body.innerHTML = "<div class='o_toolbarOutil'><div class='o_toolbarItem'><span id='o_itemParametre'></span></div></div>";
      window.haut = -1000; window.defile = 0;
      const boite = $(".o_toolbarOutil")[0];
      boite.getBoundingClientRect = () => ({ left: 10, top: haut, right: 210, bottom: haut + 100, width: 200, height: 100 });
      boite.scrollIntoView = () => defile++;
      Tutoriel._sondes = 1; Tutoriel.demarrer("base");
      Tutoriel.aller(${etapes("base").findIndex((e) => e.titre == "Les Préférences")}, 1)`);
    expect(titre()).toBe("Les Préférences");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").text()`)).toContain("première icône");
    expect(lire(`Tutoriel._cible`)).toBeNull();
    // le joueur ouvre le menu : la boîte entre dans l'écran
    lire(`haut = 48`);
    await new Promise((r) => setTimeout(r, lire(`MS_SONDE_LENTE_TUTORIEL`) + 50));
    expect(lire(`Tutoriel._cible && Tutoriel._cible.className`)).toBe("o_toolbarOutil");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").css("display")`)).toBe("none");
    expect(lire(`defile`)).toBe(1);
    lire(`Tutoriel._sondes = SONDES_CIBLE_TUTORIEL`);
  });

  test("élément coupé au bord droit (page du jeu plus large qu'un téléphone) : défilé en largeur", () => {
    lire(`document.body.innerHTML = "<button id='o_sonder'></button>";
      window.options = [];
      var b = $("#o_sonder")[0];
      b.getBoundingClientRect = () => ({ left: innerWidth - 60, top: 200, right: innerWidth + 120, bottom: 238, width: 180, height: 38 });
      b.scrollIntoView = (o) => options.push(o);
      Tutoriel._montrer(b, {}, 7)`);
    expect(lire(`options`)).toEqual([{ block: "nearest", inline: "nearest", behavior: "instant" }]);
    // plus large que l'écran : rien en largeur (il serait coupé à gauche)
    lire(`options = [];
      b.getBoundingClientRect = () => ({ left: 10, top: 200, right: innerWidth + 300, bottom: 238, width: innerWidth + 290, height: 38 });
      Tutoriel._montrer(b, {}, 8)`);
    expect(lire(`options`)).toEqual([]);
  });

  test("étape d'une autre page : ouverte au clic, jamais d'elle-même", () => {
    lire(`Tutoriel.demarrer("passeur")`);
    expect(lire(`ouvertes`)).toEqual(["/alliance.php?Membres"]);
    // revenu sur une autre page en cours de parcours : la bulle propose d'y aller
    lire(`ouvertes = []; Tutoriel.lancer()`);
    expect(lire(`ouvertes`)).toEqual([]);
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("page Membres de l'alliance");
    lire(`$("#o_tutoBulle .o_tutoAller").trigger("click")`);
    expect(lire(`ouvertes`)).toEqual(["/alliance.php?Membres"]);
  });

  test("étape d'une autre page passée d'avance (`si` faux) : sa page ne s'ouvre pas pour rien", async () => {
    // sans site de suivi : droit à la page Construction, sans passer par Convois
    lire(`Tutoriel.demarrer("grenier")`);
    expect(lire(`ouvertes`)).toEqual(["/construction.php"]);
    // site accepté, mot de passe enregistré (réponses attendues) : la liste, page Convois
    lire(`ouvertes = []; window.OuafSuivi = { site: () => ({}),
      siteAccepte: () => Promise.resolve(true), codeEnregistre: () => Promise.resolve("x") };
      Tutoriel.demarrer("grenier")`);
    for (let k = 0; k < 6; k++) await new Promise((r) => setTimeout(r, 0));
    expect(lire(`ouvertes`)).toEqual(["/commerce.php"]);
    expect(lire(`TUTORIELS.grenier.etapes[Tutoriel.etat().etape].titre`)).toBe("Crée ta liste");
    lire(`delete window.OuafSuivi`);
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
    // page Attaque décochée : ni Multi-flood opti ni « Gérer MF » (page Membres)
    lire(`localStorage.setItem("fzzz_origine_Attaque", "1")`);
    const passeur = etapes("passeur"),
      rangP = (t: string) => passeur.findIndex((e) => e.titre == t);
    expect(passeur[rangP("Gérer MF")].page).toBe("membres");
    expect(lire(`Tutoriel.etapePossible("passeur", ${rangP("Gérer MF")}, 1)`)).toBe(-1);
    expect(lire(`Tutoriel.etapePossible("passeur", ${passeur.length - 1}, -1)`)).toBe(
      rangP("Lancer à la seconde"),
    );
  });

  test("« Toutes les pages » décochée : rien, sinon une notification", () => {
    lire(`document.documentElement.classList.add("o_origineGenerale"); Tutoriel.demarrer("base")`);
    expect(lire(`Tutoriel.etat().parcours`)).toBeNull();
    expect(lire(`toasts[0].text`)).toContain("Toutes les pages");
  });

  test("aucune requête au jeu pendant un parcours, pages d'attaque et Membres comprises", () => {
    pagesSimulees();
    lire(`Tutoriel.lancer(); Tutoriel.demarrer("base")`);
    for (let i = 0; i < etapes("base").length && lire(`$("#o_tutoBulle").length`); i++)
      if (titre() == "Ouvre une attaque") attaquer();
      else bouton(".o_tutoSuivant");
    expect(lire(`requetes`)).toBe(0);
    expect(lire(`Tutoriel.etat().termines`)).toEqual(["base"]);
    expect(lire(`ouvertes`)).toEqual(["/ennemie.php", "/alliance.php?Membres"]);
  });
});

describe("parcours des bases : page d'attaque et page Membres (demande du mainteneur, 06/12/2026)", () => {
  const index = (t: string) => etapes("base").findIndex((e) => e.titre == t);
  const allerEnnemis = () => {
    pagesSimulees();
    lire(`Tutoriel.demarrer("base"); Tutoriel.aller(${index("Ouvre une attaque")}, 1)`);
  };

  test("la page Ennemies s'ouvre au clic du joueur ; « Suivant » propose de passer la page d'attaque", () => {
    allerEnnemis();
    expect(lire(`ouvertes`)).toEqual(["/ennemie.php"]);
    expect(titre()).toBe("Ouvre une attaque");
    expect(suivant()).toBe("Passer à la page Membres de l'alliance →");
    bouton(".o_tutoSuivant");
    expect(lire(`ouvertes`)).toEqual(["/ennemie.php", "/alliance.php?Membres"]);
    expect(titre()).toBe("La vue des floods");
  });

  test("l'icône Attaquer mène à la page d'attaque, dont les étapes se suivent", () => {
    allerEnnemis();
    attaquer();
    expect(titre()).toBe("Où vont tes troupes");
    expect(suivant()).toBe("Suivant");
    lire(`Tutoriel.aller(${index("TdC à l'impact dans le lanceur")}, 1)`);
    expect(titre()).toBe("TdC à l'impact dans le lanceur");
    expect(suivant()).toBe("Suivant : page Membres de l'alliance →");
  });

  test("page d'attaque ouverte autrement (page d'un joueur) : le parcours y reprend", () => {
    allerEnnemis();
    lire(`allerA("/ennemie.php?Attaquer=9")`);
    expect(titre()).toBe("Où vont tes troupes");
  });

  test("étape de la page d'attaque ailleurs : retour à l'étape qui y mène, jamais de page ouverte seule", () => {
    pagesSimulees();
    lire(`Tutoriel.demarrer("base"); var e = Tutoriel.etat(); e.etape = ${index("Sonder")}; Tutoriel._garder(e);
      Tutoriel.fermer(); Tutoriel.lancer()`);
    expect(titre()).toBe("Ouvre une attaque");
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("Ennemies");
    expect(lire(`ouvertes`)).toEqual([]);
    expect(lire(`$("#o_tutoBulle .o_tutoAller").text()`)).toBe("Aller à la page Ennemies");
    // « Précédent » depuis la page d'attaque : la page Ennemies, au clic
    allerEnnemis();
    attaquer();
    bouton(".o_tutoPrecedent");
    expect(lire(`location.pathname + location.search`)).toBe("/ennemie.php");
    expect(titre()).toBe("Ouvre une attaque");
  });

  test("page d'attaque sans formulaire (cible hors de portée) : ce qui manque est dit", () => {
    expect(lire(`Tutoriel.sansFormulaireAttaque()`)).toContain("ennemi à portée");
    lire(`$("<table id='tabChoixArmee'></table>").appendTo(document.body)`);
    expect(lire(`Tutoriel.sansFormulaireAttaque()`)).toBe("");
  });

  test("synthèse de joueur_fictif : son info-bulle ouverte ne fait pas avancer, seul « Suivant »", async () => {
    // l'étape suivante ouvre les Préférences par-dessus l'info-bulle (demande du mainteneur, 06/12/2026)
    lire(`happyDOM.setURL("https://s5.fourmizzz.fr/alliance.php?Membres");
      document.body.innerHTML = "<table id='tabMembresAlliance'><tbody><tr class='o_allFictif'><td>joueur_fictif</td></tr></tbody></table><div id='o_allInfobulle' style='display: none'></div>";
      $("#tabMembresAlliance tr.o_allFictif")[0].getBoundingClientRect = () =>
        ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
      Tutoriel.demarrer("base"); Tutoriel.aller(${index("La synthèse d'un membre")}, 1)`);
    expect(titre()).toBe("La synthèse d'un membre");
    expect(lire(`Tutoriel._cible && Tutoriel._cible.className`)).toBe("o_allFictif");
    lire(`$("#o_allInfobulle").data("ligne", "fictif").show()`);
    await new Promise((r) => setTimeout(r, 0));
    await new Promise((r) => setTimeout(r, lire<number>(`MS_BRAVO_TUTORIEL`) + 100));
    expect(titre()).toBe("La synthèse d'un membre");
    expect(lire(`$("#o_tutoBulle .o_tutoBravo").length`)).toBe(0);
    expect(lire(`prefs`)).toEqual([]);
    bouton(".o_tutoSuivant");
    expect(titre()).toBe("Les colonnes des floods");
    expect(lire(`prefs`)).toEqual(["Alliance"]);
  });

  test("« TdC à l'impact dès l'ouverture » montré dans Préférences → Attaque", () => {
    const e = etapes("base")[index("Le TdC à l'impact")];
    expect([e.prefs, e.cible]).toEqual(["Attaque", "#floodImpactAuto"]);
    expect(index("Le TdC à l'impact")).toBeLessThan(index("Ouvre une attaque"));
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
  // éléments du jeu lui-même (pages Convois et Ennemies enregistrées)
  const DU_JEU = ["input[name='convoi']", "#tabEnnemie a[href*='Attaquer=']"];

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
    const etape = tous.chasseur!.etapes[0];
    expect(etape.titre).toContain(`${conseil} %`);
    expect(etape.texte).toContain(`<b>${conseil}</b>`);
    // l'étape est faite (et passée) une fois le lanceur à ce réglage
    lire(`window.PERTES_CONSEILLEES = ${conseil};
      document.body.innerHTML = "<input type='checkbox' id='o_chasseDiffAuto' checked>" +
        "<input id='o_chasseBudget' value='30'><input type='checkbox' id='o_chasseBudgetAuto' checked>"`);
    expect(lire(`Tutoriel.chasseConseillee()`)).toBe(false);
    lire(
      `$("#o_chasseBudgetAuto").prop("checked", false); $("#o_chasseBudget").val("${conseil},0")`,
    );
    expect(lire(`Tutoriel.chasseConseillee()`)).toBe(true);
    lire(`$("#o_chasseDiffAuto").prop("checked", false)`);
    expect(lire(`Tutoriel.chasseConseillee()`)).toBe(false);
    lire(`delete window.PERTES_CONSEILLEES`);
  });

  test("textes courts : 25 mots au plus par étape", () => {
    const textes = lire<[string, string][]>(`Object.entries(TUTORIELS).flatMap(([id, p]) =>
      p.etapes.flatMap((e) => [e, e.sinon].filter(Boolean).map((x) =>
        [id + " · " + e.titre, typeof x.texte == "function" ? x.texte() : x.texte])))`);
    const longs = textes
      .map(
        ([e, t]) =>
          [
            e,
            t
              .replace(/<[^>]*>/g, " ")
              .split(/\s+/)
              .filter((m) => /[\p{L}\d]/u.test(m)).length,
          ] as const,
      )
      .filter(([, n]) => n > 25);
    expect(longs).toEqual([]);
  });

  test("exemple de synchro du parcours Passeur : calcul juste", () => {
    // chasse de joueur_fictif au rapport 2 h après l'ouverture (heure pile ici), le jeu
    // écrivant « Arrivée à » la minute d'avant ; lancement : rapport − 1 h 12 min 30 s
    // (tests/membre-fictif.test.ts compare ce texte à la cellule « Synchro » de sa ligne)
    const ouverture = lire<number>(`moment(heure).hours()`);
    expect(lire(`moment(heure).format("mm:ss")`)).toBe("00:00");
    const exemple = lire<string>(
      `TUTORIELS.passeur.etapes.find((e) => e.titre == "Exemple de synchro").texte()`,
    );
    const rapport = (ouverture + 2) * 3600,
      trajet = 3600 + 12 * 60 + 30,
      lancement = rapport - trajet;
    const deux = (n: number) => String(n).padStart(2, "0");
    const hm = (s: number) =>
      `${deux(Math.floor(s / 3600) % 24)}h${deux(Math.floor((s % 3600) / 60))}`;
    expect(lire(`TRAJET_FICTIF`)).toBe(trajet);
    expect(exemple).toContain("joueur_fictif");
    expect(exemple).toContain(`« Arrivée à ${hm(rapport - 60)} »`);
    expect(exemple).toContain(`<b>${hm(rapport)}</b>`);
    expect(exemple).toContain("1 h 12 min 30 s");
    expect(exemple).toContain(`<b>${hm(lancement)}m${deux(lancement % 60)}s</b>`);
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
