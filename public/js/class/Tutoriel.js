/**
 * Tutoriel : parcours guidés des outils de l'extension, un de base et un par
 * rôle (demande du mainteneur, 05/12/2026). Il montre et explique seulement :
 * aucun clic ni envoi au jeu à la place du joueur, aucune requête (règles s5) ;
 * une étape d'une autre page s'ouvre au clic du joueur sur « Suivant ».
 */
const CLE_TUTORIEL = "fzzz_tutoriel";
/** Attente d'un élément affiché après des lectures (Récapitulatif, Multi-flood…). */
const SONDES_CIBLE_TUTORIEL = 32;
const MS_SONDE_CIBLE_TUTORIEL = 250;
/** Mise en page téléphone du jeu (41em) : la bulle devient un panneau pleine largeur. */
const LARGEUR_PANNEAU_TUTORIEL = 656;
/** Écart entre l'élément montré et son cadre, en px. */
const MARGE_CADRE_TUTORIEL = 4;

const PAGES_TUTORIEL = {
  convois: {
    nom: "Convois",
    adresse: "/commerce.php",
    groupe: "Convois",
    est: (l) => /^\/commerce\.php$/i.test(l.pathname),
  },
  membres: {
    nom: "Membres de l'alliance",
    adresse: "/alliance.php?Membres",
    groupe: "Membre",
    est: (l) =>
      /^\/alliance\.php$/i.test(l.pathname) && /^\?Membres/i.test(Utils.requete(l.search)),
  },
  multiflood: {
    nom: "Multi-flood opti",
    adresse: "/ennemie.php#multiflood",
    groupe: "Attaque",
    est: (l) =>
      /^\/ennemie\.php$/i.test(l.pathname) &&
      Utils.requete(l.search) == "" &&
      l.hash == "#multiflood",
  },
  ressources: {
    nom: "Ressources",
    adresse: "/Ressources.php",
    groupe: "Ressources",
    est: (l) => /^\/ressources\.php$/i.test(l.pathname),
  },
};

/**
 * Parcours. Une étape : `titre`, `texte` (HTML), et au besoin `page` (clé de
 * PAGES_TUTORIEL ; sans : la page où l'on est), `cible` (sélecteurs essayés
 * dans l'ordre, le premier élément visible est encadré), `proche` (encadrer
 * son ancêtre le plus proche), `prefs` (onglet des Préférences à ouvrir),
 * `absent` (texte quand l'élément n'est pas affiché), `telephone` (élément de
 * la colonne de gauche, cachée par le jeu sur téléphone), `parcours` (boutons
 * vers d'autres parcours).
 */
const TUTORIELS = {
  base: {
    titre: "Les bases",
    etapes: [
      {
        titre: "Bienvenue dans l'Extension OUAF",
        texte:
          "Ce tutoriel te montre les outils de l'extension, étape par étape. Il ne clique sur rien et n'envoie rien au jeu : c'est toujours toi qui agis. Tu peux le quitter à tout moment et le reprendre dans <b>Préférences → Général → Tutoriel</b>.",
      },
      {
        titre: "La boîte Extension OUAF",
        cible: "#o_boiteExtension",
        telephone: true,
        texte:
          "Dans la colonne de gauche : la version installée (verte si elle est à jour, rouge s'il en existe une plus récente, avec le lien pour mettre à jour), puis trois outils : <b>Préférences</b>, <b>Chasse</b> (outils pour chasseur) et <b>Combat</b>.",
      },
      {
        titre: "L'horloge du serveur",
        cible: "#o_horloge",
        absent: "L'horloge est décochée dans Préférences → Général.",
        texte:
          "Toutes les heures de l'extension sont celles du serveur du jeu, à la seconde, même si l'horloge de ton appareil est fausse. Sa croix la masque une heure ; elle revient toujours sur la page d'attaque.",
      },
      {
        titre: "Les Préférences",
        prefs: "General",
        cible: "#o_rechercheParam",
        texte:
          "Un onglet par page du jeu (Ressources, Armée, Attaque, Convois…), puis Partage de données et Pages. Le champ <b>Rechercher un réglage</b> trouve un réglage par son nom.",
      },
      {
        titre: "Ton rôle",
        prefs: "General",
        cible: "#role",
        proche: ".o_sectionParam",
        texte:
          "Grenier, Passeur ou Chasseur : il est posé d'office pour les joueurs des listes des réglages de l'alliance, et tu peux le changer ici. Il donne des réglages par défaut et dit quel parcours du tutoriel suivre.",
      },
      {
        titre: "Pages",
        prefs: "Pages",
        cible: "#o_tabsParametrePages",
        texte:
          "Décoche une page pour la retrouver telle que le jeu l'affiche, sans rien de l'extension. « Toutes les pages » coupe aussi ce qu'elle ajoute partout.",
      },
      {
        titre: "Un problème ?",
        prefs: "General",
        cible: "#o_copierJournal",
        proche: ".o_sectionParam",
        texte:
          "Touche <b>Copier le journal de débug</b> et colle-le dans ton message à celui qui s'occupe de l'extension dans ton alliance : il dit ce qui s'est passé, sans mot de passe ni adresse de fichier.",
      },
      {
        titre: "Et ensuite ?",
        parcours: ["grenier", "passeur", "chasseur"],
        texte:
          "Chaque rôle a son parcours. Ils restent aussi dans <b>Préférences → Général → Tutoriel</b>.",
      },
    ],
  },
  grenier: {
    titre: "Grenier",
    etapes: [
      {
        titre: "Parcours Grenier : la page Convois",
        page: "convois",
        texte:
          "Le grenier envoie des convois aux membres qui en ont besoin. Le site de suivi des convois de l'alliance calcule qui doit recevoir quoi ; l'extension relie ce site et la page Convois du jeu. Sans ligne « Site de suivi des convois » dans les réglages de l'alliance, ces outils n'apparaissent pas.",
      },
      {
        titre: "Accepter le site",
        page: "convois",
        cible: ".o_convoisSite",
        absent: "Site déjà accepté : rien à faire ici.",
        texte:
          "La première fois, touche <b>Accepter ce site</b> : rien ne part vers le site avant. Enregistre ensuite ton mot de passe du site dans <b>Préférences → Convois</b> ; il reste dans ton navigateur.",
      },
      {
        titre: "Le Récapitulatif",
        page: "convois",
        cible: "#o_convoisMembres",
        texte:
          "Une ligne par membre suivi. <b>Convoi à faire</b> : ce que le site dit que tu dois encore lui livrer (en gris et en négatif : ce qu'il doit te livrer). Puis le temps de trajet et l'heure de retour d'un convoi lancé maintenant. Les ⇅ trient le tableau, et le tri reste.",
      },
      {
        titre: "Remplir un convoi d'un clic",
        page: "convois",
        cible: ".o_convoisMembreMontant",
        absent: "Aucun montant à livrer pour l'instant.",
        texte:
          "Touche un montant : le membre devient le destinataire et les matériaux sont remplis avec ce qui reste dû, au plus ton stock et ce que tes ouvrières libres peuvent porter. Une notification prévient seulement quand le montant est réduit faute d'ouvrières.",
      },
      {
        titre: "Les membres suivis",
        page: "convois",
        cible: "#o_convoisMembreAjouter",
        proche: "td",
        texte:
          "Ajoute un membre, ou tous les membres de l'alliance d'un coup ; « Retirer tous les membres » vide la liste. « Actualiser les positions » apparaît quand un temps de trajet manque.",
      },
      {
        titre: "Statut des stocks",
        page: "convois",
        cible: ".o_convoisMembreStatut",
        absent:
          "Aucun membre suivi pour l'instant, ou colonne décochée dans Préférences → Convois.",
        texte:
          "<b>⚠️ Plein ⚠️</b> : le membre ne veut pas recevoir de convois (sa ligne est aussi barrée et en rouge). <b>(+avance)</b> : il a demandé une avance sur le site, à titre indicatif. Ces repères se règlent dans Préférences → Convois.",
      },
      {
        titre: "Convoi avant la récolte",
        page: "convois",
        prefs: "Convois",
        cible: "#convoisAvantRecolte",
        proche: ".o_ligneParam",
        texte:
          "Cochée, le clic sur un montant garde les ouvrières qu'il faudra sur le terrain aux prochaines récoltes, tant que le convoi est parti. Elle sert avec le Compte+ et son affectation automatique ; décochée par défaut, cochée pour les greniers.",
      },
      {
        titre: "Lancer le convoi",
        page: "convois",
        cible: "input[name='convoi']",
        texte:
          "C'est toujours toi qui lances le convoi, avec le bouton du jeu : l'extension ne clique jamais à ta place.",
      },
      {
        titre: "Noter le convoi sur le site",
        page: "convois",
        cible: ".o_ouafLigne",
        absent: "Aucun convoi en cours pour l'instant : ces boutons s'affichent sous chacun.",
        texte:
          "Sous chaque convoi en cours, <b>📤 Envoyer au suivi</b> le note sur le site et dans le sujet « Convois | ton pseudo » du forum, puis le Récapitulatif se met à jour. <b>✅ Enregistré</b> : déjà noté, ne le renvoie pas. Un convoi annulé avec « Annuler » du jeu est retiré du site au chargement suivant.",
      },
      {
        titre: "Vérification des convois",
        page: "convois",
        cible: "#o_verifConvois",
        texte:
          "Touche <b>Vérifier</b> : les convois notés sur le site ces 7 derniers jours sont comparés aux messages de ta Messagerie. Ce qui ne colle pas (montant différent, aucun message, arrivé sans déclaration) passe en tête, en rouge.",
      },
      {
        titre: "Entrepôts",
        page: "convois",
        cible: ".o_entrepotPlein",
        telephone: true,
        absent: "Ligne décochée dans Préférences → Ressources.",
        texte:
          "Sous ta nourriture et tes matériaux : « Plein dans … », en rouge à moins de 8 h. Pense à envoyer avant que l'entrepôt déborde.",
      },
      {
        titre: "Quand c'est toi qui reçois",
        page: "convois",
        cible: ".o_convoisMoi",
        texte:
          "« Je ne souhaite pas recevoir de convois » prévient les autres que tes entrepôts sont pleins ; « Demande d'avance » publie une demande sur le site. Les deux s'enregistrent sur le site à ton clic.",
      },
      {
        titre: "Parcours Grenier terminé",
        page: "convois",
        parcours: ["base", "passeur", "chasseur"],
        texte: "Les autres parcours restent dans <b>Préférences → Général → Tutoriel</b>.",
      },
    ],
  },
  passeur: {
    titre: "Passeur",
    etapes: [
      {
        titre: "Parcours Passeur",
        page: "membres",
        texte:
          "Le passeur fait circuler le TdC entre membres par des floods. Ce parcours montre la page Membres, le Multi-flood opti, puis comment trouver l'heure à laquelle lancer pour arriver juste après le retour de chasse d'un membre.",
      },
      {
        titre: "Floods et chasses en cours",
        page: "membres",
        cible: ".o_allVue[data-vue='floods']",
        absent:
          "Vue absente : pas de mouvements partagés dans le forum, ou case « Sans config alliance » cochée.",
        texte:
          "Touche cette vue : pour chaque membre, son dernier mouvement partagé, la variation totale et son TdC final. Survole (ou touche) une ligne : l'info-bulle détaille ses chasses et floods à venir, dit s'il sera « à portée le … » et donne la colonne <b>Synchro</b>.",
      },
      {
        titre: "Gérer MF",
        page: "membres",
        cible: ".o_allMFGerer",
        absent: "Bouton absent : la page Attaque est décochée dans Préférences → Pages.",
        texte:
          "Touche <b>Gérer MF</b>, puis « Ajouter » jusqu'à 5 cibles à portée (les lignes atténuées sont hors de portée). Le tableau du haut donne la prise max actuelle et à l'impact ; <b>Valider la sélection</b> ouvre le Multi-flood opti avec elles.",
      },
      {
        titre: "Multi-flood opti",
        page: "multiflood",
        cible: "#o_mfoForm",
        texte:
          "Un champ « Pseudo » par cible ; « Options ▼ » permet de corriger un TdC, de fixer un terrain final, une prise max ou l'arrondi. Les cibles sont prises de la plus proche à la plus lointaine.",
      },
      {
        titre: "Méthode",
        page: "multiflood",
        cible: ".o_mfoChoixMethode",
        texte:
          "<b>Optimisée</b> : la série du Flood TdC du Compte+. <b>Dégressive</b> : celle du Lanceur de Flood, réglée dans Préférences → Attaque, avec « Ajouter / Supprimer une attaque » sous chaque cible.",
      },
      {
        titre: "TdC à l'impact",
        page: "multiflood",
        cible: "#o_mfoImpact",
        proche: "label",
        texte:
          "Cochée, chaque TdC est celui qu'aura le joueur à l'arrivée de tes attaques : chasses et floods partagés, tes chasses et tes attaques en cours. La ligne sous chaque tableau dit d'où vient l'écart avec le TdC actuel.",
      },
      {
        titre: "Attaques cochées",
        page: "multiflood",
        cible: "#o_mfoResultats",
        absent: "Les attaques s'affichent ici une fois les cibles ajoutées.",
        texte:
          "Les attaques sont cochées tant que ton armée et tes places d'attaque suffisent ; tu peux en décocher. Une ligne rouge prévient si elles mettraient hors de portée un flood que tu as déjà lancé.",
      },
      {
        titre: "Lancer + partager",
        page: "multiflood",
        cible: "#o_mfoLancerPartager",
        texte:
          "Un clic, après confirmation, lance toutes les attaques cochées, une par seconde, et les partage dans le forum. Rien ne part sans ce clic.",
      },
      {
        titre: "Synchroniser un retour de chasse",
        page: "multiflood",
        texte: `Exemple fictif, le même pour tous :
          <table class='o_tutoExemple'>
            <tr><td>Chasse partagée par « Exemple »</td><td>« Arrivée à 21h43 » : rapport à <b>21h44</b></td></tr>
            <tr><td>Ton temps de trajet vers lui</td><td>1 h 12 min 30 s</td></tr>
            <tr><td>Synchro : 21h44 − 1 h 12 min 30 s</td><td><b>20h31m30s</b></td></tr>
            <tr><td>Te connecter</td><td>vers <b>20h25</b>, le temps de tout préparer</td></tr>
          </table>
          Lancée à 20h31m30s, ton attaque arrive à 21h44, juste après la chasse : elle compte avec son TdC chassé. Le jeu écrit l'arrivée sans les secondes, d'où la minute suivante. La colonne <b>Synchro</b> (info-bulle de la vue « Floods et chasses en cours », tableau « Évolution du TdC » de sa page) fait ce calcul pour chaque mouvement ; « HdP » : il sera hors de portée à ce moment.`,
      },
      {
        titre: "Lancer à la seconde",
        page: "multiflood",
        cible: "#o_horloge",
        texte:
          "Ouvre la page d'attaque de la cible quelques minutes avant. Moins d'une minute avant l'heure de synchro, touche <b>Synchroniser</b> : un compte à rebours mène au moment où ton attaque arrivera sur une minute pleine, et à zéro tu cliques toi-même sur le bouton du jeu. L'horloge de l'extension donne l'heure du serveur.",
      },
      {
        titre: "Bon à savoir",
        page: "multiflood",
        parcours: ["base", "grenier", "chasseur"],
        texte:
          "Seuls les mouvements partagés dans le forum sont connus : une attaque ennemie n'y est pas. Un membre peut retarder l'heure publiée de ses chasses (Préférences → Général, 0 par défaut) : ton attaque arrive alors un peu plus tard après sa chasse, jamais avant.",
      },
    ],
  },
  chasseur: {
    titre: "Chasseur",
    etapes: [
      {
        titre: "Parcours Chasseur : le lanceur de chasses",
        page: "ressources",
        texte:
          "Le lanceur de la page Ressources prépare toute une série de chasses et l'envoie en un clic. Réglage conseillé : <b>tout en Auto, sauf les pertes acceptées, fixées vers 40 %</b>, le Ratio restant en Auto. Il est posé une fois pour les joueurs de la liste « Chasseurs » de l'alliance.",
      },
      {
        titre: "Les réglages",
        page: "ressources",
        cible: "#o_lanceurChasse",
        absent: "Lanceur décoché dans Préférences → Ressources.",
        texte:
          "Chaque ligne a sa case <b>Auto</b> : cochée, le lanceur calcule la valeur ; décochée, il garde la tienne. Ratio, pertes et rendement ne peuvent pas être tous les trois en Auto.",
      },
      {
        titre: "Nombre et taille des chasses",
        page: "ressources",
        cible: "#o_chasseNbr",
        proche: "tr",
        texte:
          "Laisse le nombre de chasses et le terrain par chasse en Auto : ils suivent ton armée, ton TdC et tes places de chasse libres. « Retour le » fixe à la place l'heure de retour.",
      },
      {
        titre: "Ratio en Auto",
        page: "ressources",
        cible: "#o_chasseDiff",
        proche: "tr",
        texte:
          "Le ratio (attaque de ton armée / difficulté) fixe les pertes et la réplique. En Auto, c'est le plus bas que tes pertes acceptées permettent, jamais sous le ratio plancher (7,2 par défaut, Préférences → Ressources).",
      },
      {
        titre: "Pertes acceptées : vers 40 %",
        page: "ressources",
        cible: "#o_chasseBudget",
        proche: "tr",
        texte:
          "La part du temps de ponte de JSN consacrée à remplacer les pertes. Décoche Auto et mets <b>40</b> : c'est le réglage conseillé. Le lanceur garde tes réglages d'une fois sur l'autre.",
      },
      {
        titre: "Rendement en Auto",
        page: "ressources",
        cible: "#o_chasseRendement",
        proche: "tr",
        texte:
          "Le TdC chassé par heure : en Auto, le lanceur le pousse au plus haut dans les limites fixées.",
      },
      {
        titre: "La simulation",
        page: "ressources",
        cible: "#o_simuChasse",
        absent: "La simulation s'affiche quand ton armée est lue.",
        texte:
          "Chaque chasse prévue : terrain, unités, pertes, XP estimée. Vérifie-la avant d'envoyer.",
      },
      {
        titre: "Marge et rééquilibrage",
        page: "ressources",
        cible: "#o_chasseMarge",
        proche: "div",
        texte:
          "Les JSN qui partent en tampon avec chaque chasse (marge × pertes max) et leur répartition entre JSN, SN et NE. Les valeurs par défaut conviennent.",
      },
      {
        titre: "Intervalle",
        page: "ressources",
        cible: "#o_chasseInt",
        proche: "div",
        texte: "Le temps entre deux chasses de la série : 2 secondes par défaut.",
      },
      {
        titre: "Envoyer + partager",
        page: "ressources",
        cible: ["#o_chasseEnvoyerPartager", "#o_chasseEnvoyer"],
        proche: ".o_pile",
        texte:
          "Un clic envoie toute la série. <b>Envoyer + partager</b> publie aussi tes chasses dans le forum de l'alliance : les passeurs s'en servent pour synchroniser leurs floods. Reste sur la page le temps du lancement.",
      },
      {
        titre: "Chasses en cours",
        page: "ressources",
        cible: "#o_syntheseChasses",
        absent: "Aucune chasse en cours pour l'instant.",
        texte:
          "La synthèse de tes chasses en cours, par minute de retour, avec ton TdC après chacune.",
      },
      {
        titre: "Floods qui arrivent sur toi",
        page: "ressources",
        cible: "#o_alerteFloods",
        absent: "Aucun flood partagé n'arrive sur toi pour l'instant.",
        texte:
          "Quand un flood partagé arrive sur toi d'ici 3 h, un avertissement s'affiche sous les boutons, avec son lanceur, son heure et la prise estimée (délai réglable dans Préférences → Ressources).",
      },
      {
        titre: "XP et ratio plancher",
        page: "ressources",
        prefs: "Ressources",
        cible: "#ordreXpChasse",
        proche: ".o_sectionParam",
        texte:
          "Dans Préférences → Ressources : l'ordre des unités envoyées en priorité pour l'XP, la répartition « Normale » ou « Mélangée » entre les chasses, et le ratio plancher.",
      },
      {
        titre: "Outils pour Chasseur",
        page: "ressources",
        cible: "#o_itemChasse",
        proche: ".o_toolbarOutil",
        telephone: true,
        texte:
          "Cette icône ouvre les outils pour chasseur : le lanceur (onglet « Lancer »), le bestiaire et la <b>Synthèse</b>, tes statistiques de chasse tirées du fichier de l'alliance.",
      },
      {
        titre: "Export de tes chasses",
        page: "ressources",
        parcours: ["base", "grenier", "passeur"],
        texte:
          "Rôle Chasseur : deux fois par semaine (après mercredi et dimanche 22h), ton clic sur « Envoyer » ou « Envoyer + partager » déclenche l'export de tes rapports de chasse vers le fichier de l'alliance, à la page suivante. « Exporter mes chasses » (Préférences → Partage de données) le fait aussi.",
      },
    ],
  },
};

/** Parcours conseillé pour chaque rôle de ROLES. */
const PARCOURS_ROLE = { 1: "passeur", 2: "grenier", 3: "chasseur" };

class Tutoriel {
  /**
   * À chaque page, après les modules de la page : reprend le parcours en cours,
   * sinon le propose une fois par joueur.
   *
   * @static
   * @method lancer
   * @param {{nouveautes?: Boolean}} [options] nouveautes : la notification des
   * nouveautés est affichée sur cette page (la proposition attend la suivante)
   */
  static lancer(options = {}) {
    if (!Tutoriel._cle()) return;
    Tutoriel.brancher();
    // page décochée dans Préférences → Pages : telle que le jeu l'affiche ; le parcours reprend ailleurs
    if (document.documentElement.classList.contains("o_originePage")) return;
    let etat = Tutoriel.etat();
    if (etat.parcours) Tutoriel.afficher();
    else if (!etat.propose && !options.nouveautes && !Utils.pageSansAlertePonte(location))
      Tutoriel.proposer();
  }
  /**
   * Boutons « démarrer un parcours » de la notification, des Préférences et
   * des fins de parcours.
   *
   * @static
   * @method brancher
   */
  static brancher() {
    $(document)
      .off("click.o_tuto")
      .on("click.o_tuto", ".o_tutoDemarrer", (e) => {
        e.preventDefault();
        Tutoriel._fermerNotification(e.currentTarget);
        Tutoriel.demarrer(String($(e.currentTarget).data("parcours")));
      })
      .on("click.o_tuto", ".o_tutoPlusTard", (e) => {
        e.preventDefault();
        Tutoriel._fermerNotification(e.currentTarget);
      });
  }
  static _fermerNotification(element) {
    $(element).closest(".jq-toast-single").find(".close-jq-toast-single").trigger("click");
  }
  /**
   * @static
   * @method proposer
   */
  static proposer() {
    let etat = Tutoriel.etat();
    etat.propose = true;
    Tutoriel._garder(etat);
    let role = PARCOURS_ROLE[parseInt(monProfil.parametre?.["role"]?.valeur)];
    $.toast({
      ...TOAST_INFO,
      heading: "Découvrir l'extension",
      text: `<p>Un tutoriel en quelques étapes montre les outils de l'extension. Il ne clique sur rien et n'envoie rien au jeu.</p>
        <p class='o_tutoNotification'><button type='button' class='o_button f_success o_tutoDemarrer' data-parcours='base'>Commencer</button>${
          role
            ? ` <button type='button' class='o_button o_tutoDemarrer' data-parcours='${role}'>Parcours ${TUTORIELS[role].titre}</button>`
            : ""
        } <button type='button' class='o_button o_tutoPlusTard'>Plus tard</button></p>
        <p class='small'>Toujours disponible dans Préférences → Général → Tutoriel.</p>`,
      hideAfter: false,
      allowToastClose: true,
    });
  }
  /**
   * Boutons des parcours, pour Préférences → Général (✓ : parcours terminé ;
   * mis en avant : celui du rôle du joueur).
   *
   * @static
   * @method boutons
   * @return {String}
   */
  static boutons() {
    let etat = Tutoriel.etat(),
      role = PARCOURS_ROLE[parseInt(monProfil?.parametre?.["role"]?.valeur)];
    return Object.entries(TUTORIELS)
      .map(
        ([id, p]) =>
          `<button type='button' class='o_button o_tutoDemarrer${id == role ? " f_info" : ""}' data-parcours='${id}'>${p.titre}${etat.termines.includes(id) ? " ✓" : ""}</button>`,
      )
      .join(" ");
  }
  /**
   * @static
   * @method demarrer
   * @param {String} id clé de TUTORIELS
   */
  static demarrer(id) {
    if (!TUTORIELS[id] || !Tutoriel._cle()) return;
    if (document.documentElement.classList.contains("o_origineGenerale")) {
      $.toast({
        ...TOAST_INFO,
        text: "Le tutoriel ne s'affiche pas tant que « Toutes les pages » est décochée dans Préférences → Pages.",
      });
      return;
    }
    let etat = Tutoriel.etat();
    // autre parcours lancé depuis la dernière étape de celui en cours : ce dernier est fini
    if (
      etat.parcours &&
      Tutoriel.etapePossible(etat.parcours, etat.etape + 1, 1) < 0 &&
      !etat.termines.includes(etat.parcours)
    )
      etat.termines.push(etat.parcours);
    etat.propose = true;
    etat.parcours = id;
    etat.etape = 0;
    Tutoriel._garder(etat);
    // la boîte des Préférences, d'où le parcours a pu être lancé, cacherait l'étape
    if ($("#o_boiteParametre:visible").length) $("#o_boiteParametreClose").trigger("click");
    Tutoriel.aller(0, 1);
  }
  /**
   * Va à l'étape `i`, ou à la suivante possible dans le sens `sens` : une étape
   * d'une page décochée dans Préférences → Pages est passée.
   *
   * @static
   * @method aller
   * @param {Number} i
   * @param {Number} sens 1 ou -1
   */
  static aller(i, sens) {
    let etat = Tutoriel.etat();
    if (!etat.parcours) return;
    let j = Tutoriel.etapePossible(etat.parcours, i, sens);
    if (j < 0) {
      if (sens > 0) Tutoriel.terminer();
      return;
    }
    etat.etape = j;
    Tutoriel._garder(etat);
    let page = PAGES_TUTORIEL[TUTORIELS[etat.parcours].etapes[j].page];
    if (page && !page.est(location)) Tutoriel._ouvrirPage(page);
    else Tutoriel.afficher();
  }
  /**
   * @static
   * @method etapePossible
   * @param {String} parcours
   * @param {Number} i
   * @param {Number} sens
   * @return {Number} index, -1 sans étape possible
   */
  static etapePossible(parcours, i, sens) {
    let etapes = TUTORIELS[parcours].etapes;
    for (let j = i; j >= 0 && j < etapes.length; j += sens) {
      let page = PAGES_TUTORIEL[etapes[j].page];
      if (!page || !Utils.origine(page.groupe)) return j;
    }
    return -1;
  }
  static _ouvrirPage(page) {
    let adresse = new URL(page.adresse, location.origin);
    // déjà sur la page sans le bon ancrage (#multiflood) : la vue s'ouvre sans recharger
    if (adresse.pathname.toLowerCase() == location.pathname.toLowerCase() && adresse.hash) {
      if (Utils.requete(location.search) == Utils.requete(adresse.search)) {
        location.hash = adresse.hash;
        return;
      }
    }
    location.assign(adresse.pathname + adresse.search + adresse.hash);
  }
  /**
   * Affiche l'étape en cours : bulle, cadre autour de l'élément montré.
   *
   * @static
   * @method afficher
   */
  static afficher() {
    let etat = Tutoriel.etat();
    if (!etat.parcours) return Tutoriel.fermer();
    let parcours = TUTORIELS[etat.parcours],
      etape = parcours.etapes[etat.etape];
    if (!etape) return Tutoriel.terminer();
    Tutoriel._ecouter();
    let page = PAGES_TUTORIEL[etape.page];
    if (page && !page.est(location)) {
      Tutoriel._fermerPrefs();
      Tutoriel._cible = null;
      return Tutoriel._bulle(
        parcours,
        etat.etape,
        {
          titre: etape.titre,
          texte: `La suite du parcours ${parcours.titre} est sur la page <b>${page.nom}</b>.`,
        },
        `<button type='button' class='o_button f_success o_tutoAller'>Aller à la page ${page.nom}</button>`,
      );
    }
    if (etape.prefs) {
      BoiteParametre.ouvrirOnglet(etape.prefs);
      Tutoriel._prefs = true;
    } else Tutoriel._fermerPrefs();
    Tutoriel._cible = null;
    Tutoriel._bulle(parcours, etat.etape, etape);
    if (!etape.cible) return Tutoriel.placer();
    let essais = 0,
      numero = ++Tutoriel._numero,
      chercher = () => {
        if (numero != Tutoriel._numero) return;
        let cible = Tutoriel.trouver(etape);
        if (cible) return Tutoriel._montrer(cible, etape);
        if (++essais < SONDES_CIBLE_TUTORIEL) setTimeout(chercher, MS_SONDE_CIBLE_TUTORIEL);
        else Tutoriel._note(etape.absent || "Cet élément n'est pas affiché ici en ce moment.");
      };
    Tutoriel.placer();
    chercher();
  }
  /**
   * Premier élément visible des sélecteurs de l'étape (ou son ancêtre `proche`).
   *
   * @static
   * @method trouver
   * @param {{cible?: String|Array<String>, proche?: String}} etape
   * @return {Element|null}
   */
  static trouver(etape) {
    for (let s of [].concat(etape.cible || [])) {
      let $e = $(s).filter(":visible").first(),
        e = $e.length && ((etape.proche && $e.closest(etape.proche)[0]) || $e[0]);
      // vide (résultats pas encore calculés) : rien à montrer
      if (e && Tutoriel.emprise(e).height >= 4) return e;
    }
    return null;
  }
  /**
   * Emprise à l'écran ; un conteneur dont les enfants sont placés en absolu
   * (boîte « Extension OUAF ») n'a pas de hauteur : celle de ses enfants.
   *
   * @static
   * @method emprise
   * @param {Element} e
   * @return {{left: Number, top: Number, right: Number, bottom: Number, width: Number, height: Number}}
   */
  static emprise(e) {
    let r = e.getBoundingClientRect(),
      rects = [r];
    if (r.width < 4 || r.height < 4)
      for (let enfant of e.children) {
        let q = enfant.getBoundingClientRect();
        if (q.width && q.height) rects.push(q);
      }
    let left = Math.min(...rects.map((q) => q.left)),
      top = Math.min(...rects.map((q) => q.top)),
      right = Math.max(...rects.map((q) => q.right)),
      bottom = Math.max(...rects.map((q) => q.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  static _montrer(cible, etape) {
    Tutoriel._cible = cible;
    let r = Tutoriel.emprise(cible),
      dehors = (r) =>
        r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth;
    if ((dehors(r) || r.top < 0 || r.bottom > window.innerHeight) && cible.scrollIntoView) {
      cible.scrollIntoView({
        block: r.height > window.innerHeight ? "start" : "center",
        behavior: "instant",
      });
      r = Tutoriel.emprise(cible);
    }
    // la colonne de gauche du jeu, hors de l'écran sur téléphone tant que son menu est fermé
    if (dehors(r)) {
      Tutoriel._cible = null;
      Tutoriel._note(
        etape.telephone
          ? "Sur téléphone, cette boîte est dans le menu du jeu : touche sa première icône, en haut à gauche."
          : etape.absent || "Cet élément n'est pas affiché ici en ce moment.",
      );
      return;
    }
    Tutoriel.placer();
  }
  static _note(texte) {
    $("#o_tutoBulle .o_tutoNote").text(texte).show();
    Tutoriel.placer();
  }
  static _bulle(parcours, i, etape, action = "") {
    let etat = Tutoriel.etat(),
      suivante = Tutoriel.etapePossible(etat.parcours, i + 1, 1),
      precedente = Tutoriel.etapePossible(etat.parcours, i - 1, -1),
      pageSuivante = suivante >= 0 && PAGES_TUTORIEL[parcours.etapes[suivante].page],
      libelleSuivant =
        suivante < 0
          ? "Terminer"
          : pageSuivante && !pageSuivante.est(location)
            ? `Suivant : page ${pageSuivante.nom} →`
            : "Suivant",
      autres = (etape.parcours || [])
        .map(
          (id) =>
            `<button type='button' class='o_button o_tutoDemarrer' data-parcours='${id}'>Parcours ${TUTORIELS[id].titre}</button>`,
        )
        .join(" ");
    $("#o_tutoBulle").remove();
    if (!document.getElementById("o_tutoCadre"))
      $("<div id='o_tutoCadre' aria-hidden='true'></div>").appendTo(document.body);
    $(`<div id='o_tutoBulle' role='dialog' aria-labelledby='o_tutoTitre'>
        <p class='o_tutoProgres'>Tutoriel · ${parcours.titre} · étape ${i + 1} / ${parcours.etapes.length}</p>
        <p id='o_tutoTitre' class='o_tutoTitre'></p>
        <div class='o_tutoTexte'>${etape.texte}</div>
        <p class='o_tutoNote' style='display:none'></p>
        ${autres ? `<p class='o_tutoAutres'>${autres}</p>` : ""}
        <p class='o_tutoBoutons'>${action}<button type='button' class='o_button o_tutoPrecedent'${precedente < 0 ? " disabled" : ""}>Précédent</button><button type='button' class='o_button f_success o_tutoSuivant'>${libelleSuivant}</button><button type='button' class='o_button o_tutoQuitter'>Quitter</button></p>
      </div>`)
      .find(".o_tutoTitre")
      .text(etape.titre)
      .end()
      .appendTo(document.body)
      .on("click", ".o_tutoPrecedent", () => Tutoriel.aller(precedente, -1))
      .on("click", ".o_tutoSuivant", () =>
        suivante < 0 ? Tutoriel.terminer() : Tutoriel.aller(suivante, 1),
      )
      .on("click", ".o_tutoQuitter", () => Tutoriel.quitter())
      .on("click", ".o_tutoAller", () => Tutoriel.aller(i, 1));
  }
  /**
   * Place le cadre sur l'élément montré et la bulle à côté (dessous, sinon
   * dessus) ; sur téléphone, la bulle est un panneau en bas ou en haut de l'écran.
   *
   * @static
   * @method placer
   */
  static placer() {
    let bulle = document.getElementById("o_tutoBulle"),
      cadre = document.getElementById("o_tutoCadre");
    if (!bulle || !cadre) return;
    let largeur = window.innerWidth,
      hauteur = window.innerHeight,
      cible = Tutoriel._cible && document.contains(Tutoriel._cible) ? Tutoriel._cible : null,
      r = cible && Tutoriel.emprise(cible),
      panneau = largeur < LARGEUR_PANNEAU_TUTORIEL;
    if (r) {
      let m = MARGE_CADRE_TUTORIEL;
      Object.assign(cadre.style, {
        display: "block",
        left: `${r.left - m}px`,
        top: `${r.top - m}px`,
        width: `${r.width + 2 * m}px`,
        height: `${r.height + 2 * m}px`,
      });
    } else cadre.style.display = "none";
    bulle.classList.toggle("o_tutoPanneau", panneau);
    let bh = bulle.offsetHeight,
      bw = bulle.offsetWidth;
    if (panneau) {
      let enHaut = !!r && r.top + r.height / 2 > hauteur / 2;
      Object.assign(bulle.style, {
        left: "",
        top: enHaut ? "8px" : "",
        bottom: enHaut ? "" : "8px",
      });
      return;
    }
    let haut;
    if (!r) haut = Math.max(8, (hauteur - bh) / 2);
    else if (r.bottom + 12 + bh <= hauteur - 8) haut = r.bottom + 12;
    else if (r.top - 12 - bh >= 8) haut = r.top - 12 - bh;
    else haut = Math.max(8, hauteur - bh - 8);
    let gauche = r ? r.left : (largeur - bw) / 2;
    Object.assign(bulle.style, {
      left: `${Math.max(8, Math.min(gauche, largeur - bw - 8))}px`,
      top: `${haut}px`,
      bottom: "",
    });
  }
  static _ecouter() {
    if (Tutoriel._ecoute) return;
    let replacer = () => {
        if (Tutoriel._image) return;
        Tutoriel._image = requestAnimationFrame(() => {
          Tutoriel._image = 0;
          Tutoriel.placer();
        });
      },
      // un menu du jeu ouvert au toucher déplace la colonne de gauche
      apresClic = () => setTimeout(replacer, 400),
      clavier = (e) => {
        if (e.key == "Escape") Tutoriel.quitter();
      },
      ancrage = () => Tutoriel.afficher();
    window.addEventListener("scroll", replacer, true);
    window.addEventListener("resize", replacer);
    window.addEventListener("hashchange", ancrage);
    document.addEventListener("click", apresClic, true);
    document.addEventListener("keydown", clavier);
    Tutoriel._ecoute = () => {
      window.removeEventListener("scroll", replacer, true);
      window.removeEventListener("resize", replacer);
      window.removeEventListener("hashchange", ancrage);
      document.removeEventListener("click", apresClic, true);
      document.removeEventListener("keydown", clavier);
    };
  }
  static _fermerPrefs() {
    if (!Tutoriel._prefs) return;
    Tutoriel._prefs = false;
    if ($("#o_boiteParametre:visible").length) $("#o_boiteParametreClose").trigger("click");
  }
  /**
   * @static
   * @method fermer
   */
  static fermer() {
    Tutoriel._numero++;
    Tutoriel._cible = null;
    $("#o_tutoBulle, #o_tutoCadre").remove();
    Tutoriel._fermerPrefs();
    if (Tutoriel._ecoute) Tutoriel._ecoute();
    Tutoriel._ecoute = null;
  }
  /**
   * @static
   * @method terminer
   */
  static terminer() {
    let etat = Tutoriel.etat();
    if (etat.parcours && !etat.termines.includes(etat.parcours)) etat.termines.push(etat.parcours);
    etat.parcours = null;
    etat.etape = 0;
    Tutoriel._garder(etat);
    Tutoriel.fermer();
    $("#o_tutoParcours").html(Tutoriel.boutons());
  }
  /**
   * @static
   * @method quitter
   */
  static quitter() {
    let etat = Tutoriel.etat();
    etat.parcours = null;
    etat.etape = 0;
    Tutoriel._garder(etat);
    Tutoriel.fermer();
    $.toast({
      ...TOAST_INFO,
      text: "Tutoriel arrêté : il reste dans Préférences → Général → Tutoriel.",
    });
  }
  /**
   * État du joueur : `propose` (notification déjà montrée), `termines`,
   * `parcours` en cours et son `etape`.
   *
   * @static
   * @method etat
   * @return {{propose: Boolean, termines: Array<String>, parcours: String|null, etape: Number}}
   */
  static etat() {
    let t = Utils.lireStockage(CLE_TUTORIEL, {})[Tutoriel._cle()] || {};
    return {
      propose: !!t.propose,
      termines: Array.isArray(t.termines) ? t.termines.filter((id) => TUTORIELS[id]) : [],
      parcours: TUTORIELS[t.parcours] ? t.parcours : null,
      etape: Number.isInteger(t.etape) && t.etape >= 0 ? t.etape : 0,
    };
  }
  static _garder(etat) {
    try {
      let tous = Utils.lireStockage(CLE_TUTORIEL, {});
      tous[Tutoriel._cle()] = etat;
      localStorage.setItem(CLE_TUTORIEL, JSON.stringify(tous));
    } catch (e) {
      /* stockage indisponible : le parcours ne reprend pas d'une page à l'autre */
    }
  }
  static _cle() {
    return typeof monProfil != "undefined" && monProfil && monProfil.pseudo
      ? String(monProfil.pseudo).toLowerCase()
      : "";
  }
}
Tutoriel._numero = 0;
Tutoriel._cible = null;
Tutoriel._prefs = false;
Tutoriel._ecoute = null;
Tutoriel._image = 0;
