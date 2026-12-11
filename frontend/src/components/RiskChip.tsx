import { Box, Chip } from '@mui/material';
import type { NivelRiesgo } from '../types';
import { RIESGO_BG, RIESGO_COLOR, RIESGO_LABEL, RIESGO_TEXTO } from '../utils/riesgo';

export function RiskChip({
  nivel,
  etiquetaCompleta = false,
  size = 'small',
}: {
  nivel: NivelRiesgo;
  etiquetaCompleta?: boolean;
  size?: 'small' | 'medium';
}) {
  return (
    <Chip
      size={size}
      label={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8 }}>
          <Box
            sx={{
              width: 8,
              height: 8,
              borderRadius: '50%',
              background: RIESGO_COLOR[nivel],
              boxShadow: `0 0 0 3px ${RIESGO_BG[nivel]}`,
            }}
          />
          <span>{etiquetaCompleta ? RIESGO_LABEL[nivel] : nivel}</span>
        </Box>
      }
      sx={{
        background: RIESGO_BG[nivel],
        color: RIESGO_TEXTO[nivel],
        border: `1px solid ${RIESGO_COLOR[nivel]}33`,
        '& .MuiChip-label': { px: 1.2 },
      }}
    />
  );
}
