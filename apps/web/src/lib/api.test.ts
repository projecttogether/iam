import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./api";
import { stubApi } from "@/test-utils";

afterEach(() => {
  vi.unstubAllGlobals();
  document.cookie = "iam_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT";
});

/** The header the client must send with a change, once the server minted it. */
const csrfHeaderOf = (call: unknown[]) => ((call[1] as RequestInit).headers ?? {}) as Record<string, string>;

describe("the CSRF token of the API client", () => {
  it("sends the cookie's value as X-CSRF-Token on changes, never on reads", async () => {
    document.cookie = "iam_csrf=the-token";
    const fetch = stubApi({ "GET /people": { body: [] }, "POST /people": { body: { id: 1 } } });
    await api.get("/people");
    await api.post("/people", { name: "Grace" });
    expect(csrfHeaderOf(fetch.mock.calls[0]!)["x-csrf-token"]).toBeUndefined();
    expect(csrfHeaderOf(fetch.mock.calls[1]!)).toMatchObject({ "x-csrf-token": "the-token" });
  });

  it("sends no header without the cookie", async () => {
    const fetch = stubApi({ "POST /people": { body: { id: 1 } } });
    await api.post("/people", { name: "Grace" });
    expect(csrfHeaderOf(fetch.mock.calls[0]!)["x-csrf-token"]).toBeUndefined();
  });

  it("recovers once from a missing or stale token, then gives up", async () => {
    document.cookie = "iam_csrf=stale";
    const fetch = stubApi({
      // The change is refused twice; the safe request in between mints a fresh
      // cookie (the browser stores it; the stub here just answers).
      "POST /people": [
        { status: 403, body: { error: { code: "csrf", message: "Reload." } } },
        { status: 403, body: { error: { code: "csrf", message: "Reload." } } },
      ],
      "GET /auth-config": { body: { signedIn: true } },
    });
    const failed = await api.post("/people", { name: "Grace" }).catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(ApiError);
    expect(fetch.mock.calls.filter(([_url, init]) => init?.method === "POST")).toHaveLength(2);
    expect(fetch.mock.calls.some(([path]) => String(path).startsWith("/api/v1/auth-config"))).toBe(true);
  });
});
