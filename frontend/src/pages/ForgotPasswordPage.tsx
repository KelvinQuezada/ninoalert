import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, Link, Stack, TextField, Typography } from '@mui/material';
import MarkEmailReadRoundedIcon from '@mui/icons-material/MarkEmailReadRounded';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import KeyRoundedIcon from '@mui/icons-material/KeyRounded';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { AuthShell } from '../layouts/AuthShell';
import { authApi, mensajeError } from '../services/api';

export function ForgotPasswordPage() {
  const navegar = useNavigate();
  const [correo, setCorreo] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [tokenDemo, setTokenDemo] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setCargando(true);
    try {
      const respuesta = await authApi.recuperar(correo);
      setEnviado(true);
      setTokenDemo(respuesta.token ?? null);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <AuthShell
      titulo="Recupera tu contraseña"
      subtitulo="Te enviaremos un enlace seguro para restablecer el acceso a tu cuenta."
      pie={
        <Link component={RouterLink} to="/login" variant="body2" fontWeight={700} underline="hover">
          <ArrowBackRoundedIcon sx={{ fontSize: 15, verticalAlign: 'middle', mr: 0.4 }} />
          Volver al inicio de sesión
        </Link>
      }
    >
      {error && <Alert severity="error" sx={{ mb: 2.2 }}>{error}</Alert>}

      {!enviado ? (
        <Box component="form" onSubmit={enviar}>
          <Stack spacing={2.4}>
            <TextField
              label="Correo electrónico registrado"
              type="email"
              value={correo}
              onChange={(e) => setCorreo(e.target.value)}
              fullWidth
              required
            />
            <Typography variant="caption" sx={{ color: 'text.secondary', mt: -1 }}>
              Por seguridad, la respuesta será la misma exista o no el correo.
            </Typography>
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={cargando}
              startIcon={cargando ? <CircularProgress size={18} color="inherit" /> : <MarkEmailReadRoundedIcon />}
            >
              {cargando ? 'Generando enlace…' : 'Enviar instrucciones'}
            </Button>
          </Stack>
        </Box>
      ) : (
        <Stack spacing={2.2}>
          <Alert severity="success">
            Si el correo está registrado, se generaron instrucciones de recuperación válidas por 30 minutos.
          </Alert>
          {tokenDemo && (
            <Alert severity="info" icon={<KeyRoundedIcon />} sx={{ borderRadius: 2.5 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '.85rem', mb: 0.5 }}>
                Modo demostración: no hay servidor de correo configurado.
              </Typography>
              <Typography variant="body2" sx={{ mb: 1.2 }}>
                Usa el enlace para continuar con el restablecimiento. En producción este token se envía por correo y nunca se muestra en pantalla.
              </Typography>
              <Button
                size="small"
                variant="contained"
                color="info"
                onClick={() => navegar(`/restablecer?token=${encodeURIComponent(tokenDemo)}`)}
              >
                Continuar al restablecimiento
              </Button>
              <Typography variant="caption" sx={{ display: 'block', mt: 1.2, wordBreak: 'break-all', opacity: 0.75 }}>
                Token: {tokenDemo.slice(0, 12)}…
              </Typography>
            </Alert>
          )}
          <Button variant="outlined" onClick={() => navegar('/login')}>
            Volver al inicio de sesión
          </Button>
        </Stack>
      )}
    </AuthShell>
  );
}
