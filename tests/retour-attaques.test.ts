import { describe, expect, test } from "bun:test";
import { creerPage } from "./harnais";

/**
 * Pages Armée et d'attaque, liste des attaques du jeu : date et heure de retour de chaque
 * attaque (demande du mainteneur, 21/11/2026, toujours affichées ; page
 * d'attaque signalée par un joueur le même jour : rien après un lancement). Les
 * survivantes sont de nouveau en garnison à l'arrivée de l'attaque (modèle de
 * TroupesDehors) : le retour est l'arrivée, datée. Sans Compte+ : sous la ligne,
 * qui n'a qu'un compte à rebours. Compte+ : rien, son détail donne déjà
 * « Arrivée à … », la même heure (doublon signalé par des joueurs le 05/12/2026).
 * Joueurs inventés.
 */
const page = creerPage(
  [
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/page/PartageChasses.js",
    "js/class/AttaqueLancee.js",
    "js/page/Attaquer.js",
  ],
  `var heure = moment("2026-11-21 23:00:00", "YYYY-MM-DD HH:mm:ss").valueOf();
   var Horloge = { maintenant: () => heure, serveur: () => moment(heure), serveurA: () => moment(heure) };
   var monProfil = { pseudo: "Moi" };`,
);

const ligne = (id: number, secondes: number, comptePlus: boolean) =>
  `- Vous allez attaquer <span class="gras"><a href="Membre.php?Pseudo=Cible${id}">Cible${id}</a>(<a href="classementAlliance.php?alliance=XYZ">XYZ</a>)</span> (Terrain de chasse) dans <span class="gras" id="attaque_${id}">x</span><script language="JavaScript">reste(${secondes}, "attaque_${id}");</script> - <a href="/Armee.php?annuler=${id}">Annuler</a><br />` +
  (comptePlus
    ? `<small><em> Troupes en attaques : 1 Jeune Soldate Naine.<br /> Arrivée à ${moment_(secondes)}</em></small><br/>`
    : "");
// heure d'arrivée écrite par le jeu en Compte+
function moment_(secondes: number) {
  const t = new Date(Date.UTC(2026, 10, 21, 23, 0, 0) + secondes * 1000);
  return `${String(t.getUTCHours()).padStart(2, "0")}h${String(t.getUTCMinutes()).padStart(2, "0")}`;
}

const afficher = (html: string) =>
  page.lire<{ texte: string; retours: string[] }>(`(() => {
    document.body.innerHTML = "<div id='liste'>" + ${JSON.stringify(html)} + "</div>";
    AttaqueLancee.afficherRetours($("#liste"));
    return {
      texte: $("#liste").text().replace(/\\s+/g, " "),
      retours: $(".o_retourAttaque").map((i, e) => $(e).text()).get(),
    };
  })()`);

describe("retour des attaques sur la liste du jeu", () => {
  test("Compte+ : rien, le détail du jeu donne déjà l'heure d'arrivée", () => {
    const html = `<h3>Attaque(s) en cours</h3>${ligne(7, 1800, true)}${ligne(8, 7200, true)}`;
    const r = afficher(html);
    expect(r.retours).toEqual([]);
    expect(r.texte).toContain("Arrivée à 23h30- Vous allez attaquer");
    // « Arrivée demain à 03h18 » (capture d'un joueur, 05/12/2026)
    const demain = afficher(
      `<h3>Attaque(s) en cours</h3>${ligne(7, 15480, true).replace("Arrivée à", "Arrivée demain à")}`,
    );
    expect(demain.retours).toEqual([]);
  });

  test("détail sans heure d'arrivée : le retour y est ajouté", () => {
    const r = afficher(
      `<h3>Attaque(s) en cours</h3>${ligne(7, 1800, true).replace(/<br \/> Arrivée à \d+h\d+/, "")}`,
    );
    expect(r.retours).toEqual(["Retour le 21 nov. à 23h30"]);
    expect(r.texte).toContain("1 Jeune Soldate Naine.Retour le 21 nov. à 23h30");
  });

  test("sans Compte+ : sous la ligne du compte à rebours", () => {
    const r = afficher(
      `<h3>Attaque(s) en cours</h3>${ligne(7, 3600, false)}${ligne(8, 90000, false)}`,
    );
    expect(r.retours).toEqual(["Retour le 22 nov. à 00h00", "Retour le 23 nov. à 00h00"]);
    // chaque retour suit sa propre ligne
    expect(r.texte).toMatch(
      /Cible7.*AnnulerRetour le 22 nov\. à 00h00- Vous allez attaquer.*Cible8/,
    );
  });

  test("renforts : rien", () => {
    const r = afficher(
      `<h3>Attaque(s) en cours</h3>- Des renforts arrivent dans <span class="gras" id="attaque_9">x</span><script>reste(600, "attaque_9");</script><br />`,
    );
    expect(r.retours).toEqual([]);
  });

  test("lue après coup, la ligne garde sa cible, son lieu et ses troupes", () => {
    afficher(`<h3>Attaque(s) en cours</h3>${ligne(7, 1800, true)}`);
    const l = page.lire<any>(
      `(({ cible, lieuNatif, troupesNatif, minuteJeu }) => ({ cible, lieuNatif, troupesNatif, jeu: minuteJeu && moment(minuteJeu).format("HH:mm") }))(AttaqueLancee.extraireLignes($("#liste"))[0])`,
    );
    expect(l).toEqual({
      cible: "Cible7",
      lieuNatif: "Terrain de chasse",
      troupesNatif: "1 Jeune Soldate Naine.",
      jeu: "23:30",
    });
  });
});

describe("retour des attaques sur la page d'attaque", () => {
  test("après un lancement, sans Compte+ : sous la ligne de la liste « Attaque(s) en cours »", () => {
    // page d'attaque relue après l'envoi (capture d'un joueur sans Compte+) :
    // plus d'armée à envoyer, la liste du jeu sous le formulaire
    const r = page.lire<string[]>(`(() => {
      document.body.innerHTML = "<div id='centre'><fieldset>Vous n'avez pas d'armée à envoyer. Vos troupes sont en marche.</fieldset>"
        + "<center><h3>Attaque(s) en cours</h3>" + ${JSON.stringify(ligne(7, 3600, false))} + "</center></div>";
      AttaqueLancee.afficherTableaux = () => {};
      Object.create(PageAttaquer.prototype).executer();
      return $(".o_retourAttaque").map((i, e) => $(e).text()).get();
    })()`);
    expect(r).toEqual(["Retour le 22 nov. à 00h00"]);
  });

  test("lignes séparées par deux sauts de ligne, comme la page du jeu", () => {
    const r = afficher(
      `<h3>Attaque(s) en cours</h3>${ligne(7, 1800, false)}<br />${ligne(8, 1830, false)}<br />`,
    );
    expect(r.retours).toEqual(["Retour le 21 nov. à 23h30", "Retour le 21 nov. à 23h30"]);
    expect(r.texte).toMatch(
      /Cible7.*AnnulerRetour le 21 nov\. à 23h30- Vous allez attaquer.*Cible8/,
    );
    const cp = afficher(
      `<h3>Attaque(s) en cours</h3>${ligne(7, 1800, true)}<br />${ligne(8, 1830, true)}<br />`,
    );
    expect(cp.retours).toEqual([]);
  });
});

describe("minute du RC des textes de la liste : arrivée à la seconde, arrondie à la minute au-dessus", () => {
  test("« Copier » d'une attaque : arrivée à hh:mm:01, copiée une fraction de seconde après la production de la page", () => {
    // page produite à 23:00:00 ; arrivée 23:05:01, RC 23h06
    const texte = page.lire<string>(`(() => {
      document.body.innerHTML = "<div id='liste'><h3>Attaque(s) en cours</h3>" + ${JSON.stringify(ligne(7, 301, false))} + "</div>";
      let l = AttaqueLancee.extraireLignes($("#liste"))[0];
      heure += 700;
      try { return AttaqueLancee.formatForum("Cible7", [{ ligne: l }]); } finally { heure -= 700; }
    })()`);
    expect(texte).toContain("Arrivée à 23h06");
  });
  test("renfort sans Compte+ : compté depuis la production de la page, pas depuis l'exécution du script", () => {
    // page produite à 23:00:00, script exécuté à 23:00:02 ; arrivée 23:04:59, RC 23h05
    const texte = page.lire<string>(`(() => {
      document.body.innerHTML = '<h3>Attaque(s) en cours</h3>- Des renforts arrivent dans <span class="gras" id="attaque_9">x</span><script>reste(299, "attaque_9");</script><br />';
      let serveurA = Horloge.serveurA;
      heure += 2000;
      Horloge.serveurA = () => moment(heure - 2000);
      try { AttaqueLancee.enrichirLignes(); return $("small em").text(); } finally { heure -= 2000; Horloge.serveurA = serveurA; }
    })()`);
    expect(texte).toBe("Arrivée à 23h05");
  });
});
