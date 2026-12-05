/**
 * Tutoriel : parcours guidés des outils de l'extension, un de base et un par
 * rôle (demande du mainteneur, 05/12/2026). Il montre et explique : aucun clic
 * ni envoi au jeu à la place du joueur, aucune requête (règles s5) ; au plus,
 * au clic du joueur, il remplit le formulaire de convoi comme un montant du
 * Récapitulatif. Une étape d'une autre page s'ouvre au clic sur « Suivant ».
 */
const CLE_TUTORIEL = "fzzz_tutoriel";
/** Attente d'un élément affiché après des lectures (Récapitulatif, Multi-flood…). */
const SONDES_CIBLE_TUTORIEL = 32;
const MS_SONDE_CIBLE_TUTORIEL = 250;
/** Recherche continuée, plus lente, d'un élément toujours absent après l'attente. */
const MS_SONDE_LENTE_TUTORIEL = 1000;
/** Mise en page téléphone du jeu (41em) : la bulle devient un panneau pleine largeur. */
const LARGEUR_PANNEAU_TUTORIEL = 656;
/** Écart entre l'élément montré et son cadre, en px. */
const MARGE_CADRE_TUTORIEL = 4;
/** Message « ✓ … » montré avant de passer seul à l'étape suivante. */
const MS_BRAVO_TUTORIEL = 1200;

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
  construction: {
    nom: "Construction",
    adresse: "/construction.php",
    groupe: "Laboratoire",
    est: (l) => /^\/construction\.php$/i.test(l.pathname),
  },
  ressources: {
    nom: "Ressources",
    adresse: "/Ressources.php",
    groupe: "Ressources",
    est: (l) => /^\/ressources\.php$/i.test(l.pathname),
  },
};

/**
 * Parcours. Une étape : `titre`, `texte` (HTML, ou fonction qui le rend), et
 * au besoin `page` (clé de PAGES_TUTORIEL ; sans : la page où l'on est),
 * `cible` (sélecteurs essayés dans l'ordre, le premier élément visible est
 * encadré), `proche` (encadrer son ancêtre le plus proche), `prefs` (onglet des
 * Préférences à ouvrir), `absent` (texte quand l'élément n'est pas affiché),
 * `telephone` (élément de la colonne de gauche, cachée par le jeu sur
 * téléphone), `parcours` (boutons vers d'autres parcours), `si` (fonction
 * rendant un booléen ou sa promesse : faux, l'étape est passée), `fait`
 * (fonction (cible, départ) : vraie une fois l'action montrée faite par le
 * joueur, l'étape suivante vient alors seule, après `bravo` ; `depart`
 * (fonction (cible)) donne l'état de départ), `clic` (sélecteur : le clic du
 * joueur dessus, qui peut changer de page, garde l'étape suivante), `sinon`
 * (étape de remplacement quand la cible n'apparaît pas, ou dès que `sinonSi`
 * est vraie) et `action` (fonction
 * rendant {libelle, faire} ou null : un bouton de la bulle).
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
          "Grenier, Passeur ou Chasseur : il est posé d'office pour les joueurs des listes des réglages de l'alliance, et tu peux le changer ici. Il choisit ton parcours du tutoriel ; en Chasseur, il fait aussi exporter tes chasses deux fois par semaine.",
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
        titre: "Parcours Grenier",
        page: "convois",
        texte: () =>
          Tutoriel.siteConvois()
            ? "Tu vas créer ta liste de livraisons, la trier, faire un vrai convoi et le noter sur le site de suivi, puis voir quand monter ton Étable à pucerons. Tu fais chaque action toi-même : le tutoriel te montre où toucher et passe à la suite quand c'est fait."
            : "Les réglages de ton alliance ne donnent pas de site de suivi des convois : ce parcours montre seulement quand monter ton Étable à pucerons.",
      },
      {
        titre: "Accepte le site de suivi",
        page: "convois",
        si: () => Tutoriel.siteConvois() && OuafSuivi.siteAccepte().then((a) => !a),
        cible: ".o_convoisSite .o_button",
        texte:
          "Touche <b>Accepter ce site</b> : rien ne part vers le site de suivi des convois sans ton accord.",
        fait: (cible) => !document.contains(cible),
        bravo: "Site accepté.",
      },
      {
        titre: "Ton mot de passe du site",
        page: "convois",
        si: () => Tutoriel.siteConvois() && OuafSuivi.codeEnregistre().then((c) => !c),
        prefs: "Convois",
        cible: "#o_ouafCode",
        proche: "p",
        texte:
          "Tape ton mot de passe du site de suivi, touche <b>Enregistrer</b>, puis recharge la page : ta liste affichera tes convois à faire. Il reste dans ce navigateur.",
      },
      {
        titre: "Crée ta liste",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: ["#o_convoisMembresTous", "#o_convoisMembreAjouter"],
        proche: "td",
        texte: () => {
          let n = Tutoriel.suivis();
          return `Ta liste, ce sont les membres à qui tu livres. Touche <b>+ Ajouter tous les membres</b> pour suivre toute l'alliance d'un coup, ou <b>+ Ajouter un membre à suivre</b> puis choisis-le.${n ? ` Tu en suis déjà ${numeral(n).format()} : ajoute-en ou passe à la suite.` : ""}`;
        },
        depart: () => Tutoriel.suivis(),
        fait: (cible, n) => Tutoriel.suivis() > n,
        bravo: "Liste complétée.",
      },
      {
        titre: "Ce que montre ta liste",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: ".o_convoisMembres thead",
        texte:
          "<b>Convoi à faire</b> : ce que tu dois encore livrer à ce membre, d'après le site. <b>Temps de trajet</b> et <b>Horaire de retour</b> : pour un convoi lancé maintenant. Le <b>✕</b> retire un membre ; <b>Total</b> : tout ce qui te reste à livrer.",
      },
      {
        titre: "Trie ta liste",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: "th[data-tri='reste']",
        texte:
          "Touche le <b>⇅</b> de <b>Convoi à faire</b> : les plus gros convois passent en tête (touche encore : ordre inverse). Le ⇅ de <b>Temps de trajet</b> met les plus proches d'abord. Ton tri reste la prochaine fois.",
        depart: () => Tutoriel.tri(),
        fait: (cible, t) => Tutoriel.tri() != t,
        bravo: "Liste triée.",
      },
      {
        titre: "Repère qui ne veut pas de convois",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: ".o_convoisStatutTete",
        absent: "Colonne décochée : l'étape suivante montre où la remettre.",
        texte:
          "Colonne <b>Statut des stocks</b> : <b>⚠️ Plein ⚠️</b> (et sa ligne barrée en rouge) = il ne veut pas recevoir de convois, ne lui envoie rien. <b>(+avance)</b> = il demande une avance. <b>✅</b> = il accepte les convois.",
      },
      {
        titre: "Choisis tes repères",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        prefs: "Convois",
        cible: "input[data-affichage='convoisSansReceptionColonne']",
        proche: ".o_sectionParam",
        texte:
          "Ici, coche comment repérer ces membres : ligne barrée, ligne en rouge, colonne Statut des stocks. Ton choix s'applique au prochain chargement de la page.",
      },
      {
        titre: "Prépare ton convoi",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: ".o_convoisMembreMontant",
        // liste lue sans montant à livrer : la variante ; site pas lu : on attend
        sinonSi: () =>
          Tutoriel.etatListe() == "lue" && !$(".o_convoisMembreMontant:visible").length,
        absent: () =>
          ({
            erreur: "Le site de suivi n'a pas répondu : pas de montant à toucher pour l'instant.",
            code: "Sans ton mot de passe du site de suivi (Préférences → Convois), ta liste n'a pas de montant.",
          })[Tutoriel.etatListe()] || "Ta liste se charge depuis le site de suivi…",
        texte:
          "Touche le montant d'un membre dans <b>Convoi à faire</b> : il devient le destinataire et les matériaux se remplissent, au plus ton stock et ce que tes ouvrières libres peuvent porter.",
        depart: () => Tutoriel.formulaire(),
        fait: (cible, f) => Tutoriel.convoiPret(f),
        bravo: "Convoi prêt.",
        sinon: {
          cible: "#pseudo_convoi",
          proche: "form",
          texte: () => {
            let d = Tutoriel.destinataireEssai();
            return d
              ? `Personne n'attend de convoi de toi en ce moment. Pour t'entraîner, envoie une avance de 1 matériau à <b>${Utils.echapper(d)}</b> : touche <b>Préparer l'avance d'essai</b>, le destinataire et le montant se remplissent (rien ne part).`
              : "Personne n'attend de convoi de toi en ce moment. Quand ce sera le cas, touche son montant dans ta liste : destinataire et matériaux se remplissent.";
          },
          action: () =>
            Tutoriel.destinataireEssai()
              ? { libelle: "Préparer l'avance d'essai", faire: () => Tutoriel.preparerEssai() }
              : null,
        },
      },
      {
        titre: "Lance le convoi",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: "input[name='convoi']",
        proche: "form",
        texte:
          "Vérifie le destinataire et les matériaux, puis touche <b>Lancer le convoi</b>. C'est toujours toi qui lances : l'extension ne clique jamais à ta place.",
        clic: "input[name='convoi']",
      },
      {
        titre: "Note-le sur le site de suivi",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: ".o_ouafEnvoyer:visible:not(:disabled)",
        absent:
          "Le bouton 📤 Envoyer au suivi n'est pas (encore) là. Si ton convoi manque dans « Convois en cours », le jeu l'a refusé (message en haut de la page) : « Précédent » pour recommencer.",
        texte:
          "Ton convoi est parti. Touche <b>📤 Envoyer au suivi</b> à côté de lui : il est noté sur le site (en avance si rien n'était prévu vers ce membre) et dans le forum, et ta liste se met à jour. Une fois <b>✅ Enregistré</b>, ne le renvoie pas.",
        fait: (cible) =>
          !$(cible).is(":visible") &&
          $(cible).closest(".o_ouafLigne").find(".o_ouafOui").is(":visible"),
        bravo: "Convoi enregistré sur le site de suivi.",
      },
      {
        titre: "Contrôle tes livraisons",
        page: "convois",
        si: () => Tutoriel.siteConvois(),
        cible: "#o_verifConvois",
        texte:
          "De temps en temps, touche <b>Vérifier</b> : les convois notés sur le site ces 7 derniers jours sont comparés aux messages de ta Messagerie, et ce qui ne colle pas passe en tête, en rouge.",
      },
      {
        titre: "Monter ton Étable à pucerons ?",
        page: "construction",
        cible: "#o_rentabiliteEtableLigne .o_spoilerBandeau",
        absent: "Bandeau absent : il s'affiche sous l'Étable à pucerons de cette page.",
        texte:
          "Chaque niveau d'étable fait porter ½ ressource de plus à chaque ouvrière, mais demande Communication avec les animaux deux niveaux au-dessus, payée en ouvrières. Touche ce bandeau pour savoir si le niveau suivant vaut le coup pour toi.",
        fait: (cible) => $(cible).hasClass("o_ouvert"),
        bravo: "Calcul ouvert.",
      },
      {
        titre: "Lis le conseil",
        page: "construction",
        cible: "#o_rentabiliteEtableLigne .o_spoilerContenu table",
        absent:
          "Calcul pas encore affiché : il vient dans le bandeau « Estimer le niveau de rentabilité du niveau supérieur », une fois ouvert et tes ouvrières lues.",
        texte:
          "Une ligne par niveau. <b>Ouvrières sacrifiées</b> : le prix de Communication avec les animaux. <b>Gain de capacité</b> : ce que chaque convoi portera en plus. En vert, <b>rentable</b> : monte-le. En rouge : les ouvrières qu'il te manque pour qu'il le devienne.",
      },
      {
        titre: "Parcours Grenier terminé",
        page: "construction",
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
          "Vue absente : affichage « Floods et chasses en cours » décoché dans Préférences → Alliance, ou case « Sans config alliance » cochée.",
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
    Tutoriel._sens = sens;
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
    if (!etape.si) return Tutoriel._afficherEtape(parcours, etat.etape, etape);
    let numero = ++Tutoriel._numero,
      sens = Tutoriel._sens;
    Promise.resolve()
      .then(() => etape.si())
      .then(
        (oui) => !!oui,
        () => false,
      )
      .then((oui) => {
        if (numero != Tutoriel._numero) return;
        if (oui) return Tutoriel._afficherEtape(parcours, etat.etape, etape);
        let j = Tutoriel.etapePossible(etat.parcours, etat.etape + sens, sens);
        if (j < 0) return sens > 0 ? Tutoriel.terminer() : Tutoriel.aller(etat.etape + 1, 1);
        let page = PAGES_TUTORIEL[parcours.etapes[j].page];
        if (!page || page.est(location)) return Tutoriel.aller(j, sens);
        // jamais un changement de page sans le clic du joueur : « Aller à la page … »
        let garde = Tutoriel.etat();
        garde.etape = j;
        Tutoriel._garder(garde);
        Tutoriel.afficher();
      });
  }
  static _afficherEtape(parcours, i, etape) {
    if (etape.prefs) {
      BoiteParametre.ouvrirOnglet(etape.prefs);
      Tutoriel._prefs = true;
    } else Tutoriel._fermerPrefs();
    Tutoriel._cible = null;
    Tutoriel._arreterAttente();
    Tutoriel._bulle(parcours, i, etape);
    if (!etape.cible) return Tutoriel.placer();
    let essais = 0,
      numero = ++Tutoriel._numero,
      // après l'attente, l'élément peut encore venir (forum ou site lent, menu du
      // jeu ouvert sur téléphone) : on le cherche encore, plus lentement
      chercher = () => {
        if (numero != Tutoriel._numero) return;
        let cible = Tutoriel.trouver(etape);
        if (cible && Tutoriel._montrer(cible, etape, numero)) return;
        // sans `sinonSi`, la variante remplace l'étape quand l'élément ne vient pas
        let sinon =
          etape.sinon &&
          (etape.sinonSi ? etape.sinonSi() : !cible && essais + 1 >= Tutoriel._sondes);
        if (sinon)
          return Tutoriel._afficherEtape(parcours, i, {
            ...etape,
            cible: undefined,
            proche: undefined,
            sinon: undefined,
            sinonSi: undefined,
            ...etape.sinon,
          });
        if (++essais < Tutoriel._sondes) return setTimeout(chercher, MS_SONDE_CIBLE_TUTORIEL);
        if (!cible) Tutoriel._note(Tutoriel._absent(etape));
        setTimeout(chercher, MS_SONDE_LENTE_TUTORIEL);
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
  /**
   * Encadre l'élément (défilé jusqu'à lui une seule fois par étape).
   *
   * @static
   * @method _montrer
   * @param {Element} cible
   * @param {any} etape
   * @param {Number} numero affichage de l'étape
   * @return {Boolean} faux : élément hors de l'écran
   */
  static _montrer(cible, etape, numero) {
    Tutoriel._cible = cible;
    let r = Tutoriel.emprise(cible),
      dehors = (r) =>
        r.bottom <= 0 || r.top >= window.innerHeight || r.right <= 0 || r.left >= window.innerWidth;
    if (
      Tutoriel._defile != numero &&
      (dehors(r) || r.top < 0 || r.bottom > window.innerHeight) &&
      cible.scrollIntoView
    ) {
      Tutoriel._defile = numero;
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
          : Tutoriel._absent(etape),
      );
      return false;
    }
    $("#o_tutoBulle .o_tutoNote:not(.o_tutoBravo)").hide();
    Tutoriel.placer();
    Tutoriel._attendre(etape, cible);
    return true;
  }
  /**
   * Attend que le joueur fasse l'action montrée (`fait`, `clic`) : écoute la
   * page seulement, sans rien lire ni envoyer.
   *
   * @static
   * @method _attendre
   * @param {any} etape
   * @param {Element} cible
   */
  static _attendre(etape, cible) {
    Tutoriel._arreterAttente();
    if (!etape.fait && !etape.clic) return;
    let i = Tutoriel.etat().etape,
      numero = Tutoriel._numero,
      depart = etape.depart ? etape.depart(cible) : null,
      fini = false,
      verifier = () => {
        if (fini || numero != Tutoriel._numero || !etape.fait) return;
        let ok = false;
        try {
          ok = !!etape.fait(cible, depart);
        } catch (e) {
          ok = false;
        }
        if (!ok) return;
        fini = true;
        Tutoriel._arreterAttente();
        $("#o_tutoBulle .o_tutoNote")
          .addClass("o_tutoBravo")
          .text("✓ " + (etape.bravo || "C'est fait."))
          .show();
        Tutoriel.placer();
        setTimeout(() => {
          if (numero == Tutoriel._numero) Tutoriel.aller(i + 1, 1);
        }, MS_BRAVO_TUTORIEL);
      },
      apres = () => setTimeout(verifier, 0),
      // bouton du jeu qui change de page : l'étape suivante est gardée avant
      clic = (/** @type {Event} */ e) => {
        let t = /** @type {Element} */ (e.target);
        if (!etape.clic || numero != Tutoriel._numero || !t || !t.closest) return;
        let vise = e.type == "submit" ? t.querySelector(etape.clic) : t.closest(etape.clic);
        if (!vise) return;
        let etat = Tutoriel.etat(),
          j = Tutoriel.etapePossible(etat.parcours, i + 1, 1);
        if (j < 0) return;
        etat.etape = j;
        Tutoriel._garder(etat);
      },
      observateur = new MutationObserver(verifier);
    observateur.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "style", "disabled"],
    });
    document.addEventListener("input", apres, true);
    document.addEventListener("change", apres, true);
    document.addEventListener("click", apres, true);
    document.addEventListener("click", clic, true);
    document.addEventListener("submit", clic, true);
    Tutoriel._verifier = verifier;
    Tutoriel._attente = () => {
      observateur.disconnect();
      document.removeEventListener("input", apres, true);
      document.removeEventListener("change", apres, true);
      document.removeEventListener("click", apres, true);
      document.removeEventListener("click", clic, true);
      document.removeEventListener("submit", clic, true);
    };
    verifier();
  }
  static _arreterAttente() {
    if (Tutoriel._attente) Tutoriel._attente();
    Tutoriel._attente = null;
    Tutoriel._verifier = null;
  }
  static _note(texte) {
    let $note = $("#o_tutoBulle .o_tutoNote");
    if ($note.is(":visible") && $note.text() == texte) return;
    $note.text(texte).show();
    Tutoriel.placer();
  }
  /** Texte d'un élément pas (encore) affiché : sans en deviner la cause. */
  static _absent(etape) {
    let a = typeof etape.absent == "function" ? etape.absent() : etape.absent;
    return a || "Pas encore affiché ici : il apparaîtra dès qu'il sera là.";
  }
  static _bulle(parcours, i, etape, action = "") {
    let bouton = typeof etape.action == "function" ? etape.action() : null,
      texte = typeof etape.texte == "function" ? etape.texte() : etape.texte;
    if (bouton)
      action += `<button type='button' class='o_button f_info o_tutoAction'>${Utils.echapper(bouton.libelle)}</button>`;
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
        <div class='o_tutoTexte'>${texte}</div>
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
      .on("click", ".o_tutoAller", () => Tutoriel.aller(i, 1))
      .on("click", ".o_tutoAction", () => {
        if (bouton) bouton.faire();
        if (Tutoriel._verifier) Tutoriel._verifier();
      });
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
    Tutoriel._arreterAttente();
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
   * Parcours Grenier : site de suivi des convois donné par les réglages de l'alliance.
   *
   * @static
   * @method siteConvois
   * @return {Boolean}
   */
  static siteConvois() {
    return typeof OuafSuivi != "undefined" && !!OuafSuivi.site();
  }
  static suivis() {
    return $("#o_convoisMembres tbody tr[data-pseudo]").length;
  }
  /**
   * Lecture du Récapitulatif, d'après sa ligne Total : « … » en lecture, « ? »
   * site en erreur, « — » sans mot de passe, un nombre une fois lu.
   *
   * @static
   * @method etatListe
   * @return {String} "lue", "attente", "erreur", "code" ; "" sans Récapitulatif
   */
  static etatListe() {
    let $total = $("#o_convoisMembres .o_convoisTotalMontant");
    if (!$total.length) return "";
    let $p = $total.children("span.small");
    if (!$p.length) return "lue";
    let t = $p.text().trim();
    return t == "…" ? "attente" : t == "?" ? "erreur" : "code";
  }
  static tri() {
    return $("#o_convoisMembres .o_triIcone").text();
  }
  static formulaire() {
    return ["#pseudo_convoi", "#input_nbNourriture", "#input_nbMateriaux"]
      .map((s) => String($(s).val() || ""))
      .join("|");
  }
  /**
   * Formulaire de convoi rempli (destinataire et ressources), changé depuis `depart`.
   *
   * @static
   * @method convoiPret
   * @param {String} depart formulaire() au début de l'étape
   * @return {Boolean}
   */
  static convoiPret(depart) {
    let nombre = (s) => parseInt(String($(s).val() || "").replace(/\D/g, "")) || 0;
    return (
      !!String($("#pseudo_convoi").val() || "").trim() &&
      nombre("#input_nbNourriture") + nombre("#input_nbMateriaux") > 0 &&
      Tutoriel.formulaire() != depart
    );
  }
  /**
   * Destinataire de l'avance d'essai : ligne « Destinataire du convoi d'essai »
   * des réglages de l'alliance (aucun pseudo dans le code), jamais le joueur.
   *
   * @static
   * @method destinataireEssai
   * @return {String} "" sans ligne
   */
  static destinataireEssai() {
    let g = typeof ReglagesAlliance != "undefined" ? ReglagesAlliance.garde() : null,
      d = (g && g.reglages.convoiEssai[0]) || "";
    return d && d.toLowerCase() != Tutoriel._cle() ? d : "";
  }
  /**
   * Au clic du joueur : 1 matériau vers le destinataire de l'essai, comme un
   * montant du Récapitulatif ; c'est lui qui lance le convoi.
   *
   * @static
   * @method preparerEssai
   */
  static preparerEssai() {
    let d = Tutoriel.destinataireEssai();
    if (!d || !$("#input_nbMateriaux").length) return;
    $("#input_nbNourriture, #nbNourriture").val("");
    CommerceFzzz.remplirDestinataire(d);
    let total = Utils.ouvrieres || 0;
    CommerceFzzz.ecrireConvoi(1, Math.max(1, total - Math.min(total, Utils.terrain || 0)));
    if ($("#input_nbMateriaux").val() == "0")
      Tutoriel._note("Pas de matériau en stock : l'avance d'essai attendra ta prochaine récolte.");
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
Tutoriel._sens = 1;
Tutoriel._sondes = SONDES_CIBLE_TUTORIEL;
Tutoriel._attente = null;
Tutoriel._verifier = null;
Tutoriel._defile = -1;
