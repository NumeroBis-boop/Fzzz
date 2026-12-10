import { readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

/**
 * Google Sheet simulé en mémoire, piloté par le vrai script du fichier
 * (google-sheet/export-rapports.gs, ou stats-membres.gs) : SpreadsheetApp,
 * LockService, ContentService, Utilities et Charts réduits à ce que les
 * scripts utilisent. Les formules, formats, validations et graphiques sont
 * notés, pas calculés.
 */
const code = (script: string) =>
  readFileSync(join(import.meta.dir, "..", "google-sheet", script), "utf8");

type Grille = unknown[][];

/**
 * Onglet simulé. Comme Google Sheets : grille de `lignesMax` × 26 au départ,
 * écriture hors de la grille refusée, suppression de toutes les lignes non
 * figées refusée.
 */
export function feuille(nom: string, grille: Grille = [], lignesMax = 1000) {
  let colonnesMax = 26,
    figees = 0;
  // les lignes après `apres` descendent de n, valeurs et cases notées
  const decalerLignes = (apres: number, n: number) => {
    if (grille.length > apres)
      grille.splice(apres, 0, ...Array.from({ length: n }, () => [] as unknown[]));
    for (const table of [f.fonds, f.formats, f.formules] as Record<string, unknown>[]) {
      const cles = Object.keys(table)
        .map((k) => k.split(",").map(Number) as [number, number])
        .filter(([r]) => r > apres)
        .sort((a, b) => b[0] - a[0]);
      for (const [r, col] of cles) {
        table[`${r + n},${col}`] = table[`${r},${col}`];
        delete table[`${r},${col}`];
      }
    }
  };
  const f: any = {
    nom,
    grille,
    getMaxRows: () => lignesMax,
    getMaxColumns: () => colonnesMax,
    insertRowsAfter: (r: number, n: number) => {
      lignesMax += n;
      decalerLignes(r, n);
    },
    // n lignes vides insérées avant r : les lignes à partir de r descendent, avec
    // leurs formats ; les nouvelles n'ont pas de format (lequel Sheets leur donne
    // n'est pas simulé)
    insertRowsBefore: (r: number, n: number) => {
      lignesMax += n;
      decalerLignes(r - 1, n);
    },
    insertColumnsAfter: (c: number, n: number) => {
      colonnesMax += n;
    },
    // ligne insérée avant r : les lignes à partir de r descendent d'une ligne
    insertRowBefore: (r: number) => {
      lignesMax += 1;
      if (grille.length >= r - 1) grille.splice(r - 1, 0, []);
    },
    deleteColumns: (c: number, n: number) => {
      if (c < 1 || c + n - 1 > colonnesMax) throw new Error("Those columns are out of bounds.");
      for (const l of grille) l.splice(c - 1, n);
      colonnesMax -= n;
    },
    // colonne insérée au milieu : les cases à sa droite glissent d'une colonne,
    // la nouvelle prend la mise en forme de sa voisine de gauche, comme dans Sheets
    insertColumnAfter: (c: number) => {
      colonnesMax += 1;
      for (const l of grille) if (l.length > c) l.splice(c, 0, "");
      for (const table of [f.fonds, f.formats, f.formules] as Record<string, unknown>[]) {
        const cles = Object.keys(table)
          .map((k) => k.split(",").map(Number) as [number, number])
          .filter(([, col]) => col > c)
          .sort((a, b) => b[1] - a[1]);
        for (const [r, col] of cles) {
          table[`${r},${col + 1}`] = table[`${r},${col}`];
          delete table[`${r},${col}`];
        }
        if (table != f.formules)
          for (const k of Object.keys(table)) {
            const [r, col] = k.split(",").map(Number);
            if (col == c) table[`${r},${c + 1}`] = table[k];
          }
      }
    },
    // colonne insérée avant c : les cases à partir de c glissent d'une colonne, la
    // nouvelle prend la mise en forme de sa voisine de droite
    insertColumnBefore: (c: number) => {
      colonnesMax += 1;
      for (const l of grille) if (l.length >= c - 1) l.splice(c - 1, 0, "");
      for (const table of [f.fonds, f.formats, f.formules] as Record<string, unknown>[]) {
        const cles = Object.keys(table)
          .map((k) => k.split(",").map(Number) as [number, number])
          .filter(([, col]) => col >= c)
          .sort((a, b) => b[1] - a[1]);
        for (const [r, col] of cles) {
          table[`${r},${col + 1}`] = table[`${r},${col}`];
          delete table[`${r},${col}`];
        }
        if (table != f.formules)
          for (const k of Object.keys(table)) {
            const [r, col] = k.split(",").map(Number);
            if (col == c + 1) table[`${r},${c}`] = table[k];
          }
      }
      for (const v of f.validations) if (v.c >= c) v.c += 1;
    },
    // mise en forme demandée par le script : hauteur forcée et alignement par ligne
    hauteurs: {} as Record<number, number>,
    alignements: {} as Record<number, string>,
    // onglet « Statistiques » : formules et formats par case « ligne,colonne »
    formules: {} as Record<string, string>,
    formats: {} as Record<string, string>,
    // couleurs de fond par case « ligne,colonne » (null : fond retiré)
    fonds: {} as Record<string, string | null>,
    validations: [] as { r: number; c: number; nl: number; nc: number; regle: any }[],
    graphiques: [] as any[],
    // mise en forme conditionnelle : condition, couleur, gras, italique, plages
    reglesConditionnelles: [] as any[],
    setConditionalFormatRules: (r: any[]) => {
      f.reglesConditionnelles = r;
    },
    largeurs: {} as Record<number, number>,
    cachees: [] as number[],
    setColumnWidth: (c: number, l: number) => {
      f.largeurs[c] = l;
    },
    hideColumns: (c: number) => {
      f.cachees.push(c);
    },
    lignesCachees: [] as number[],
    hideRows: (r: number) => {
      f.lignesCachees.push(r);
    },
    newChart: () => {
      const g: any = { plages: [], options: {} },
        b: any = {
          setChartType: (t: string) => ((g.type = t), b),
          addRange: (p: any) => (g.plages.push(p.adresse), b),
          setNumHeaders: (n: number) => ((g.titres = n), b),
          setPosition: (r: number, c: number) => ((g.position = [r, c]), b),
          setOption: (k: string, v: unknown) => ((g.options[k] = v), b),
          build: () => g,
        };
      return b;
    },
    insertChart: (g: any) => {
      f.graphiques.push(g);
    },
    // graphiques déjà là : options et plages relues, modifiés en place (updateChart)
    majGraphiques: 0,
    getCharts: () =>
      f.graphiques.map((g: any) => ({
        getOptions: () => ({ get: (k: string) => g.options[k] }),
        getRanges: () =>
          g.plages.map((p: any) => ({
            adresse: p,
            getColumn: () => p.c,
            getNumColumns: () => p.nc,
          })),
        modify: () => {
          const m: any = { ...g, plages: [...g.plages], options: { ...g.options } },
            b: any = {
              removeRange: (r: any) => (
                (m.plages = m.plages.filter((p: any) => p !== r.adresse)),
                b
              ),
              addRange: (r: any) => (m.plages.push(r.adresse), b),
              setOption: (k: string, v: unknown) => ((m.options[k] = v), b),
              build: () => ({ avant: g, apres: m }),
            };
          return b;
        },
      })),
    updateChart: (c: any) => {
      const i = f.graphiques.indexOf(c.avant);
      if (i == -1) throw new Error("graphique inconnu");
      f.graphiques[i] = c.apres;
      f.majGraphiques++;
    },
    getLastRow: () => {
      for (let r = grille.length; r > 0; r--)
        if (grille[r - 1]!.some((v) => v !== "" && v != null)) return r;
      return 0;
    },
    getLastColumn: () =>
      Math.max(
        0,
        ...grille.map((l) => {
          for (let c = l.length; c > 0; c--) if (l[c - 1] !== "" && l[c - 1] != null) return c;
          return 0;
        }),
      ),
    setFrozenRows: (n: number) => {
      figees = n;
    },
    deleteRows: (r: number, n: number) => {
      if (lignesMax - n <= figees)
        throw new Error("Sorry, it is not possible to delete all non-frozen rows.");
      grille.splice(r - 1, n);
      lignesMax -= n;
    },
    setRowHeightsForced: (r: number, n: number, h: number) => {
      for (let i = 0; i < n; i++) f.hauteurs[r + i] = h;
    },
    getRange: (r: number, c: number, nl = 1, nc = 1) => {
      if (r + nl - 1 > lignesMax || c + nc - 1 > colonnesMax)
        throw new Error("The coordinates of the range are outside the dimensions of the sheet.");
      const plage: any = {
        adresse: { r, c, nl, nc },
        getValues: () =>
          Array.from({ length: nl }, (_, i) =>
            Array.from({ length: nc }, (_, j) => grille[r - 1 + i]?.[c - 1 + j] ?? ""),
          ),
        setValues: (v: Grille) => {
          if (v.length != nl || v.some((l) => l.length != nc))
            throw new Error("The number of rows or columns in the data does not match the range.");
          v.forEach((l, i) =>
            l.forEach((x, j) => {
              while (grille.length < r + i) grille.push([]);
              grille[r - 1 + i]![c - 1 + j] = x;
            }),
          );
          return plage;
        },
        setValue: (x: unknown) => plage.setValues([[x]]),
        clearContent: () =>
          plage.setValues(Array.from({ length: nl }, () => Array.from({ length: nc }, () => ""))),
        // tri stable des lignes de la plage sur une colonne (numéro de colonne de l'onglet)
        sort: (o: { column: number; ascending?: boolean }) => {
          const j = o.column - c,
            cle = (x: unknown) => (x instanceof Date ? x.getTime() : x),
            lignes = plage.getValues().map((l: unknown[]) => [...l]);
          lignes.sort((a: unknown[], b: unknown[]) => {
            const x = cle(a[j]) as any,
              y = cle(b[j]) as any,
              ordre = x < y ? -1 : x > y ? 1 : 0;
            return o.ascending === false ? -ordre : ordre;
          });
          return plage.setValues(lignes);
        },
        // comme Apps Script : "#ffffff" pour une case sans couleur de fond
        getBackgrounds: () =>
          Array.from({ length: nl }, (_, i) =>
            Array.from({ length: nc }, (_, j) => f.fonds[`${r + i},${c + j}`] || "#ffffff"),
          ),
        setBackgrounds: (v: (string | null)[][]) => {
          if (v.length != nl || v.some((l) => l.length != nc))
            throw new Error("The number of rows or columns in the data does not match the range.");
          v.forEach((l, i) => l.forEach((x, j) => (f.fonds[`${r + i},${c + j}`] = x)));
          return plage;
        },
        setBackground: (x: string | null) =>
          plage.setBackgrounds(
            Array.from({ length: nl }, () => Array.from({ length: nc }, () => x)),
          ),
        setFontWeight: () => plage,
        setFormula: (x: string) => ((f.formules[`${r},${c}`] = x), plage),
        setNumberFormat: (x: string) => ((f.formats[`${r},${c}`] = x), plage),
        setDataValidation: (regle: any) => (f.validations.push({ r, c, nl, nc, regle }), plage),
        // comme Apps Script : chaque case de la plage devient une case à cocher décochée
        insertCheckboxes: () => {
          f.validations.push({ r, c, nl, nc, regle: { caseACocher: true } });
          return plage.setValues(
            Array.from({ length: nl }, () => Array.from({ length: nc }, () => false)),
          );
        },
        clearFormat: () => {
          for (let i = 0; i < nl; i++)
            for (let j = 0; j < nc; j++) {
              delete f.formats[`${r + i},${c + j}`];
              delete f.fonds[`${r + i},${c + j}`];
            }
          return plage;
        },
        setVerticalAlignment: (a: string) => {
          for (let i = 0; i < nl; i++) f.alignements[r + i] = a;
          return plage;
        },
      };
      return plage;
    },
  };
  return f;
}

/** Fichier simulé : onglets {nom: feuille}, doGet / doPost du script (`script` : son fichier). */
export function classeurSimule(
  onglets: Record<string, any> = {},
  fuseau = "Europe/Paris",
  script = "export-rapports.gs",
  /** propriétés du script (Paramètres du projet → Propriétés du script) */
  proprietes: Record<string, string> = {},
) {
  // ordre des onglets : insertSheet(nom, 0) le met en premier
  const ordre = Object.keys(onglets);
  const classeur = {
    getName: () => "Extension OUAF",
    getSpreadsheetTimeZone: () => fuseau,
    getSheetByName: (n: string) => onglets[n] || null,
    getSheets: () => ordre.map((n) => onglets[n]),
    insertSheet: (n: string, position?: number) => {
      ordre.splice(position ?? ordre.length, 0, n);
      return (onglets[n] = feuille(n));
    },
  };
  const avertissements: string[] = [],
    journalScript: string[] = [];
  const regle = (): any => {
    const v: any = { regle: {} },
      b: any = {
        requireDate: () => ((v.regle.date = true), b),
        requireValueInRange: (p: any, liste: boolean) => (
          (v.regle.plage = p.adresse),
          (v.regle.liste = liste),
          b
        ),
        setAllowInvalid: (x: boolean) => ((v.regle.invalideAcceptee = x), b),
        build: () => v.regle,
      };
    return b;
  };
  const regleConditionnelle = (): any => {
    const v: any = {},
      b: any = {
        whenNumberGreaterThan: (x: number) => ((v.condition = [">", x]), b),
        whenNumberLessThan: (x: number) => ((v.condition = ["<", x]), b),
        whenFormulaSatisfied: (x: string) => ((v.condition = ["formule", x]), b),
        setFontColor: (c: string) => ((v.couleur = c), b),
        setBold: (x: boolean) => ((v.gras = x), b),
        setItalic: (x: boolean) => ((v.italique = x), b),
        setRanges: (p: any[]) => ((v.plages = p.map((x) => x.adresse)), b),
        build: () => v,
      };
    return b;
  };
  // heure affichée dans un fuseau, en parties numériques
  const parties = (d: Date, tz: string) =>
    Object.fromEntries(
      new Intl.DateTimeFormat("en-CA", {
        timeZone: tz,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(d)
        .map((x) => [x.type, Number(x.value)]),
    );
  const verrous = { pris: 0, rendus: 0, occupe: false };
  // heure de Google : celle du PC, ou l'instant qu'un test fixe avec horloge()
  let instantFixe: number | null = null;
  class DateSimulee extends Date {
    constructor(...a: unknown[]) {
      super(...((a.length ? a : [instantFixe ?? Date.now()]) as [number]));
    }
  }
  const ctx: any = {
    Date: DateSimulee,
    console: {
      warn: (m: string) => avertissements.push(m),
      log: (m: string) => journalScript.push(m),
    },
    SpreadsheetApp: {
      getActiveSpreadsheet: () => classeur,
      newDataValidation: regle,
      newConditionalFormatRule: regleConditionnelle,
    },
    // formats utilisés par les scripts : jour, minute ou heure d'une date dans un fuseau
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      formatDate: (d: Date, tz: string, format: string) => {
        if (!["yyyy-MM-dd", "yyyy-MM-dd HH:mm", "yyyy-MM-dd HH:mm:ss", "HH:mm:ss"].includes(format))
          throw new Error("format non simulé : " + format);
        const p = Object.fromEntries(
          new Intl.DateTimeFormat("en-CA", {
            timeZone: tz,
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hourCycle: "h23",
          })
            .formatToParts(d)
            .map((x) => [x.type, x.value]),
        );
        const jour = `${p.year}-${p.month}-${p.day}`;
        if (format == "HH:mm:ss") return `${p.hour}:${p.minute}:${p.second}`;
        if (format == "yyyy-MM-dd HH:mm:ss") return `${jour} ${p.hour}:${p.minute}:${p.second}`;
        return format == "yyyy-MM-dd" ? jour : `${jour} ${p.hour}:${p.minute}`;
      },
      // ce jour (à minuit) ou cet instant, dans le fuseau donné
      parseDate: (texte: string, tz: string, format: string) => {
        if (format != "yyyy-MM-dd" && format != "yyyy-MM-dd HH:mm:ss")
          throw new Error("format non simulé : " + format);
        const [a, m, j, h = 0, mi = 0, s = 0] = texte.split(/[- :]/).map(Number),
          utc = Date.UTC(a!, m! - 1, j!, h, mi, s),
          p = parties(new Date(utc), tz),
          decalage = Date.UTC(p.year!, p.month! - 1, p.day!, p.hour!, p.minute!, s) - utc;
        return new Date(utc - decalage);
      },
    },
    Charts: {
      ChartType: {
        AREA: "AREA",
        COLUMN: "COLUMN",
        COMBO: "COMBO",
        LINE: "LINE",
        SCATTER: "SCATTER",
      },
    },
    LockService: {
      getScriptLock: () => ({
        waitLock: () => {
          verrous.pris++;
        },
        // verrou gardé par un autre export : tryLock rend false
        tryLock: () => (verrous.occupe ? false : (verrous.pris++, true)),
        releaseLock: () => {
          verrous.rendus++;
        },
      }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (k: string) => proprietes[k] ?? null,
        setProperty: (k: string, v: string) => {
          proprietes[k] = v;
        },
      }),
    },
    ContentService: {
      MimeType: { JSON: "json" },
      createTextOutput: (t: string) => ({ setMimeType: () => JSON.parse(t) }),
    },
  };
  vm.createContext(ctx);
  vm.runInContext(code(script), ctx);
  return {
    onglets,
    ordre,
    /** Fonctions du script, pour les appeler directement (STATS_OUAF, statistiques…). */
    script: ctx,
    /** Messages du journal d'Apps Script (console.warn). */
    avertissements,
    /** Messages console.log du script (journal d'exécution de l'éditeur). */
    journalScript,
    /** Verrous pris et rendus ; `occupe` : un autre export garde le verrou. */
    verrous,
    /** Fixe l'heure que lit le script (`new Date()`), instant ISO ; null : celle du PC. */
    horloge: (instant: string | null) => {
      instantFixe = instant == null ? null : Date.parse(instant);
    },
    doGet: () => ctx.doGet(),
    doPost: (corps: object) => ctx.doPost({ postData: { contents: JSON.stringify(corps) } }),
    /** Corps tel quel (requête illisible). */
    doPostBrut: (contenu: string) => ctx.doPost({ postData: { contents: contenu } }),
    /** Clés (colonne A) d'un onglet, titres exclus. */
    cles: (nom: string): string[] =>
      onglets[nom] ? onglets[nom].grille.slice(1).map((l: unknown[]) => String(l[0])) : [],
  };
}
