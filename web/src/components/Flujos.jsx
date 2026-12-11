import React from 'react';

// Diagrama de actores con flujos en líneas rectas (rutas ortogonales), al estilo de una presentación financiera:
// energía en naranja (punteada cuando viene de la red), dinero en azul con pasos numerados y datos o contratos en gris.
// Cada flujo sale de un lado del actor (t, b, l, r) con un desplazamiento opcional y llega a un lado del otro.
export const BW = 176, BH = 56;

function punto(A, lado, o = 0) {
  if (lado === 't') return [A.x + o * BW, A.y - BH / 2];
  if (lado === 'b') return [A.x + o * BW, A.y + BH / 2];
  if (lado === 'l') return [A.x - BW / 2, A.y + o * BH];
  return [A.x + BW / 2, A.y + o * BH];
}
const vertical = (l) => l === 't' || l === 'b';

export function ruta(A, f, B) {
  const p = punto(A, f.sa, f.oa), q = punto(B, f.sb, f.ob);
  if (vertical(f.sa) && !vertical(f.sb)) return [p, [p[0], q[1]], q];
  if (!vertical(f.sa) && vertical(f.sb)) return [p, [q[0], p[1]], q];
  if (vertical(f.sa)) { if (p[0] === q[0]) return [p, q]; const m = f.mid ?? (p[1] + q[1]) / 2; return [p, [p[0], m], [q[0], m], q]; }
  if (p[1] === q[1]) return [p, q];
  const m = f.mid ?? (p[0] + q[0]) / 2;
  return [p, [m, p[1]], [m, q[1]], q];
}

export default function Flujos({ actores, flujos, ver = 'todo', oscuro = false, titulo, ancho = 760, alto = 440 }) {
  const visibles = flujos.filter((f) => ver === 'todo' || f.tipo === ver || (ver === 'M' && f.tipo === 'D'));
  const sfx = oscuro ? 'o' : 'c';
  return (
    <svg viewBox={`0 0 ${ancho} ${alto}`} className={`fl ${oscuro ? 'osc' : ''}`} role="img" aria-label={titulo}>
      <defs>
        {['E', 'M', 'D'].map((t) => <marker key={t} id={`fl-${t}${sfx}`} viewBox="0 0 12 12" refX="11" refY="6" markerWidth="11" markerHeight="11" markerUnits="userSpaceOnUse" orient="auto"><path d="M0,0 L12,6 L0,12 z" className={`fl-m ${t}`} /></marker>)}
      </defs>
      {Object.entries(actores).map(([k, A]) => (
        <g key={k} className={`fl-a ${A.hub ? 'hub' : ''}`}>
          <rect x={A.x - BW / 2} y={A.y - BH / 2} width={BW} height={BH} rx="12" />
          <text x={A.x} y={A.s ? A.y - 3 : A.y + 5} textAnchor="middle" className="fl-at">{A.t}</text>
          {A.s && <text x={A.x} y={A.y + 15} textAnchor="middle" className="fl-as">{A.s}</text>}
        </g>
      ))}
      {visibles.map((f, i) => {
        const A = actores[f.de], B = actores[f.a];
        if (!A || !B) return null;
        const pts = ruta(A, f, B);
        const d = pts.map((p, j) => `${j ? 'L' : 'M'}${p[0]},${p[1]}`).join('');
        // Etiqueta en el tramo más largo; el número del paso, al inicio del primer tramo
        let largo = 0, seg = 0;
        for (let j = 0; j < pts.length - 1; j++) { const L = Math.abs(pts[j + 1][0] - pts[j][0]) + Math.abs(pts[j + 1][1] - pts[j][1]); if (L > largo) { largo = L; seg = j; } }
        const [a, b] = [pts[seg], pts[seg + 1]];
        const horiz = a[1] === b[1];
        const lx = f.lx ?? (horiz ? (a[0] + b[0]) / 2 : a[0] + (f.ls === 'izq' ? -10 : 10));
        const ly = f.ly ?? (horiz ? a[1] + (f.ls === 'abajo' ? 17 : -8) : (a[1] + b[1]) / 2 + 4);
        const anchor = f.lx != null ? (f.la || 'middle') : horiz ? 'middle' : f.ls === 'izq' ? 'end' : 'start';
        const p0 = pts[0], p1 = pts[1];
        const L0 = Math.abs(p1[0] - p0[0]) + Math.abs(p1[1] - p0[1]);
        const t = Math.min(22, L0 / 2) / (L0 || 1);
        const nx = p0[0] + (p1[0] - p0[0]) * t, ny = p0[1] + (p1[1] - p0[1]) * t;
        return (
          <g key={i} className={`fl-f ${f.tipo} ${f.dash ? 'dash' : ''}`}>
            <path d={d} className="fl-l" markerEnd={`url(#fl-${f.tipo}${sfx})`} />
            {f.t && <text x={lx} y={ly} textAnchor={anchor} className="fl-t">{f.t}</text>}
            {f.n && <g className="fl-n"><circle cx={nx} cy={ny} r="11" /><text x={nx} y={ny + 4} textAnchor="middle">{f.n}</text></g>}
          </g>
        );
      })}
    </svg>
  );
}
