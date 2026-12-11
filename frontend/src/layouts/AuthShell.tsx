import { Box, Card, CardContent, Typography, useMediaQuery, useTheme } from '@mui/material';
import VerifiedUserRoundedIcon from '@mui/icons-material/VerifiedUserRounded';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import PsychologyRoundedIcon from '@mui/icons-material/PsychologyRounded';
import MapRoundedIcon from '@mui/icons-material/MapRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import type { ReactNode } from 'react';
import { Brand } from '../components/Brand';
import { RIESGO_BG, RIESGO_COLOR, RIESGO_LABEL, NIVELES } from '../utils/riesgo';

const FEATURES = [
  { icono: <SensorsRoundedIcon />, titulo: 'Monitoreo IoT', texto: 'Sensores de lluvia, nivel de río y humedad en tiempo real.' },
  { icono: <PsychologyRoundedIcon />, titulo: 'Motor de riesgos + IA', texto: 'Umbrales configurables explicados por un agente inteligente.' },
  { icono: <MapRoundedIcon />, titulo: 'Mapa y alertas', texto: 'Zonas, reportes ciudadanos y puntos de atención georreferenciados.' },
];

export function AuthShell({
  titulo,
  subtitulo,
  children,
  pie,
  ancho = 460,
}: {
  titulo: string;
  subtitulo: string;
  children: ReactNode;
  pie?: ReactNode;
  ancho?: number;
}) {
  const theme = useTheme();
  const esMovil = useMediaQuery(theme.breakpoints.down('md'));

  return (
    <Box sx={{ minHeight: '100vh', display: 'flex', background: '#F3F7FC' }}>
      {!esMovil && (
        <Box
          sx={{
            width: '46%',
            maxWidth: 720,
            position: 'relative',
            overflow: 'hidden',
            background: 'linear-gradient(150deg, #071B33 0%, #0B2A4A 48%, #0C3E66 100%)',
            color: '#fff',
            px: { md: 6, lg: 8 },
            py: 6,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              width: 420,
              height: 420,
              borderRadius: '50%',
              background: 'radial-gradient(circle, rgba(14,165,233,0.30) 0%, transparent 70%)',
              top: -120,
              right: -100,
            }}
          />
          <Box
            sx={{
              position: 'absolute',
              width: 360,
              height: 360,
              borderRadius: '50%',
              border: '1px solid rgba(255,255,255,0.08)',
              bottom: -120,
              left: -100,
            }}
          />
          <Box sx={{ position: 'relative', zIndex: 1 }}>
            <Brand />
            <Typography sx={{ mt: 7, fontSize: '2.35rem', fontWeight: 800, lineHeight: 1.12, letterSpacing: '-.035em', maxWidth: 520 }}>
              Anticípate a los riesgos.
              <br />
              <Box component="span" sx={{ color: '#38BDF8' }}>Protege tu comunidad.</Box>
            </Typography>
            <Typography sx={{ mt: 2, color: 'rgba(255,255,255,0.66)', fontSize: '.95rem', lineHeight: 1.7, maxWidth: 500 }}>
              Sistema inteligente de prevención y gestión de riesgos naturales asociados al
              Fenómeno de El Niño en Ecuador.
            </Typography>

            <Box sx={{ mt: 5, display: 'flex', flexDirection: 'column', gap: 2.2 }}>
              {FEATURES.map((f) => (
                <Box key={f.titulo} sx={{ display: 'flex', gap: 1.8, alignItems: 'flex-start' }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: 2,
                      display: 'grid',
                      placeItems: 'center',
                      background: 'rgba(56,189,248,0.12)',
                      color: '#7DD3FC',
                      flexShrink: 0,
                      '& svg': { fontSize: 21 },
                    }}
                  >
                    {f.icono}
                  </Box>
                  <Box>
                    <Typography sx={{ fontWeight: 800, fontSize: '.9rem' }}>{f.titulo}</Typography>
                    <Typography sx={{ color: 'rgba(255,255,255,0.55)', fontSize: '.8rem', lineHeight: 1.5 }}>{f.texto}</Typography>
                  </Box>
                </Box>
              ))}
            </Box>

            <Box sx={{ mt: 6 }}>
              <Typography sx={{ fontSize: '.66rem', fontWeight: 800, letterSpacing: '.16em', color: 'rgba(255,255,255,0.4)', mb: 1.3 }}>
                ESCALA DE RIESGO
              </Typography>
              <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                {NIVELES.map((n) => (
                  <Box
                    key={n}
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.7,
                      px: 1.2,
                      py: 0.6,
                      borderRadius: 2,
                      background: 'rgba(255,255,255,0.05)',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    <Box sx={{ width: 8, height: 8, borderRadius: '50%', background: RIESGO_COLOR[n], boxShadow: `0 0 0 3px ${RIESGO_BG[n]}` }} />
                    <Typography sx={{ fontSize: '.68rem', fontWeight: 700, color: 'rgba(255,255,255,0.75)' }}>
                      {RIESGO_LABEL[n]}
                    </Typography>
                  </Box>
                ))}
              </Box>
            </Box>
          </Box>

          <Box sx={{ mt: 'auto', position: 'relative', zIndex: 1, display: 'flex', gap: 1, alignItems: 'flex-start', pt: 4 }}>
            <ScienceRoundedIcon sx={{ fontSize: 18, color: '#FBBF24', mt: 0.1 }} />
            <Typography sx={{ fontSize: '.72rem', color: 'rgba(255,255,255,0.45)', lineHeight: 1.5 }}>
              Demostración académica. Los datos son simulados y no sustituyen alertas de
              SGR, ECU 911, INHAMI ni de las autoridades locales.
            </Typography>
          </Box>
        </Box>
      )}

      <Box
        sx={{
          flexGrow: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          px: { xs: 2, sm: 4 },
          py: 4,
          position: 'relative',
          background: esMovil
            ? 'linear-gradient(160deg, #F3F7FC 0%, #E7F1FB 100%)'
            : 'radial-gradient(1200px 600px at 100% 0%, #EAF4FE 0%, #F3F7FC 55%)',
        }}
      >
        <Card sx={{ width: '100%', maxWidth: ancho, borderRadius: 4, boxShadow: '0 24px 70px rgba(11,42,74,0.12)' }}>
          <CardContent sx={{ p: { xs: 3, sm: 4.2 } }}>
            {esMovil && (
              <Box sx={{ display: 'flex', justifyContent: 'center', mb: 3 }}>
                <Brand oscuro={false} />
              </Box>
            )}
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.4 }}>
              <VerifiedUserRoundedIcon sx={{ color: '#0EA5E9', fontSize: 20 }} />
              <Typography sx={{ fontSize: '.68rem', fontWeight: 800, color: '#0EA5E9', letterSpacing: '.12em', textTransform: 'uppercase' }}>
                Plataforma de prevención
              </Typography>
            </Box>
            <Typography variant="h4" sx={{ fontSize: '1.7rem', mt: 0.6 }}>
              {titulo}
            </Typography>
            <Typography sx={{ color: 'text.secondary', mt: 0.6, mb: 3, fontSize: '.88rem', lineHeight: 1.6 }}>
              {subtitulo}
            </Typography>
            {children}
            {pie && <Box sx={{ mt: 2.5, textAlign: 'center' }}>{pie}</Box>}
          </CardContent>
        </Card>
      </Box>
    </Box>
  );
}
