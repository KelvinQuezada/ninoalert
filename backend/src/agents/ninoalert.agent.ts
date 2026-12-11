import { env } from '../config/env';
import { UsuarioAutenticado } from '../types';
import { ContextoNiñoAlert, construirContexto } from '../ai/context';
import { llamarLLM, MensajeLLM } from '../ai/provider';
import { EvaluacionRiesgo } from '../services/risk.service';

export interface HistorialMensaje {
  rol: 'usuario' | 'asistente' | 'sistema';
  contenido: string;
}

export interface RespuestaAgente {
  respuesta: string;
  modo: 'DEMO' | 'LLM';
  fuentes: string[];
  aviso: string;
}

const AVISO =
  'NiñoAlert AI entrega información preventiva y no sustituye a las autoridades. Ante una emergencia llama al 911 (Ecuador). Las evacuaciones solo pueden ser ordenadas por organismos oficiales.';

const GUIA = {
  antes: [
    'Identifica rutas de evacuación y puntos de encuentro definidos por tu municipio.',
    'Prepara un kit: agua, alimentos no perecederos, medicamentos, linterna, radio, documentos protegidos y batería externa.',
    'Limpia desagües y canaletas; no arrojes basura a quebradas ni ríos.',
    'Fotografía y asegura documentos importantes; acuerda un contacto familiar fuera de la zona.',
  ],
  durante: [
    'Aléjate de ríos, quebradas, laderas y calles con agua acumulada.',
    'No cruces corrientes de agua a pie ni en vehículo: 30 cm de agua pueden arrastrar un auto.',
    'Corta la energía eléctrica si el agua amenaza tu vivienda y puedes hacerlo con seguridad.',
    'Sigue únicamente instrucciones de SGR, ECU 911, INHAMI y autoridades locales.',
  ],
  despues: [
    'No regreses hasta que las autoridades indiquen que es seguro.',
    'Evita caminar entre escombros, cables caídos o agua estancada.',
    'Documenta daños para tu reporte y revisa a personas vulnerables de tu entorno.',
    'Reporta emergencias al 911 y usa la sección de Reportes de NiñoAlert para eventos comunitarios.',
  ],
};

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function fmt(valor: number | null, unidad: string): string {
  return valor === null ? 'sin dato' : `${valor.toFixed(1)} ${unidad}`;
}

function factoresDe(e: EvaluacionRiesgo): string[] {
  return e.factores.map((f) => {
    const valor = f.valor === null ? 'sin dato' : `${f.valor.toFixed(1)} ${f.unidad}`;
    return `• ${f.etiqueta}: ${valor} (umbrales ${f.umbral.join(' / ')} ${f.unidad}; nivel ${f.nivel})`;
  });
}

function buscarZona(mensaje: string, contexto: ContextoNiñoAlert): EvaluacionRiesgo | null {
  const m = normalizar(mensaje);
  return (
    contexto.evaluaciones.find((e) => {
      const nombre = normalizar(e.zona_nombre);
      const provincia = normalizar(e.provincia);
      return m.includes(nombre) || (nombre.length > 5 && m.includes(nombre.split(' ')[0])) || m.includes(provincia);
    }) ?? null
  );
}

function listarZonas(contexto: ContextoNiñoAlert): string {
  return contexto.evaluaciones
    .slice()
    .sort((a, b) => b.puntaje - a.puntaje)
    .map((e) => `• ${e.zona_nombre}: ${e.nivel} (${e.puntaje}/100)`)
    .join('\n');
}

function respuestaDemo(mensaje: string, contexto: ContextoNiñoAlert, usuario: UsuarioAutenticado): string {
  const m = normalizar(mensaje);
  const zona = buscarZona(mensaje, contexto);

  if (/antes|durante|despues|emergencia|inundacion|preparar|evacuar/.test(m) && !/alerta|riesgo|zona/.test(m)) {
    return [
      '📘 **Recomendaciones generales de protección civil** (no son una orden de evacuación):',
      '',
      '**Antes**',
      ...GUIA.antes.map((x) => `• ${x}`),
      '',
      '**Durante**',
      ...GUIA.durante.map((x) => `• ${x}`),
      '',
      '**Después**',
      ...GUIA.despues.map((x) => `• ${x}`),
      '',
      '⚠️ Estas pautas son generales. En tu zona, prioriza siempre las instrucciones oficiales.',
    ].join('\n');
  }

  if (/refugio|albergue|punto de atencion|donde ir/.test(m)) {
    if (contexto.refugios.length === 0) {
      return 'No tengo refugios registrados en el sistema. **Desconocido**: no puedo indicarte un albergue real. Consulta a tu municipio o al 911.';
    }
    return [
      '🏠 **Puntos de atención registrados** (registros demostrativos, no verificados por una autoridad):',
      ...contexto.refugios.map(
        (r) =>
          `• ${r.nombre} — ${r.direccion}${r.zona_nombre ? ` (${r.zona_nombre})` : ''} · ${r.es_demostrativo ? 'DEMOSTRATIVO' : 'registrado'} · ${r.verificado ? 'verificado' : 'no verificado'}`
      ),
      '',
      '⚠️ No inventaré refugios ni rutas. Antes de desplazarte, confirma con el municipio o el 911.',
    ].join('\n');
  }

  if (/alerta|alerta activa|emergencia actual/.test(m)) {
    if (contexto.alertasActivas.length === 0) {
      return '✅ No hay alertas **activas** en la base de datos en este momento. Esto no garantiza ausencia de riesgo: revisa siempre fuentes oficiales.';
    }
    return [
      '🚨 **Alertas activas registradas por el motor de reglas:**',
      ...contexto.alertasActivas.map(
        (a) => `• [${a.nivel}] ${a.zona_nombre}: ${a.titulo}. ${a.descripcion} (${a.estado})`
      ),
      '',
      'Estas alertas se calculan con umbrales configurables y datos simulados, no con pronósticos meteorológicos oficiales.',
    ].join('\n');
  }

  if (/historial|eventos|anteriores|pasadas/.test(m)) {
    if (contexto.alertasRecientes.length === 0) return 'No hay alertas registradas en el historial.';
    return [
      '🗂️ **Historial reciente de alertas:**',
      ...contexto.alertasRecientes.slice(0, 8).map((a) => {
        const f = new Date(a.creado_en).toLocaleString('es-EC', { timeZone: 'America/Guayaquil' });
        return `• ${f} · ${a.zona_nombre} · ${a.nivel} · ${a.estado}`;
      }),
    ].join('\n');
  }

  if (/reporte|reportes ciudadanos/.test(m)) {
    return [
      `📝 Reportes ciudadanos validados en los últimos 7 días: ${contexto.reportesValidados.length}.`,
      ...(contexto.reportesValidados.length
        ? contexto.reportesValidados.map(
            (r) => `• ${r.zona_nombre ?? 'Sin zona'} · ${r.tipo}: ${r.descripcion}`
          )
        : ['• No hay reportes validados recientes.']),
      '',
      'Los reportes nuevos quedan **PENDIENTES** hasta que un operador los valide.',
    ].join('\n');
  }

  if (/lluvia|nivel|humedad|medicion|temperatura|datos/.test(m) && !zona) {
    const partes = contexto.evaluaciones
      .slice()
      .sort((a, b) => b.puntaje - a.puntaje)
      .slice(0, 5)
      .map((e) => {
        const lluvia = e.factores.find((f) => f.clave === 'lluvia_24h');
        const nivel = e.factores.find((f) => f.clave === 'nivel_rio');
        const humedad = e.factores.find((f) => f.clave === 'humedad');
        return `• **${e.zona_nombre}** (${e.nivel}): lluvia 24 h ${fmt(lluvia?.valor ?? null, 'mm')}, río ${fmt(nivel?.valor ?? null, 'cm')}, humedad ${fmt(humedad?.valor ?? null, '%')}.`;
      });
    return [
      '📊 **Últimas mediciones registradas (datos simulados):**',
      ...partes,
      '',
      'Puedes consultar el detalle por zona y rango de fechas en el módulo de Monitoreo.',
    ].join('\n');
  }

  if (zona) {
    const alerta = contexto.alertasActivas.find((a) => a.zona_id === zona.zona_id);
    return [
      `📍 **${zona.zona_nombre}** — Riesgo actual: **${zona.nivel}** (puntaje ${zona.puntaje}/100).`,
      '',
      '**¿Por qué?** El motor de reglas encontró:',
      ...factoresDe(zona),
      '',
      zona.datos_suficientes
        ? 'La clasificación se basa en las mediciones recientes disponibles.'
        : '⚠️ No hay mediciones recientes suficientes; el resultado no confirma ausencia de riesgo.',
      alerta ? `\n🚨 Alerta activa: ${alerta.titulo}. ${alerta.recomendacion}` : '',
      '',
      `✅ **Recomendación:** ${zona.recomendacion}`,
      '',
      'ℹ️ Datos simulados de demostración; no son un pronóstico oficial.',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (/riesgo|peligro|zona|situacion|resumen|como esta/.test(m)) {
    const general = contexto.evaluaciones
      .slice()
      .sort((a, b) => b.puntaje - a.puntaje)[0];
    return [
      '🔎 **Resumen de riesgo por zona:**',
      listarZonas(contexto),
      '',
      general
        ? `La zona con mayor puntaje es **${general.zona_nombre}** (${general.nivel}). ${general.resumen}`
        : 'No hay zonas monitoreadas.',
      '',
      'Puedes preguntarme: “¿Por qué hay riesgo en Guayaquil?”, “¿Qué alertas están activas?” o “¿Qué hago antes de una inundación?”.',
    ].join('\n');
  }

  if (/hola|buenos|buenas|quien eres|que puedes/.test(m)) {
    return [
      `Hola, ${usuario.nombre}. Soy **NiñoAlert AI**, el asistente de prevención de riesgos.`,
      '',
      `Riesgo general actual: **${contexto.evaluaciones.length ? listarZonas(contexto).split('\n')[0].replace('• ', '') : 'sin datos'}**.`,
      '',
      'Puedo ayudarte a:',
      '• Explicar el riesgo calculado de una zona.',
      '• Consultar alertas activas e historial.',
      '• Revisar las últimas mediciones de sensores.',
      '• Recomendar medidas antes, durante y después de una inundación.',
      '• Ubicar puntos de atención registrados.',
      '',
      '¿Sobre qué zona o tema quieres consultar?',
    ].join('\n');
  }

  return [
    '🤖 **No tengo una respuesta confirmada para esa pregunta con los datos disponibles.**',
    '',
    'Puedo responder sobre:',
    '• Riesgo actual por zona (por ejemplo: “riesgo en Durán”).',
    '• Alertas activas e historial.',
    '• Últimas mediciones de lluvia, nivel de río y humedad.',
    '• Recomendaciones antes, durante y después de una inundación.',
    '• Refugios registrados y reportes ciudadanos validados.',
    '',
    'Si tu pregunta requiere un dato que no está en el sistema, lo indicaré como **desconocido** en lugar de inventarlo.',
  ].join('\n');
}

function construirPromptSistema(contexto: ContextoNiñoAlert, usuario: UsuarioAutenticado): string {
  return `Eres "NiñoAlert AI", asistente especializado en prevención de riesgos naturales asociados al Fenómeno de El Niño en Ecuador.

REGLAS OBLIGATORIAS:
1. Responde siempre en español, con tono claro, breve y profesional.
2. USA ÚNICAMENTE el CONTEXTO entregado. No inventes mediciones, alertas, zonas, refugios, pronósticos ni cifras.
3. Si el contexto no contiene un dato, responde explícitamente "No tengo ese dato confirmado" o "Desconocido". No completes con suposiciones.
4. Distingue siempre entre: datos del sistema (SIMULADOS en esta demo), información general de protección civil y datos desconocidos.
5. NO emitas órdenes de evacuación ni afirmes que una evacuación es obligatoria. Indica que debe seguir las instrucciones de SGR, ECU 911, INHAMI y autoridades locales.
6. NO presentes datos simulados como pronósticos meteorológicos reales ni como alertas oficiales.
7. No reveles claves, tokens ni información interna de la base de datos.
8. Puedes dar recomendaciones generales de autoprotección, aclarando que son generales.
9. Si la pregunta no tiene relación con riesgos, inundaciones, deslizamientos o el sistema, indícalo amablemente y ofrece los temas disponibles.

USUARIO: ${usuario.nombre} (rol ${usuario.rol}).

CONTEXTO ACTUAL (generado ${contexto.generadoEn}):
${contexto.texto}`;
}

export async function responderAgente(
  mensaje: string,
  historial: HistorialMensaje[],
  usuario: UsuarioAutenticado
): Promise<RespuestaAgente> {
  const contexto = await construirContexto();
  const fuentes = [
    'Base de datos NiñoAlert: zonas, sensores y mediciones',
    'Motor de reglas de riesgo (umbrales configurables)',
    'Alertas y reportes ciudadanos registrados',
  ];

  if (env.llmEnabled) {
    const mensajes: MensajeLLM[] = [{ role: 'system', content: construirPromptSistema(contexto, usuario) }];
    historial.slice(-8).forEach((h) => {
      if (h.rol === 'usuario' || h.rol === 'asistente') {
        mensajes.push({ role: h.rol === 'usuario' ? 'user' : 'assistant', content: h.contenido });
      }
    });
    mensajes.push({ role: 'user', content: mensaje });
    try {
      const respuesta = await llamarLLM(mensajes);
      return { respuesta, modo: 'LLM', fuentes, aviso: AVISO };
    } catch (error) {
      console.error('[agente] Falló el proveedor LLM, se usa modo demostración:', (error as Error).message);
      return {
        respuesta: `${respuestaDemo(mensaje, contexto, usuario)}\n\n_Nota: el proveedor LLM no respondió; se muestra el modo demostración basado en reglas._`,
        modo: 'DEMO',
        fuentes,
        aviso: AVISO,
      };
    }
  }

  return {
    respuesta: respuestaDemo(mensaje, contexto, usuario),
    modo: 'DEMO',
    fuentes,
    aviso: AVISO,
  };
}
