import { describe, expect, it } from "vitest";
import { changedFields, recordLabel } from "./format";

describe("changedFields", () => {
  it("lists only changed fields on update, without updatedAt", () => {
    expect(
      changedFields(
        { name: "Checkup", price: 50, updatedAt: "a" },
        { name: "Checkup", price: 60, updatedAt: "b" },
      ),
    ).toEqual([{ field: "price", before: "50", after: "60" }]);
  });

  it("lists every field of an insert, sorted", () => {
    expect(changedFields(null, { name: "Ann", email: "a@x.io" })).toEqual([
      { field: "email", before: null, after: "a@x.io" },
      { field: "name", before: null, after: "Ann" },
    ]);
  });

  it("hides Stripe ids", () => {
    expect(
      changedFields(null, { stripeCustomerId: "cus_1", status: "ACTIVE" }),
    ).toEqual([{ field: "status", before: null, after: "ACTIVE" }]);
  });

  it("ignores non-object data", () => {
    expect(changedFields("x", [1])).toEqual([]);
  });

  it("serializes nested values", () => {
    expect(changedFields({ details: {} }, { details: { a: 1 } })).toEqual([
      { field: "details", before: "{}", after: '{"a":1}' },
    ]);
  });
});

describe("recordLabel", () => {
  it("prefers the new name, then falls back to the old data", () => {
    expect(recordLabel({ name: "Old" }, { name: "New" })).toBe("New");
    expect(recordLabel({ email: "a@x.io" }, null)).toBe("a@x.io");
    expect(recordLabel(null, { id: "1" })).toBeNull();
  });

  it("labels an access grant by its reason", () => {
    expect(recordLabel(null, { reason: "Ticket #42" })).toBe("Ticket #42");
  });
});
