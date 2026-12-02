// @vitest-environment node
// (Node, not jsdom: the route-table checks read the source and migration files.)

import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "./apiClient.ts";
import { createHttpApi, type MediaStorage } from "./httpApi.ts";
import { ROUTES, createRpcClient, type KansoRpc } from "./rpcClient.ts";

const ok = (data: unknown, status = 200) => ({ data: { status, body: { data } }, error: null });
const fail = (status: number, code: string, message: string) => ({
  data: { status, body: { error: { code, message } } },
  error: null,
});

function fakeRpc(
  reply: (endpoint: string, input: Record<string, unknown>) => unknown = () => ok({}),
) {
  const calls: { endpoint: string; input: Record<string, unknown> }[] = [];
  const rpc: KansoRpc = vi.fn(async (endpoint, input) => {
    calls.push({ endpoint, input });
    return reply(endpoint, input) as Awaited<ReturnType<KansoRpc>>;
  });
  return { rpc, calls };
}

describe("route table", () => {
  it("covers every path httpApi.ts calls", () => {
    const source = readFileSync(fileURLToPath(new URL("./httpApi.ts", import.meta.url)), "utf8");
    const used = new Set<string>();
    for (const m of source.matchAll(
      /client\.(get|post|put|patch|delete)(?:<[^>]*>)?\(\s*([^,)]+)/g,
    )) {
      const method = m[1].toUpperCase();
      for (const path of m[2].matchAll(/"(\/[^"]*)"/g)) used.add(`${method} ${path[1]}`);
    }
    expect(used.size).toBeGreaterThan(20);
    expect([...used].filter((route) => !(route in ROUTES))).toEqual([]);
  });

  it("only names endpoints the database's api.dispatch handles", () => {
    const dir = fileURLToPath(new URL("../../supabase/migrations/", import.meta.url));
    const sql = readdirSync(dir)
      .filter((f) => f.endsWith(".sql"))
      .sort()
      .map((f) => readFileSync(dir + f, "utf8"))
      .join("\n");
    // The last definition of api.dispatch wins.
    const dispatch = sql.slice(sql.lastIndexOf("create or replace function api.dispatch"));
    const handled = new Set([...dispatch.matchAll(/when '([a-z_]+)'/g)].map((m) => m[1]));
    handled.add("feed"); // public, handled before the switch
    expect(Object.values(ROUTES).filter((endpoint) => !handled.has(endpoint))).toEqual([]);
  });
});

describe("rpc client", () => {
  it("sends the mapped endpoint with the query or body as input", async () => {
    const { rpc, calls } = fakeRpc();
    const client = createRpcClient(rpc);
    await client.get("/talent", {
      roleId: "r1",
      field: null,
      openOnly: undefined,
      q: "",
      minScore: 80,
    });
    await client.post("/roles/apply", { roleId: "r1", note: "Hi" });
    await client.patch("/me", { locale: "th" });
    expect(calls).toEqual([
      { endpoint: "talent", input: { roleId: "r1", minScore: 80 } },
      { endpoint: "apply_to_role", input: { roleId: "r1", note: "Hi" } },
      { endpoint: "update_me", input: { locale: "th" } },
    ]);
  });

  it("unwraps data from the envelope", async () => {
    const { rpc } = fakeRpc(() => ok({ id: "p1" }, 201));
    await expect(createRpcClient(rpc).post("/projects", { title: "T" })).resolves.toEqual({
      id: "p1",
    });
  });

  it("turns error envelopes into ApiError with the server's status and code", async () => {
    const { rpc } = fakeRpc(() =>
      fail(409, "already_applied", "You have already applied to this role."),
    );
    await expect(createRpcClient(rpc).post("/roles/apply", { roleId: "r1" })).rejects.toMatchObject(
      {
        name: "ApiError",
        status: 409,
        code: "already_applied",
        message: "You have already applied to this role.",
      },
    );
  });

  it("reports PostgREST failures, network errors and bad responses as ApiError", async () => {
    const missing = fakeRpc(() => ({
      data: null,
      error: { message: "function not found", code: "PGRST202" },
      status: 404,
    }));
    await expect(createRpcClient(missing.rpc).get("/me")).rejects.toMatchObject({
      status: 404,
      code: "server_error",
    });

    const offline = createRpcClient(async () => {
      throw new TypeError("Failed to fetch");
    });
    await expect(offline.get("/me")).rejects.toMatchObject({ status: 0, code: "network_error" });

    const weird = fakeRpc(() => ({ data: { hello: "world" }, error: null }));
    await expect(createRpcClient(weird.rpc).get("/me")).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("refuses paths without a route instead of guessing", async () => {
    const { rpc } = fakeRpc();
    await expect(createRpcClient(rpc).delete("/projects/p1")).rejects.toBeInstanceOf(ApiError);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("KansoApi over kanso_api", () => {
  const storage: MediaStorage = {
    publicUrl: (path) => `https://cdn.test/${path}`,
    upload: vi.fn(async () => ({ path: "u/p/a.jpg", width: 1, height: 1 })),
    remove: vi.fn(async () => {}),
  };

  it("runs the same operations end to end", async () => {
    const { rpc, calls } = fakeRpc((endpoint) =>
      endpoint === "delete_project" ? ok({ deleted: "p1", mediaPaths: ["u/p1/a.jpg"] }) : ok({}),
    );
    const api = createHttpApi(createRpcClient(rpc), storage);
    await api.withdrawApplication("r1");
    await api.setRoleSaved("r1", true);
    await api.deleteProject("p1");
    expect(calls.map((c) => [c.endpoint, c.input])).toEqual([
      ["withdraw_application", { roleId: "r1" }],
      ["save_role", { roleId: "r1" }],
      ["delete_project", { projectId: "p1" }],
    ]);
    expect(storage.remove).toHaveBeenCalledWith(["u/p1/a.jpg"]);
  });
});
