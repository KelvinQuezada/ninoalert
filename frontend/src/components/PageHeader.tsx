import { Box, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export function PageHeader({
  titulo,
  subtitulo,
  acciones,
}: {
  titulo: string;
  subtitulo?: string;
  acciones?: ReactNode;
}) {
  return (
    <Box
      sx={{
        display: 'flex',
        alignItems: { xs: 'flex-start', md: 'center' },
        justifyContent: 'space-between',
        flexDirection: { xs: 'column', md: 'row' },
        gap: 2,
        mb: 2.6,
      }}
    >
      <Box>
        <Typography variant="h4" sx={{ fontSize: { xs: '1.45rem', md: '1.75rem' }, lineHeight: 1.2 }}>
          {titulo}
        </Typography>
        {subtitulo && (
          <Typography sx={{ color: 'text.secondary', mt: 0.4, fontSize: '.9rem', maxWidth: 720 }}>
            {subtitulo}
          </Typography>
        )}
      </Box>
      {acciones && <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>{acciones}</Box>}
    </Box>
  );
}
