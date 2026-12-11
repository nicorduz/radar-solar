import React, { useEffect, useMemo, useRef, useState } from 'react';
import maplibregl from '../maplibre.js';
import { MapboxOverlay } from '@deck.gl/mapbox';
import { ArcLayer, GeoJsonLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { api, fmt } from '../api.js';
import { useApp } from '../App.jsx';
import { readLocal, writeLocal } from '../local.js';
import { Spinner } from './ui.jsx';
import { Icon } from './Icon.jsx';

// Inteligencia sobre el mapa: una variable pintada por municipio o departamento, el perfil de un lugar frente
// al país y conexiones entre (lugar, variable) dibujadas como arcos: correlación en el tiempo cuando ambos
// tienen serie mensual, o comparación de posición cuando no.
const STYLE = 'https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json';
const PAIS = { nivel: 'pais', id: 'CO', nombre: 'Colombia (todo el país)', pos: [-79.4, 6.2] };
const RAMPA = [[38, 50, 112], [64, 110, 214], [150, 190, 255], [255, 190, 110], [255, 122, 0]];
const color = (pct) => {
  if (pct == null) return [60, 64, 90, 90];
  const t = Math.max(0, Math.min(1, pct / 100)) * (RAMPA.length - 1), i = Math.min(RAMPA.length - 2, Math.floor(t)), f = t - i;
  return [...RAMPA[i].map((c, j) => Math.round(c + (RAMPA[i + 1][j] - c) * f)), 200];
};
const ARC = { pos: [255, 140, 40], neg: [120, 200, 255], cmp: [190, 196, 220] };
const FUERZA = { fuerte: 'fuerte', moderada: 'moderada', 'débil': 'débil', 'muy débil': 'muy débil', 'sin evidencia': 'sin evidencia', 'sin datos': 'sin datos' };
const centro = (geom) => {
  const rings = geom.type === 'Polygon' ? [geom.coordinates[0]] : geom.coordinates.map((p) => p[0]);
  const big = rings.sort((a, b) => b.length - a.length)[0] || [];
  let x = 0, y = 0; for (const [a, b] of big) { x += a; y += b; }
  return big.length ? [x / big.length, y / big.length] : [-74, 4.6];
};

export default function IntelMapa({ vars }) {
  const { paid } = useApp();
  const g0 = readLocal('rs_intel_mapa', null);
  const [nivel, setNivel] = useState(g0?.nivel || 'dpto');
  const [k, setK] = useState(g0?.k || 'tarifa');
  const [pc, setPc] = useState(g0?.pc ?? false);
  const [geo, setGeo] = useState({});
  const [datos, setDatos] = useState(null);
  const [lugares, setLugares] = useState(g0?.lugares || []);
  const [foco, setFoco] = useState(null);
  const [perfiles, setPerfiles] = useState({});
  const [series, setSeries] = useState(null);
  const [conex, setConex] = useState(g0?.conex || []);
  const [selC, setSelC] = useState(null);
  const [sug, setSug] = useState(null);
  const [err, setErr] = useState(null);
  const [verTodo, setVerTodo] = useState(false);
  const [buscar, setBuscar] = useState('');
  const el = useRef(null), mapRef = useRef(null), ovRef = useRef(null);

  const cruzadas = useMemo(() => vars.vars.filter((v) => v.niveles.includes(nivel)), [vars, nivel]);
  const info = useMemo(() => Object.fromEntries(vars.vars.map((v) => [v.k, v])), [vars]);
  useEffect(() => { if (!info[k]?.niveles.includes(nivel)) setK('tarifa'); }, [nivel]);
  useEffect(() => { writeLocal('rs_intel_mapa', { nivel, k, pc, lugares, conex: conex.map(({ res, ...c }) => c) }); }, [nivel, k, pc, lugares, conex]);
  useEffect(() => { api('/intel/series').then(setSeries).catch(() => {}); }, []);
  useEffect(() => {
    const kind = nivel === 'muni' ? 'municipios' : 'dptos';
    if (geo[kind]) return;
    api(`/geo/${kind}`).then((g) => setGeo((x) => ({ ...x, [kind]: g }))).catch((e) => setErr(e.message));
  }, [nivel]);
  useEffect(() => {
    setDatos(null);
    api(`/intel/mapa?nivel=${nivel}&k=${encodeURIComponent(k)}&pc=${pc ? 1 : 0}`).then(setDatos).catch((e) => setErr(e.message));
  }, [nivel, k, pc]);

  // Geometrías con el valor de la variable y el centro de cada lugar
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
  const posDe = (L) => {
    if (L.nivel === 'pais') return PAIS.pos;
    if (L.pos) return L.pos;
    return [-74, 4.6];
  };

  const elegir = (p) => {
    if (!p?.id) return;
    const L = { nivel, id: p.id, nombre: p.nombre, pos: p.pos };
    setLugares((xs) => (xs.some((x) => x.nivel === L.nivel && x.id === L.id) ? xs : [...xs, L].slice(-4)));
    setFoco(L);
  };
  const quitarLugar = (L) => { setLugares((xs) => xs.filter((x) => !(x.nivel === L.nivel && x.id === L.id))); if (foco && foco.id === L.id) setFoco(null); };

  // Perfil de los lugares elegidos (hasta dos a la vez para comparar)
  const comparar = lugares.slice(-2);
  useEffect(() => {
    for (const L of comparar) {
      const key = `${L.nivel}|${L.id}|${pc}`;
      if (perfiles[key]) continue;
      api(`/intel/perfil?nivel=${L.nivel}&id=${encodeURIComponent(L.id)}&pc=${pc ? 1 : 0}`).then((r) => setPerfiles((x) => ({ ...x, [key]: r }))).catch(() => {});
    }
  }, [comparar.map((L) => L.id).join(), pc]);

  // Mapa base
  useEffect(() => {
    const map = new maplibregl.Map({ container: el.current, style: STYLE, center: [-74.3, 5.2], zoom: window.innerWidth < 860 ? 4.3 : 4.9, attributionControl: { compact: true }, maxBounds: [[-95, -12], [-55, 17]] });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
    const ov = new MapboxOverlay({ interleaved: false, layers: [] });
    map.addControl(ov);
    mapRef.current = map; ovRef.current = ov;
    return () => map.remove();
  }, []);

  // Capas: coropleta, lugares elegidos, nodo del país y arcos de las conexiones
  useEffect(() => {
    const ov = ovRef.current; if (!ov) return;
    const sel = new Set(lugares.filter((L) => L.nivel === nivel).map((L) => L.id));
    const nodos = [...lugares, ...(conex.some((c) => c.a.nivel === 'pais' || c.b.nivel === 'pais') ? [PAIS] : [])];
    const arcos = conex.filter((c) => c.res).map((c, i) => ({ ...c, i, src: posDe(c.a), dst: posDe(c.b) }));
    ov.setProps({
      layers: [
        capa && new GeoJsonLayer({ id: 'coropleta', data: capa, pickable: true, stroked: true, filled: true, getFillColor: (f) => color(f.properties.pct), getLineColor: (f) => (sel.has(f.properties.id) ? [255, 255, 255, 255] : [20, 18, 50, 160]), getLineWidth: (f) => (sel.has(f.properties.id) ? 2.5 : 0.6), lineWidthUnits: 'pixels', updateTriggers: { getLineColor: [...sel].join(), getLineWidth: [...sel].join() }, onClick: (i) => elegir(i.object?.properties) }),
        new ArcLayer({ id: 'arcos', data: arcos, pickable: true, getSourcePosition: (d) => d.src, getTargetPosition: (d) => d.dst, getSourceColor: (d) => [...(d.res.tipo === 'tiempo' ? (d.res.r >= 0 ? ARC.pos : ARC.neg) : ARC.cmp), 230], getTargetColor: (d) => [...(d.res.tipo === 'tiempo' ? (d.res.r >= 0 ? ARC.pos : ARC.neg) : ARC.cmp), 230], getWidth: (d) => (d.res.tipo === 'tiempo' && d.res.r != null ? 2 + Math.abs(d.res.r) * 9 : 2), getHeight: 0.45, widthUnits: 'pixels', onClick: (i) => setSelC(i.object?.i), updateTriggers: { getWidth: arcos.map((a) => a.res?.r).join() } }),
        new ScatterplotLayer({ id: 'nodos', data: nodos, getPosition: posDe, getRadius: 7, radiusUnits: 'pixels', getFillColor: (d) => (d.nivel === 'pais' ? [255, 122, 0] : [255, 255, 255]), stroked: true, getLineColor: [20, 18, 50], lineWidthUnits: 'pixels', getLineWidth: 2 }),
        new TextLayer({ id: 'nombres', data: nodos, getPosition: posDe, getText: (d) => (d.nivel === 'pais' ? 'Colombia' : d.nombre.split(',')[0]), getSize: 13, getColor: [255, 255, 255], getPixelOffset: [0, -16], fontFamily: 'Inter, system-ui, sans-serif', fontWeight: 600, outlineWidth: 3, outlineColor: [12, 10, 38, 255], fontSettings: { sdf: true }, characterSet: 'auto' }),
      ].filter(Boolean),
      getTooltip: ({ object, layer }) => {
        if (!object) return null;
        if (layer.id === 'coropleta') { const p = object.properties; return p.nombre ? { html: `<div class="maptip"><b>${p.nombre}</b><br/>${datos.label}: <b>${p.v == null ? 's/d' : fmt(p.v, p.v < 10 ? 2 : 0)}</b> ${datos.unidad || ''}<br/><span style="color:#B3BCDA">Percentil ${p.pct ?? '—'} del país · clic para elegir</span></div>`, style: { background: 'none', padding: 0 } } : null; }
        if (layer.id === 'arcos') return { html: `<div class="maptip">${resumen(object, info)}</div>`, style: { background: 'none', padding: 0 } };
        return null;
      },
    });
  }, [capa, lugares, conex, nivel, datos]);

  // ---------- Conexiones ----------
  const opcionesLugar = [PAIS, ...lugares];
  const llaveL = (L) => `${L.nivel}|${L.id}`;
  const [form, setForm] = useState({ a: '', x: 'viv12', b: 'pais|CO', y: 'imp_pan_usd' });
  useEffect(() => { if (!form.a && lugares[0]) setForm((f) => ({ ...f, a: llaveL(lugares[0]) })); }, [lugares.length]);
  const lugarDe = (key) => opcionesLugar.find((L) => llaveL(L) === key);
  const variablesPara = (L) => {
    if (!L) return [];
    const ser = (series?.series || []).filter((s) => (L.nivel === 'pais' ? true : !s.soloPais)).map((s) => ({ k: s.k, label: `${s.label} · mes a mes`, serie: true }));
    const cruz = L.nivel === 'pais' ? [] : vars.vars.filter((v) => v.niveles.includes(L.nivel)).map((v) => ({ k: v.k, label: v.label }));
    const vistos = new Set(ser.map((s) => s.k));
    return [...ser, ...cruz.filter((v) => !vistos.has(v.k))];
  };
  const calcular = async (c) => {
    const r = await api('/intel/conexion', { method: 'POST', body: { a: c.a, x: c.x, b: c.b, y: c.y, pc } });
    return { ...c, res: r };
  };
  const conectar = async () => {
    const A = lugarDe(form.a), B = lugarDe(form.b);
    if (!A || !B) return;
    setErr(null);
    try {
      const c = await calcular({ a: { nivel: A.nivel, id: A.id, nombre: A.nombre, pos: A.pos }, x: form.x, b: { nivel: B.nivel, id: B.id, nombre: B.nombre, pos: B.pos }, y: form.y });
      setConex((xs) => { const n = [...xs, c].slice(-(paid ? 12 : 3)); setSelC(n.length - 1); return n; });
    } catch (e) { setErr(e.message); }
  };
  // Las conexiones guardadas se recalculan al volver
  useEffect(() => { if (conex.some((c) => !c.res)) Promise.all(conex.map((c) => (c.res ? c : calcular(c).catch(() => null)))).then((xs) => setConex(xs.filter(Boolean))); }, []);
  const sugerir = async () => {
    const A = lugarDe(form.a);
    if (!A) return;
    setSug({ cargando: true });
    try { const r = await api('/intel/sugerir', { method: 'POST', body: { a: { nivel: A.nivel, id: A.id }, x: form.x } }); setSug({ ...r, A }); }
    catch (e) { setSug({ error: e.message }); }
  };
  const agregarSugerencia = async (t) => {
    const A = sug.A, B = t.b.nivel === 'pais' ? PAIS : { nivel: 'dpto', id: t.b.id, nombre: t.nombre, pos: centroDpto(geo.dptos, t.b.id, datos) };
    const c = await calcular({ a: { nivel: A.nivel, id: A.id, nombre: A.nombre, pos: A.pos }, x: sug.x, b: { nivel: B.nivel, id: B.id, nombre: B.nombre, pos: B.pos }, y: t.y });
    setConex((xs) => { const n = [...xs, c].slice(-(paid ? 12 : 3)); setSelC(n.length - 1); return n; });
  };

  const formA = lugarDe(form.a), formB = lugarDe(form.b);
  const xEsSerie = (series?.series || []).some((s) => s.k === form.x);
  const cSel = selC != null ? conex[selC] : null;

  // Perfil: filas de los lugares comparados
  const P = comparar.map((L) => perfiles[`${L.nivel}|${L.id}|${pc}`]).filter(Boolean);
  const filas = useMemo(() => {
    if (!P.length) return [];
    const base = P[0].filas.map((f) => ({ ...f, otro: P[1]?.filas.find((g) => g.k === f.k) }));
    return base.sort((a, b) => Math.abs((b.pct ?? 50) - 50) - Math.abs((a.pct ?? 50) - 50));
  }, [P.map((p) => p.id).join()]);

  const nombresBuscar = useMemo(() => (datos?.valores || []).map((x) => x.nombre), [datos]);
  const irA = () => {
    const d = datos?.valores.find((x) => x.nombre.toLowerCase() === buscar.toLowerCase());
    const f = capa?.features.find((ft) => ft.properties.id === d?.id);
    if (!f) return;
    elegir(f.properties); setBuscar('');
    mapRef.current?.flyTo({ center: f.properties.pos, zoom: nivel === 'muni' ? 7 : 5.6 });
  };

  return (
    <div className="im">
      <div className="intel-bar">
        <div className="seg" role="group" aria-label="Pintar por">
          <button className={nivel === 'dpto' ? 'on' : ''} onClick={() => setNivel('dpto')}>Departamentos</button>
          <button className={nivel === 'muni' ? 'on' : ''} onClick={() => setNivel('muni')}>Municipios</button>
        </div>
        <label className="row small" style={{ gap: 6 }}>Variable en el mapa
          <select className="select" value={k} onChange={(e) => setK(e.target.value)} style={{ maxWidth: 300 }}>
            {Object.entries(cruzadas.reduce((a, v) => { (a[v.grupo] ||= []).push(v); return a; }, {})).map(([g, xs]) => <optgroup key={g} label={g}>{xs.map((v) => <option key={v.k} value={v.k}>{v.label}</option>)}</optgroup>)}
          </select>
        </label>
        <label className="row small" style={{ gap: 6 }}><input type="checkbox" checked={pc} onChange={(e) => setPc(e.target.checked)} />Por cada 10.000 habitantes</label>
        <form className="row small" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); irA(); }}>
          <input className="input" list="im-lugares" value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder={nivel === 'muni' ? 'Buscar municipio' : 'Buscar departamento'} aria-label="Buscar lugar" style={{ width: 200 }} />
          <datalist id="im-lugares">{nombresBuscar.map((n) => <option key={n} value={n} />)}</datalist>
          <button className="btn sm">Elegir</button>
        </form>
      </div>
      {err && <div className="alert err small">{err}</div>}

      <div className="im-main">
        <div className="im-map-wrap">
          <div ref={el} className="im-map" role="region" aria-label={`Mapa de ${datos?.label || 'la variable'} por ${nivel === 'muni' ? 'municipio' : 'departamento'}`} />
          {!datos && <div className="im-cargando"><Spinner /></div>}
          {datos && (
            <div className="im-leyenda">
              <b>{datos.label}{datos.unidad ? ` (${datos.unidad})` : ''}</b>
              <div className="im-rampa" aria-hidden="true" />
              <div className="im-rampa-t"><span>Más bajo del país</span><span>Mediana {fmt(datos.mediana, datos.mediana < 10 ? 2 : 0)}</span><span>Más alto</span></div>
              {datos.heredada && nivel === 'muni' && <span className="small">Cada municipio muestra el valor de su departamento.</span>}
              {conex.length > 0 && <div className="im-arc-ley"><span><i style={{ background: 'rgb(255,140,40)' }} />Suben juntas</span><span><i style={{ background: 'rgb(120,200,255)' }} />Una sube, la otra baja</span><span><i style={{ background: 'rgb(190,196,220)' }} />Comparación</span></div>}
            </div>
          )}
        </div>

        <aside className="im-side" aria-label="Lugares elegidos">
          <h2 className="h3">Lugares</h2>
          {!lugares.length && <p className="small muted">Toca un {nivel === 'muni' ? 'municipio' : 'departamento'} en el mapa o búscalo arriba. Puedes elegir hasta cuatro y mezclar municipios y departamentos.</p>}
          <div className="im-chips">{lugares.map((L) => <span key={llaveL(L)} className={`chip on ${foco?.id === L.id ? 'foco' : ''}`}><button className="link-btn" onClick={() => setFoco(L)}>{L.nombre}</button><button className="link-btn" onClick={() => quitarLugar(L)} aria-label={`Quitar ${L.nombre}`}><Icon name="x" size={12} /></button></span>)}</div>

          {P.length > 0 && (
            <section className="im-perfil" aria-labelledby="im-perfil-t">
              <h3 id="im-perfil-t">Frente al resto del país</h3>
              <div className="im-pley small">{P.map((p, i) => <span key={p.id}><i className={i ? 'b' : 'a'} />{p.nombre}</span>)}<span><i className="med" />Mediana</span></div>
              <ul>
                {(verTodo ? filas : filas.slice(0, 10)).map((f) => (
                  <li key={f.k}>
                    <span className="im-pl">{f.label}</span>
                    <span className="im-bar" role="img" aria-label={`${P[0].nombre}: percentil ${f.pct}${f.otro ? `; ${P[1].nombre}: percentil ${f.otro.pct}` : ''}`}>
                      <i className="med" />
                      <i className="a" style={{ left: `${f.pct}%` }} />
                      {f.otro && <i className="b" style={{ left: `${f.otro.pct}%` }} />}
                    </span>
                    <span className="im-pv mono">{fmt(f.v, Math.abs(f.v) < 10 ? 2 : 0)}{f.otro ? ` · ${fmt(f.otro.v, Math.abs(f.otro.v) < 10 ? 2 : 0)}` : ''}</span>
                  </li>
                ))}
              </ul>
              {filas.length > 10 && <button className="link-btn small" onClick={() => setVerTodo(!verTodo)}>{verTodo ? 'Ver menos' : `Ver las ${filas.length} variables`}</button>}
              <p className="small muted" style={{ margin: 0 }}>Ordenadas de lo más distinto a lo más parecido al país. El punto marca el percentil: 0 es el más bajo y 100 el más alto.</p>
            </section>
          )}
        </aside>
      </div>

      <section className="card im-con" aria-labelledby="im-con-t">
        <h2 id="im-con-t" className="h3">Conectar lugares y variables</h2>
        <p className="small muted" style={{ margin: '0 0 10px' }}>Une una variable de un lugar con otra del mismo lugar, de otro o del país. Si ambas tienen datos mes a mes, se mide si se mueven juntas y si una se adelanta; si no, se compara dónde está cada una frente al país.</p>
        <div className="im-form">
          <label className="f">Lugar A<select className="select" value={form.a} onChange={(e) => setForm({ ...form, a: e.target.value })}><option value="">Elige un lugar</option>{opcionesLugar.map((L) => <option key={llaveL(L)} value={llaveL(L)}>{L.nombre}</option>)}</select></label>
          <label className="f">Variable de A<select className="select" value={form.x} onChange={(e) => setForm({ ...form, x: e.target.value })}>{variablesPara(formA).map((v) => <option key={v.k} value={v.k}>{v.label}</option>)}</select></label>
          <span className="im-flecha" aria-hidden="true">→</span>
          <label className="f">Lugar B<select className="select" value={form.b} onChange={(e) => setForm({ ...form, b: e.target.value })}>{opcionesLugar.map((L) => <option key={llaveL(L)} value={llaveL(L)}>{L.nombre}</option>)}</select></label>
          <label className="f">Variable de B<select className="select" value={form.y} onChange={(e) => setForm({ ...form, y: e.target.value })}>{variablesPara(formB).map((v) => <option key={v.k} value={v.k}>{v.label}</option>)}</select></label>
          <div className="row" style={{ gap: 8, alignSelf: 'end' }}>
            <button className="btn primary" onClick={conectar} disabled={!formA || !formB}>Conectar</button>
            {xEsSerie && <button className="btn" onClick={sugerir} disabled={!formA}>¿Qué se mueve con esto?</button>}
          </div>
        </div>

        {sug && (
          <div className="im-sug" aria-live="polite">
            {sug.cargando ? <Spinner /> : sug.error ? <div className="alert err small">{sug.error}</div> : (
              <>
                <b className="small">Lo que más se mueve con {(series?.series.find((s) => s.k === sug.x)?.label || info[sug.x]?.label || '').toLowerCase()} de {sug.A.nombre}</b>
                {sug.top.length ? <ul>{sug.top.map((t) => <li key={t.nombre + t.y}><span>{t.ylabel} en {t.nombre}{t.lag ? `, ${t.lag} mes${t.lag > 1 ? 'es' : ''} después` : ''}</span><b className={t.r < 0 ? 'neg' : 'pos'}>{t.r > 0 ? '+' : '−'}{fmt(Math.abs(t.r), 2)}</b><button className="btn xs" onClick={() => agregarSugerencia(t)}>Dibujar</button></li>)}</ul> : <p className="small muted">No apareció ninguna relación clara.</p>}
                <p className="small muted" style={{ margin: 0 }}>Se probaron {fmt(sug.probadas)} combinaciones de lugar y variable; solo se muestran las que tienen menos de 1 % de probabilidad de ser azar. Con tantas pruebas, alguna puede ser coincidencia: úsalas como pistas.{sug.locked ? ' Con el plan completo ves las ocho más fuertes.' : ''}</p>
              </>
            )}
          </div>
        )}

        {conex.length > 0 && (
          <div className="im-lista">
            <ul>{conex.map((c, i) => (
              <li key={i} className={selC === i ? 'on' : ''}>
                <button className="link-btn" onClick={() => setSelC(i)}>{c.a.nombre} · {etiqueta(c.res?.x, c.x, info)} <span aria-hidden="true">→</span> {c.b.nombre} · {etiqueta(c.res?.y, c.y, info)}</button>
                <span className={`im-r ${c.res?.tipo === 'tiempo' ? (c.res.r >= 0 ? 'pos' : 'neg') : ''}`}>{c.res?.tipo === 'tiempo' ? (c.res.r == null ? 'sin datos' : `${c.res.r > 0 ? '+' : '−'}${fmt(Math.abs(c.res.r), 2)}`) : 'comparación'}</span>
                <button className="link-btn" onClick={() => { setConex((xs) => xs.filter((_, j) => j !== i)); setSelC(null); }} aria-label="Quitar conexión"><Icon name="x" size={12} /></button>
              </li>))}</ul>
            {cSel?.res && <Detalle c={cSel} info={info} />}
          </div>
        )}
      </section>
    </div>
  );
}

const etiqueta = (o, k, info) => (o?.label || info[k]?.label || k).replace(' · mes a mes', '').toLowerCase();
function centroDpto(g, nombre, datos) {
  const d = datos?.valores?.find((x) => x.nombre === nombre);
  const f = g?.features?.find((ft) => ft.properties.d === d?.code);
  return f ? centro(f.geometry) : [-74, 4.6];
}
function resumen(c, info) {
  const r = c.res;
  if (r.tipo === 'tiempo') return r.r == null ? `${c.a.nombre} → ${c.b.nombre}: sin datos suficientes` : `<b>${c.a.nombre} → ${c.b.nombre}</b><br/>${etiqueta(r.x, c.x, info)} → ${etiqueta(r.y, c.y, info)}<br/>Correlación ${r.r > 0 ? '+' : '−'}${fmt(Math.abs(r.r), 2)} · ${FUERZA[r.fuerza]}${r.lag ? ` · ${r.lag} mes${r.lag > 1 ? 'es' : ''} de adelanto` : ''}`;
  return `<b>${c.a.nombre} y ${c.b.nombre}</b><br/>Comparación de posición frente al país`;
}

// Detalle de una conexión: series normalizadas o posición frente al país
function Detalle({ c, info }) {
  const r = c.res;
  if (r.tipo === 'posicion') {
    return (
      <div className="im-det">
        <p>{r.a && r.b
          ? r.x.k === r.y.k
            ? `${r.nombre.a} tiene ${fmt(r.a.v, Math.abs(r.a.v) < 10 ? 2 : 0)} ${r.a.unidad || ''} y ${r.nombre.b} ${fmt(r.b.v, Math.abs(r.b.v) < 10 ? 2 : 0)}${r.razon ? `: ${fmt(r.razon, 2)} veces` : ''}. En el país están en los percentiles ${r.a.pct} y ${r.b.pct}.`
            : `${r.nombre.a} está en el percentil ${r.a.pct} del país en ${r.x.label.toLowerCase()}; ${r.nombre.b}, en el percentil ${r.b.pct} en ${r.y.label.toLowerCase()}.`
          : 'Una de las dos variables no existe para ese lugar.'}</p>
        <p className="small muted">Estas variables no tienen datos mes a mes para ese par de lugares, así que no se puede medir si una influye en la otra. Para eso, usa variables marcadas «mes a mes».</p>
      </div>
    );
  }
  const W = 560, H = 160, m = { l: 8, r: 8, t: 12, b: 22 };
  const z = (a) => { const v = a.filter((x) => x != null); const mu = v.reduce((s, x) => s + x, 0) / (v.length || 1); const sd = Math.sqrt(v.reduce((s, x) => s + (x - mu) ** 2, 0) / (v.length || 1)) || 1; return a.map((x) => (x == null ? null : (x - mu) / sd)); };
  // B se corre hacia atrás el adelanto medido, para que los picos que se mueven juntos queden alineados
  const lag = r.lag || 0;
  const A = z(r.serieA), B = z([...r.serieB.slice(lag), ...Array(lag).fill(null)]), n = r.meses.length;
  const all = [...A, ...B].filter((x) => x != null), lo = Math.min(-1.5, ...all), hi = Math.max(1.5, ...all);
  const X = (i) => m.l + (i / (n - 1)) * (W - m.l - m.r), Y = (v) => m.t + (1 - (v - lo) / (hi - lo)) * (H - m.t - m.b);
  const linea = (s) => s.map((v, i) => (v == null ? null : `${X(i)},${Y(v)}`)).reduce((acc, p) => { if (!p) { acc.push([]); return acc; } acc.at(-1).push(p); return acc; }, [[]]).filter((t) => t.length > 1).map((t) => `M${t.join('L')}`).join('');
  return (
    <div className="im-det">
      <p>{r.r == null ? 'No hay suficientes meses en común para medirlo.' : `Cuando ${r.x.label.toLowerCase()} de ${r.nombre.a} cambia de un mes a otro, ${r.y.label.toLowerCase()} de ${r.nombre.b} tiende a ${r.r > 0 ? 'moverse en el mismo sentido' : 'moverse en sentido contrario'}${r.lag ? ` ${r.lag} mes${r.lag > 1 ? 'es' : ''} después` : ' ese mismo mes'}. Correlación ${r.r > 0 ? '+' : '−'}${fmt(Math.abs(r.r), 2)}, ${FUERZA[r.fuerza]}, con ${r.n} meses.`}</p>
      <figure className="im-serie">
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`Series de ${r.x.label} en ${r.nombre.a} y ${r.y.label} en ${r.nombre.b}, normalizadas`}>
          <line x1={m.l} x2={W - m.r} y1={Y(0)} y2={Y(0)} className="ax" />
          <path d={linea(A)} className="sa" />
          <path d={linea(B)} className="sb" />
          <text x={m.l} y={H - 4} className="lb">{r.meses[0]}</text>
          <text x={W - m.r} y={H - 4} className="lb" textAnchor="end">{r.meses.at(-1)}</text>
        </svg>
        <figcaption className="small"><span><i className="sa" />{r.x.label} · {r.nombre.a}</span><span><i className="sb" />{r.y.label} · {r.nombre.b}{lag ? `, corrida ${lag} mes${lag > 1 ? 'es' : ''} atrás` : ''}</span><span className="muted">Cada serie en desviaciones de su promedio, para verlas juntas.</span></figcaption>
      </figure>
      <p className="small muted" style={{ margin: 0 }}>Se comparan los cambios de un mes a otro y se prueba un adelanto de hasta 3 meses. Que se muevan juntas no prueba que una cause la otra.</p>
    </div>
  );
}
