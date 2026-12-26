import { useEffect, useRef, useState } from "react";
import type { CaseDetail, GraphCase } from "../types";
import { C, Pill } from "./ui";

type NodeD = {
  key: string; id: string; kind: string; label?: string;
  x: number; y: number; parent?: string; r: number; synthetic: boolean;
};

export function Graph({
  c, graphCase, selNode, setSelNode, hop,
}: {
  c: CaseDetail; graphCase?: GraphCase | null;
  selNode: string | null; setSelNode: (s: string | null) => void; hop: boolean;
}) {
  const mk = (): NodeD[] => {
    const base = [[110, 70], [490, 70], [110, 330], [490, 330]];
    if (graphCase && graphCase.nodes.some((n) => n.hop === 1)) {
      const hop1 = graphCase.nodes.filter((n) => n.hop === 1).slice(0, 4);
      const ids = new Set(hop1.map((n) => n.id));
      const n: NodeD[] = hop1.map((node, i) => ({
        key: node.id, id: node.id, kind: node.kind, label: node.label,
        x: base[i]?.[0] ?? 300, y: base[i]?.[1] ?? 200, r: 28, synthetic: node.synthetic,
      }));
      const others = graphCase.nodes.filter((n) => n.hop > 1 && !ids.has(n.id)).slice(0, 6);
      others.forEach((node, i) => {
        const edge = graphCase.edges.find(
          (e) => (e.source === node.id && ids.has(e.target)) || (e.target === node.id && ids.has(e.source)),
        );
        const otherId = edge ? (edge.source === node.id ? edge.target : edge.source) : hop1[0]?.id;
        const p = n.find((x) => x.id === otherId) ?? n[0];
        if (!p) return;
        n.push({
          key: node.id, id: node.id, kind: node.kind, label: node.label, parent: p.id,
          x: p.x + (p.x < 300 ? -55 : 55),
          y: p.y + (p.y < 200 ? 85 : -85) + (i - 1) * 12,
          r: 21, synthetic: node.synthetic,
        });
      });
      if (n.length > 0) return n;
    }
    const n: NodeD[] = c.links.map((l, i) => ({
      key: l.id, id: l.id, kind: l.kind, label: l.label,
      x: base[i]?.[0] ?? 300, y: base[i]?.[1] ?? 200, r: 28, synthetic: false,
    }));
    c.hop2.forEach((h, i) => {
      const p = n.find((x) => x.id === h.parent) ?? n[0];
      if (!p) return;
      n.push({
        key: h.id, id: h.id, kind: h.kind, label: h.label, parent: h.parent,
        x: p.x + (p.x < 300 ? -55 : 55),
        y: p.y + (p.y < 200 ? 85 : -85) + (i - 1) * 12,
        r: 21, synthetic: false,
      });
    });
    return n;
  };
  const [nodes, setNodes] = useState<NodeD[]>(mk());
  const [hov, setHov] = useState<string | null>(null);
  const drag = useRef<string | null>(null);
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { setNodes(mk()); }, [c.alert.id, graphCase?.alertId]);
  const cx = 300, cy = 200;
  const col: Record<string, string> = { account: C.teal, device: C.blue, merchant: C.slate };
  const move = (e: React.PointerEvent) => {
    if (!drag.current || !svg.current) return;
    const pt = svg.current.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse());
    setNodes((ns) => ns.map((n) => (n.key === drag.current ? { ...n, x: Math.max(55, Math.min(545, p.x)), y: Math.max(45, Math.min(345, p.y)) } : n)));
  };
  const vis = nodes.filter((n) => hop || !n.parent);
  const info = vis.find((n) => n.id === (hov || selNode));
  const lk = c.links.find((l) => l.id === info?.id);
  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <svg ref={svg} viewBox="20 20 560 390" preserveAspectRatio="xMidYMid meet" className="min-h-[300px] w-full flex-1 touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <defs><radialGradient id="cg"><stop offset="0%" stopColor="#F2A33A" /><stop offset="100%" stopColor="#E08A1A" /></radialGradient></defs>
        {vis.map((n) => {
          const p = n.parent ? vis.find((x) => x.id === n.parent) ?? { x: cx, y: cy } : { x: cx, y: cy };
          const strong = !n.parent && c.links.find((l) => l.id === n.id)?.strength === "strong";
          const on = hov === n.id || selNode === n.id;
          return <line key={"e" + n.key} x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke={n.parent ? "#7F9DB5" : C.amber} strokeWidth={on ? 6.5 : strong ? 5 : 3} strokeDasharray={strong || n.parent ? "" : "8 6"} opacity={on || !selNode ? 1 : 0.45} />;
        })}
        <circle cx={cx} cy={cy} r="46" fill="none" stroke={C.amber} strokeWidth="2.5" opacity="0.5"><animate attributeName="r" values="38;58;38" dur="2.6s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.7;0;0.7" dur="2.6s" repeatCount="indefinite" /></circle>
        <circle cx={cx} cy={cy} r="38" fill="url(#cg)" stroke="#fff" strokeWidth="4" /><text x={cx} y={cy - 2} textAnchor="middle" fontSize="13" fontWeight="700" fill={C.navy}>FLAGGED</text><text x={cx} y={cy + 14} textAnchor="middle" fontSize="12" fontWeight="700" fill={C.navy}>{c.alert.id}</text>
        {vis.map((n) => {
          const on = selNode === n.id || hov === n.id;
          return (
            <g
              key={n.key}
              tabIndex={0}
              role="button"
              aria-label={`${n.id}, ${n.kind}${n.synthetic ? ", synthetic device" : ""}${n.label ? `, ${n.label}` : ""}. Press Enter to inspect.`}
              aria-pressed={selNode === n.id}
              onPointerDown={(e) => { drag.current = n.key; (e.target as Element).setPointerCapture?.(e.pointerId); setSelNode(n.id); }}
              onPointerEnter={() => setHov(n.id)}
              onPointerLeave={() => setHov(null)}
              onFocus={() => setHov(n.id)}
              onBlur={() => setHov(null)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelNode(n.id); }
              }}
              className="cursor-grab outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber"
            >
              <circle cx={n.x} cy={n.y} r={n.r + (on ? 5 : 0)} fill={col[n.kind]} stroke={n.synthetic ? C.amber : "#fff"} strokeWidth={n.synthetic ? 4 : 3.5} strokeDasharray={n.synthetic ? "5 3" : undefined} />
              <text x={n.x} y={n.y + 4.5} textAnchor="middle" fontSize={n.r > 22 ? 13.5 : 12} fontWeight="700" fill="#fff" pointerEvents="none">{n.kind === "account" ? "ACC" : n.kind === "device" ? "DEV" : "MER"}</text>
              <text x={n.x} y={n.y + n.r + 19} textAnchor="middle" fontSize="14" fontWeight="700" fill={C.navy} pointerEvents="none">{n.id}</text>
              {n.synthetic && <text x={n.x} y={n.y + n.r + 34} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={C.coral} pointerEvents="none">synthetic</text>}
            </g>
          );
        })}
      </svg>
      <div className="flex min-h-[46px] items-center gap-2 rounded-xl bg-mist px-4 py-1.5 text-[13.5px]">
        {info ? (
          <>
            <b>{info.id}</b>
            <Pill tone={lk?.strength === "strong" ? "amber" : "soft"}>{lk ? lk.strength + " link" : "second hop"}</Pill>
            {info.synthetic && <Pill tone="amberOutline">synthetic</Pill>}
            <span className="text-slate">
              {info.label}{info.synthetic ? " · synthetic device, simulated link" : ""}. Evidence for the investigator, not proof.
            </span>
          </>
        ) : (
          <span className="text-slate">Drag or focus a node with Tab; press Enter to inspect. Solid links are strong evidence, dashed links are weak, and links are evidence, not proof.</span>
        )}
      </div>
    </div>
  );
}
