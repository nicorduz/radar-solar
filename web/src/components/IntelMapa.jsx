import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from '../maplibre.js';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ArcLayer, GeoJsonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { api, fmt } from '../api.js';
import { useApp } from '../App.jsx';
import { readLocal, writeLocal } from '../local.js';
import { Spinner } from './ui.jsx';
import { Icon } from './Icon.jsx';
import Markdown from './Markdown.jsx';

// Inteligencia sobre el mapa, en cuatro pasos: tocar lugares, elegir variables de cada uno, decidir con qué se
// relacionan (entre ellos, con el país o ambos) y ver la red. Al final, un reporte estadístico con lectura financiera.
const STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const PAIS_POS = [-79.4, 6.2];
const RAMPA = [[38, 50, 112], [64, 110, 214], [150, 190, 255], [255, 190, 110], [255, 122, 0]];
const color = (pct, a = 200) => {
  if (pct == null) return [60, 64, 90, 90];
  const t = Math.max(0, Math.min(1, pct / 100)) * (RAMPA.length - 1), i = Math.min(RAMPA.length - 2, Math.floor(t)), f = t - i;
  return [...RAMPA[i].map((c, j) => Math.round(c + (RAMPA[i + 1][j] - c) * f)), a];
};
const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
const ARC = { pos: [255, 140, 40], neg: [120, 200, 255], cmp: [190, 196, 220] };
const DEFECTO = ['tarifa_com', 'ghi', 'agpe_kwn', 'viv12', 'cortes', 'cap_mw'];
const GLOBALES = [['imp_pan_usd', 'Importaciones de paneles (USD)'], ['imp_pan_u', 'Importaciones de paneles (unidades)'], ['imp_bat_usd', 'Importaciones de baterías (USD)']];
const MODOS = [['entre', 'Entre los lugares elegidos'], ['pais', 'Cada uno contra el país'], ['ambos', 'Las dos cosas']];
const centro = (geom) => {
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  const big = rings.sort((a, b) => b.length - a.length)[0] || [];
  let x = 0, y = 0; for (const [a, b] of big) { x += a; y += b; }
  return big.length ? [x / big.length, y / big.length] : [-74, 4.6];
};
const llave = (L) => `${L.nivel}|${L.id}`;
const r2 = (r) => `${r > 0 ? '+' : '−'}${Math.abs(r).toFixed(2).replace('.', ',')}`;
const num = (v) => fmt(v, Math.abs(v) < 10 ? 2 : 0);

export default function IntelMapa({ vars }) {
  const { paid } = useApp();
  const MAX_L = paid ? 8 : 3, MAX_V = paid ? 16 : 4;
  const g0 = readLocal('rs_intel_red', null);
  const [nivel, setNivel] = useState(g0?.nivel || 'dpto');
  const [k, setK] = useState(g0?.k || 'tarifa_com');
  const [pc, setPc] = useState(g0?.pc ?? false);
  const [geo, setGeo] = useState({});
  const [datos, setDatos] = useState(null);
  const [lugares, setLugares] = useState(g0?.lugares || []);
  const [modo, setModo] = useState(g0?.modo || 'entre');
  const [globales, setGlobales] = useState(g0?.globales || []);
  const [red, setRed] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [reporte, setReporte] = useState(null);
  const [err, setErr] = useState(null);
  const [buscar, setBuscar] = useState('');
  const [abiertos, setAbiertos] = useState({});
  const el = useRef(null), mapRef = useRef(null), ovRef = useRef(null), repRef = useRef(null);

  const info = useMemo(() => Object.fromEntries(vars.vars.map((v) => [v.k, v])), [vars]);
  const cruzadas = useMemo(() => vars.vars.filter((v) => v.niveles.includes(nivel)), [vars, nivel]);
  useEffect(() => { if (!info[k]?.niveles.includes(nivel)) setK('tarifa_com'); }, [nivel]);
  useEffect(() => { writeLocal('rs_intel_red', { nivel, k, pc, lugares, modo, globales }); }, [nivel, k, pc, lugares, modo, globales]);
  useEffect(() => {
    const kind = nivel === 'muni' ? 'municipios' : 'dptos';
    if (geo[kind]) return;
    api(`/geo/${kind}`).then((g) => setGeo((x) => ({ ...x, [kind]: g }))).catch((e) => setErr(e.message));
  }, [nivel]);
  useEffect(() => {
    setDatos(null);
    api(`/intel/mapa?nivel=${nivel}&k=${encodeURIComponent(k)}&pc=${pc ? 1 : 0}`).then(setDatos).catch((e) => setErr(e.message));
  }, [nivel, k, pc]);
  // Cambiar la selección invalida la red y el reporte
  useEffect(() => { setRed(null); setReporte(null); }, [JSON.stringify(lugares.map((L) => [L.id, L.vars])), modo, globales.join(), pc]);

  const capa = useMemo(() => {
    const g = geo[nivel === 'muni' ? 'municipios' : 'dptos'];
    if (!g || !datos) return null;
    const porCode = Object.fromEntries(datos.valores.map((x) => [x.code, x]));
    return { type: 'FeatureCollection', features: g.features.map((f) => {
      const code = nivel === 'muni' ? f.properties.code : f.properties.d;
      const d = porCode[code];
      return { ...f, properties: { ...f.properties, code, id: d?.id, nombre: d?.nombre, v: d?.v, pct: d?.pct, pos: centro(f.geometry) } };
    }) };
  }, [geo, datos, nivel]);

  const varsDe = (L) => vars.vars.filter((v) => v.niveles.includes(L.nivel) && !v.k.startsWith('score_'));
  const alternar = (p) => {
    if (!p?.id) return;
    setLugares((xs) => {
      if (xs.some((x) => x.nivel === nivel && x.id === p.id)) return xs.filter((x) => !(x.nivel === nivel && x.id === p.id));
      if (xs.length >= MAX_L) { setErr(`Puedes elegir hasta ${MAX_L} lugares${paid ? '' : ' en la prueba'}.`); return xs; }
      setErr(null);
      const L = { nivel, id: p.id, nombre: p.nombre, pos: p.pos };
      const previas = xs.at(-1)?.vars;
      const disp = new Set(varsDe(L).map((v) => v.k));
      const elegidas = (previas?.length ? previas : DEFECTO).filter((x) => disp.has(x)).slice(0, MAX_V);
      return [...xs, { ...L, vars: elegidas }];
    });
  };
  const quitar = (L) => setLugares((xs) => xs.filter((x) => llave(x) !== llave(L)));
  const setVars = (L, vs) => setLugares((xs) => xs.map((x) => (llave(x) === llave(L) ? { ...x, vars: vs.slice(0, MAX_V) } : x)));
  const marcar = (L, kk, on) => setVars(L, on ? [...L.vars, kk] : L.vars.filter((x) => x !== kk));
  const copiarATodos = (L) => setLugares((xs) => xs.map((x) => { const disp = new Set(varsDe(x).map((v) => v.k)); return { ...x, vars: L.vars.filter((kk) => disp.has(kk)).slice(0, MAX_V) }; }));

  // Mapa base
  useEffect(() => {
    const map = new maplibregl.Map({ container: el.current, style: STYLE, center: [-74.3, 5.2], zoom: window.innerWidth < 860 ? 4.3 : 4.9, attributionControl: { compact: true }, maxBounds: [[-95, -12], [-55, 17]] });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    const ov = new MapboxOverlay({ interleaved: false, layers: [] });
    map.addControl(ov);
    mapRef.current = map; ovRef.current = ov;
    return () => map.remove();
  }, []);

  // En el mapa: la relación más fuerte de cada par de lugares, y cada lugar con el país si aplica
  const arcosMapa = useMemo(() => {
    if (!red) return [];
    const N = Object.fromEntries(red.nodos.map((n) => [n.id, n]));
    const pos = (n) => (n.lugar.nivel === 'pais' ? PAIS_POS : lugares.find((L) => L.nivel === n.lugar.nivel && L.id === n.lugar.id)?.pos || PAIS_POS);
    const mejor = {};
    for (const e of red.aristas) {
      if (e.tipo !== 'tiempo' || e.p == null || e.p > 0.05) continue;
      const A = N[e.a], B = N[e.b] || { lugar: { nivel: 'pais', id: 'CO' } };
      if (!A || llave(A.lugar) === llave(B.lugar)) continue;
      const key = [llave(A.lugar), llave(B.lugar)].sort().join('~');
      if (!mejor[key] || Math.abs(e.r) > Math.abs(mejor[key].r)) mejor[key] = { r: e.r, src: pos(A), dst: pos(B) };
    }
    return Object.values(mejor);
  }, [red, lugares]);

  useEffect(() => {
    const ov = ovRef.current; if (!ov) return;
    const sel = new Set(lugares.filter((L) => L.nivel === nivel).map((L) => L.id));
    const nodos = [...lugares, ...(red && (modo !== 'entre' || globales.length) ? [{ nivel: 'pais', nombre: 'Colombia', pos: PAIS_POS }] : [])];
    ov.setProps({
      layers: [
        capa && new GeoJsonLayer({ id: 'coropleta', data: capa, pickable: true, stroked: true, filled: true, getFillColor: (f) => color(f.properties.pct), getLineColor: (f) => (sel.has(f.properties.id) ? [255, 255, 255, 255] : [20, 18, 50, 160]), getLineWidth: (f) => (sel.has(f.properties.id) ? 2.5 : 0.6), lineWidthUnits: 'pixels', updateTriggers: { getLineColor: [...sel].join(), getLineWidth: [...sel].join() }, onClick: (i) => alternar(i.object?.properties) }),
        new ArcLayer({ id: 'arcos', data: arcosMapa, getSourcePosition: (d) => d.src, getTargetPosition: (d) => d.dst, getSourceColor: (d) => [...(d.r >= 0 ? ARC.pos : ARC.neg), 230], getTargetColor: (d) => [...(d.r >= 0 ? ARC.pos : ARC.neg), 230], getWidth: (d) => 2 + Math.abs(d.r) * 9, getHeight: 0.45, widthUnits: 'pixels' }),
        new ScatterplotLayer({ id: 'nodos', data: nodos, getPosition: (d) => d.pos, getRadius: 7, radiusUnits: 'pixels', getFillColor: (d) => (d.nivel === 'pais' ? [255, 122, 0] : [255, 255, 255]), stroked: true, getLineColor: [20, 18, 50], lineWidthUnits: 'pixels', getLineWidth: 2 }),
        new TextLayer({ id: 'nombres', data: nodos, getPosition: (d) => d.pos, getText: (d) => d.nombre.split(',')[0], getSize: 13, getColor: [255, 255, 255], getPixelOffset: [0, -16], fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 600, outlineWidth: 3, outlineColor: [12, 10, 38, 255], fontSettings: { sdf: true }, characterSet: 'auto' }),
      ].filter(Boolean),
      getTooltip: ({ object, layer }) => {
        if (!object || layer.id !== 'coropleta') return null;
        const p = object.properties;
        const on = sel.has(p.id);
        return p.nombre ? { html: `<div class="maptip"><b>${p.nombre}</b><br/>${datos.label}: <b>${p.v == null ? 's/d' : num(p.v)}</b> ${datos.unidad || ''}<br/><span style="color:#B3BCDA">Percentil ${p.pct ?? '—'} del país · clic para ${on ? 'quitar' : 'elegir'}</span></div>`, style: { background: 'none', padding: 0 } } : null;
      },
    });
  }, [capa, lugares, nivel, datos, arcosMapa, red, modo, globales]);

  const nombresBuscar = useMemo(() => (datos?.valores || []).map((x) => x.nombre), [datos]);
  const irA = () => {
    const d = datos?.valores.find((x) => x.nombre.toLowerCase() === buscar.toLowerCase());
    const f = capa?.features.find((ft) => ft.properties.id === d?.id);
    if (!f) return;
    if (!lugares.some((L) => L.nivel === nivel && L.id === f.properties.id)) alternar(f.properties);
    setBuscar('');
    mapRef.current?.flyTo({ center: f.properties.pos, zoom: nivel === 'muni' ? 7 : 5.6 });
  };

  const cuerpo = () => ({ lugares: lugares.map((L) => ({ nivel: L.nivel, id: L.id, vars: L.vars })), modo, globales, pc });
  const listo = lugares.length > 0 && lugares.every((L) => L.vars.length) && (modo !== 'entre' || lugares.length > 1 || globales.length);
  const calcular = async () => {
    setErr(null); setCargando(true); setReporte(null);
    try { setRed(await api('/intel/red', { method: 'POST', body: cuerpo() })); } catch (e) { setErr(e.message); }
    setCargando(false);
  };
  const generar = async () => {
    setReporte({ cargando: true });
    try { const r = await api('/intel/reporte', { method: 'POST', body: cuerpo() }); setReporte(r); setTimeout(() => repRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60); }
    catch (e) { setReporte({ error: e.message }); }
  };

  return (
    <div className="im">
      <div className="intel-bar">
        <div className="seg" role="group" aria-label="Tocar en el mapa">
          <button className={nivel === 'dpto' ? 'on' : ''} onClick={() => setNivel('dpto')}>Departamentos</button>
          <button className={nivel === 'muni' ? 'on' : ''} onClick={() => setNivel('muni')}>Municipios</button>
        </div>
        <label className="row small" style={{ gap: 6 }}>Color del mapa
          <select className="select" value={k} onChange={(e) => setK(e.target.value)} style={{ maxWidth: 280 }}>
            {Object.entries(cruzadas.reduce((a, v) => { (a[v.grupo] ||= []).push(v); return a; }, {})).map(([g, xs]) => <optgroup key={g} label={g}>{xs.map((v) => <option key={v.k} value={v.k}>{v.label}</option>)}</optgroup>)}
          </select>
        </label>
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={pc} onChange={(e) => setPc(e.target.checked)} />Por cada 10.000 habitantes</label>
        <form className="row small" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); irA(); }}>
          <input className="input" list="im-lugares" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={nivel === 'muni' ? 'Buscar municipio' : 'Buscar departamento'} aria-label="Buscar lugar" style={{ width: 200 }} />
          <datalist id="im-lugares">{nombresBuscar.map((n) => <option key={n} value={n} />)}</datalist>
          <button className="btn sm">Agregar</button>
        </form>
      </div>
      {err && <div className="alert err small">{err}</div>}

      <div className="im-main">
        <div className="im-map-wrap">
          <div ref={el} className="im-map" role="region" aria-label={`Mapa de ${datos?.label || 'la variable'} por ${nivel === 'muni' ? 'municipio' : 'departamento'}. Toca un lugar para elegirlo.`} />
          {!datos && <div className="im-cargando"><Spinner /></div>}
          {datos && (
            <div className="im-leyenda">
              <b>{datos.label}{datos.unidad ? ` (${datos.unidad})` : ''}</b>
              <div className="im-rampa" aria-hidden="true" />
              <div className="im-rampa-t"><span>Más bajo del país</span><span>Mediana {num(datos.mediana)}</span><span>Más alto</span></div>
              {arcosMapa.length > 0 && <div className="im-arc-ley"><span><i style={{ background: 'rgb(255,140,40)' }} />Suben juntas</span><span><i style={{ background: 'rgb(120,200,255)' }} />Una sube, la otra baja</span></div>}
            </div>
          )}
        </div>

        <aside className="im-side im-pasos" aria-label="Armar la comparación">
          <section>
            <h2 className="im-paso"><i>1</i>Lugares</h2>
            {!lugares.length ? <p className="small muted">Toca {nivel === 'muni' ? 'municipios' : 'departamentos'} en el mapa. Puedes mezclar municipios y departamentos y elegir hasta {MAX_L}.</p>
              : <div className="im-chips">{lugares.map((L) => <span key={llave(L)} className="chip on"><span>{L.nombre}</span><button className="link-btn" onClick={() => quitar(L)} aria-label={`Quitar ${L.nombre}`}><Icon name="x" size={12} /></button></span>)}</div>}
          </section>
          <section>
            <h2 className="im-paso"><i>2</i>Variables de cada lugar</h2>
            {!lugares.length ? <p className="small muted">Aparecen al elegir un lugar.</p> : lugares.map((L) => {
              const abierto = abiertos[llave(L)];
              const grupos = varsDe(L).reduce((a, v) => { (a[v.grupo] ||= []).push(v); return a; }, {});
              return (
                <div key={llave(L)} className="im-vl">
                  <button className="im-vl-h" aria-expanded={!!abierto} onClick={() => setAbiertos((x) => ({ ...x, [llave(L)]: !abierto }))}>
                    <b>{L.nombre.split(',')[0]}</b><span>{L.vars.length} variable{L.vars.length === 1 ? '' : 's'}</span><Icon name={abierto ? 'x' : 'plus'} size={13} />
                  </button>
                  {!abierto && <p className="im-vl-res small">{L.vars.map((kk) => info[kk]?.label).filter(Boolean).join(' · ') || 'Ninguna'}</p>}
                  {abierto && (
                    <div className="im-vl-b">
                      <div className="row small" style={{ gap: 10 }}>
                        <button className="link-btn" onClick={() => setVars(L, varsDe(L).map((v) => v.k))}>{MAX_V < varsDe(L).length ? `Las primeras ${MAX_V}` : 'Todas'}</button>
                        <button className="link-btn" onClick={() => setVars(L, [])}>Ninguna</button>
                        {lugares.length > 1 && <button className="link-btn" onClick={() => copiarATodos(L)}>Usar estas en todos</button>}
                      </div>
                      {Object.entries(grupos).map(([g, xs]) => (
                        <fieldset key={g}><legend>{g}</legend>
                          {xs.map((v) => { const on = L.vars.includes(v.k); return <label key={v.k} className="im-ck"><input type="checkbox" checked={on} disabled={!on && L.vars.length >= MAX_V} onChange={(e) => marcar(L, v.k, e.target.checked)} />{v.label}{v.niveles.includes('mes') && <em title="Tiene datos mes a mes">mes a mes</em>}</label>; })}
                        </fieldset>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
          <section>
            <h2 className="im-paso"><i>3</i>Relacionar</h2>
            <div className="im-modos" role="radiogroup" aria-label="Con qué se relacionan">
              {MODOS.map(([m, t]) => <label key={m} className={modo === m ? 'on' : ''}><input type="radio" name="im-modo" checked={modo === m} onChange={() => setModo(m)} />{t}</label>)}
            </div>
            <fieldset className="im-glob"><legend className="small">Variables globales (todo el país, mes a mes)</legend>
              {GLOBALES.map(([g, t]) => <label key={g} className="im-ck"><input type="checkbox" checked={globales.includes(g)} onChange={(e) => setGlobales(e.target.checked ? [...globales, g] : globales.filter((x) => x !== g))} />{t}</label>)}
            </fieldset>
            <button className="btn primary" style={{ width: '100%' }} onClick={calcular} disabled={!listo || cargando}>{cargando ? 'Calculando…' : 'Ver la red de relaciones'}</button>
            {!listo && lugares.length === 1 && modo === 'entre' && <p className="small muted" style={{ margin: 0 }}>Con un solo lugar, relaciónalo con el país o agrega una variable global.</p>}
          </section>
        </aside>
      </div>

      {red && (
        <section className="card im-red" aria-labelledby="im-red-t">
          <div className="im-red-h">
            <div>
              <h2 id="im-red-t" className="h3">Red de relaciones</h2>
              <p className="small muted" style={{ margin: 0 }}>Cada círculo es una variable de un lugar, pintada por su posición en el país. Las líneas naranja suben juntas, las azules van en sentido contrario y las grises comparan la misma variable entre lugares. Más gruesa, más fuerte.</p>
            </div>
            <button className="btn primary" onClick={generar} disabled={reporte?.cargando}>{reporte?.cargando ? 'Generando…' : 'Generar reporte'}</button>
          </div>
          {red.recortado && <div className="alert small">En la prueba se usan hasta {MAX_L} lugares y {MAX_V} variables por lugar.</div>}
          <Red red={red} pc={pc} />
        </section>
      )}

      {reporte && <div ref={repRef}>{reporte.cargando ? <div className="card"><Spinner /></div> : reporte.error ? <div className="alert err">{reporte.error}</div> : <Reporte r={reporte} lugares={lugares} />}</div>}
    </div>
  );
}

// ---------- Red: lugares en un anillo, sus variables alrededor y el país al centro ----------
function Red({ red, pc }) {
  const [sel, setSel] = useState(null);
  const [todas, setTodas] = useState(false);
  const W = 1000, H = 640, cx = W / 2, cy = H / 2 + 6;
  const lugares = [...new Map(red.nodos.filter((n) => n.lugar.nivel !== 'pais').map((n) => [llave(n.lugar), n.lugar])).values()];
  const hayPais = red.modo !== 'entre' || red.nodos.some((n) => n.global);
  const pos = useMemo(() => {
    const P = {}, A = {}, R = {};
    const nL = lugares.length;
    const RX = nL === 1 ? 0 : hayPais ? 340 : 310, RY = nL === 1 ? 0 : hayPais ? 205 : 190;
    lugares.forEach((L, i) => {
      const a = -Math.PI / 2 + (i / Math.max(nL, 1)) * Math.PI * 2 + (nL === 2 ? Math.PI / 2 : 0);
      const c = nL === 1 && hayPais ? [cx - 220, cy] : [cx + Math.cos(a) * RX, cy + Math.sin(a) * RY];
      const ns = red.nodos.filter((n) => llave(n.lugar) === llave(L));
      const r = Math.min(80, 30 + ns.length * 5);
      ns.forEach((n, j) => { const b = (j / ns.length) * Math.PI * 2 - Math.PI / 2; P[n.id] = [c[0] + Math.cos(b) * r, c[1] + Math.sin(b) * r * 0.85]; A[n.id] = b; });
      P[llave(L)] = c; R[llave(L)] = r;
    });
    // El país: un nodo por variable usada (para las líneas «contra el país») y las globales
    const vsPais = [...new Set([...(red.modo !== 'entre' ? red.nodos.filter((n) => !n.global).map((n) => n.k) : []), ...red.nodos.filter((n) => n.global).map((n) => n.k)])];
    const cP = nL === 1 ? [cx + 200, cy] : [cx, cy];
    const rP = vsPais.length > 1 ? Math.min(62, 20 + vsPais.length * 4) : 0;
    vsPais.forEach((kk, j) => { const b = (j / Math.max(vsPais.length, 1)) * Math.PI * 2 - Math.PI / 2; P[`pais|CO|${kk}`] = [cP[0] + Math.cos(b) * rP, cP[1] + Math.sin(b) * rP]; A[`pais|CO|${kk}`] = b; });
    P['pais|CO'] = cP; R['pais|CO'] = rP;
    return { P, A, R, vsPais };
  }, [red]);
  const N = Object.fromEntries(red.nodos.map((n) => [n.id, n]));
  const labelDe = (id) => N[id]?.label || red.nodos.find((n) => n.k === id.split('|')[2])?.label || id.split('|')[2];
  const visibles = red.aristas.filter((e) => pos.P[e.a] && pos.P[e.b] && (todas || e.tipo !== 'tiempo' || (e.p != null && e.p <= 0.05)) && (e.tipo !== 'brecha' || Math.abs(e.brecha) >= 10));
  const estilo = (e) => {
    if (e.tipo === 'tiempo' || (e.tipo === 'pais' && e.r != null)) return { stroke: css(e.r >= 0 ? ARC.pos : ARC.neg), w: 1 + Math.abs(e.r) * 6, o: e.p != null && e.p <= 0.05 ? 0.9 : 0.45 };
    if (e.tipo === 'brecha') return { stroke: css(ARC.cmp), w: 1 + Math.abs(e.brecha) / 25, o: 0.55, dash: '5 5' };
    return { stroke: css(color(50 + (e.desvio || 0))), w: 1 + Math.abs(e.desvio || 0) / 20, o: 0.5, dash: '2 4' };
  };
  const curva = (a, b) => { const [x1, y1] = a, [x2, y2] = b; const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12; return `M${x1},${y1} Q${mx},${my} ${x2},${y2}`; };
  const selE = sel?.tipo === 'arista' ? sel.e : null, selN = sel?.tipo === 'nodo' ? N[sel.id] : null;
  const conectadas = sel?.tipo === 'nodo' ? new Set(visibles.filter((e) => e.a === sel.id || e.b === sel.id).flatMap((e) => [e.a, e.b])) : null;
  const tiempo = red.aristas.filter((e) => e.tipo === 'tiempo').length;
  return (
    <div className="im-red-c">
      <div className="im-red-svgw">
        <svg viewBox={`0 0 ${W} ${H}`} className="im-red-svg" role="group" aria-label="Red de relaciones entre variables y lugares">
          {lugares.map((L) => { const c = pos.P[llave(L)], r = pos.R[llave(L)] + 18; return <g key={llave(L)}><circle cx={c[0]} cy={c[1]} r={r} className="im-halo" /><text x={c[0]} y={c[1] - r - 8} textAnchor="middle" className="im-lname">{L.nombre.split(',')[0]}</text></g>; })}
          {pos.vsPais.length > 0 && (() => { const c = pos.P['pais|CO'], r = pos.R['pais|CO'] + 22; return <g><circle cx={c[0]} cy={c[1]} r={r} className="im-halo pais" /><text x={c[0]} y={c[1] + 5} textAnchor="middle" className="im-lname pais">Colombia</text></g>; })()}
          {visibles.map((e, i) => { const s = estilo(e); const dim = conectadas && !(conectadas.has(e.a) && conectadas.has(e.b)); return <path key={i} d={curva(pos.P[e.a], pos.P[e.b])} fill="none" stroke={s.stroke} strokeWidth={s.w} strokeDasharray={s.dash} opacity={dim ? 0.08 : selE === e ? 1 : s.o} className="im-e" onClick={() => setSel({ tipo: 'arista', e })}><title>{textoArista(e, N, labelDe)}</title></path>; })}
          {red.nodos.filter((n) => pos.P[n.id]).map((n) => { const [x, y] = pos.P[n.id]; const on = sel?.id === n.id; const dim = conectadas && !conectadas.has(n.id); return (
            <g key={n.id} className={`im-n ${on ? 'on' : ''}`} opacity={dim ? 0.25 : 1} transform={`translate(${x},${y})`} role="button" tabIndex={0} aria-label={`${n.label} en ${n.lugar.nombre}${n.pct != null ? `, percentil ${n.pct}` : ''}`} onClick={() => setSel(on ? null : { tipo: 'nodo', id: n.id })} onKeyDown={(ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); setSel(on ? null : { tipo: 'nodo', id: n.id }); } }}>
              <circle r={n.global ? 9 : 8} fill={n.global ? 'rgb(255,122,0)' : css(color(n.pct))} />
              {n.serie && <circle r={12} className="im-n-serie" />}
              <Etiqueta b={pos.A[n.id]} texto={corto(n.label)} />
            </g>); })}
          {pos.vsPais.filter((kk) => !red.nodos.some((n) => n.id === `pais|CO|${kk}`)).map((kk) => { const [x, y] = pos.P[`pais|CO|${kk}`]; return <g key={kk} transform={`translate(${x},${y})`}><circle r={6} className="im-n-med" /><Etiqueta b={pos.A[`pais|CO|${kk}`]} texto={corto(labelDe(`pais|CO|${kk}`))} sm /></g>; })}
        </svg>
        <div className="im-red-ley small">
          <span><i className="ln pos" />Suben juntas</span><span><i className="ln neg" />Sentido contrario</span><span><i className="ln cmp" />Brecha entre lugares</span><span><i className="ln pais" />Frente a la mediana</span><span><i className="ring" />Tiene datos mes a mes</span>
          {tiempo > 0 && <label className="row" style={{ gap: 5 }}><input type="checkbox" checked={todas} onChange={(e) => setTodas(e.target.checked)} />Mostrar también las relaciones débiles</label>}
        </div>
      </div>
      <aside className="im-red-det" aria-live="polite">
        {selN ? <DetNodo n={selN} red={red} N={N} labelDe={labelDe} />
          : selE ? <DetArista e={selE} N={N} labelDe={labelDe} pc={pc} />
            : <ResumenRed red={red} N={N} labelDe={labelDe} onSel={(e) => setSel({ tipo: 'arista', e })} />}
      </aside>
    </div>
  );
}
function Etiqueta({ b = -Math.PI / 2, texto, sm }) {
  const c = Math.cos(b), d = Math.sin(b);
  return <text x={c * 13} y={d * 13 + 3.5} textAnchor={c > 0.35 ? 'start' : c < -0.35 ? 'end' : 'middle'} className={`im-nt${sm ? ' sm' : ''}`}>{texto}</text>;
}
const corto = (s) => (s.length > 22 ? `${s.slice(0, 21)}…` : s);
function textoArista(e, N, labelDe) {
  const A = N[e.a], bl = labelDe(e.b), bn = N[e.b]?.lugar.nombre || 'Colombia';
  if (e.tipo === 'brecha') return `${A.label}: ${A.lugar.nombre} vs ${bn}, ${Math.abs(e.brecha)} puntos de percentil de diferencia`;
  if (e.tipo === 'pais' && e.r == null) return `${A.label} de ${A.lugar.nombre}: percentil ${A.pct} del país`;
  return `${A.label} (${A.lugar.nombre}) y ${bl.toLowerCase()} (${bn}): ${r2(e.r)}${e.lag ? `, ${e.lag} mes${e.lag > 1 ? 'es' : ''} de adelanto` : ''}`;
}
function ResumenRed({ red, N, labelDe, onSel }) {
  const fuertes = red.aristas.filter((e) => (e.tipo === 'tiempo' || (e.tipo === 'pais' && e.r != null)) && e.p != null && e.p <= 0.05).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 6);
  const brechas = red.aristas.filter((e) => e.tipo === 'brecha').sort((a, b) => Math.abs(b.brecha) - Math.abs(a.brecha)).slice(0, 4);
  return (
    <div className="im-res">
      <h3>Lo más fuerte</h3>
      {fuertes.length ? <ul>{fuertes.map((e, i) => <li key={i}><button className="link-btn" onClick={() => onSel(e)}>{N[e.a].label} · {N[e.a].lugar.nombre.split(',')[0]} → {labelDe(e.b).toLowerCase()} · {(N[e.b]?.lugar.nombre || 'Colombia').split(',')[0]}</button><b className={e.r < 0 ? 'neg' : 'pos'}>{r2(e.r)}</b></li>)}</ul>
        : <p className="small muted">Ninguna relación mes a mes con menos de 5 % de probabilidad de ser azar. Prueba variables marcadas «mes a mes» o agrega una variable global.</p>}
      {brechas.length > 0 && <><h3>Mayores brechas</h3><ul>{brechas.map((e, i) => <li key={i}><button className="link-btn" onClick={() => onSel(e)}>{N[e.a].label}: {N[e.a].lugar.nombre.split(',')[0]} y {N[e.b].lugar.nombre.split(',')[0]}</button><b>{Math.abs(e.brecha)} pts</b></li>)}</ul></>}
      <p className="small muted" style={{ margin: 0 }}>Toca un círculo o una línea para ver el detalle.</p>
    </div>
  );
}
function DetNodo({ n, red, N, labelDe }) {
  const [sug, setSug] = useState(null);
  const ar = red.aristas.filter((e) => e.a === n.id || e.b === n.id);
  const pedir = async () => { setSug({ cargando: true }); try { setSug(await api('/intel/sugerir', { method: 'POST', body: { a: { nivel: n.lugar.nivel, id: n.lugar.id }, x: n.k } })); } catch (e) { setSug({ error: e.message }); } };
  return (
    <div className="im-res">
      <h3>{n.label}<span className="muted"> · {n.lugar.nombre}</span></h3>
      {n.global ? <p className="small">Serie nacional mes a mes, de {red.meses.desde} a {red.meses.hasta}.</p> : (
        <>
          <p className="im-big">{num(n.v)} <small>{n.unidad}</small></p>
          <span className="im-bar" role="img" aria-label={`Percentil ${n.pct} del país`}><i className="med" /><i className="a" style={{ left: `${n.pct}%` }} /></span>
          <p className="small">Percentil {n.pct} · puesto {n.puesto} de {n.n} · mediana del país {num(n.mediana)}{n.razon ? ` (${fmt(n.razon, 2)} veces)` : ''}.{n.heredada ? ' Valor de su departamento.' : ''}</p>
        </>
      )}
      {ar.length > 0 && <><h3>Sus relaciones</h3><ul>{ar.slice(0, 8).map((e, i) => { const otro = e.a === n.id ? e.b : e.a; return <li key={i}><span>{labelDe(otro)} · {(N[otro]?.lugar.nombre || 'Colombia').split(',')[0]}</span><b className={e.r != null ? (e.r < 0 ? 'neg' : 'pos') : ''}>{e.r != null ? r2(e.r) : e.tipo === 'brecha' ? `${Math.abs(e.brecha)} pts` : `p${n.pct}`}</b></li>; })}</ul></>}
      {n.serie && !n.global && (sug ? (sug.cargando ? <Spinner /> : sug.error ? <div className="alert err small">{sug.error}</div> : (
        <div className="im-sug"><b className="small">Lo que más se mueve con esto en el país</b>
          {sug.top.length ? <ul>{sug.top.map((t) => <li key={t.nombre + t.y}><span>{t.ylabel} en {t.nombre}{t.lag ? `, ${t.lag} mes${t.lag > 1 ? 'es' : ''} después` : ''}</span><b className={t.r < 0 ? 'neg' : 'pos'}>{r2(t.r)}</b></li>)}</ul> : <p className="small muted">No apareció ninguna relación clara.</p>}
          <p className="small muted" style={{ margin: 0 }}>Se probaron {fmt(sug.probadas)} combinaciones; con tantas pruebas, alguna puede ser coincidencia.</p>
        </div>)) : <button className="btn sm" onClick={pedir}>¿Qué se mueve con esto en el país?</button>)}
    </div>
  );
}
function DetArista({ e, N, labelDe, pc }) {
  const [d, setD] = useState(null);
  const A = N[e.a], B = N[e.b];
  useEffect(() => {
    setD(null);
    if (e.r == null) return;
    const lugarB = B ? { nivel: B.lugar.nivel, id: B.lugar.id } : { nivel: 'pais', id: 'CO' };
    const y = B ? B.k : e.b.split('|')[2];
    api('/intel/conexion', { method: 'POST', body: { a: { nivel: A.lugar.nivel, id: A.lugar.id }, x: A.k, b: lugarB, y, pc } }).then(setD).catch(() => {});
  }, [e]);
  if (e.tipo === 'brecha') return (
    <div className="im-res"><h3>{A.label}</h3>
      <p>{A.lugar.nombre}: <b>{num(A.v)}</b> {A.unidad} (percentil {A.pct}). {B.lugar.nombre}: <b>{num(B.v)}</b> {B.unidad} (percentil {B.pct}).{e.razon ? ` El primero es ${fmt(e.razon, 2)} veces el segundo.` : ''}</p>
      <p className="small muted">Sin datos mes a mes para esta variable en ambos lugares, se compara la posición de cada uno en el país.</p></div>
  );
  if (e.tipo === 'pais' && e.r == null) return (
    <div className="im-res"><h3>{A.label} · {A.lugar.nombre}</h3>
      <p>Está en el percentil <b>{A.pct}</b>: {A.pct >= 50 ? 'por encima' : 'por debajo'} de la mitad de los {A.lugar.nivel === 'muni' ? 'municipios' : 'departamentos'}. Valor {num(A.v)} {A.unidad}, mediana {num(A.mediana)}.</p></div>
  );
  return <div className="im-res">{d ? <Detalle c={{ res: d }} /> : <Spinner />}</div>;
}

// Detalle de una relación mes a mes: series normalizadas, con B corrida el adelanto medido
function Detalle({ c }) {
  const r = c.res;
  if (r.tipo !== 'tiempo') return <p className="small">Una de las dos variables no tiene datos mes a mes en ese lugar.</p>;
  const W = 560, H = 160, m = { l: 8, r: 8, t: 12, b: 22 };
  const z = (a) => { const v = a.filter((x) => x != null); const mu = v.reduce((s, x) => s + x, 0) / (v.length || 1); const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / (v.length || 1)) || 1; return a.map((x) => (x == null ? null : (x - mu) / sd)); };
  const lag = r.lag || 0;
  const A = z(r.serieA), B = z([...r.serieB.slice(lag), ...Array(lag).fill(null)]), n = r.meses.length;
  const all = [...A, ...B].filter((x) => x != null), lo = Math.min(-1.5, ...all), hi = Math.max(1.5, ...all);
  const X = (i) => m.l + (i / (n - 1)) * (W - m.l - m.r), Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const linea = (s) => s.map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`)).reduce((acc, p) => { if (!p) { acc.push([]); return acc; } acc.at(-1).push(p); return acc; }, [[]]).filter((t) => t.length > 1).map((t) => `M${t.join('L')}`).join('');
  return (
    <div className="im-det">
      <p>{r.r == null ? 'No hay suficientes meses en común para medirlo.' : `Cuando ${r.x.label.toLowerCase()} de ${r.nombre.a} cambia de un mes a otro, ${r.y.label.toLowerCase()} de ${r.nombre.b} tiende a ${r.r > 0 ? 'moverse en el mismo sentido' : 'moverse en sentido contrario'}${r.lag ? ` ${r.lag} mes${r.lag > 1 ? 'es' : ''} después` : ' ese mismo mes'}. Correlación ${r2(r.r)}, ${r.fuerza}, con ${r.n} meses.`}</p>
      <figure className="im-serie">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Series de ${r.x.label} en ${r.nombre.a} y ${r.y.label} en ${r.nombre.b}, normalizadas`}>
          <line x1={m.l} x2={W - m.r} y1={Y(0)} y2={Y(0)} className="ax" />
          <path d={linea(A)} className="sa" /><path d={linea(B)} className="sb" />
          <text x={m.l} y={H - 4} className="lb">{r.meses[0]}</text><text x={W - m.r} y={H - 4} className="lb" textAnchor="end">{r.meses.at(-1)}</text>
        </svg>
        <figcaption className="small"><span><i className="sa" />{r.x.label} · {r.nombre.a}</span><span><i className="sb" />{r.y.label} · {r.nombre.b}{lag ? `, corrida ${lag} mes${lag > 1 ? 'es' : ''} atrás` : ''}</span></figcaption>
      </figure>
      <p className="small muted" style={{ margin: 0 }}>Se comparan los cambios de un mes a otro con un adelanto de hasta 3 meses. Que se muevan juntas no prueba que una cause la otra.</p>
    </div>
  );
}

// ---------- Reporte ----------
function Reporte({ r }) {
  const N = Object.fromEntries(r.nodos.map((n) => [n.id, n]));
  const lugaresTxt = [...new Set(r.nodos.filter((n) => !n.global).map((n) => n.lugar.nombre))];
  const fuertes = r.aristas.filter((e) => e.r != null && e.p != null).sort((a, b) => Math.abs(b.r) - Math.abs(a.r)).slice(0, 10);
  const porLugar = lugaresTxt.map((nom) => ({ nom, filas: r.nodos.filter((n) => n.lugar.nombre === nom && !n.global) }));
  const fecha = new Date(r.generado).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <article className="card im-rep" aria-labelledby="im-rep-t">
      <header className="im-rep-h">
        <div>
          <p className="tl-lema" style={{ margin: 0 }}>Radar Solar · Inteligencia profunda</p>
          <h2 id="im-rep-t">Reporte: {lugaresTxt.join(', ')}</h2>
          <p className="small muted" style={{ margin: 0 }}>{fecha} · {MODOS.find(([m]) => m === r.modo)?.[1]}{r.pc ? ' · por cada 10.000 habitantes' : ''} · series de {r.meses.desde} a {r.meses.hasta}</p>
        </div>
        <button className="btn sm no-print" onClick={() => { document.body.classList.add('imprime-rep'); window.print(); setTimeout(() => document.body.classList.remove('imprime-rep'), 300); }}><Icon name="pdf" size={15} />Guardar en PDF</button>
      </header>

      {r.lectura ? <section className="im-rep-ia"><Markdown text={r.lectura} /></section>
        : <p className="small muted">{r.quota && !r.quota.left ? 'Llegaste al límite diario de IA: este reporte trae solo los hallazgos estadísticos.' : 'Hallazgos calculados con los datos públicos de la plataforma.'}</p>}

      {r.hallazgos.length > 0 && (
        <section><h3>Hallazgos estadísticos</h3>
          <ul className="im-hall">{r.hallazgos.map((h, i) => <li key={i} className={h.tipo}>{h.texto}</li>)}</ul></section>
      )}

      {r.finanzas.some((f) => f.residencial || f.comercial) && (
        <section><h3>Referencia financiera por lugar</h3>
          <div className="tbl-wrap" tabIndex={0} role="region" aria-label="Referencia financiera por lugar"><table className="tbl">
            <thead><tr><th>Lugar</th><th className="num">Radiación</th><th className="num">kWh por kWp al año</th><th className="num">Tarifa residencial</th><th className="num">Tarifa comercial</th><th className="num">Retorno 6 kWp</th><th className="num">Retorno 100 kWp</th><th className="num">Ahorro anual 100 kWp</th></tr></thead>
            <tbody>{r.finanzas.map((f) => <tr key={f.lugar}><td>{f.lugar}</td><td className="num">{fmt(f.ghi, 2)}</td><td className="num">{fmt(f.yld)}</td><td className="num">{f.tarifa_res ? `$${fmt(f.tarifa_res)}` : '—'}</td><td className="num">{f.tarifa_com ? `$${fmt(f.tarifa_com)}` : '—'}</td><td className="num">{f.residencial ? `${fmt(f.residencial.anos, 1)} años` : '—'}</td><td className="num">{f.comercial ? `${fmt(f.comercial.anos, 1)} años` : '—'}</td><td className="num">{f.comercial ? `$${fmt(f.comercial.ahorro / 1e6, 0)} M` : '—'}</td></tr>)}</tbody>
          </table></div>
          <p className="small muted">Retorno simple con CAPEX supuesto de ${fmt(r.finanzas[0]?.capex_kwp)} por kWp, 78 % de desempeño y la tarifa vigente; sin financiación, impuestos, incentivos ni degradación. Radiación en kWh/m² al día; tarifas en $/kWh. Para departamentos, promedio ponderado por población.</p>
        </section>
      )}

      <section><h3>Cada lugar frente al país</h3>
        <div className="im-rep-lug">{porLugar.map(({ nom, filas }) => (
          <div key={nom}><h4>{nom}</h4><ul className="im-rep-pct">{filas.map((n) => <li key={n.id}><span>{n.label}</span><span className="im-bar" role="img" aria-label={`Percentil ${n.pct}`}><i className="med" /><i className="a" style={{ left: `${n.pct}%` }} /></span><span className="mono">{num(n.v)}</span></li>)}</ul></div>
        ))}</div>
      </section>

      {fuertes.length > 0 && (
        <section><h3>Relaciones mes a mes</h3>
          <div className="tbl-wrap" tabIndex={0} role="region" aria-label="Relaciones mes a mes"><table className="tbl">
            <thead><tr><th>Variable y lugar</th><th>Con</th><th className="num">Correlación</th><th className="num">Adelanto</th><th className="num">Meses</th><th className="num">Valor p</th></tr></thead>
            <tbody>{fuertes.map((e, i) => <tr key={i}><td>{N[e.a].label} · {N[e.a].lugar.nombre}</td><td>{(N[e.b]?.label || r.nodos.find((n) => n.k === e.b.split('|')[2])?.label || e.b.split('|')[2])} · {N[e.b]?.lugar.nombre || 'Colombia'}</td><td className={`num ${e.r < 0 ? 'neg' : 'pos'}`}>{r2(e.r)}</td><td className="num">{e.lag ? `${e.lag} m` : '—'}</td><td className="num">{e.n}</td><td className="num">{e.p < 0.001 ? '< 0,001' : fmt(e.p, 3)}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}

      {r.estructura.length > 0 && (
        <section><h3>Cómo se relacionan estas variables en todo el país</h3>
          <div className="tbl-wrap" tabIndex={0} role="region" aria-label="Relaciones entre variables en el país"><table className="tbl">
            <thead><tr><th>Variable</th><th>Variable</th><th>Entre</th><th className="num">Spearman</th><th className="num">Lugares</th></tr></thead>
            <tbody>{r.estructura.slice(0, 10).map((e, i) => <tr key={i}><td>{e.xl}</td><td>{e.yl}</td><td>{e.nivel === 'muni' ? 'municipios' : 'departamentos'}</td><td className={`num ${e.r < 0 ? 'neg' : 'pos'}`}>{r2(e.r)}</td><td className="num">{e.n}</td></tr>)}</tbody>
          </table></div>
        </section>
      )}
      <p className="small muted im-rep-nota">Estadística descriptiva con datos públicos: muestra asociaciones, no causas. Las correlaciones mes a mes comparan variaciones y prueban adelantos de hasta 3 meses. Para estructurar una inversión con estos lugares, <a href="#/talera">habla con Talera</a>.</p>
    </article>
  );
}
