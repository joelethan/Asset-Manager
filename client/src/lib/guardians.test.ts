import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firstFew, SMS_STATUS } from "./guardians";

describe("firstFew", () => {
  it("cuts a long list and counts the rest", () => {
    assert.deepEqual(firstFew([1, 2, 3, 4]), { shown: [1, 2], more: 2 });
  });
  it("keeps short or expanded lists whole", () => {
    assert.deepEqual(firstFew([1, 2]), { shown: [1, 2], more: 0 });
    assert.deepEqual(firstFew([1, 2, 3], 2, true), { shown: [1, 2, 3], more: 0 });
  });
});

describe("SMS_STATUS", () => {
  it("has a label for every status the server sends", () => {
    for (const s of ["ready", "opted_out", "no_phone", "not_mobile", "invalid"]) assert.ok(SMS_STATUS[s as keyof typeof SMS_STATUS].label);
  });
});
