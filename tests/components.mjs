// Renders every UI component in isolation (SSR) so a broken component fails CI even
// when no end-to-end flow reaches it. Playwright suites cover the interactive paths.
import test from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));

const store = { lang: "0" };
globalThis.localStorage = store;
globalThis.window = globalThis;
globalThis.location = {
  hash: "",
  pathname: "/",
  href: "http://localhost/",
  reload() {},
  replace() {},
};
globalThis.document = { documentElement: { lang: "en" } };
globalThis.matchMedia = () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
});
Object.defineProperty(globalThis, "navigator", {
  configurable: true,
  value: {
    language: "en",
    serviceWorker: { ready: Promise.resolve(null) },
  },
});

const h = React.createElement;
const t = (s) => s.split("|")[0];

test("every component renders without throwing", async () => {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: "error",
    appType: "custom",
    server: { middlewareMode: true, hmr: false },
    optimizeDeps: { noDiscovery: true },
  });
  try {
    const load = (path) => server.ssrLoadModule(path);
    const { Account } = await load("/src/features/Account.tsx");
    const { EmailSignIn } = await load("/src/features/EmailSignIn.tsx");
    const { Interview } = await load("/src/features/Interview.tsx");
    const { Schemes } = await load("/src/features/Schemes.tsx");
    const { Documents } = await load("/src/features/Documents.tsx");
    const { Tracking } = await load("/src/features/Tracking.tsx");
    const { Coverage } = await load("/src/features/Coverage.tsx");
    const { Staff } = await load("/src/features/Staff.tsx");
    const { CloudMic } = await load("/src/features/CloudMic.tsx");
    const { Narrator } = await load("/src/features/Narrator.tsx");
    const { ErrorBoundary } = await load("/src/components/ErrorBoundary.tsx");
    const { default: Checklist } = await load("/src/components/Checklist.tsx");

    const noop = () => {};
    const match = [
      {
        i: 0,
        url: "https://www.pmjdy.gov.in/scheme",
        title: "PM Ujjwala Yojana",
      },
    ];
    const user = {
      guest: true,
      ai: true,
      token: "",
      extras: [],
      checked: 0,
      profile: { facts: {}, inbox: [] },
    };

    const cases = [
      ["Account", h(Account, { onLogin: noop }), "Welcome back"],
      [
        "EmailSignIn",
        h(EmailSignIn, { l: 0, onLogin: noop, back: noop }),
        "Email sign-in",
      ],
      [
        "Interview",
        h(Interview, {
          chat: {},
          setChat: noop,
          f: {},
          pending: null,
          stage: noop,
          save: noop,
          user,
          l: 0,
          skip: [],
          K: noop,
          go: noop,
        }),
        "Tell me about your situation",
      ],
      [
        "Schemes",
        h(Schemes, {
          f: { age: "40", bank: "1", everTax: "1", informal: "0", woman: "0" },
          l: 0,
          extras: [],
          open: noop,
          statuses: {
            missing: "More details needed",
            excluded: "Exclusion found",
            possible: "Potential match",
            review: "Manual review",
          },
        }),
        "Schemes",
      ],
      [
        "Documents",
        h(Documents, {
          matches: [{ i: 0, url: match[0].url, title: match[0].title }],
          l: 0,
        }),
        "Check your documents",
      ],
      [
        "Tracking",
        h(Tracking, {
          user: { ...user, guest: false },
          f: { age: "40" },
          update: noop,
          t,
        }),
        "tracker",
      ],
      ["Coverage", h(Coverage, { matches: match, l: 0 }), "coverage"],
      ["Staff", h(Staff, {}), "Scheme review"],
      [
        "CloudMic",
        h(CloudMic, {
          field: "situation",
          title: "Situation",
          message: "Message",
          ai: true,
          l: 0,
          token: "",
          reply: noop,
          onStart: noop,
          disabled: false,
        }),
        "voiceLaunch",
      ],
      ["Narrator", h(Narrator, { field: "situation", l: 0 }), "Read aloud"],
      ["Checklist", h(Checklist, { t }), "Distributor checklist"],
    ];

    for (const [name, element, marker] of cases) {
      const html = renderToStaticMarkup(element);
      assert.ok(html.length > 20, `${name} rendered empty markup`);
      assert.ok(
        html.includes(marker) || html.includes(marker.toLowerCase()),
        `${name} output is missing expected marker "${marker}"`,
      );
    }

    // ErrorBoundary passes children through, then renders a usable crash fallback.
    const child = h("span", null, "healthy child");
    const okBoundary = new ErrorBoundary({ children: child });
    okBoundary.props = { children: child };
    assert.ok(
      renderToStaticMarkup(okBoundary.render()).includes("healthy child"),
    );

    const crashed = new ErrorBoundary({ children: child });
    crashed.props = { children: child };
    crashed.state = {
      ...crashed.state,
      ...ErrorBoundary.getDerivedStateFromError(),
    };
    const fallback = renderToStaticMarkup(crashed.render());
    assert.ok(fallback.includes("Something went wrong"));
    assert.ok(fallback.includes("Reload HaqEngine"));
    assert.ok(fallback.includes("Start from the beginning"));
    assert.ok(fallback.includes("Reference: "));

    // A render crash reports itself to /api/client-error with a bounded payload.
    const requests = [];
    const originalFetch = globalThis.fetch;
    const originalConsole = console.error;
    globalThis.fetch = async (url, init) => {
      requests.push({ url, init });
      return { ok: true };
    };
    console.error = () => {};
    try {
      crashed.componentDidCatch(new Error("render-probe"), {
        componentStack: "\n  at BrokenComponent",
      });
    } finally {
      console.error = originalConsole;
      globalThis.fetch = originalFetch;
    }
    assert.equal(requests.length, 1);
    assert.ok(String(requests[0].url).endsWith("/api/client-error"));
    const body = JSON.parse(requests[0].init.body);
    assert.equal(body.kind, "render-crash");
    assert.equal(body.message, "render-crash / Error");
    assert.ok(!JSON.stringify(body).includes("BrokenComponent"));
    assert.ok(!body.stack && !body.url);
  } finally {
    await server.close();
  }
});
