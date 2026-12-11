import bcrypt from 'bcryptjs';
import { query, pool } from './pool';
import { runMigrations } from './migrate';
import { evaluarZonaYAlertar } from '../services/alert.service';

// Generador pseudoaleatorio reproducible para datos de demostración.
let estadoRandom = 20260601;
function rnd(): number {
  estadoRandom = (estadoRandom * 1664525 + 1013904223) >>> 0;
  return estadoRandom / 4294967296;
}

function rango(min: number, max: number): number {
  return min + rnd() * (max - min);
}

const redondear = (n: number, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

interface ZonaDemo {
  nombre: string;
  descripcion: string;
  provincia: string;
  canton: string;
  latitud: number;
  longitud: number;
  radioKm: number;
  tormenta: number;
  nivelBase: number;
  umbrales: {
    lluvia_1h: [number, number, number];
    lluvia_24h: [number, number, number];
    nivel_rio: [number, number, number];
    humedad: [number, number, number];
    tendencia_nivel: [number, number, number];
  };
}

const ZONAS: ZonaDemo[] = [
  {
    nombre: 'Guayaquil · Zona Norte',
    descripcion: 'Zona urbana baja junto al estero Salado. Datos demostrativos.',
    provincia: 'Guayas', canton: 'Guayaquil',
    latitud: -2.155, longitud: -79.905, radioKm: 6,
    tormenta: 0.55, nivelBase: 78,
    umbrales: { lluvia_1h: [5, 15, 30], lluvia_24h: [30, 70, 120], nivel_rio: [100, 170, 250], humedad: [60, 75, 90], tendencia_nivel: [6, 15, 30] },
  },
  {
    nombre: 'Durán · Río Guayas',
    descripcion: 'Ribera del río Guayas con asentamientos en zona inundable. Datos demostrativos.',
    provincia: 'Guayas', canton: 'Durán',
    latitud: -2.171, longitud: -79.834, radioKm: 5,
    tormenta: 0.9, nivelBase: 95,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [35, 80, 130], nivel_rio: [110, 190, 270], humedad: [60, 78, 92], tendencia_nivel: [6, 16, 30] },
  },
  {
    nombre: 'Milagro · Río Milagro',
    descripcion: 'Zona agrícola próxima al río Milagro. Datos demostrativos.',
    provincia: 'Guayas', canton: 'Milagro',
    latitud: -2.134, longitud: -79.594, radioKm: 7,
    tormenta: 0.35, nivelBase: 55,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 110], nivel_rio: [80, 150, 230], humedad: [58, 72, 88], tendencia_nivel: [5, 14, 28] },
  },
  {
    nombre: 'Babahoyo · Río Babahoyo',
    descripcion: 'Ribera del río Babahoyo, históricamente afectada por crecidas. Datos demostrativos.',
    provincia: 'Los Ríos', canton: 'Babahoyo',
    latitud: -1.802, longitud: -79.534, radioKm: 6,
    tormenta: 0.78, nivelBase: 88,
    umbrales: { lluvia_1h: [5, 15, 30], lluvia_24h: [32, 75, 125], nivel_rio: [100, 180, 260], humedad: [60, 76, 90], tendencia_nivel: [6, 15, 28] },
  },
  {
    nombre: 'Esmeraldas · Zona Costera',
    descripcion: 'Franja costera expuesta a lluvias intensas. Datos demostrativos.',
    provincia: 'Esmeraldas', canton: 'Esmeraldas',
    latitud: 0.968, longitud: -79.652, radioKm: 6,
    tormenta: 0.5, nivelBase: 60,
    umbrales: { lluvia_1h: [6, 16, 34], lluvia_24h: [35, 80, 135], nivel_rio: [90, 160, 240], humedad: [62, 78, 92], tendencia_nivel: [6, 16, 32] },
  },
  {
    nombre: 'Manta · Zona Urbana',
    descripcion: 'Área urbana con drenajes pluviales limitados. Datos demostrativos.',
    provincia: 'Manabí', canton: 'Manta',
    latitud: -0.967, longitud: -80.709, radioKm: 5,
    tormenta: 0.18, nivelBase: 40,
    umbrales: { lluvia_1h: [4, 12, 25], lluvia_24h: [25, 55, 95], nivel_rio: [60, 120, 200], humedad: [55, 70, 86], tendencia_nivel: [5, 12, 25] },
  },
  {
    nombre: 'Portoviejo · Río Portoviejo',
    descripcion: 'Cuenca baja del río Portoviejo. Datos demostrativos.',
    provincia: 'Manabí', canton: 'Portoviejo',
    latitud: -1.054, longitud: -80.454, radioKm: 6,
    tormenta: 0.3, nivelBase: 52,
    umbrales: { lluvia_1h: [5, 13, 26], lluvia_24h: [28, 60, 100], nivel_rio: [70, 140, 220], humedad: [56, 72, 88], tendencia_nivel: [5, 13, 26] },
  },
  {
    nombre: 'Santo Domingo · Zona Rural',
    descripcion: 'Laderas y quebradas en zona rural. Datos demostrativos.',
    provincia: 'Santo Domingo de los Tsáchilas', canton: 'Santo Domingo',
    latitud: -0.253, longitud: -79.175, radioKm: 8,
    tormenta: 0.12, nivelBase: 45,
    umbrales: { lluvia_1h: [6, 15, 30], lluvia_24h: [35, 70, 115], nivel_rio: [70, 135, 210], humedad: [62, 78, 92], tendencia_nivel: [7, 16, 30] },
  },

  // ---------------- Sierra ----------------
  {
    nombre: 'Quito · Zona Norte',
    descripcion: 'Laderas y quebradas del norte de Quito. Datos demostrativos.',
    provincia: 'Pichincha', canton: 'Quito',
    latitud: -0.181, longitud: -78.468, radioKm: 9,
    tormenta: 0.42, nivelBase: 52,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 115], nivel_rio: [50, 100, 170], humedad: [58, 74, 90], tendencia_nivel: [5, 14, 28] },
  },
  {
    nombre: 'Cuenca · Río Tomebamba',
    descripcion: 'Ribera del río Tomebamba en la cuenca urbana. Datos demostrativos.',
    provincia: 'Azuay', canton: 'Cuenca',
    latitud: -2.900, longitud: -79.006, radioKm: 7,
    tormenta: 0.50, nivelBase: 62,
    umbrales: { lluvia_1h: [5, 15, 30], lluvia_24h: [32, 70, 120], nivel_rio: [70, 140, 210], humedad: [60, 76, 90], tendencia_nivel: [5, 14, 28] },
  },
  {
    nombre: 'Loja · Río Zamora',
    descripcion: 'Zona urbana junto al río Zamora. Datos demostrativos.',
    provincia: 'Loja', canton: 'Loja',
    latitud: -3.993, longitud: -79.204, radioKm: 6,
    tormenta: 0.45, nivelBase: 58,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 110], nivel_rio: [60, 120, 190], humedad: [58, 74, 90], tendencia_nivel: [5, 13, 26] },
  },
  {
    nombre: 'Ambato · Río Ambato',
    descripcion: 'Cuenca del río Ambato y zonas agrícolas. Datos demostrativos.',
    provincia: 'Tungurahua', canton: 'Ambato',
    latitud: -1.249, longitud: -78.617, radioKm: 6,
    tormenta: 0.55, nivelBase: 68,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [35, 80, 130], nivel_rio: [80, 150, 230], humedad: [60, 78, 92], tendencia_nivel: [6, 15, 30] },
  },
  {
    nombre: 'Riobamba · Río Chibunga',
    descripcion: 'Ribera del río Chibunga en la sierra central. Datos demostrativos.',
    provincia: 'Chimborazo', canton: 'Riobamba',
    latitud: -1.664, longitud: -78.655, radioKm: 7,
    tormenta: 0.38, nivelBase: 52,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 115], nivel_rio: [60, 125, 195], humedad: [58, 74, 90], tendencia_nivel: [5, 14, 28] },
  },
  {
    nombre: 'Latacunga · Río Cutuchi',
    descripcion: 'Zona cercana al río Cutuchi y al volcán Cotopaxi. Datos demostrativos.',
    provincia: 'Cotopaxi', canton: 'Latacunga',
    latitud: -0.935, longitud: -78.616, radioKm: 7,
    tormenta: 0.52, nivelBase: 60,
    umbrales: { lluvia_1h: [6, 15, 30], lluvia_24h: [32, 72, 120], nivel_rio: [70, 135, 210], humedad: [60, 76, 92], tendencia_nivel: [6, 15, 30] },
  },
  {
    nombre: 'Ibarra · Río Tahuando',
    descripcion: 'Zona urbana y agrícola junto al río Tahuando. Datos demostrativos.',
    provincia: 'Imbabura', canton: 'Ibarra',
    latitud: 0.339, longitud: -78.122, radioKm: 6,
    tormenta: 0.40, nivelBase: 55,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 110], nivel_rio: [55, 110, 180], humedad: [58, 74, 90], tendencia_nivel: [5, 13, 26] },
  },
  {
    nombre: 'Tulcán · Río Bobo',
    descripcion: 'Frontera norte, laderas y quebradas. Datos demostrativos.',
    provincia: 'Carchi', canton: 'Tulcán',
    latitud: 0.812, longitud: -77.717, radioKm: 5,
    tormenta: 0.35, nivelBase: 50,
    umbrales: { lluvia_1h: [5, 13, 26], lluvia_24h: [28, 60, 105], nivel_rio: [50, 100, 170], humedad: [56, 72, 88], tendencia_nivel: [5, 13, 26] },
  },
  {
    nombre: 'Azogues · Río Burgay',
    descripcion: 'Cuenca del río Burgay en Cañar. Datos demostrativos.',
    provincia: 'Cañar', canton: 'Azogues',
    latitud: -2.740, longitud: -78.849, radioKm: 6,
    tormenta: 0.42, nivelBase: 55,
    umbrales: { lluvia_1h: [5, 14, 28], lluvia_24h: [30, 65, 112], nivel_rio: [55, 110, 180], humedad: [58, 74, 90], tendencia_nivel: [5, 14, 28] },
  },

  // ---------------- Costa ----------------
  {
    nombre: 'Machala · Río Jubones',
    descripcion: 'Zona bananera y urbana junto al río Jubones. Datos demostrativos.',
    provincia: 'El Oro', canton: 'Machala',
    latitud: -3.258, longitud: -79.955, radioKm: 7,
    tormenta: 0.62, nivelBase: 72,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [35, 78, 128], nivel_rio: [85, 155, 235], humedad: [60, 78, 92], tendencia_nivel: [6, 16, 30] },
  },
  {
    nombre: 'Quevedo · Río Quevedo',
    descripcion: 'Ribera del río Quevedo en zona agrícola. Datos demostrativos.',
    provincia: 'Los Ríos', canton: 'Quevedo',
    latitud: -1.029, longitud: -79.464, radioKm: 7,
    tormenta: 0.72, nivelBase: 82,
    umbrales: { lluvia_1h: [6, 16, 34], lluvia_24h: [35, 80, 135], nivel_rio: [90, 165, 245], humedad: [62, 78, 92], tendencia_nivel: [6, 16, 32] },
  },
  {
    nombre: 'Salinas · Zona Costera',
    descripcion: 'Franja costera con drenajes limitados. Datos demostrativos.',
    provincia: 'Santa Elena', canton: 'Salinas',
    latitud: -2.215, longitud: -80.951, radioKm: 5,
    tormenta: 0.22, nivelBase: 35,
    umbrales: { lluvia_1h: [4, 12, 26], lluvia_24h: [25, 55, 95], nivel_rio: [40, 85, 140], humedad: [55, 70, 86], tendencia_nivel: [4, 12, 24] },
  },

  // ---------------- Amazonía ----------------
  {
    nombre: 'Lago Agrio · Río Aguarico',
    descripcion: 'Cuenca amazónica del río Aguarico. Datos demostrativos.',
    provincia: 'Sucumbíos', canton: 'Lago Agrio',
    latitud: 0.086, longitud: -76.895, radioKm: 8,
    tormenta: 0.62, nivelBase: 68,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [35, 80, 130], nivel_rio: [75, 145, 220], humedad: [62, 78, 92], tendencia_nivel: [6, 15, 30] },
  },
  {
    nombre: 'Puyo · Río Puyo',
    descripcion: 'Ribera del río Puyo en la Amazonía alta. Datos demostrativos.',
    provincia: 'Pastaza', canton: 'Puyo',
    latitud: -1.492, longitud: -78.003, radioKm: 7,
    tormenta: 0.78, nivelBase: 78,
    umbrales: { lluvia_1h: [7, 17, 34], lluvia_24h: [38, 85, 140], nivel_rio: [85, 160, 240], humedad: [64, 80, 94], tendencia_nivel: [6, 16, 32] },
  },
  {
    nombre: 'Tena · Río Tena',
    descripcion: 'Confluencia de ríos en la Amazonía. Datos demostrativos.',
    provincia: 'Napo', canton: 'Tena',
    latitud: -0.993, longitud: -77.813, radioKm: 7,
    tormenta: 0.85, nivelBase: 92,
    umbrales: { lluvia_1h: [7, 18, 36], lluvia_24h: [40, 90, 150], nivel_rio: [95, 175, 255], humedad: [66, 82, 94], tendencia_nivel: [7, 17, 34] },
  },
  {
    nombre: 'Coca · Río Napo',
    descripcion: 'Ribera del río Napo en Orellana. Datos demostrativos.',
    provincia: 'Orellana', canton: 'Francisco de Orellana',
    latitud: -0.463, longitud: -76.987, radioKm: 8,
    tormenta: 0.72, nivelBase: 86,
    umbrales: { lluvia_1h: [6, 17, 34], lluvia_24h: [38, 85, 140], nivel_rio: [90, 170, 250], humedad: [64, 80, 94], tendencia_nivel: [6, 16, 32] },
  },
  {
    nombre: 'Morona · Río Upano',
    descripcion: 'Río Upano y laderas amazónicas. Datos demostrativos.',
    provincia: 'Morona Santiago', canton: 'Macas',
    latitud: -2.308, longitud: -78.111, radioKm: 8,
    tormenta: 0.70, nivelBase: 74,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [36, 82, 135], nivel_rio: [80, 155, 235], humedad: [62, 78, 92], tendencia_nivel: [6, 16, 32] },
  },
  {
    nombre: 'Zamora · Río Zamora',
    descripcion: 'Amazonía sur, río Zamora y quebradas. Datos demostrativos.',
    provincia: 'Zamora Chinchipe', canton: 'Zamora',
    latitud: -4.069, longitud: -78.956, radioKm: 7,
    tormenta: 0.66, nivelBase: 68,
    umbrales: { lluvia_1h: [6, 16, 32], lluvia_24h: [35, 78, 130], nivel_rio: [70, 140, 215], humedad: [62, 78, 92], tendencia_nivel: [6, 15, 30] },
  },
];

const TIPOS_SENSOR = [
  { tipo: 'LLUVIA', sufijo: 'LLU', etiqueta: 'Sensor de lluvia' },
  { tipo: 'NIVEL_AGUA', sufijo: 'NIV', etiqueta: 'Sensor ultrasónico de nivel' },
  { tipo: 'HUMEDAD_SUELO', sufijo: 'HUM', etiqueta: 'Sensor de humedad de suelo' },
  { tipo: 'TEMPERATURA', sufijo: 'TMP', etiqueta: 'Sensor de temperatura' },
] as const;

interface SensorCreado {
  id: string;
  zonaId: string;
  tipo: string;
  codigo: string;
  nombre: string;
}

async function crearUsuario(
  nombre: string,
  correo: string,
  contrasena: string,
  rol: string,
  telefono: string
): Promise<string> {
  const existente = await query<{ id: string }>('SELECT id FROM usuarios WHERE correo = $1', [correo]);
  if (existente.rows[0]) return existente.rows[0].id;
  const hash = await bcrypt.hash(contrasena, 12);
  const { rows } = await query<{ id: string }>(
    `INSERT INTO usuarios (nombre, correo, contrasena_hash, telefono, rol_id)
     VALUES ($1,$2,$3,$4,(SELECT id FROM roles WHERE nombre = $5)) RETURNING id`,
    [nombre, correo, hash, telefono, rol]
  );
  return rows[0].id;
}

async function principal(): Promise<void> {
  console.log('[seed] Iniciando datos de demostración de NiñoAlert...');
  await runMigrations();

  const yaSembrado = await query('SELECT 1 FROM configuraciones WHERE clave = $1', ['demo_seed_aplicado']);
  if (yaSembrado.rowCount) {
    console.log('[seed] Datos base ya aplicados. Se completarán zonas, sensores, mediciones y refugios faltantes.');
  }

  const adminId = await crearUsuario('Administrador NiñoAlert', 'admin@ninoalert.ec', 'Admin123!', 'ADMINISTRADOR', '0990000001');
  const operadorId = await crearUsuario('Operador de Monitoreo', 'operador@ninoalert.ec', 'Operador123!', 'OPERADOR', '0990000002');
  const ciudadanoId = await crearUsuario('Ciudadano de Demostración', 'ciudadano@ninoalert.ec', 'Ciudadano123!', 'CIUDADANO', '0990000003');
  console.log('[seed] Usuarios de demostración creados (admin, operador y ciudadano).');

  const zonaIds = new Map<string, string>();
  for (const z of ZONAS) {
    const { rows } = await query<{ id: string }>(
      `INSERT INTO zonas (nombre, descripcion, provincia, canton, latitud, longitud, radio_km, umbrales)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (nombre) DO UPDATE SET descripcion = EXCLUDED.descripcion,
         umbrales = EXCLUDED.umbrales, actualizado_en = now()
       RETURNING id`,
      [z.nombre, z.descripcion, z.provincia, z.canton, z.latitud, z.longitud, z.radioKm, JSON.stringify(z.umbrales)]
    );
    zonaIds.set(z.nombre, rows[0].id);
  }
  console.log(`[seed] ${ZONAS.length} zonas monitoreadas.`);

  const sensores: SensorCreado[] = [];
  for (const z of ZONAS) {
    const zonaId = zonaIds.get(z.nombre)!;
    const prefijo = z.nombre.split(' ')[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '').slice(0, 3).toUpperCase();
    for (const t of TIPOS_SENSOR) {
      const codigo = `${prefijo}-${t.sufijo}-01`;
      const { rows } = await query<{ id: string }>(
        `INSERT INTO sensores (codigo, nombre, tipo, zona_id, latitud, longitud, es_simulado, estado)
         VALUES ($1,$2,$3,$4,$5,$6,TRUE,'ACTIVO')
         ON CONFLICT (codigo) DO UPDATE SET nombre = EXCLUDED.nombre, zona_id = EXCLUDED.zona_id
         RETURNING id`,
        [
          codigo,
          `${t.etiqueta} · ${z.canton}`,
          t.tipo,
          zonaId,
          redondear(z.latitud + rango(-0.012, 0.012), 6),
          redondear(z.longitud + rango(-0.012, 0.012), 6),
        ]
      );
      sensores.push({ id: rows[0].id, zonaId, tipo: t.tipo, codigo, nombre: `${t.etiqueta} · ${z.canton}` });

      const dispositivo = await query('SELECT 1 FROM dispositivos_iot WHERE sensor_id = $1', [rows[0].id]);
      if (!dispositivo.rowCount) {
        const token = `${codigo}-DEMO-${Math.random().toString(36).slice(2, 12)}`;
        const hash = await bcrypt.hash(token, 10);
        await query(
          `INSERT INTO dispositivos_iot (sensor_id, device_id, token_hash) VALUES ($1,$2,$3)`,
          [rows[0].id, codigo, hash]
        );
        await query('UPDATE sensores SET device_token_hash = $2 WHERE id = $1', [rows[0].id, hash]);
      }
    }
  }
  console.log(`[seed] ${sensores.length} sensores simulados con identidad IoT.`);

  // Mediciones históricas: 7 días, una lectura por hora y sensor.
  const medicionesPorSensor = await query<{ sensor_id: string; total: number }>(
    `SELECT s.id AS sensor_id, count(m.id)::int AS total
     FROM sensores s
     LEFT JOIN mediciones m ON m.sensor_id = s.id
     GROUP BY s.id`
  );
  const sensoresConMediciones = new Set(
    medicionesPorSensor.rows.filter((r) => r.total > 0).map((r) => r.sensor_id)
  );
  const sensoresSinMediciones = sensores.filter((s) => !sensoresConMediciones.has(s.id));
  const ahora = Date.now();
  const filas: unknown[][] = [];
  const HORAS = 168;
  if (sensoresSinMediciones.length === 0) {
    console.log('[seed] Omitiendo mediciones históricas: todos los sensores ya tienen registros.');
  } else {
  for (const sensor of sensoresSinMediciones) {
    const zona = ZONAS.find((z) => zonaIds.get(z.nombre) === sensor.zonaId)!;
    for (let i = 0; i < HORAS; i++) {
      const horasAtras = HORAS - i;
      const fecha = new Date(ahora - horasAtras * 3600_000);
      const oscilacion = 0.55 + 0.45 * Math.sin(horasAtras / 7 + Math.PI / 2);
      const intensidad = Math.max(0, Math.min(1, zona.tormenta * oscilacion + (rnd() - 0.5) * 0.12));
      const lluvia = intensidad > 0.34 ? redondear(intensidad * 8.2) : 0;
      const nivel = Math.max(
        15,
        Math.min(330, zona.nivelBase + zona.tormenta * 125 * oscilacion + (rnd() - 0.5) * 9)
      );
      const humedad = Math.max(25, Math.min(100, 48 + zona.tormenta * 38 + lluvia * 0.7 + (rnd() - 0.5) * 8));
      const temperatura = redondear(27.5 - zona.tormenta * 2.5 + Math.sin(horasAtras / 11) * 2.5 + (rnd() - 0.5) * 1.5);

      const base: unknown[] = [sensor.id, sensor.zonaId];
      switch (sensor.tipo) {
        case 'LLUVIA':
          filas.push([...base, lluvia, null, null, null, 'SIMULADOR', fecha]);
          break;
        case 'NIVEL_AGUA':
          filas.push([...base, null, redondear(nivel), null, null, 'SIMULADOR', fecha]);
          break;
        case 'HUMEDAD_SUELO':
          filas.push([...base, null, null, redondear(humedad), null, 'SIMULADOR', fecha]);
          break;
        default:
          filas.push([...base, null, null, null, temperatura, 'SIMULADOR', fecha]);
      }
    }
  }

  const porLote = 400;
  for (let i = 0; i < filas.length; i += porLote) {
    const lote = filas.slice(i, i + porLote);
    const valores: unknown[] = [];
    const marcadores = lote.map((fila, idx) => {
      const b = idx * 8;
      valores.push(...fila);
      return `($${b + 1},$${b + 2},$${b + 3},$${b + 4},$${b + 5},$${b + 6},$${b + 7},$${b + 8})`;
    });
    await query(
      `INSERT INTO mediciones
        (sensor_id, zona_id, precipitacion_mm, nivel_agua_cm, humedad_suelo_pct, temperatura_c, fuente, registrado_en)
       VALUES ${marcadores.join(',')}`,
      valores
    );
  }
  console.log(`[seed] ${filas.length} mediciones históricas simuladas para ${sensoresSinMediciones.length} sensor(es) nuevo(s).`);
  }

  // Refugios claramente marcados como demostrativos.
  const refugios = [
    ['Centro Comunitario Demostrativo Norte', 'Dirección ficticia de demostración, sector norte', 'Guayaquil · Zona Norte', -2.148, -79.902, 120],
    ['Escuela de Demo · Río Guayas', 'Registro demostrativo, no verificado por autoridades', 'Durán · Río Guayas', -2.176, -79.838, 200],
    ['Coliseo Demostrativo Babahoyo', 'Registro demostrativo, no usar como refugio real', 'Babahoyo · Río Babahoyo', -1.807, -79.528, 300],
    ['Casa Comunal Demostrativa Esmeraldas', 'Registro demostrativo, no verificado', 'Esmeraldas · Zona Costera', 0.962, -79.647, 80],
    ['Punto de Encuentro Demostrativo Manta', 'Ubicación ficticia de demostración', 'Manta · Zona Urbana', -0.960, -80.715, 100],
    ['Albergue Temporal Demostrativo Milagro', 'Registro demostrativo, no verificado', 'Milagro · Río Milagro', -2.128, -79.601, 150],
    ['Colegio Demostrativo La Carolina', 'Dirección ficticia de demostración, sector norte', 'Quito · Zona Norte', -0.185, -78.470, 250],
    ['Centro Comunitario Demostrativo Cuenca', 'Registro demostrativo, no verificado', 'Cuenca · Río Tomebamba', -2.897, -79.010, 180],
    ['Coliseo Demostrativo Ambato', 'Registro demostrativo, no usar como refugio real', 'Ambato · Río Ambato', -1.245, -78.620, 220],
    ['Punto de Encuentro Demostrativo Loja', 'Ubicación ficticia de demostración', 'Loja · Río Zamora', -3.995, -79.200, 150],
    ['Escuela Demostrativa Machala', 'Registro demostrativo, no verificado', 'Machala · Río Jubones', -3.260, -79.960, 160],
    ['Coliseo Demostrativo Quevedo', 'Registro demostrativo, no verificado', 'Quevedo · Río Quevedo', -1.030, -79.460, 200],
    ['Casa Comunal Demostrativa Puyo', 'Registro demostrativo, no verificado', 'Puyo · Río Puyo', -1.490, -78.005, 120],
    ['Albergue Demostrativo Tena', 'Registro demostrativo, no usar como refugio real', 'Tena · Río Tena', -0.990, -77.810, 140],
  ];
  let refugiosCreados = 0;
  for (const r of refugios) {
    const existe = await query('SELECT 1 FROM refugios WHERE nombre = $1', [r[0] as string]);
    if (existe.rowCount) continue;
    await query(
      `INSERT INTO refugios (nombre, direccion, zona_id, latitud, longitud, capacidad, verificado, es_demostrativo, activo)
       VALUES ($1,$2,$3,$4,$5,$6,FALSE,TRUE,TRUE)`,
      [r[0], r[1], zonaIds.get(r[2] as string) ?? null, r[3], r[4], r[5]]
    );
    refugiosCreados++;
  }
  console.log(`[seed] ${refugiosCreados} refugios DEMOSTRATIVOS nuevos (no verificados).`);

  // Reportes ciudadanos de ejemplo.
  const reportes = [
    ['INUNDACION', 'Acumulación de agua de aproximadamente 30 cm frente al mercado, dificulta el paso peatonal. Dato demostrativo.', 'Guayaquil · Zona Norte', -2.158, -79.907, 'VALIDADO'],
    ['DESBORDAMIENTO', 'El río se acerca al borde del malecón y el agua empieza a cubrir la vía. Reporte ficticio de demostración.', 'Babahoyo · Río Babahoyo', -1.805, -79.536, 'VALIDADO'],
    ['CALLE_BLOQUEADA', 'Árbol caído y cables sobre la calle tras la lluvia. Dato demostrativo.', 'Esmeraldas · Zona Costera', 0.965, -79.656, 'PENDIENTE'],
    ['DESLIZAMIENTO', 'Pequeño deslizamiento en una ladera, sin personas heridas. Reporte ficticio de demostración.', 'Santo Domingo · Zona Rural', -0.258, -79.171, 'PENDIENTE'],
    ['OTRO', 'Alcantarilla colapsada que genera encharcamiento. Dato demostrativo.', 'Manta · Zona Urbana', -0.970, -80.712, 'RECHAZADO'],
  ];
  for (const r of reportes) {
    const existente = await query('SELECT 1 FROM reportes_ciudadanos WHERE descripcion = $1', [r[1] as string]);
    if (existente.rowCount) continue;
    const estado = r[5] as string;
    await query(
      `INSERT INTO reportes_ciudadanos
        (usuario_id, zona_id, tipo, descripcion, latitud, longitud, estado, revisado_por, revisado_en, comentario_revision, creado_en)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10, now() - ($11 || ' hours')::interval)`,
      [
        ciudadanoId,
        zonaIds.get(r[2] as string) ?? null,
        r[0], r[1], r[3], r[4], estado,
        estado === 'PENDIENTE' ? null : operadorId,
        estado === 'PENDIENTE' ? null : new Date(),
        estado === 'RECHAZADO' ? 'Reporte demostrativo rechazado por falta de evidencia.' : estado === 'VALIDADO' ? 'Reporte demostrativo validado.' : null,
        String(Math.floor(rango(1, 60))),
      ]
    );
  }
  console.log(`[seed] ${reportes.length} reportes ciudadanos de ejemplo.`);

  // Alertas históricas resueltas con distintos niveles (datos demostrativos).
  const historicas: Array<{ zona: string; nivel: string; dias: number; titulo: string }> = [
    { zona: 'Guayaquil · Zona Norte', nivel: 'AMARILLO', dias: 6, titulo: 'Precaución por lluvias moderadas' },
    { zona: 'Durán · Río Guayas', nivel: 'NARANJA', dias: 5, titulo: 'Riesgo alto por crecida del río' },
    { zona: 'Milagro · Río Milagro', nivel: 'AMARILLO', dias: 4, titulo: 'Precaución por humedad saturada' },
    { zona: 'Babahoyo · Río Babahoyo', nivel: 'ROJO', dias: 3, titulo: 'Riesgo crítico por desbordamiento' },
    { zona: 'Esmeraldas · Zona Costera', nivel: 'NARANJA', dias: 2, titulo: 'Riesgo alto por lluvia acumulada' },
    { zona: 'Portoviejo · Río Portoviejo', nivel: 'AMARILLO', dias: 1, titulo: 'Precaución por incremento del nivel' },
  ];
  for (const h of historicas) {
    const zonaId = zonaIds.get(h.zona);
    if (!zonaId) continue;
    const alertaPrevia = await query('SELECT 1 FROM alertas WHERE zona_id = $1 AND titulo = $2', [zonaId, h.titulo]);
    if (alertaPrevia.rowCount) continue;
    const med = await query<{ id: string }>(
      'SELECT id FROM mediciones WHERE zona_id = $1 ORDER BY registrado_en DESC LIMIT 1',
      [zonaId]
    );
    await query(
      `INSERT INTO alertas
        (zona_id, nivel, titulo, descripcion, recomendacion, estado, medicion_id, puntaje, factores, origen, creado_en, resuelta_en)
       VALUES ($1,$2,$3,$4,$5,'RESUELTA',$6,$7,'[]','MOTOR',
               now() - ($8 || ' days')::interval, now() - ($8 || ' days')::interval + interval '3 hours')`,
      [
        zonaId,
        h.nivel,
        h.titulo,
        `Alerta histórica de demostración para ${h.zona}. Los valores fueron generados por el simulador.`,
        'Mantente atento a la información oficial y evita zonas bajas durante lluvias intensas.',
        med.rows[0]?.id ?? null,
        h.nivel === 'ROJO' ? 88 : h.nivel === 'NARANJA' ? 62 : 38,
        String(h.dias),
      ]
    );
  }
  console.log(`[seed] ${historicas.length} alertas históricas de distintos niveles.`);

  // Evaluación actual: genera las alertas activas coherentes con las mediciones.
  const alertasActivas = [];
  for (const z of ZONAS) {
    const zonaId = zonaIds.get(z.nombre)!;
    const r = await evaluarZonaYAlertar(zonaId);
    if (r.alerta) alertasActivas.push({ zona: z.nombre, nivel: r.evaluacion.nivel });
  }
  console.log(`[seed] Evaluación inicial del motor de riesgos. Alertas activas generadas: ${alertasActivas.length}.`);

  await query(
    `INSERT INTO configuraciones (clave, valor, descripcion)
     VALUES ('demo_seed_aplicado', $1, 'Marca de datos de demostración aplicados')
     ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now()`,
    [JSON.stringify({ fecha: new Date().toISOString(), usuarios: 3, zonas: ZONAS.length, sensores: sensores.length, mediciones: filas.length })]
  );

  await query(
    `INSERT INTO auditoria (usuario_id, accion, entidad, detalle)
     VALUES ($1,'APLICAR_SEED_DEMO','sistema',$2)`,
    [adminId, JSON.stringify({ zonas: ZONAS.length, sensores: sensores.length, mediciones: filas.length })]
  );

  console.log('[seed] Datos de demostración aplicados correctamente.');
  console.log('[seed] Usuarios: admin@ninoalert.ec / operador@ninoalert.ec / ciudadano@ninoalert.ec');
  console.log('[seed] Las contraseñas de demostración están documentadas en el README.');
}

principal()
  .then(async () => {
    await pool.end();
    process.exit(0);
  })
  .catch(async (error) => {
    console.error('[seed] Falló:', (error as Error).message);
    await pool.end();
    process.exit(1);
  });
