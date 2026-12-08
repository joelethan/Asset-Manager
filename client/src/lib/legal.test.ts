import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { daysUntil, EMPTY_SCHOOL_TERMS, schoolTermsComplete, termsBlock } from "./legal";

describe("schoolTermsComplete", () => {
  it("needs a name, a title and both boxes ticked", () => {
    const full = { signatoryName: "Jane N", signatoryTitle: "Director", confirmedAuthority: true, acceptsDocuments: true };
    assert.equal(schoolTermsComplete(full), true);
    assert.equal(schoolTermsComplete(EMPTY_SCHOOL_TERMS), false);
    assert.equal(schoolTermsComplete({ ...full, signatoryTitle: " " }), false);
    assert.equal(schoolTermsComplete({ ...full, confirmedAuthority: false }), false);
    assert.equal(schoolTermsComplete({ ...full, acceptsDocuments: false }), false);
  });
});

describe("termsBlock", () => {
  it("recognises the backend's TERMS_NOT_ACCEPTED error", () => {
    assert.deepEqual(
      termsBlock({ error: { code: 403, reason: "TERMS_NOT_ACCEPTED", details: { school: true, user: false, canAcceptForSchool: true } } }),
      { school: true, user: false, canAcceptForSchool: true },
    );
    assert.equal(termsBlock({ error: { code: 403, message: "Insufficient permissions" } }), null);
    assert.equal(termsBlock(null), null);
  });
});

describe("daysUntil", () => {
  it("rounds up and goes negative after the deadline", () => {
    const now = new Date("2026-12-24T12:00:00Z");
    assert.equal(daysUntil("2027-01-01T00:00:00Z", now), 8);
    assert.equal(daysUntil("2026-12-24T00:00:00Z", now), -0);
  });
});
