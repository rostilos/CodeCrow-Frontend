import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import ReactFlow, { Background, Controls, MarkerType, Position, type Edge, type Node } from "reactflow";
import "reactflow/dist/style.css";
import { FileCode, Layers, Maximize2, Minimize2, Network } from "lucide-react";
import { analysisService, type PrChangeGraph } from "@/api_service/analysis/analysisService";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { visibleChangePaths } from "./changeGraph";
import { directedLayout } from "./RepositoryIndex/repositoryGraph";

type Props = { workspace: string; project: string; pr: number; version: number };

export default function ChangedAreas({ workspace, project, pr, version }: Props) {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["changed-areas", workspace, project, pr, version],
    queryFn: ({ signal }) => analysisService.getChangedAreas(workspace, project, pr, version, signal),
    enabled: version > 0,
  });

  if (isLoading) return <p role="status" className="p-6">Loading changed areas…</p>;
  if (isError) return <Card role="alert" className="flex items-center justify-between p-5">
    Could not load changed areas.
    <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
  </Card>;
  if (!data?.files.length) return <Card className="p-8 text-center text-muted-foreground">
    No change context was saved for this review.
  </Card>;
  return <Explorer graph={data} />;
}

const size = { width: 212, height: 68 };
const colors = { member: "hsl(var(--muted-foreground))", indexed: "hsl(var(--accent))", inferred: "hsl(var(--warning))" };
const fileCount = (n: number) => `${n} ${n === 1 ? "file" : "files"}`;

function diagram(graph: PrChangeGraph, areaIndex: number, root: string, hops: number) {
  const files = new Map(graph.files.map(file => [file.path, file]));
  const visible = visibleChangePaths(graph, areaIndex, root, hops);
  const edges: Edge[] = [];
  const nodes: Node[] = [];
  const fileId = (path: string) => `file:${path}`;

  function connect(source: string, target: string, kind: keyof typeof colors) {
    const color = colors[kind];
    edges.push({
      id: String(edges.length), source, target,
      style: { stroke: color, strokeWidth: 2, strokeDasharray: kind === "member" ? "2 5" : kind === "inferred" ? "7 5" : undefined },
      markerEnd: kind === "member" ? undefined : { type: MarkerType.ArrowClosed, color, width: 18, height: 18 },
    });
  }

  // Bundle parallel links for layout. The inspector retains every kind, change and count.
  const pairs = new Map<string, PrChangeGraph["links"][number]>();
  for (const link of graph.links) {
    if (link.source === link.target) continue;
    if (!visible.has(link.source) || !visible.has(link.target)) continue;
    const pair = JSON.stringify([link.source, link.target]);
    if (!pairs.has(pair) || link.change !== "inferred") pairs.set(pair, link);
  }
  for (const link of pairs.values()) {
    connect(fileId(link.source), fileId(link.target), link.change === "inferred" ? "inferred" : "indexed");
  }

  function addNode(id: string, title: string, subtitle: string, path?: string) {
    const Icon = path ? FileCode : Layers;
    nodes.push({
      id, position: { x: 0, y: 0 }, sourcePosition: Position.Right, targetPosition: Position.Left,
      type: path ? "default" : "input", ariaLabel: path || title,
      style: { ...size, background: "hsl(var(--card))", color: "hsl(var(--foreground))",
        borderWidth: 1.5, borderColor: `hsl(var(--${path ? "input" : "primary"}))`, borderRadius: 10 },
      data: { path, label: <div className="flex h-full items-center gap-2 text-left" title={path || title}>
        <Icon className={`h-4 w-4 shrink-0 ${path ? "text-muted-foreground" : "text-primary"}`} />
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold">{title}</div>
          <div className="truncate text-xs text-muted-foreground">{subtitle}</div>
        </div>
      </div> },
    });
  }

  const placed = new Set<string>();
  function addFile(path: string) {
    if (placed.has(path)) return;
    placed.add(path);
    const file = files.get(path);
    const slash = path.lastIndexOf("/");
    const status = file ? file.changeType || "changed" : "related";
    addNode(fileId(path), path.slice(slash + 1), slash < 0 ? status : `${status} · ${path.slice(0, slash)}`, path);
  }

  graph.areas.forEach((group, i) => {
    if (!root && areaIndex >= 0 && i !== areaIndex) return;
    const members = group.paths.filter(path => visible.has(path));
    if (!members.length) return;
    const id = `area:${i}`;
    addNode(id, group.title, `Area · ${fileCount(group.paths.length)}`);
    for (const path of members) {
      addFile(path);
      connect(id, fileId(path), "member");
    }
  });
  for (const path of visible) addFile(path);

  // Pack large graphs in area order so long dependency chains still fit the viewport.
  if (nodes.length > 100 || edges.length > 250) {
    const columns = Math.ceil(Math.sqrt(nodes.length));
    nodes.forEach((node, i) => {
      node.position = { x: (i % columns) * (size.width + 80), y: Math.floor(i / columns) * (size.height + 48) };
    });
  } else {
    const positions = directedLayout(nodes, edges, size);
    for (const node of nodes) node.position = positions.get(node.id)!;
  }
  return { nodes, edges };
}

function Explorer({ graph }: { graph: PrChangeGraph }) {
  const { files, areas, links } = graph;
  const card = useRef<HTMLDivElement>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [areaIndex, setAreaIndex] = useState(-1);
  const area = areas[areaIndex];
  const [focus, setFocus] = useState("");
  const [hops, setHops] = useState(0);
  const paths = area?.paths ?? files.map(f => f.path);
  const file = files.find(f => f.path === focus);
  const relations = links.filter(link => link.source === focus || link.target === focus);
  const root = hops ? focus : "";
  const view = useMemo(() => diagram(graph, areaIndex, root, hops), [graph, areaIndex, root, hops]);
  const changes = focus ? file?.changes ?? [] : area?.changes ?? [];

  useEffect(() => {
    if (!fullscreen) return;
    const syncFullscreen = () => setFullscreen(document.fullscreenElement === card.current);
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && !document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener("fullscreenchange", syncFullscreen);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("fullscreenchange", syncFullscreen);
      document.removeEventListener("keydown", onEscape);
    };
  }, [fullscreen]);

  async function toggleFullscreen() {
    if (fullscreen) {
      if (document.fullscreenElement === card.current) await document.exitFullscreen();
      setFullscreen(false);
    } else {
      // The same layout fills the viewport when native fullscreen is unavailable.
      await card.current?.requestFullscreen?.().catch(() => {});
      setFullscreen(true);
    }
  }

  function selectFile(path: string) {
    if (!path) setHops(0);
    if (path && area && !area.paths.includes(path)) setAreaIndex(-1);
    setFocus(path);
  }

  function selectArea(index: number) {
    setAreaIndex(index);
    selectFile("");
  }

  const fullscreenLabel = fullscreen ? "Exit fullscreen graph" : "Fullscreen graph";
  const menuContainer = fullscreen ? card.current : undefined;
  return <Card ref={card} className={cn("overflow-hidden", fullscreen &&
    "fixed inset-0 z-50 flex h-dvh flex-col overflow-y-auto overscroll-contain rounded-none border-0 transition-none")}>
    <div className="flex flex-wrap items-center gap-3 border-b p-4">
      <Network className="h-5 w-5 text-primary" />
      <h2 className="font-semibold">Changed areas</h2>
      <span className="text-sm text-muted-foreground">{areas.length} {areas.length === 1 ? "area" : "areas"} · {fileCount(files.length)}</span>
      <Select value={String(areaIndex)} onValueChange={value => selectArea(Number(value))}>
        <SelectTrigger aria-label="Change area" className="h-9 text-left sm:ml-auto sm:w-56"><SelectValue /></SelectTrigger>
        <SelectContent container={menuContainer} className="max-w-[min(28rem,90vw)] [overflow-wrap:anywhere]">
          <SelectItem value="-1">All areas</SelectItem>
          {areas.map((group, i) => <SelectItem key={i} value={String(i)}>{group.title} ({group.paths.length})</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={`file:${focus}`} onValueChange={value => selectFile(value.slice(5))}>
        <SelectTrigger aria-label="Focus file" className="h-9 text-left sm:w-64 [&>span]:truncate"><SelectValue /></SelectTrigger>
        <SelectContent container={menuContainer} className="max-w-[min(36rem,90vw)] [overflow-wrap:anywhere]">
          <SelectItem value="file:">All files in view</SelectItem>
          {focus && !paths.includes(focus) && <SelectItem value={`file:${focus}`}>{focus}</SelectItem>}
          {paths.map(path => <SelectItem key={path} value={`file:${path}`}>{path}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={String(hops)} onValueChange={value => setHops(Number(value))} disabled={!focus}>
        <SelectTrigger aria-label="Trace depth" className="h-9 sm:w-36"><SelectValue /></SelectTrigger>
        <SelectContent container={menuContainer}>
          <SelectItem value="0">Full graph</SelectItem>
          <SelectItem value="1">1 hop</SelectItem>
          <SelectItem value="2">2 hops</SelectItem>
          <SelectItem value="3">3 hops</SelectItem>
        </SelectContent>
      </Select>
      <Button size="icon-sm" variant="ghost" aria-label={fullscreenLabel} title={fullscreenLabel}
        className="order-first sm:order-last" onClick={toggleFullscreen}>
        {fullscreen ? <Minimize2 /> : <Maximize2 />}
      </Button>
    </div>
    <div className={cn("grid lg:grid-cols-[minmax(0,1fr)_20rem]", fullscreen && "flex-1 lg:min-h-[320px] lg:grid-rows-[minmax(0,1fr)]")}>
      <div className="flex min-w-0 flex-col">
        <div className={cn("bg-muted/30", fullscreen ? "h-[65dvh] lg:h-auto lg:min-h-0 lg:flex-1" : "h-[440px] lg:h-[540px]")}>
          <ReactFlow key={JSON.stringify([areaIndex, root, hops, fullscreen])} edges={view.edges}
            proOptions={{ hideAttribution: true }}
            nodes={view.nodes.map(node => node.data.path === focus
              ? { ...node, style: { ...node.style, borderColor: "hsl(var(--primary))", boxShadow: "0 0 0 3px hsl(var(--primary) / 25%)" } }
              : node)}
            fitView fitViewOptions={{ maxZoom: 1.15 }} minZoom={0.01} nodesConnectable={false} nodesDraggable={false}
            onNodeClick={(_, node) => {
              if (node.data.path) selectFile(node.data.path);
              else selectArea(Number(node.id.slice(5)));
            }}>
            <Background gap={20} color="hsl(var(--input))" />
            <Controls showInteractive={false} className="overflow-hidden rounded-lg border shadow-sm
              [&>button]:border-border [&>button]:bg-card [&>button]:text-foreground [&>button:hover]:bg-muted [&_svg]:fill-current" />
          </ReactFlow>
        </div>
        <div className="flex flex-wrap gap-x-5 gap-y-1 border-t px-4 py-3 text-xs text-muted-foreground">
          <span><span className="mr-2 inline-block w-6 border-t-2 border-dotted align-middle" />Area membership</span>
          <span><span className="mr-2 inline-block w-6 border-t-2 border-accent align-middle" />Indexed</span>
          <span><span className="mr-2 inline-block w-6 border-t-2 border-dashed border-warning align-middle" />Model-inferred</span>
        </div>
      </div>
      <aside className={cn("min-w-0 space-y-3 overflow-y-auto border-t p-4 text-sm [overflow-wrap:anywhere] lg:border-l lg:border-t-0", !fullscreen && "lg:max-h-[582px]")}>
        {focus && <Button size="sm" variant="outline" onClick={() => selectFile("")}>Back to area view</Button>}
        <h3 className="font-semibold">{focus || area?.title || "Review overview"}</h3>
        {file?.oldPath && <p className="text-muted-foreground">Previously {file.oldPath}</p>}
        {focus ? <p>{file ? file.summary : "Related file outside the change set."}</p> : !area && <p>{graph.overview}</p>}
        {changes.length > 0 && <ul className="list-disc space-y-1 pl-4">
          {changes.map((change, i) => <li key={i}>{change}</li>)}
        </ul>}
        {!!file?.symbols.length && <details>
          <summary className="cursor-pointer font-medium">Changed symbols ({file.symbols.length})</summary>
          {file.symbols.map(name => <code key={name} className="block text-xs">{name}</code>)}
        </details>}
        {focus ? <>
          <h4 className="font-medium">Relationships</h4>
          {!relations.length && <p className="text-muted-foreground">No resolved links for this file.</p>}
          {relations.map((link, i) => {
            const outgoing = link.source === focus;
            const other = outgoing ? link.target : link.source;
            return <div key={i} className="space-y-1 border-t pt-2">
              <div className="text-xs text-muted-foreground">{link.change === "inferred" ? "Model-inferred" : link.change} · {link.relationship}
                {link.count > 1 && ` × ${link.count}`}</div>
              {other === focus ? "Within this file" :
                <button className="text-left text-accent hover:underline" onClick={() => selectFile(other)}>
                  {outgoing ? "→" : "←"} {other}
                </button>}
              {link.evidence && <p className="text-xs">{link.evidence}</p>}
            </div>;
          })}
        </> : <>
          <h4 className="font-medium">Changed files</h4>
          <p className="text-xs text-muted-foreground">Select a file to inspect its relationships or limit the graph to 1–3 hops.</p>
          {paths.map(path => <button key={path} className="block text-left text-accent hover:underline"
            onClick={() => selectFile(path)}>{path}</button>)}
        </>}
      </aside>
    </div>
    <div className="border-t px-4 py-3 text-xs text-muted-foreground">
      Structural coverage · {graph.coverage}{graph.partial && " · Partial change context"}
      {graph.unresolved > 0 && ` · ${graph.unresolved} unresolved symbols omitted`}
    </div>
  </Card>;
}
