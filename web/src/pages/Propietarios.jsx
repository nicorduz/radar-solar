import React, { useEffect, useMemo, useState } from 'react';
import { api, fmt } from '../api.js';
import { useApp } from '../App.jsx';
import { readLocal, writeLocal } from '../local.js';
import { Icon } from '../components/Icon.jsx';
import Flujos from '../components/Flujos.jsx';
import { SKETCH, ESTRUCTURAS } from '../components/estructuras.js';
import { TALERA_MAIL, LEMA, Cifras, Servicios } from '../components/Talera.jsx';
import { TIPOS, ACTIVOS, OBJETIVOS, OPCIONES, encajes, potencial } from '../components/monetizacion.js';

// Estructuración de proyectos: Talera trata la energía distribuida como un activo con flujo de caja.
// Arriba, la idea y las estructuras con sus flujos de energía y dinero; abajo, un diagnóstico del activo
// del usuario que llega hasta la estructura sugerida, sin cifras finales: esas las calcula Talera.
const PASOS = ['Tipo de activo', 'Lo que tienes', 'Objetivo', 'Figuras posibles', 'Estructura sugerida'];
const VACIO = { tipo: null, activos: { inmuebles: 1 }, code: '', muniTxt: '', objetivos: [] };
const millones = (x) => (x == null ? '—' : x >= 1e9 ? `$${fmt(x / 1e9, 1)} mil millones` : `$${fmt(x / 1e6, x >= 1e7 ? 0 : 1)} millones`);
const VER = [['todo', 'Todo'], ['E', 'Energía'], ['M', 'Dinero']];

export default function Propietarios() {
  const { cfg, user } = useApp();
  const [st, setSt] = useState(() => ({ ...VACIO, ...readLocal('rs_propietario', {}) }));
  const [paso, setPaso] = useState(st.tipo ? Math.min(readLocal('rs_propietario_paso', 0), 4) : 0);
  const [munis, setMunis] = useState([]);
  const [sel, setSel] = useState(null);
  const [est, setEst] = useState(ESTRUCTURAS[0].k);
  const [ver, setVer] = useState('todo');
  useEffect(() => { writeLocal('rs_propietario', st); }, [st]);
  useEffect(() => { writeLocal('rs_propietario_paso', paso); }, [paso]);
  useEffect(() => { api('/municipios/lista').then(setMunis).catch(() => {}); }, []);
  const muni = useMemo(() => { const m = munis.find((x) => x.code === st.code); return m ? { name: m.n, ghi: m.ghi, tarifa_com: m.tc } : null; }, [munis, st.code]);

  const T = TIPOS.find((x) => x.k === st.tipo);
  const set = (k, v) => setSt((s) => ({ ...s, [k]: v }));
  const setActivo = (k, v) => setSt((s) => ({ ...s, activos: { ...s.activos, [k]: v } }));
  const ops = useMemo(() => (st.tipo ? encajes(st.tipo, st.activos, st.objetivos) : []), [st]);
  const pot = useMemo(() => potencial(st.activos, muni), [st.activos, muni]);
  const ph = st.tipo === 'ph_res' || st.tipo === 'ph_com';
  useEffect(() => { if (paso === 3 && !sel && ops[0]) setSel(ops[0].k); }, [paso, ops]);
  const irPaso = (i) => { setPaso(i); document.getElementById('pr-diag')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); };

  const elegirMuni = (txt) => {
    set('muniTxt', txt);
    const m = munis.find((x) => `${x.n}, ${x.d}`.toLowerCase() === txt.toLowerCase());
    set('code', m ? m.code : '');
  };
  const camposActivos = T ? [...new Set([...T.activos, ...(st.extra || [])])] : [];
  const otrosActivos = Object.keys(ACTIVOS).filter((a) => !camposActivos.includes(a));

  const resumen = [
    `Hola, soy ${user?.name || user?.username || 'propietario'} y quiero que Talera estructure un proyecto de energía.`,
    T && `Activo: ${T.t}${+st.activos.inmuebles > 1 ? ` (${st.activos.inmuebles} inmuebles)` : ''}.`,
    st.muniTxt && `Ubicación: ${st.muniTxt}.`,
    +st.activos.techo_m2 > 0 && `Techo: ${fmt(st.activos.techo_m2)} m².`,
    +st.activos.terreno_ha > 0 && `Terreno: ${fmt(st.activos.terreno_ha, 1)} ha.`,
    st.objetivos.length && `Objetivo: ${st.objetivos.map((o) => OBJETIVOS.find((x) => x.k === o)?.t.toLowerCase()).join(', ')}.`,
    ops.length && `Figuras que me interesan: ${ops.slice(0, 4).map((o) => o.t.toLowerCase()).join(', ')}.`,
  ].filter(Boolean).join('\n');
  const wa = cfg.contact?.whatsapp ? `https://wa.me/${cfg.contact.whatsapp.replace(/\D/g, '')}?text=${encodeURIComponent(resumen)}` : null;
  const mail = `mailto:${cfg.contact?.email || TALERA_MAIL}?subject=${encodeURIComponent('Estructuración de un proyecto con Talera')}&body=${encodeURIComponent(resumen)}`;
  const E = ESTRUCTURAS.find((x) => x.k === est);

  return (
    <div className="page pr-page">
      <header className="pr-hero">
        <div className="pr-hero-t">
          <p className="tl-lema">Talera · {LEMA}</p>
          <h1>Estructuración de proyectos</h1>
          <p className="pr-sub">Techos, terrenos, baterías y consumos flexibles ya se pueden medir hora a hora y contratar. Talera los trata como un activo con flujo de caja: arma el contrato, el vehículo y el capital para que el dueño gane sin poner CAPEX y un tercero invierta con retorno.</p>
        </div>
        <Cifras />
      </header>

      <section className="pr-sketch" aria-labelledby="pr-sk-t">
        <div className="pr-sk-txt">
          <h2 id="pr-sk-t" className="pr-h">La energía como activo y como flujo</h2>
          <p>Con medidores inteligentes y equipos conectados, cada kWh que se produce, se guarda o se deja de consumir tiene un dato y un precio. Eso permite firmar contratos sobre él y financiarlo como cualquier otro activo.</p>
          <p>El capital que hoy está quieto en un techo sin uso, en una batería de respaldo o en un aire acondicionado que se puede apagar media hora se vuelve un flujo: ahorro para quien consume, canon para quien pone el espacio, ingreso para quien mueve su consumo y retorno para quien invierte.</p>
          <ul className="pr-ley"><li><i className="E" />Energía</li><li><i className="M" />Dinero, con el orden de los pagos</li><li><i className="D" />Datos y contratos</li></ul>
        </div>
        <div className="pr-sk-fig"><Flujos {...SKETCH} oscuro titulo="Activos de energía, Talera al centro, y flujos de capital, energía, datos y pagos hacia inversionistas, mercado y dueños" /></div>
      </section>

      <section className="pr-est" aria-labelledby="pr-est-t">
        <div className="pr-est-h">
          <div>
            <h2 id="pr-est-t" className="pr-h">Estructuras que Talera arma</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Esquemas generales. Las cifras de cada caso salen del modelo financiero que Talera construye con los datos del cliente.</p>
          </div>
          <div className="seg" role="group" aria-label="Mostrar flujos">{VER.map(([k, t]) => <button key={k} className={ver === k ? 'on' : ''} aria-pressed={ver === k} onClick={() => setVer(k)}>{t}</button>)}</div>
        </div>
        <div className="pr-tabs" role="tablist" aria-label="Estructuras">
          {ESTRUCTURAS.map((x) => <button key={x.k} role="tab" aria-selected={est === x.k} className={est === x.k ? 'on' : ''} onClick={() => setEst(x.k)}>{x.corto}</button>)}
        </div>
        <div className="pr-est-c" role="tabpanel" aria-label={E.t}>
          <div className="pr-est-fig">
            <Flujos actores={E.actores} flujos={E.flujos} ver={ver} titulo={`Flujos de energía y dinero: ${E.t}`} />
            <ul className="pr-ley"><li><i className="E" />Energía</li><li><i className="E2" />Energía de la red</li><li><i className="M" />Dinero (al mes)</li><li><i className="D" />Datos y contratos</li></ul>
          </div>
          <div className="pr-est-d">
            <h3>{E.t}</h3>
            <p>{E.que}</p>
            <dl>
              <div><dt>Quién pone el capital</dt><dd>{E.capital}</dd></div>
              {E.reciben.map(([q, r]) => <div key={q}><dt>{q}</dt><dd>{r}</dd></div>)}
              <div><dt>Marco</dt><dd>{E.norma}</dd></div>
            </dl>
            <div className="pr-tal"><b>Lo que estructura Talera</b><ul>{E.talera.map((x) => <li key={x}>{x}</li>)}</ul></div>
          </div>
        </div>
      </section>

      <section id="pr-diag" className="pr-diag" aria-labelledby="pr-diag-t">
        <div className="pr-diag-h">
          <div>
            <h2 id="pr-diag-t" className="pr-h">Diagnóstico de tu activo</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Cinco pasos para ver qué figuras aplican a tu caso y el potencial físico del activo.</p>
          </div>
          <ol className="pr-pasos" aria-label="Pasos">
            {PASOS.map((p, i) => (
              <li key={p} className={i === paso ? 'on' : i < paso ? 'hecho' : ''}>
                <button onClick={() => setPaso(i)} disabled={i > 0 && !st.tipo} aria-current={i === paso ? 'step' : undefined}><i>{i + 1}</i><span>{p}</span></button>
              </li>
            ))}
          </ol>
        </div>

        {paso === 0 && (
          <div className="pr-sec">
            <h3 className="pr-h3">¿Qué tipo de activo o propietario eres?</h3>
            <div className="pr-tipos">
              {TIPOS.map((t) => (
                <button key={t.k} className={`pr-tipo ${st.tipo === t.k ? 'on' : ''}`} aria-pressed={st.tipo === t.k} onClick={() => { setSt((s) => ({ ...s, tipo: t.k })); setSel(null); }}>
                  <Icon name={t.icon} size={20} /><b>{t.t}</b><span>{t.d}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {paso === 1 && T && (
          <div className="pr-sec">
            <h3 className="pr-h3">¿Qué tienes que hoy no está produciendo?</h3>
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
            <label className="f pr-muni">Municipio
              <input className="input" list="pr-munis" value={st.muniTxt} onChange={(e) => elegirMuni(e.target.value)} placeholder="Escribe el municipio" />
              <datalist id="pr-munis">{munis.map((m) => <option key={m.code} value={`${m.n}, ${m.d}`} />)}</datalist>
            </label>
            {muni && <p className="small muted" style={{ margin: 0 }}>{muni.name}: radiación {fmt(muni.ghi, 1)} kWh/m² al día{muni.tarifa_com ? `, tarifa comercial ${fmt(muni.tarifa_com)} $/kWh` : ''}.</p>}
            {ph && <div className="alert small">En propiedad horizontal, usar la cubierta u otros bienes comunes lo decide la asamblea según la Ley 675 de 2001 y el reglamento. Talera prepara la propuesta para la asamblea.</div>}
          </div>
        )}

        {paso === 2 && (
          <div className="pr-sec">
            <h3 className="pr-h3">¿Qué buscas?</h3>
            <div className="pr-obj" role="group" aria-label="Objetivos">
              {OBJETIVOS.map((o) => {
                const on = st.objetivos.includes(o.k);
                return <button key={o.k} className={`pr-o ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => set('objetivos', on ? st.objetivos.filter((x) => x !== o.k) : [...st.objetivos, o.k])}><Icon name={on ? 'check' : 'plus'} size={15} />{o.t}</button>;
              })}
            </div>
          </div>
        )}

        {paso === 3 && T && (
          <div className="pr-sec">
            <h3 className="pr-h3">Figuras que aplican a tu activo</h3>
            <p className="small muted" style={{ margin: 0 }}>Más gruesa la línea, mejor encaja con lo que tienes y lo que buscas. Toca una figura para ver cómo funciona.</p>
            <div className="pr-mapa">
              <Radial T={T} ops={ops.slice(0, 8)} sel={sel} setSel={setSel} />
              <aside className="pr-det" aria-live="polite">{sel && OPCIONES[sel] ? <DetalleOpcion o={ops.find((x) => x.k === sel)} k={sel} /> : <p className="small muted">Toca una figura.</p>}</aside>
            </div>
            <div className="pr-pot">
              <div className="pr-pot-h"><h4>Potencial físico del activo</h4><span className="small muted">Estimación gruesa con la radiación de {muni ? muni.name : 'un municipio promedio'}</span></div>
              <dl>
                {pot.kwp > 0 && <div><dt>Planta que cabe</dt><dd>{fmt(pot.kwp * 0.85)} a {fmt(pot.kwp * 1.1)} kWp</dd></div>}
                {pot.kwp > 0 && <div><dt>Energía al mes</dt><dd>{fmt(pot.kwhMes * 0.85)} a {fmt(pot.kwhMes * 1.1)} kWh</dd></div>}
                {pot.valorMes && <div><dt>Valor de esa energía a tarifa comercial</dt><dd>{millones(pot.valorMes * 0.85)} a {millones(pot.valorMes * 1.1)} al mes</dd></div>}
                {pot.mwhAno > 0 && <div><dt>Certificados I-REC posibles</dt><dd>≈ {fmt(pot.mwhAno)} al año</dd></div>}
                {!pot.kwp && <div><dt>Potencial</dt><dd>Agrega el área del techo, el terreno o los parqueaderos en el paso 2.</dd></div>}
              </dl>
              <div className="pr-lock"><Icon name="lock" size={16} /><div><b>Lo que calcula Talera con tus datos</b><span>Fee, canon y traslado del ahorro · flujo de caja, TIR y DSCR · deuda y vehículo · contratos y garantías</span></div></div>
              <p className="small muted" style={{ margin: 0 }}>Supuestos: ≈ 9 m² de cubierta por kWp sobre el 75 % del techo, ≈ 1 MW cada 2 hectáreas y 78 % de desempeño. El valor de la energía no es lo que recibe el dueño: depende de la figura y la estructura.</p>
            </div>
          </div>
        )}

        {paso === 4 && T && (
          <div className="pr-sec">
            <h3 className="pr-h3">Estructura sugerida para {T.t.toLowerCase()}{st.muniTxt ? ` en ${st.muniTxt.split(',')[0]}` : ''}</h3>
            <div className="pr-sug">
              <div className="pr-sug-f">
                <b>Figuras a evaluar</b>
                <ol>{ops.slice(0, 3).map((o) => <li key={o.k}><span>{o.t}</span><em>{o.nivel}</em></li>)}</ol>
                {ph && <p className="small muted" style={{ margin: 0 }}>Requiere aprobación de la asamblea de copropietarios.</p>}
              </div>
              <ol className="pr-rb">
                <li><b>Diagnóstico.</b> Facturas de 12 meses, planos de cubierta o terreno, curva de carga y red cercana.</li>
                <li><b>Figura y contratos.</b> Comparación de las figuras con tus números y la que más deja para ti.</li>
                <li><b>Modelo financiero.</b> Fee o canon, flujo de caja a 15 años, TIR del inversionista y cobertura de la deuda.</li>
                <li><b>Vehículo y capital.</b> SPV, memorando de inversión y búsqueda de inversionistas y banco.</li>
                <li><b>Cierre y operación.</b> Contratos firmados, conexión, medición y, si aplica, respuesta a la demanda y certificados.</li>
              </ol>
            </div>
            <div className="pr-cta">
              {wa && <a className="btn primary lg" href={wa} target="_blank" rel="noreferrer">Pedir la estructuración a Talera</a>}
              <a className={`btn lg ${wa ? '' : 'primary'}`} href={mail}>{wa ? 'Enviar por correo' : 'Pedir la estructuración a Talera'}</a>
              <a className="btn lg ghost" href="#/talera">Conocer al equipo</a>
            </div>
            <p className="small muted" style={{ margin: 0 }}>El mensaje se abre con el resumen de lo que elegiste; tú decides si lo envías. Este diagnóstico no es una oferta ni asesoría legal o financiera.</p>
          </div>
        )}

        <div className="pr-nav">
          {paso > 0 && <button className="btn" onClick={() => irPaso(paso - 1)}>Atrás</button>}
          {paso < 4 && <button className="btn primary" disabled={!st.tipo} onClick={() => irPaso(paso + 1)}>{paso === 3 ? 'Ver la estructura sugerida' : 'Siguiente'}</button>}
          {paso === 4 && <button className="btn ghost" onClick={() => { setSt(VACIO); setPaso(0); setSel(null); }}>Empezar con otro activo</button>}
        </div>
      </section>

      <section className="pr-serv" aria-labelledby="pr-serv-t">
        <h2 id="pr-serv-t" className="pr-h">Qué hace Talera</h2>
        <Servicios titulo="h3" />
        <p className="small muted" style={{ margin: 0 }}>Cifras de proyectos en los que ha trabajado el equipo de Talera en Estados Unidos y Colombia. Los clientes son confidenciales.</p>
      </section>
    </div>
  );
}

function Radial({ T, ops, sel, setSel }) {
  const W = 760, H = 500, cx = W / 2, cy = H / 2, R = 190;
  const n = Math.max(ops.length, 1);
  const pos = ops.map((o, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return { o, x: cx + Math.cos(a) * R * 1.32, y: cy + Math.sin(a) * R }; });
  const grosor = (o) => (o.nivel === 'Encaja muy bien' ? 5 : o.nivel === 'Encaja bien' ? 3 : 1.6);
  return (
    <svg className="pr-radial" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Figuras que aplican al activo">
      {pos.map(({ o, x, y }) => {
        const mx = (cx + x) / 2 + (y - cy) * 0.18, my = (cy + y) / 2 - (x - cx) * 0.18;
        return <path key={`l-${o.k}`} d={`M${cx},${cy} Q${mx},${my} ${x},${y}`} className={`pr-l ${sel === o.k ? 'on' : ''} ${o.falta.length ? 'falta' : ''}`} strokeWidth={grosor(o)} />;
      })}
      <g className="pr-c"><circle cx={cx} cy={cy} r="58" /><text x={cx} y={cy - 4} textAnchor="middle" className="pr-ct">Tu activo</text><text x={cx} y={cy + 16} textAnchor="middle" className="pr-cs">{T.c}</text></g>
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
      {O.falta?.length > 0 && <p className="small muted">Para esta figura falta: {O.falta.join(', ')}.</p>}
    </div>
  );
}
