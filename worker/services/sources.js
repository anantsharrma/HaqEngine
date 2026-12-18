import { cycle, directory } from "../config.js";
import { portals, sources } from "../../src/rules.ts";
import { screen } from "../../src/services/catalog.ts";
import { digest, b64 } from "./security.js";
import { ensure } from "../errors.js";

const national = "https://www.myscheme.gov.in/search";
const sitemap = "https://www.myscheme.gov.in/sitemap.xml";
const maha = "https://mahadbt.maharashtra.gov.in/Home/Index";
const official = new Set([
  "transport.rajasthan.gov.in",
  "mahadbt.maharashtra.gov.in",
  "www.mahadbt.maharashtra.gov.in",
  "pmkisan.gov.in",
  "www.pmkisan.gov.in",
  "ladakibahin.maharashtra.gov.in",
  "pune.gov.in",
  "www.myscheme.gov.in",
  "www.pmsuryaghar.gov.in",
  "pmsuryaghar.gov.in",
  "www.pib.gov.in",
  "socialjustice.gov.in",
  "tribal.nic.in",
  "socialjusticehry.gov.in",
  "cdnbbsr.s3waas.gov.in",
  "www.pmuy.gov.in",
  "pmuy.gov.in",
  "jansuraksha.gov.in",
  "www.jansuraksha.gov.in",
  "financialservices.gov.in",
  "www.financialservices.gov.in",
  "www.pmjdy.gov.in",
  "www.labour.gov.in",
  "labour.gov.in",
  "www.nsap.nic.in",
  "nsap.nic.in",
  "www.pmvishwakarma.gov.in",
  "pmvishwakarma.gov.in",
  "ssp.rajasthan.gov.in",
  "www.india.gov.in",
  "india.gov.in",
  "nrega.nic.in",
  "www.nrega.nic.in",
  "rural.gov.in",
  "www.rural.gov.in",
  "pmayg.gov.in",
  "www.pmayg.gov.in",
  "janman.nic.in",
  "www.janman.nic.in",
  "nhm.gov.in",
  "www.nhm.gov.in",
  "wcd.nic.in",
  "www.wcd.nic.in",
  "scholarships.gov.in",
  "www.ayush.gov.in",
  "ayush.gov.in",
  "www.udyamimitra.gov.in",
]);
const builtins = screen({});
export function safeURL(raw, base) {
  try {
    const u = new URL(raw, base);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.port ||
      !official.has(u.hostname) ||
      u.href.length > 500
    )
      return;
    u.hash = "";
    return u.href;
  } catch {
    return;
  }
}
function watch(db, url, owner) {
  if (safeURL(url))
    db.run("INSERT OR IGNORE INTO watch(url,owner) VALUES(?,?)", url, owner);
}
export function seed(db) {
  watch(db, maha, "directory");
  // Supplement inaccessible portals with independently monitored government publications.
  // Each URL retains its own timestamp, fingerprint and failure status.
  watch(
    db,
    "https://www.pib.gov.in/FactsheetDetails.aspx?Id=150832&lang=3&reg=48",
    builtins[2].url,
  );
  watch(
    db,
    "https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=288677",
    builtins[3].url,
  );
  watch(
    db,
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2259251&lang=1&reg=1",
    builtins[4].url,
  );
  watch(
    db,
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2303702&lang=2&reg=48",
    builtins[5].url,
  );
  watch(
    db,
    "https://www.pmkisan.gov.in/Documents/RevisedPM-KISANOperationalGuidelines%28English%29.pdf",
    builtins[10].url,
  );
  watch(
    db,
    "https://ladakibahin.maharashtra.gov.in/LABHARTHI.pdf",
    builtins[11].url,
  );
  watch(
    db,
    "https://pune.gov.in/en/scheme/mukhyamantri-majhi-ladki-bahin-yojana/",
    builtins[11].url,
  );
  for (const row of builtins) watch(db, row.url, row.url);
  for (const url of [directory, national, sitemap]) watch(db, url, "directory");
  watch(
    db,
    "https://www.pib.gov.in/PressReleasePage.aspx?PRID=2290402&lang=2&reg=48",
    builtins[7].url,
  );
  watch(
    db,
    "https://tribal.nic.in/downloads/guidelines/post-matric/Post-matric-guidelines-15032023.pdf",
    builtins[9].url,
  );
  watch(
    db,
    "https://socialjustice.gov.in/writereaddata/UploadFile/Post%20Matric%20-ssed.pdf",
    builtins[8].url,
  );
  sources.forEach((url, i) => watch(db, url, portals[i ? 1 : 0]));
  watch(db, "https://www.pmuy.gov.in/faq.html", portals[0]);
  watch(db, "https://financialservices.gov.in/pmsby", builtins[2].url);
  watch(db, "https://financialservices.gov.in/pmjjby", builtins[3].url);
  for (const { url } of db.run(
    "SELECT url FROM candidates WHERE rules IS NOT NULL",
  ))
    watch(db, url, url);
}
export function candidate(db, raw, title) {
  const url = safeURL(raw);
  if (!url || builtins.some((x) => x.url === url)) return false;
  const u = new URL(url);
  const schemePath =
    /^\/schemes?\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname) ||
    /^\/(yojana|schemes|scheme)y?[a-z-]*\/[a-z0-9-]+\/?$/i.test(u.pathname) ||
    (/^(www\.)?(india\.gov\.in|ssp\.rajasthan\.gov\.in)$/.test(u.hostname) &&
      /^\/[a-z0-9-]{4,}\/?$/i.test(u.pathname));
  if (
    !(
      /^((www)\.)?mahadbt\.maharashtra\.gov\.in$/.test(u.hostname) &&
      /^\/SchemeData\/SchemeData$/i.test(u.pathname) &&
      /^\?str=[a-f0-9]{32,256}$/i.test(u.search)
    ) &&
    (u.search ||
      (!(
        (u.hostname === "www.myscheme.gov.in" &&
          /^\/schemes\/[a-zA-Z0-9_-]+\/?$/.test(u.pathname)) ||
        (u.hostname === "socialjusticehry.gov.in" &&
          /^\/[a-z0-9-]+\/$/.test(u.pathname)) ||
        (schemePath &&
          !/^(www\.)?(pmkisan|financialservices|www\.pmuy|pmuy)\./.test(
            u.hostname,
          ))
      ) &&
        !(
          u.hostname.endsWith(".gov.in") &&
          /^\/[a-z0-9-]{4,}\/?$/i.test(u.pathname) &&
          /scheme|yojana|benefit|allowance|pension/i.test(decodeURIComponent(u.pathname))
        )))
  )
    return false;
  db.run(
    "INSERT INTO candidates(url,title) VALUES(?,?) ON CONFLICT(url) DO UPDATE SET title=excluded.title WHERE rules IS NULL AND length(excluded.title)>length(title)",
    url,
    (title.trim() || u.pathname.split("/").filter(Boolean).pop()).slice(0, 140),
  );
  return true;
}
export function candidateSearch(db, phrases) {
  const words = (Array.isArray(phrases) ? phrases : [])
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z0-9\u0900-\u097F\u0A80-\u0AFF ]/g, " ")
    .split(/\s+/)
    .filter(
      (w) => w.length > 3 || /^(sbc|obc|ews|lpg|fee|gas|जमीन|वीज|ઘર)$/.test(w),
    );
  if (!words.length) return [];
  const terms = [...new Set(words)].filter(
    (w) =>
      ![
        "need",
        "help",
        "scheme",
        "support",
        "with",
        "from",
        "want",
        "have",
        "looking",
      ].includes(w),
  );
  terms.splice(12);
  if (!terms.length) return [];
  const score = terms
    .map(
      () =>
        "CASE WHEN instr(lower(title || ' ' || substr(url,1,instr(url||'?', '?')-1)),?)>0 THEN 1 ELSE 0 END",
    )
    .join("+");
  return db.run(
    "SELECT url,title FROM (SELECT url,title," +
      score +
      " AS relevance FROM candidates WHERE rules IS NULL) WHERE relevance>0 ORDER BY relevance DESC,url LIMIT 12",
    ...terms,
  );
}
async function download(url) {
  const signal = AbortSignal.timeout(10000);
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, {
      redirect: "manual",
      signal,
      headers: { Accept: "text/html,application/pdf,application/xml" },
    });
    if (res.status >= 300 && res.status < 400) {
      const target = res.headers.get("location");
      await res.body?.cancel();
      ensure(target && (url = safeURL(target, url)));
      continue;
    }
    ensure(
      res.ok &&
        res.body &&
        Number(res.headers.get("Content-Length") || 0) < 6000000,
    );
    const reader = res.body.getReader(),
      chunks = [];
    let count = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      count += value.length;
      if (count > 6000000) {
        await reader.cancel();
        throw Error();
      }
      chunks.push(value);
    }
    return { bytes: await new Blob(chunks).arrayBuffer(), url };
  }
  throw Error();
}
export async function fingerprintPDF(bytes) {
  ensure(
    new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-" &&
      bytes.byteLength > 128,
  );
  return b64(await crypto.subtle.digest("SHA-256", bytes));
}
async function inspect(db, row, snapshot) {
  const { bytes, url } = snapshot ?? (await download(row.url));
  if (
    /\.pdf($|\?)/i.test(row.url) ||
    new TextDecoder().decode(bytes.slice(0, 5)) === "%PDF-"
  )
    return { hash: await fingerprintPDF(bytes), kind: "PDF" };
  if (row.url === sitemap || row.url.endsWith(".xml")) {
    const xml = new TextDecoder().decode(bytes);
    let count = 0;
    for (const m of xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)) {
      const target = safeURL(m[1].trim());
      if (!target) continue;
      if (
        target.startsWith("https://www.myscheme.gov.in/") &&
        target.endsWith(".xml")
      ) {
        watch(db, target, "directory");
        count++;
      } else if (candidate(db, target, "")) count++;
    }
    ensure(count);
    return { hash: await digest(xml), kind: "Index" };
  }
  let body = "",
    main = "",
    current = null,
    found = 0;
  const links = [],
    docs = new Set();
  const parser = new HTMLRewriter()
    .on("body", {
      text(t) {
        body += t.text;
      },
    })
    .on("main, article, #main-content", {
      text(t) {
        main += t.text;
      },
    })
    .on(row.url === directory ? ".gen-list a[href]" : "a[href]", {
      element(e) {
        const href = safeURL(e.getAttribute("href"), url);
        current = null;
        if (!href) return;
        if (/\.pdf($|\?)/i.test(href)) docs.add(href);
        if (row.owner === "directory") {
          current = { url: href, title: "" };
          links.push(current);
        }
      },
      text(t) {
        if (current) current.title += t.text;
      },
    });
  await parser
    .transform(
      new Response(bytes, { headers: { "Content-Type": "text/html" } }),
    )
    .arrayBuffer();
  const clean = (main.length > 300 ? main : body).replace(/\s+/g, " ").trim();
  ensure(
    clean.length >= 250 &&
      !/just a moment|access denied|captcha verification/i.test(
        clean.slice(0, 350),
      ),
  );
  if (row.owner === "directory") {
    for (const item of links) if (candidate(db, item.url, item.title)) found++;
    // Dynamic directory pages sometimes embed detail URLs only in their hydration data.
    if (row.url === national) {
      const html = new TextDecoder().decode(bytes);
      for (const m of html.matchAll(
        /["'](?:https:\/\/www\.myscheme\.gov\.in)?(\/schemes\/[a-z0-9_-]+)["']/gi,
      )) {
        if (candidate(db, safeURL(m[1], national), "")) found++;
      }
    }
    ensure(found);
  } else for (const link of docs) watch(db, link, row.owner);
  const material = clean + "\n" + [...docs].sort().join("\n");
  return {
    hash: await digest(material),
    kind: "HTML",
    excerpt: clean.slice(0, 8000),
  };
}
export function record(db, row, result, now) {
  if (!result) {
    db.run(
      "UPDATE watch SET failed=1,due=? WHERE url=?",
      now + 3600000,
      row.url,
    );
    return;
  }
  const changed = !!row.hash && row.hash !== result.hash;
  if (changed) {
    db.set("pending:" + row.url, result.hash);
    if (!row.changed) {
      db.set("previous:" + row.url, db.get("excerpt:" + row.url) || "");
      db.set("baseline:" + row.url, row.hash);
    }
    if (row.owner !== "directory")
      db.run("UPDATE accounts SET due=0 WHERE vault IS NOT NULL");
  }
  if (result.excerpt) db.set("excerpt:" + row.url, result.excerpt);
  db.run(
    "UPDATE watch SET kind=?,hash=?,checked=?,due=?,failed=0,changed=CASE WHEN ? THEN ? ELSE changed END WHERE url=?",
    result.kind,
    result.hash,
    now,
    now + cycle,
    Number(changed),
    now,
    row.url,
  );
}
export function report(db) {
  return db
    .run(
      "SELECT url,owner,kind,checked,changed,failed,hash FROM watch ORDER BY changed DESC,failed DESC,checked DESC",
    )
    .map((r) => ({
      ...r,
      status: r.changed
        ? "Review change"
        : r.failed
          ? "Unavailable"
          : r.checked
            ? "Checked"
            : "Queued",
    }));
}
export async function discover(db, manual = false) {
  seed(db);
  const now = Date.now();
  if (manual) db.run("UPDATE watch SET due=0 WHERE due>0 AND checked>0");
  const batch = db.run(
    "SELECT * FROM watch WHERE due<=? ORDER BY due,checked LIMIT 8",
    now,
  );
  for (const row of batch) {
    try {
      record(db, row, await inspect(db, row), now);
    } catch {
      record(db, row, null, now);
    }
  }
  db.set("last", now);
  return report(db);
}

export async function recoverSource(db, env, request) {
  const expected = await digest("source-recovery-v1:" + env.ADMIN_TOKEN);
  ensure(
    env.ADMIN_TOKEN?.length >= 24 &&
      request.method === "POST" &&
      (await digest(request.headers.get("authorization") || "")) ===
        (await digest("Bearer " + expected)),
    403,
  );
  const original = request.headers.get("x-source"),
    url = safeURL(request.headers.get("x-final"));
  ensure(
    original &&
      url &&
      Number(request.headers.get("content-length") ?? Infinity) <= 6000000,
  );
  const row = db.run(
    "SELECT * FROM watch WHERE url=? AND failed=1",
    original,
  )[0];
  ensure(row, 409);
  const bytes = await request.arrayBuffer();
  try {
    const result = await inspect(db, row, { bytes, url });
    ensure(
      db.run(
        "SELECT url FROM watch WHERE url=? AND failed=1 AND checked=?",
        original,
        row.checked,
      ).length,
      409,
    );
    record(db, row, result, Date.now());
    return { ok: true };
  } catch {
    ensure(false, 422, "Source content could not be verified");
  }
}

// Accept only existing, reviewed catalogue owners. No profile or answers leave this service.
export async function verifyOwner(db, owner, now = Date.now()) {
  ensure(
    typeof owner === "string" &&
      (builtins.some((x) => x.url === owner) ||
        db.run(
          "SELECT 1 FROM candidates WHERE url=? AND rules IS NOT NULL",
          owner,
        ).length),
  );
  seed(db);
  const rows = db.run(
    "SELECT * FROM watch WHERE owner=? ORDER BY (url=owner) DESC,checked",
    owner,
  );
  const result = [];
  for (const row of rows
    .filter((r) => !r.checked || now - r.checked > 900000 || r.failed)
    .slice(0, 3)) {
    if (row.failed && row.due > now) continue;
    try {
      record(db, row, await inspect(db, row), now);
    } catch {
      record(db, row, null, now);
    }
  }
  for (const { url, checked, failed, changed } of db.run(
    "SELECT url,checked,failed,changed FROM watch WHERE owner=?",
    owner,
  ))
    result.push({ url, checked, failed, changed });
  return {
    sources: result,
    clear:
      result.length > 0 &&
      result.every(
        (r) => r.checked && !r.failed && !r.changed && now - r.checked <= cycle,
      ),
  };
}
