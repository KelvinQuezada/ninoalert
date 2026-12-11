import { useState } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Link,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import PersonAddAltRoundedIcon from '@mui/icons-material/PersonAddAltRounded';
import { Link as RouterLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { AuthShell } from '../layouts/AuthShell';
import { mensajeError } from '../services/api';

export function RegisterPage() {
  const { registrar, iniciarSesion } = useAuth();
  const navegar = useNavigate();
  const [formulario, setFormulario] = useState({ nombre: '', correo: '', telefono: '', contrasena: '', confirmar: '' });
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);

  const cambiar = (campo: string) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFormulario((f) => ({ ...f, [campo]: e.target.value }));

  const enviar = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (formulario.contrasena !== formulario.confirmar) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/.test(formulario.contrasena)) {
      setError('La contraseña debe tener al menos 8 caracteres, una mayúscula, una minúscula y un número.');
      return;
    }
    setCargando(true);
    try {
      await registrar({
        nombre: formulario.nombre,
        correo: formulario.correo,
        contrasena: formulario.contrasena,
        telefono: formulario.telefono || undefined,
      });
      await iniciarSesion(formulario.correo, formulario.contrasena);
      navegar('/dashboard', { replace: true });
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  };

  return (
    <AuthShell
      titulo="Crea tu cuenta"
      subtitulo="Regístrate como ciudadano para enviar reportes y consultar el asistente de prevención."
      pie={
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          ¿Ya tienes cuenta?{' '}
          <Link component={RouterLink} to="/login" fontWeight={800} underline="hover">
            Inicia sesión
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
        <Stack spacing={2}>
          <TextField label="Nombre completo" value={formulario.nombre} onChange={cambiar('nombre')} fullWidth required />
          <TextField label="Correo electrónico" type="email" value={formulario.correo} onChange={cambiar('correo')} fullWidth required />
          <TextField label="Teléfono (opcional)" value={formulario.telefono} onChange={cambiar('telefono')} fullWidth />
          <TextField
            label="Contraseña"
            type="password"
            value={formulario.contrasena}
            onChange={cambiar('contrasena')}
            fullWidth
            required
            helperText="Mínimo 8 caracteres, con mayúscula, minúscula y número."
          />
          <TextField label="Confirmar contraseña" type="password" value={formulario.confirmar} onChange={cambiar('confirmar')} fullWidth required />
          <Button
            type="submit"
            variant="contained"
            size="large"
            disabled={cargando}
            startIcon={cargando ? <CircularProgress size={18} color="inherit" /> : <PersonAddAltRoundedIcon />}
            sx={{ py: 1.2 }}
          >
            {cargando ? 'Creando cuenta…' : 'Crear cuenta ciudadana'}
          </Button>
        </Stack>
      </Box>
    </AuthShell>
  );
}
