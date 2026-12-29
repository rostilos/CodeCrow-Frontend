import type { PrChangeGraph } from "../api_service/analysis/analysisService";
import { traceDistances } from "./RepositoryIndex/repositoryGraph.ts";

export function visibleChangePaths(graph: PrChangeGraph, areaIndex: number, focus: string, hops: number) {
  const area = graph.areas[areaIndex];
  if (area && !hops) return new Set(area.paths);

  const paths = new Set(graph.files.map(file => file.path));
  for (const link of graph.links) {
    paths.add(link.source);
    paths.add(link.target);
  }
  if (!focus || !hops) return paths;

  // Area membership is a visual grouping, not a shortcut between unrelated files.
  const distances = traceDistances(Array.from(paths, id => ({ id })), graph.links, focus, hops);
  return new Set(distances.keys());
}
