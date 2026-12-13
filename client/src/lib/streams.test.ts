import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classesWithStreams, enrollableClasses, groupForPicking, streamsOf } from "./streams";

const classes = [
  { id: "s1", name: "S1", parent_id: null },
  { id: "s1e", name: "S1 East", parent_id: "s1" },
  { id: "s1w", name: "S1 West", parent_id: "s1", is_archived: true },
  { id: "s2", name: "S2", parent_id: null },
  { id: "s3", name: "S3", parent_id: null },
  { id: "s3x", name: "S3 X", parent_id: "s3", is_archived: true },
];

describe("class streams", () => {
  it("replaces a class that has streams with its streams", () => {
    assert.deepEqual(enrollableClasses(classes).map((c) => c.id), ["s1e", "s1w", "s2", "s3", "s3x"]);
  });
  it("lists active streams only", () => {
    assert.deepEqual(streamsOf(classes, "s1").map((c) => c.id), ["s1e"]);
    assert.deepEqual(streamsOf(classes, "s3"), []);
  });
  it("groups streams under their class", () => {
    assert.deepEqual(
      classesWithStreams(classes).map(({ cls, streams }) => [cls.id, streams.map((s) => s.id)]),
      [["s1", ["s1e"]], ["s2", []], ["s3", []]],
    );
  });
});

describe("groupForPicking", () => {
  const list = [
    { id: "s1", name: "S1", parent_id: null },
    { id: "e", name: "S2 East", parent_id: "s2", stream_name: "East" },
    { id: "w", name: "S2 West", parent_id: "s2", stream_name: "West" },
    { id: "s3", name: "S3", parent_id: null },
  ];
  it("puts streams under their class, named after it, keeping order", () => {
    const g = groupForPicking(list);
    assert.deepEqual(g.map((x) => [x.label, x.isStreams, x.items.map((i) => i.id)]), [
      ["S1", false, ["s1"]],
      ["S2", true, ["e", "w"]],
      ["S3", false, ["s3"]],
    ]);
  });
});
