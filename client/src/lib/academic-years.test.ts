import { test } from "node:test";
import assert from "node:assert/strict";
import { currentTermOf, currentYearOf, sortYears, termsOfYear, validTermId, validYearId, yearLabel } from "./academic-years";

const y = (id: string, start: string, end: string, status = "closed", term_template_id = "tt") => ({ id, name: id, start_date: start, end_date: end, status, term_template_id });
const Y26 = y("2026", "2026-01-01", "2026-12-15");
const Y27 = y("2027", "2027-01-20", "2027-12-10", "planned");
const Y25 = y("2025", "2025-01-01", "2025-12-15");
const now = new Date("2026-06-01T10:00:00Z");

test("sortYears puts the newest first", () => {
  assert.deepEqual(sortYears([Y25, Y27, Y26]).map((x) => x.id), ["2027", "2026", "2025"]);
});

test("current year: the Active one wins", () => {
  assert.equal(currentYearOf([Y25, Y26, { ...Y27, status: "Active" }], now)?.id, "2027");
});
test("current year: else the one running today", () => {
  assert.equal(currentYearOf([Y25, Y26, Y27], now)?.id, "2026");
});
test("current year: else the latest", () => {
  assert.equal(currentYearOf([Y25, Y26, Y27], new Date("2030-01-01"))?.id, "2027");
  assert.equal(currentYearOf([], now), undefined);
});

test("validYearId keeps a year of this school, otherwise falls back", () => {
  assert.equal(validYearId([Y25, Y26], "2025", now), "2025");
  assert.equal(validYearId([Y25, Y26], "other-school-year", now), "2026");
  assert.equal(validYearId([Y25, Y26], "", now), "2026");
  assert.equal(validYearId([], "2025", now), "");
});

const terms = [
  { id: "t3", ordinal: 3, term_template_id: "tt", start_date: "2026-09-01", end_date: "2026-12-05" },
  { id: "t1", ordinal: 1, term_template_id: "tt", start_date: "2026-02-01", end_date: "2026-04-30" },
  { id: "t2", ordinal: 2, term_template_id: "tt", start_date: "2026-05-20", end_date: "2026-08-10" },
  { id: "x1", ordinal: 1, term_template_id: "other" },
];

test("termsOfYear keeps the year's template, in order", () => {
  assert.deepEqual(termsOfYear(terms, Y26).map((t) => t.id), ["t1", "t2", "t3"]);
  assert.deepEqual(termsOfYear(terms, undefined), []);
});

test("current term: the one running today", () => {
  const ts = termsOfYear(terms, Y26);
  assert.equal(currentTermOf(ts, now)?.id, "t2");
});
test("current term: in a holiday the next one; before the year the first; after it the last", () => {
  const ts = termsOfYear(terms, Y26);
  assert.equal(currentTermOf(ts, new Date("2026-05-10"))?.id, "t2");
  assert.equal(currentTermOf(ts, new Date("2026-01-10"))?.id, "t1");
  assert.equal(currentTermOf(ts, new Date("2026-12-10"))?.id, "t3");
  assert.equal(currentTermOf([], now), undefined);
});
test("current term: terms without dates give the first", () => {
  assert.equal(currentTermOf([{ id: "a" }, { id: "b" }], now)?.id, "a");
});
test("termsOfYear prefers the year's own dated terms", () => {
  const year = { ...Y27, terms: [{ id: "b", ordinal: 2, end_date: "2027-08-01" }, { id: "a", ordinal: 1, end_date: "2027-04-01" }] };
  assert.deepEqual(termsOfYear(terms, year).map((t) => t.id), ["a", "b"]);
  assert.equal(currentTermOf(termsOfYear(terms, year), new Date("2027-05-01"))?.id, "b");
});
test("validTermId keeps a term of the year, otherwise the current one", () => {
  const ts = termsOfYear(terms, Y26);
  assert.equal(validTermId(ts, "t3", now), "t3");
  assert.equal(validTermId(ts, "x1", now), "t2");
});

test("yearLabel marks the Active year", () => {
  assert.equal(yearLabel({ id: "a", name: "2026", status: "active" }), "2026 (Active)");
  assert.equal(yearLabel({ id: "b", name: "2025", status: "closed" }), "2025");
});
