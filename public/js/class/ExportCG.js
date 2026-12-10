// @ts-check
/*
 * ExportCG.js
 * Archive du chat général (CG) dans le Google Sheet « Suivi CG » du mainteneur :
 * au clic sur « Exporter le CG », les messages affichés sur la page sont envoyés
 * au script du fichier (google-sheet/suivi-cg.gs), qui n'ajoute que les absents.
 * Aucune requête au jeu : seule la page déjà affichée est lue.
 **********************************************************************/

// adresse du script et jeton : chrome.storage.local, par serveur, jamais dans le code
const CLE_EXPORT_CG = "fzzz_exportCg";
// demande du mainteneur (10/12/2026) : bouton montré à lui seul ; la protection
// du fichier est le jeton, pas ce filtre d'affichage
const JOUEURS_EXPORT_CG = ["doggybag"];
// l'horloge estime l'heure du serveur : un message daté jusqu'à une heure après elle
// est du jour (ou de l'année) en cours ; au-delà, de la veille (ou de l'année d'avant)
const MARGE_DATE_CG_MS = 3600 * 1000;
// messages par requête au script (le CG en affiche bien moins)
const ENVOI_CG_MAX = 1000;
const JOURNAL_CG = "Export du CG";

/**
 * @typedef {Object} MessageCG
 * @property {String} date « AAAA-MM-JJ HH:MM:SS », heure du serveur
 * @property {String} texte « Pseudo(ALLIANCE) : message »
 */

class ExportCG {
  /**
   * Bouton et réglages montrés à ce joueur (pseudo comparé sans la casse).
   *
   * @static
   * @method autorise
   * @param {String} [pseudo] joueur connecté par défaut
   * @return {Boolean}
   */
  static autorise(pseudo) {
    let p =
      pseudo === undefined ? (typeof monProfil == "object" && monProfil.pseudo) || "" : pseudo;
    return JOUEURS_EXPORT_CG.includes(String(p).trim().toLowerCase());
  }
  /**
   * Date complète d'une heure du CG : « HH:MM:SS » (messages du jour) ou
   * « JJ-MM HH:MM:SS » (jours d'avant), à l'heure du serveur. Le jour (ou
   * l'année) est le plus récent qui ne dépasse pas maintenant + une heure :
   * une page restée ouverte après minuit date ses messages de la veille, un
   * message de décembre lu en janvier est de l'année d'avant.
   *
   * @static
   * @method date
   * @param {String} heure texte de la page
   * @param {Number|Object} maintenant instant (ms) ou moment : Horloge.serveur()
   * @return {String} « AAAA-MM-JJ HH:MM:SS », ou "" si illisible
   */
  static date(heure, maintenant) {
    let m = /^\s*(?:(\d{1,2})-(\d{1,2})\s+)?(\d{1,2}):(\d{2}):(\d{2})\s*$/.exec(
      String(heure || ""),
    );
    if (!m) return "";
    // calcul sur l'heure affichée (jour, mois, heure à Paris), comme le jeu l'écrit :
    // les changements d'heure ne déplacent aucun message d'un jour à l'autre
    let n = moment(Number(maintenant));
    if (!n.isValid()) return "";
    let limite =
        Date.UTC(n.year(), n.month(), n.date(), n.hours(), n.minutes(), n.seconds()) +
        MARGE_DATE_CG_MS,
      [h, mi, s] = [Number(m[3]), Number(m[4]), Number(m[5])],
      // instant d'un jour qui existe au calendrier, ou null
      instant = (/** @type {Number} */ a, /** @type {Number} */ mo, /** @type {Number} */ j) => {
        if (h > 23 || mi > 59 || s > 59) return null;
        let t = Date.UTC(a, mo, j, h, mi, s),
          d = new Date(t);
        return d.getUTCFullYear() == a && d.getUTCMonth() == mo && d.getUTCDate() == j ? t : null;
      },
      candidats = [];
    if (m[1] === undefined) {
      // demain (horloge en retard juste avant minuit), aujourd'hui, hier
      for (let k = 1; k >= -1; k--) {
        let jour = new Date(Date.UTC(n.year(), n.month(), n.date() + k));
        candidats.push(instant(jour.getUTCFullYear(), jour.getUTCMonth(), jour.getUTCDate()));
      }
    } else {
      // jusqu'à 4 ans en arrière pour un 29-02
      for (let a = n.year() + 1; a >= n.year() - 4; a--)
        candidats.push(instant(a, Number(m[2]) - 1, Number(m[1])));
    }
    let t = candidats.find((x) => x !== null && x <= limite);
    return t === undefined ? "" : new Date(t).toISOString().slice(0, 19).replace("T", " ");
  }
  /**
   * Texte d'une ligne : « Pseudo(ALLIANCE) : message », ou « Pseudo : message »
   * sans alliance. Un message vide (image ou smiley seul) devient le texte
   * alternatif de ses images, sinon « [image] ».
   *
   * @static
   * @method texte
   * @param {String} pseudo
   * @param {String} alliance tag, "" sans alliance
   * @param {String} message texte du message, liens réduits à leur texte
   * @param {Array<String>} [alternatifs] textes alternatifs de ses images
   * @return {String}
   */
  static texte(pseudo, alliance, message, alternatifs = []) {
    let espaces = (/** @type {any} */ t) =>
        String(t == null ? "" : t)
          .replace(/\s+/g, " ")
          .trim(),
      corps = espaces(message) || alternatifs.map(espaces).filter(Boolean).join(" ") || "[image]",
      tag = espaces(alliance);
    return `${espaces(pseudo)}${tag ? `(${tag})` : ""} : ${corps}`;
  }
  /**
   * @static
   * @method reglage
   * @return {Promise<{adresse: String, jeton: String}>}
   */
  static reglage() {
    let c = Utils.cleServeur(CLE_EXPORT_CG),
      vide = { adresse: "", jeton: "" };
    try {
      return chrome.storage.local
        .get(c)
        .then((/** @type {Object} */ r) => {
          let v = r[c] || {};
          return { adresse: String(v.adresse || ""), jeton: String(v.jeton || "") };
        })
        .catch(() => vide);
    } catch (e) {
      return Promise.resolve(vide);
    }
  }
  /**
   * Garde l'adresse et le jeton ; une valeur vide efface les deux.
   *
   * @static
   * @method garder
   * @param {String} adresse
   * @param {String} jeton
   * @return {Promise<void>}
   */
  static garder(adresse, jeton) {
    let c = Utils.cleServeur(CLE_EXPORT_CG);
    try {
      return (
        adresse && jeton
          ? chrome.storage.local.set({ [c]: { adresse, jeton } })
          : chrome.storage.local.remove(c)
      ).catch(() => {});
    } catch (e) {
      return Promise.resolve();
    }
  }
  /**
   * Envoie les messages au script du fichier, par lots, l'un après l'autre.
   *
   * @static
   * @method envoyer
   * @param {Array<MessageCG>} messages
   * @return {Promise<{ajoutees: Number, doublons: Number}>} rejetée avec un message
   *   pour le joueur (lignes déjà ajoutées par les lots précédents comprises)
   */
  static envoyer(messages) {
    return ExportCG.reglage().then(({ adresse, jeton }) => {
      if (!ExportRapports.adresseValide(adresse) || !jeton)
        return Promise.reject(
          new Error(
            "adresse ou jeton du Google Sheet « Suivi CG » manquant (Préférences → Partage de données)",
          ),
        );
      let total = { ajoutees: 0, doublons: 0 },
        lots = [];
      for (let i = 0; i < messages.length; i += ENVOI_CG_MAX)
        lots.push(messages.slice(i, i + ENVOI_CG_MAX));
      return lots
        .reduce(
          (suite, lot) =>
            suite.then(() =>
              ExportRapports.requete(adresse, "POST", { cg: { jeton, messages: lot } }).then(
                (/** @type {any} */ r) => {
                  if (typeof r.ajoutees != "number")
                    return Promise.reject(new Error("réponse inattendue du script"));
                  total.ajoutees += r.ajoutees;
                  total.doublons += Number(r.doublons) || 0;
                },
              ),
            ),
          Promise.resolve(),
        )
        .then(
          () => total,
          (/** @type {any} */ e) =>
            Promise.reject(
              new Error(
                `${e && e.message ? e.message : "erreur inconnue"}${total.ajoutees ? ` (${total.ajoutees} ligne(s) déjà ajoutée(s))` : ""}`,
              ),
            ),
        );
    });
  }
}
