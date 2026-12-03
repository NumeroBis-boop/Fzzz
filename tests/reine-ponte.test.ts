import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { creerPage } from "./harnais";

/**
 * Page Reine sans Compte+ : formulaire de ponte (nombre, durée, nourriture,
 * curseur). Les id du jeu portent son numéro d'unité (typeUnite « unite10 »,
 * cout_temps10 : le Tank), pas le rang de NOM_UNITE (11). Signalement d'un
 * joueur (03/12/2026, autre serveur) : un Tank affichait le temps et la
 * nourriture de la Soldate d'élite (18h 42m 34s au lieu de 24 h, 44 de
 * nourriture), et le clic sur le sablier n'ouvrait aucun champ. Balisage
 * calqué sur la page Reine du jeu sans Compte+, unités et niveaux inventés.
 */
const CONTENT = readFileSync(join(import.meta.dir, "..", "public", "js", "content.js"), "utf8");
const constante = (nom: string) => new RegExp(`const ${nom} = \\[[^\\]]*\\];`).exec(CONTENT)![0];

const page = creerPage(
  [
    "js/lib/jquery-ui_1.12.1.js",
    "js/lib/moment-duration-format.js",
    "js/class/Utils.js",
    "js/class/Armee.js",
    "js/page/Reine.js",
  ],
  `${["NOM_UNITE", "NOM_UNITES", "TEMPS_UNITE", "COUT_UNITE"].map(constante).join("\n")}
   var monProfil = { getTDP: () => window.TDP || 0 };`,
  "https://s1.fourmizzz.fr/Reine.php",
);
const lire = <T = any>(e: string) => page.lire<T>(e);

// une ligne d'unité ; numero null : l'ouvrière (typeUnite « ouvriere », sans suffixe)
const ligne = (nom: string, numero: number | null, debloquee = true, type?: string) => {
  const s = numero == null ? "" : String(numero);
  const formulaire = `<form method="post" action="Reine.php"><input type="hidden" name="unePonte" value="oui"><input type="hidden" name="typeUnite" value="${type ?? (numero == null ? "ouvriere" : "unite" + numero)}"><table style="border-collapse:collapse;"><tbody><tr><td class="cout_ponte">
    <div><span id="bouton_cout_nombre${s}" title="Changer la Quantité"><img alt="Nombre"><span id="cout_nombre${s}" style="display:none">1</span></span><input type="tel" value="0" id="input_cout_nombre${s}" onkeyup="maj_cout_ponte('${s}');"></div>
    <input type="hidden" name="nombre_de_ponte" id="nombre_de_ponte${s}" value="1">
    <div><span id="bouton_cout_temps${s}"><img alt="Durée :"><span id="cout_temps${s}" style="display:inline-block;">1m 0s </span></span></div>
    <div><span id="bouton_cout_nourriture${s}"><img alt="Nourriture :"><span id="cout_nourriture${s}" style="display:inline-block;">5</span></span></div>
    </td><td class="td_icone_ponte"></td></tr></tbody></table></form>`;
  return `<tr class="ligneAmelioration"><td></td><td></td><td class="desciption_amelioration">${nom ? `<h2>${nom}</h2>` : ""}</td><td class="cout_amelioration">${debloquee ? formulaire : `<span id="cout_temps${s}">10m</span>`}</td></tr>`;
};

// ouvrière, JSN, Artilleuse et Tank débloqués ; les unités entre elles non
const PAGE = [
  ligne("Ouvrière", null),
  ligne("Jeune Soldate Naine", 1),
  ligne("Soldate Naine", 2, false),
  ligne("Naine d’Elite", 3, false),
  ligne("Jeune Soldate", 4, false),
  ligne("Soldate", 5, false),
  ligne("Concierge", 6, false),
  ligne("Artilleuse", 7),
  ligne("Artilleuse d’élite", 8, false),
  ligne("Soldate d’élite", 9, false),
  ligne("Tank", 10),
].join("");

const ouvrir = (tdp = 0) =>
  lire(`(() => {
    window.TDP = ${tdp};
    document.body.innerHTML = '<table>' + ${JSON.stringify(PAGE)} + '</table>';
    new PageReine({}).formulairePonte();
  })()`);
const texte = (id: string) => lire<string>(`$("#${id}").text().trim()`);
const saisir = (id: string, valeur: string) =>
  lire(`$("#${id}").val(${JSON.stringify(valeur)}).trigger("input")`);
const nombre = (s: string) => lire<string>(`$("#nombre_de_ponte${s}").val()`);

describe("temps et nourriture de chaque unité", () => {
  test("chaque bloc affiche les valeurs de son unité (Tank : 1 860 s et 100, pas la Soldate d'élite)", () => {
    ouvrir();
    expect([texte("cout_temps"), texte("cout_nourriture")]).toEqual(["1m", "5"]);
    expect([texte("cout_temps1"), texte("cout_nourriture1")]).toEqual(["5m", "16"]);
    expect([texte("cout_temps7"), texte("cout_nourriture7")]).toEqual(["24m", "30"]);
    expect([texte("cout_temps10"), texte("cout_nourriture10")]).toEqual(["31m", "100"]);
  });

  test("cas signalé : 5 015 621 Tanks à TdP 110, 24 h et 502 M de nourriture (pas 18h 42m 34s et 221 M)", () => {
    ouvrir(110);
    saisir("input_cout_nombre10", "5015621");
    expect(texte("cout_temps10")).toBe("23h 59m 59s");
    expect(texte("cout_nourriture10")).toBe("502 M");
    expect(nombre("10")).toBe("5015621");
  });
});

describe("champs de durée et de nourriture", () => {
  test("au suffixe de leur bouton, même quand une unité plus haut est bloquée", () => {
    ouvrir();
    for (const s of ["", "1", "7", "10"]) {
      expect(lire<number>(`$("#input_cout_temps${s}").length`)).toBe(1);
      expect(lire<number>(`$("#input_cout_nourriture${s}").length`)).toBe(1);
    }
    expect(lire<number>(`$("[id^='input_cout_temps']").length`)).toBe(4);
  });

  test("clic sur le sablier : le champ de durée s'ouvre à la place de la durée", () => {
    ouvrir();
    expect(lire<string>(`$("#input_cout_temps10").css("display")`)).toBe("none");
    lire(`$("#bouton_cout_temps10").trigger("click")`);
    expect(lire<string>(`$("#input_cout_temps10").css("display")`)).not.toBe("none");
    expect(lire<string>(`$("#cout_temps10").css("display")`)).toBe("none");
    expect(lire<string>(`$("#input_cout_temps10").val()`)).toBe("31m");
  });

  test("durée saisie : le nombre de cette unité seulement", () => {
    ouvrir();
    saisir("input_cout_temps10", "24h");
    // 86 400 s ÷ 1 860 s
    expect(nombre("10")).toBe("46");
    expect(texte("cout_nombre10")).toBe("46");
    expect(texte("cout_temps10")).toBe("24h");
    expect(nombre("1")).toBe("1");
    expect(nombre("7")).toBe("1");
    // curseur au cran le plus proche (crans de 16 : 1, 17, 33, 49…)
    expect(lire<number>(`$("#o_sliderPonte10").slider("value")`)).toBe(49);
  });

  test("nourriture saisie : le nombre et la durée de cette unité", () => {
    ouvrir();
    saisir("input_cout_nourriture10", "1 000");
    expect(nombre("10")).toBe("10");
    expect(texte("cout_temps10")).toBe("5h 10m");
    expect(texte("cout_nourriture10")).toBe("1 000");
  });
});

describe("uniteFormulaire", () => {
  const unite = (nom: string, type: string) =>
    lire<number>(`(() => {
      document.body.innerHTML = '<table>' + ${JSON.stringify(ligne(nom, 5, true, type))} + '</table>';
      return PageReine.uniteFormulaire($("form"));
    })()`);

  test("le nom de la ligne d'abord", () => {
    expect(unite("Tank", "unite7")).toBe(11);
    expect(unite("Concierge d’Élite", "unite1")).toBe(7);
  });

  test("sans nom : numéro d'unité du jeu (Tank d'élite 13, Concierge d'élite 14)", () => {
    expect(unite("", "ouvriere")).toBe(0);
    expect(unite("", "unite1")).toBe(1);
    expect(unite("", "unite7")).toBe(8);
    expect(unite("", "unite10")).toBe(11);
    expect(unite("", "unite11")).toBe(13);
    expect(unite("", "unite13")).toBe(12);
    expect(unite("", "unite14")).toBe(7);
    expect(unite("", "unite99")).toBe(-1);
  });
});
