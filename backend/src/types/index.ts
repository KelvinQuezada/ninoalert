export type NivelRiesgo = 'VERDE' | 'AMARILLO' | 'NARANJA' | 'ROJO';
export type RolNombre = 'ADMINISTRADOR' | 'OPERADOR' | 'CIUDADANO';
export type EstadoAlerta = 'ACTIVA' | 'RECONOCIDA' | 'RESUELTA';

export interface UsuarioAutenticado {
  id: string;
  nombre: string;
  correo: string;
  rol: RolNombre;
}

declare global {
  namespace Express {
    interface Request {
      usuario?: UsuarioAutenticado;
    }
  }
}

export {};
