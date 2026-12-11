import { Box, Typography } from '@mui/material';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';

export function Brand({ oscuro = true, compacto = false }: { oscuro?: boolean; compacto?: boolean }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.3 }}>
      <Box
        sx={{
          width: compacto ? 38 : 46,
          height: compacto ? 38 : 46,
          borderRadius: 2.6,
          display: 'grid',
          placeItems: 'center',
          background: 'linear-gradient(135deg, #0EA5E9 0%, #0369A1 55%, #0B2A4A 100%)',
          boxShadow: '0 8px 20px rgba(14,165,233,0.35)',
          flexShrink: 0,
        }}
      >
        <ShieldRoundedIcon sx={{ color: '#fff', fontSize: compacto ? 23 : 28 }} />
      </Box>
      <Box>
        <Typography
          sx={{
            fontWeight: 800,
            fontSize: compacto ? '1.15rem' : '1.35rem',
            color: oscuro ? '#fff' : '#0B2545',
            letterSpacing: '-.03em',
            lineHeight: 1.05,
          }}
        >
          Niño<span style={{ color: '#38BDF8' }}>Alert</span>
        </Typography>
        {!compacto && (
          <Typography
            sx={{
              fontSize: '.63rem',
              letterSpacing: '.14em',
              textTransform: 'uppercase',
              color: oscuro ? 'rgba(255,255,255,0.6)' : '#6B86A3',
              fontWeight: 700,
            }}
          >
            Riesgos naturales · Ecuador
          </Typography>
        )}
      </Box>
    </Box>
  );
}
