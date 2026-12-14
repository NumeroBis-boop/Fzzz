// @ts-check
/*
 * Simulateur.js
 * Page « Simulateur de combat » du jeu (simulateur.php) : sous le résultat, la
 * réplique du défenseur.
 **********************************************************************/

// part de la défense de ses troupes que le défenseur rend en dégâts (mainteneur,
// 14/12/2026 : 100, 30 ou 10 %) ; le jeu calcule le combat sur son serveur et ne
// dit pas sa règle : la réplique est lue dans le résultat qu'il affiche
const REPLIQUES_DEFENSEUR = [1, 0.3, 0.1];
// écart toléré entre les dégâts du résultat et défense × réplique (arrondis du jeu)
const ECART_REPLIQUE = 0.02;

/**
 * @class PageSimulateur
 */
class PageSimulateur {
  /**
   * Ajoute la réplique du défenseur après la conclusion du résultat.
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
      replique = PageSimulateur.replique(
        noeuds.map((n) => (n.nodeName == "BR" ? "\n" : n.textContent || "")).join(""),
      );
    if (!replique) return false;
    $(PageSimulateur.place(noeuds)).after(
      `<div class='o_simuReplique'>${PageSimulateur.libelle(replique)}</div>`,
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
   * Nœud après lequel poser la ligne : le saut de ligne qui suit la conclusion
   * (« Vous avez gagné cette bataille ! », en gras), sinon la fin du résultat.
   *
   * @static
   * @method place
   * @param {Array<ChildNode>} noeuds
   * @return {ChildNode}
   */
  static place(noeuds) {
    // les nombres des tours sont aussi en gras
    let conclusion = noeuds.findIndex(
      (n) => n.nodeName == "STRONG" && !/\d/.test(n.textContent || ""),
    );
    if (conclusion >= 0) {
      let saut = noeuds.findIndex((n, i) => i > conclusion && n.nodeName == "BR");
      return noeuds[saut >= 0 ? saut : conclusion];
    }
    return noeuds[noeuds.length - 1];
  }
  /**
   * Réplique du défenseur au premier tour : ses dégâts de base dans le résultat
   * sur la défense de base de ses troupes (« Troupes en défense »). Il réplique
   * avec toutes les troupes du début du tour, même celles que l'attaquant vient
   * de tuer (résultat du jeu du 14/12/2026 : 100 000 Soldates Naines toutes
   * tuées, 400 000 dégâts rendus). Aux tours suivants, ses troupes dépendent
   * de l'ordre dans lequel le jeu les tue, que le résultat ne donne pas.
   *
   * @static
   * @method replique
   * @param {String} texte texte du résultat, sauts de ligne compris
   * @return {{degats: Number, defense: Number, taux: Number|null, mesure: Number, tours: Number}|null}
   *         taux : 1, 0,3 ou 0,1 ; null si les dégâts ne correspondent à aucun
   */
  static replique(texte) {
    let t = ExportRapports.espaces(texte),
      troupes = ExportRapports.troupes(t, "défense");
    if (!troupes) return null;
    let armee = new Armee();
    armee.parseArmee(troupes);
    let defense = armee.getBaseDef(),
      N = EXPORT_NOMBRE,
      coups = [
        ...t.matchAll(
          new RegExp(
            `(Vous infligez|ennemie inflige)\\s+${N}\\(\\s*\\+\\s*${N}\\)\\s*d[ée]g[âa]ts`,
            "g",
          ),
        ),
      ];
    if (!(defense > 0) || coups.length < 2) return null;
    // à chaque tour l'attaquant frappe le premier, quel que soit le camp du message
    let attaquant = coups[0][1],
      riposte = coups.find((c) => c[1] != attaquant);
    if (!riposte) return null;
    let degats = ExportRapports.nombre(riposte[2]),
      ecart = (/** @type {Number} */ f) => Math.abs(degats - defense * f),
      proche = REPLIQUES_DEFENSEUR.slice().sort((a, b) => ecart(a) - ecart(b))[0];
    return {
      degats,
      defense,
      taux: ecart(proche) <= Math.max(1, ECART_REPLIQUE * defense * proche) ? proche : null,
      mesure: degats / defense,
      tours: coups.filter((c) => c[1] == attaquant).length,
    };
  }
  /**
   * @static
   * @method libelle
   * @param {{degats: Number, defense: Number, taux: Number|null, mesure: Number, tours: Number}} r
   * @return {String} HTML
   */
  static libelle(r) {
    let valeur =
        r.taux != null
          ? numeral(100 * r.taux).format() + " %"
          : "≈ " + Utils.decimal(100 * r.mesure, 0) + " %",
      detail = `${numeral(r.degats).format()} dégâts de base pour ${numeral(r.defense).format()} points de défense`;
    return (
      `Réplique du défenseur${r.tours > 1 ? " au 1er tour" : ""} : <strong>${valeur}</strong> ` +
      `(${detail}${r.taux == null ? " : ni 100, ni 30, ni 10 %" : ""})`
    );
  }
}
