import { describe, it, expect, vi } from "vitest";
import { ApiError, createApiClient } from "./apiClient.ts";

const BASE = "https://n8n.test/webhook/api/v1";

function jsonResponse(status: number, body?: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createApiClient", () => {
  it("unwraps the data envelope and sends query + bearer token", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, { data: [{ id: "p1" }] }));
    const client = createApiClient({ baseUrl: `${BASE}/`, getToken: () => "tok", fetchImpl });

    const result = await client.get("/feed", { field: "Branding", empty: "", missing: undefined });

    expect(result).toEqual([{ id: "p1" }]);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${BASE}/feed?field=Branding`);
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("sends JSON bodies", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(201, { data: null }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });

    await client.post("/shortlists", { roleId: "r1", designerId: "d1" });

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(init.body).toBe(JSON.stringify({ roleId: "r1", designerId: "d1" }));
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("turns the error envelope into an ApiError", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse(409, { error: { code: "already_applied", message: "Already applied." } }),
    );
    const client = createApiClient({ baseUrl: BASE, fetchImpl });

    await expect(client.post("/roles/r1/apply")).rejects.toMatchObject({
      name: "ApiError",
      status: 409,
      code: "already_applied",
      message: "Already applied.",
    });
  });

  it("falls back to a status-based code when the body has no error envelope", async () => {
    const fetchImpl = vi.fn(async () => new Response("nope", { status: 403 }));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });

    await expect(client.get("/dashboard")).rejects.toMatchObject({ status: 403, code: "forbidden" });
  });

  it("retries once after a successful session refresh on 401", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(401, { error: { code: "unauthorized", message: "x" } }))
      .mockResolvedValueOnce(jsonResponse(200, { data: { name: "Demo" } }));
    const onUnauthorized = vi.fn(async () => true);
    const client = createApiClient({ baseUrl: BASE, fetchImpl, onUnauthorized });

    await expect(client.get("/me")).resolves.toEqual({ name: "Demo" });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("reports network failures as ApiError status 0", async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    const client = createApiClient({ baseUrl: BASE, fetchImpl });

    const error = await client.get("/me").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ status: 0, code: "network_error" });
  });

  it("rejects a success response without the data envelope", async () => {
    const fetchImpl = vi.fn(async () => jsonResponse(200, [1, 2, 3]));
    const client = createApiClient({ baseUrl: BASE, fetchImpl });

    await expect(client.get("/feed")).rejects.toMatchObject({ code: "invalid_response" });
  });
});
