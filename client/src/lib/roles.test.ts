import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { canAccessRoute, canManageSchoolSetup, roleLabel } from "./roles";

describe("canAccessRoute", () => {
  it("lets every staff role see shared pages", () => {
    for (const role of ["SCHOOL_ADMIN", "TEACHER", "BURSAR"]) {
      assert.equal(canAccessRoute(role, "/students"), true, role);
      assert.equal(canAccessRoute(role, "/students/123"), true, role);
      assert.equal(canAccessRoute(role, "/dashboard"), true, role);
    }
  });

  it("limits academics to admins and teachers", () => {
    assert.equal(canAccessRoute("TEACHER", "/results"), true);
    assert.equal(canAccessRoute("BURSAR", "/results"), false);
    assert.equal(canAccessRoute("BURSAR", "/subjects"), false);
  });

  it("limits billing to admins and bursars", () => {
    assert.equal(canAccessRoute("BURSAR", "/billing/invoices/9"), true);
    assert.equal(canAccessRoute("TEACHER", "/billing"), false);
  });

  it("keeps user management admin-only", () => {
    assert.equal(canAccessRoute("SCHOOL_ADMIN", "/system-users"), true);
    assert.equal(canAccessRoute("TEACHER", "/system-users"), false);
    assert.equal(canAccessRoute("BURSAR", "/system-users"), false);
  });

  it("keeps deleted accounts for support only", () => {
    assert.equal(canAccessRoute("SUPER_ADMIN", "/deleted-accounts"), true);
    assert.equal(canAccessRoute("SCHOOL_ADMIN", "/deleted-accounts"), false);
  });

  it("does not confuse similar prefixes", () => {
    assert.equal(canAccessRoute("TEACHER", "/billing-help"), true);
  });

  it("leaves unlisted routes open and blocks listed ones without a role", () => {
    assert.equal(canAccessRoute(undefined, "/login"), true);
    assert.equal(canAccessRoute(undefined, "/students"), false);
  });
});

describe("helpers", () => {
  it("only admins manage school setup", () => {
    assert.equal(canManageSchoolSetup("SCHOOL_ADMIN"), true);
    assert.equal(canManageSchoolSetup("TEACHER"), false);
  });
  it("labels roles", () => {
    assert.equal(roleLabel("BURSAR"), "Bursar");
  });
});
