import { Box, Button, Typography } from '@mui/material';
import { useNavigate } from 'react-router-dom';
import TravelExploreRoundedIcon from '@mui/icons-material/TravelExploreRounded';

export function NotFoundPage() {
  const navegar = useNavigate();
  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        background: 'linear-gradient(150deg, #071B33 0%, #0B2A4A 60%, #0C3E66 100%)',
        color: '#fff',
        p: 3,
        textAlign: 'center',
      }}
    >
      <Box>
        <TravelExploreRoundedIcon sx={{ fontSize: 76, color: '#38BDF8', mb: 2 }} />
        <Typography sx={{ fontSize: '3.2rem', fontWeight: 800, lineHeight: 1 }}>404</Typography>
        <Typography sx={{ color: 'rgba(255,255,255,0.65)', mt: 1.2, mb: 3 }}>
          La página que buscas no existe o fue movida.
        </Typography>
        <Button variant="contained" color="secondary" onClick={() => navegar('/dashboard')}>
          Volver al dashboard
        </Button>
      </Box>
    </Box>
  );
}
