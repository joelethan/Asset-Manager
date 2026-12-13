import { test } from "node:test";
import assert from "node:assert/strict";
import { assessmentChoices, markChanges } from "./mark-sheet";

const a = (id: string, name: string, comp = "c1", term = "t1") => ({
  id, name, type: "EXAM", academic_year_id: "y1", term_template_item_id: term, component_id: comp,
  component: { name: "Paper 1", subject: { name: "Maths" } },
});

test("merges each stream's copy of an assessment into one choice", () => {
  const choices = assessmentChoices(
    [
      { id: "e", name: "S2 East", stream_name: "East", assessments: [a("a1", "Mid term"), a("a3", "Mid term", "c1", "t2")] },
      { id: "w", name: "S2 West", stream_name: "West", assessments: [a("a2", "Mid term"), a("a4", "End of term")] },
    ],
    "y1",
    "t1",
  );
  assert.equal(choices.length, 2);
  const mid = choices.find((c) => c.label.includes("Mid term"))!;
  assert.deepEqual(mid.copies, [{ id: "a1", stream: "East" }, { id: "a2", stream: "West" }]);
});

test("saves only changed marks; an emptied mark is cleared; bad marks are reported", () => {
  const rows = [
    { studentId: "s1", score: 40, remarks: null },
    { studentId: "s2", score: null, remarks: null },
    { studentId: "s3", score: 30, remarks: null },
    { studentId: "s4", score: 10, remarks: null },
    { studentId: "s5", score: 10, remarks: null },
  ];
  const { changes, problems } = markChanges(
    rows,
    {
      s1: { score: "40", remarks: "" }, // unchanged
      s2: { score: "45.5", remarks: "Good" }, // new
      s3: { score: "", remarks: "" }, // cleared
      s4: { score: "51", remarks: "" }, // over the maximum
      s5: { score: "10", remarks: "Improve" }, // remark only
    },
    50,
  );
  assert.deepEqual(changes, [
    { studentId: "s2", score: 45.5, remarks: "Good" },
    { studentId: "s3", score: null },
    { studentId: "s5", score: 10, remarks: "Improve" },
  ]);
  assert.deepEqual(Object.keys(problems), ["s4"]);
});
