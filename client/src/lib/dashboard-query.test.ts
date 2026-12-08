import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getDashboardQueryOptions } from "./dashboard-query";

const fn = async () => ({ total: 0 });

describe("getDashboardQueryOptions", () => {
  it("puts school, section, year and term in the key", () => {
    const options = getDashboardQueryOptions("school-1", "finance", { yearId: "y1", termId: "t1" }, fn);
    assert.deepEqual(options.queryKey, ["dashboard", "school-1", "finance", "y1", "t1"]);
    assert.equal(options.enabled, true);
    assert.ok(options.staleTime > 0);
  });

  it("keeps previous data only while refreshing the same scope", () => {
    const options = getDashboardQueryOptions("school-1", "summary", { yearId: "y1" }, fn);
    const previous = { total: 42 };
    assert.equal(options.placeholderData(previous, { queryKey: ["dashboard", "school-1", "summary", "y1", ""] }), previous);
    assert.equal(options.placeholderData(previous, { queryKey: ["dashboard", "school-1", "summary", "y2", ""] }), undefined);
    assert.equal(options.placeholderData(previous, { queryKey: ["dashboard", "school-2", "summary", "y1", ""] }), undefined);
  });

  it("disables the query until a school is selected", () => {
    assert.equal(getDashboardQueryOptions("", "summary", {}, fn).enabled, false);
  });
});
