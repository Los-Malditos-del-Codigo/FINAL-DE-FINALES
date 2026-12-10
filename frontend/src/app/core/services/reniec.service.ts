import { Injectable } from '@angular/core';

export interface ResultadoDocumento {
  tipo: 'DNI' | 'RUC';
  documento: string;
  nombreCompleto: string;
  nombres?: string;
  apellidoPaterno?: string;
  apellidoMaterno?: string;
  direccion?: string;
  estado?: string;
}

@Injectable({ providedIn: 'root' })
export class ReniecService {
  /**
   * Consulta de documento deshabilitada: los formularios permiten ingreso manual.
   */
  async consultarDocumento(_raw: string): Promise<ResultadoDocumento | null> {
    return null;
  }

  async consultarDni(_dni: string): Promise<ResultadoDocumento | null> {
    return null;
  }

  async consultarRuc(_ruc: string): Promise<ResultadoDocumento | null> {
    return null;
  }
}
