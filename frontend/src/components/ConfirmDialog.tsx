import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
} from '@mui/material';
import type { ReactNode } from 'react';

export function ConfirmDialog({
  abierto,
  titulo,
  mensaje,
  textoConfirmar = 'Confirmar',
  color = 'primary',
  cargando = false,
  onCerrar,
  onConfirmar,
  children,
}: {
  abierto: boolean;
  titulo: string;
  mensaje?: string;
  textoConfirmar?: string;
  color?: 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info';
  cargando?: boolean;
  onCerrar: () => void;
  onConfirmar: () => void;
  children?: ReactNode;
}) {
  return (
    <Dialog open={abierto} onClose={onCerrar} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ fontWeight: 800 }}>{titulo}</DialogTitle>
      <DialogContent>
        {mensaje && <DialogContentText>{mensaje}</DialogContentText>}
        {children}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2.4 }}>
        <Button onClick={onCerrar} disabled={cargando} color="inherit">
          Cancelar
        </Button>
        <Button onClick={onConfirmar} variant="contained" color={color} disabled={cargando}>
          {textoConfirmar}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
