import { useEffect, useRef, useState } from "react";
import type { CaseDetail } from "../types";
import { C, Pill } from "./ui";

type NodeD = { key: string; id: string; kind: string; label?: string; x: number; y: number; parent?: string; r: number };

export function Graph({ c, selNode, setSelNode, hop }: { c: CaseDetail; selNode: string | null; setSelNode: (s: string | null) => void; hop: boolean }) {
  const mk = (): NodeD[] => {
    const base = [[110, 70], [490, 70], [110, 330], [490, 330]];
    const n: NodeD[] = c.links.map((l, i) => ({ key: l.id, id: l.id, kind: l.kind, label: l.label, x: base[i][0], y: base[i][1], r: 26 }));
    c.hop2.forEach((h, i) => { const p = n.find((x) => x.id === h.parent)!; n.push({ key: h.id, id: h.id, kind: h.kind, label: h.label, parent: h.parent, x: p.x + (p.x < 300 ? -55 : 55), y: p.y + (p.y < 200 ? 85 : -85) + (i - 1) * 12, r: 19 }); });
    return n;
  };
  const [nodes, setNodes] = useState<NodeD[]>(mk()); const [hov, setHov] = useState<string | null>(null); const drag = useRef<string | null>(null); const svg = useRef<SVGSVGElement>(null);
  useEffect(() => { setNodes(mk()); }, [c.alert.id]);
  const cx = 300, cy = 200; const col: Record<string, string> = { account: C.teal, device: C.blue, merchant: C.slate };
  const move = (e: React.PointerEvent) => { if (!drag.current || !svg.current) return; const pt = svg.current.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const p = pt.matrixTransform(svg.current.getScreenCTM()!.inverse()); setNodes((ns) => ns.map((n) => (n.key === drag.current ? { ...n, x: Math.max(30, Math.min(570, p.x)), y: Math.max(30, Math.min(370, p.y)) } : n))); };
  const vis = nodes.filter((n) => hop || !n.parent);
  const info = vis.find((n) => n.id === (hov || selNode));
  const lk = c.links.find((l) => l.id === info?.id);
  return (
    <div className="flex h-full flex-col">
      <svg ref={svg} viewBox="0 0 600 400" className="min-h-0 flex-1 touch-none select-none" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerLeave={() => (drag.current = null)}>
        <defs><radialGradient id="cg"><stop offset="0%" stopColor="#F2A33A" /><stop offset="100%" stopColor="#E08A1A" /></radialGradient></defs>
        {vis.map((n) => { const p = n.parent ? vis.find((x) => x.id === n.parent)! : { x: cx, y: cy }; const strong = !n.parent && c.links.find((l) => l.id === n.id)?.strength === "strong"; const on = hov === n.id || selNode === n.id; return <line key={"e" + n.key} x1={p.x} y1={p.y} x2={n.x} y2={n.y} stroke={n.parent ? "#9FB8CA" : C.amber} strokeWidth={on ? 6 : strong ? 4.5 : 2.5} strokeDasharray={strong || n.parent ? "" : "8 6"} opacity={on || !selNode ? 1 : 0.45} />; })}
        <circle cx={cx} cy={cy} r="46" fill="none" stroke={C.amber} strokeWidth="2" opacity="0.5"><animate attributeName="r" values="38;58;38" dur="2.6s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.7;0;0.7" dur="2.6s" repeatCount="indefinite" /></circle>
        <circle cx={cx} cy={cy} r="38" fill="url(#cg)" stroke="#fff" strokeWidth="4" /><text x={cx} y={cy - 2} textAnchor="middle" fontSize="12" fontWeight="700" fill={C.navy}>FLAGGED</text><text x={cx} y={cy + 13} textAnchor="middle" fontSize="11.5" fontWeight="700" fill={C.navy}>{c.alert.id}</text>
        {vis.map((n) => (<g key={n.key} onPointerDown={(e) => { drag.current = n.key; (e.target as Element).setPointerCapture?.(e.pointerId); setSelNode(n.id); }} onPointerEnter={() => setHov(n.id)} onPointerLeave={() => setHov(null)} style={{ cursor: "grab" }}>
          <circle cx={n.x} cy={n.y} r={n.r + (selNode === n.id || hov === n.id ? 5 : 0)} fill={col[n.kind]} stroke="#fff" strokeWidth="3.5" /><text x={n.x} y={n.y + 4.5} textAnchor="middle" fontSize={n.r > 20 ? 12 : 10.5} fontWeight="700" fill="#fff" pointerEvents="none">{n.kind === "account" ? "ACC" : n.kind === "device" ? "DEV" : "MER"}</text>
          <text x={n.x} y={n.y + n.r + 17} textAnchor="middle" fontSize="12.5" fontWeight="700" fill={C.navy} pointerEvents="none">{n.id}</text></g>))}
      </svg>
      <div className="flex h-[46px] items-center gap-3 rounded-xl bg-mist px-4 text-[13.5px]">{info ? <><b>{info.id}</b><Pill tone={lk?.strength === "strong" ? "amber" : "soft"}>{lk ? lk.strength + " link" : "second hop"}</Pill><span className="text-slate">{info.label}. Evidence for the investigator, not proof.</span></> : <span className="text-slate">Hover or drag a node. Solid links are strong evidence, dashed links are weak.</span>}</div>
    </div>
  );
}
