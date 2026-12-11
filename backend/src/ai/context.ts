import { query } from '../database/pool';
import { Alerta, listarAlertas } from '../services/alert.service';
import { EvaluacionRiesgo, evaluarTodasLasZonas, nivelMasAlto } from '../services/risk.service';

export interface ContextoNiñoAlert {
  generadoEn: string;
  evaluaciones: EvaluacionRiesgo[];
  alertasActivas: Alerta[];
  alertasRecientes: Alerta[];
  reportesValidados: Array<{
    tipo: string;
    descripcion: string;
    zona_nombre: string | null;
    creado_en: string;
  }>;
  refugios: Array<{
    nombre: string;
    direccion: string;
    zona_nombre: string | null;
    es_demostrativo: boolean;
    verificado: boolean;
  }>;
  ultimasMediciones: Array<{
    zona_nombre: string;
    sensor_nombre: string;
    tipo: string;
    precipitacion_mm: number | null;
    nivel_agua_cm: number | null;
    humedad_suelo_pct: number | null;
    temperatura_c: number | null;
    registrado_en: string;
  }>;
  sensores: { total: number; activos: number; simulados: number };
  texto: string;
}

function fecha(valor: string | Date): string {
  return new Date(valor).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' });
}

export async function construirContexto(): Promise<ContextoNiñoAlert> {
  const [evaluaciones, activas, recientes, reportes, refugios, mediciones, sensores] =
    await Promise.all([
      evaluarTodasLasZonas(),
      listarAlertas({ estado: 'ACTIVA', limite: 20 }),
      listarAlertas({ limite: 12 }),
      query<{ tipo: string; descripcion: string; zona_nombre: string | null; creado_en: string }>(
        `SELECT r.tipo, r.descripcion, z.nombre AS zona_nombre, r.creado_en
         FROM reportes_ciudadanos r LEFT JOIN zonas z ON z.id = r.zona_id
         WHERE r.estado = 'VALIDADO' AND r.creado_en >= now() - interval '7 days'
         ORDER BY r.creado_en DESC LIMIT 10`
      ),
      query<{ nombre: string; direccion: string; zona_nombre: string | null; es_demostrativo: boolean; verificado: boolean }>(
        `SELECT r.nombre, r.direccion, z.nombre AS zona_nombre, r.es_demostrativo, r.verificado
         FROM refugios r LEFT JOIN zonas z ON z.id = r.zona_id
         WHERE r.activo = TRUE ORDER BY r.nombre LIMIT 15`
      ),
      query<{
        zona_nombre: string;
        sensor_nombre: string;
        tipo: string;
        precipitacion_mm: number | null;
        nivel_agua_cm: number | null;
        humedad_suelo_pct: number | null;
        temperatura_c: number | null;
        registrado_en: string;
      }>(
        `SELECT z.nombre AS zona_nombre, s.nombre AS sensor_nombre, s.tipo,
                m.precipitacion_mm, m.nivel_agua_cm, m.humedad_suelo_pct, m.temperatura_c, m.registrado_en
         FROM mediciones m
         JOIN sensores s ON s.id = m.sensor_id
         JOIN zonas z ON z.id = m.zona_id
         WHERE m.registrado_en >= now() - interval '4 hours'
         ORDER BY m.registrado_en DESC LIMIT 30`
      ),
      query<{ total: number; activos: number; simulados: number }>(
        `SELECT count(*)::int AS total,
                count(*) FILTER (WHERE estado='ACTIVO')::int AS activos,
                count(*) FILTER (WHERE es_simulado)::int AS simulados
         FROM sensores`
      ),
    ]);

  const sensoresResumen = sensores.rows[0] ?? { total: 0, activos: 0, simulados: 0 };

  const lineas: string[] = [];
  lineas.push(`Fecha de consulta: ${fecha(new Date())} (America/Guayaquil)`);
  lineas.push(`Modo de datos: DEMOSTRACIÓN. Sensores simulados: ${sensoresResumen.simulados}/${sensoresResumen.total}. No son datos oficiales ni pronósticos.`);
  lineas.push(`Nivel de riesgo general: ${nivelMasAlto(evaluaciones.map((e) => e.nivel))}`);
  lineas.push('');
  lineas.push('ZONAS Y RIESGO CALCULADO POR EL MOTOR DE REGLAS:');
  evaluaciones.forEach((e) => {
    lineas.push(
      `- ${e.zona_nombre} (${e.provincia}): ${e.nivel}, puntaje ${e.puntaje}/100, datos suficientes: ${e.datos_suficientes ? 'sí' : 'no'}, simulado: ${e.es_demostracion ? 'sí' : 'no'}.`
    );
    e.factores.forEach((f) => {
      const v = f.valor === null ? 'sin dato' : `${f.valor.toFixed(1)} ${f.unidad}`;
      lineas.push(`    · ${f.etiqueta}: ${v}; umbral precaución/alto/crítico ${f.umbral.join('/')} ${f.unidad}; nivel ${f.nivel}.`);
    });
  });
  lineas.push('');
  lineas.push('ALERTAS ACTIVAS:');
  if (activas.length === 0) {
    lineas.push('- No hay alertas activas en este momento.');
  } else {
    activas.forEach((a) => {
      lineas.push(`- [${a.nivel}] ${a.zona_nombre}: ${a.titulo}. ${a.descripcion} Estado: ${a.estado}. Generada: ${fecha(a.creado_en)}.`);
    });
  }
  lineas.push('');
  lineas.push('ALERTAS RECIENTES (historial):');
  recientes.slice(0, 8).forEach((a) => {
    lineas.push(`- ${fecha(a.creado_en)} · ${a.zona_nombre} · ${a.nivel} · ${a.estado}`);
  });
  lineas.push('');
  lineas.push('ÚLTIMAS MEDICIONES (hasta 4 h):');
  mediciones.rows.slice(0, 12).forEach((m) => {
    const valores: string[] = [];
    if (m.precipitacion_mm !== null) valores.push(`lluvia ${m.precipitacion_mm} mm`);
    if (m.nivel_agua_cm !== null) valores.push(`nivel ${m.nivel_agua_cm} cm`);
    if (m.humedad_suelo_pct !== null) valores.push(`humedad ${m.humedad_suelo_pct} %`);
    if (m.temperatura_c !== null) valores.push(`temp ${m.temperatura_c} °C`);
    lineas.push(`- ${fecha(m.registrado_en)} · ${m.zona_nombre} · ${m.sensor_nombre} (${m.tipo}): ${valores.join(', ') || 'sin valores'}`);
  });
  lineas.push('');
  lineas.push('REPORTES CIUDADANOS VALIDADOS (últimos 7 días):');
  if (reportes.rows.length === 0) lineas.push('- Sin reportes validados.');
  reportes.rows.forEach((r) => {
    lineas.push(`- ${fecha(r.creado_en)} · ${r.zona_nombre ?? 'zona no especificada'} · ${r.tipo}: ${r.descripcion}`);
  });
  lineas.push('');
  lineas.push('PUNTOS DE ATENCIÓN / REFUGIOS REGISTRADOS:');
  if (refugios.rows.length === 0) lineas.push('- No hay refugios registrados.');
  refugios.rows.forEach((r) => {
    lineas.push(
      `- ${r.nombre} (${r.zona_nombre ?? 'sin zona'}) · ${r.direccion} · ${r.es_demostrativo ? 'REGISTRO DEMOSTRATIVO' : 'registro real'} · ${r.verificado ? 'verificado' : 'no verificado'}`
    );
  });

  return {
    generadoEn: new Date().toISOString(),
    evaluaciones,
    alertasActivas: activas,
    alertasRecientes: recientes,
    reportesValidados: reportes.rows,
    refugios: refugios.rows,
    ultimasMediciones: mediciones.rows,
    sensores: sensoresResumen,
    texto: lineas.join('\n'),
  };
}
