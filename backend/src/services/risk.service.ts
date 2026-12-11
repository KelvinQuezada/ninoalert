import { query } from '../database/pool';
import { NivelRiesgo } from '../types';
import { NoEncontrado } from '../utils/errors';
import { predecirZona, PrediccionZona } from './prediction.service';
import { normalizarUmbrales, UMBRALES_POR_DEFECTO, Umbrales } from './umbrales';

export { normalizarUmbrales, UMBRALES_POR_DEFECTO, type Umbrales } from './umbrales';

export interface FactorRiesgo {
  clave: string;
  etiqueta: string;
  valor: number | null;
  unidad: string;
  puntos: number;
  nivel: NivelRiesgo;
  peso: number;
  umbral: [number, number, number];
}

export interface EvaluacionRiesgo {
  zona_id: string;
  zona_nombre: string;
  provincia: string;
  nivel: NivelRiesgo;
  puntaje: number;
  nivel_por_puntaje: NivelRiesgo;
  factores: FactorRiesgo[];
  resumen: string;
  recomendacion: string;
  datos_suficientes: boolean;
  es_demostracion: boolean;
  ultima_medicion: string | null;
  evaluado_en: string;
}

const NIVELES: NivelRiesgo[] = ['VERDE', 'AMARILLO', 'NARANJA', 'ROJO'];

const RECOMENDACIONES: Record<NivelRiesgo, (zona: string) => string> = {
  VERDE: (zona) =>
    `Mantén el monitoreo habitual en ${zona}. Revisa los pronósticos oficiales y asegúrate de que desagües y canales estén libres. Esta evaluación es preventiva y no sustituye a las autoridades.`,
  AMARILLO: (zona) =>
    `Precaución en ${zona}: evita transitar por quebradas, pasos deprimidos y orillas de ríos. Asegura documentos, medicamentos y una linterna. Sigue la información de organismos oficiales como INHAMI, SGR y ECU 911.`,
  NARANJA: (zona) =>
    `Riesgo alto en ${zona}: prepara tu kit de emergencia, protege documentos y define un punto de encuentro familiar. Si las autoridades locales lo indican, considera evacuar de forma preventiva. No cruces calles inundadas ni corrientes de agua.`,
  ROJO: (zona) =>
    `Riesgo crítico en ${zona}: aléjate de ríos, quebradas y zonas bajas. Si recibes instrucciones oficiales de evacuación, síguelas de inmediato. Llama al 911 solo ante emergencias. Esta plataforma no emite órdenes de evacuación.`,
};

function nivelDesdePuntos(puntos: number): NivelRiesgo {
  return NIVELES[Math.max(0, Math.min(3, puntos))];
}

function nivelPorPuntaje(puntaje: number): NivelRiesgo {
  if (puntaje < 20) return 'VERDE';
  if (puntaje < 45) return 'AMARILLO';
  if (puntaje < 70) return 'NARANJA';
  return 'ROJO';
}

function puntosParaValor(valor: number, umbral: [number, number, number]): number {
  if (valor < umbral[0]) return 0;
  if (valor < umbral[1]) return 1;
  if (valor < umbral[2]) return 2;
  return 3;
}

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

export async function evaluarZona(zonaId: string): Promise<EvaluacionRiesgo> {
  const zonaRes = await query<{
    id: string;
    nombre: string;
    provincia: string;
    umbrales: Record<string, unknown>;
    simulados: string;
  }>(
    `SELECT z.id, z.nombre, z.provincia, z.umbrales,
            (SELECT count(*) FROM sensores s WHERE s.zona_id = z.id AND s.es_simulado) AS simulados
     FROM zonas z WHERE z.id = $1 AND z.activa = TRUE`,
    [zonaId]
  );
  const zona = zonaRes.rows[0];
  if (!zona) throw new NoEncontrado('Zona no encontrada o inactiva');

  const metricasRes = await query<{
    lluvia_1h: string | null;
    lluvia_24h: string | null;
    nivel_actual: string | null;
    nivel_previo: string | null;
    humedad: string | null;
    temperatura: string | null;
    ultima: string | null;
  }>(
    `SELECT
       (SELECT MAX(t) FROM (
          SELECT sensor_id, SUM(precipitacion_mm) AS t FROM mediciones
          WHERE zona_id = $1 AND registrado_en >= now() - interval '1 hour' AND precipitacion_mm IS NOT NULL
          GROUP BY sensor_id) a) AS lluvia_1h,
       (SELECT MAX(t) FROM (
          SELECT sensor_id, SUM(precipitacion_mm) AS t FROM mediciones
          WHERE zona_id = $1 AND registrado_en >= now() - interval '24 hours' AND precipitacion_mm IS NOT NULL
          GROUP BY sensor_id) b) AS lluvia_24h,
       (SELECT nivel_agua_cm FROM mediciones
          WHERE zona_id = $1 AND registrado_en >= now() - interval '3 hours'
            AND nivel_agua_cm IS NOT NULL
          ORDER BY registrado_en DESC, id DESC LIMIT 1) AS nivel_actual,
       (SELECT MAX(nivel_agua_cm) FROM mediciones
          WHERE zona_id = $1 AND registrado_en BETWEEN now() - interval '5 hours' AND now() - interval '2 hours') AS nivel_previo,
       (SELECT humedad_suelo_pct FROM mediciones
          WHERE zona_id = $1 AND registrado_en >= now() - interval '3 hours'
            AND humedad_suelo_pct IS NOT NULL
          ORDER BY registrado_en DESC, id DESC LIMIT 1) AS humedad,
       (SELECT AVG(temperatura_c) FROM mediciones
          WHERE zona_id = $1 AND registrado_en >= now() - interval '3 hours') AS temperatura,
       (SELECT MAX(registrado_en) FROM mediciones WHERE zona_id = $1) AS ultima`,
    [zonaId]
  );

  const m = metricasRes.rows[0];
  const umbrales = normalizarUmbrales(zona.umbrales);
  const lluvia1h = numero(m?.lluvia_1h);
  const lluvia24h = numero(m?.lluvia_24h);
  const nivelActual = numero(m?.nivel_actual);
  const nivelPrevio = numero(m?.nivel_previo);
  const humedad = numero(m?.humedad);
  const temperatura = numero(m?.temperatura);
  const ultima = m?.ultima ?? null;

  let tendencia: number | null = null;
  if (nivelActual !== null && nivelPrevio !== null) {
    // Ventana aproximada de 3 horas entre el centro de ambas mediciones.
    tendencia = Math.max(0, (nivelActual - nivelPrevio) / 3);
  }

  const datosSuficientes =
    (lluvia24h !== null && lluvia24h > 0) || nivelActual !== null || humedad !== null;

  const definiciones: Array<{
    clave: keyof Umbrales;
    etiqueta: string;
    valor: number | null;
    unidad: string;
    peso: number;
    factorIndependiente: boolean;
  }> = [
    { clave: 'lluvia_24h', etiqueta: 'Precipitación acumulada 24 h', valor: lluvia24h, unidad: 'mm', peso: 0.25, factorIndependiente: true },
    { clave: 'nivel_rio', etiqueta: 'Nivel del río', valor: nivelActual, unidad: 'cm', peso: 0.3, factorIndependiente: true },
    { clave: 'lluvia_1h', etiqueta: 'Precipitación última hora', valor: lluvia1h, unidad: 'mm', peso: 0.2, factorIndependiente: true },
    { clave: 'humedad', etiqueta: 'Humedad del suelo', valor: humedad, unidad: '%', peso: 0.15, factorIndependiente: false },
    { clave: 'tendencia_nivel', etiqueta: 'Tendencia de subida del río', valor: tendencia, unidad: 'cm/h', peso: 0.1, factorIndependiente: false },
  ];

  const factores: FactorRiesgo[] = definiciones.map((def) => {
    const puntos = def.valor === null ? 0 : puntosParaValor(def.valor, umbrales[def.clave]);
    return {
      clave: def.clave,
      etiqueta: def.etiqueta,
      valor: def.valor,
      unidad: def.unidad,
      puntos,
      nivel: nivelDesdePuntos(puntos),
      peso: def.peso,
      umbral: umbrales[def.clave],
    };
  });

  let maxIndependiente = 0;
  definiciones.forEach((def, idx) => {
    if (def.factorIndependiente) {
      maxIndependiente = Math.max(maxIndependiente, factores[idx].puntos);
    }
  });
  // Humedad y tendencia no elevan por sí solas a ROJO.
  const maxDependiente = Math.min(2, Math.max(
    ...definiciones.map((def, idx) => (def.factorIndependiente ? 0 : factores[idx].puntos))
  ));

  // La anticipación se suma como factor moderado, sin reemplazar los existentes.
  let prediccion: PrediccionZona | null = null;
  try {
    prediccion = await predecirZona(zonaId);
  } catch (error) {
    console.error(`[riesgo] No se pudo calcular la predicción de ${zona.nombre}:`, (error as Error).message);
  }

  if (prediccion?.anticipacion.aplica) {
    const factorAnticipacion: FactorRiesgo = {
      clave: 'anticipacion',
      etiqueta: 'Anticipación de umbral',
      valor: prediccion.anticipacion.horas,
      unidad: 'h',
      puntos: prediccion.anticipacion.puntos,
      nivel: prediccion.anticipacion.nivel === 'ROJO' ? 'ROJO' : 'NARANJA',
      peso: prediccion.anticipacion.peso,
      umbral: [2, 4, 6],
    };
    factores.push(factorAnticipacion);
  }

  const puntaje = Math.min(
    100,
    Math.round(factores.reduce((acc, f) => acc + (f.puntos / 3) * f.peso * 100, 0) * 10) / 10
  );
  const porPuntaje = nivelPorPuntaje(puntaje);

  const nivelFinal = NIVELES[Math.max(
    NIVELES.indexOf(porPuntaje),
    maxIndependiente,
    maxDependiente
  )] as NivelRiesgo;

  const fmt = (v: number | null, d = 1) => (v === null ? 'sin dato' : v.toFixed(d));
  const partes = [
    `Lluvia 24 h: ${fmt(lluvia24h)} mm (umbral naranja ${umbrales.lluvia_24h[1]} mm)`,
    `Nivel del río: ${fmt(nivelActual)} cm (umbral naranja ${umbrales.nivel_rio[1]} cm)`,
    `Humedad del suelo: ${fmt(humedad)} %`,
  ];
  if (tendencia !== null) partes.push(`Tendencia del río: ${tendencia.toFixed(1)} cm/h`);
  if (temperatura !== null) partes.push(`Temperatura: ${temperatura.toFixed(1)} °C`);
  if (prediccion?.anticipacion.aplica && prediccion.anticipacion.horas !== null) {
    partes.push(
      `Proyección: posible cruce de umbral ${prediccion.anticipacion.nivel?.toLowerCase() ?? 'de riesgo'} en ~${prediccion.anticipacion.horas.toFixed(1)} h`
    );
  }

  const resumen = datosSuficientes
    ? `Riesgo ${nivelFinal} en ${zona.nombre} (puntaje ${puntaje}/100). ${partes.join('. ')}.`
    : `No hay mediciones recientes suficientes en ${zona.nombre}. El nivel se reporta como VERDE por defecto, no como confirmación de ausencia de riesgo.`;

  return {
    zona_id: zona.id,
    zona_nombre: zona.nombre,
    provincia: zona.provincia,
    nivel: nivelFinal,
    puntaje,
    nivel_por_puntaje: porPuntaje,
    factores,
    resumen,
    recomendacion: RECOMENDACIONES[nivelFinal](zona.nombre),
    datos_suficientes: datosSuficientes,
    es_demostracion: Number(zona.simulados) > 0,
    ultima_medicion: ultima ? new Date(ultima).toISOString() : null,
    evaluado_en: new Date().toISOString(),
  };
}

export async function evaluarTodasLasZonas(): Promise<EvaluacionRiesgo[]> {
  const { rows } = await query<{ id: string }>('SELECT id FROM zonas WHERE activa = TRUE ORDER BY nombre');
  const evaluaciones: EvaluacionRiesgo[] = [];
  for (const row of rows) {
    try {
      evaluaciones.push(await evaluarZona(row.id));
    } catch (error) {
      console.error(`[riesgo] No se pudo evaluar la zona ${row.id}:`, (error as Error).message);
    }
  }
  return evaluaciones;
}

export function nivelMasAlto(niveles: NivelRiesgo[]): NivelRiesgo {
  if (niveles.length === 0) return 'VERDE';
  return niveles.reduce((max, n) => (NIVELES.indexOf(n) > NIVELES.indexOf(max) ? n : max), 'VERDE');
}
