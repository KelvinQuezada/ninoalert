import { Box, Card, CardContent, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export function StatCard({
  icono,
  etiqueta,
  valor,
  unidad,
  detalle,
  color = '#0EA5E9',
  fondo = 'rgba(14,165,233,0.10)',
}: {
  icono: ReactNode;
  etiqueta: string;
  valor: ReactNode;
  unidad?: string;
  detalle?: string;
  color?: string;
  fondo?: string;
}) {
  return (
    <Card
      sx={{
        height: '100%',
        position: 'relative',
        overflow: 'hidden',
        transition: 'transform .2s ease, box-shadow .2s ease',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: '0 16px 36px rgba(11,42,74,0.10)',
        },
        '&::after': {
          content: '""',
          position: 'absolute',
          inset: 'auto 0 0 0',
          height: 3,
          background: color,
          opacity: 0.9,
        },
      }}
    >
      <CardContent sx={{ p: 2.2, '&:last-child': { pb: 2.2 } }}>
        <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700, letterSpacing: '.03em', textTransform: 'uppercase', fontSize: '.68rem' }}>
              {etiqueta}
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 0.6, mt: 0.6 }}>
              <Typography sx={{ fontSize: { xs: '1.5rem', md: '1.75rem' }, fontWeight: 800, color: '#0B2545', lineHeight: 1.1 }}>
                {valor}
              </Typography>
              {unidad && (
                <Typography sx={{ fontSize: '.8rem', fontWeight: 700, color: 'text.secondary' }}>{unidad}</Typography>
              )}
            </Box>
          </Box>
          <Box
            sx={{
              width: 42,
              height: 42,
              borderRadius: 2.5,
              display: 'grid',
              placeItems: 'center',
              background: fondo,
              color,
              flexShrink: 0,
              '& svg': { fontSize: 22 },
            }}
          >
            {icono}
          </Box>
        </Box>
        {detalle && (
          <Typography variant="caption" sx={{ display: 'block', mt: 1.2, color: 'text.secondary', fontWeight: 500 }}>
            {detalle}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
}
