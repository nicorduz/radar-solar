// Inteligencia profunda: interdependencias entre variables públicas.
// Tres niveles: municipios (1.122), departamentos (33) y meses del país.
// Correlación de Spearman (por rangos, resiste valores extremos) y un modelo lineal con regularización
// sobre rangos estandarizados para repartir el "peso" de varias entradas sobre una salida.
// Es estadística descriptiva: muestra asociaciones, no causas.
import { store, scored, PROFILES } from './data.js';

const L = (v) => (v == null || !Number.isFinite(+v) ? null : Math.log1p(Math.max(0, +v)));
const num = (v) => (v == null || !Number.isFinite(+v) ? null : +v);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

// Variables por municipio. agg: cómo se suma al departamento ('sum' o promedio ponderado por población 'mean')
const VM = [
  ['tarifa', 'Tarifa residencial', 'Energía', '$/kWh', (m) => num(m.tarifa), 'mean'],
  ['tarifa_com', 'Tarifa comercial', 'Energía', '$/kWh', (m) => num(m.tarifa_com ?? m.tarifa), 'mean'],
  ['consumo_alto', 'Consumo de hogares estrato alto', 'Energía', 'kWh/mes', (m) => num(m.kwh_mes_alto), 'mean'],
  ['cortes', 'Energía no atendida por cortes', 'Energía', 'MWh por 1.000 hab.', (m) => num(m.dna_1k), 'mean'],
  ['dias_cortes', 'Días con cortes', 'Energía', 'días', (m) => num(m.dna_dias), 'mean'],
  ['saidi', 'Horas sin luz al año (operador)', 'Energía', 'horas', (m) => num(m.saidi), 'mean'],
  ['ghi', 'Radiación solar', 'Clima', 'kWh/m²/día', (m) => num(m.ghi), 'mean'],
  ['temp', 'Temperatura media', 'Clima', '°C', (m) => num(m.temp), 'mean'],
  ['elev', 'Altura sobre el mar', 'Clima', 'm', (m) => num(m.elev), 'mean'],
  ['sub_km', 'Distancia a subestación', 'Red', 'km', (m) => num(m.sub_km), 'mean'],
  ['kv30', 'Tensión máxima a 30 km', 'Red', 'kV', (m) => num(m.kv30), 'mean'],
  ['cap_mw', 'Capacidad para conectar generación', 'Red', 'MW', (m) => num(m.cap_mw), 'mean'],
  ['gen30_mw', 'Generación instalada a 30 km', 'Red', 'MW', (m) => num(m.gen30_mw), 'mean'],
  ['solar30_mw', 'Plantas solares a 30 km', 'Red', 'MW', (m) => num(m.solar30_mw), 'mean'],
  ['upme_mw', 'Proyectos registrados en la UPME', 'Red', 'MW', (m) => num(m.upme_mw), 'sum'],
  ['agpe_est', 'Autogeneradores conectados', 'Mercado solar', 'sistemas', (m) => num(m.agpe_est), 'sum'],
  ['agpe_10k', 'Autogeneradores por 10.000 hab.', 'Mercado solar', 'sistemas', (m) => num(m.agpe_10k), 'mean'],
  ['agpe_kw', 'Potencia de autogeneración', 'Mercado solar', 'kW', (m) => num(m.agpe_est_kw ?? m.agpe_kw), 'sum'],
  ['inst_n', 'Instaladores y contratistas', 'Mercado solar', 'empresas', (m) => num(m.inst_n), 'sum'],
  ['mayor_n', 'Mayoristas de equipos', 'Mercado solar', 'empresas', (m) => num(m.mayor_n), 'sum'],
  ['secop_n', 'Contratos públicos solares', 'Mercado solar', 'contratos', (m) => num(m.secop_n), 'sum'],
  ['pop', 'Población', 'Población', 'habitantes', (m) => num(m.pop), 'sum'],
  ['viv12', 'Vivienda nueva (12 meses)', 'Construcción', 'unidades', (m) => num(m.viv12), 'sum'],
  ['viv_crec', 'Crecimiento de la vivienda nueva', 'Construcción', '%', (m) => num(m.viv_crec), 'mean'],
  ['nores12_m2', 'Obra no residencial (12 meses)', 'Construcción', 'm²', (m) => num(m.nores12_m2), 'sum'],
  ['turismo', 'Actividad turística', 'Turismo', 'índice', (m) => num(m.turismo_idx), 'mean'],
  ['rnt_hab', 'Habitaciones turísticas', 'Turismo', 'habitaciones', (m) => num(m.rnt_hab), 'sum'],
  ['colegios', 'Colegios', 'Instituciones', 'sedes', (m) => num(m.col_n), 'sum'],
  ['matricula', 'Estudiantes matriculados', 'Instituciones', 'estudiantes', (m) => num(m.col_mat), 'sum'],
  ['colegios_rurales', 'Colegios rurales', 'Instituciones', 'sedes', (m) => num(m.col_rur), 'sum'],
  ['salud', 'Sedes de salud', 'Instituciones', 'sedes', (m) => num(m.ips_n), 'sum'],
  ['hospitales', 'Hospitales y clínicas', 'Instituciones', 'sedes', (m) => num(m.hosp_n), 'sum'],
  ['ci_alta', 'Empresas grandes de consumo alto', 'Empresas', 'empresas', (m) => num(m.ci_alta), 'sum'],
  ['ci_flex', 'Empresas con carga flexible', 'Empresas', 'índice', (m) => num(m.ci_flex), 'sum'],
];

// Variables que solo existen por departamento: importaciones de paneles (DIAN)
function importaciones() {
  const imp = store.energia.importaciones;
  if (!imp?.dptos) return {};
  const out = {};
  for (const d of imp.dptos) out[norm(d.dpto)] = { u25: d.u?.['2025'] ?? null, usd25: d.usd?.['2025'] ?? null, usd26: d.usd?.['2026'] ?? null };
  return out;
}
const chinaPct = () => {
  const p = store.energia.importaciones?.paises || [];
  const tot = p.reduce((a, x) => a + (x.usd || 0), 0);
  const c = p.find((x) => norm(x.pais) === 'china');
  return tot && c ? Math.round((c.usd / tot) * 100) : null;
};
const ym = (d) => String(d || '').slice(0, 7);
const mesSig = (p, k) => { let [y, m] = p.split('-').map(Number); m += k; while (m > 12) { m -= 12; y++; } while (m < 1) { m += 12; y--; } return `${y}-${String(m).padStart(2, '0')}`; };

let cache = null;
function base() {
  const key = `${store.meta.generado}|${store.municipios.length}`;
  if (cache?.key === key) return cache;
  const ms = store.municipios.filter((m) => m.lat != null);
  const codes = ms.map((m) => m.code);
  const dps = [...new Set(ms.map((m) => m.dpto))].sort();
  const idx = Object.fromEntries(dps.map((d, i) => [d, i]));
  const dpCode = {}; for (const m of ms) dpCode[m.dpto] = String(m.code).slice(0, 2);
  const dpPop = Array(dps.length).fill(0); ms.forEach((m) => { dpPop[idx[m.dpto]] += m.pop || 0; });

  // Puntaje de cada perfil con sus pesos por defecto
  const sc = {};
  for (const p of Object.keys(PROFILES)) { const r = scored(p); sc[p] = r.byCode; }
  const vars = {};
  for (const [k, label, grupo, unidad, get, agg] of VM) vars[k] = { k, label, grupo, unidad, agg, v: ms.map(get) };
  for (const p of Object.keys(PROFILES)) vars[`score_${p}`] = { k: `score_${p}`, label: `Puntaje ${PROFILES[p].short}`, grupo: 'Puntajes de Radar Solar', unidad: '0 a 100', agg: 'mean', v: ms.map((m) => sc[p].get(m.code)?.score ?? null) };

  // Departamentos: suma o promedio ponderado por población
  const dvars = {};
  for (const [k, V] of Object.entries(vars)) {
    const s = Array(dps.length).fill(0), w = Array(dps.length).fill(0), c = Array(dps.length).fill(0);
    ms.forEach((m, i) => { const x = V.v[i]; if (x == null) return; const j = idx[m.dpto]; const pw = V.agg === 'sum' ? 1 : Math.max(1, m.pop || 1); s[j] += V.agg === 'sum' ? x : x * pw; w[j] += pw; c[j]++; });
    dvars[k] = { ...V, v: s.map((x, j) => (c[j] ? (V.agg === 'sum' ? x : x / w[j]) : null)) };
  }
  const imp = importaciones(), cp = chinaPct();
  const notaChina = cp ? `El ${cp} % de lo importado viene de China.` : '';
  // Importaciones por departamento; en municipios se usa el valor de su departamento (heredado)
  const impVar = (k, label, unidad, get) => {
    const v = dps.map((d) => get(imp[norm(d)] || {}) ?? 0); // sin registro de la DIAN = no importó
    dvars[k] = { k, label, grupo: 'Comercio exterior', unidad, agg: 'sum', nota: notaChina, v };
    vars[k] = { k, label, grupo: 'Comercio exterior', unidad, agg: 'sum', heredada: true, nota: `Valor de su departamento. ${notaChina}`.trim(), v: ms.map((m) => v[idx[m.dpto]]), vpc: ms.map((m) => { const j = idx[m.dpto]; return dpPop[j] ? (v[j] / dpPop[j]) * 1e4 : null; }) };
  };
  impVar('imp_pan_usd', 'Importaciones de paneles (USD)', 'USD', (x) => x.usd25 ?? null);
  impVar('imp_pan_u', 'Paneles importados (unidades)', 'paneles', (x) => x.u25 ?? null);
  impVar('imp_pan_usd_2026', 'Importaciones de paneles 2026 (parcial)', 'USD', (x) => x.usd26 ?? null);
  dvars.imp_pan_usd.label = 'Importaciones de paneles 2025 (USD)'; dvars.imp_pan_u.label = 'Paneles importados 2025 (unidades)';
  const muni = { n: ms.length, ids: ms.map((m) => `${m.name}, ${m.dpto}`), codes, dptoDe: ms.map((m) => m.dpto), vars };
  const dpto = { n: dps.length, ids: dps, codes: dps.map((d) => dpCode[d]), vars: dvars };

  // Meses: series por municipio (vivienda, autogeneradores, contratos) y nacionales (importaciones)
  const im = store.energia.importaciones?.mensual || [];
  const corte = store.meta.elic_corte || ym(new Date().toISOString());
  const desde = [mesSig(corte, -23), ...im.map((x) => x.p)].sort()[0];
  const hasta = [corte, ...im.map((x) => x.p)].sort().at(-1);
  const meses = []; for (let p = desde; p <= hasta; p = mesSig(p, 1)) meses.push(p);
  const mi = Object.fromEntries(meses.map((p, i) => [p, i]));
  const nM = meses.length, vacia = () => Array(nM).fill(null), ceros = () => Array(nM).fill(0);
  // Series por municipio: code → arreglo de meses
  const porMuni = { viv12: new Map(), agpe_altas: new Map(), agpe_kwn: new Map(), secop_n: new Map() };
  const viv0 = mi[mesSig(corte, -23)];
  for (const m of ms) if (m.viv_serie?.length) { const a = vacia(); m.viv_serie.forEach((x, i) => { const j = viv0 + i + (24 - m.viv_serie.length); if (j >= 0 && j < nM) a[j] = x; }); porMuni.viv12.set(m.code, a); }
  const sumar = (map, code, j, x) => { if (j == null) return; let a = map.get(code); if (!a) { a = ceros(); map.set(code, a); } a[j] += x; };
  for (const a of store.red?.agpe_lista || []) { const j = mi[ym(a.desde)]; sumar(porMuni.agpe_altas, a.code, j, 1); sumar(porMuni.agpe_kwn, a.code, j, (a.mw || 0) * 1000); }
  for (const s of store.secop || []) sumar(porMuni.secop_n, s.code, mi[ym(s.fecha)], 1);
  const nacional = { imp_pan_usd: vacia(), imp_pan_u: vacia(), imp_bat_usd: vacia() };
  for (const x of im) { const j = mi[x.p]; if (j == null) continue; nacional.imp_pan_usd[j] = x.pan_usd ?? null; nacional.imp_pan_u[j] = x.pan_u ?? null; nacional.imp_bat_usd[j] = x.bat_usd ?? null; }
  // Meses con dato para cada serie (fuera de ese rango, nulo)
  const rango = { viv12: [viv0, mi[corte]], imp_pan_usd: [mi[im[0]?.p], mi[im.at(-1)?.p]] };
  const recorta = (k, a) => { const r = rango[k] || rango[k.startsWith('imp_') ? 'imp_pan_usd' : ''] ; if (!r) return a; return a.map((x, i) => (i < r[0] || i > r[1] ? null : x)); };
  // Los dos últimos meses de autogeneradores y contratos pueden tener rezago de registro
  const rezago = (a) => a.map((x, i) => (i >= nM - 2 ? null : x));
  const agrega = (k, filtro) => { const a = ceros(); let hay = false; for (const [code, s] of porMuni[k]) if (filtro(code)) { hay = true; s.forEach((x, i) => { if (x != null) a[i] += x; }); } return hay || k !== 'viv12' ? a : vacia(); };
  const SERIE_META = {
    viv12: { label: 'Vivienda nueva (licencias del mes)', grupo: 'Construcción', unidad: 'unidades' },
    agpe_altas: { label: 'Autogeneradores nuevos', grupo: 'Mercado solar', unidad: 'sistemas', nota: 'Por fecha de entrada en operación (PARATEC).' },
    agpe_kwn: { label: 'Potencia de autogeneración nueva', grupo: 'Mercado solar', unidad: 'kW' },
    secop_n: { label: 'Contratos públicos solares', grupo: 'Mercado solar', unidad: 'contratos' },
    imp_pan_usd: { label: 'Importaciones de paneles (USD)', grupo: 'Comercio exterior', unidad: 'USD', nota: notaChina },
    imp_pan_u: { label: 'Paneles importados (unidades)', grupo: 'Comercio exterior', unidad: 'paneles' },
    imp_bat_usd: { label: 'Importaciones de baterías (USD)', grupo: 'Comercio exterior', unidad: 'USD' },
  };
  // Serie de un lugar: municipio (code), departamento (nombre) o país ('CO'); las importaciones solo existen para el país
  const serieLugar = (nivel, id, k) => {
    if (nacional[k]) return nivel === 'pais' ? nacional[k] : null;
    if (!porMuni[k]) return null;
    let a;
    if (nivel === 'muni') a = porMuni[k].get(id) || (k === 'viv12' ? null : ceros());
    else if (nivel === 'dpto') a = agrega(k, (code) => (ms.find((m) => m.code === code)?.dpto === id));
    else a = agrega(k, () => true);
    if (!a) return null;
    a = recorta(k, a);
    return k === 'viv12' ? a : rezago(a);
  };
  // Autogeneradores nuevos de los últimos 12 meses también como variable por municipio y departamento
  const ult12 = (arr) => (arr ? arr.slice(-14, -2).reduce((t, x) => t + (x || 0), 0) : 0);
  for (const [k, label, unidad] of [['agpe_altas', 'Autogeneradores nuevos (12 meses)', 'sistemas'], ['agpe_kwn', 'Potencia de autogeneración nueva (12 meses)', 'kW']]) {
    vars[k] = { k, label, grupo: 'Mercado solar', unidad, agg: 'sum', v: ms.map((m) => ult12(porMuni[k].get(m.code))) };
    const d = Array(dps.length).fill(0); ms.forEach((m, i) => { d[idx[m.dpto]] += vars[k].v[i]; });
    dvars[k] = { ...vars[k], v: d };
  }
  const mv = {};
  for (const [k, M] of Object.entries(SERIE_META)) mv[k] = { k, ...M, agg: 'sum', v: serieLugar('pais', 'CO', k) };
  const mes = { n: nM, ids: meses, vars: mv, temporal: true };

  cache = { key, muni, dpto, mes, serieLugar, SERIE_META, meses, ms, idx };
  return cache;
}

// Versión por cada 10.000 habitantes de las variables que son conteos (para que el tamaño no lo explique todo)
const pcCache = new Map();
function nivelDe(b, nivel, pc) {
  const lv = b[nivel];
  if (!lv || !pc || lv.temporal) return lv;
  const k = `${b.key}|${nivel}`;
  if (pcCache.has(k)) return pcCache.get(k);
  const pop = lv.vars.pop.v, vars = {};
  for (const [key, V] of Object.entries(lv.vars)) {
    if (V.agg !== 'sum' || key === 'pop' || key.startsWith('score_')) { vars[key] = V; continue; }
    vars[key] = { ...V, label: `${V.label} por 10.000 hab.`, v: V.vpc || V.v.map((x, i) => (x == null || !pop[i] ? null : (x / pop[i]) * 1e4)) };
  }
  const out = { ...lv, vars };
  pcCache.set(k, out);
  return out;
}

const NIVELES = { muni: 'Municipios', dpto: 'Departamentos', mes: 'Meses (todo el país)' };
const ORDEN_NIVEL = ['muni', 'dpto', 'mes'];
// Catálogo único: cada variable dice en qué comparaciones existe
export function variables() {
  const b = base();
  const cat = new Map();
  for (const lv of ORDEN_NIVEL) for (const V of Object.values(b[lv].vars)) {
    const c = cat.get(V.k) || { k: V.k, label: V.label, grupo: V.grupo, unidad: V.unidad, nota: V.nota || null, conteo: V.agg === 'sum' && V.k !== 'pop' && !V.k.startsWith('score_'), niveles: [], heredada: [] };
    c.niveles.push(lv);
    if (V.heredada) c.heredada.push(lv);
    if (!c.nota && V.nota) c.nota = V.nota;
    cat.set(V.k, c);
  }
  return {
    niveles: Object.fromEntries(ORDEN_NIVEL.map((k) => [k, { label: NIVELES[k], n: b[k].n, desde: b[k].temporal ? b[k].ids[0] : null, hasta: b[k].temporal ? b[k].ids.at(-1) : null }])),
    vars: [...cat.values()],
  };
}
// Elige dónde comparar: el nivel pedido si todas las variables existen ahí; si no, el primero que las tenga todas;
// si ninguno, el que tenga más, y avisa cuáles quedan por fuera
function elegirNivel(b, keys, pedido) {
  const tiene = (lv) => keys.filter((k) => b[lv].vars[k]);
  const todos = ORDEN_NIVEL.filter((lv) => tiene(lv).length === keys.length);
  let nivel = todos.includes(pedido) ? pedido : todos[0];
  if (!nivel) nivel = [...ORDEN_NIVEL].sort((x, y) => tiene(y).length - tiene(x).length)[0];
  const posibles = ORDEN_NIVEL.filter((lv) => tiene(lv).length >= Math.min(2, keys.length));
  return { nivel, posibles, todos, faltan: keys.filter((k) => !b[nivel].vars[k]) };
}

// ---------------- Estadística ----------------
function rank(a) {
  const idx = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]);
  const r = Array(a.length);
  let i = 0;
  while (i < idx.length) { let j = i; while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++; const v = (i + j) / 2 + 1; for (let k = i; k <= j; k++) r[idx[k][1]] = v; i = j + 1; }
  return r;
}
function pearson(x, y) {
  const n = x.length; if (n < 3) return null;
  const mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sx = 0, sy = 0;
  for (let i = 0; i < n; i++) { const dx = x[i] - mx, dy = y[i] - my; sxy += dx * dy; sx += dx * dx; sy += dy * dy; }
  return sx && sy ? sxy / Math.sqrt(sx * sy) : null;
}
// Pares completos, opcionalmente con rezago (x adelantada k pasos sobre y)
function pares(xv, yv, lag = 0) {
  const x = [], y = [];
  for (let i = lag; i < yv.length; i++) { const a = xv[i - lag], b = yv[i]; if (a != null && b != null) { x.push(a); y.push(b); } }
  return [x, y];
}
const spearman = (x, y) => pearson(rank(x), rank(y));
const phi = (z) => { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp(-z * z / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; };
const pval = (r, n) => (r == null || n < 4 ? null : 2 * (1 - phi(Math.abs(Math.atanh(Math.max(-0.9999, Math.min(0.9999, r)))) * Math.sqrt(n - 3))));
function fuerza(r, p) {
  const a = Math.abs(r ?? 0);
  if (p == null || p > 0.05) return 'sin evidencia';
  return a >= 0.6 ? 'fuerte' : a >= 0.35 ? 'moderada' : a >= 0.15 ? 'débil' : 'muy débil';
}
// En meses se comparan los cambios de un mes a otro: dos series que solo crecen con el tiempo no quedan "relacionadas" por eso
const dif = (a) => a.map((v, i) => (i && v != null && a[i - 1] != null ? v - a[i - 1] : null));
const serieDe = (lv, k) => (lv.temporal ? dif(lv.vars[k].v) : lv.vars[k].v);
function corr(lv, xk, yk, maxLag = 0) {
  const X = serieDe(lv, xk), Y = serieDe(lv, yk);
  let best = null;
  for (let lag = 0; lag <= maxLag; lag++) {
    const [x, y] = pares(X, Y, lag);
    const r = spearman(x, y), n = x.length;
    if (r == null) continue;
    if (!best || Math.abs(r) > Math.abs(best.r)) best = { r, n, lag, p: pval(r, n) };
  }
  if (!best) return { r: null, n: 0, p: null, lag: 0, fuerza: 'sin datos' };
  return { ...best, r: Math.round(best.r * 1000) / 1000, p: best.p != null ? Math.round(best.p * 10000) / 10000 : null, fuerza: fuerza(best.r, best.p) };
}
// Resuelve A·x = b (Gauss con pivoteo)
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    [M[c], M[p]] = [M[p], M[c]];
    if (Math.abs(M[c][c]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// Modelo lineal con regularización suave sobre rangos estandarizados: cuánto pesa cada entrada cuando se miran juntas
function modelo(lv, entradas, salida, lags = {}) {
  const maxL = Math.max(0, ...entradas.map((k) => lags[k] || 0));
  const filas = [];
  const Y = serieDe(lv, salida), XS = Object.fromEntries(entradas.map((k) => [k, serieDe(lv, k)]));
  for (let i = maxL; i < Y.length; i++) {
    if (Y[i] == null) continue;
    const xs = entradas.map((k) => XS[k][i - (lags[k] || 0)]);
    if (xs.some((x) => x == null)) continue;
    filas.push([...xs, Y[i]]);
  }
  const n = filas.length, p = entradas.length;
  if (n < p + 5) return { n, r2: null, beta: {} };
  const cols = Array.from({ length: p + 1 }, (_, j) => rank(filas.map((f) => f[j])));
  const z = cols.map((c) => { const m = c.reduce((a, b) => a + b, 0) / n; const s = Math.sqrt(c.reduce((a, b) => a + (b - m) ** 2, 0) / n) || 1; return c.map((v) => (v - m) / s); });
  const X = z.slice(0, p), y = z[p];
  const lambda = 0.05 * n;
  const A = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X[a].reduce((s, v, i) => s + v * X[b][i], 0) + (a === b ? lambda : 0)));
  const bv = Array.from({ length: p }, (_, a) => X[a].reduce((s, v, i) => s + v * y[i], 0));
  const beta = solve(A, bv);
  if (!beta) return { n, r2: null, beta: {} };
  let sse = 0, sst = 0;
  for (let i = 0; i < n; i++) { const yh = beta.reduce((s, b, j) => s + b * X[j][i], 0); sse += (y[i] - yh) ** 2; sst += y[i] ** 2; }
  return { n, r2: Math.round(Math.max(0, 1 - sse / sst) * 1000) / 1000, beta: Object.fromEntries(entradas.map((k, j) => [k, Math.round(beta[j] * 1000) / 1000])) };
}

export function analizar({ nivel: pedido = 'muni', entradas = [], salidas = [], pc = false }) {
  const b = base();
  const pedidas = [...new Set([...entradas, ...salidas].filter((k) => typeof k === 'string'))];
  const eleccion = elegirNivel(b, pedidas, pedido);
  const nivel = eleccion.nivel, lv = nivelDe(b, nivel, pc);
  const ok = (k) => typeof k === 'string' && lv.vars[k];
  entradas = [...new Set(entradas.filter(ok))].slice(0, 12);
  salidas = [...new Set(salidas.filter(ok))].filter((k) => !entradas.includes(k)).slice(0, 4);
  const maxLag = lv.temporal ? 3 : 0;
  const enlaces = [];
  const lags = {};
  for (const y of salidas) {
    lags[y] = {};
    for (const x of entradas) { const c = corr(lv, x, y, maxLag); lags[y][x] = c.lag; enlaces.push({ de: x, a: y, ...c }); }
  }
  const modelos = Object.fromEntries(salidas.map((y) => [y, entradas.length ? modelo(lv, entradas, y, lags[y]) : { n: 0, r2: null, beta: {} }]));
  // Relaciones entre las mismas entradas (para ver cuáles dicen casi lo mismo)
  const entre = [];
  for (let i = 0; i < entradas.length; i++) for (let j = i + 1; j < entradas.length; j++) { const c = corr(lv, entradas[i], entradas[j]); if (c.r != null && Math.abs(c.r) >= 0.5 && c.p != null && c.p <= 0.05) entre.push({ a: entradas[i], b: entradas[j], r: c.r }); }
  return { nivel, posibles: eleccion.posibles, completos: eleccion.todos, faltan: eleccion.faltan, pc: !!pc && !lv.temporal, n: lv.n, temporal: !!lv.temporal, entradas, salidas, enlaces, modelos, entre, nombres: Object.fromEntries([...entradas, ...salidas].map((k) => [k, lv.vars[k].label])) };
}

// Busca entre todas las variables las que más se relacionan con una salida
export function descubrir({ nivel: pedido = 'muni', salida, excluir = [], pc = false }) {
  const b = base(), nivel = elegirNivel(b, [salida], pedido).nivel, lv = nivelDe(b, nivel, pc);
  if (!lv?.vars[salida]) throw Object.assign(new Error('Variable no válida'), { status: 400 });
  const maxLag = lv.temporal ? 3 : 0;
  const fuera = new Set([salida, ...excluir]);
  // Variantes de la misma medida (por ejemplo importaciones de otro año o en unidades) no cuentan como hallazgo
  const familia = (k) => (k.startsWith('imp_pan') ? 'imp' : k.startsWith('agpe_') ? 'agpe' : k.startsWith('tarifa') ? 'tarifa' : k.startsWith('colegios') || k === 'matricula' ? 'col' : k === 'salud' || k === 'hospitales' ? 'salud' : k);
  for (const k of Object.keys(lv.vars)) if (familia(k) === familia(salida)) fuera.add(k);
  // Los puntajes ya combinan otras variables: se dejan fuera para no encontrar relaciones obvias
  const res = Object.keys(lv.vars).filter((k) => !fuera.has(k) && !k.startsWith('score_')).map((k) => ({ k, ...corr(lv, k, salida, maxLag) }))
    .filter((c) => c.r != null && c.p != null && c.p <= 0.05 && c.n >= 8).sort((a, b) => Math.abs(b.r) - Math.abs(a.r));
  return { nivel, salida, top: res.slice(0, 8).map((c) => ({ ...c, label: lv.vars[c.k].label })) };
}

// Puntos para la gráfica de dispersión de un par
export function dispersion({ nivel = 'muni', x, y, lag = 0, pc = false }) {
  const b = base(), lv = nivelDe(b, nivel, pc);
  if (!lv?.vars[x] || !lv?.vars[y]) throw Object.assign(new Error('Variable no válida'), { status: 400 });
  const X = lv.vars[x].v, Y = lv.vars[y].v, pts = [];
  lag = Math.max(0, Math.min(3, +lag || 0));
  for (let i = lag; i < Y.length; i++) if (X[i - lag] != null && Y[i] != null) pts.push({ x: X[i - lag], y: Y[i], id: lv.ids[i] });
  // En municipios se envía una muestra que conserva los extremos
  let out = pts;
  if (pts.length > 400) { const s = [...pts].sort((a, b) => a.x - b.x); const paso = s.length / 380; out = [...Array.from({ length: 380 }, (_, i) => s[Math.floor(i * paso)]), ...[...pts].sort((a, b) => b.y - a.y).slice(0, 20)]; }
  return { nivel, x, y, lag, n: pts.length, pts: out };
}

// ---------------- Inteligencia en el mapa ----------------
const pctDe = (arr) => {
  const vals = arr.map((v, i) => [v, i]).filter(([v]) => v != null).sort((a, b) => a[0] - b[0]);
  const out = Array(arr.length).fill(null), n = vals.length;
  vals.forEach(([, i], r) => { out[i] = n > 1 ? Math.round((r / (n - 1)) * 100) : 50; });
  return out;
};
const mediana = (arr) => { const v = arr.filter((x) => x != null).sort((a, b) => a - b); return v.length ? v[Math.floor(v.length / 2)] : null; };
const redondo = (x) => (x == null ? null : Math.abs(x) >= 100 ? Math.round(x) : Math.round(x * 100) / 100);

// Una variable en el mapa: valor y percentil de cada municipio o departamento
export function mapa({ nivel = 'dpto', k, pc = false }) {
  const b = base(); if (nivel !== 'muni' && nivel !== 'dpto') nivel = 'dpto';
  const lv = nivelDe(b, nivel, pc), V = lv.vars[k];
  if (!V) throw Object.assign(new Error('Variable no válida'), { status: 400 });
  const pct = pctDe(V.v);
  return {
    nivel, k, label: V.label, unidad: V.unidad, nota: V.nota || null, heredada: !!V.heredada,
    mediana: redondo(mediana(V.v)),
    valores: lv.ids.map((id, i) => ({ id: nivel === 'muni' ? lv.codes[i] : id, code: lv.codes[i], nombre: id, v: redondo(V.v[i]), pct: pct[i] })),
  };
}

// Cómo está un lugar frente al país en todas las variables de su nivel
export function perfil({ nivel = 'dpto', id, pc = false }) {
  const b = base(); if (nivel !== 'muni' && nivel !== 'dpto') nivel = 'dpto';
  const lv = nivelDe(b, nivel, pc);
  const i = nivel === 'muni' ? lv.codes.indexOf(id) : lv.ids.indexOf(id);
  if (i < 0) throw Object.assign(new Error('Lugar no encontrado'), { status: 404 });
  const filas = Object.values(lv.vars).map((V) => {
    const pct = pctDe(V.v);
    return { k: V.k, label: V.label, grupo: V.grupo, unidad: V.unidad, heredada: !!V.heredada, v: redondo(V.v[i]), pct: pct[i], mediana: redondo(mediana(V.v)) };
  }).filter((f) => f.v != null);
  // Series mensuales disponibles para este lugar
  const series = Object.keys(b.SERIE_META).filter((k) => !k.startsWith('imp_') && b.serieLugar(nivel, id, k)?.some((x) => x != null && x !== 0));
  return { nivel, id, nombre: lv.ids[i], n: lv.n, filas, series };
}

// Serie de un lugar para una variable, con su nombre
const lugarNombre = (b, nivel, id) => (nivel === 'pais' ? 'Colombia' : nivel === 'dpto' ? id : b.muni.ids[b.muni.codes.indexOf(id)] || id);
function serieDe2(b, L, k) { return b.serieLugar(L.nivel, L.id, k); }
function corrSeries(X, Y, maxLag = 3) {
  const dx = dif(X), dy = dif(Y);
  let best = null;
  for (let lag = 0; lag <= maxLag; lag++) {
    const [x, y] = pares(dx, dy, lag);
    if (x.length < 6) continue;
    const r = spearman(x, y);
    if (r == null) continue;
    if (!best || Math.abs(r) > Math.abs(best.r)) best = { r, n: x.length, lag, p: pval(r, x.length) };
  }
  if (!best) return null;
  return { r: Math.round(best.r * 1000) / 1000, n: best.n, lag: best.lag, p: best.p != null ? Math.round(best.p * 10000) / 10000 : null, fuerza: fuerza(best.r, best.p) };
}

// Conexión entre (lugar A, variable X) y (lugar B, variable Y)
export function conexion({ a, x, b: B, y, pc = false }) {
  const b = base();
  const SA = serieDe2(b, a, x), SB = serieDe2(b, B, y);
  const nombre = { a: lugarNombre(b, a.nivel, a.id), b: lugarNombre(b, B.nivel, B.id) };
  const etiqueta = (k) => b.SERIE_META[k]?.label || b.muni.vars[k]?.label || b.dpto.vars[k]?.label || k;
  if (SA && SB) {
    const c = corrSeries(SA, SB);
    return { tipo: 'tiempo', nombre, x: { k: x, label: etiqueta(x) }, y: { k: y, label: etiqueta(y) }, meses: b.meses, serieA: SA, serieB: SB, ...(c || { r: null, fuerza: 'sin datos', n: 0, lag: 0, p: null }) };
  }
  // Sin series: posición de cada lugar en su variable dentro del país
  const pos = (L, k) => {
    if (L.nivel === 'pais') return null;
    const lv = nivelDe(b, L.nivel, pc), V = lv.vars[k];
    if (!V) return null;
    const i = L.nivel === 'muni' ? lv.codes.indexOf(L.id) : lv.ids.indexOf(L.id);
    if (i < 0) return null;
    return { v: redondo(V.v[i]), pct: pctDe(V.v)[i], mediana: redondo(mediana(V.v)), unidad: V.unidad, label: V.label };
  };
  const pa = pos(a, x), pb = pos(B, y);
  return { tipo: 'posicion', nombre, x: { k: x, label: pa?.label || etiqueta(x) }, y: { k: y, label: pb?.label || etiqueta(y) }, a: pa, b: pb, razon: x === y && pa?.v && pb?.v ? Math.round((pa.v / pb.v) * 100) / 100 : null };
}

// Qué se mueve con la serie de un lugar: recorre departamentos y país en todas las series
export function sugerir({ a, x }) {
  const b = base();
  const SA = serieDe2(b, a, x);
  if (!SA) throw Object.assign(new Error('Ese lugar no tiene serie mensual de esa variable'), { status: 400 });
  const lugares = [{ nivel: 'pais', id: 'CO' }, ...b.dpto.ids.map((d) => ({ nivel: 'dpto', id: d }))];
  const res = [];
  for (const L of lugares) for (const y of Object.keys(b.SERIE_META)) {
    if (L.nivel === a.nivel && L.id === a.id && y === x) continue;
    const SB = b.serieLugar(L.nivel, L.id, y);
    if (!SB || SB.filter((v) => v).length < 6) continue;
    const c = corrSeries(SA, SB);
    if (c && c.p != null && c.p <= 0.01 && Math.abs(c.r) >= 0.5) res.push({ b: L, y, ylabel: b.SERIE_META[y].label, nombre: lugarNombre(b, L.nivel, L.id), ...c });
  }
  res.sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
  return { a, x, probadas: lugares.length * Object.keys(b.SERIE_META).length, top: res.slice(0, 8) };
}

// Lista de series disponibles (para los selectores de conexiones)
export function seriesMeta() {
  const b = base();
  return { meses: b.meses, series: Object.entries(b.SERIE_META).map(([k, M]) => ({ k, label: M.label, unidad: M.unidad, soloPais: k.startsWith('imp_') })) };
}

// ---------- Red entre lugares elegidos ----------
// Cada nodo es (lugar, variable). Las aristas salen de tres fuentes:
// · tiempo: ambos nodos tienen serie mensual → correlación de las variaciones con adelanto de hasta 3 meses;
// · brecha: misma variable en dos lugares sin serie → diferencia de percentiles;
// · país: cada nodo frente a la mediana nacional (y frente a la serie nacional si existe).
// Aparte, la estructura nacional: Spearman entre las variables elegidas a lo largo de todos los lugares del nivel.
const posLugar = (b, L, k, pc) => {
  const lv = nivelDe(b, L.nivel, pc), V = lv.vars[k];
  if (!V) return null;
  const i = L.nivel === 'muni' ? lv.codes.indexOf(L.id) : lv.ids.indexOf(L.id);
  if (i < 0) return null;
  const pct = pctDe(V.v), med = mediana(V.v);
  const orden = V.v.filter((x) => x != null).length;
  return { v: redondo(V.v[i]), pct: pct[i], mediana: redondo(med), razon: med ? Math.round((V.v[i] / med) * 100) / 100 : null, unidad: V.unidad, label: V.label, grupo: V.grupo, heredada: !!V.heredada, n: orden, puesto: V.v[i] == null ? null : 1 + V.v.filter((x) => x != null && x > V.v[i]).length };
};

// Referencias financieras simples por lugar: sistema residencial de 6 kWp y comercial de 100 kWp.
// Mismo CAPEX por kWp para ambos (supuesto de la plataforma); retorno simple, sin financiación ni degradación.
function finanzas(L, capexKwp) {
  const ms = L.nivel === 'muni' ? [store.byCode.get(L.id)].filter(Boolean) : store.municipios.filter((m) => m.dpto === L.id);
  if (!ms.length) return null;
  const w = (f) => { let s = 0, p = 0; for (const m of ms) { const v = f(m); if (v == null || !Number.isFinite(v)) continue; const q = m.pop || 1; s += v * q; p += q; } return p ? s / p : null; };
  const ghi = w((m) => m.ghi), tr = w((m) => m.tarifa_ult || m.tarifa), tc = w((m) => m.tarifa_com);
  if (!ghi) return null;
  const yld = ghi * 365 * 0.78;
  const caso = (kwp, t) => (t ? { kwp, kwh: Math.round(yld * kwp), ahorro: Math.round(yld * kwp * t), capex: Math.round(capexKwp * kwp), anos: Math.round(((capexKwp * kwp) / (yld * kwp * t)) * 10) / 10 } : null);
  return { ghi: redondo(ghi), yld: Math.round(yld), tarifa_res: tr ? Math.round(tr) : null, tarifa_com: tc ? Math.round(tc) : null, capex_kwp: capexKwp, residencial: caso(6, tr), comercial: caso(100, tc), municipios: ms.length };
}

export function red({ lugares = [], modo = 'entre', pc = false, globales = [], capexKwp = 3.5e6 }) {
  const b = base();
  const nodos = [], aristas = [];
  const conSerie = (L, k) => { const s = b.serieLugar(L.nivel, L.id, k); return s && s.filter((v) => v).length >= 6 ? s : null; };
  for (const L of lugares) {
    const nombre = lugarNombre(b, L.nivel, L.id);
    for (const k of L.vars) {
      const p = posLugar(b, L, k, pc);
      if (!p) continue;
      nodos.push({ id: `${L.nivel}|${L.id}|${k}`, lugar: { nivel: L.nivel, id: L.id, nombre }, k, ...p, serie: !!conSerie(L, k) });
    }
  }
  const glob = globales.filter((k) => b.SERIE_META[k]).map((k) => ({ id: `pais|CO|${k}`, lugar: { nivel: 'pais', id: 'CO', nombre: 'Colombia' }, k, label: b.SERIE_META[k].label, unidad: b.SERIE_META[k].unidad, global: true, serie: true }));
  const todos = [...nodos, ...glob];
  const serieDeNodo = (n) => b.serieLugar(n.lugar.nivel, n.lugar.id, n.k);
  const entre = modo === 'entre' || modo === 'ambos', pais = modo === 'pais' || modo === 'ambos';
  for (let i = 0; i < todos.length; i++) for (let j = i + 1; j < todos.length; j++) {
    const A = todos[i], B = todos[j];
    const mismoLugar = A.lugar.nivel === B.lugar.nivel && A.lugar.id === B.lugar.id;
    if (mismoLugar && !A.global) {
      // Dentro de un mismo lugar solo se relacionan variables con serie
      if (A.serie && B.serie) { const c = corrSeries(serieDeNodo(A), serieDeNodo(B)); if (c && c.r != null) aristas.push({ a: A.id, b: B.id, tipo: 'tiempo', ...c }); }
      continue;
    }
    if (!entre && !A.global && !B.global) continue;
    if (A.serie && B.serie) {
      const c = corrSeries(serieDeNodo(A), serieDeNodo(B));
      if (c && c.r != null) aristas.push({ a: A.id, b: B.id, tipo: 'tiempo', ...c });
    } else if (!A.global && !B.global && A.k === B.k && A.pct != null && B.pct != null) {
      aristas.push({ a: A.id, b: B.id, tipo: 'brecha', brecha: A.pct - B.pct, razon: A.v && B.v ? Math.round((A.v / B.v) * 100) / 100 : null });
    }
  }
  if (pais) {
    for (const n of nodos) {
      const e = { a: n.id, b: `pais|CO|${n.k}`, tipo: 'pais', desvio: n.pct == null ? null : n.pct - 50, razon: n.razon };
      if (n.serie) { const S = b.serieLugar('pais', 'CO', n.k); const c = S ? corrSeries(serieDeNodo(n), S) : null; if (c) Object.assign(e, { r: c.r, lag: c.lag, p: c.p, fuerza: c.fuerza, n: c.n }); }
      aristas.push(e);
    }
  }
  // Estructura nacional entre las variables elegidas, por nivel
  const estructura = [];
  for (const nivel of ['muni', 'dpto']) {
    const ks = [...new Set(nodos.filter((n) => n.lugar.nivel === nivel).map((n) => n.k))];
    if (ks.length < 2) continue;
    const lv = nivelDe(b, nivel, pc);
    for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) {
      const X = lv.vars[ks[i]]?.v, Y = lv.vars[ks[j]]?.v;
      if (!X || !Y) continue;
      const [x, y] = pares(X, Y);
      if (x.length < 8) continue;
      const r = spearman(x, y); if (r == null) continue;
      const p = pval(r, x.length);
      estructura.push({ nivel, x: ks[i], y: ks[j], xl: lv.vars[ks[i]].label, yl: lv.vars[ks[j]].label, r: Math.round(r * 1000) / 1000, p: p != null ? Math.round(p * 10000) / 10000 : null, n: x.length, fuerza: fuerza(r, p) });
    }
  }
  estructura.sort((p, q) => Math.abs(q.r) - Math.abs(p.r));
  const fin = lugares.filter((L) => L.nivel !== 'pais').map((L) => ({ lugar: lugarNombre(b, L.nivel, L.id), nivel: L.nivel, id: L.id, ...finanzas(L, capexKwp) }));
  return { modo, pc, nodos: todos, aristas, estructura: estructura.slice(0, 20), finanzas: fin, meses: { desde: b.meses[0], hasta: b.meses.at(-1) } };
}
