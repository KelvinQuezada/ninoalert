import { query } from '../database/pool';
import { NoEncontrado } from '../utils/errors';
import { normalizarUmbrales, Umbrales } from './umbrales';

export type ConfianzaPrediccion = 'ALTA' | 'MEDIA' | 'BAJA';
export type NivelCruce = 'NARANJA' | 'ROJO';

export interface PuntoProyeccion {
  hora: string;
  real: number | null;
  proyectado: number | null;
}

export interface ProyeccionHorizonte {
  horas: number;
  nivel: number | null;
  lluvia_mm_h: number | null;
}

export interface FactorAnticipacion {
  aplica: boolean;
  horas: number | null;
  nivel: NivelCruce | null;
  puntos: number;
  peso: number;
}

export interface PrediccionZona {
  zona_id: string;
  zona_nombre: string;
  provincia: string;
  generado_en: string;
  nivel_actual: number | null;
  nivel_actual_en: string | null;
  tendencia_cm_h: number | null;
  tendencia_lluvia_mm_h: number | null;
  confianza: ConfianzaPrediccion;
  calidad_datos: string;
  proyeccion: ProyeccionHorizonte[];
  alcanza_naranja_en_h: number | null;
  alcanza_rojo_en_h: number | null;
  umbrales: { naranja: number; rojo: number };
  explicacion: string;
  serie: PuntoProyeccion[];
  anticipacion: FactorAnticipacion;
  es_demostracion: boolean;
}

interface PuntoSerie {
  hora: Date;
  valor: number;
}

interface Ajuste {
  pendiente: number | null;
  r2: number;
  puntos: number;
  horasCubiertas: number;
  dispersion: number;
}

const MAX_HORAS_CRUCE = 12;
const PESO_ANTICIPACION = 0.08;

function redondear(valor: number, decimales = 1): number {
  const factor = 10 ** decimales;
  return Math.round(valor * factor) / factor;
}

function numero(valor: unknown): number | null {
  if (valor === null || valor === undefined) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

/**
 * Regresión lineal ponderada: las lecturas más recientes tienen más peso.
 * Devuelve la pendiente en unidades por hora y un indicador de estabilidad (R²).
 */
function ajusteLineal(puntos: PuntoSerie[]): Ajuste {
  const vacio: Ajuste = { pendiente: null, r2: 0, puntos: 0, horasCubiertas: 0, dispersion: 0 };
  if (puntos.length < 2) return { ...vacio, puntos: puntos.length };

  const inicio = puntos[0].hora.getTime();
  const xs = puntos.map((p) => (p.hora.getTime() - inicio) / 3_600_000);
  const ys = puntos.map((p) => p.valor);
  const n = puntos.length;
  const pesos = puntos.map((_, i) => 0.35 + 0.65 * (i / Math.max(1, n - 1)));

  let sumaPesos = 0;
  let mediaX = 0;
  let mediaY = 0;
  for (let i = 0; i < n; i++) {
    sumaPesos += pesos[i];
    mediaX += pesos[i] * xs[i];
    mediaY += pesos[i] * ys[i];
  }
  mediaX /= sumaPesos;
  mediaY /= sumaPesos;

  let covarianza = 0;
  let varianzaX = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - mediaX;
    covarianza += pesos[i] * dx * (ys[i] - mediaY);
    varianzaX += pesos[i] * dx * dx;
  }

  if (varianzaX <= 0.000001) {
    return { ...vacio, puntos: n, horasCubiertas: xs[xs.length - 1] ?? 0 };
  }

  const pendiente = covarianza / varianzaX;
  let sse = 0;
  let sst = 0;
  for (let i = 0; i < n; i++) {
    const estimado = mediaY + pendiente * (xs[i] - mediaX);
    sse += pesos[i] * (ys[i] - estimado) ** 2;
    sst += pesos[i] * (ys[i] - mediaY) ** 2;
  }
  const r2 = sst <= 0.000001 ? 1 : Math.max(0, Math.min(1, 1 - sse / sst));
  const residuoStd = Math.sqrt(sse / sumaPesos);
  const dispersion = mediaY > 0 ? residuoStd / mediaY : 0;

  return {
    pendiente,
    r2,
    puntos: n,
    horasCubiertas: xs[xs.length - 1] ?? 0,
    dispersion,
  };
}

function clasificarConfianza(ajuste: Ajuste): { confianza: ConfianzaPrediccion; calidad: string } {
  if (ajuste.puntos === 0) {
    return {
      confianza: 'BAJA',
      calidad: 'Sin lecturas recientes de nivel del río en las últimas 6 horas.',
    };
  }
  if (ajuste.puntos < 3 || ajuste.horasCubiertas < 1) {
    return {
      confianza: 'BAJA',
      calidad: `${ajuste.puntos} lectura(s) en ${redondear(ajuste.horasCubiertas, 1)} h. Ventana demasiado corta para proyectar con seguridad.`,
    };
  }

  const estable = ajuste.r2 >= 0.45 && ajuste.dispersion <= 0.16;
  if (ajuste.puntos >= 6 && ajuste.horasCubiertas >= 3 && estable) {
    return {
      confianza: 'ALTA',
      calidad: `${ajuste.puntos} lecturas en ${redondear(ajuste.horasCubiertas, 1)} h con tendencia estable (R² ${redondear(ajuste.r2, 2)}).`,
    };
  }
  if (ajuste.puntos >= 5 && ajuste.horasCubiertas >= 1.5) {
    return {
      confianza: 'MEDIA',
      calidad: `${ajuste.puntos} lecturas en ${redondear(ajuste.horasCubiertas, 1)} h; variabilidad moderada (R² ${redondear(ajuste.r2, 2)}).`,
    };
  }
  return {
    confianza: 'BAJA',
    calidad: `${ajuste.puntos} lecturas en ${redondear(ajuste.horasCubiertas, 1)} h con alta variabilidad. La proyección es orientativa.`,
  };
}

function horasHastaCruce(
  actual: number | null,
  pendiente: number | null,
  umbral: number,
  yaSuperado: boolean
): number | null {
  if (actual === null) return null;
  if (yaSuperado || actual >= umbral) return 0;
  if (pendiente === null || pendiente <= 0.05) return null;
  const horas = (umbral - actual) / pendiente;
  if (!Number.isFinite(horas) || horas < 0 || horas > MAX_HORAS_CRUCE) return null;
  return redondear(horas, 1);
}

function textoPrediccion(
  nombre: string,
  actual: number | null,
  tendencia: number | null,
  confianza: ConfianzaPrediccion,
  naranja: number | null,
  rojo: number | null,
  umbrales: Umbrales
): string {
  if (actual === null) {
    return `No hay mediciones recientes de nivel del río en ${nombre}. No es posible proyectar el cruce de umbrales; no interpretes la ausencia de datos como ausencia de riesgo.`;
  }
  const tendenciaTxt =
    tendencia === null
      ? 'sin tendencia calculable'
      : tendencia > 0.05
        ? `subiendo ${redondear(tendencia, 1)} cm/h`
        : tendencia < -0.05
          ? `bajando ${Math.abs(redondear(tendencia, 1))} cm/h`
          : 'estable';
  const partes = [
    `Nivel actual ${redondear(actual, 1)} cm y tendencia ${tendenciaTxt}.`,
    `Umbrales de referencia: naranja ${umbrales.nivel_rio[1]} cm, rojo ${umbrales.nivel_rio[2]} cm.`,
  ];
  if (naranja !== null) {
    partes.push(
      naranja === 0
        ? 'El nivel ya se encuentra en o sobre el umbral naranja.'
        : `Con la tendencia actual alcanzaría el nivel naranja en ~${redondear(naranja, 1)} h.`
    );
  } else {
    partes.push('Con la tendencia actual no se proyecta cruce del umbral naranja en las próximas 12 h.');
  }
  if (rojo !== null) {
    partes.push(
      rojo === 0
        ? 'El nivel ya se encuentra en o sobre el umbral rojo.'
        : `Alcanzaría el nivel rojo en ~${redondear(rojo, 1)} h si se mantiene la tendencia.`
    );
  }
  partes.push(
    `Confianza ${confianza.toLowerCase()}. Esta proyección es estadística, usa datos de demostración y no es un pronóstico oficial.`
  );
  return partes.join(' ');
}

export async function predecirZona(zonaId: string): Promise<PrediccionZona> {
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

  const umbrales = normalizarUmbrales(zona.umbrales);

  const [nivelRes, lluviaRes] = await Promise.all([
    query<{ hora: string; valor: number | null }>(
      `SELECT to_char(date_trunc('hour', registrado_en) +
                (floor(extract(minute FROM registrado_en) / 15) * interval '15 minutes'), 'YYYY-MM-DD"T"HH24:MI:00Z') AS hora,
              MAX(nivel_agua_cm)::float AS valor
       FROM mediciones
       WHERE zona_id = $1
         AND nivel_agua_cm IS NOT NULL
         AND registrado_en >= now() - interval '6 hours'
       GROUP BY 1
       ORDER BY 1`,
      [zonaId]
    ),
    query<{ hora: string; valor: number | null }>(
      `SELECT to_char(date_trunc('hour', registrado_en), 'YYYY-MM-DD"T"HH24:00:00Z') AS hora,
              AVG(precipitacion_mm)::float AS valor
       FROM mediciones
       WHERE zona_id = $1
         AND precipitacion_mm IS NOT NULL
         AND registrado_en >= now() - interval '6 hours'
       GROUP BY 1
       ORDER BY 1`,
      [zonaId]
    ),
  ]);

  const puntosNivel: PuntoSerie[] = nivelRes.rows
    .filter((r) => numero(r.valor) !== null)
    .map((r) => ({ hora: new Date(r.hora), valor: Number(r.valor) }));
  const puntosLluvia: PuntoSerie[] = lluviaRes.rows
    .filter((r) => numero(r.valor) !== null)
    .map((r) => ({ hora: new Date(r.hora), valor: Number(r.valor) }));

  const ajusteNivel = ajusteLineal(puntosNivel);
  const ajusteLluvia = ajusteLineal(puntosLluvia);
  const { confianza, calidad } = clasificarConfianza(ajusteNivel);

  const ultimo = puntosNivel[puntosNivel.length - 1] ?? null;
  const nivelActual = ultimo ? redondear(ultimo.valor, 1) : null;
  const tendencia = ajusteNivel.pendiente === null ? null : redondear(ajusteNivel.pendiente, 2);
  const tendenciaLluvia =
    ajusteLluvia.pendiente === null ? null : redondear(ajusteLluvia.pendiente, 2);

  const proyeccion: ProyeccionHorizonte[] = [1, 2, 3].map((horas) => ({
    horas,
    nivel:
      nivelActual === null || tendencia === null
        ? null
        : redondear(Math.max(0, nivelActual + tendencia * horas), 1),
    lluvia_mm_h:
      ajusteLluvia.pendiente === null
        ? null
        : redondear(Math.max(0, (puntosLluvia[puntosLluvia.length - 1]?.valor ?? 0) + ajusteLluvia.pendiente * horas), 2),
  }));

  const horaNaranja = horasHastaCruce(nivelActual, tendencia, umbrales.nivel_rio[1], false);
  const horaRojo = horasHastaCruce(nivelActual, tendencia, umbrales.nivel_rio[2], false);

  const cruces = [horaNaranja, horaRojo].filter((h): h is number => h !== null);
  const cruceMasCercano = cruces.length ? Math.min(...cruces) : null;
  const nivelCruce: NivelCruce | null =
    horaRojo !== null && (horaNaranja === null || horaRojo <= horaNaranja) ? 'ROJO' : horaNaranja !== null ? 'NARANJA' : null;

  // Solo es anticipación si el cruce es futuro (no si el umbral ya está superado).
  const aplicaAnticipacion = cruceMasCercano !== null && cruceMasCercano > 0 && cruceMasCercano < 2;
  const anticipacion: FactorAnticipacion = {
    aplica: aplicaAnticipacion,
    horas: cruceMasCercano,
    nivel: nivelCruce,
    puntos: aplicaAnticipacion ? 3 : 0,
    peso: PESO_ANTICIPACION,
  };

  const ahora = new Date();
  const serie: PuntoProyeccion[] = puntosNivel.map((p) => ({
    hora: p.hora.toISOString(),
    real: redondear(p.valor, 1),
    proyectado: null,
  }));

  if (nivelActual !== null) {
    const ahoraIso = ahora.toISOString();
    const ultimoPunto = serie[serie.length - 1];
    if (ultimoPunto && ahora.getTime() - new Date(ultimoPunto.hora).getTime() < 5 * 60_000) {
      ultimoPunto.real = nivelActual;
      ultimoPunto.proyectado = nivelActual;
    } else {
      serie.push({ hora: ahoraIso, real: nivelActual, proyectado: nivelActual });
    }
    proyeccion.forEach((p) => {
      if (p.nivel === null) return;
      serie.push({
        hora: new Date(ahora.getTime() + p.horas * 3_600_000).toISOString(),
        real: null,
        proyectado: p.nivel,
      });
    });
  }

  return {
    zona_id: zona.id,
    zona_nombre: zona.nombre,
    provincia: zona.provincia,
    generado_en: ahora.toISOString(),
    nivel_actual: nivelActual,
    nivel_actual_en: ultimo ? ultimo.hora.toISOString() : null,
    tendencia_cm_h: tendencia,
    tendencia_lluvia_mm_h: tendenciaLluvia,
    confianza,
    calidad_datos: calidad,
    proyeccion,
    alcanza_naranja_en_h: horaNaranja,
    alcanza_rojo_en_h: horaRojo,
    umbrales: { naranja: umbrales.nivel_rio[1], rojo: umbrales.nivel_rio[2] },
    explicacion: textoPrediccion(
      zona.nombre,
      nivelActual,
      tendencia,
      confianza,
      horaNaranja,
      horaRojo,
      umbrales
    ),
    serie,
    anticipacion,
    es_demostracion: Number(zona.simulados) > 0,
  };
}

export async function predecirTodasLasZonas(): Promise<PrediccionZona[]> {
  const { rows } = await query<{ id: string }>(
    'SELECT id FROM zonas WHERE activa = TRUE ORDER BY nombre'
  );
  const resultados = await Promise.all(
    rows.map(async (row) => {
      try {
        return await predecirZona(row.id);
      } catch (error) {
        console.error(`[prediccion] No se pudo proyectar la zona ${row.id}:`, (error as Error).message);
        return null;
      }
    })
  );
  return resultados.filter((p): p is PrediccionZona => p !== null);
}
