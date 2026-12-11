import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Divider,
  IconButton,
  InputAdornment,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import MailOutlineRoundedIcon from '@mui/icons-material/MailOutlineRounded';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import VisibilityOffRoundedIcon from '@mui/icons-material/VisibilityOffRounded';
import LoginRoundedIcon from '@mui/icons-material/LoginRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../layouts/AuthShell';
import { mensajeError } from '../services/api';

const DEMO = [
  { etiqueta: 'Administrador', correo: 'admin@ninoalert.ec', contrasena: 'Admin123!' },
  { etiqueta: 'Operador', correo: 'operador@ninoalert.ec', contrasena: 'Operador123!' },
  { etiqueta: 'Ciudadano', correo: 'ciudadano@ninoalert.ec', contrasena: 'Ciudadano123!' },
];

export function LoginPage() {
  const { iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const ubicacion = useLocation();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [ver, setVer] = useState(false);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!correo || !contrasena) {
      setError('Ingresa tu correo y contraseña.');
      return;
    }
    setCargando(true);
    try {
      await iniciarSesion(correo, contrasena);
      const destino = (ubicacion.state as { desde?: string } | null)?.desde || '/dashboard';
      navegar(destino, { replace: true });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <AuthShell
      titulo="Inicia sesión"
      subtitulo="Accede al centro de monitoreo, alertas y asistente inteligente de NiñoAlert."
      pie={
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          ¿No tienes una cuenta?{' '}
          <Link component={RouterLink} to="/registro" fontWeight={800} underline="hover">
            Regístrate
          </Link>
        </Typography>
      }
    >
      {error && (
        <Alert severity="error" sx={{ mb: 2.2, borderRadius: 2.5 }}>
          {error}
        </Alert>
      )}
      <Box component="form" onSubmit={enviar} noValidate>
        <Stack spacing={2.2}>
          <TextField
            label="Correo electrónico"
            type="email"
            value={correo}
            onChange={(e) => setCorreo(e.target.value)}
            fullWidth
            autoComplete="email"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <MailOutlineRoundedIcon sx={{ color: '#8AA3BC', fontSize: 20 }} />
                </InputAdornment>
              ),
            }}
          />
          <TextField
            label="Contraseña"
            type={ver ? 'text' : 'password'}
            value={contrasena}
            onChange={(e) => setContrasena(e.target.value)}
            fullWidth
            autoComplete="current-password"
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <LockOutlinedIcon sx={{ color: '#8AA3BC', fontSize: 20 }} />
                </InputAdornment>
              ),
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton size="small" onClick={() => setVer((v) => !v)} edge="end">
                    {ver ? <VisibilityOffRoundedIcon fontSize="small" /> : <VisibilityRoundedIcon fontSize="small" />}
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: -1 }}>
            <Link component={RouterLink} to="/recuperar" variant="body2" fontWeight={700} underline="hover">
              ¿Olvidaste tu contraseña?
            </Link>
          </Box>
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={cargando}
            startIcon={cargando ? <CircularProgress size={18} color="inherit" /> : <LoginRoundedIcon />}
            sx={{ py: 1.2, fontSize: '.95rem' }}
          >
            {cargando ? 'Verificando…' : 'Ingresar a NiñoAlert'}
          </Button>
        </Stack>
      </Box>

      <Divider sx={{ my: 3 }}>
        <Typography sx={{ fontSize: '.66rem', color: 'text.secondary', fontWeight: 700, letterSpacing: '.06em' }}>
          ACCESO RÁPIDO DE DEMOSTRACIÓN
        </Typography>
      </Divider>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        {DEMO.map((d) => (
          <Button
            key={d.etiqueta}
            size="small"
            variant="outlined"
            color="inherit"
            onClick={() => {
              setCorreo(d.correo);
              setContrasena(d.contrasena);
              setError('');
            }}
            sx={{
              flex: 1,
              minWidth: 110,
              fontSize: '.72rem',
              borderColor: '#DCE7F3',
              color: '#39546F',
              '&:hover': { borderColor: '#0EA5E9', background: '#F0F9FF' },
            }}
          >
            {d.etiqueta}
          </Button>
        ))}
      </Box>
      <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mt: 2.2, p: 1.4, borderRadius: 2, background: '#FFFBEB' }}>
        <ScienceRoundedIcon sx={{ fontSize: 17, color: '#D97706', mt: 0.1 }} />
        <Typography sx={{ fontSize: '.71rem', color: '#92600A', lineHeight: 1.5 }}>
          Entorno de demostración con datos simulados. No uses credenciales reales.
        </Typography>
      </Box>
    </AuthShell>
  );
}
