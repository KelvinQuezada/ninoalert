export type NivelRiesgo = 'VERDE' | 'AMARILLO' | 'NARANJA' | 'ROJO';
export type Rol = 'ADMINISTRADOR' | 'OPERADOR' | 'CIUDADANO';

export interface Usuario {
  id: string;
  nombre: string;
  correo: string;
  telefono?: string | null;
  rol: Rol;
  activo?: boolean;
  ultimo_acceso?: string | null;
  creado_en?: string;
}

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

export interface Zona {
  id: string;
  nombre: string;
  descripcion?: string;
  provincia: string;
  canton?: string;
  latitud: number;
  longitud: number;
  radio_km: number;
  umbrales: Record<string, [number, number, number]>;
  activa: boolean;
  sensores_count?: number;
  sensores_activos?: number;
  ultima_alerta?: { id: string; nivel: NivelRiesgo; estado: string; titulo: string; creado_en: string } | null;
  riesgo?: EvaluacionRiesgo | null;
  creado_en?: string;
}

export interface Sensor {
  id: string;
  codigo: string;
  nombre: string;
  tipo: 'LLUVIA' | 'NIVEL_AGUA' | 'HUMEDAD_SUELO' | 'TEMPERATURA' | 'MULTISENSOR';
  zona_id: string;
  zona_nombre?: string;
  latitud: number;
  longitud: number;
  estado: 'ACTIVO' | 'INACTIVO' | 'MANTENIMIENTO';
  es_simulado: boolean;
  ultima_lectura: string | null;
  device_id?: string | null;
  ultimo_contacto?: string | null;
  dispositivo_activo?: boolean | null;
}

export interface Medicion {
  id: number;
  sensor_id: string;
  zona_id: string;
  precipitacion_mm: number | null;
  nivel_agua_cm: number | null;
  humedad_suelo_pct: number | null;
  temperatura_c: number | null;
  fuente: 'SENSOR' | 'SIMULADOR' | 'MANUAL';
  registrado_en: string;
  sensor_nombre?: string;
  sensor_codigo?: string;
  sensor_tipo?: string;
  zona_nombre?: string;
}

export interface Alerta {
  id: string;
  zona_id: string;
  zona_nombre?: string;
  nivel: NivelRiesgo;
  titulo: string;
  descripcion: string;
  recomendacion: string;
  estado: 'ACTIVA' | 'RECONOCIDA' | 'RESUELTA';
  medicion_id: number | null;
  puntaje: number;
  factores: FactorRiesgo[] | string;
  origen: 'MOTOR' | 'MANUAL';
  creado_en: string;
  actualizado_en: string;
  resuelta_en: string | null;
}

export interface Reporte {
  id: string;
  usuario_id: string;
  usuario_nombre?: string;
  zona_id: string | null;
  zona_nombre?: string | null;
  tipo: 'INUNDACION' | 'DESBORDAMIENTO' | 'DESLIZAMIENTO' | 'CALLE_BLOQUEADA' | 'OTRO';
  descripcion: string;
  latitud: number;
  longitud: number;
  foto_url: string | null;
  estado: 'PENDIENTE' | 'VALIDADO' | 'RECHAZADO';
  revisor_nombre?: string | null;
  comentario_revision?: string | null;
  creado_en: string;
  revisado_en?: string | null;
}

export interface Refugio {
  id: string;
  nombre: string;
  direccion: string;
  zona_id: string | null;
  zona_nombre?: string | null;
  latitud: number;
  longitud: number;
  capacidad: number | null;
  telefono: string | null;
  verificado: boolean;
  es_demostrativo: boolean;
  activo: boolean;
}

export interface SeriePunto {
  hora: string;
  valor: number;
}

export type ConfianzaPrediccion = 'ALTA' | 'MEDIA' | 'BAJA';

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
  anticipacion: {
    aplica: boolean;
    horas: number | null;
    nivel: 'NARANJA' | 'ROJO' | null;
    puntos: number;
    peso: number;
  };
  es_demostracion: boolean;
}

export interface DashboardData {
  kpis: {
    sensoresTotal: number;
    sensoresActivos: number;
    sensoresSimulados: number;
    alertasTotal: number;
    alertasActivas: number;
    alertasCriticas: number;
    zonasTotal: number;
    nivelGeneral: NivelRiesgo;
    precipitacion24h: number;
    nivelRioMax: number | null;
    humedadPromedio: number | null;
  };
  alertasPorNivel: Record<string, number>;
  evaluaciones: EvaluacionRiesgo[];
  series: {
    lluvia: SeriePunto[];
    nivel: SeriePunto[];
    humedad: SeriePunto[];
  };
  historialAlertas: Array<{ dia: string; AMARILLO: number; NARANJA: number; ROJO: number }>;
  ultimasAlertas: Alerta[];
  actualizadoEn: string;
}

export interface Conversacion {
  id: string;
  titulo: string;
  creado_en: string;
  actualizado_en: string;
  ultimo_mensaje: string | null;
}

export interface MensajeChat {
  id: number;
  rol: 'usuario' | 'asistente' | 'sistema';
  contenido: string;
  modo?: 'DEMO' | 'LLM';
  metadatos?: { fuentes?: string[]; aviso?: string };
  creado_en: string;
}

export interface EstadoIA {
  modo: 'DEMO' | 'LLM';
  modelo: string;
  proveedorConfigurado: boolean;
  descripcion: string;
}

export interface EstadisticasAdmin {
  usuarios: { total: number; activos: number };
  reportes: { total: number; pendientes: number; validados: number };
  mediciones: { total: number; hoy: number };
  alertas: { total: number; activas: number };
  zonas: { total: number };
  sensores: { total: number; activos: number };
  topZonas: Array<{ nombre: string; alertas: number }>;
}

export interface RegistroAuditoria {
  id: number;
  usuario_nombre?: string | null;
  accion: string;
  entidad?: string | null;
  entidad_id?: string | null;
  detalle?: Record<string, unknown>;
  ip?: string | null;
  creado_en: string;
}
