import { beforeEach, describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Google Sheet de l'alliance et site de suivi des convois sans réponse tous les
 * deux dans le gestionnaire de scripts (AccesSites, fin de Journal.js) : le
 * joueur est prévenu une fois par jour du serveur que l'« Accès aux sites » du
 * gestionnaire est une piste. Une réponse efface l'échec de son site ; un délai
 * dépassé ou une requête refusée ne compte pas.
 */
const page = creerPage(
  ["js/class/Utils.js", "js/class/ExportRapports.js", "js/class/OuafSuivi.js"],
  `var TOAST_INFO = {}, TOAST_WARNING = { icon: "warning" }, TOAST_ERROR = {}, TOAST_SUCCESS = {};
   var JOUR = "2026-12-17 10:00";
   var Horloge = {
     serveur: () => moment(JOUR, "YYYY-MM-DD HH:mm"),
     maintenant: () => moment(JOUR, "YYYY-MM-DD HH:mm").valueOf(),
   };
   var GM_info = { scriptHandler: "Violentmonkey", version: "2.31.0" };`,
);
const lire = <T = any>(e: string) => page.lire<T>(e);

const ECHEC = `{ erreur: "reseau", detail: "statut 0" }`;
const REPONSE = `{ ok: true, statut: 200, donnees: {} }`;

// réponses du gestionnaire de scripts : au Google Sheet, au site de suivi
const repondre = (sheet: string, site: string) =>
  lire(`(() => {
    window.chrome = {
      storage: { local: { get: () => Promise.resolve({ fzzz_ouafCode: "x", fzzz_siteConvoisAccepte: "http://convois.invalid" }) } },
      runtime: { sendMessage: (m) => Promise.resolve(m.type == "fzzz_sheet" ? (${sheet}) : (${site})) },
    };
  })()`);
const sheet = (r: string) => {
  repondre(r, REPONSE);
  return lire<Promise<unknown>>(
    `ExportRapports.requete("https://script.google.com/macros/s/AKfyc_essai/exec", "POST", { relevesAnonymes: { joueur: "Alpha" } }).catch(() => 0)`,
  );
};
const site = (r: string) => {
  repondre(REPONSE, r);
  return lire<Promise<unknown>>(
    `(ouafPanne = 0, OuafSuivi.requete("GET", "/api/mes").catch(() => 0))`,
  );
};
const avis = () => lire<any[]>(`toasts`);

beforeEach(() => {
  lire(`(() => {
    localStorage.clear();
    localStorage.setItem("fzzz_reglagesAlliance", JSON.stringify({ lu: 0, section: true, sujet: true, reglages: { siteConvois: "http://convois.invalid" } }));
    JOUR = "2026-12-17 10:00";
    GM_info = { scriptHandler: "Violentmonkey", version: "2.31.0" };
    document.documentElement.classList.remove("o_origineGenerale");
    window.toasts = [];
    $.toast = (o) => toasts.push(o);
    Journal.installer();
    Journal.vider();
  })()`);
});

describe("Google Sheet et site de suivi sans réponse", () => {
  test("les deux le même jour : un avis, une seule fois ce jour-là", async () => {
    await sheet(ECHEC);
    expect(avis()).toHaveLength(0);
    await site(ECHEC);
    expect(avis()).toHaveLength(1);
    const a = avis()[0];
    expect(a.heading).toBe("Google Sheet et site de suivi injoignables");
    expect(a.icon).toBe("warning");
    expect(a.hideAfter).toBe(false);
    expect(a.text).toContain("Piste probable : Violentmonkey n'a accès qu'au jeu.");
    expect(a.text).toContain(
      "(chrome://extensions) → « Détails » de Violentmonkey → « Accès aux sites » → « Sur tous les sites »",
    );
    expect(a.text).toContain("un antivirus ou ton réseau (travail, école)");
    // les erreurs de chaque requête restent notées comme avant
    const notes = lire<any[]>(`Journal.entrees()`);
    expect(
      notes.some((n) => n.m == "stats des membres : le script du Google Sheet ne répond pas"),
    ).toBe(true);
    expect(notes.some((n) => n.s == "Suivi des convois" && n.n == "erreur")).toBe(true);
    expect(notes.find((n) => n.s == "Accès aux sites")).toMatchObject({ n: "info" });
    // d'autres échecs le même jour : pas de nouvel avis
    await site(ECHEC);
    await sheet(ECHEC);
    expect(avis()).toHaveLength(1);
  });

  test("le site d'abord, puis le Sheet : même avis", async () => {
    await site(ECHEC);
    await sheet(ECHEC);
    expect(avis()).toHaveLength(1);
  });

  test("le lendemain : de nouveau prévenu, une fois les deux échecs revus", async () => {
    await sheet(ECHEC);
    await site(ECHEC);
    lire(`JOUR = "2026-12-18 08:00"`);
    await sheet(ECHEC);
    expect(avis()).toHaveLength(1);
    await site(ECHEC);
    expect(avis()).toHaveLength(2);
  });

  test("échecs de deux jours différents : pas d'avis", async () => {
    await sheet(ECHEC);
    lire(`JOUR = "2026-12-18 08:00"`);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
  });

  test("une réponse efface l'échec de son site, même une erreur du serveur", async () => {
    await sheet(ECHEC);
    await sheet(REPONSE);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
    await site(`{ ok: false, statut: 503, donnees: {} }`);
    await sheet(ECHEC);
    expect(avis()).toHaveLength(0);
    // erreur renvoyée par le script lui-même : il a répondu
    await sheet(`{ ok: true, statut: 200, donnees: { erreur: "requête invalide" } }`);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
  });

  test("délai dépassé, accès refusé par l'extension, requête invalide : pas comptés", async () => {
    await sheet(`{ erreur: "reseau", detail: "sans réponse après 60 s", delai: true }`);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
    lire(`localStorage.removeItem("fzzz_accesSites")`);
    await site(`{ erreur: "delai" }`);
    await sheet(ECHEC);
    expect(avis()).toHaveLength(0);
    lire(`localStorage.removeItem("fzzz_accesSites")`);
    await sheet(`{ erreur: "permission" }`);
    await site(`{ erreur: "requete" }`);
    await sheet(`{ erreur: "requete" }`);
    await site(`{ erreur: "permission" }`);
    expect(avis()).toHaveLength(0);
  });

  test("extension du navigateur (pas de gestionnaire de scripts) : rien", async () => {
    lire(`GM_info = undefined`);
    await sheet(ECHEC);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
    expect(lire(`localStorage.getItem("fzzz_accesSites")`)).toBeNull();
  });

  test("« Toutes les pages » décochée : noté au journal, sans avis", async () => {
    lire(`document.documentElement.classList.add("o_origineGenerale")`);
    await sheet(ECHEC);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
    expect(lire<any[]>(`Journal.entrees()`).find((n) => n.s == "Accès aux sites").m).toContain(
      "pas d'avis : extension coupée sur toutes les pages",
    );
  });

  test("gestionnaire sans nom : texte générique", () => {
    lire(`GM_info = {}`);
    const t = lire<string>(`AccesSites.texte()`);
    expect(t).toContain("Piste probable : ton gestionnaire de scripts n'a accès qu'au jeu.");
    expect(t).toContain("« Détails » de ce gestionnaire");
    lire(`GM_info = { scriptHandler: "Tamper<b>monkey" }`);
    expect(lire<string>(`AccesSites.texte()`)).toContain("Tamper&lt;b&gt;monkey n'a accès");
  });

  test("horloge illisible : la requête échoue comme avant, sans erreur de plus", async () => {
    lire(`Horloge.serveur = () => { throw new Error("pas d'horloge"); }`);
    await sheet(ECHEC);
    await site(ECHEC);
    expect(avis()).toHaveLength(0);
    lire(`Horloge.serveur = () => moment(JOUR, "YYYY-MM-DD HH:mm")`);
  });
});
