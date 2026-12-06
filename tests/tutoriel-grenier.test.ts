import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Parcours Grenier du tutoriel (demande du mainteneur, 05/12/2026) : le joueur
 * crée sa liste, la trie, prépare et lance un convoi puis le note sur le site ;
 * le tutoriel attend chaque action et passe seul à la suite. Sans convoi à
 * faire, une avance d'essai de 1 matériau vers le pseudo de la ligne
 * « Destinataire du convoi d'essai » des réglages de l'alliance, préparée au
 * clic du joueur, jamais lancée. Pseudos inventés.
 */
const avant = `var TOAST_INFO = {}, toasts = [], requetes = 0, prefs = [];
  var monProfil = { pseudo: "Alpha", niveauConstruction: { 11: 20 }, parametre: { role: { valeur: 2 } } };
  var BoiteParametre = { ouvrirOnglet: (id) => prefs.push(id) };
  var Horloge = { maintenant: () => Date.UTC(2026, 11, 7) };
  var essai = [], accepte = true, code = "x";
  var OuafSuivi = {
    site: () => ({ url: "https://convois.example.org" }),
    siteAccepte: () => Promise.resolve(accepte),
    codeEnregistre: () => Promise.resolve(code),
  };`;
const convois = creerPage(
  ["js/class/Utils.js", "js/page/CommerceFzzz.js", "js/class/Tutoriel.js"],
  avant,
  "https://s5.fourmizzz.fr/commerce.php",
);
const construction = creerPage(
  ["js/class/Utils.js", "js/page/CommerceFzzz.js", "js/class/Tutoriel.js"],
  avant,
  "https://s5.fourmizzz.fr/construction.php",
);
const lire = <T = any>(e: string) => convois.lire<T>(e);
const etapes = lire<any[]>(`TUTORIELS.grenier.etapes`);
const rang = (titre: string) => etapes.findIndex((e) => e.titre == titre);
const titre = () => lire<string>(`$("#o_tutoBulle .o_tutoTitre").text()`);
const note = () => lire<string>(`$("#o_tutoBulle .o_tutoNote").text()`);
const attendre = (ms = 0) => new Promise((r) => setTimeout(r, ms));

// sans mise en page dans happy-dom : chaque élément a une taille, visible s'il n'est pas masqué
const preparer = (p: typeof convois, html: string) =>
  p.lire(`document.body.innerHTML = ${JSON.stringify(html)};
    document.querySelectorAll("body *").forEach((e) => {
      e.getBoundingClientRect = () => ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 });
    });`);
const FORMULAIRE = `<div id="nb_materiaux">5000</div><div id="nb_ouvrieres">100000</div><div id="quantite_tdc">90000</div>
  <form onsubmit="return false"><input id="pseudo_convoi"><input id="input_nbNourriture" value="2 000"><input id="nbNourriture" value="2000">
  <input id="input_nbMateriaux"><input id="nbMateriaux"><input id="input_nbOuvriere"><input id="nbOuvriere">
  <input type="submit" name="convoi" value="Lancer le convoi"></form>`;
const RECAP = `<div id="o_convoisMembres"><div class="o_convoisMembresDefile"><table><thead><tr>
  <th data-tri="joueur">Joueur <span class="o_triIcone">⇅</span></th><th data-tri="reste">Convoi à faire <span class="o_triIcone">⇅</span></th></tr></thead>
  <tbody></tbody><tfoot><tr class="o_convoisTotal"><td>Total</td><td class="o_convoisTotalMontant">0</td></tr>
  <tr><td><a id="o_convoisMembreAjouter">+ Ajouter un membre à suivre</a><a id="o_convoisMembresTous">+ Ajouter tous les membres</a></td></tr></tfoot></table></div></div>`;

// le harnais charge toujours la vraie classe ReglagesAlliance ; Alpha est sur la ligne « Greniers »
for (const p of [convois, construction])
  p.lire(`ReglagesAlliance.garde = () => ({ reglages: { ...ReglagesAlliance.vides(), greniers: ["Alpha"], convoiEssai: essai } });
    Tutoriel._ouvrirPage = () => {};
    $.toast = (o) => toasts.push(o);
    $.ajax = () => { requetes++; return $.Deferred().promise(); };
    $.expr.pseudos.visible = (e) => e.style.display != "none";`);

beforeEach(() => {
  for (const p of [convois, construction])
    p.lire(`localStorage.clear(); toasts = []; requetes = 0; prefs = []; essai = []; accepte = true; code = "x";
      Tutoriel.fermer(); Tutoriel._sondes = SONDES_CIBLE_TUTORIEL; document.body.innerHTML = "";`);
});

describe("étapes conditionnelles", () => {
  test("site accepté et mot de passe enregistré : leurs étapes sont passées, dans les deux sens", async () => {
    preparer(convois, RECAP);
    lire(`Tutoriel.demarrer("grenier")`);
    await attendre();
    await attendre();
    expect(titre()).toBe("Crée ta liste");
    // rien avant : « Précédent » la remontre
    lire(`$("#o_tutoBulle .o_tutoPrecedent").trigger("click")`);
    for (let k = 0; k < 6; k++) await attendre();
    expect(titre()).toBe("Crée ta liste");
  });

  test("site pas encore accepté : l'étape le montre", async () => {
    lire(`accepte = false`);
    preparer(
      convois,
      `<p class="o_convoisSite">… <button class="o_button">Accepter ce site</button></p>`,
    );
    lire(`Tutoriel.demarrer("grenier")`);
    await attendre();
    expect(titre()).toBe("Accepte le site de suivi");
    // accepté : le bouton disparaît, l'étape est faite
    lire(`$(".o_convoisSite").remove()`);
    await attendre();
    expect(note()).toBe("✓ Site accepté.");
  });

  test("sans site de suivi dans les réglages : droit au conseil de l'étable, sur un clic", async () => {
    lire(`OuafSuivi.site = () => null`);
    try {
      preparer(convois, RECAP);
      lire(`window.ouvertes = []; Tutoriel._ouvrirPage = (p) => ouvertes.push(p.adresse);
        Tutoriel.demarrer("grenier")`);
      for (let k = 0; k < 12; k++) await attendre();
      // jamais de changement de page sans clic : la bulle propose d'y aller
      expect(lire(`ouvertes`)).toEqual([]);
      expect(lire(`Tutoriel.etat().etape`)).toBe(rang("Monter ton étable ?"));
      expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("page Construction");
      expect(lire(`$("#o_tutoBulle .o_tutoAller").length`)).toBe(1);
      lire(`$("#o_tutoBulle .o_tutoAller").trigger("click")`);
      expect(lire(`ouvertes`)).toEqual(["/construction.php"]);
    } finally {
      lire(`OuafSuivi.site = () => ({ url: "https://convois.example.org" })`);
    }
  });
});

describe("actions du joueur attendues", () => {
  test("liste : un membre ajouté, l'étape suivante vient seule", async () => {
    preparer(convois, RECAP);
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Crée ta liste")}, 1)`);
    await attendre();
    expect(titre()).toBe("Crée ta liste");
    // les deux liens dans le cadre : la cellule qui les contient
    expect(lire(`Tutoriel._cible.tagName`)).toBe("TD");
    lire(`$("#o_convoisMembres tbody").append("<tr class='o_convoisMembreVide'><td></td></tr>")`);
    await attendre();
    expect(note()).toBe("");
    lire(`$("#o_convoisMembres tbody").append("<tr data-pseudo='Bravo'><td>Bravo</td></tr>")`);
    await attendre();
    expect(note()).toBe("✓ Liste complétée.");
    await attendre(lire(`MS_BRAVO_TUTORIEL`) + 50);
    expect(titre()).toBe("Trie ta liste");
  });

  test("tri : un titre touché change son icône, l'étape est faite", async () => {
    preparer(convois, RECAP);
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Trie ta liste")}, 1)`);
    await attendre();
    expect(lire(`Tutoriel._cible.dataset.tri`)).toBe("reste");
    lire(`$("th[data-tri='reste'] .o_triIcone").text("▼")`);
    await attendre();
    expect(note()).toBe("✓ Liste triée.");
  });

  test("montant touché : formulaire rempli, l'étape est faite", async () => {
    preparer(
      convois,
      RECAP.replace(
        "<tbody></tbody>",
        "<tbody><tr data-pseudo='Bravo'><td><a class='o_convoisMembreMontant'>12 000</a></td></tr></tbody>",
      ) + FORMULAIRE,
    );
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`);
    await attendre();
    expect(lire(`Tutoriel._cible.className`)).toBe("o_convoisMembreMontant");
    lire(`CommerceFzzz.remplirDestinataire("Bravo"); CommerceFzzz.ecrireConvoi(3000, 50000);
      document.body.dispatchEvent(new Event("click", { bubbles: true }))`);
    await attendre();
    await attendre();
    expect(note()).toBe("✓ Convoi prêt.");
  });
});

describe("sans convoi à faire : avance d'essai", () => {
  const sansMontant = async () => {
    preparer(convois, RECAP + FORMULAIRE);
    lire(
      `Tutoriel._sondes = 1; Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`,
    );
    await attendre();
  };

  test("1 matériau vers le pseudo des réglages, préparé au clic du joueur, jamais lancé", async () => {
    lire(`essai = ["Delta"]`);
    await sansMontant();
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("1 matériau à Delta");
    // le formulaire du jeu dans le cadre
    expect(lire(`Tutoriel._cible.tagName`)).toBe("FORM");
    expect(lire(`$("#pseudo_convoi").val()`)).toBe("");
    lire(`window.soumis = 0; $("form").on("submit", () => soumis++);
      $("#o_tutoBulle .o_tutoAction").trigger("click")`);
    expect(
      lire(
        `["#pseudo_convoi", "#input_nbNourriture", "#nbNourriture", "#input_nbMateriaux", "#nbMateriaux", "#input_nbOuvriere"].map((s) => $(s).val())`,
      ),
    ).toEqual(["Delta", "", "", "1", "1", "1"]);
    expect(note()).toBe("✓ Convoi prêt.");
    expect(lire(`soumis`)).toBe(0);
    expect(lire(`requetes`)).toBe(0);
  });

  // la ligne Total du Récapitulatif dit où en est la lecture du site
  const liste = (total: string, contenu = total) =>
    RECAP.replace(
      "<tbody></tbody>",
      `<tbody><tr data-pseudo='Bravo'><td>Bravo</td><td>${contenu}</td></tr></tbody>`,
    ).replace(">0</td>", `>${total}</td>`) + FORMULAIRE;

  test("liste lue sans montant : la variante vient tout de suite ; encore en lecture : elle attend", async () => {
    lire(`essai = ["Delta"]`);
    preparer(convois, liste("<span class='small'>…</span>"));
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`);
    await attendre();
    expect(lire(`$("#o_tutoBulle .o_tutoAction").length`)).toBe(0);
    lire(`Tutoriel.fermer()`);
    preparer(convois, liste("0", "<span class='small'>—</span>"));
    lire(`Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`);
    await attendre();
    expect(lire(`$("#o_tutoBulle .o_tutoAction").length`)).toBe(1);
  });

  test("site en erreur ou sans mot de passe : jamais « personne n'attend de convoi », on attend la liste", async () => {
    lire(`essai = ["Delta"]`);
    const cas: [string, string][] = [
      ["<span class='small'>?</span>", "n'a pas répondu"],
      ["<span class='small' title='Mot de passe'>—</span>", "Sans ton mot de passe"],
      ["<span class='small'>…</span>", "se charge"],
    ];
    for (const [total, attendu] of cas) {
      lire(`Tutoriel.fermer()`);
      preparer(convois, liste(total));
      lire(
        `Tutoriel._sondes = 1; Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`,
      );
      await attendre();
      await attendre();
      expect(lire(`$("#o_tutoBulle .o_tutoAction").length`)).toBe(0);
      expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).not.toContain("Personne n'attend");
      expect(note()).toContain(attendu);
    }
    // la liste se lit ensuite : son montant est encadré, la note disparaît
    lire(`$(".o_convoisTotalMontant").text("12 000");
      $("#o_convoisMembres tbody td:eq(1)").html("<a class='o_convoisMembreMontant'>12 000</a>")
        .find("a")[0].getBoundingClientRect = () => ({ left: 10, top: 100, right: 210, bottom: 140, width: 200, height: 40 })`);
    await attendre(lire(`MS_SONDE_LENTE_TUTORIEL`) + 50);
    expect(lire(`Tutoriel._cible && Tutoriel._cible.className`)).toBe("o_convoisMembreMontant");
    expect(lire(`$("#o_tutoBulle .o_tutoNote").is(":visible")`)).toBe(false);
  });

  test("sans ligne dans les réglages, ou ligne à son propre pseudo : pas d'avance proposée", async () => {
    await sansMontant();
    expect(lire(`$("#o_tutoBulle .o_tutoAction").length`)).toBe(0);
    expect(lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("passe à la suite");
    lire(`essai = ["alpha"]`);
    await sansMontant();
    expect(lire(`$("#o_tutoBulle .o_tutoAction").length`)).toBe(0);
  });
});

describe("lancer puis noter", () => {
  test("« Lancer le convoi » touché pendant le « ✓ » du convoi prêt : l'étape d'après est gardée", async () => {
    preparer(
      convois,
      RECAP.replace(
        "<tbody></tbody>",
        "<tbody><tr data-pseudo='Bravo'><td><a class='o_convoisMembreMontant'>12 000</a></td></tr></tbody>",
      ) + FORMULAIRE,
    );
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Prépare ton convoi")}, 1)`);
    await attendre();
    lire(`CommerceFzzz.remplirDestinataire("Bravo"); CommerceFzzz.ecrireConvoi(3000, 50000);
      document.body.dispatchEvent(new Event("click", { bubbles: true }))`);
    await attendre();
    expect(note()).toBe("✓ Convoi prêt.");
    lire(
      `$("input[name='convoi']")[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))`,
    );
    expect(lire(`Tutoriel.etat().etape`)).toBe(rang("Note-le sur le site"));
    // le « ✓ » fini ne ramène pas à « Lance le convoi » avant le changement de page
    await attendre(lire(`MS_BRAVO_TUTORIEL`) + 50);
    expect(lire(`Tutoriel.etat().etape`)).toBe(rang("Note-le sur le site"));
    expect(titre()).toBe("Prépare ton convoi");
  });

  test("formulaire vide : rien à lancer, l'étape est passée", async () => {
    preparer(convois, FORMULAIRE);
    lire(`$("#input_nbNourriture").val(""); Tutoriel.demarrer("grenier");
      Tutoriel.aller(${rang("Lance le convoi")}, 1)`);
    await attendre();
    expect(titre()).toBe("Note-le sur le site");
  });

  test("clic du joueur sur « Lancer le convoi » : l'étape suivante est gardée pour la page qui suit", async () => {
    preparer(convois, FORMULAIRE);
    lire(`$("#pseudo_convoi").val("Bravo"); Tutoriel.demarrer("grenier");
      Tutoriel.aller(${rang("Lance le convoi")}, 1)`);
    await attendre();
    expect(titre()).toBe("Lance le convoi");
    await attendre();
    expect(lire(`Tutoriel._cible.tagName`)).toBe("FORM");
    lire(
      `$("input[name='convoi']")[0].dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }))`,
    );
    expect(lire(`Tutoriel.etat().etape`)).toBe(rang("Note-le sur le site"));
  });

  test("« 📤 Envoyer au suivi » puis « ✅ Enregistré » : l'étape est faite", async () => {
    preparer(
      convois,
      `<span class="o_ouafLigne"><span class="o_ouafOui" style="display:none">✅ Enregistré</span><button class="o_button o_ouafEnvoyer" disabled>⏳ Vérification…</button></span>`,
    );
    lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${rang("Note-le sur le site")}, 1)`);
    await attendre();
    // forum pas encore lu : bouton désactivé, rien d'encadré
    expect(lire(`Tutoriel._cible`)).toBeNull();
    lire(`$(".o_ouafEnvoyer").prop("disabled", false).text("📤 Envoyer au suivi")`);
    await attendre(300);
    expect(lire(`Tutoriel._cible.className`)).toContain("o_ouafEnvoyer");
    lire(`$(".o_ouafEnvoyer").prop("disabled", true).text("⏳ Envoi au suivi…")`);
    await attendre();
    expect(note()).toBe("");
    lire(`$(".o_ouafEnvoyer").hide(); $(".o_ouafOui").show()`);
    await attendre();
    expect(note()).toBe("✓ Convoi noté sur le site.");
  });
});

describe("conseil de l'Étable à pucerons (page Construction)", () => {
  test("bandeau ouvert par le joueur, puis son tableau expliqué", async () => {
    preparer(
      construction,
      `<table><tr id="o_rentabiliteEtableLigne"><td><div class="o_spoilerBandeau">▶ Estimer…</div>
        <div class="o_spoilerContenu" style="display:none"><table><tr><td>Puceron 7</td></tr></table></div></td></tr></table>`,
    );
    const i = rang("Monter ton étable ?");
    construction.lire(`Tutoriel.demarrer("grenier"); Tutoriel.aller(${i}, 1)`);
    await attendre();
    expect(construction.lire(`$("#o_tutoBulle .o_tutoTitre").text()`)).toBe(etapes[i].titre);
    construction.lire(`$(".o_spoilerBandeau").addClass("o_ouvert"); $(".o_spoilerContenu").show()`);
    await attendre();
    await attendre(construction.lire(`MS_BRAVO_TUTORIEL`) + 50);
    expect(construction.lire(`$("#o_tutoBulle .o_tutoTitre").text()`)).toBe("Le verdict");
    expect(construction.lire(`Tutoriel._cible.tagName`)).toBe("TABLE");
    expect(construction.lire(`$("#o_tutoBulle .o_tutoTexte").text()`)).toContain("Vérifier");
    expect(construction.lire(`requetes`)).toBe(0);
  });
});
