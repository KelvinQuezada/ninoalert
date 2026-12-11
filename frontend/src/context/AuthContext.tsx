import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { authApi } from '../services/api';
import type { Usuario } from '../types';

const CLAVE_TOKEN = 'ninoalert_token';

interface AuthContexto {
  usuario: Usuario | null;
  token: string | null;
  cargando: boolean;
  iniciarSesion: (correo: string, contrasena: string) => Promise<Usuario>;
  registrar: (datos: { nombre: string; correo: string; contrasena: string; telefono?: string }) => Promise<void>;
  cerrarSesion: () => Promise<void>;
  recargarPerfil: () => Promise<void>;
  tieneRol: (...roles: Usuario['rol'][]) => boolean;
}

const AuthContext = createContext<AuthContexto | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(CLAVE_TOKEN));
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [cargando, setCargando] = useState(true);

  useEffect(() => {
    let activo = true;
    if (!token) {
      setUsuario(null);
      setCargando(false);
      return;
    }
    setCargando(true);
    authApi
      .me()
      .then((u) => {
        if (activo) setUsuario(u);
      })
      .catch(() => {
        localStorage.removeItem(CLAVE_TOKEN);
        if (activo) {
          setToken(null);
          setUsuario(null);
        }
      })
      .finally(() => {
        if (activo) setCargando(false);
      });
    return () => {
      activo = false;
    };
  }, [token]);

  const iniciarSesion = useCallback(async (correo: string, contrasena: string) => {
    const respuesta = await authApi.login(correo, contrasena);
    localStorage.setItem(CLAVE_TOKEN, respuesta.token);
    setToken(respuesta.token);
    setUsuario(respuesta.usuario);
    return respuesta.usuario;
  }, []);

  const registrar = useCallback(
    async (datos: { nombre: string; correo: string; contrasena: string; telefono?: string }) => {
      await authApi.registro(datos);
    },
    []
  );

  const cerrarSesion = useCallback(async () => {
    try {
      await authApi.logout();
    } catch {
      // El cierre de sesión local debe funcionar incluso sin conexión.
    }
    localStorage.removeItem(CLAVE_TOKEN);
    setToken(null);
    setUsuario(null);
  }, []);

  const recargarPerfil = useCallback(async () => {
    if (!token) return;
    const u = await authApi.me();
    setUsuario(u);
  }, [token]);

  const tieneRol = useCallback(
    (...roles: Usuario['rol'][]) => Boolean(usuario && roles.includes(usuario.rol)),
    [usuario]
  );

  const valor = useMemo(
    () => ({ usuario, token, cargando, iniciarSesion, registrar, cerrarSesion, recargarPerfil, tieneRol }),
    [usuario, token, cargando, iniciarSesion, registrar, cerrarSesion, recargarPerfil, tieneRol]
  );

  return <AuthContext.Provider value={valor}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContexto {
  const contexto = useContext(AuthContext);
  if (!contexto) throw new Error('useAuth debe usarse dentro de AuthProvider');
  return contexto;
}
