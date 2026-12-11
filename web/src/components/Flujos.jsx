import React from 'react';
import { Icon } from './Icon.jsx';

// Diagrama de actores con flujos animados: energía (naranja), dinero (azul) y datos o contratos (gris punteado).
const BW = 190, BH = 56;
const borde = (c, o) => {
  // Punto donde la recta del centro c hacia o sale de la caja de c
  const dx = o[0] - c[0], dy = o[1] - c[1];
  if (!dx && !dy) return c;
  const s = Math.min(Math.abs((BW / 2 + 6) / (dx || 1e-9)), Math.abs((BH / 2 + 6) / (dy || 1e-9)));
  return [c[0] + dx * s, c[1] + dy * s];
};

export default function Flujos({ actores, flujos, ver = 'todo', oscuro = false, titulo, alto = 420 }) {
  const visibles = flujos.filter((f) => ver === 'todo' || (ver === 'E' ? f.tipo === 'E' : ver === 'M' ? f.tipo === 'M' : true));
  return (
    <svg viewBox={`0 0 760 ${alto}`} className={`fl ${oscuro ? 'osc' : ''}`} role="img" aria-label={titulo}>
      <defs>
        {['E', 'M', 'D'].map((t) => <marker key={t} id={`fl-${t}${oscuro ? 'o' : ''}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" className={`fl-m ${t}`} /></marker>)}
      </defs>
      {visibles.map((f, i) => {
        const A = actores[f.de], B = actores[f.a];
        if (!A || !B) return null;
        const a = [A.x, A.y], b = [B.x, B.y];
        const c = f.c || 0;
        const mx = (a[0] + b[0]) / 2 + (b[1] - a[1]) * c, my = (a[1] + b[1]) / 2 - (b[0] - a[0]) * c;
        const p0 = borde(a, [mx, my]), p2 = borde(b, [mx, my]);
        const d = `M${p0[0]},${p0[1]} Q${mx},${my} ${p2[0]},${p2[1]}`;
        const lx = 0.25 * p0[0] + 0.5 * mx + 0.25 * p2[0], ly = 0.25 * p0[1] + 0.5 * my + 0.25 * p2[1];
        return (
          <g key={i} className={`fl-f ${f.tipo}`}>
            <path d={d} className="fl-base" markerEnd={`url(#fl-${f.tipo}${oscuro ? 'o' : ''})`} />
            <path d={d} className="fl-mov" style={{ animationDelay: `${(i % 5) * -0.37}s` }} />
            {f.t && <text x={lx} y={ly + 4} textAnchor="middle" className="fl-t">{f.t}</text>}
          </g>
        );
      })}
      {Object.entries(actores).map(([k, A]) => (
        <g key={k} className={`fl-a ${A.hub ? 'hub' : ''}`} transform={`translate(${A.x - BW / 2},${A.y - BH / 2})`}>
          <rect width={BW} height={BH} rx="12" />
          <foreignObject x="10" y="0" width="30" height={BH}><div className="fl-ic"><Icon name={A.i} size={18} /></div></foreignObject>
          <text x="42" y="24" className="fl-at">{A.t}</text>
          <text x="42" y="41" className="fl-as">{A.s}</text>
        </g>
      ))}
    </svg>
  );
}
