import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert, Snackbar } from '@mui/material';
import { io, type Socket } from 'socket.io-client';
import { SOCKET_URL } from '../services/api';
import type { Alerta, NivelRiesgo } from '../types';
import { useAuth } from './AuthContext';

export interface EventoRealtime {
  id: number;
  tipo: 'medicion' | 'alerta-nueva' | 'alerta-actualizada' | 'reporte' | 'simulador' | 'conectado';
  payload: unknown;
  fecha: number;
}

export interface Notificacion {
  id: string;
  titulo: string;
  mensaje: string;
  nivel: NivelRiesgo;
  fecha: string;
  leida: boolean;
}

interface SocketContexto {
  socket: Socket | null;
  conectado: boolean;
  ultimoEvento: EventoRealtime | null;
  notificaciones: Notificacion[];
  noLeidas: number;
  marcarLeidas: () => void;
  limpiarNotificaciones: () => void;
}

const SocketContext = createContext<SocketContexto | null>(null);

const SEVERIDAD: Record<NivelRiesgo, 'success' | 'warning' | 'error' | 'info'> = {
  VERDE: 'success',
  AMARILLO: 'warning',
  NARANJA: 'warning',
  ROJO: 'error',
};

export function SocketProvider({ children }: { children: ReactNode }) {
  const { token, usuario } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [conectado, setConectado] = useState(false);
  const [ultimoEvento, setUltimoEvento] = useState<EventoRealtime | null>(null);
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [toast, setToast] = useState<Notificacion | null>(null);
  const contador = useRef(0);

  const registrarEvento = useCallback((tipo: EventoRealtime['tipo'], payload: unknown) => {
    contador.current += 1;
    setUltimoEvento({ id: contador.current, tipo, payload, fecha: Date.now() });
  }, []);

  useEffect(() => {
    if (!token) {
      setSocket(null);
      setConectado(false);
      return;
    }
    const s = io(SOCKET_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelayMax: 8000,
    });
    setSocket(s);

    s.on('connect', () => {
      setConectado(true);
      registrarEvento('conectado', {});
    });
    s.on('disconnect', () => setConectado(false));

    s.on('medicion:nueva', (payload) => registrarEvento('medicion', payload));
    s.on('alerta:nueva', (payload: Alerta) => {
      registrarEvento('alerta-nueva', payload);
      const notificacion: Notificacion = {
        id: String(payload.id),
        titulo: payload.titulo || `Alerta ${payload.nivel}`,
        mensaje: payload.zona_nombre ? `${payload.zona_nombre}: ${payload.descripcion?.slice(0, 150)}` : payload.descripcion,
        nivel: payload.nivel,
        fecha: payload.creado_en ?? new Date().toISOString(),
        leida: false,
      };
      setNotificaciones((prev) => [notificacion, ...prev].slice(0, 30));
      setToast(notificacion);
    });
    s.on('alerta:actualizada', (payload) => registrarEvento('alerta-actualizada', payload));
    s.on('reporte:nuevo', (payload) => {
      registrarEvento('reporte', payload);
      if (usuario?.rol !== 'CIUDADANO') {
        setToast({
          id: `rep-${Date.now()}`,
          titulo: 'Nuevo reporte ciudadano',
          mensaje: 'Ingresa al módulo de Reportes para revisarlo.',
          nivel: 'AMARILLO',
          fecha: new Date().toISOString(),
          leida: false,
        });
      }
    });
    s.on('reporte:actualizado', (payload) => registrarEvento('reporte', payload));
    s.on('simulador:ciclo', (payload) => registrarEvento('simulador', payload));

    return () => {
      s.disconnect();
      setSocket(null);
      setConectado(false);
    };
  }, [token, usuario?.rol, registrarEvento]);

  const marcarLeidas = useCallback(() => {
    setNotificaciones((prev) => prev.map((n) => ({ ...n, leida: true })));
  }, []);

  const limpiarNotificaciones = useCallback(() => setNotificaciones([]), []);

  const noLeidas = notificaciones.filter((n) => !n.leida).length;

  const valor = useMemo(
    () => ({ socket, conectado, ultimoEvento, notificaciones, noLeidas, marcarLeidas, limpiarNotificaciones }),
    [socket, conectado, ultimoEvento, notificaciones, noLeidas, marcarLeidas, limpiarNotificaciones]
  );

  return (
    <SocketContext.Provider value={valor}>
      {children}
      <Snackbar
        open={Boolean(toast)}
        autoHideDuration={8000}
        onClose={() => setToast(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={() => setToast(null)}
          severity={toast ? SEVERIDAD[toast.nivel] : 'info'}
          variant="filled"
          sx={{ width: '100%', maxWidth: 440, alignItems: 'center', borderRadius: 3 }}
        >
          <strong>{toast?.titulo}</strong>
          <br />
          {toast?.mensaje}
        </Alert>
      </Snackbar>
    </SocketContext.Provider>
  );
}

export function useSocket(): SocketContexto {
  const contexto = useContext(SocketContext);
  if (!contexto) throw new Error('useSocket debe usarse dentro de SocketProvider');
  return contexto;
}
