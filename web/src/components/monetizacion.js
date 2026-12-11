// Propietarios: tipos de inmueble, activos, objetivos y las formas de monetizarlos que Talera estructura.
// Las cifras son estimaciones gruesas para orientar; fee, canon, TIR y deuda los calcula Talera con datos reales.

export const TIPOS = [
  { k: 'ph_res', c: 'Conjunto residencial', t: 'Conjunto o edificio residencial', d: 'Propiedad horizontal con zonas comunes', icon: 'home', activos: ['techo', 'factura'], afin: { cubierta_fee: 3, comunidad: 3, arriendo_cubierta: 2, baterias: 1, rd: 1, irec: 1 } },
  { k: 'ph_com', c: 'Centro comercial', t: 'Centro comercial o edificio mixto', d: 'Propiedad horizontal con locales y arrendatarios', icon: 'building', activos: ['techo', 'factura', 'arrendatarios', 'parqueo', 'flexibles'], afin: { cubierta_fee: 3, detras_medidor: 3, comunidad: 2, rd: 3, baterias: 2, marquesinas: 2, irec: 2, arriendo_cubierta: 1 } },
  { k: 'fondo', c: 'Portafolio', t: 'Fondo o portafolio inmobiliario', d: 'Varios inmuebles: comercio, bodegas, oficinas', icon: 'building', activos: ['techo', 'factura', 'arrendatarios', 'inmuebles', 'flexibles'], afin: { cubierta_fee: 3, remota: 3, detras_medidor: 2, rd: 3, irec: 3, equity: 3, baterias: 2, arriendo_cubierta: 2 } },
  { k: 'bodega', c: 'Bodegas', t: 'Bodegas, parque logístico o zona franca', d: 'Techos grandes con poco consumo propio', icon: 'box', activos: ['techo', 'arrendatarios', 'flexibles'], afin: { remota: 3, arriendo_cubierta: 3, detras_medidor: 2, gd_terreno: 1, rd: 2, baterias: 2, irec: 2 } },
  { k: 'colegio', c: 'Colegio', t: 'Colegio o universidad', d: 'Consumo de día, techos amplios', icon: 'school', activos: ['techo', 'factura', 'parqueo'], afin: { cubierta_fee: 3, comunidad: 2, irec: 2, marquesinas: 1, rd: 1, baterias: 1 } },
  { k: 'salud', c: 'Clínica', t: 'Clínica u hospital', d: 'Consumo todo el día y necesidad de respaldo', icon: 'health', activos: ['techo', 'factura', 'flexibles'], afin: { cubierta_fee: 3, baterias: 3, rd: 2, irec: 2, remota: 1 } },
  { k: 'hotel', c: 'Hotel', t: 'Hotel', d: 'Aire acondicionado y agua caliente, temporadas altas', icon: 'hotel', activos: ['techo', 'factura', 'flexibles', 'parqueo'], afin: { cubierta_fee: 3, baterias: 2, rd: 2, irec: 2, marquesinas: 1 } },
  { k: 'oficinas', c: 'Oficinas', t: 'Edificio de oficinas', d: 'Consumo de día, arrendatarios corporativos', icon: 'building', activos: ['techo', 'factura', 'arrendatarios', 'flexibles', 'parqueo'], afin: { cubierta_fee: 3, detras_medidor: 2, rd: 2, irec: 3, baterias: 1, marquesinas: 1 } },
  { k: 'comercio', c: 'Cadena comercial', t: 'Supermercado, cadena o estación de servicio', d: 'Varias sedes con frío y consumo de día', icon: 'target', activos: ['techo', 'factura', 'inmuebles', 'parqueo', 'flexibles'], afin: { cubierta_fee: 3, remota: 2, rd: 3, marquesinas: 3, baterias: 2, irec: 2 } },
  { k: 'industria', c: 'Planta industrial', t: 'Planta industrial', d: 'Consumo alto y procesos que se pueden mover', icon: 'factory', activos: ['techo', 'factura', 'terreno', 'flexibles'], afin: { cubierta_fee: 3, rd: 3, baterias: 3, remota: 2, irec: 3, gd_terreno: 1 } },
  { k: 'rural', c: 'Terreno rural', t: 'Finca o terreno rural', d: 'Tierra sin uso o con cultivos', icon: 'pin', activos: ['terreno'], afin: { gd_terreno: 3, comunidad: 1, irec: 1 } },
  { k: 'institucional', c: 'Sede social', t: 'Iglesia, club o sede social', d: 'Techos grandes, consumo bajo', icon: 'users', activos: ['techo', 'factura', 'parqueo'], afin: { comunidad: 3, arriendo_cubierta: 2, cubierta_fee: 2, marquesinas: 1 } },
  { k: 'publico', c: 'Entidad pública', t: 'Entidad pública', d: 'Alcaldías, gobernaciones, sedes oficiales', icon: 'doc', activos: ['techo', 'factura', 'inmuebles', 'terreno'], afin: { cubierta_fee: 3, remota: 2, comunidad: 2, gd_terreno: 1, irec: 1 } },
];

export const ACTIVOS = {
  techo: { t: 'Techo o cubierta', unidad: 'm²', campo: 'techo_m2', ayuda: 'Área de cubierta libre de sombras y equipos.' },
  terreno: { t: 'Terreno', unidad: 'hectáreas', campo: 'terreno_ha', ayuda: 'Tierra plana o con poca pendiente, cerca de una vía.' },
  parqueo: { t: 'Parqueaderos al aire libre', unidad: 'm²', campo: 'parqueo_m2', ayuda: 'Donde caben marquesinas que dan sombra y generan.' },
  factura: { t: 'Factura de energía propia', unidad: 'COP al mes', campo: 'factura_mes', ayuda: 'Zonas comunes, sedes o consumo propio.' },
  arrendatarios: { t: 'Arrendatarios', unidad: 'locales u ocupantes', campo: 'arrendatarios', ayuda: 'Quiénes podrían recibir el ahorro.' },
  inmuebles: { t: 'Inmuebles', unidad: 'propiedades', campo: 'inmuebles', ayuda: 'Cuántos activos tiene el portafolio.' },
  flexibles: { t: 'Equipos que se pueden mover unas horas', unidad: '', campo: 'flexibles', ayuda: 'Aire acondicionado, cuartos fríos, bombas, procesos.' },
};

export const OBJETIVOS = [
  { k: 'ahorro', t: 'Bajar la factura de energía' },
  { k: 'caja', t: 'Recibir un ingreso fijo cada mes' },
  { k: 'cero', t: 'No poner inversión' },
  { k: 'retorno', t: 'Invertir y obtener retorno' },
  { k: 'certificados', t: 'Certificados de energía renovable y metas ESG' },
  { k: 'respaldo', t: 'Respaldo cuando se va la luz' },
  { k: 'valor', t: 'Valorizar el inmueble' },
];

// Formas de monetizar. paga: qué recibe el propietario; objetivos: a cuáles responde; requiere: activos sin los que no aplica
export const OPCIONES = {
  cubierta_fee: {
    t: 'Autogeneración con fee', corto: 'Fee y ahorro', requiere: ['techo', 'factura'], objetivos: ['ahorro', 'cero', 'caja', 'valor'],
    que: 'Un tercero instala y opera los paneles en tu techo. La energía alimenta tu propio consumo o el de tus zonas comunes; pagas un fee menor que lo que ahorras.',
    recibes: ['Ahorro en la factura desde el primer mes', 'Canon por el uso del techo', 'Puedes trasladar parte del ahorro a tus arrendatarios'],
    firmas: 'Arriendo de cubierta y contrato de servicio de energía con el vehículo del proyecto',
    norma: 'CREG 174 de 2021 (autogeneración a pequeña escala, hasta 1 MW por frontera)',
  },
  arriendo_cubierta: {
    t: 'Arriendo de la cubierta', corto: 'Canon fijo', nodo: 'Arriendo de cubierta', requiere: ['techo'], objetivos: ['caja', 'cero'],
    que: 'Arriendas el techo a un vehículo que instala la planta y vende o asigna su energía a otro usuario. Tú solo recibes el canon.',
    recibes: ['Canon fijo e indexado, por contrato de largo plazo', 'Mantenimiento de la cubierta a cargo del operador'],
    firmas: 'Contrato de arrendamiento de cubierta',
    norma: 'Contrato civil; la planta usa la figura que aplique a su comprador',
  },
  detras_medidor: {
    t: 'Sistema detrás del medidor de cada arrendatario', corto: 'Por local', nodo: 'Detrás del medidor', requiere: ['techo', 'arrendatarios'], objetivos: ['caja', 'cero', 'valor'],
    que: 'Los paneles se conectan al tablero de un arrendatario con consumo de día. Él ahorra y le paga un fee al vehículo; tú recibes canon y un arrendatario más contento.',
    recibes: ['Canon por el techo', 'Arrendatarios con menor costo de operación'],
    firmas: 'Arriendo de cubierta, permiso de canalización y contrato marco con cada arrendatario',
    norma: 'CREG 174 de 2021 en la frontera de cada arrendatario',
  },
  comunidad: {
    t: 'Comunidad energética', corto: 'Reparto', requiere: ['techo'], objetivos: ['ahorro', 'cero'],
    que: 'Una planta reparte su energía entre varios usuarios (vecinos, copropietarios o locales) según un porcentaje fijo para cada uno.',
    recibes: ['Ahorro repartido entre los miembros', 'Canon por el techo si el dueño es otro'],
    firmas: 'Convenio de la comunidad, registro ante el Ministerio de Minas y contrato con el vehículo',
    norma: 'CREG 101 072 de 2025 y Resolución MinEnergía 40332 de 2026 (registro de comunidades)',
  },
  remota: {
    t: 'Autogeneración remota', corto: 'Entre tus predios', requiere: ['techo', 'inmuebles'], alt: ['terreno'], objetivos: ['ahorro', 'cero', 'valor'],
    que: 'Un techo grande sin consumo (o un terreno) produce para tus otras sedes en otro lugar. La red transporta la energía.',
    recibes: ['Menos compras de energía en tus otras sedes', 'Uso de techos que hoy no producen nada'],
    firmas: 'Contrato de autogeneración remota registrado ante XM y contrato con el vehículo',
    norma: 'CREG 101 099 de 2026',
  },
  gd_terreno: {
    t: 'Minigranja en tu terreno', corto: 'Canon por hectárea', nodo: 'Minigranja en terreno', requiere: ['terreno'], objetivos: ['caja', 'cero', 'valor'],
    que: 'Un vehículo arrienda tu tierra, construye una planta de hasta 1 MW y vende la energía a la red. Tú recibes canon y puedes seguir usando parte del terreno.',
    recibes: ['Canon por hectárea de largo plazo', 'Opción de cultivos o pastoreo entre paneles'],
    firmas: 'Contrato de arrendamiento o derecho de superficie',
    norma: 'Generador distribuido, CREG 174 de 2021',
  },
  marquesinas: {
    t: 'Marquesinas solares en parqueaderos', corto: 'Sombra y energía', nodo: 'Marquesinas solares', requiere: ['parqueo'], objetivos: ['ahorro', 'cero', 'valor'],
    que: 'Estructuras con paneles sobre los parqueaderos: dan sombra, protegen los carros y generan energía para el inmueble.',
    recibes: ['Ahorro en la factura', 'Parqueaderos cubiertos que se valorizan', 'Puntos de carga para vehículos eléctricos'],
    firmas: 'Contrato de servicio de energía con el vehículo',
    norma: 'CREG 174 de 2021',
  },
  rd: {
    t: 'Respuesta a la demanda', corto: 'Pago por flexibilidad', requiere: ['flexibles'], objetivos: ['caja', 'cero', 'ahorro'],
    que: 'El mercado te paga por bajar tu consumo en las horas caras, moviendo aire, frío o bombas unas horas, sin parar la operación. Talera modela tu carga y estructura tu participación.',
    recibes: ['Pago por cada kWh que dejas de consumir en la hora pico', 'Ahorro adicional al consumir en horas baratas'],
    firmas: 'Contrato con el representante o agregador',
    norma: 'CREG 101 111 de 2026',
  },
  baterias: {
    t: 'Baterías como servicio', corto: 'Respaldo y punta', requiere: ['factura'], objetivos: ['respaldo', 'ahorro', 'cero', 'caja'],
    que: 'Un tercero instala baterías en tu inmueble: te dan respaldo ante cortes, bajan tu consumo en la hora pico y pueden participar en respuesta a la demanda.',
    recibes: ['Respaldo ante cortes', 'Menos energía comprada en la hora cara', 'Parte del pago de respuesta a la demanda'],
    firmas: 'Contrato de servicio de almacenamiento',
    norma: 'CREG 174 de 2021 y 101 111 de 2026',
  },
  irec: {
    t: 'Certificados de energía renovable', corto: 'I-REC', nodo: 'Certificados I-REC', requiere: [], objetivos: ['certificados', 'caja', 'valor'],
    que: 'Cada MWh renovable genera un certificado I-REC que se puede vender a empresas con metas de emisiones o usar para tus propios reportes.',
    recibes: ['Un certificado por cada MWh', 'Reportes de sostenibilidad respaldados'],
    firmas: 'Registro de la planta ante el emisor local (ECSIM) y venta de certificados',
    norma: 'Estándar I-REC; el registro cuesta lo mismo para una planta pequeña que para una grande, por eso conviene en portafolio',
  },
  equity: {
    t: 'Entrar como inversionista', corto: 'Retorno', nodo: 'Entrar como inversionista', requiere: [], objetivos: ['retorno', 'valor'],
    que: 'Además de ceder el activo, inviertes una parte del capital del vehículo y recibes dividendos del proyecto junto al inversionista principal.',
    recibes: ['Dividendos del proyecto', 'Opción de quedarte con la planta al final del contrato'],
    firmas: 'Acuerdo de accionistas del vehículo',
    norma: 'Sociedad por acciones simplificada o patrimonio autónomo',
  },
};

// Qué tan bien encaja cada opción: afinidad del tipo, activos que tiene, objetivos que busca
export function encajes(tipo, activos, objetivos) {
  const T = TIPOS.find((x) => x.k === tipo);
  if (!T) return [];
  const tiene = (a) => (a === 'flexibles' ? !!activos.flexibles : a === 'inmuebles' ? +activos.inmuebles > 1 : +activos[ACTIVOS[a].campo] > 0);
  return Object.entries(OPCIONES).map(([k, O]) => {
    const base = T.afin[k] || 0;
    const req = O.requiere.every(tiene) || (O.alt || []).some(tiene);
    const obj = O.objetivos.filter((o) => objetivos.includes(o)).length;
    let p = base * 2 + obj * 1.5 + (req ? 1 : -4);
    if (k === 'irec' && (+activos.techo_m2 > 0 || +activos.terreno_ha > 0)) p += 1;
    if (k === 'equity' && objetivos.includes('retorno')) p += 3;
    const nivel = p >= 9 ? 'Encaja muy bien' : p >= 5.5 ? 'Encaja bien' : p >= 1.5 ? 'Posible' : null;
    return { k, ...O, p, nivel, falta: !req ? O.requiere.filter((a) => !tiene(a)).map((a) => ACTIVOS[a]?.t.toLowerCase()) : [] };
  }).filter((o) => o.nivel).sort((a, b) => b.p - a.p);
}

// Estimaciones gruesas del potencial físico. Referencias: ≈ 9 m² de cubierta por kWp en techos comerciales de Colombia;
// minigranjas de ≈ 1 MW en ≈ 2 hectáreas; rendimiento con la radiación del municipio y 78 % de desempeño
export function potencial(activos, muni) {
  const ghi = muni?.ghi || 4.5;
  const yld = ghi * 365 * 0.78; // kWh por kWp al año
  const tarifa = muni?.tarifa_com || muni?.tarifa || null;
  const kwpTecho = +activos.techo_m2 > 0 ? (+activos.techo_m2 * 0.75) / 9 : 0;
  const kwpParqueo = +activos.parqueo_m2 > 0 ? (+activos.parqueo_m2 * 0.6) / 9 : 0;
  const kwpTerreno = +activos.terreno_ha > 0 ? Math.min(+activos.terreno_ha * 500, 5000) : 0;
  const kwp = kwpTecho + kwpParqueo + kwpTerreno;
  const kwhMes = (kwp * yld) / 12;
  return {
    ghi, yld, tarifa, kwpTecho, kwpParqueo, kwpTerreno, kwp, kwhMes,
    mwhAno: (kwp * yld) / 1000,
    valorMes: tarifa ? kwhMes * tarifa : null,
    cubreFactura: tarifa && +activos.factura_mes > 0 ? Math.min(1, (kwhMes * tarifa) / +activos.factura_mes) : null,
  };
}
