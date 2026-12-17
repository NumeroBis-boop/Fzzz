import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";
import {
  entete,
  fichiersManifeste,
  globales,
  scriptsDePages,
  SERVEURS,
} from "../scripts/userscript";
import { creerPage } from "./harnais";

const RACINE = join(import.meta.dir, "..");
const config = readFileSync(join(RACINE, "wxt.config.ts"), "utf8");

describe("en-tête du script utilisateur", () => {
  const { js, css } = fichiersManifeste(config);

  test("reprend tous les scripts du manifeste, dans l'ordre", () => {
    expect(js[0]).toBe("js/bootstrap.js");
    expect(js.at(-1)).toBe("js/content.js");
    expect(js.indexOf("js/lib/jquery_3.2.1.js")).toBeLessThan(js.indexOf("js/class/Utils.js"));
    expect(js.indexOf("js/class/Utils.js")).toBeLessThan(js.indexOf("js/class/OuafSuivi.js"));
    expect(js).toContain("js/lib/highcharts_6.0.7.js");
    expect(css).toEqual(["css/outiiil.css", "css/toasts.css", "css/datatables.css"]);
    for (const f of [...js, ...css]) expect(existsSync(join(RACINE, "public", f))).toBe(true);
  });

  test("ne s'exécute que sur les serveurs s1 à s5", () => {
    const matches = entete("abc123", "9.9.9", config)
      .split("\n")
      .filter((l) => /^\/\/ @(match|include)/.test(l))
      .map((l) => l.split(/\s+/).at(-1));
    expect(SERVEURS).toEqual(["s1", "s2", "s3", "s4", "s5"]);
    expect(matches).toEqual(SERVEURS.map((s) => `*://${s}.fourmizzz.fr/*`));
  });

  test("manifeste et horloge de l'extension : serveurs s1 à s5, chacun avec les mêmes pages", () => {
    const hotes = (texte: string) =>
      [...texte.matchAll(/"(\*:\/\/[^"]*fourmizzz[^"]*)"/g)].map((m) => m[1] ?? "");
    expect(hotes(config).every((h) => /^\*:\/\/s[1-5]\.fourmizzz\.fr\//.test(h))).toBe(true);
    for (const s of SERVEURS)
      for (const page of ["*", "alliance.php*", "messagerie.php*"])
        expect(hotes(config)).toContain(`*://${s}.fourmizzz.fr/${page}`);
    expect(hotes(readFileSync(join(RACINE, "entrypoints/background.ts"), "utf8"))).toEqual(
      SERVEURS.map((s) => `*://${s}.fourmizzz.fr/*`),
    );
  });

  test("charge la couche GM avant tout le reste, à un commit fixe", () => {
    const requires = entete("abc123", "9.9.9", config)
      .split("\n")
      .filter((l) => l.startsWith("// @require"))
      .map((l) => l.split(/\s+/).at(-1));
    expect(requires[0]).toBe(
      "https://cdn.jsdelivr.net/gh/NumeroBis-boop/Fzzz@abc123/userscript/shim.js",
    );
    expect(requires).toHaveLength(js.length - scriptsDePages(config).length + 1);
    expect(requires.every((u) => u!.includes("@abc123/"))).toBe(true);
  });

  test("bibliothèques de certaines pages : ressources exécutées seulement sur ces pages", () => {
    const script = entete("abc123", "9.9.9", config),
      dePages = scriptsDePages(config);
    expect(dePages.map((d) => d.js)).toContain("js/lib/highcharts_6.0.7.js");
    expect(script).not.toMatch(/@require\s+\S*highcharts/);
    expect(script).toMatch(
      /@resource\s+fzzzJs0 \S*@abc123\/public\/js\/lib\/highcharts_6\.0\.7\.js/,
    );
    expect(script).toContain('["/alliance.php","/messagerie.php"].some(');
    expect(script).toContain(
      'eval(fzzzScript("fzzzJs0", "https://cdn.jsdelivr.net/gh/NumeroBis-boop/Fzzz@abc123/public/js/lib/highcharts_6.0.7.js") + "\\n;"); // js/lib/highcharts_6.0.7.js',
    );
  });

  test("eval d'une bibliothèque : ses déclarations restent accessibles ensuite", () => {
    const ctx: any = { window: {} };
    vm.createContext(ctx);
    const code = "function lancer() { return 42; }\nvar donnee = 1;",
      exports = globales(code)
        .map((n) => `window.${n} = ${n};`)
        .join(" ");
    // eval direct dans une fonction stricte : les déclarations n'en sortent pas, sauf par window
    vm.runInContext(
      `(function () { "use strict"; eval(${JSON.stringify(code + "\n;" + exports)}); })()`,
      ctx,
    );
    expect(ctx.window.lancer()).toBe(42);
    expect(ctx.window.donnee).toBe(1);
    expect(ctx.window.interne).toBeUndefined();
  });
});

describe("couche GM (userscript/shim.js)", () => {
  function charger() {
    const valeurs = new Map<string, unknown>();
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      GM_info: {
        script: {
          version: "9.9.9",
          downloadURL: "https://raw.test/fzzz.user.js",
          resources: [
            { name: "fzzzBase", url: "https://cdn.test/gh/x@abc/public/ouaf-autorisation.html" },
          ],
        },
      },
      GM_getValue: (c: string) => valeurs.get(c),
      GM_setValue: (c: string, v: unknown) => valeurs.set(c, v),
      GM_deleteValue: (c: string) => valeurs.delete(c),
      GM_listValues: () => [...valeurs.keys()],
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    return vm.runInContext("chrome", contexte);
  }

  test("horloge : échantillons des seules réponses du serveur de la page, rangés par serveur", async () => {
    const valeurs = new Map<string, unknown>(),
      ecouteurs: (() => void)[] = [];
    class FauxXHR {
      readyState = 0;
      responseURL = "";
      date = "";
      addEventListener(type: string, f: () => void) {
        if (type == "readystatechange") ecouteurs.push(f);
      }
      getResponseHeader() {
        return this.date;
      }
      send() {}
    }
    const contexte = vm.createContext({
      location: { hostname: "s1.fourmizzz.fr" },
      URL,
      window: { XMLHttpRequest: FauxXHR },
      GM_info: { script: { version: "9.9.9", resources: [] } },
      GM_getValue: (c: string) => valeurs.get(c),
      GM_setValue: (c: string, v: unknown) => valeurs.set(c, v),
      GM_deleteValue: (c: string) => valeurs.delete(c),
      GM_listValues: () => [...valeurs.keys()],
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    const repondre = async (url: string) => {
      const x = new FauxXHR();
      x.send();
      Object.assign(x, { responseURL: url, date: "Tue, 17 Nov 2026 12:00:00 GMT", readyState: 2 });
      ecouteurs.at(-1)!();
      // la chaîne de promesses du stockage, sans minuterie
      await new Promise((r) => setTimeout(r, 0));
    };
    await repondre("https://s1.fourmizzz.fr/Armee.php");
    // un autre serveur, ou le site hors jeu : pas l'horloge de cette page
    await repondre("https://s5.fourmizzz.fr/Armee.php");
    await repondre("https://www.fourmizzz.fr/");
    expect([...valeurs.keys()]).toEqual(["fzzz_horloge_s1"]);
    expect(valeurs.get("fzzz_horloge_s1")).toHaveLength(1);
  });

  test("adresses des fichiers statiques à la version installée", () => {
    const chrome = charger();
    expect(chrome.runtime.getURL("images/copy.png")).toBe(
      "https://cdn.test/gh/x@abc/public/images/copy.png",
    );
    expect(chrome.runtime.getManifest().version).toBe("9.9.9");
  });

  test("stockage et écouteurs de changement", async () => {
    const chrome = charger();
    const vus: unknown[] = [];
    chrome.storage.onChanged.addListener((ch: any, zone: string) =>
      vus.push([zone, ch.a.newValue]),
    );
    await chrome.storage.local.set({ a: [1, 2] });
    expect(await chrome.storage.local.get("a")).toEqual({ a: [1, 2] });
    expect(vus).toEqual([["local", [1, 2]]]);
    await chrome.storage.local.remove("a");
    expect(await chrome.storage.local.get("a")).toEqual({});
  });

  test("messages : mise à jour par l'adresse du script, API du site de suivi seulement", async () => {
    const chrome = charger();
    const SITE = "http://convois.example.org";
    expect(await chrome.runtime.sendMessage({ type: "fzzz_majVerifier" })).toEqual({
      statut: "userscript",
      url: "https://raw.test/fzzz.user.js",
    });
    for (const m of [
      { site: SITE, methode: "DELETE", chemin: "/api/mes" },
      { site: SITE, methode: "GET", chemin: "/admin" },
      // site des réglages de l'alliance : une origine http(s) seulement
      { methode: "GET", chemin: "/api/mes" },
      { site: "javascript:alert(1)", methode: "GET", chemin: "/api/mes" },
      { site: SITE + "/chemin", methode: "GET", chemin: "/api/mes" },
      { site: "http://convois.example.org@evil.example", methode: "GET", chemin: "/api/mes" },
    ])
      expect(await chrome.runtime.sendMessage({ type: "fzzz_ouaf", ...m })).toEqual({
        erreur: "requete",
      });
  });

  test("requête au site de suivi : envoyée à l'origine donnée, chemin de l'API ajouté", async () => {
    const valeurs = new Map<string, unknown>(),
      envoyees: any[] = [];
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      GM_info: { script: { version: "9.9.9", resources: [] } },
      GM_getValue: (c: string) => valeurs.get(c),
      GM_setValue: (c: string, v: unknown) => valeurs.set(c, v),
      GM_deleteValue: (c: string) => valeurs.delete(c),
      GM_listValues: () => [...valeurs.keys()],
      GM_xmlhttpRequest: (d: any) => {
        envoyees.push([d.method, d.url, d.data]);
        d.onload({ status: 200, responseText: '{"connecte":true}' });
      },
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    const chrome = vm.runInContext("chrome", contexte);
    expect(
      await chrome.runtime.sendMessage({
        type: "fzzz_ouaf",
        site: "https://convois.example.org:8443",
        methode: "POST",
        chemin: "/api/mes",
        corps: { a: 1 },
      }),
    ).toEqual({ ok: true, statut: 200, donnees: { connecte: true } });
    expect(envoyees).toEqual([["POST", "https://convois.example.org:8443/api/mes", '{"a":1}']]);
  });

  test("site de suivi redirigé vers une autre origine (passé en https) : origine finale rendue, rien sinon", async () => {
    let finalUrl: string | undefined;
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      GM_info: { script: { version: "9.9.9", resources: [] } },
      GM_getValue: () => undefined,
      GM_setValue: () => {},
      GM_deleteValue: () => {},
      GM_listValues: () => [],
      GM_xmlhttpRequest: (d: any) =>
        d.onload({ status: 200, responseText: '{"connecte":false}', finalUrl }),
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    const chrome = vm.runInContext("chrome", contexte);
    const envoyer = () =>
      chrome.runtime.sendMessage({
        type: "fzzz_ouaf",
        site: "http://convois.example.org",
        methode: "POST",
        chemin: "/api/session",
        corps: {},
      });
    finalUrl = "https://convois.example.org/api/session";
    expect(await envoyer()).toEqual({
      ok: true,
      statut: 200,
      donnees: { connecte: false },
      redirection: "https://convois.example.org",
    });
    for (finalUrl of ["http://convois.example.org/api/session", undefined, "pas une adresse"])
      expect(await envoyer()).toEqual({ ok: true, statut: 200, donnees: { connecte: false } });
  });

  test("cookie de connexion envoyé par l'extension : en-tête Cookie (Violentmonkey) et option cookie (Tampermonkey), un seul « nom=valeur »", async () => {
    const envoyees: any[] = [];
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      GM_info: { script: { version: "9.9.9", resources: [] } },
      GM_getValue: () => undefined,
      GM_setValue: () => {},
      GM_deleteValue: () => {},
      GM_listValues: () => [],
      GM_xmlhttpRequest: (d: any) => {
        envoyees.push(d);
        d.onload({ status: 200, responseText: "{}" });
      },
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    const chrome = vm.runInContext("chrome", contexte);
    const OUAF = {
      type: "fzzz_ouaf",
      site: "http://convois.example.org",
      methode: "GET",
      chemin: "/api/mes",
    };
    await chrome.runtime.sendMessage({ ...OUAF, cookie: "ouaf_mdp=a%20b%3Bc" });
    expect(envoyees[0].headers).toEqual({ Cookie: "ouaf_mdp=a%20b%3Bc" });
    expect(envoyees[0].cookie).toBe("ouaf_mdp=a%20b%3Bc");
    // sans cookie : ni en-tête ni option, le gestionnaire garde la main
    await chrome.runtime.sendMessage(OUAF);
    expect(envoyees[1].headers).toEqual({});
    expect("cookie" in envoyees[1]).toBe(false);
    // un second cookie ou une ligne d'en-tête de plus : refusé, rien n'est envoyé
    for (const cookie of ["ouaf_mdp=a; autre=b", "ouaf_mdp=a\r\nX: y", "ouaf_mdp=a b", "=a", 12])
      expect(await chrome.runtime.sendMessage({ ...OUAF, cookie })).toEqual({ erreur: "requete" });
    expect(envoyees).toHaveLength(2);
  });
});

describe("Userscripts (Safari iOS) : ni @resource ni GM_* synchrones", () => {
  function charger() {
    const valeurs = new Map<string, unknown>(),
      liens: string[] = [];
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      document: {
        head: { appendChild: (l: { href: string }) => liens.push(l.href) },
        createElement: () => ({}),
      },
      GM_info: {
        script: { version: "9.9.9" },
        scriptMetaStr:
          "// @resource fzzzBase https://cdn.test/gh/x@abc/public/ouaf-autorisation.html\n// @resource fzzzCss0 https://cdn.test/gh/x@abc/public/css/outiiil.css\n// @resource fzzzCss1 https://cdn.test/gh/x@abc/public/css/toasts.css",
      },
      GM: {
        getValue: async (c: string) => valeurs.get(c),
        setValue: async (c: string, v: unknown) => void valeurs.set(c, v),
        deleteValue: async (c: string) => void valeurs.delete(c),
        listValues: async () => [...valeurs.keys()],
      },
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    return { chrome: vm.runInContext("chrome", contexte), liens, valeurs };
  }

  test("feuilles de style liées depuis l'en-tête, adresses des images", () => {
    const { chrome, liens } = charger();
    expect(liens).toEqual([
      "https://cdn.test/gh/x@abc/public/css/outiiil.css",
      "https://cdn.test/gh/x@abc/public/css/toasts.css",
    ]);
    expect(chrome.runtime.getURL("images/copy.png")).toBe(
      "https://cdn.test/gh/x@abc/public/images/copy.png",
    );
  });

  test("stockage par GM.getValue / GM.setValue asynchrones", async () => {
    const { chrome, valeurs } = charger();
    const vus: unknown[] = [];
    chrome.storage.onChanged.addListener((ch: any) => vus.push([ch.a.oldValue, ch.a.newValue]));
    await chrome.storage.local.set({ a: 1 });
    await chrome.storage.local.set({ a: 2 });
    expect(valeurs.get("a")).toBe(2);
    expect(await chrome.storage.local.get("a")).toEqual({ a: 2 });
    expect(await chrome.storage.local.get(null)).toEqual({ a: 2 });
    expect(vus).toEqual([
      [undefined, 1],
      [1, 2],
    ]);
    await chrome.storage.local.remove("a");
    expect(await chrome.storage.local.get("a")).toEqual({});
  });
});

describe("export des RC : script du Google Sheet de l'alliance", () => {
  function charger(gm: Record<string, unknown>) {
    const contexte = vm.createContext({
      location: { hostname: "s5.fourmizzz.fr" },
      GM_info: { script: { version: "9.9.9" }, scriptMetaStr: "" },
      GM_getValue: () => undefined,
      GM_setValue: () => {},
      GM_deleteValue: () => {},
      GM_listValues: () => [],
      ...gm,
    });
    vm.runInContext(readFileSync(join(RACINE, "userscript/shim.js"), "utf8"), contexte);
    return vm.runInContext("chrome", contexte);
  }
  const URL_SCRIPT = "https://script.google.com/macros/s/AKfy_1-a/exec";

  test("en-tête : accès à script.google.com et à ses réponses", () => {
    const connect = entete("abc123", "9.9.9", config)
      .split("\n")
      .filter((l) => l.startsWith("// @connect"))
      .map((l) => l.split(/\s+/).at(-1));
    // le site de suivi des convois est donné par les réglages de l'alliance : n'importe quel hôte
    expect(connect).toEqual(["*", "script.google.com", "script.googleusercontent.com"]);
    expect(entete("abc123", "9.9.9", config)).toMatch(/@grant +GM\.xmlHttpRequest\n/);
  });

  test("seulement une adresse de script Google, en GET ou POST", async () => {
    const chrome = charger({ GM_xmlhttpRequest: () => {} });
    for (const [url, methode] of [
      ["https://evil.example/macros/s/AKfy/exec", "POST"],
      ["https://script.google.com/macros/s/AKfy/exec?x=1", "POST"],
      [URL_SCRIPT, "DELETE"],
    ])
      expect(await chrome.runtime.sendMessage({ type: "fzzz_sheet", url, methode })).toEqual({
        erreur: "requete",
      });
  });

  test("POST : JSON en texte brut, réponse du script relue", async () => {
    const requetes: any[] = [];
    const chrome = charger({
      GM_xmlhttpRequest: (d: any) => {
        requetes.push(d);
        d.onload({ status: 200, responseText: '{"ajoutees":2,"deja":1}' });
      },
    });
    expect(
      await chrome.runtime.sendMessage({
        type: "fzzz_sheet",
        url: URL_SCRIPT,
        methode: "POST",
        corps: { onglet: "BDD RC", lignes: [] },
      }),
    ).toEqual({ ok: true, statut: 200, donnees: { ajoutees: 2, deja: 1 } });
    expect(requetes[0].url).toBe(URL_SCRIPT);
    expect(requetes[0].headers["Content-Type"]).toBe("text/plain;charset=utf-8");
    expect(JSON.parse(requetes[0].data)).toEqual({ onglet: "BDD RC", lignes: [] });
  });

  // page où Google range la réponse d'un POST (adresse inventée)
  const PAGE_REPONSE =
    "https://script.googleusercontent.com/macros/echo?user_content_key=Abc_12-3&lib=Mxyz";
  const POST = { type: "fzzz_sheet", url: URL_SCRIPT, methode: "POST", corps: { suivi: {} } };

  test("redirection suivie en POST par le gestionnaire (405, Opera, 20/11/2026) : la page de réponse relue en GET", async () => {
    const requetes: any[] = [];
    const chrome = charger({
      GM_xmlhttpRequest: (d: any) => {
        requetes.push([d.method, d.url, d.data]);
        if (d.method == "POST")
          d.onload({
            status: 405,
            finalUrl: PAGE_REPONSE,
            responseText: "<html><title>Error 405 (Method Not Allowed)</title></html>",
          });
        else d.onload({ status: 200, finalUrl: d.url, responseText: '{"ok":true,"nouveau":true}' });
      },
    });
    expect(await chrome.runtime.sendMessage(POST)).toEqual({
      ok: true,
      statut: 200,
      donnees: { ok: true, nouveau: true },
    });
    // le script a tourné au POST : la relecture est un GET, sans corps
    expect(requetes).toEqual([
      ["POST", URL_SCRIPT, '{"suivi":{}}'],
      ["GET", PAGE_REPONSE, undefined],
    ]);
  });

  test("redirection rendue telle quelle par le gestionnaire : suivie en GET", async () => {
    const requetes: any[] = [];
    const chrome = charger({
      GM_xmlhttpRequest: (d: any) => {
        requetes.push([d.method, d.url]);
        if (d.method == "POST")
          d.onload({
            status: 302,
            responseHeaders: `content-type: text/html\r\nLocation: ${PAGE_REPONSE}\r\n`,
            responseText: "",
          });
        else d.onload({ status: 200, responseText: '{"ok":true}' });
      },
    });
    expect(await chrome.runtime.sendMessage(POST)).toEqual({
      ok: true,
      statut: 200,
      donnees: { ok: true },
    });
    expect(requetes).toEqual([
      ["POST", URL_SCRIPT],
      ["GET", PAGE_REPONSE],
    ]);
  });

  test("405 hors de la page de réponse de Google, relecture impossible : rien de plus, l'échec reste dit", async () => {
    const requetes: any[] = [];
    const chrome = charger({
      GM_xmlhttpRequest: (d: any) => {
        requetes.push(d.method);
        d.onload({ status: 405, finalUrl: URL_SCRIPT, responseText: "Method Not Allowed" });
      },
    });
    expect(await chrome.runtime.sendMessage(POST)).toMatchObject({ ok: false, statut: 405 });
    expect(requetes).toEqual(["POST"]);
    // une adresse de redirection qui n'est pas celle de Google n'est jamais suivie
    const ailleurs: any[] = [];
    const autre = charger({
      GM_xmlhttpRequest: (d: any) => {
        ailleurs.push(d.url);
        d.onload({ status: 302, responseHeaders: "Location: https://evil.example/x\r\n" });
      },
    });
    expect(await autre.runtime.sendMessage(POST)).toMatchObject({ ok: false, statut: 302 });
    expect(ailleurs).toEqual([URL_SCRIPT]);
    // page de réponse injoignable : erreur réseau
    const coupe = charger({
      GM_xmlhttpRequest: (d: any) =>
        d.method == "POST" ? d.onload({ status: 405, finalUrl: PAGE_REPONSE }) : d.onerror(),
    });
    expect(await coupe.runtime.sendMessage(POST)).toEqual({ erreur: "reseau" });
  });

  test("page d'erreur de Google au lieu de JSON : son texte gardé pour le journal", async () => {
    const chrome = charger({
      GM_xmlhttpRequest: (d: any) =>
        d.onload({
          status: 500,
          responseText:
            "<html><head><style>body{color:red}</style><title>Erreur</title></head><body><div>Exception: Cannot read properties of null (reading 'getRange') (ligne 120, fichier « Code »)</div></body></html>",
        }),
    });
    expect(
      await chrome.runtime.sendMessage({
        type: "fzzz_sheet",
        url: URL_SCRIPT,
        methode: "POST",
        corps: {},
      }),
    ).toEqual({
      ok: false,
      statut: 500,
      donnees: {},
      extrait:
        "Erreur Exception: Cannot read properties of null (reading 'getRange') (ligne 120, fichier « Code »)",
    });
  });

  test("Userscripts (Safari iOS) : site de suivi des convois par GM.xmlHttpRequest", async () => {
    const requetes: any[] = [];
    const chrome = charger({
      GM: {
        xmlHttpRequest: (d: any) => {
          requetes.push([d.method, d.url, d.data]);
          d.onload({ status: 200, responseText: '{"pseudo":"Alpha","champi":20}' });
        },
      },
    });
    expect(
      await chrome.runtime.sendMessage({
        type: "fzzz_ouaf",
        site: "http://convois.example.org",
        methode: "PUT",
        chemin: "/api/profil",
        corps: { champi: "20" },
      }),
    ).toEqual({ ok: true, statut: 200, donnees: { pseudo: "Alpha", champi: 20 } });
    expect(requetes).toEqual([["PUT", "http://convois.example.org/api/profil", '{"champi":"20"}']]);
    // aucun des deux : erreur réseau, pas d'exception
    expect(
      await charger({}).runtime.sendMessage({
        type: "fzzz_ouaf",
        site: "http://convois.example.org",
        methode: "GET",
        chemin: "/api/profil",
      }),
    ).toEqual({ erreur: "reseau" });
  });

  test("site de suivi injoignable : ce que le gestionnaire dit de l'échec est gardé pour le journal ; délai dépassé : sans réponse", async () => {
    const OUAF = {
      type: "fzzz_ouaf",
      site: "http://convois.example.org",
      methode: "GET",
      chemin: "/api/mes",
    };
    const echec = (r: unknown) =>
      charger({ GM_xmlhttpRequest: (d: any) => d.onerror(r) }).runtime.sendMessage(OUAF);
    expect(
      await echec({ status: 0, statusText: "", error: "net::ERR_CONNECTION_REFUSED" }),
    ).toEqual({ erreur: "reseau", detail: "statut 0, net::ERR_CONNECTION_REFUSED" });
    expect(await echec(undefined)).toEqual({ erreur: "reseau", detail: "" });
    expect(
      await charger({ GM: { xmlHttpRequest: (d: any) => d.ontimeout() } }).runtime.sendMessage(
        OUAF,
      ),
    ).toEqual({ erreur: "delai" });
  });

  test("script du Google Sheet injoignable : ce que le gestionnaire dit de l'échec est gardé pour le journal", async () => {
    const SHEET = { type: "fzzz_sheet", url: URL_SCRIPT, methode: "POST", corps: { suivi: {} } };
    const echec = (r: unknown) =>
      charger({ GM_xmlhttpRequest: (d: any) => d.onerror(r) }).runtime.sendMessage(SHEET);
    expect(await echec({ status: 0, statusText: "", error: "" })).toEqual({
      erreur: "reseau",
      detail: "statut 0",
    });
    expect(await echec({ status: 0, statusText: "", error: "net::ERR_CONNECTION_RESET" })).toEqual({
      erreur: "reseau",
      detail: "statut 0, net::ERR_CONNECTION_RESET",
    });
    expect(await echec(undefined)).toEqual({ erreur: "reseau" });
    expect(
      await charger({ GM_xmlhttpRequest: (d: any) => d.ontimeout() }).runtime.sendMessage(SHEET),
    ).toEqual({ erreur: "reseau", detail: "sans réponse après 60 s", delai: true });
    // la page de réponse en GET injoignable : sa cause aussi, sans autre relecture
    const urls: string[] = [];
    const coupe = charger({
      GM_xmlhttpRequest: (d: any) => {
        urls.push(d.method);
        d.method == "POST"
          ? d.onload({ status: 405, finalUrl: PAGE_REPONSE })
          : d.onerror({ status: 0 });
      },
    });
    expect(await coupe.runtime.sendMessage(SHEET)).toEqual({
      erreur: "reseau",
      detail: "statut 0",
    });
    expect(urls).toEqual(["POST", "GET"]);
  });

  test("Userscripts (Safari iOS) : GM.xmlHttpRequest ; script injoignable : erreur réseau", async () => {
    const chrome = charger({
      GM: { xmlHttpRequest: (d: any) => d.onerror() },
    });
    expect(
      await chrome.runtime.sendMessage({ type: "fzzz_sheet", url: URL_SCRIPT, methode: "GET" }),
    ).toEqual({ erreur: "reseau" });
  });
});

describe("bac à sable du gestionnaire de scripts : `window` n'y est pas la fenêtre de la page", () => {
  // journal du mainteneur, 12/11/2026, Firefox Android + Violentmonkey : « MouseEvent.initMouseEvent:
  // Argument 4 does not implement interface Window », 32 fois, en touchant un curseur
  test("curseur touché du doigt : l'événement de souris simulé a pour vue la vraie fenêtre, pas l'enveloppe du script", () => {
    const page = creerPage(["js/lib/jquery-ui_1.12.1.js"], "document.ontouchend = null;");
    // la bibliothèque tactile chargée comme dans un script utilisateur : son `window` est une enveloppe
    const source = readFileSync(
      join(import.meta.dir, "..", "public", "js/lib/jquery-ui-touch-punch_0.2.3.js"),
      "utf8",
    );
    page.lire(`(function (window) { ${source} })(Object.create(null))`);
    const vues = page.lire<boolean[]>(`(() => {
      let vues = [], creer = document.createEvent.bind(document);
      document.createEvent = (type) => {
        let e = new Event("mousedown", { bubbles: true });
        e.initMouseEvent = (...a) => vues.push(a[3] === document.defaultView);
        return e;
      };
      document.body.innerHTML = "<div id='curseur'></div>";
      $("#curseur").slider({ min: 0, max: 100 });
      let touche = { screenX: 5, screenY: 5, clientX: 5, clientY: 5, pageX: 5, pageY: 5 };
      for (let type of ["touchstart", "touchmove", "touchend"])
        $("#curseur").trigger($.Event(type, { originalEvent: { touches: [touche], changedTouches: [touche], preventDefault() {} } }));
      document.createEvent = creer;
      return vues;
    })()`);
    expect(vues.length).toBeGreaterThan(0);
    expect(vues.every((v) => v)).toBe(true);
  });

  test("aucun script ne donne `window` comme vue d'un événement qu'il fabrique", () => {
    const dossier = join(import.meta.dir, "..", "public", "js");
    const fichiers = (d: string): string[] =>
      readdirSync(d, { withFileTypes: true }).flatMap((f) =>
        f.isDirectory()
          ? fichiers(join(d, f.name))
          : f.name.endsWith(".js")
            ? [join(d, f.name)]
            : [],
      );
    const fautifs = [
      ...fichiers(dossier),
      join(import.meta.dir, "..", "userscript", "shim.js"),
    ].filter((f) =>
      /init(Mouse|UI|Keyboard)Event\((?:[^()]|\([^()]*\))*\bwindow\b|\bview\s*:\s*window\b/.test(
        readFileSync(f, "utf8").replace(/\/\/[^\n]*/g, ""),
      ),
    );
    expect(fautifs).toEqual([]);
  });
});
