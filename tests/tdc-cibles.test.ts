import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * TdC des cibles hors alliance des floods partagés (demande du mainteneur,
 * 03/12/2026) : le TdC relevé au lancement d'un flood ne compte ni les floods
 * arrivés depuis ni les chasses de la cible ; il est lu sur sa page de membre à
 * l'ouverture de la page qui simule, une fois par page. Joueurs inventés.
 */
const page = creerPage(
  ["js/class/Utils.js", "js/page/PartageChasses.js"],
  `
  var heure = moment("2026-12-03 21:00:20", "YYYY-MM-DD HH:mm:ss").valueOf();
  var Horloge = { maintenant: () => heure, serveur: () => moment(heure), clic: () => moment(heure) };
  var monProfil = { pseudo: "Moi" };
`,
);

const profil = (tdc: string) =>
  `<html><body><center><h2>Cible</h2></center><div class='boite_membre'><table class='tableau_score'><tr><th>Classement</th><th>Score</th></tr><tr><td>Terrain de chasse</td><td>${tdc}</td></tr></table></div></body></html>`;
const ligne = (pseudo: string, terrain: string) =>
  `<tr><td><img alt="Actif"></td><td>1</td><td>Membre</td><td><a href="Membre.php?Pseudo=${pseudo}">${pseudo}</a></td><td></td><td>${terrain}</td><td></td><td>50</td><td>90</td><td>ok</td><td></td><td></td></tr>`;
const MEMBRES = `<html><body><div id="alliance"><table id="tabMembresAlliance">${ligne("Moi", "300 000")}${ligne("Lanceur", "200 000")}</table></div></body></html>`;

const flood = (
  cible: string,
  date: string,
  id: number,
  lanceur = "Lanceur",
  tdcCible = 200000,
) => ({
  date,
  cible,
  unites: 30000,
  terrain: 30000,
  tdcCible,
  id,
  lanceur,
});

// pages du jeu simulées : Membre.php selon PAGES (absente : erreur réseau)
function preparer(pages: Record<string, string>) {
  page.lire(`(() => {
    TDC_CIBLES_LUS.clear();
    localStorage.clear();
    window.PAGES = ${JSON.stringify(pages)};
    window.LUES = [];
    $.get = (url) => {
      let adresse = String(url).replace(location.origin, "");
      LUES.push(adresse);
      if (adresse == "/alliance.php?Membres") return Promise.resolve(${JSON.stringify(MEMBRES)});
      let m = adresse.match(/^\\/Membre\\.php\\?Pseudo=(.*)$/);
      if (m && decodeURIComponent(m[1]) in PAGES) return Promise.resolve(PAGES[decodeURIComponent(m[1])]);
      return Promise.reject({ status: 0 });
    };
  })()`);
}

describe("lireTdcProfil", () => {
  test("TdC du tableau des scores de la page de membre", () => {
    expect(page.lire(`PartageChasses.lireTdcProfil(${JSON.stringify(profil("123 456"))})`)).toBe(
      123456,
    );
  });

  test("joueur inconnu ou page de connexion : null", () => {
    expect(
      page.lire(`PartageChasses.lireTdcProfil("<p>Aucun joueurs avec le pseudo Bidule</p>")`),
    ).toBeNull();
    expect(
      page.lire(`PartageChasses.lireTdcProfil("<html><body>Connexion</body></html>")`),
    ).toBeNull();
  });
});

describe("tdcCibles", () => {
  test("cibles des floods à venir seulement, hors TdC déjà connus (casse ignorée), une lecture par cible", async () => {
    preparer({ Dehors: profil("80 000"), Loin: profil("45 000") });
    const tdc = await page.lire(`PartageChasses.tdcCibles(
      { chasses: {}, floods: [
        ${JSON.stringify(flood("Dehors", "2026-12-03 23:17", 1))},
        ${JSON.stringify(flood("dehors", "2026-12-03 23:30", 2))},
        ${JSON.stringify(flood("Loin", "2026-12-03 22:00", 3, "Moi"))},
        ${JSON.stringify(flood("Arrive", "2026-12-03 21:00", 4))},
        ${JSON.stringify(flood("moi", "2026-12-03 22:30", 5))},
      ] },
      { Moi: 300000, Lanceur: 200000 },
    )`);
    expect(tdc).toEqual({ Dehors: 80000, Loin: 45000 });
    // « Arrive » : flood de la minute en cours, déjà arrivé (dans le TdC actuel)
    expect(page.lire(`LUES`)).toEqual(["/Membre.php?Pseudo=Dehors", "/Membre.php?Pseudo=Loin"]);
  });

  test("parmi : seulement les cibles demandées", async () => {
    preparer({ Dehors: profil("80 000"), Loin: profil("45 000") });
    const tdc = await page.lire(`PartageChasses.tdcCibles(
      { chasses: {}, floods: [${JSON.stringify(flood("Dehors", "2026-12-03 23:17", 1))}, ${JSON.stringify(flood("Loin", "2026-12-03 22:00", 3))}] },
      {},
      ["loin"],
    )`);
    expect(tdc).toEqual({ Loin: 45000 });
  });

  test("une fois par page : la page d'une cible n'est pas relue, une page illisible l'est", async () => {
    preparer({ Dehors: profil("80 000") });
    const d = `{ chasses: {}, floods: [${JSON.stringify(flood("Dehors", "2026-12-03 23:17", 1))}, ${JSON.stringify(flood("Perdu", "2026-12-03 23:20", 2))}] }`;
    expect(await page.lire(`PartageChasses.tdcCibles(${d}, {})`)).toEqual({ Dehors: 80000 });
    expect(await page.lire(`PartageChasses.tdcCibles(${d}, {})`)).toEqual({ Dehors: 80000 });
    expect(page.lire(`LUES`)).toEqual([
      "/Membre.php?Pseudo=Dehors",
      "/Membre.php?Pseudo=Perdu",
      "/Membre.php?Pseudo=Perdu",
    ]);
  });

  test("retenirTdc : TdC lu par un autre module de la page, sans requête", async () => {
    preparer({});
    page.lire(`PartageChasses.retenirTdc("Dehors", 70000)`);
    expect(
      await page.lire(
        `PartageChasses.tdcCibles({ chasses: {}, floods: [${JSON.stringify(flood("dehors", "2026-12-03 23:17", 1))}] }, {})`,
      ),
    ).toEqual({ dehors: 70000 });
    expect(page.lire(`LUES`)).toEqual([]);
  });
});

describe("completer et simuler : le TdC lu remplace celui du lancement", () => {
  // Lanceur (200 000) floode Dehors à 23h17 avec 30 000 unités ; TdC de Dehors
  // relevé au lancement : 200 000. Dehors est maintenant à 90 000 (floods
  // arrivés depuis) : sous la moitié du TdC de Lanceur, le flood ne prend rien
  const d = {
    chasses: {},
    floods: [flood("Dehors", "2026-12-03 23:17", 1), flood("Moi", "2026-12-03 23:30", 2)],
  };
  const simuler = (pages: Record<string, string>) => {
    preparer(pages);
    return page.lire<
      Promise<any>
    >(`PartageChasses.completer(${JSON.stringify(d)}, ["Moi"]).then(({ d, tdc }) => ({
      tdc,
      prises: PartageChasses.simuler(d, PartageChasses.tdcConnus(tdc, { Moi: 300000 })).evenements.map((e) => [e.cible, e.prise, e.statut]),
    }))`);
  };

  test("page de Dehors lue : hors portée à l'impact", async () => {
    const r = await simuler({ Dehors: profil("90 000") });
    expect(r.tdc).toEqual({ Dehors: 90000, Moi: 300000, Lanceur: 200000 });
    expect(r.prises).toEqual([
      ["Dehors", 0, "portee"],
      ["Moi", 30000, "ok"],
    ]);
    expect(page.lire(`LUES`)).toEqual(["/alliance.php?Membres", "/Membre.php?Pseudo=Dehors"]);
  });

  test("page illisible : TdC relevé au lancement, comme avant", async () => {
    const r = await simuler({});
    expect(r.prises).toEqual([
      ["Dehors", 30000, "ok"],
      ["Moi", 30000, "ok"],
    ]);
  });
});
