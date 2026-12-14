// @ts-check
/*
 * Simulateur.js
 * Page « Simulateur de combat » du jeu (simulateur.php) : en bas du résultat,
 * la réplique du défenseur et ce qui la décide.
 **********************************************************************/

// Réplique du défenseur (aide du jeu « Les Combats », essais du mainteneur au
// simulateur du 14/12/2026) : réduite seulement quand l'attaque tue toute la
// défense au premier tour, selon ses dégâts (bonus d'armes compris) rapportés à
// la vie de la défense hors bonus (sans bouclier, dôme ni loge). Au-dessus du
// seuil, strictement : 1,5 fois tout juste a donné 100 % ; 2 et 3 non essayés
// tout juste, les dégâts rendus tranchent alors (libelle).
const PALIERS_REPLIQUE = [
  [3, 0.1],
  [2, 0.3],
  [1.5, 0.5],
];
// écart toléré entre les dégâts rendus et défense × réplique (arrondis du jeu)
const ECART_REPLIQUE = 0.02;

/**
 * @typedef {Object} RepliqueSimulee
 * @property {Number} taux réplique de la règle : 1, 0,5, 0,3 ou 0,1
 * @property {Number|null} lu réplique des dégâts rendus, null s'ils ne collent à aucune
 * @property {Number} mesure dégâts rendus / défense de base
 * @property {Number} degats dégâts de base rendus au premier tour
 * @property {Number} defense défense de base des troupes en défense
 * @property {Number} attaque dégâts de l'attaque au premier tour, bonus compris
 * @property {Number} vie vie hors bonus des troupes en défense
 * @property {Boolean} tuee toute la défense tuée au premier tour
 * @property {Number} tues unités en défense tuées au premier tour
 * @property {Number} nombre unités en défense
 * @property {Number} seuil multiple de la vie dépassé (1,5 quand aucun)
 * @property {Number} tours
 */

/**
 * @class PageSimulateur
 */
class PageSimulateur {
  /**
   * Ajoute la réplique du défenseur sous le résultat (après l'expérience).
   *
   * @static
   * @method executer
   * @return {Boolean} ligne ajoutée
   */
  static executer() {
    let titre = $("h2")
      .filter((i, e) => /^Message que recevrait/i.test($(e).text().trim()))
      .get(0);
    if (!titre) return false;
    let noeuds = PageSimulateur.resultat(titre),
      r = PageSimulateur.replique(
        noeuds.map((n) => (n.nodeName == "BR" ? "\n" : n.textContent || "")).join(""),
      );
    if (!r) return false;
    $(noeuds[noeuds.length - 1]).after(
      `<div class='o_simuReplique'>${PageSimulateur.libelle(r)}</div>`,
    );
    if (r.lu !== r.taux)
      Journal.erreur(
        "Simulateur",
        "réplique du défenseur différente de la règle",
        `règle ${100 * r.taux} %, dégâts rendus ${Utils.decimal(100 * r.mesure, 1)} % de la défense, ` +
          `défense ${r.tuee ? "" : "non "}tuée au 1er tour, attaque / vie hors bonus ` +
          `${Utils.decimal(r.attaque / r.vie, 4)}, ${r.tours} tour(s)`,
      );
    return true;
  }
  /**
   * Nœuds du résultat, du titre à la fin du texte (bloc « Bas » du jeu exclu).
   *
   * @static
   * @method resultat
   * @param {Element} titre <h2> « Message que recevrait … »
   * @return {Array<ChildNode>}
   */
  static resultat(titre) {
    let noeuds = [];
    for (let n = titre.nextSibling; n; n = n.nextSibling) {
      if (n.nodeType == 1 && !/^(BR|STRONG|B|SPAN|EM|I|A|IMG|FONT)$/.test(n.nodeName)) break;
      noeuds.push(n);
    }
    return noeuds;
  }
  /**
   * Réplique du défenseur d'après le résultat : la règle (PALIERS_REPLIQUE),
   * et celle que donnent ses dégâts de base au premier tour sur la défense de
   * base de ses troupes : il réplique avec toutes les troupes du début du
   * tour, même celles que l'attaquant vient de tuer (100 000 Soldates Naines
   * toutes tuées, 400 000 dégâts rendus).
   *
   * @static
   * @method replique
   * @param {String} texte texte du résultat, sauts de ligne compris
   * @return {RepliqueSimulee|null}
   */
  static replique(texte) {
    let t = ExportRapports.espaces(texte),
      troupes = ExportRapports.troupes(t, "défense");
    if (!troupes) return null;
    let armee = new Armee();
    armee.parseArmee(troupes);
    let defense = armee.getBaseDef(),
      vie = armee.getBaseVie(),
      nombre = armee.getSommeUnite(),
      N = EXPORT_NOMBRE,
      coups = [
        ...t.matchAll(
          new RegExp(
            `(Vous infligez|ennemie inflige)\\s+${N}\\(\\s*\\+\\s*${N}\\)\\s*d[ée]g[âa]ts[^.]*?(?:tuez|en tue)\\s+${N}`,
            "g",
          ),
        ),
      ];
    if (!(defense > 0) || !(vie > 0) || coups.length < 2) return null;
    // à chaque tour l'attaquant frappe le premier, quel que soit le camp du message
    let premier = coups[0],
      riposte = coups.find((c) => c[1] != premier[1]);
    if (!riposte) return null;
    let attaque = ExportRapports.nombre(premier[2]) + ExportRapports.nombre(premier[3]),
      tues = ExportRapports.nombre(premier[4]),
      tuee = tues >= nombre,
      palier = tuee ? PALIERS_REPLIQUE.find(([seuil]) => attaque > seuil * vie) : undefined,
      degats = ExportRapports.nombre(riposte[2]),
      ecart = (/** @type {Number} */ f) => Math.abs(degats - defense * f),
      proche = [1, ...PALIERS_REPLIQUE.map((p) => p[1])].sort((a, b) => ecart(a) - ecart(b))[0];
    return {
      taux: palier ? palier[1] : 1,
      lu: ecart(proche) <= Math.max(1, ECART_REPLIQUE * defense * proche) ? proche : null,
      mesure: degats / defense,
      degats,
      defense,
      attaque,
      vie,
      tuee,
      tues,
      nombre,
      seuil: palier ? palier[0] : PALIERS_REPLIQUE[PALIERS_REPLIQUE.length - 1][0],
      tours: coups.filter((c) => c[1] == premier[1]).length,
    };
  }
  /**
   * La réplique et sa raison ; quand les dégâts rendus contredisent la règle,
   * ce sont eux qui sont affichés (le jeu a calculé le combat).
   *
   * @static
   * @method libelle
   * @param {RepliqueSimulee} r
   * @return {String} HTML
   */
  static libelle(r) {
    let nb = (/** @type {Number} */ n) => Utils.decimal(n, 1, true),
      pourcent = (/** @type {Number} */ f) => nb(100 * f) + " %",
      accord = r.lu === r.taux,
      valeur = accord
        ? pourcent(r.taux)
        : r.lu != null
          ? pourcent(r.lu)
          : "≈ " + pourcent(r.mesure),
      vie = `${nb(r.seuil)} fois la vie de la défense hors bonus (sans bouclier, dôme ni loge)`,
      raison;
    if (!accord)
      raison =
        `Lue dans les dégâts rendus au 1er tour (${nb(r.degats)} pour ${nb(r.defense)} points de défense). ` +
        `La règle donnait ${pourcent(r.taux)} : écart noté dans le journal de débug.`;
    else if (!r.tuee)
      raison = `L'attaque ne tue pas toute la défense au 1er tour (${nb(r.tues)} sur ${nb(r.nombre)}) : pas de réduction.`;
    else if (r.taux == 1)
      raison =
        `L'attaque tue toute la défense au 1er tour, mais ses dégâts (bonus d'armes compris) ne dépassent pas ` +
        `${vie} : ${nb(r.attaque)} ≤ ${nb(r.seuil * r.vie)}.`;
    else
      raison =
        `L'attaque tue toute la défense au 1er tour et ses dégâts (bonus d'armes compris) dépassent ` +
        `${vie} : ${nb(r.attaque)} > ${nb(r.seuil * r.vie)}.`;
    let chaqueTour = accord && !r.tuee && r.tours > 1 ? ", à chaque tour" : "";
    return `<div>Réplique du défenseur${chaqueTour} : <strong>${valeur}</strong></div><div>${raison}</div>`;
  }
}
