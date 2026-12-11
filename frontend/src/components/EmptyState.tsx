import { Box, Typography } from '@mui/material';
import InboxRoundedIcon from '@mui/icons-material/InboxRounded';
import type { ReactNode } from 'react';

export function EmptyState({
  titulo = 'Sin información',
  descripcion,
  icono,
  accion,
}: {
  titulo?: string;
  descripcion?: string;
  icono?: ReactNode;
  accion?: ReactNode;
}) {
  return (
    <Box sx={{ py: 5, px: 2, textAlign: 'center', color: 'text.secondary' }}>
      <Box
        sx={{
          width: 58,
          height: 58,
          borderRadius: 4,
          display: 'grid',
          placeItems: 'center',
          mx: 'auto',
          mb: 1.5,
          background: '#EEF5FC',
          color: '#7A97B5',
          '& svg': { fontSize: 30 },
        }}
      >
        {icono ?? <InboxRoundedIcon />}
      </Box>
      <Typography sx={{ fontWeight: 800, color: '#31506E', mb: 0.4 }}>{titulo}</Typography>
      {descripcion && <Typography variant="body2" sx={{ maxWidth: 440, mx: 'auto' }}>{descripcion}</Typography>}
      {accion && <Box sx={{ mt: 2 }}>{accion}</Box>}
    </Box>
  );
}
