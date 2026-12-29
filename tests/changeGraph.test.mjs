import { test } from "node:test";
import assert from "node:assert/strict";
import { visibleChangePaths } from "../src/components/changeGraph.ts";

const files = Array.from({ length: 654 }, (_, i) => ({ path: String(i) }));
const graph = {
  files,
  areas: [{ paths: ["0", "1", "2", "3", "4"] }, { paths: ["5"] }],
  links: [
    { source: "0", target: "1" },
    { source: "2", target: "1" },
    { source: "2", target: "related" },
    { source: "2", target: "2" },
  ],
};

test("full view retains every changed file and related endpoint when inspecting a file", () => {
  const paths = visibleChangePaths(graph, -1, "", 0);
  assert.equal(paths.size, 655);
  assert(paths.has("related") && paths.has("653"));
  assert.deepEqual(visibleChangePaths(graph, -1, "0", 0), paths);
  assert.deepEqual([...visibleChangePaths(graph, 0, "0", 0)], graph.areas[0].paths);
});

test("trace counts links in either direction, never area membership", () => {
  assert.deepEqual([...visibleChangePaths(graph, -1, "0", 1)], ["0", "1"]);
  assert.deepEqual([...visibleChangePaths(graph, -1, "0", 2)], ["0", "1", "2"]);
  assert.deepEqual([...visibleChangePaths(graph, -1, "0", 3)], ["0", "1", "2", "related"]);
  assert.deepEqual([...visibleChangePaths(graph, -1, "4", 3)], ["4"]);
});
