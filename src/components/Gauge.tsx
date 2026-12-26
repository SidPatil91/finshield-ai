import { C } from "./ui";

export function Gauge({ v }: { v: number }) {
  const pt = (a: number, r: number) => [150 + r * Math.cos(Math.PI - a), 140 - r * Math.sin(Math.PI - a)];
  const arc = (a0: number, a1: number, col: string) => { const [x0, y0] = pt(a0, 105), [x1, y1] = pt(a1, 105); return <path d={`M${x0} ${y0} A105 105 0 0 1 ${x1} ${y1}`} stroke={col} strokeWidth="18" fill="none" />; };
  const ang = (Math.min(v, 0.5) / 0.5) * Math.PI; const [nx, ny] = pt(ang, 88);
  return (<svg viewBox="0 0 300 165" className="w-full">{arc(0, 0.2 * Math.PI, C.teal)}{arc(0.2 * Math.PI, 0.5 * Math.PI, C.amber)}{arc(0.5 * Math.PI, Math.PI, C.coral)}
    <line x1="150" y1="140" x2={nx} y2={ny} stroke={C.navy} strokeWidth="5" strokeLinecap="round" style={{ transition: "all .5s" }} /><circle cx="150" cy="140" r="9" fill={C.navy} />
    <text x="40" y="160" fontSize="12" fill={C.slate}>0.10</text><text x="136" y="14" fontSize="12" fill={C.slate}>0.25</text><text x="248" y="160" fontSize="12" fill={C.slate}>0.50+</text></svg>);
}
