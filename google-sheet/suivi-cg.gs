/*
 * Archive du chat général (CG) dans le Google Sheet « Suivi CG ».
 *
 * L'Extension OUAF envoie les messages affichés sur la page du CG, au clic sur
 * « Exporter le CG » : {cg: {jeton, messages: [{date: "AAAA-MM-JJ HH:MM:SS", texte}]}}.
 * Un message déjà dans l'onglet « CG » (même date à la seconde et même texte,
 * espaces multiples comptés comme un seul) n'est pas ajouté. L'onglet est rangé
 * du plus récent (ligne 2) au plus ancien ; trié autrement à la main, il est
 * remis dans cet ordre au prochain export.
 *
 * Installation, par le propriétaire du fichier :
 *  1. Extensions → Apps Script ; remplacer le contenu de Code.gs par ce fichier,
 *     Enregistrer.
 *  2. Choisir creerJeton dans la liste des fonctions, Exécuter, autoriser ; le
 *     jeton s'affiche dans le journal d'exécution (propriété JETON_CG du script,
 *     jamais dans ce fichier). Sans lui, tout envoi est refusé.
 *  3. Déployer → Nouveau déploiement → type « Application Web » ;
 *     « Exécuter en tant que : moi », « Qui a accès : Tout le monde ».
 *  4. Copier l'adresse de l'application (…/exec) et le jeton dans l'extension :
 *     Préférences → Partage de données, section « Archive du chat général (CG) »,
 *     Enregistrer puis Tester.
 * Après une modification de ce code : Enregistrer, puis Déployer → Gérer les
 * déploiements → modifier → Version : Nouvelle version (l'adresse ne change
 * pas). L'adresse ouverte dans le navigateur montre alors la nouvelle
 * « version ».
 *
 * Historique : importerHistorique(), à lancer à la main, ajoute à « CG » les
 * lignes de l'onglet « Import » (CSV importé : Date et heure, Texte), avec le
 * même dédoublonnage. L'onglet « Import » peut ensuite être supprimé.
 *
 * Les dates sont écrites et relues dans le fuseau du fichier : la case montre
 * l'heure du serveur envoyée, quel que soit ce fuseau.
 */

var ONGLET_CG = "CG";
var ONGLET_IMPORT = "Import";
var TITRES_CG = ["Date et heure", "Texte"];
var FORMAT_DATE_CG = "dd/MM/yyyy HH:mm:ss";
var PROPRIETE_JETON = "JETON_CG";
// Google Sheets : 50 000 caractères au plus par case
var TEXTE_CG_MAX = 49000;
var MESSAGES_CG_MAX = 5000;
var ATTENTE_VERROU = 30000;
// rendue par doGet : ouvrir l'adresse du script dans le navigateur montre le code déployé
var VERSION_SCRIPT = "suivi-cg 2026-12-10.2";

function doGet() {
  var classeur = SpreadsheetApp.getActiveSpreadsheet();
  return reponseJson({
    ok: true,
    fichier: classeur.getName(),
    version: VERSION_SCRIPT,
    fuseau: classeur.getSpreadsheetTimeZone(),
    cg: true,
    jeton: !!jetonAttendu(),
  });
}

function doPost(e) {
  var d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (err) {
    return reponseJson({ erreur: "requête illisible" });
  }
  if (!d || typeof d.cg != "object" || !d.cg) return reponseJson({ erreur: "requête invalide" });
  var attendu = jetonAttendu();
  if (!attendu)
    return reponseJson({
      erreur: "jeton absent des propriétés du script (" + PROPRIETE_JETON + ")",
    });
  if (d.cg.jeton !== attendu) return reponseJson({ erreur: "jeton refusé" });
  var refus = refusDesMessages(d.cg.messages);
  if (refus) return reponseJson({ erreur: refus });
  var classeur = SpreadsheetApp.getActiveSpreadsheet();
  var r = avecVerrou(function () {
    return ajouterMessages(classeur, d.cg.messages);
  });
  if (!r) return reponseJson({ erreur: "un autre export est en cours : réessaie dans un instant" });
  r.ok = true;
  r.version = VERSION_SCRIPT;
  r.fuseau = classeur.getSpreadsheetTimeZone();
  return reponseJson(r);
}

/**
 * À lancer à la main (éditeur Apps Script, « Exécuter ») : ajoute à « CG » les
 * lignes de l'onglet « Import », avec le même dédoublonnage que les exports.
 * Une ligne d'en-tête « Date et heure » est sautée, une ligne sans date lisible
 * ou sans texte est ignorée et comptée.
 */
function importerHistorique() {
  var classeur = SpreadsheetApp.getActiveSpreadsheet(),
    source = classeur.getSheetByName(ONGLET_IMPORT);
  if (!source) throw new Error("Onglet « " + ONGLET_IMPORT + " » introuvable.");
  var fuseau = classeur.getSpreadsheetTimeZone(),
    n = source.getLastRow(),
    valeurs = n ? source.getRange(1, 1, n, 2).getValues() : [],
    messages = [],
    ignorees = [];
  valeurs.forEach(function (l, i) {
    if (i == 0 && String(l[0]).trim() == TITRES_CG[0]) return;
    if (String(l[0]).trim() === "" && String(l[1]).trim() === "") return;
    var date = texteDate(l[0], fuseau),
      texte = String(l[1] == null ? "" : l[1]);
    if (!date || !texte.trim() || texte.length > TEXTE_CG_MAX) return ignorees.push(i + 1);
    messages.push({ date: date, texte: texte });
  });
  var r = avecVerrou(function () {
    return ajouterMessages(classeur, messages);
  });
  if (!r) throw new Error("Un export est en cours : relance l'import dans un instant.");
  r.ignorees = ignorees.length;
  r.lignesIgnorees = ignorees.slice(0, 20);
  console.log(
    r.ajoutees +
      " ligne(s) ajoutée(s), " +
      r.doublons +
      " doublon(s), " +
      r.ignorees +
      " ligne(s) ignorée(s)" +
      (ignorees.length ? " (lignes " + r.lignesIgnorees.join(", ") + ")" : ""),
  );
  return r;
}

/**
 * À lancer à la main une fois (éditeur Apps Script, « Exécuter ») : tire un jeton
 * au hasard, le garde dans les propriétés du script et l'écrit dans le journal
 * d'exécution, à copier dans l'extension. Relancée, elle le remplace : l'ancien
 * jeton ne marche plus.
 */
function creerJeton() {
  var jeton = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, "");
  PropertiesService.getScriptProperties().setProperty(PROPRIETE_JETON, jeton);
  console.log("Jeton à copier dans l'extension (Préférences → Partage de données) : " + jeton);
  return jeton;
}

function jetonAttendu() {
  var j = PropertiesService.getScriptProperties().getProperty(PROPRIETE_JETON);
  return j ? String(j) : "";
}

/** Pourquoi les messages d'un export sont refusés, ou "". */
function refusDesMessages(messages) {
  if (!Array.isArray(messages)) return "messages invalides";
  if (messages.length > MESSAGES_CG_MAX)
    return "trop de messages (" + MESSAGES_CG_MAX + " au plus)";
  for (var i = 0; i < messages.length; i++) {
    var m = messages[i];
    if (!m || typeof m != "object") return "message " + (i + 1) + " invalide";
    if (!dateValide(m.date)) return "date du message " + (i + 1) + " invalide";
    if (typeof m.texte != "string" || !m.texte.trim() || m.texte.length > TEXTE_CG_MAX)
      return "texte du message " + (i + 1) + " invalide";
  }
  return "";
}

/**
 * Ajoute à « CG » les messages absents, l'onglet rangé du plus récent (ligne 2)
 * au plus ancien : clés existantes lues en une fois, nouvelles lignes écrites
 * en une fois. Appelée sous verrou.
 */
function ajouterMessages(classeur, messages) {
  var feuille = preparerCg(classeur),
    fuseau = classeur.getSpreadsheetTimeZone(),
    derniere = feuille.getLastRow(),
    existantes = derniere > 1 ? feuille.getRange(2, 1, derniere - 1, 2).getValues() : [],
    dates = existantes.map(function (l) {
      return texteDate(l[0], fuseau);
    }),
    vues = {},
    nouvelles = [],
    doublons = 0;
  existantes.forEach(function (l, i) {
    if (dates[i]) vues[cleMessage(dates[i], l[1])] = true;
  });
  messages.forEach(function (m) {
    var cle = cleMessage(m.date, m.texte);
    if (vues[cle]) return doublons++;
    vues[cle] = true;
    nouvelles.push({
      date: m.date,
      rang: nouvelles.length,
      ligne: [
        Utilities.parseDate(m.date, fuseau, "yyyy-MM-dd HH:mm:ss"),
        valeurCellule(m.texte.trim()),
      ],
    });
  });
  if (nouvelles.length) {
    ordonnerNouvelles(nouvelles);
    var sens = sensDates(dates);
    if (!existantes.length) ecrireLignes(feuille, 2, nouvelles);
    else if (sens.decroissant && dates[0] && nouvelles[nouvelles.length - 1].date >= dates[0]) {
      // cas courant d'un export : tout est plus récent que la ligne 2, rien à trier
      feuille.insertRowsBefore(2, nouvelles.length);
      ecrireLignes(feuille, 2, nouvelles);
    } else reclasser(feuille, existantes, dates, sens, nouvelles);
  }
  return { ajoutees: nouvelles.length, doublons: doublons, total: feuille.getLastRow() - 1 };
}

/**
 * Sens des dates "AAAA-MM-JJ HH:MM:SS" d'une liste, les vides sautés :
 * {decroissant, croissant}, les deux vrais quand toutes sont égales.
 */
function sensDates(dates) {
  var sens = { decroissant: true, croissant: true },
    avant = "";
  dates.forEach(function (d) {
    if (!d) return;
    if (avant && d > avant) sens.decroissant = false;
    if (avant && d < avant) sens.croissant = false;
    avant = d;
  });
  return sens;
}

/**
 * Nouveaux messages du plus récent au plus ancien. À la même seconde, le
 * dernier écrit au chat va au-dessus : l'extension envoie du plus ancien au
 * plus récent, comme un historique chronologique ; une liste envoyée du plus
 * récent au plus ancien est lue dans l'autre sens.
 */
function ordonnerNouvelles(nouvelles) {
  var sens = sensDates(
      nouvelles.map(function (n) {
        return n.date;
      }),
    ),
    signe = sens.decroissant && !sens.croissant ? 1 : -1;
  nouvelles.sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : signe * (a.rang - b.rang);
  });
}

/** Écrit les lignes à partir de la ligne `debut`, la grille agrandie au besoin. */
function ecrireLignes(feuille, debut, nouvelles) {
  var n = nouvelles.length,
    manque = debut + n - 1 - feuille.getMaxRows();
  if (manque > 0) feuille.insertRowsAfter(feuille.getMaxRows(), manque);
  feuille.getRange(debut, 1, n, 2).setValues(
    nouvelles.map(function (x) {
      return x.ligne;
    }),
  );
  feuille.getRange(debut, 1, n, 1).setNumberFormat(FORMAT_DATE_CG);
}

/**
 * Nouveaux messages plus anciens que la ligne 2 (historique importé), ou onglet
 * pas rangé du plus récent au plus ancien (trié à la main, ou par la version
 * du 10/12/2026 de ce script, en ordre croissant) : nouvelles lignes écrites en
 * bas, puis tout l'onglet trié sur un rang calculé ici, dans une colonne
 * temporaire à droite des colonnes remplies, vidée ensuite. Un rang par ligne
 * ne laisse pas l'ordre de deux messages de la même seconde au tri de Sheets ;
 * les colonnes ajoutées à droite suivent leur ligne. À date égale : les
 * nouveaux au-dessus, puis l'ordre de l'onglet, retourné s'il était croissant.
 * Une date illisible va en bas.
 */
function reclasser(feuille, existantes, dates, sens, nouvelles) {
  var n = existantes.length,
    total = n + nouvelles.length,
    retourne = sens.croissant && !sens.decroissant,
    elements = [],
    rangs = [];
  nouvelles.forEach(function (x, k) {
    elements.push({ date: x.date, ordre: k, ligne: n + k });
  });
  dates.forEach(function (d, i) {
    elements.push({ date: d, ordre: nouvelles.length + (retourne ? n - 1 - i : i), ligne: i });
  });
  elements.sort(function (a, b) {
    return a.date < b.date ? 1 : a.date > b.date ? -1 : a.ordre - b.ordre;
  });
  elements.forEach(function (e, k) {
    rangs[e.ligne] = [k + 1];
  });
  ecrireLignes(feuille, n + 2, nouvelles);
  var colonne = feuille.getLastColumn() + 1;
  if (colonne > feuille.getMaxColumns())
    feuille.insertColumnsAfter(feuille.getMaxColumns(), colonne - feuille.getMaxColumns());
  feuille.getRange(2, colonne, total, 1).setValues(rangs);
  feuille.getRange(2, 1, total, colonne).sort({ column: colonne, ascending: true });
  feuille.getRange(2, colonne, total, 1).clearContent();
  feuille.getRange(2, 1, total, 1).setNumberFormat(FORMAT_DATE_CG);
}

/** Onglet « CG » avec ses titres et sa ligne de titres figée, créés au besoin. */
function preparerCg(classeur) {
  var feuille = classeur.getSheetByName(ONGLET_CG) || classeur.insertSheet(ONGLET_CG),
    titres = feuille.getLastRow() ? feuille.getRange(1, 1, 1, 2).getValues()[0] : ["", ""];
  if (String(titres[0]).trim() != TITRES_CG[0] || String(titres[1]).trim() != TITRES_CG[1]) {
    // une première ligne qui n'est pas celle des titres est un message : on la garde
    if (String(titres[0]).trim() !== "" || String(titres[1]).trim() !== "")
      feuille.insertRowBefore(1);
    feuille.getRange(1, 1, 1, 2).setValues([TITRES_CG]);
  }
  feuille.setFrozenRows(1);
  return feuille;
}

/** Clé d'un message : date à la seconde et texte, espaces de bord retirés, espaces multiples réduits. */
function cleMessage(date, texte) {
  var t = String(texte == null ? "" : texte);
  // valeurCellule préfixe d'une apostrophe un texte qui ressemble à une formule
  if (/^'[=+\-@']/.test(t)) t = t.slice(1);
  return date + "|" + t.replace(/\s+/g, " ").trim();
}

/**
 * Date et heure d'une case ou d'un texte, "AAAA-MM-JJ HH:MM:SS" à l'heure du
 * fichier, ou "" : date de Sheets, numéro de série, « 19/11/2026 08:03:15 »
 * (secondes facultatives) ou « 2026-11-19 08:03:15 ».
 */
function texteDate(v, fuseau) {
  if (Object.prototype.toString.call(v) == "[object Date]")
    return isNaN(v.getTime()) ? "" : Utilities.formatDate(v, fuseau, "yyyy-MM-dd HH:mm:ss");
  if (typeof v == "number" && isFinite(v) && v > 0) {
    // numéro de série de Sheets : jours depuis le 30/12/1899, à l'heure affichée
    var ms = Math.round((v - 25569) * 86400) * 1000,
      d = new Date(ms);
    return (
      d.getUTCFullYear() +
      "-" +
      deuxChiffres(d.getUTCMonth() + 1) +
      "-" +
      deuxChiffres(d.getUTCDate()) +
      " " +
      deuxChiffres(d.getUTCHours()) +
      ":" +
      deuxChiffres(d.getUTCMinutes()) +
      ":" +
      deuxChiffres(d.getUTCSeconds())
    );
  }
  var t = String(v == null ? "" : v).trim(),
    m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(t),
    texte = m
      ? m[3] +
        "-" +
        deuxChiffres(m[2]) +
        "-" +
        deuxChiffres(m[1]) +
        " " +
        deuxChiffres(m[4]) +
        ":" +
        m[5] +
        ":" +
        (m[6] || "00")
      : t;
  return dateValide(texte) ? texte : "";
}

/** "AAAA-MM-JJ HH:MM:SS" d'un jour et d'une heure qui existent au calendrier. */
function dateValide(t) {
  var m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(String(t));
  if (!m) return false;
  var a = +m[1],
    mois = +m[2],
    j = +m[3],
    d = new Date(Date.UTC(a, mois - 1, j));
  return (
    d.getUTCFullYear() == a &&
    d.getUTCMonth() == mois - 1 &&
    d.getUTCDate() == j &&
    +m[4] < 24 &&
    +m[5] < 60 &&
    +m[6] < 60
  );
}

function deuxChiffres(n) {
  return ("0" + n).slice(-2);
}

/** Texte écrit tel quel : jamais lu comme une formule. */
function valeurCellule(v) {
  if (typeof v == "string" && /^[=+\-@']/.test(v)) return "'" + v;
  return v;
}

/** Résultat de l'action, ou null quand un autre export garde le verrou. */
function avecVerrou(action) {
  var verrou = LockService.getScriptLock();
  if (!verrou.tryLock(ATTENTE_VERROU)) return null;
  try {
    return action();
  } finally {
    verrou.releaseLock();
  }
}

function reponseJson(o) {
  var sortie = ContentService.createTextOutput(JSON.stringify(o));
  return sortie.setMimeType(ContentService.MimeType.JSON);
}
