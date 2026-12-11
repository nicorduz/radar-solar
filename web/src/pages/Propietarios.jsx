import React, { useEffect, useMemo, useState } from 'react';
import { api, fmt } from '../api.js';
import { useApp } from '../App.jsx';
import { readLocal, writeLocal } from '../local.js';
import { Icon } from '../components/Icon.jsx';
import { Spinner } from '../components/ui.jsx';
import Markdown from '../components/Markdown.jsx';
import { TALERA_MAIL } from '../components/Talera.jsx';
import { TIPOS, ACTIVOS, OBJETIVOS, OPCIONES, encajes, potencial } from '../components/monetizacion.js';

// Propietarios: el dueño de uno o varios inmuebles arma, paso a paso, su mapa de monetización.
// La plataforma muestra qué figuras encajan y el potencial físico; la estructura financiera la hace Talera.
const PASOS = ['Tu inmueble', 'Lo que tienes', 'Lo que buscas', 'Tu mapa', 'Con Talera'];
const VACIO = { tipo: null, activos: { inmuebles: 1 }, code: '', muniTxt: '', objetivos: [] };
const millones = (x) => (x == null ? '—' : x >= 1e9 ? `$${fmt(x / 1e9, 1)} mil millones` : `$${fmt(x / 1e6, x >= 1e7 ? 0 : 1)} millones`);

export default function Propietarios() {
  const { cfg, user } = useApp();
  const [st, setSt] = useState(() => ({ ...VACIO, ...readLocal('rs_propietario', {}) }));
  const [paso, setPaso] = useState(st.tipo ? Math.min(readLocal('rs_propietario_paso', 0), 4) : 0);
  const [munis, setMunis] = useState([]);
  const [sel, setSel] = useState(null);
  const [ruta, setRuta] = useState(null);
  useEffect(() => { writeLocal('rs_propietario', st); }, [st]);
  useEffect(() => { writeLocal('rs_propietario_paso', paso); window.scrollTo?.(0, 0); document.getElementById('main')?.scrollTo?.(0, 0); }, [paso]);
  useEffect(() => { api('/municipios/lista').then(setMunis).catch(() => {}); }, []);
  const muni = useMemo(() => { const m = munis.find((x) => x.code === st.code); return m ? { name: m.n, ghi: m.ghi, tarifa_com: m.tc } : null; }, [munis, st.code]);

  const T = TIPOS.find((x) => x.k === st.tipo);
  const set = (k, v) => setSt((s) => ({ ...s, [k]: v }));
  const setActivo = (k, v) => setSt((s) => ({ ...s, activos: { ...s.activos, [k]: v } }));
  const ops = useMemo(() => (st.tipo ? encajes(st.tipo, st.activos, st.objetivos) : []), [st]);
  const pot = useMemo(() => potencial(st.activos, muni), [st.activos, muni]);
  const ph = st.tipo === 'ph_res' || st.tipo === 'ph_com';
  useEffect(() => { if (paso === 3 && !sel && ops[0]) setSel(ops[0].k); }, [paso, ops]);

  const pedirRuta = async () => {
    setRuta({ cargando: true });
    try {
      const r = await api('/ai/propietario', { method: 'POST', body: { tipo: st.tipo, tipoLabel: T?.t, code: st.code, objetivos: st.objetivos.map((o) => OBJETIVOS.find((x) => x.k === o)?.t), opciones: ops.slice(0, 6).map((o) => ({ k: o.k, label: o.t, encaje: o.nivel })), ...st.activos } });
      setRuta({ texto: r.answer || null });
    } catch (e) { setRuta({ error: e.message }); }
  };
  useEffect(() => { if (paso === 4 && !ruta) pedirRuta(); }, [paso]);

  const elegirMuni = (txt) => {
    set('muniTxt', txt);
    const m = munis.find((x) => `${x.n}, ${x.d}`.toLowerCase() === txt.toLowerCase());
    set('code', m ? m.code : '');
  };
  const camposActivos = T ? [...new Set([...T.activos, ...(st.extra || [])])] : [];
  const otrosActivos = Object.keys(ACTIVOS).filter((a) => !camposActivos.includes(a));

  // Mensaje para Talera con el resumen
  const resumen = [
    `Hola, soy ${user?.name || user?.username || 'propietario'} y quiero que Talera estructure la monetización de mi inmueble.`,
    T && `Tipo: ${T.t}${+st.activos.inmuebles > 1 ? ` (${st.activos.inmuebles} inmuebles)` : ''}.`,
    st.muniTxt && `Ubicación: ${st.muniTxt}.`,
    +st.activos.techo_m2 > 0 && `Techo: ${fmt(st.activos.techo_m2)} m².`,
    +st.activos.terreno_ha > 0 && `Terreno: ${fmt(st.activos.terreno_ha, 1)} ha.`,
    st.objetivos.length && `Busco: ${st.objetivos.map((o) => OBJETIVOS.find((x) => x.k === o)?.t.toLowerCase()).join(', ')}.`,
    ops.length && `Opciones que me interesan: ${ops.slice(0, 4).map((o) => o.t.toLowerCase()).join(', ')}.`,
  ].filter(Boolean).join('\n');
  const wa = cfg.contact?.whatsapp ? `https://wa.me/${cfg.contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(resumen)}` : null;
  const mail = `mailto:${cfg.contact?.email || TALERA_MAIL}?subject=${encodeURIComponent('Estructuración de mi inmueble con Talera')}&body=${encodeURIComponent(resumen)}`;

  const puede = [true, !!st.tipo, true, true, true];
  return (
    <div className="page pr-page">
      <header className="pr-hero">
        <div>
          <p className="tl-lema">Talera · Agencia de inteligencia para Energy as a Service</p>
          <h1>Tu techo, tu terreno y tu consumo pueden producir caja</h1>
          <p className="pr-sub">Un tercero pone la inversión, Talera estructura el negocio y busca el capital, y tú recibes ahorro, un ingreso fijo o certificados sin poner CAPEX. En cinco pasos ves qué figuras encajan con tu inmueble.</p>
        </div>
        <ol className="pr-pasos" aria-label="Pasos">
          {PASOS.map((p, i) => (
            <li key={p} className={i === paso ? 'on' : i < paso ? 'hecho' : ''}>
              <button onClick={() => (i <= paso || (i === paso + 1 && puede[i])) && setPaso(i)} disabled={i > paso + 1 || (i > 0 && !st.tipo)} aria-current={i === paso ? 'step' : undefined}><i>{i + 1}</i><span>{p}</span></button>
            </li>
          ))}
        </ol>
      </header>

      {paso === 0 && (
        <section aria-labelledby="pr-t0">
          <h2 id="pr-t0" className="pr-h">¿De qué eres propietario?</h2>
          <div className="pr-tipos">
            {TIPOS.map((t) => (
              <button key={t.k} className={`pr-tipo ${st.tipo === t.k ? 'on' : ''}`} aria-pressed={st.tipo === t.k} onClick={() => { setSt((s) => ({ ...s, tipo: t.k })); setSel(null); setRuta(null); }}>
                <Icon name={t.icon} size={22} /><b>{t.t}</b><span>{t.d}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {paso === 1 && T && (
        <section aria-labelledby="pr-t1" className="pr-sec">
          <h2 id="pr-t1" className="pr-h">¿Qué tienes que hoy no está produciendo?</h2>
          <div className="pr-activos">
            {camposActivos.map((a) => {
              const A = ACTIVOS[a];
              if (a === 'flexibles') return <label key={a} className="pr-act check"><input type="checkbox" checked={!!st.activos.flexibles} onChange={(e) => setActivo('flexibles', e.target.checked)} /><span><b>{A.t}</b><small>{A.ayuda}</small></span></label>;
              return (
                <label key={a} className="pr-act"><b>{A.t}</b><small>{A.ayuda}</small>
                  <span className="pr-in"><input className="input" type="number" min="0" inputMode="numeric" value={st.activos[A.campo] ?? ''} onChange={(e) => setActivo(A.campo, e.target.value)} /><em>{A.unidad}</em></span>
                </label>
              );
            })}
          </div>
          {otrosActivos.length > 0 && <div className="row small" style={{ gap: 6 }}><span className="muted">Agregar:</span>{otrosActivos.map((a) => <button key={a} className="chip" onClick={() => set('extra', [...(st.extra || []), a])}>{ACTIVOS[a].t}</button>)}</div>}
          <label className="f pr-muni">¿Dónde está? (municipio)
            <input className="input" list="pr-munis" value={st.muniTxt} onChange={(e) => elegirMuni(e.target.value)} placeholder="Escribe el municipio" />
            <datalist id="pr-munis">{munis.map((m) => <option key={m.code} value={`${m.n}, ${m.d}`} />)}</datalist>
          </label>
          {muni && <p className="small muted" style={{ margin: 0 }}>{muni.name}: radiación {fmt(muni.ghi, 1)} kWh/m² al día{muni.tarifa_com ? `, tarifa comercial ${fmt(muni.tarifa_com)} $/kWh` : ''}.</p>}
          {ph && <div className="alert small">En propiedad horizontal, usar la cubierta u otros bienes comunes lo decide la asamblea según la Ley 675 de 2001 y el reglamento. El Ministerio de Vivienda considera viable instalar paneles en bienes comunes cuando se armoniza con esas reglas. Talera prepara la propuesta para la asamblea.</div>}
        </section>
      )}

      {paso === 2 && (
        <section aria-labelledby="pr-t2" className="pr-sec">
          <h2 id="pr-t2" className="pr-h">¿Qué quieres lograr?</h2>
          <p className="small muted" style={{ margin: 0 }}>Elige todo lo que aplique. Cambia qué figuras te convienen más.</p>
          <div className="pr-obj" role="group" aria-label="Objetivos">
            {OBJETIVOS.map((o) => {
              const on = st.objetivos.includes(o.k);
              return <button key={o.k} className={`pr-o ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('objetivos', on ? st.objetivos.filter((x) => x !== o.k) : [...st.objetivos, o.k])}><Icon name={on ? 'check' : 'plus'} size={15} />{o.t}</button>;
            })}
          </div>
        </section>
      )}

      {paso === 3 && T && (
        <section aria-labelledby="pr-t3" className="pr-sec">
          <h2 id="pr-t3" className="pr-h">Tu mapa de monetización</h2>
          <p className="small muted" style={{ margin: 0 }}>Cada línea es una forma de convertir tu activo en dinero. Más gruesa, mejor encaja con lo que tienes y lo que buscas. Toca una para ver cómo funciona.</p>
          <div className="pr-mapa">
            <Radial T={T} ops={ops.slice(0, 8)} sel={sel} setSel={setSel} />
            <aside className="pr-det" aria-live="polite">
              {sel && OPCIONES[sel] ? <DetalleOpcion o={ops.find((x) => x.k === sel)} k={sel} /> : <p className="small muted">Toca una opción del mapa.</p>}
            </aside>
          </div>
          <div className="pr-pot">
            <div className="pr-pot-h"><h3>Lo que ya sabemos de tu activo</h3><span className="small muted">Estimación gruesa con la radiación de {muni ? muni.name : 'un municipio promedio'}</span></div>
            <dl>
              {pot.kwp > 0 && <div><dt>Planta que cabe</dt><dd>{fmt(pot.kwp * 0.85)} a {fmt(pot.kwp * 1.1)} kWp</dd></div>}
              {pot.kwp > 0 && <div><dt>Energía al mes</dt><dd>{fmt(pot.kwhMes * 0.85)} a {fmt(pot.kwhMes * 1.1)} kWh</dd></div>}
              {pot.valorMes && <div><dt>Valor de esa energía a tarifa comercial</dt><dd>{millones(pot.valorMes * 0.85)} a {millones(pot.valorMes * 1.1)} al mes</dd></div>}
              {pot.cubreFactura != null && <div><dt>Parte de tu factura que podría cubrir</dt><dd>hasta {fmt(pot.cubreFactura * 100)} %</dd></div>}
              {pot.mwhAno > 0 && <div><dt>Certificados I-REC posibles</dt><dd>≈ {fmt(pot.mwhAno)} al año</dd></div>}
              {!pot.kwp && <div><dt>Potencial</dt><dd>Agrega el área del techo, el terreno o los parqueaderos en el paso 2.</dd></div>}
            </dl>
            <div className="pr-lock" aria-label="Lo que calcula Talera">
              <Icon name="lock" size={16} />
              <div><b>Lo que calcula Talera con tus datos</b><span>Fee, canon y traslado del ahorro · flujo de caja y TIR · deuda y estructura del vehículo · contratos y garantías · capital disponible</span></div>
            </div>
            <p className="small muted" style={{ margin: 0 }}>Supuestos: ≈ 9 m² de cubierta por kWp sobre el 75 % del techo, ≈ 1 MW cada 2 hectáreas y 78 % de desempeño del sistema. El valor de la energía no es lo que recibes: depende de la figura y la estructura.</p>
          </div>
        </section>
      )}

      {paso === 4 && T && (
        <section aria-labelledby="pr-t4" className="pr-sec">
          <h2 id="pr-t4" className="pr-h">Así lo estructuraría Talera</h2>
          <div className="pr-ruta card">
            <div className="pr-ruta-h"><Icon name="spark" size={18} /><b>Ruta propuesta para {T.t.toLowerCase()}{st.muniTxt ? ` en ${st.muniTxt.split(',')[0]}` : ''}</b></div>
            {ruta?.cargando ? <Spinner /> : ruta?.error ? <div className="alert err small">{ruta.error}</div> : ruta?.texto ? <Markdown text={ruta.texto} /> : <RutaBase ops={ops} ph={ph} />}
            {ruta && !ruta.cargando && <button className="link-btn small" onClick={pedirRuta}>Generar otra versión</button>}
          </div>
          <div className="pr-capital">
            <div><Icon name="building" size={20} /><b>Tú pones el activo</b><span>El techo, el terreno, el consumo o la flexibilidad de tus equipos.</span></div>
            <div><Icon name="users" size={20} /><b>Un tercero pone la inversión</b><span>Fondos, bancos e inversionistas de infraestructura financian la planta o las baterías.</span></div>
            <div><Icon name="chart" size={20} /><b>Talera estructura y levanta el capital</b><span>Modelo financiero, vehículo del proyecto, contratos, due diligence y búsqueda de inversionistas.</span></div>
          </div>
          <p className="pr-rd">Incluso sin paneles, tu inmueble puede ganar con <b>respuesta a la demanda</b>: el mercado paga por bajar el consumo en las horas caras, y con un uso inteligente de la energía eso se logra sin inversión. Talera modela tu carga y estructura tu participación.</p>
          <div className="pr-cta">
            {wa && <a className="btn primary lg" href={wa} target="_blank" rel="noreferrer">Que Talera lo estructure</a>}
            <a className={`btn lg ${wa ? '' : 'primary'}`} href={mail}>{wa ? 'Enviar por correo' : 'Que Talera lo estructure'}</a>
            <a className="btn lg ghost" href="#/talera">Conocer al equipo</a>
          </div>
          <p className="small muted" style={{ margin: 0 }}>El mensaje se abre con el resumen de lo que elegiste; tú decides si lo envías. Este ejercicio no es una oferta ni asesoría legal o financiera.</p>
        </section>
      )}

      <div className="pr-nav">
        {paso > 0 && <button className="btn" onClick={() => setPaso(paso - 1)}>Atrás</button>}
        {paso < 4 && <button className="btn primary" disabled={!st.tipo} onClick={() => setPaso(paso + 1)}>{paso === 3 ? 'Ver cómo lo estructura Talera' : 'Siguiente'}</button>}
        {paso === 4 && <button className="btn ghost" onClick={() => { setSt(VACIO); setPaso(0); setSel(null); setRuta(null); }}>Empezar con otro inmueble</button>}
      </div>
    </div>
  );
}

// Mapa radial: el inmueble al centro y cada forma de monetizarlo alrededor, unida por una curva
function Radial({ T, ops, sel, setSel }) {
  const W = 760, H = 500, cx = W / 2, cy = H / 2, R = 190;
  const n = Math.max(ops.length, 1);
  const pos = ops.map((o, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { o, x: cx + Math.cos(a) * R * 1.32, y: cy + Math.sin(a) * R }; });
  const grosor = (o) => (o.nivel === 'Encaja muy bien' ? 5 : o.nivel === 'Encaja bien' ? 3 : 1.6);
  return (
    <svg className="pr-radial" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Mapa de monetización">
      <defs>
        <radialGradient id="pr-centro"><stop offset="0" stopColor="#FF7A00" stopOpacity="0.35" /><stop offset="1" stopColor="#FF7A00" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={cx} cy={cy} r="120" fill="url(#pr-centro)" />
      {pos.map(({ o, x, y }) => {
        const mx = (cx + x) / 2 + (y - cy) * 0.18, my = (cy + y) / 2 - (x - cx) * 0.18;
        return <path key={`l-${o.k}`} d={`M${cx},${cy} Q${mx},${my} ${x},${y}`} className={`pr-l ${sel === o.k ? 'on' : ''} ${o.falta.length ? 'falta' : ''}`} strokeWidth={grosor(o)} />;
      })}
      <g className="pr-c">
        <circle cx={cx} cy={cy} r="58" />
        <text x={cx} y={cy - 4} textAnchor="middle" className="pr-ct">Tu inmueble</text>
        <text x={cx} y={cy + 16} textAnchor="middle" className="pr-cs">{T.c}</text>
      </g>
      {pos.map(({ o, x, y }) => {
        const w = 168, h = 50;
        return (
          <g key={o.k} className={`pr-n ${sel === o.k ? 'on' : ''}`} transform={`translate(${x - w / 2},${y - h / 2})`} role="button" tabIndex={0} aria-pressed={sel === o.k} aria-label={`${o.t}: ${o.nivel}`}
            onClick={() => setSel(o.k)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSel(o.k); } }}>
            <rect width={w} height={h} rx="12" />
            <text x={w / 2} y="21" textAnchor="middle" className="pr-nt">{o.nodo || o.t}</text>
            <text x={w / 2} y="38" textAnchor="middle" className={`pr-nn n${o.nivel === 'Encaja muy bien' ? 3 : o.nivel === 'Encaja bien' ? 2 : 1}`}>{o.nivel}</text>
          </g>
        );
      })}
    </svg>
  );
}

function DetalleOpcion({ o, k }) {
  const O = o || OPCIONES[k];
  return (
    <div className="pr-op">
      <span className={`pr-badge n${O.nivel === 'Encaja muy bien' ? 3 : O.nivel === 'Encaja bien' ? 2 : 1}`}>{O.nivel}</span>
      <h3>{O.t}</h3>
      <p>{O.que}</p>
      <h4>Qué recibes</h4>
      <ul>{O.recibes.map((r) => <li key={r}>{r}</li>)}</ul>
      <dl>
        <div><dt>Tu inversión</dt><dd>{k === 'equity' ? 'La parte del capital que decidas' : 'Ninguna: la pone un tercero'}</dd></div>
        <div><dt>Qué se firma</dt><dd>{O.firmas}</dd></div>
        <div><dt>Norma</dt><dd>{O.norma}</dd></div>
      </dl>
      {O.falta?.length > 0 && <p className="small muted">Para esta opción falta: {O.falta.join(', ')}.</p>}
    </div>
  );
}

// Ruta sin IA: los pasos de Talera con las figuras que mejor encajan
function RutaBase({ ops, ph }) {
  const top = ops.slice(0, 3).map((o) => o.t.toLowerCase());
  return (
    <ol className="pr-rb">
      <li><b>Diagnóstico.</b> Revisamos facturas, planos de cubierta o del terreno y la red cercana para confirmar qué cabe y qué se puede conectar.</li>
      <li><b>Figura.</b> Comparamos {top.join(', ') || 'las figuras posibles'} con tus números y elegimos la que más deja para ti.{ph ? ' Preparamos la propuesta para la asamblea.' : ''}</li>
      <li><b>Vehículo y contratos.</b> Armamos el vehículo del proyecto y los contratos: cubierta o terreno, servicio de energía y lo que aplique.</li>
      <li><b>Capital.</b> Modelamos el flujo de caja y buscamos inversionistas y deuda para que tú no pongas la inversión.</li>
      <li><b>Operación.</b> Acompañamos la conexión, la medición, los certificados y, si aplica, la respuesta a la demanda.</li>
    </ol>
  );
}
