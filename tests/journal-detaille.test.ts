import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Journal détaillé (demande du mainteneur, 08/12/2026 : analyser le calcul
 * « Convoi avant la récolte ») : chaque requête au jeu de la page est notée par
 * la file (Requetes.js, JOURNAL_REQUETES) avec son attente et sa durée, et
 * TraceRecolte garde les étapes de chaque clic sur un montant, exportées par
 * Préférences → Général. Joueurs et montants inventés.
 */
const page = creerPage(
  ["js/class/Requetes.js"],
  `var enAttente = [];
   $.ajax = (o) => { let d = $.Deferred(); enAttente.push(d); return d.promise(); };
   var Horloge = { maintenant: () => 1795000000000 };
   function repondre(texte = "ok", statut = 200) { enAttente.shift().resolve(texte, "success", { status: statut }); }
   function refuser(statut = 500) { enAttente.shift().reject({ status: statut, responseText: "" }, "error", "x"); }`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);
const attendre = (ms = 0) => new Promise((r) => setTimeout(r, ms));

describe("file des requêtes : chaque requête notée pour le journal détaillé", () => {
  test("adresse, file, requêtes devant, envoi, réponse, statut et taille", async () => {
    lire(`JOURNAL_REQUETES.length = 0;
      $.get("/Ressources.php");
      $.post("/alliance.php?forum_menu", "xajax=callGetTopic&xajaxargs[]=12");
      $.ajax({ url: "/messagerie.php", fond: true });`);
    const notes = () =>
      lire<any[]>(`JOURNAL_REQUETES.map((r) => ({ ...r }))`).map((r) => ({
        url: r.url,
        methode: r.methode,
        appel: r.appel,
        file: r.file,
        devant: r.devant,
        envoyee: r.envoyee != null,
        finie: r.finie != null,
        statut: r.statut,
        taille: r.taille,
      }));
    expect(notes()).toEqual([
      {
        url: "/Ressources.php",
        methode: "GET",
        appel: "",
        file: "lecture",
        devant: 0,
        envoyee: true,
        finie: false,
        statut: null,
        taille: null,
      },
      {
        url: "/alliance.php?forum_menu",
        methode: "POST",
        appel: "callGetTopic",
        file: "lecture",
        devant: 1,
        envoyee: false,
        finie: false,
        statut: null,
        taille: null,
      },
      {
        url: "/messagerie.php",
        methode: "GET",
        appel: "",
        file: "fond",
        devant: 2,
        envoyee: false,
        finie: false,
        statut: null,
        taille: null,
      },
    ]);
    lire(`repondre("<html>12345</html>")`);
    await attendre();
    expect(notes()[0]).toMatchObject({ finie: true, statut: 200, taille: 18 });
    expect(notes()[1]?.envoyee).toBe(true);
    lire(`refuser(500)`);
    await attendre();
    expect(notes()[1]).toMatchObject({ finie: true, statut: 500, taille: null });
    // attente dans la file : la seconde n'est partie qu'à la réponse de la première
    const [a, b] = lire<any[]>(`JOURNAL_REQUETES.slice(0, 2)`);
    expect(b.envoyee).toBeGreaterThanOrEqual(a.finie);
    await attendre(1100);
    lire(`repondre()`);
    await attendre();
  });

  test("au plus REQUETES_GARDEES, les plus anciennes oubliées", async () => {
    lire(`JOURNAL_REQUETES.length = 0; enAttente.length = 0;`);
    for (let i = 0; i < 160; i++) {
      lire(`$.get("/Membre.php?Pseudo=J${i}")`);
      lire(`repondre()`);
      await attendre();
    }
    expect(lire(`JOURNAL_REQUETES.length`)).toBe(lire(`REQUETES_GARDEES`));
    expect(lire(`JOURNAL_REQUETES[0].url`)).toBe("/Membre.php?Pseudo=J10");
  });
});

describe("TraceRecolte : étapes, requêtes de la page, texte exporté", () => {
  test("étapes datées depuis le clic, requêtes de la page jointes à la fin du calcul", async () => {
    // horloge de la page réglée par le test : d'autres fichiers de test remplacent performance.now
    lire(`window.VRAI_INSTANT = performance.now; window.INSTANT = 5000; performance.now = () => INSTANT;
      localStorage.clear(); JOURNAL_REQUETES.length = 0; enAttente.length = 0; TraceRecolte._ouvertes.clear();
      window.T = TraceRecolte.debut({ montant: 10000, trajet: 3877 });
      INSTANT += 4;
      $.get("/Ressources.php");
      TraceRecolte.noter(T, "/Ressources.php demandée");
      INSTANT += 30;`);
    lire(`repondre("x".repeat(2048))`);
    await attendre();
    lire(`TraceRecolte.terminer(T, "résultat écrit", { libres: 1200 });
      $.get("/Armee.php");
      TraceRecolte.noter(T, "convoi lancé (formulaire envoyé)");`);
    const t = lire<any>(`TraceRecolte.liste()[0]`);
    expect(t.etapes.map((e: any) => e.e)).toEqual([
      "clic sur un montant",
      "/Ressources.php demandée",
      "résultat écrit",
      "convoi lancé (formulaire envoyé)",
    ]);
    expect(t.etapes[2].ms).toBe(34);
    expect(t.fin).toBe(34);
    // la requête d'après la fin du calcul n'est pas jointe
    expect(t.requetes.map((r: any) => r.u)).toEqual(["/Ressources.php"]);
    expect(t.requetes[0]).toMatchObject({ s: 200, o: 2048, f: "lecture", dv: 0 });
    const texte = lire<string>(`TraceRecolte.texte()`);
    expect(texte).toContain("=== Clics sur un montant du Récapitulatif");
    expect(texte).toContain("1. GET /Ressources.php [lecture] : ajoutée +0,004 s (0 devant)");
    expect(texte).toContain("· 200 · 2 Ko");
    expect(texte).toContain('résultat écrit : {"libres":1200}');
    expect(texte).toContain("=== Journal de débug ===");
    lire(`repondre(); performance.now = VRAI_INSTANT;`);
    await attendre();
  });

  test("page quittée pendant le calcul : notée ; une trace terminée ne l'est pas", () => {
    lire(`localStorage.clear(); TraceRecolte._ouvertes.clear();
      window.A = TraceRecolte.debut({ montant: 1 });
      window.B = TraceRecolte.debut({ montant: 2 });
      TraceRecolte.terminer(B, "résultat écrit");
      window.dispatchEvent(new Event("pagehide"));`);
    const [b, a] = lire<any[]>(`TraceRecolte.liste()`);
    expect(a.etapes.map((e: any) => e.e)).toEqual([
      "clic sur un montant",
      "page quittée avant la fin du calcul",
    ]);
    expect(b.etapes.map((e: any) => e.e)).toEqual(["clic sur un montant", "résultat écrit"]);
    expect(lire<string>(`TraceRecolte.texte()`)).toContain(
      "Calcul : pas terminé (page quittée, ou encore en cours)",
    );
  });

  test("dix clics gardés au plus ; adresses de script masquées dans le texte", () => {
    lire(`localStorage.clear();
      for (let i = 0; i < 12; i++) TraceRecolte.terminer(TraceRecolte.debut({ montant: i }), "fin");
      TraceRecolte.noter(TraceRecolte.debut({ montant: 99 }), "note", "https://script.google.com/macros/s/AKfycbxINVENTE1234567890/exec");`);
    expect(lire(`TraceRecolte.liste().length`)).toBe(10);
    expect(lire(`TraceRecolte.liste()[0].contexte.montant`)).toBe(99);
    const texte = lire<string>(`TraceRecolte.texte()`);
    expect(texte).not.toContain("script.google.com");
    expect(texte).not.toContain("AKfycbxINVENTE");
  });
});
