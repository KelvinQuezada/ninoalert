export class HttpError extends Error {
  public status: number;
  public codigo: string;
  public detalles?: unknown;

  constructor(status: number, mensaje: string, codigo = 'ERROR', detalles?: unknown) {
    super(mensaje);
    this.status = status;
    this.codigo = codigo;
    this.detalles = detalles;
  }
}

export class NoEncontrado extends HttpError {
  constructor(mensaje = 'Recurso no encontrado') {
    super(404, mensaje, 'NO_ENCONTRADO');
  }
}

export class NoAutorizado extends HttpError {
  constructor(mensaje = 'No autorizado') {
    super(401, mensaje, 'NO_AUTORIZADO');
  }
}

export class Prohibido extends HttpError {
  constructor(mensaje = 'No tienes permisos para esta acción') {
    super(403, mensaje, 'PROHIBIDO');
  }
}

export class SolicitudInvalida extends HttpError {
  constructor(mensaje: string, detalles?: unknown) {
    super(400, mensaje, 'SOLICITUD_INVALIDA', detalles);
  }
}
