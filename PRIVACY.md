# Privacy Policy — Fzzz (« Extension OUAF »)

**Last updated:** November 2026

Fzzz is a fork of Toolzzz. Unlike Toolzzz (its policy is kept below), Fzzz can send data outside the browser in three cases, all tied to the player's alliance. Nothing is sent to the authors of the extension, and there is no analytics or telemetry.

- **Member statistics (since 1.104.0, on by default).** Once a day, at the first game page the player opens, the extension sends the items checked in Préférences → « Partage de données » (TdP, CdF, FdF HB, FdF AB, VA, VC, Puceron, Champignonnière and, since 1.129.0, the total number of workers), with the player's pseudo, the day and the extension version, to the Google Apps Script of the alliance's « Stats membres » Google Sheet; since 1.107.0 it sends them again at the first page opened after the level of the player's Champignonnière or Étable à pucerons changes, when that level is shared. The address of that script is read in the alliance's hidden forum topic « Réglages de l'extension » (line « Google Sheet des stats membres »; the topic « Stats membres » before): without it, nothing is read or sent. The player is told before the first send. An unchecked item is no longer read nor sent; the sheet only learns that the player does not share it. Since 1.127.0, the « Stats membres » view of the Alliance menu reads, when the player opens it, the last relevé of every player from that sheet (read only; an item a player does not share is not returned); since 1.148.0 a chef's view (the players of the « Chefs » line of the settings topic) reads every shared item with the players' pseudos, another member's view the same items without the other players' pseudos (from 1.136.0 to 1.147.0, each item was shared with the chefs and, by choice, with the other members too); Champignonnière and Puceron are always shared. Since 1.123.0, when a player who is the lord of colonies opens the Ressources page (warehouses box checked in Préférences → Général), the extension also asks that script, at most once a day, for the Champignonnière level of those colonies: only their pseudos are sent, nothing is written.
- **Debug journal (since 1.145.0, on by default).** At most once a day, at a game page the player opens (never the Armée and attack pages), and only when an error was noted since the last send, the extension sends the notes of its debug journal written since that send (time, level, source, page, extension version, message and detail, Google script addresses and passwords masked), with the player's pseudo, the game server and the browser's user agent and script manager, to the same « Stats membres » script, which writes them in its « Journal » tab and keeps them. The player is not told; the box « Envoyer mon journal de débug les jours où il contient une erreur » of Préférences → « Partage de données » stops it.
- **Extension settings (since 1.148.0).** Once a day, at a game page the player opens (never the Armée and attack pages), and again the day the extension is updated, the extension sends its settings in that browser to the same « Stats membres » script, which writes them in its « Réglages extension » tab, one column per player and device: the extension version and name, the script manager, the browser's user agent, the window size, whether the account has the Compte+, the game server, which pages and displays are checked in Préférences, the value of each Préférences parameter and the boxes of « Partage de données », with the player's pseudo and a device name made of the browser, the system, the script manager and a random 4-character id kept in the browser (`fzzz_idAppareil`). No address and no password is sent. There is no box to stop it (maintainer's decision); without the « Google Sheet des stats membres » line, nothing is sent.
- **Combat and hunt reports (since 1.88).** When the player clicks « Exporter mes chasses » or « Exporter mes RC » (Préférences → Partage de données, or the Messagerie when shown there) and, since 1.109.0, without any click for the hunt reports of the players of the « Chasseurs » line of the alliance's hidden forum topic « Réglages de l'extension » (twice a week at most: at the first game page opened after Wednesday or Sunday 22:00; since 1.180.0 neither announced nor shown in Préférences, and no box turns it off: the alliance decides who is on that line; from 1.110.1 to 1.179.2 it needed the role « Chasseur » and the player's click on « Envoyer » of the hunt launcher, and a box of Préférences → « Partage de données » turned it off): the reports of the listed conversations are sent to the Google Apps Script of the alliance's sheet (players listed in the hidden forum topic « Réglages de l'extension », the topic « Export Google Sheet » before) or of the player's own sheet (address kept in the browser).
- **General chat archive (since 1.175.0).** Only for the players listed in the code (the maintainer), when they click « Exporter le CG » on the game's general chat page (`chat.php`): the messages then displayed on that page (time, pseudo, alliance tag and text, as every player of the server sees them) are sent to the Google Apps Script whose address and access code (jeton) that player entered in Préférences → « Partage de données » (kept in the browser, never shown again). Nothing is read from the game for it; the other players see neither the button nor the setting.
- **Convoy tracking (since 1.28).** Only for a player who accepted the convoy tracking site named in their alliance's hidden forum topic « Réglages de l'extension » (the OUAF's site was written in the code before), granted access to it and entered their password of that site in Préférences → Convois: their convoys are sent to that site (over plain http when the site is http). Since 1.138.0, the same player's profile on that site (its « Mon profil » page) also receives, once a day at the first game page the player opens and at the first page opened after one of these two levels changes, the levels of their Étable à pucerons and Champignonnière and their total number of workers (those away in a convoy included), read from the game's Construction and Reine pages; only into the site's profile of the same pseudo, and the site's « Je ne souhaite pas recevoir de convois » box is sent back as the site gives it. Accepting another site erases the stored password; the same site moved from http to https (same host) is not another site, its acceptance and password follow (1.166.5). Since 1.166.2, when the browser does not keep that site's login cookie (which holds the password, as the site's own page sets it), the extension sends that cookie itself with its requests, only to that site.

## Toolzzz policy (upstream)

## Data Collection

Toolzzz does **not** collect, store, or transmit any personal data to external servers.

## What the extension accesses

- **Fourmizzz game pages**: The extension reads the DOM of pages on `*.fourmizzz.fr` to display its in-game tools (chasse, combat, convoi, alliance, radar, etc.). All processing happens locally in your browser.
- **Local preferences and caches**: Toolzzz stores user settings and gameplay caches in the browser's `localStorage`, scoped to the `fourmizzz.fr` origin. Keys used:
  - `outiiil_parametre` — UI preferences (colors, dock position, toggles)
  - `outiiil_joueur` — local cache of player data viewed in-game
  - `outiiil_evolution` — local history of player stats over time
  - `outiiil_radar` — local radar tracking data
  - `outiiil_boiteActive` — which panel was last open
  - `fzzz_journal` — the extension's debug journal (its last 200 notes: notifications, errors, steps of its reads and sends; Google script addresses and passwords masked). The player can copy it with « Copier le journal de débug » (Préférences → Général) and paste it where they choose to report a bug; it is also sent to the alliance's « Stats membres » sheet on days with an error (below).
  - `fzzz_envoiReglages`, `fzzz_idAppareil` — when the extension settings were last sent to the alliance's « Stats membres » sheet, and the random 4-character id that names this browser in its « Réglages extension » tab (above).
- **Network requests**: The only requests Toolzzz initiates are to `*.fourmizzz.fr` itself (e.g. `classementAlliance.php`), to fetch in-game data the user is already authenticated to access. No request is sent to any other domain.

## Third-party services

Toolzzz does **not** use any third-party services, analytics, or telemetry.

## Data sharing

We do **not** sell, transfer, or share any user data with third parties. No data ever leaves your browser.

## Source code

Toolzzz is open source under GPL-3.0. The full source is available at <https://github.com/GuiEpi/toolzzz>.

## Contact

If you have questions about this privacy policy, please [open an issue](https://github.com/GuiEpi/toolzzz/issues).
