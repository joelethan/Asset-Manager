import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { attendanceEnabledFor, billingEnabledFor, isBillingPath } from "./features";

describe("billingEnabledFor", () => {
  it("is off only when the school has billing switched off", () => {
    assert.equal(billingEnabledFor({ billingEnabled: false }), false);
    assert.equal(billingEnabledFor({ billingEnabled: true }), true);
  });
  it("counts an unknown setting or no school as on (the server default)", () => {
    assert.equal(billingEnabledFor({}), false);
    assert.equal(billingEnabledFor(null), false);
    assert.equal(billingEnabledFor(undefined), false);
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

describe("attendanceEnabledFor", () => {
  it("is on only when the school has attendance switched on", () => {
    assert.equal(attendanceEnabledFor({ attendanceEnabled: false }), false);
    assert.equal(attendanceEnabledFor({ attendanceEnabled: true }), true);
    assert.equal(attendanceEnabledFor({}), false);
    assert.equal(attendanceEnabledFor(null), false);
  });
});
