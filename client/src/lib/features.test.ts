import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isBillingPath, parseFlag } from "./features";

describe("parseFlag", () => {
  it("is off only for explicit false-like values", () => {
    for (const v of ["false", "FALSE", " false ", "0", "no", "off"]) assert.equal(parseFlag(v, true), false, v);
    for (const v of ["true", "1", "yes"]) assert.equal(parseFlag(v, true), true, v);
  });
  it("falls back to the default when unset or blank", () => {
    assert.equal(parseFlag(undefined, true), true);
    assert.equal(parseFlag("", true), true);
  });
});

describe("isBillingPath", () => {
  it("matches the billing module only", () => {
    assert.ok(isBillingPath("/billing"));
    assert.ok(isBillingPath("/billing/invoices/123"));
    assert.ok(!isBillingPath("/billing-reports"));
    assert.ok(!isBillingPath("/dashboard"));
  });
});
