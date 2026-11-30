import { describe, expect, it } from "vitest";
import {
  accountSpec,
  Adapter,
  AdapterError,
  casefold,
  externalAccount,
  ReadOnlyError,
  readOnly,
  type AccountSpec,
  type ExternalAccount,
} from "./base";
import { ManualAdapter } from "./manual";

describe("casefold", () => {
  it("compares as Python's str.casefold does", () => {
    expect(casefold("STRASSE")).toBe(casefold("straße"));
    expect(casefold("STRAẞE")).toBe("strasse");
    expect(casefold("ﬁle")).toBe(casefold("FILE"));
    expect(casefold("Ada")).toBe("ada");
    // casefold keeps the dotless ı apart from i.
    expect(casefold("ılker")).not.toBe(casefold("ilker"));
  });
});

/** An adapter whose group read always fails. */
class GroupReadFails extends Adapter {
  static override readonly slug = "group-read-fails";
  static override readonly label = "Fake groups";
  static override readonly supportsGroups = true;

  override async testConnection() {
    return { ok: true, message: "ok" };
  }

  override async findAccount(_spec: AccountSpec, _externalId = ""): Promise<ExternalAccount | null> {
    return externalAccount("u-1", { username: "ada", active: true });
  }

  override async accountGroups(_account: ExternalAccount): Promise<Set<string>> {
    throw new AdapterError("the group read failed");
  }

  override async addToGroup(): Promise<void> {}

  override async removeFromGroup(): Promise<void> {}
}

describe("plan and operations share one path", () => {
  it("records a failed group read in the plan and in the result instead of diverging", async () => {
    const adapter = new GroupReadFails({});
    const spec = accountSpec({
      firstName: "Ada",
      lastName: "Lovelace",
      username: "ada",
      email: "ada@example.invalid",
    });
    const found = await adapter.findAccount(spec);
    const options = { found, groups: new Set(["g-staff"]), managedGroups: new Set(["g-staff"]) };
    // Dry: the rehearsal says the groups are unfinished, as the job would end.
    const plan = await adapter.plan("ensure_account", spec, options);
    expect(plan.change).toBe("keep");
    expect(plan.groupError).toBe("the group read failed");
    // Wet: the job's result carries the same error; the account step still counts.
    const result = await adapter.ensureAccount(spec, options);
    expect(result.groupError).toBeInstanceOf(AdapterError);
    expect((result.groupError as Error).message).toBe("the group read failed");
  });
});

describe("the read-only wrapper", () => {
  const adapter = () => readOnly(new ManualAdapter({ app_name: "Figma" }));

  it("lets reads through and blocks every change", async () => {
    const wrapped = adapter();
    expect((await wrapped.testConnection()).ok).toBe(true);
    expect(wrapped.label).toBe("Other app (manual tasks)");
    expect(() => wrapped.createAccount).toThrow(ReadOnlyError);
    expect(() => wrapped.addToGroup).toThrow(
      /Read-only mode: Other app \(manual tasks\) was not changed \(add to group\)/,
    );
    expect(() => wrapped.sendMessage).toThrow(ReadOnlyError);
    expect(() => wrapped.ensureAccount).toThrow(ReadOnlyError);
  });

  it("exposes nothing of the adapter beyond its reads", () => {
    const wrapped = adapter();
    expect(() => wrapped.config).toThrow(ReadOnlyError);
    expect(Object.getOwnPropertyDescriptor(wrapped, "config")).toBeUndefined();
    expect(Object.keys(wrapped)).toEqual([]);
    expect(Object.getPrototypeOf(wrapped)).toBeNull();
    expect(() => Object.defineProperty(wrapped, "createAccount", { value: () => undefined })).toThrow(
      ReadOnlyError,
    );
    expect("findAccount" in wrapped).toBe(true);
    expect("createAccount" in wrapped).toBe(false);
  });
});
