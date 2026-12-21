import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { accountStatus, adminChangeBlocked, filterPeople, lastSeenLabel, peopleCounts, type Person, type PeopleQuery } from "./people";

const p = (over: Partial<Person>): Person => ({
  id: "x",
  first_name: "A",
  last_name: "B",
  email: "a@b.c",
  role: "TEACHER",
  is_active: true,
  password_set_at: "2026-01-01T00:00:00Z",
  last_login: null,
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});
const q = (over: Partial<PeopleQuery> = {}): PeopleQuery => ({ search: "", role: "all", status: "all", sort: "name", desc: false, ...over });

describe("accountStatus", () => {
  it("tells active, invited and deactivated apart", () => {
    assert.equal(accountStatus(p({})), "active");
    assert.equal(accountStatus(p({ password_set_at: null })), "invite_pending");
    assert.equal(accountStatus(p({ is_active: false, password_set_at: null })), "deactivated");
    assert.equal(accountStatus(p({ password_set_at: undefined })), "active");
  });
});

describe("lastSeenLabel", () => {
  const now = new Date(2026, 11, 21, 15, 0);
  it("reads like a person would say it", () => {
    assert.equal(lastSeenLabel(null, now), "Never");
    assert.equal(lastSeenLabel(new Date(2026, 11, 21, 8).toISOString(), now), "Today");
    assert.equal(lastSeenLabel(new Date(2026, 11, 20, 23).toISOString(), now), "Yesterday");
    assert.equal(lastSeenLabel(new Date(2026, 11, 16).toISOString(), now), "5 days ago");
    assert.equal(lastSeenLabel(new Date(2026, 10, 30).toISOString(), now), "3 weeks ago");
  });
});

describe("filterPeople", () => {
  const people = [
    p({ id: "1", first_name: "Jane", last_name: "Okello", role: "SCHOOL_ADMIN", last_login: "2026-12-01T00:00:00Z" }),
    p({ id: "2", first_name: "Sam", last_name: "Akena", role: "TEACHER", password_set_at: null }),
    p({ id: "3", first_name: "Ruth", last_name: "Nambi", role: "BURSAR", is_active: false, last_login: "2026-12-10T00:00:00Z" }),
  ];
  it("sorts by last name by default", () => {
    assert.deepEqual(filterPeople(people, q()).map((x) => x.id), ["2", "3", "1"]);
  });
  it("filters by role, status and search (role label included)", () => {
    assert.deepEqual(filterPeople(people, q({ role: "TEACHER" })).map((x) => x.id), ["2"]);
    assert.deepEqual(filterPeople(people, q({ status: "invite_pending" })).map((x) => x.id), ["2"]);
    assert.deepEqual(filterPeople(people, q({ search: "bursar" })).map((x) => x.id), ["3"]);
    assert.deepEqual(filterPeople(people, q({ search: "jane okello" })).map((x) => x.id), ["1"]);
  });
  it("sorts by last sign-in, newest first when descending", () => {
    assert.deepEqual(filterPeople(people, q({ sort: "last_login", desc: true })).map((x) => x.id), ["3", "1", "2"]);
  });
});

describe("peopleCounts", () => {
  it("counts by role and status", () => {
    const c = peopleCounts([p({ role: "TEACHER" }), p({ role: "TEACHER", password_set_at: null }), p({ role: "BURSAR" })]);
    assert.equal(c.role.TEACHER, 2);
    assert.equal(c.status.invite_pending, 1);
    assert.equal(c.role.all, 3);
  });
});

describe("adminChangeBlocked", () => {
  const admin = p({ id: "a", role: "SCHOOL_ADMIN" });
  it("protects you and the last admin", () => {
    assert.ok(adminChangeBlocked(admin, [admin], "me"));
    assert.ok(adminChangeBlocked(p({ id: "me" }), [admin], "me"));
    assert.equal(adminChangeBlocked(admin, [admin, p({ id: "b", role: "SCHOOL_ADMIN" })], "me"), null);
    assert.equal(adminChangeBlocked(p({ id: "t" }), [admin], "me"), null);
  });
});
