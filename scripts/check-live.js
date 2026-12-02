// Live connection check — run before pushing: `npm run check:live`
//
// Verifies the real backend the app talks to (values from .env.local):
//   1. configuration is present
//   2. Supabase Auth is reachable with the publishable key
//   3. the API answers and rejects missing / bad tokens:
//        VITE_API_MODE=supabase → the kanso_api RPC (no n8n executions used)
//        VITE_API_MODE=http     → the legacy n8n webhooks
//   4. (optional, http mode) CORS for a deployed front end
//   5. with a test account: log in → GET /me → PATCH /me → onboarding paths,
//      then the portfolio flow (Phase 2), roles (Phase 3) and pipeline (Phase 4)
//
// Step 5 needs a dedicated TEST account (never a real one) in .env.local:
//   SMOKE_TEST_EMAIL=...
//   SMOKE_TEST_PASSWORD=...
// Re-runs don't create data: they only read, write no-op updates, and hit the
// validation / conflict paths. On the first run, if the test account has no
// designer profile or company yet, one of each is created once.

const env = process.env;
const results = [];
let failed = false;

const icons = { ok: "✓", fail: "✗", warn: "!", skip: "-" };
function record(level, name, detail = "") {
  results.push({ level, name, detail });
  if (level === "fail") failed = true;
  const line = `  ${icons[level]} ${name}${detail ? `  — ${detail}` : ""}`;
  console.log(
    level === "fail"
      ? `\x1b[31m${line}\x1b[0m`
      : level === "warn"
        ? `\x1b[33m${line}\x1b[0m`
        : line,
  );
}

async function request(url, { method = "GET", headers = {}, body, timeoutMs = 15000 } = {}) {
  const res = await fetch(url, {
    method,
    headers: {
      Accept: "application/json",
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : undefined;
  } catch {
    json = undefined;
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function step(name, fn) {
  try {
    await fn();
  } catch (err) {
    const msg =
      err?.name === "TimeoutError"
        ? "timed out"
        : (err?.cause?.code ?? err?.message ?? String(err));
    record("fail", name, msg);
  }
}

let portfolioLive = false;
let rolesLive = false;
let pipelineLive = false;
// 1×1 transparent PNG used to test uploads.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const MODE = env.VITE_API_MODE ?? "mock";
/** supabase mode: every API call goes to the kanso_api RPC, never to n8n. */
const DIRECT = MODE === "supabase";
const api = (env.N8N_API_URL ?? "").replace(/\/+$/, "");
const supabaseUrl = (env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
const publishable = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? "";

/**
 * Call the API by its REST-style path ("/jobs?limit=5", POST "/roles/apply").
 * supabase mode: mapped to its kanso_api endpoint (same table as the app) and
 * answered as { status, json: body } from the envelope. http mode: the n8n
 * webhook at N8N_API_URL + path.
 */
async function apiRequest(path, { method = "GET", headers = {}, body } = {}) {
  if (!DIRECT) return request(`${api}${path}`, { method, headers, body });

  const url = new URL(path, "http://kanso.local");
  const endpoint = ROUTES[`${method} ${url.pathname}`];
  if (!endpoint) throw new Error(`no kanso_api endpoint for ${method} ${url.pathname}`);
  const input = method === "GET" ? Object.fromEntries(url.searchParams) : (body ?? {});
  const res = await request(`${supabaseUrl}/rest/v1/rpc/kanso_api`, {
    method: "POST",
    headers: { apikey: publishable, ...headers },
    body: { p_endpoint: endpoint, p_input: input },
  });
  if (res.status !== 200 || typeof res.json?.status !== "number") {
    // PostgREST itself answered (function missing, bad token, …).
    return { ...res, transport: true };
  }
  return {
    status: res.json.status,
    json: res.json.body,
    text: JSON.stringify(res.json.body),
    headers: res.headers,
  };
}

const { ROUTES } = DIRECT ? await import("../src/api/rpcClient.ts") : { ROUTES: {} };

console.log("\nKANSO live connection check\n");

// ── 1. Configuration ──────────────────────────────────────────────────────
console.log("Configuration");
const required = [
  ["VITE_SUPABASE_URL", supabaseUrl],
  ["VITE_SUPABASE_PUBLISHABLE_KEY", publishable],
  ...(DIRECT ? [] : [["N8N_API_URL", api]]),
];
for (const [key, value] of required) {
  if (value) record("ok", key, key.includes("KEY") ? `${value.slice(0, 16)}…` : value);
  else record("fail", key, "missing in .env.local");
}
if (DIRECT) {
  record("ok", "VITE_API_MODE", "supabase — the app calls kanso_api directly (no n8n executions)");
} else if (MODE === "http") {
  record(
    "warn",
    "VITE_API_MODE",
    'is "http" (legacy n8n API) — every request uses an n8n execution; switch to "supabase" (docs/phase-4-5-setup.md)',
  );
} else {
  record("warn", "VITE_API_MODE", `is "${MODE}" — the app uses the mock, not this backend`);
}
if (/sb_secret_|service_role/i.test(publishable)) {
  record("fail", "Publishable key", "looks like a SECRET key — never put it in the front end");
}
if (!DIRECT && api.includes("/webhook-test/")) {
  record("fail", "N8N_API_URL", "uses /webhook-test/ — use the Production URL (/webhook/)");
}

if (!failed) {
  // ── 2. Supabase ─────────────────────────────────────────────────────────
  console.log("\nSupabase Auth");
  await step("Auth reachable", async () => {
    const res = await request(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: publishable },
    });
    if (res.status !== 200) throw new Error(`HTTP ${res.status} ${res.text.slice(0, 120)}`);
    record("ok", "Auth reachable", "publishable key accepted");
    if (res.json?.external?.email === false)
      record("fail", "Email sign-in", "email provider is disabled");
    else record("ok", "Email sign-in enabled");
    if (res.json?.mailer_autoconfirm) {
      record("warn", "Confirm email is OFF", "fine for development — turn it on before launch");
    } else {
      record("ok", "Confirm email is ON", "new users must click the email link before logging in");
    }
  });

  // ── 3. API ──────────────────────────────────────────────────────────────
  if (DIRECT) await checkKansoApi();
  else await checkN8nApi();
}

/** supabase mode: kanso_api signed out, with a bad token, and the one-door rule. */
async function checkKansoApi() {
  console.log("\nAPI — kanso_api (Supabase RPC)");
  let reachable = false;
  await step("feed signed out → 200", async () => {
    const res = await apiRequest("/feed?limit=3");
    if (res.transport && res.status === 404) {
      throw new Error("kanso_api not found — run the Phase 4.5 SQL (docs/phase-4-5-setup.md)");
    }
    if (res.status !== 200 || !Array.isArray(res.json?.data?.items)) {
      throw new Error(
        `expected 200 with data.items, got HTTP ${res.status} ${res.text.slice(0, 160)}`,
      );
    }
    reachable = true;
    record(
      "ok",
      "feed signed out → 200",
      `${res.json.data.items.length} item(s) — the feed is public`,
    );
  });
  if (!reachable) return;

  // One endpoint per phase: all need sign-in.
  for (const path of ["/me", "/me/projects", "/jobs", "/me/applications"]) {
    await step(`GET ${path} signed out → 401`, async () => {
      const res = await apiRequest(path);
      if (res.status !== 401 || res.json?.error?.code !== "unauthorized") {
        throw new Error(
          `expected 401 unauthorized, got HTTP ${res.status} ${res.text.slice(0, 120)}`,
        );
      }
      record("ok", `GET ${path} signed out → 401`);
    });
  }
  await step("Fake token → 401", async () => {
    const res = await apiRequest("/me", { headers: { Authorization: "Bearer not-a-real-token" } });
    if (res.status !== 401)
      throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    record("ok", "Fake token → 401", "Supabase verifies the token before kanso_api runs");
  });
  await step("Only kanso_api is exposed", async () => {
    const res = await request(`${supabaseUrl}/rest/v1/rpc/make_initials`, {
      method: "POST",
      headers: { apikey: publishable },
      body: { p_name: "A B" },
    });
    if (res.status === 200)
      throw new Error("public.make_initials is callable — run the Phase 4.5 SQL");
    record("ok", "Only kanso_api is exposed", `helper functions refused (HTTP ${res.status})`);
  });
  portfolioLive = rolesLive = pipelineLive = true;
  record("ok", "n8n", "not called in supabase mode — the n8n API workflows can stay switched off");
}

/** Legacy http mode: the n8n webhooks of Phases 1–4 (each call is an execution). */
async function checkN8nApi() {
  console.log("\nn8n API (legacy)");
  await step("GET /me without token → 401", async () => {
    const res = await apiRequest(`/me`);
    if (res.status === 404) throw new Error("HTTP 404 — workflow not active, or wrong URL");
    if (res.status !== 401)
      throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    if (res.json?.error?.code !== "unauthorized")
      throw new Error(`unexpected body ${res.text.slice(0, 120)}`);
    record("ok", "GET /me without token → 401", "API is up and requires sign-in");
  });
  await step("GET /me with a fake token → 401", async () => {
    const res = await apiRequest(`/me`, { headers: { Authorization: "Bearer not-a-real-token" } });
    if (res.status !== 401) throw new Error(`expected 401, got HTTP ${res.status}`);
    record("ok", "GET /me with a fake token → 401", "tokens are verified with Supabase");
  });

  // Phase 2 — portfolio workflow (warning, not failure, until it's set up)
  await step("GET /feed signed out", async () => {
    const res = await apiRequest(`/feed?limit=3`);
    if (res.status === 404) {
      record(
        "warn",
        "Portfolio API not live yet",
        "GET /feed → 404: import and activate the Phase 2 workflow (docs/phase-2-setup.md)",
      );
      return;
    }
    if (res.status !== 200 || !Array.isArray(res.json?.data?.items)) {
      throw new Error(
        `expected 200 with data.items, got HTTP ${res.status} ${res.text.slice(0, 160)}`,
      );
    }
    portfolioLive = true;
    record(
      "ok",
      "GET /feed signed out → 200",
      `${res.json.data.items.length} item(s) on the first page — the feed is public`,
    );
  });
  if (portfolioLive) {
    // Every portfolio write must be a fixed path. A 404 here means an older
    // copy of the workflow (with `/projects/:id/...` paths) is still active.
    for (const path of ["/projects", "/projects/media", "/projects/publish", "/projects/delete"]) {
      await step(`POST ${path} without token → 401`, async () => {
        const res = await apiRequest(`${path}`, { method: "POST", body: {} });
        if (res.status === 404) {
          throw new Error(
            "HTTP 404 — webhook missing: re-import n8n/workflows/folio-api-portfolio.json (docs/phase-2-setup.md)",
          );
        }
        if (res.status !== 401)
          throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
        record("ok", `POST ${path} without token → 401`);
      });
    }
  }

  // Phase 3 — roles workflow (warning, not failure, until it's set up)
  await step("GET /jobs signed out", async () => {
    const res = await apiRequest(`/jobs`);
    if (res.status === 404) {
      record(
        "warn",
        "Roles API not live yet",
        "GET /jobs → 404: import and publish the Phase 3 workflow (docs/phase-3-setup.md)",
      );
      return;
    }
    if (res.status !== 401)
      throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    rolesLive = true;
    record("ok", "GET /jobs without token → 401");
  });
  if (rolesLive) {
    const routes = [
      ["GET", "/roles/mine"],
      ["GET", "/dashboard"],
      ["GET", "/talent"],
      ["POST", "/roles"],
      ["POST", "/roles/close"],
    ];
    for (const [method, path] of routes) {
      await step(`${method} ${path} without token → 401`, async () => {
        const res = await apiRequest(`${path}`, {
          method,
          body: method === "POST" ? {} : undefined,
        });
        if (res.status === 404) {
          throw new Error(
            "HTTP 404 — webhook missing: re-import n8n/workflows/folio-api-roles.json (docs/phase-3-setup.md)",
          );
        }
        if (res.status !== 401)
          throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
        record("ok", `${method} ${path} without token → 401`);
      });
    }
  }

  // Phase 4 — pipeline workflow (warning, not failure, until it's set up)
  await step("GET /me/applications signed out", async () => {
    const res = await apiRequest(`/me/applications`);
    if (res.status === 404) {
      record(
        "warn",
        "Pipeline API not live yet",
        "GET /me/applications → 404: import and publish the Phase 4 workflow (docs/phase-4-setup.md)",
      );
      return;
    }
    if (res.status !== 401)
      throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    pipelineLive = true;
    record("ok", "GET /me/applications without token → 401");
  });
  if (pipelineLive) {
    const routes = [
      ["POST", "/roles/apply"],
      ["POST", "/roles/withdraw"],
      ["POST", "/roles/save"],
      ["POST", "/roles/unsave"],
      ["GET", "/applicants"],
      ["POST", "/applications/status"],
      ["GET", "/shortlists"],
      ["POST", "/shortlists"],
      ["POST", "/shortlists/remove"],
    ];
    for (const [method, path] of routes) {
      await step(`${method} ${path} without token → 401`, async () => {
        const res = await apiRequest(`${path}`, {
          method,
          body: method === "POST" ? {} : undefined,
        });
        if (res.status === 404) {
          throw new Error(
            "HTTP 404 — webhook missing: re-import n8n/workflows/folio-api-pipeline.json (docs/phase-4-setup.md)",
          );
        }
        if (res.status !== 401)
          throw new Error(`expected 401, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
        record("ok", `${method} ${path} without token → 401`);
      });
    }
  }

  // ── 4. CORS (http mode, deployed site only; dev uses the Vite proxy) ────
  const origin = env.CHECK_CORS_ORIGIN;
  if (origin) {
    console.log("\nCORS");
    await step(`Preflight from ${origin}`, async () => {
      const res = await fetch(`${api}/me`, {
        method: "OPTIONS",
        headers: {
          Origin: origin,
          "Access-Control-Request-Method": "GET",
          "Access-Control-Request-Headers": "authorization",
        },
        signal: AbortSignal.timeout(15000),
      });
      const allowed = res.headers.get("access-control-allow-origin");
      if (allowed === origin || allowed === "*")
        record("ok", `Preflight from ${origin}`, `allowed (${allowed})`);
      else
        record(
          "fail",
          `Preflight from ${origin}`,
          `not allowed (got ${allowed ?? "no header"}) — add it to Allowed Origins on every webhook`,
        );
    });
  }
}

if (!failed) {
  // ── 5. Signed-in flow with the test account ─────────────────────────────
  console.log("\nSigned-in flow (test account)");
  const email = env.SMOKE_TEST_EMAIL;
  const password = env.SMOKE_TEST_PASSWORD;
  if (!email || !password) {
    record(
      "skip",
      "Skipped",
      "set SMOKE_TEST_EMAIL and SMOKE_TEST_PASSWORD in .env.local to test log-in and the API",
    );
  } else {
    let token;
    let userId;
    await step("Log in", async () => {
      const res = await request(`${supabaseUrl}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { apikey: publishable },
        body: { email, password },
      });
      if (res.status !== 200 || !res.json?.access_token) {
        throw new Error(
          `HTTP ${res.status} ${res.json?.msg ?? res.json?.error_description ?? res.text.slice(0, 120)}`,
        );
      }
      token = res.json.access_token;
      userId = res.json.user?.id;
      record("ok", "Log in", email);
    });

    if (token) {
      const auth = { Authorization: `Bearer ${token}` };
      let me;
      await step("GET /me", async () => {
        const res = await apiRequest(`/me`, { headers: auth });
        if (res.status !== 200) throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
        me = res.json?.data;
        if (!me?.profile?.id)
          throw new Error(`missing data.profile — got ${res.text.slice(0, 160)}`);
        if (me.profile.email?.toLowerCase() !== email.toLowerCase()) {
          throw new Error(`returned ${me.profile.email}, expected ${email}`);
        }
        record(
          "ok",
          "GET /me",
          `designer: ${me.designer ? "yes" : "no"}, companies: ${me.companies.length}`,
        );
      });

      if (me) {
        await step("PATCH /me (no-op)", async () => {
          const res = await apiRequest(`/me`, {
            method: "PATCH",
            headers: auth,
            body: { locale: me.profile.locale },
          });
          if (res.status !== 200) throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
          record("ok", "PATCH /me (no-op)", "updates are accepted");
        });

        await step("PATCH /me invalid value → 400", async () => {
          const res = await apiRequest(`/me`, {
            method: "PATCH",
            headers: auth,
            body: { locale: "xx" },
          });
          if (res.status !== 400 || res.json?.error?.code !== "invalid_locale") {
            throw new Error(
              `expected 400 invalid_locale, got HTTP ${res.status} ${res.text.slice(0, 120)}`,
            );
          }
          record(
            "ok",
            "PATCH /me invalid value → 400",
            "validation errors come back with their status",
          );
        });

        await step("POST /onboarding/designer", async () => {
          if (me.designer) {
            const res = await apiRequest(`/onboarding/designer`, {
              method: "POST",
              headers: auth,
              body: { headline: "Smoke test", primaryField: "branding" },
            });
            if (res.status !== 409)
              throw new Error(
                `expected 409 already_exists, got HTTP ${res.status} ${res.text.slice(0, 120)}`,
              );
            record(
              "ok",
              "POST /onboarding/designer → 409",
              "profile exists; duplicate correctly refused",
            );
          } else {
            const res = await apiRequest(`/onboarding/designer`, {
              method: "POST",
              headers: auth,
              body: { headline: "Smoke test designer", primaryField: "branding" },
            });
            if (res.status !== 200 || !res.json?.data?.designer)
              throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
            record(
              "ok",
              "POST /onboarding/designer → 200",
              "created the test account's designer profile (first run)",
            );
          }
        });

        await step("POST /onboarding/company invalid → 400", async () => {
          const res = await apiRequest(`/onboarding/company`, {
            method: "POST",
            headers: auth,
            body: { name: "" },
          });
          if (res.status !== 400 || res.json?.error?.code !== "invalid_name") {
            throw new Error(
              `expected 400 invalid_name, got HTTP ${res.status} ${res.text.slice(0, 120)}`,
            );
          }
          record("ok", "POST /onboarding/company invalid → 400", "nothing created");
        });

        if (me.companies.length === 0) {
          await step("POST /onboarding/company", async () => {
            const res = await apiRequest(`/onboarding/company`, {
              method: "POST",
              headers: auth,
              body: { name: "Smoke Test Co." },
            });
            if (res.status !== 200 || !res.json?.data?.companies?.length)
              throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
            record(
              "ok",
              "POST /onboarding/company → 200",
              "created the test account's company (first run only)",
            );
          });
        } else {
          record(
            "ok",
            "POST /onboarding/company",
            "skipped — test account already has a company (not repeated to avoid duplicates)",
          );
        }

        if (portfolioLive) await portfolioFlow({ auth, token, userId });
        if (rolesLive) await rolesFlow({ auth });
        if (pipelineLive) await pipelineFlow({ auth });
      }
    }
  }
}

// ── Phase 3: read-only checks plus validation paths (creates nothing) ────────
async function rolesFlow({ auth }) {
  console.log("\nRoles and matching (test account — read-only)");

  await step("GET /jobs", async () => {
    const res = await apiRequest(`/jobs?limit=5`, { headers: auth });
    if (res.status !== 200 || !Array.isArray(res.json?.data))
      throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
    const jobs = res.json.data;
    const matched = jobs.filter((j) => j.match).length;
    record("ok", "GET /jobs", `${jobs.length} live role(s), ${matched} with a match score`);
  });

  await step("GET /roles/mine", async () => {
    const res = await apiRequest(`/roles/mine`, { headers: auth });
    if (res.status !== 200 || !Array.isArray(res.json?.data))
      throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
    record(
      "ok",
      "GET /roles/mine",
      `${res.json.data.length} role(s) for the test account's companies`,
    );
  });

  await step("POST /roles invalid → 400", async () => {
    const res = await apiRequest(`/roles`, { method: "POST", headers: auth, body: { title: "" } });
    // 400 when the test account has a company; 403 no_company before it has one
    const code = res.json?.error?.code;
    if (
      !(res.status === 400 && code === "invalid_title") &&
      !(res.status === 403 && code === "no_company")
    ) {
      throw new Error(
        `expected 400 invalid_title, got HTTP ${res.status} ${res.text.slice(0, 120)}`,
      );
    }
    record("ok", "POST /roles invalid → " + res.status, "validation works; nothing created");
  });

  await step("GET /dashboard for an unknown role → 404", async () => {
    const res = await apiRequest(`/dashboard?roleId=00000000-0000-0000-0000-000000000000`, {
      headers: auth,
    });
    if (res.status !== 404)
      throw new Error(`expected 404, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    record("ok", "GET /dashboard for an unknown role → 404", "other companies' roles stay hidden");
  });
}

// ── Phase 4: read-only checks plus validation paths (creates nothing) ────────
async function pipelineFlow({ auth }) {
  console.log("\nPipeline (test account — read-only)");

  await step("GET /me/applications", async () => {
    const res = await apiRequest(`/me/applications`, { headers: auth });
    const data = res.json?.data;
    if (res.status !== 200 || !Array.isArray(data?.applied) || !Array.isArray(data?.saved)) {
      throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
    }
    record(
      "ok",
      "GET /me/applications",
      `${data.applied.length} applied, ${data.saved.length} saved`,
    );
  });

  await step("GET /shortlists", async () => {
    const res = await apiRequest(`/shortlists`, { headers: auth });
    if (res.status !== 200 || !Array.isArray(res.json?.data))
      throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
    record(
      "ok",
      "GET /shortlists",
      `${res.json.data.length} shortlisted across the test account's roles`,
    );
  });

  await step("POST /roles/apply to an unknown role → 404", async () => {
    const res = await apiRequest(`/roles/apply`, {
      method: "POST",
      headers: auth,
      body: { roleId: "00000000-0000-0000-0000-000000000000" },
    });
    // 404 for a designer; 403 no_designer_profile for an account without one
    if (res.status !== 404 && res.json?.error?.code !== "no_designer_profile") {
      throw new Error(`expected 404, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    }
    record("ok", `POST /roles/apply to an unknown role → ${res.status}`, "nothing created");
  });

  await step("POST /applications/status invalid → 404", async () => {
    const res = await apiRequest(`/applications/status`, {
      method: "POST",
      headers: auth,
      body: { applicationId: "00000000-0000-0000-0000-000000000000", status: "viewed" },
    });
    if (res.status !== 404)
      throw new Error(`expected 404, got HTTP ${res.status} ${res.text.slice(0, 120)}`);
    record(
      "ok",
      "POST /applications/status invalid → 404",
      "other companies' applications stay hidden",
    );
  });
}

// ── Phase 2: create → upload → attach → publish → feed → delete (cleans up) ──
async function portfolioFlow({ auth, token, userId }) {
  console.log("\nPortfolio flow (test account — everything is deleted again)");
  const storageHeaders = { apikey: publishable, Authorization: `Bearer ${token}` };
  let projectId;
  let imagePath;

  try {
    await step("GET /me/projects", async () => {
      const res = await apiRequest(`/me/projects`, { headers: auth });
      if (res.status !== 200 || !Array.isArray(res.json?.data?.projects)) {
        throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
      }
      const t = res.json.data.totals;
      record("ok", "GET /me/projects", `${t.published} published, ${t.drafts} draft(s)`);
    });

    await step("POST /projects → draft", async () => {
      const res = await apiRequest(`/projects`, {
        method: "POST",
        headers: auth,
        body: { title: "check:live smoke test", fields: ["Branding"], tools: ["Smoke"] },
      });
      if (res.status !== 201 || res.json?.data?.status !== "draft") {
        throw new Error(`expected 201 draft, got HTTP ${res.status} ${res.text.slice(0, 160)}`);
      }
      projectId = res.json.data.id;
      record("ok", "POST /projects → 201 draft");
    });
    if (!projectId || !userId) return;

    await step("Upload outside own folder is refused", async () => {
      const res = await fetch(
        `${supabaseUrl}/storage/v1/object/project-media/00000000-0000-0000-0000-000000000000/${projectId}/smoke.png`,
        {
          method: "POST",
          headers: { ...storageHeaders, "Content-Type": "image/png" },
          body: TINY_PNG,
          signal: AbortSignal.timeout(15000),
        },
      );
      if (res.ok)
        throw new Error(
          "upload into another user's folder was ACCEPTED — check the storage policies",
        );
      record("ok", "Upload outside own folder is refused", `HTTP ${res.status}`);
    });

    await step("Upload image to own folder", async () => {
      const path = `${userId}/${projectId}/smoke.png`;
      const res = await fetch(`${supabaseUrl}/storage/v1/object/project-media/${path}`, {
        method: "POST",
        headers: { ...storageHeaders, "Content-Type": "image/png" },
        body: TINY_PNG,
        signal: AbortSignal.timeout(15000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
      imagePath = path;
      record("ok", "Upload image to own folder", "storage policies allow it");
    });
    if (!imagePath) return;

    await step("POST /projects/media", async () => {
      const res = await apiRequest(`/projects/media`, {
        method: "POST",
        headers: auth,
        body: { projectId, path: imagePath, width: 1, height: 1 },
      });
      if (res.status !== 200 || res.json?.data?.coverPath !== imagePath) {
        throw new Error(
          `expected the image as cover, got HTTP ${res.status} ${res.text.slice(0, 160)}`,
        );
      }
      record("ok", "POST /projects/media", "first image became the cover");
    });

    await step("POST /projects/publish", async () => {
      const res = await apiRequest(`/projects/publish`, {
        method: "POST",
        headers: auth,
        body: { projectId },
      });
      if (res.status !== 200 || res.json?.data?.status !== "published") {
        throw new Error(`HTTP ${res.status} ${res.text.slice(0, 160)}`);
      }
      record("ok", "POST /projects/publish", "published");
    });

    await step("Published project is in the public feed", async () => {
      const res = await apiRequest(`/feed?limit=10`);
      if (!res.json?.data?.items?.some((p) => p.id === projectId))
        throw new Error("not found on the first feed page");
      record("ok", "Published project is in the public feed");
    });
  } finally {
    if (projectId) {
      await step("POST /projects/delete", async () => {
        const res = await apiRequest(`/projects/delete`, {
          method: "POST",
          headers: auth,
          body: { projectId },
        });
        if (res.status !== 200)
          throw new Error(
            `HTTP ${res.status} ${res.text.slice(0, 160)} — delete "check:live smoke test" by hand`,
          );
        record(
          "ok",
          "POST /projects/delete",
          `returned ${res.json.data.mediaPaths.length} file path(s) to clean up`,
        );
      });
    }
    if (imagePath) {
      await step("Delete uploaded image", async () => {
        const res = await fetch(`${supabaseUrl}/storage/v1/object/project-media`, {
          method: "DELETE",
          headers: { ...storageHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({ prefixes: [imagePath] }),
          signal: AbortSignal.timeout(15000),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text()).slice(0, 160)}`);
        record("ok", "Delete uploaded image", "storage cleaned up");
      });
    }
  }
}

// ── Summary ───────────────────────────────────────────────────────────────
const count = (level) => results.filter((r) => r.level === level).length;
console.log(
  `\n${failed ? "\x1b[31mFAILED\x1b[0m" : "\x1b[32mALL GOOD\x1b[0m"} — ` +
    `${count("ok")} passed, ${count("fail")} failed, ${count("warn")} warnings, ${count("skip")} skipped\n`,
);
process.exit(failed ? 1 : 0);
