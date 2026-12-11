import axios from 'axios';
import type {
  Alerta,
  Conversacion,
  DashboardData,
  EstadoIA,
  EstadisticasAdmin,
  EvaluacionRiesgo,
  Medicion,
  MensajeChat,
  PrediccionZona,
  Refugio,
  RegistroAuditoria,
  Reporte,
  Sensor,
  Usuario,
  Zona,
} from '../types';

const baseURL = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
export const API_URL = baseURL;
export const SOCKET_URL =
  (import.meta.env.VITE_SOCKET_URL as string | undefined) ||
  (baseURL.startsWith('http') ? baseURL.replace(/\/api\/?$/, '') : 'http://localhost:4000');

export const api = axios.create({ baseURL, timeout: 30000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('ninoalert_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (respuesta) => respuesta,
  (error) => {
    const url = String(error?.config?.url ?? '');
    if (error?.response?.status === 401 && !url.includes('/auth/login')) {
      localStorage.removeItem('ninoalert_token');
      if (!window.location.pathname.startsWith('/login')) {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export function mensajeError(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { error?: string; detalles?: Array<{ campo: string; mensaje: string }> } | undefined;
    if (data?.error && data.detalles?.length) {
      return `${data.error}: ${data.detalles.map((d) => d.mensaje).join(', ')}`;
    }
    if (data?.error) return data.error;
    if (error.code === 'ERR_NETWORK') {
      return 'No se pudo conectar con el servidor. Verifica que el backend esté en ejecución.';
    }
    return error.message;
  }
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}

export interface LoginRespuesta {
  token: string;
  usuario: Usuario;
}

export const authApi = {
  login: (correo: string, contrasena: string) =>
    api.post<LoginRespuesta>('/auth/login', { correo, contrasena }).then((r) => r.data),
  registro: (datos: { nombre: string; correo: string; contrasena: string; telefono?: string }) =>
    api.post('/auth/registro', datos).then((r) => r.data),
  me: () => api.get<{ usuario: Usuario }>('/auth/me').then((r) => r.data.usuario),
  logout: () => api.post('/auth/logout').then((r) => r.data),
  recuperar: (correo: string) => api.post('/auth/recuperar', { correo }).then((r) => r.data),
  restablecer: (token: string, contrasena: string) =>
    api.post('/auth/restablecer', { token, contrasena }).then((r) => r.data),
};

export const dashboardApi = {
  resumen: () => api.get<DashboardData>('/dashboard/resumen').then((r) => r.data),
};

export const zonasApi = {
  listar: (riesgo = true) =>
    api.get<{ zonas: Zona[] }>('/zonas', { params: { riesgo } }).then((r) => r.data.zonas),
  obtener: (id: string) => api.get<{ zona: Zona; sensores: Sensor[]; riesgo: EvaluacionRiesgo | null }>(`/zonas/${id}`).then((r) => r.data),
  crear: (datos: Record<string, unknown>) => api.post<{ zona: Zona }>('/zonas', datos).then((r) => r.data.zona),
  actualizar: (id: string, datos: Record<string, unknown>) =>
    api.put<{ zona: Zona }>(`/zonas/${id}`, datos).then((r) => r.data.zona),
  desactivar: (id: string) => api.delete(`/zonas/${id}`).then((r) => r.data),
  umbrales: (id: string, umbrales: Record<string, [number, number, number]>) =>
    api.put(`/zonas/${id}/umbrales`, umbrales).then((r) => r.data),
};

export const sensoresApi = {
  listar: () => api.get<{ sensores: Sensor[] }>('/sensores').then((r) => r.data.sensores),
  crear: (datos: Record<string, unknown>) =>
    api
      .post<{ sensor: Sensor; deviceId: string; deviceToken: string; nota: string }>('/sensores', datos)
      .then((r) => r.data),
  actualizar: (id: string, datos: Record<string, unknown>) => api.put(`/sensores/${id}`, datos).then((r) => r.data),
  regenerarToken: (id: string) =>
    api.post<{ deviceId: string; deviceToken: string }>(`/sensores/${id}/token`).then((r) => r.data),
  desactivar: (id: string) => api.delete(`/sensores/${id}`).then((r) => r.data),
};

export const medicionesApi = {
  listar: (params: Record<string, unknown>) =>
    api.get<{ mediciones: Medicion[] }>('/mediciones', { params }).then((r) => r.data.mediciones),
  crear: (datos: Record<string, unknown>) => api.post('/mediciones', datos).then((r) => r.data),
  evaluar: () => api.post('/mediciones/evaluar').then((r) => r.data),
};

export const alertasApi = {
  listar: (params: Record<string, unknown>) =>
    api.get<{ alertas: Alerta[] }>('/alertas', { params }).then((r) => r.data.alertas),
  cambiarEstado: (id: string, estado: string) =>
    api.patch<{ alerta: Alerta }>(`/alertas/${id}/estado`, { estado }).then((r) => r.data.alerta),
};

export const riesgoApi = {
  evaluar: () => api.post('/riesgo/evaluar').then((r) => r.data),
  zonas: () => api.get<{ evaluaciones: EvaluacionRiesgo[] }>('/riesgo/zonas').then((r) => r.data.evaluaciones),
  zona: (id: string) => api.get<{ evaluacion: EvaluacionRiesgo }>(`/riesgo/zona/${id}`).then((r) => r.data.evaluacion),
  predicciones: () =>
    api.get<{ predicciones: PrediccionZona[] }>('/riesgo/predicciones').then((r) => r.data.predicciones),
  prediccion: (id: string) =>
    api.get<{ prediccion: PrediccionZona }>(`/riesgo/prediccion/${id}`).then((r) => r.data.prediccion),
};

export const reportesApi = {
  listar: (params: Record<string, unknown> = {}) =>
    api.get<{ reportes: Reporte[] }>('/reportes', { params }).then((r) => r.data.reportes),
  crear: (datos: Record<string, unknown>) => api.post('/reportes', datos).then((r) => r.data),
  revisar: (id: string, estado: 'VALIDADO' | 'RECHAZADO', comentario?: string) =>
    api.patch(`/reportes/${id}/revision`, { estado, comentario }).then((r) => r.data),
};

export const refugiosApi = {
  listar: () => api.get<{ refugios: Refugio[] }>('/refugios').then((r) => r.data.refugios),
};

export const chatApi = {
  estado: () => api.get<EstadoIA>('/chat/estado').then((r) => r.data),
  enviar: (mensaje: string, conversacionId?: string) =>
    api
      .post<{ conversacionId: string; mensaje: MensajeChat; modo: 'DEMO' | 'LLM'; fuentes: string[]; aviso: string }>(
        '/chat',
        { mensaje, conversacionId }
      )
      .then((r) => r.data),
  conversaciones: () =>
    api.get<{ conversaciones: Conversacion[] }>('/chat/conversaciones').then((r) => r.data.conversaciones),
  mensajes: (id: string) =>
    api.get<{ mensajes: MensajeChat[] }>(`/chat/conversaciones/${id}`).then((r) => r.data.mensajes),
  eliminar: (id: string) => api.delete(`/chat/conversaciones/${id}`).then((r) => r.data),
};

export const iotApi = {
  simular: () => api.post('/iot/simular').then((r) => r.data),
};

export const adminApi = {
  usuarios: (params: Record<string, unknown> = {}) =>
    api.get<{ usuarios: Usuario[] }>('/admin/usuarios', { params }).then((r) => r.data.usuarios),
  actualizarUsuario: (id: string, datos: Record<string, unknown>) =>
    api.patch(`/admin/usuarios/${id}`, datos).then((r) => r.data),
  auditoria: (limite = 100, offset = 0) =>
    api
      .get<{ registros: RegistroAuditoria[]; total: number }>('/admin/auditoria', { params: { limite, offset } })
      .then((r) => r.data),
  estadisticas: () => api.get<EstadisticasAdmin>('/admin/estadisticas').then((r) => r.data),
  configuracion: () => api.get('/admin/configuracion').then((r) => r.data.configuraciones),
};
