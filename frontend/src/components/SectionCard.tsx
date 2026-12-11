import { Box, Card, CardContent, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export function SectionCard({
  titulo,
  subtitulo,
  accion,
  children,
  sinPadding = false,
  sx,
}: {
  titulo?: string;
  subtitulo?: string;
  accion?: ReactNode;
  children: ReactNode;
  sinPadding?: boolean;
  sx?: object;
}) {
  return (
    <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', ...sx }}>
      {(titulo || accion) && (
        <Box
          sx={{
            px: 2.4,
            pt: 2.1,
            pb: 1.4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 2,
            flexWrap: 'wrap',
          }}
        >
          <Box>
            {titulo && (
              <Typography sx={{ fontWeight: 800, fontSize: '1rem', color: '#0B2545', letterSpacing: '-.01em' }}>
                {titulo}
              </Typography>
            )}
            {subtitulo && (
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                {subtitulo}
              </Typography>
            )}
          </Box>
          {accion}
        </Box>
      )}
      <CardContent
        sx={{
          p: sinPadding ? 0 : 2.4,
          pt: titulo ? 0.6 : 2.4,
          flexGrow: 1,
          '&:last-child': { pb: sinPadding ? 0 : 2.4 },
        }}
      >
        {children}
      </CardContent>
    </Card>
  );
}
