/*
 * Reine.js
 * Hraesvelg
 **********************************************************************/

/**
 * Classe de fonction pour la page /reine.php.
 *
 * @class PageReine
 * @constructor
 * @extends Page
 */
class PageReine {
  constructor(boiteComptePlus) {
    /**
     * Accés à la boite compte+
     */
    this._boiteComptePlus = boiteComptePlus;
  }
  /**
   * Modifie les champs de saisie, sauvegarde la ponte en cours.
   * @method plus
   */
  plus() {
    if (Utils.affichage("reineBonus")) this.bonusUnites();
    if (Utils.affichage("reinePonte")) this.formulairePonte();
    // Sauvegarde de la ponte en cours (encart Compte+ recréé)
    let listePonte = Utils.pontesReine($(document)).map((p) => ({
      unite: p.unite.substr(0, 1).toUpperCase() + p.unite.substr(1),
      nombre: p.nombre,
      exp: Horloge.serveur().add(p.secondes, "s"),
    }));
    if (listePonte.length) this.savePonte(listePonte);
    return this;
  }
  /**
   * Tableau « Pontes en cours » : date et heure de fin de chaque ponte, dans
   * la colonne « Ponte finie » du jeu (Compte+ : heure seule, gardée) ou dans
   * cette colonne ajoutée après « Temps total restant » (sans Compte+).
   *
   * @static
   * @method finPontes
   * @param {any} [$racine]
   */
  static finPontes($racine = $(document)) {
    let $table = $racine.find(".tableau_leger").first(),
      scripts = $table.text(),
      $entete = $table.find("tr:eq(0)").children("td"),
      colonne = $entete.toArray().findIndex((td) => /ponte finie/i.test($(td).text())),
      ajoutee = colonne == -1;
    if ($entete.length < 4) return;
    if (ajoutee) $entete.eq(3).after("<td><strong>Ponte finie</strong></td>");
    $table.find("tr:gt(0)").each((i, tr) => {
      let $cases = $(tr).children("td"),
        id = $cases.eq(3).find("span[id]").attr("id"),
        m = id && new RegExp(`\\(\\s*(\\d+)\\s*,\\s*["']${id}["']`).exec(scripts),
        fin = m ? Horloge.serveur().add(parseInt(m[1]), "s") : null;
      if (ajoutee) {
        $cases.eq(3).after(`<td class="o_ponteFinie">${fin ? PageReine.libelleFin(fin) : ""}</td>`);
        return;
      }
      if (!fin) return;
      // heure du jeu gardée, au jour le plus proche de la fin calculée
      let h = $cases
        .eq(colonne)
        .text()
        .match(/(\d{1,2})\s*h\s*(\d{2})/i);
      if (h) {
        let jeu = fin.clone().hours(parseInt(h[1])).minutes(parseInt(h[2])).startOf("minute"),
          ecart = jeu.diff(fin, "hours", true);
        if (ecart > 12) jeu.subtract(1, "day");
        else if (ecart < -12) jeu.add(1, "day");
        fin = jeu;
      }
      $cases.eq(colonne).text(PageReine.libelleFin(fin));
    });
  }
  /**
   * @static
   * @method libelleFin
   * @param {any} fin moment
   * @return {String} « 22 nov. à 15h00 »
   */
  static libelleFin(fin) {
    return fin.format("D MMM [à] HH[h]mm");
  }
  /**
   * Vie et dégâts « Avec bonus » de chaque unité, au clic sur son icône.
   *
   * @private
   * @method bonusUnites
   */
  bonusUnites() {
    $(".icones_unite").addClass("cliquable3");
    $(".icones_unite").attr("onclick", "$('.tab_stat').toggle();");
    // Ajout des statistiques des unités avec bonus
    $(".icones_unite").each((i, elt) => {
      let index = Utils.uniteLue($(elt).parent().find("h2").text(), "Reine");
      $(elt).append(
        `<table class="tab_stat" style="display: none;"><tbody><tr><td style="text-align:center;font-size:0.8em;height:30px;" colspan="2"> Avec Bonus</td></tr><tr title="Vie avec Bouclier niveau ${monProfil.niveauRecherche[1]}"><td class="icone_vie" style="position:relative; top:4px">${IMG_VIE}</td><td class="vie" style="white-space:nowrap">${Utils.decimal(VIE_UNITE[index] + (VIE_UNITE[index] / 10) * monProfil.niveauRecherche[1], 1, true)}</td></tr><tr title="Dégâts en Attaque avec Armes niveau ${monProfil.niveauRecherche[2]}"><td class="icone_degat_attaque" style="position:relative;top:3px">${IMG_ATT}</td><td class="degat_defense" style="white-space:nowrap">${Utils.decimal(ATT_UNITE[index] + (ATT_UNITE[index] / 10) * monProfil.niveauRecherche[2], 1, true)}</td></tr><tr title="Dégâts en Défense avec Armes niveau ${monProfil.niveauRecherche[2]}"><td class="icone_degat_defense" style="position:relative;top:3px">${IMG_DEF}</td><td class="degat_defense" style="white-space:nowrap">${Utils.decimal(DEF_UNITE[index] + (DEF_UNITE[index] / 10) * monProfil.niveauRecherche[2], 1, true)}</td></tr><tr><td style="height:30px;" colspan="2"></td></tr></tbody></table>`,
      );
    });
  }
  /**
   * Formulaire de ponte : nombre, durée ou nourriture, curseur de 1 à 7 jours.
   *
   * @private
   * @method formulairePonte
   */
  formulairePonte() {
    $(
      "span[id^='bouton_cout_nombre'], span[id^='bouton_cout_temps'], span[id^='bouton_cout_nourriture']",
    ).addClass("cliquable3");
    // Switch entre les inputs : clic sur un bouton-span → on ouvre son input
    // (et on referme les autres). Les natifs Fourmizzz appellent
    // `ouvrir_input` / `fermer_input` via des inline `onclick` / `onblur`,
    // mais ces fonctions semblent C+-only — chez nous elles peuvent throw
    // silencieusement et bloquer le reste. On vire les attributs inline pour
    // que seuls nos handlers jQuery (plus bas) prennent la main.
    $(
      "span[id^='bouton_cout_nombre'], span[id^='bouton_cout_temps'], span[id^='bouton_cout_nourriture']",
    ).removeAttr("onclick");
    $(
      "input[id^='input_cout_nombre'], input[id^='input_cout_temps'], input[id^='input_cout_nourriture']",
    )
      .removeAttr("onblur")
      .removeAttr("onkeyup");
    // Le HTML natif non-C+ oublie height/width sur #cout_nombre alors que
    // cout_temps et cout_nourriture les ont — du coup le span fourmi se
    // redimensionne au contenu et casse l'alignement visuel avec les deux
    // autres. On aligne ici.
    $("span[id^='cout_nombre']").css({ height: "20px", width: "85px" });
    // État initial forcé : tous les spans visibles, tous les inputs cachés.
    // Sans ça, l'input nombre de la page native peut apparaître ouvert dès le
    // chargement (au lieu d'être en mode display compact comme côté C+).
    $("span[id^='cout_nombre'], span[id^='cout_temps'], span[id^='cout_nourriture']").css(
      "display",
      "inline-block",
    );
    $(
      "input[id^='input_cout_nombre'], input[id^='input_cout_temps'], input[id^='input_cout_nourriture']",
    ).hide();
    let element = ["cout_nombre", "cout_temps", "cout_nourriture"];
    for (let i = 0; i < 3; i++) {
      $("span[id^='bouton_" + element[i] + "']").click((e) => {
        let j = $(e.currentTarget).attr("id").match(/\d+/)
          ? $(e.currentTarget).attr("id").match(/\d+/)
          : "";

        $("#input_" + element[i] + j).val($("#" + element[i] + j).text());
        $("#input_" + element[i] + j)
          .show()
          .focus();

        $("#" + element[(i + 1) % 3] + j + ", #" + element[(i + 2) % 3] + j).css(
          "display",
          "inline-block",
        );
        $(
          "#" +
            element[i] +
            j +
            ", #input_" +
            element[(i + 1) % 3] +
            j +
            ", #input_" +
            element[(i + 2) % 3] +
            j,
        ).hide();
      });
    }
    // Blur handler : referme l'input et restaure le span quand l'utilisateur
    // sort du champ (clic ailleurs, Tab, etc.). Délégué via document pour
    // couvrir aussi les inputs créés dynamiquement plus bas (cout_temps /
    // cout_nourriture).
    $(document).on(
      "blur",
      "input[id^='input_cout_nombre'], input[id^='input_cout_temps'], input[id^='input_cout_nourriture']",
      (e) => {
        let id = $(e.currentTarget).attr("id"),
          m = id.match(/^input_(cout_(?:nombre|temps|nourriture))(\d*)$/);
        if (!m) return;
        $(e.currentTarget).hide();
        $("#" + m[1] + m[2]).css("display", "inline-block");
      },
    );
    // Gestion du temps pour la ponte
    $("span[id^='bouton_cout_temps']").each((i, elt) => {
      $(elt).append(
        `<input id="input_cout_temps${i == 0 ? "" : i}" class="tooltip_droite" type="text" style="height: 20px; width: 85px;display:none;" title="Ex: 1.5 jour, 1j 12h, 36h" value="${$(elt).find("span[id^='cout_temps']").text()}"/>`,
      );
    });
    $("input[id^='input_cout_temps']").on("input", (e) => {
      let i = $(e.currentTarget).attr("id").match(/\d+/)
          ? $(e.currentTarget).attr("id").match(/\d+/)
          : "",
        nombre = parseInt(
          Utils.timeToInt(e.currentTarget.value) /
            (TEMPS_UNITE[i == "" ? 0 : i] * Math.pow(0.9, monProfil.getTDP())),
        );
      $("#cout_nombre" + i).text(numeral(nombre).format());
      $("#nombre_de_ponte" + i).attr("value", nombre);
      $("#cout_temps" + i).text(e.currentTarget.value);
      $("#cout_nourriture" + i).text(numeral(nombre * COUT_UNITE[i == "" ? 0 : i]).format("0 a"));
    });
    // Gestion de la consommation pour la ponte
    $("span[id^='bouton_cout_nourriture']").each((i, elt) => {
      $(elt).append(
        `<input id="input_cout_nourriture${i == 0 ? "" : i}" class="tooltip_droite" type="tel" style="height: 20px; width: 85px; display: none;" title="Ex: 100 000, 100k, 0.1M" value="${$(elt).find("span[id^='cout_nourriture']").text()}"/>`,
      );
    });
    $("input[id^='input_cout_nourriture']").on("input", (e) => {
      let i = $(e.currentTarget).attr("id").match(/\d+/)
          ? $(e.currentTarget).attr("id").match(/\d+/)
          : "",
        nombre = Math.floor(numeral(e.currentTarget.value).value() / COUT_UNITE[i == "" ? 0 : i]);
      $("#cout_nombre" + i).text(numeral(nombre).format());
      $("#nombre_de_ponte" + i).attr("value", nombre);
      $("#cout_temps" + i).text(
        // durée de ponte de `nombre` unités (l'ancienne écriture `(a, nombre)`
        // affichait `nombre` secondes)
        Utils.intToTime(
          nombre * (TEMPS_UNITE[i == "" ? 0 : i] * Math.pow(0.9, monProfil.getTDP())),
        ),
      );
      $("#cout_nourriture" + i).text(e.currentTarget.value);
    });
    // Slider de ponte (équivalent du slider natif Compte+) — uniquement
    // pour les unités déverrouillées, identifiées par la présence du champ
    // input_cout_nombre. Plage 1 → max sur 7 jours, comme en Compte+.
    const SECONDES_7J = 7 * 24 * 3600;
    $("input[id^='input_cout_nombre']").each((idx, input) => {
      let suffix = $(input).attr("id").replace("input_cout_nombre", ""),
        iUnite = suffix === "" ? 0 : parseInt(suffix),
        tempsParUnite = TEMPS_UNITE[iUnite] * Math.pow(0.9, monProfil.getTDP()),
        max7j = Math.floor(SECONDES_7J / tempsParUnite),
        sliderId = "o_sliderPonte" + suffix,
        step = 0,
        slidMax = 0;
      // Met à jour les affichages et le champ caché que le jeu soumet. L'input
      // n'est réécrit que si la valeur ne vient pas de lui (saisie en cours).
      let sync = (nombre, depuisSaisie = false) => {
        $("#cout_nombre" + suffix).text(numeral(nombre).format());
        if (!depuisSaisie) $("#input_cout_nombre" + suffix).val(nombre);
        $("#nombre_de_ponte" + suffix)
          .val(nombre)
          .attr("value", nombre);
        $("#cout_temps" + suffix).text(Utils.intToTime(nombre * tempsParUnite));
        $("#cout_nourriture" + suffix).text(numeral(nombre * COUT_UNITE[iUnite]).format("0 a"));
      };
      // Saisie clavier du nombre : le onkeyup natif a été retiré plus haut,
      // sans ce relais le champ caché garderait la valeur du curseur et le
      // jeu pondrait ce nombre-là (issue #24). Accepte 30 000, 30k, 0.5M.
      $(input).on("input", (e) => {
        let nombre = Math.max(0, Math.floor(numeral(e.currentTarget.value).value() || 0));
        sync(nombre, true);
        if (slidMax)
          $("#" + sliderId).slider("value", nombre >= max7j ? slidMax : Math.max(1, nombre));
      });
      if (max7j < 1) return;
      $(input)
        .closest("form")
        .find("table:first tbody")
        .prepend(
          `<tr><td colspan="2"><div id="${sliderId}" class="slider tooltip_haut" title="Vous pouvez aussi cliquer sur les nombres." style="margin:3px;margin-right:12px;"></div></td></tr>`,
        );
      // 20 paliers visibles le long de la course. jQuery UI exige que
      // (max - min) soit un multiple exact de step pour snapper proprement,
      // donc on aligne `slidMax` sur `1 + 20*step`, et on remappe la
      // dernière position vers `max7j` pour atteindre exactement 7 jours.
      const PALIERS = 20;
      step = Math.max(1, Math.floor((max7j - 1) / PALIERS));
      slidMax = 1 + PALIERS * step;
      $("#" + sliderId).slider({
        min: 1,
        max: slidMax,
        value: 1,
        step: step,
        // Snap vers max7j dès qu'on est dans le dernier cran (pas seulement à
        // la valeur exacte) : sur Firefox la barre s'arrête parfois un palier
        // avant slidMax, ce qui empêchait l'égalité stricte de matcher et
        // affichait ~6j au lieu de 7j sur le dernier cran.
        slide: (event, ui) => sync(ui.value >= slidMax - step ? max7j : ui.value),
      });
      // Sync initial : sans cet appel, les displays nombre/temps/nourriture
      // gardent l'état natif (typiquement 0 ou la valeur courante de la ponte
      // en cours) alors que le slider est posé à 1 — incohérence visuelle.
      sync(1);
    });
  }
  /**
   * Affiche le nombre d'unités possédées à côté de leur nom (dans un span
   * après le <h2>, pas dedans, pour qu'il reste petit), en version courte
   * (12,3k, 1,5M, 2G… cf. Utils.nombreCourt) avec le nombre exact au survol.
   * Les ouvrières viennent de l'entête, l'armée d'Armee.php plus les
   * troupes parties en chasse ou en attaque (cf. TroupesDehors), qu'Armee.php
   * ne montre pas : on resynchronise leur registre avec les listes du jeu.
   * @method nombreUnites
   */
  nombreUnites() {
    let afficher = (index, nombre) => {
      $("h2")
        .filter((i, elt) => Utils.indexUnite($(elt).text()) == index)
        .after(
          `<span class="o_nbUnite" title="${numeral(nombre).format()} ${nombre > 1 ? NOM_UNITES[index] : NOM_UNITE[index]}">${Utils.nombreCourt(nombre)}</span>`,
        );
    };
    afficher(0, Utils.ouvrieres || 0);
    let armee = new Armee();
    Promise.all([armee.getArmee(), $.ajax({ url: location.origin + "/Ressources.php" })]).then(
      ([htmlArmee, htmlRessources]) => {
        armee.chargeData(htmlArmee);
        let $armee = Utils.parseHtml(htmlArmee),
          lignes = AttaqueLancee.extraireLignes($armee);
        AttaqueLancee.synchroniser(lignes, AttaqueLancee.listeComplete($armee, lignes));
        TroupesDehors.synchroniserChasses(Utils.parseHtml(htmlRessources));
        let dehors = TroupesDehors.total();
        armee.unite.forEach((nombre, i) => afficher(i + 1, nombre + dehors[i]));
      },
    );
    return this;
  }
  /**
   * Sauvegarde la ponte en cours.
   * @method savePonte
   */
  savePonte(listePonte) {
    if (
      !this._boiteComptePlus.ponte ||
      this._boiteComptePlus.ponte.length != listePonte.length ||
      (listePonte[0]["exp"].diff(this._boiteComptePlus.ponte[0]["exp"], "s") > 1 &&
        !Utils.comptePlus &&
        $("#boiteComptePlus").length)
    ) {
      this._boiteComptePlus.ponte = listePonte;
      this._boiteComptePlus.startPonte = Horloge.serveur();
      this._boiteComptePlus.sauvegarder().majPonte();
    }
    return this;
  }
}
