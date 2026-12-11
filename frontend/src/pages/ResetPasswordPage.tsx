import { useState } from 'react';
import { Alert, Box, Button, CircularProgress, Link, Stack, TextField } from '@mui/material';
import LockResetRoundedIcon from '@mui/icons-material/LockResetRounded';
import { Link as RouterLink, useNavigate, useSearchParams } from 'react-router-dom';
import { AuthShell } from '../layouts/AuthShell';
import { authApi, mensajeError } from '../services/api';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navegar = useNavigate();
  const [token, setToken] = useState(params.get('token') ?? '');
  const [contrasena, setContrasena] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [error, setError] = useState('');
  const [listo, setListo] = useState(false);
  const [cargando, setCargando] = useState(false);

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (contrasena !== confirmar) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(contrasena)) {
      setError('La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.');
      return;
    }
    setCargando(true);
    try {
      await authApi.restablecer(token, contrasena);
      setListo(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <AuthShell
      titulo="Nueva contraseña"
      subtitulo="Define una contraseña segura para recuperar el acceso a tu cuenta."
      pie={
        <Link component={RouterLink} to="/login" variant="body2" fontWeight={700} underline="hover">
          Volver al inicio de sesión
        </Link>
      }
    >
      {error && <Alert severity="error" sx={{ mb: 2.2 }}>{error}</Alert>}
      {listo ? (
        <Alert severity="success" sx={{ borderRadius: 2.5 }}>
          Contraseña actualizada correctamente. Ya puedes iniciar sesión con tus nuevas credenciales.
          <Box sx={{ mt: 1.6 }}>
            <Button variant="contained" onClick={() => navegar('/login')}>
              Ir al inicio de sesión
            </Button>
          </Box>
        </Alert>
      ) : (
        <Box component="form" onSubmit={enviar}>
          <Stack spacing={2.2}>
            <TextField
              label="Token de recuperación"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              fullWidth
              required
              helperText="Se completa automáticamente desde el enlace recibido."
            />
            <TextField
              label="Nueva contraseña"
              type="password"
              value={contrasena}
              onChange={(e) => setContrasena(e.target.value)}
              fullWidth
              required
              helperText="Mínimo 8 caracteres, con mayúscula, minúscula y número."
            />
            <TextField
              label="Confirmar nueva contraseña"
              type="password"
              value={confirmar}
              onChange={(e) => setConfirmar(e.target.value)}
              fullWidth
              required
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={cargando}
              startIcon={cargando ? <CircularProgress size={18} color="inherit" /> : <LockResetRoundedIcon />}
            >
              {cargando ? 'Actualizando…' : 'Restablecer contraseña'}
            </Button>
          </Stack>
        </Box>
      )}
    </AuthShell>
  );
}
