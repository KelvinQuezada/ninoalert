import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import ImageRoundedIcon from '@mui/icons-material/ImageRounded';
import PlaceRoundedIcon from '@mui/icons-material/PlaceRounded';
import CheckCircleRoundedIcon from '@mui/icons-material/CheckCircleRounded';
import CancelRoundedIcon from '@mui/icons-material/CancelRounded';
import { PageHeader } from '../components/PageHeader';
import { SectionCard } from '../components/SectionCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingBlock } from '../components/Loading';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { mensajeError, reportesApi, zonasApi } from '../services/api';
import type { Reporte, Zona } from '../types';
import { TIPOS_REPORTE, fechaHora, numero } from '../utils/riesgo';

const ESTADOS: Record<string, { bg: string; color: string }> = {
  PENDIENTE: { bg: 'rgba(245,158,11,.13)', color: '#92600A' },
  VALIDADO: { bg: 'rgba(22,163,74,.11)', color: '#15803D' },
  RECHAZADO: { bg: 'rgba(220,38,38,.10)', color: '#B91C1C' },
};

const FORM_VACIO = {
  tipo: 'INUNDACION',
  descripcion: '',
  zonaId: '',
  latitud: '-2.17',
  longitud: '-79.9',
};

export function ReportsPage() {
  const { usuario, tieneRol } = useAuth();
  const { ultimoEvento } = useSocket();
  const [reportes, setReportes] = useState<Reporte[]>([]);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [tab, setTab] = useState(0);
  const [estado, setEstado] = useState('TODOS');
  const [tipo, setTipo] = useState('TODOS');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [dialogo, setDialogo] = useState(false);
  const [detalle, setDetalle] = useState<Reporte | null>(null);
  const [form, setForm] = useState(FORM_VACIO);
  const [foto, setFoto] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [comentario, setComentario] = useState('');
  const [revisando, setRevisando] = useState(false);
  const archivoRef = useRef<HTMLInputElement>(null);

  const puedeRevisar = tieneRol('ADMINISTRADOR', 'OPERADOR');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [r, z] = await Promise.all([reportesApi.listar(), zonasApi.listar(false)]);
      setReportes(r);
      setZonas(z);
      setError('');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  useEffect(() => {
    if (!ultimoEvento) return;
    if (['reporte', 'simulador'].includes(ultimoEvento.tipo)) {
      const t = setTimeout(() => void cargar(true), 900);
      return () => clearTimeout(t);
    }
  }, [ultimoEvento, cargar]);

  const filtrados = useMemo(
    () =>
      reportes.filter(
        (r) =>
          (estado === 'TODOS' || r.estado === estado) &&
          (tipo === 'TODOS' || r.tipo === tipo) &&
          (tab === 0 || r.usuario_id === usuario?.id)
      ),
    [reportes, estado, tipo, tab, usuario?.id]
  );

  const cambiarZona = (zonaId: string) => {
    const z = zonas.find((x) => x.id === zonaId);
    setForm((f) => ({
      ...f,
      zonaId,
      latitud: z ? String(z.latitud) : f.latitud,
      longitud: z ? String(z.longitud) : f.longitud,
    }));
  };

  const seleccionarArchivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) {
      setError('Solo se permiten imágenes JPG, PNG o WEBP.');
      return;
    }
    if (archivo.size > 4 * 1024 * 1024) {
      setError('La imagen no debe superar los 4 MB.');
      return;
    }
    const lector = new FileReader();
    lector.onload = () => {
      setFoto(String(lector.result));
      setError('');
    };
    lector.readAsDataURL(archivo);
  };

  const enviarReporte = async () => {
    setError('');
    if (form.descripcion.trim().length < 10) {
      setError('Describe el evento con al menos 10 caracteres.');
      return;
    }
    const lat = Number(form.latitud.replace(',', '.'));
    const lng = Number(form.longitud.replace(',', '.'));
    if (!Number.isFinite(lat) || lat < -5 || lat > 2 || !Number.isFinite(lng) || lng < -82 || lng > -75) {
      setError('Las coordenadas deben estar dentro del territorio continental de Ecuador.');
      return;
    }
    setEnviando(true);
    try {
      await reportesApi.crear({
        tipo: form.tipo,
        descripcion: form.descripcion.trim(),
        latitud: lat,
        longitud: lng,
        zonaId: form.zonaId || undefined,
        fotoBase64: foto ?? undefined,
      });
      setDialogo(false);
      setForm(FORM_VACIO);
      setFoto(null);
      setAviso('Reporte enviado. Será revisado por un operador antes de mostrarse como evento validado.');
      await cargar(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setEnviando(false);
    }
  };

  const revisar = async (nuevo: 'VALIDADO' | 'RECHAZADO') => {
    if (!detalle) return;
    setRevisando(true);
    try {
      await reportesApi.revisar(detalle.id, nuevo, comentario.trim() || undefined);
      setDetalle(null);
      setComentario('');
      setAviso(`Reporte ${nuevo.toLowerCase()}.`);
      await cargar(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setRevisando(false);
    }
  };

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="Reportes ciudadanos"
        subtitulo="Eventos reportados por la comunidad. Los operadores validan cada reporte antes de considerarlo información confirmada."
        acciones={
          <>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={() => setDialogo(true)}>
              Nuevo reporte
            </Button>
            <Button variant="outlined" startIcon={<RefreshRoundedIcon />} onClick={() => void cargar()} disabled={cargando}>
              Actualizar
            </Button>
          </>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {aviso && (
        <Alert severity="success" sx={{ mb: 2 }} onClose={() => setAviso('')}>
          {aviso}
        </Alert>
      )}

      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 2, mb: 2, alignItems: 'center' }}>
        <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ minHeight: 40 }}>
          <Tab label="Todos los reportes" sx={{ fontWeight: 700, fontSize: '.82rem', minHeight: 40 }} />
          <Tab label="Mis reportes" sx={{ fontWeight: 700, fontSize: '.82rem', minHeight: 40 }} />
        </Tabs>
        <Box sx={{ flexGrow: 1 }} />
        <TextField select size="small" label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)} sx={{ width: 170 }}>
          <MenuItem value="TODOS">Todos los estados</MenuItem>
          <MenuItem value="PENDIENTE">Pendiente</MenuItem>
          <MenuItem value="VALIDADO">Validado</MenuItem>
          <MenuItem value="RECHAZADO">Rechazado</MenuItem>
        </TextField>
        <TextField select size="small" label="Tipo" value={tipo} onChange={(e) => setTipo(e.target.value)} sx={{ width: 200 }}>
          <MenuItem value="TODOS">Todos los tipos</MenuItem>
          {Object.entries(TIPOS_REPORTE).map(([k, v]) => (
            <MenuItem key={k} value={k}>
              {v}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {cargando ? (
        <LoadingBlock alto={380} />
      ) : filtrados.length === 0 ? (
        <SectionCard>
          <EmptyState
            titulo="Sin reportes"
            descripcion="No hay reportes que coincidan con los filtros seleccionados."
            accion={<Button startIcon={<AddRoundedIcon />} variant="outlined" onClick={() => setDialogo(true)}>Crear reporte</Button>}
          />
        </SectionCard>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2,1fr)', xl: 'repeat(3,1fr)' }, gap: 2 }}>
          {filtrados.map((r) => (
            <SectionCard
              key={r.id}
              titulo={TIPOS_REPORTE[r.tipo] ?? r.tipo}
              subtitulo={`${r.zona_nombre ?? 'Sin zona'} · ${fechaHora(r.creado_en)}`}
              accion={
                <Chip
                  size="small"
                  label={r.estado}
                  sx={{ bgcolor: ESTADOS[r.estado]?.bg, color: ESTADOS[r.estado]?.color, fontWeight: 800, fontSize: '.65rem' }}
                />
              }
            >
              {r.foto_url && (
                <Box
                  component="img"
                  src={r.foto_url}
                  alt="Evidencia del reporte"
                  sx={{ width: '100%', height: 150, objectFit: 'cover', borderRadius: 2.5, mb: 1.4, border: '1px solid #E3EBF5' }}
                />
              )}
              <Typography variant="body2" sx={{ color: '#31506E', minHeight: 62 }}>
                {r.descripcion}
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.6, mt: 1, color: 'text.secondary' }}>
                <PlaceRoundedIcon sx={{ fontSize: 15 }} />
                <Typography variant="caption">
                  {numero(r.latitud, 4)}, {numero(r.longitud, 4)}
                </Typography>
              </Box>
              <Divider sx={{ my: 1.3 }} />
              <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} noWrap>
                    Reportado por {r.usuario_nombre ?? 'ciudadano'}
                  </Typography>
                  {r.revisor_nombre && (
                    <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} noWrap>
                      Revisado por {r.revisor_nombre}
                    </Typography>
                  )}
                </Box>
                <Button size="small" onClick={() => { setDetalle(r); setComentario(r.comentario_revision ?? ''); }}>
                  Ver detalle
                </Button>
              </Box>
              {puedeRevisar && r.estado === 'PENDIENTE' && (
                <Box sx={{ display: 'flex', gap: 1, mt: 1.4 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    color="success"
                    startIcon={<CheckCircleRoundedIcon />}
                    onClick={async () => {
                      setRevisando(true);
                      try {
                        await reportesApi.revisar(r.id, 'VALIDADO', 'Validado desde la tarjeta del reporte.');
                        setAviso('Reporte validado.');
                        await cargar(true);
                      } catch (e) {
                        setError(mensajeError(e));
                      } finally {
                        setRevisando(false);
                      }
                    }}
                    disabled={revisando}
                    sx={{ flex: 1 }}
                  >
                    Validar
                  </Button>
                  <Button
                    size="small"
                    variant="outlined"
                    color="error"
                    startIcon={<CancelRoundedIcon />}
                    onClick={async () => {
                      setRevisando(true);
                      try {
                        await reportesApi.revisar(r.id, 'RECHAZADO', 'Rechazado desde la tarjeta del reporte.');
                        setAviso('Reporte rechazado.');
                        await cargar(true);
                      } catch (e) {
                        setError(mensajeError(e));
                      } finally {
                        setRevisando(false);
                      }
                    }}
                    disabled={revisando}
                    sx={{ flex: 1 }}
                  >
                    Rechazar
                  </Button>
                </Box>
              )}
            </SectionCard>
          ))}
        </Box>
      )}

      <Dialog open={dialogo} onClose={() => !enviando && setDialogo(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Nuevo reporte ciudadano</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2, borderRadius: 2.5 }}>
            Reporta eventos que estés observando. La información será revisada antes de marcarse como validada.
          </Alert>
          <Stack spacing={2}>
            <TextField
              select
              label="Tipo de evento"
              value={form.tipo}
              onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value }))}
              fullWidth
            >
              {Object.entries(TIPOS_REPORTE).map(([k, v]) => (
                <MenuItem key={k} value={k}>
                  {v}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Zona (opcional)"
              value={form.zonaId}
              onChange={(e) => cambiarZona(e.target.value)}
              fullWidth
            >
              <MenuItem value="">Sin zona específica</MenuItem>
              {zonas.map((z) => (
                <MenuItem key={z.id} value={z.id}>
                  {z.nombre}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Descripción del evento"
              value={form.descripcion}
              onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
              fullWidth
              multiline
              minRows={3}
              required
              helperText={`${form.descripcion.length}/2000 caracteres`}
            />
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 2 }}>
              <TextField
                label="Latitud"
                value={form.latitud}
                onChange={(e) => setForm((f) => ({ ...f, latitud: e.target.value }))}
                helperText="Entre -5 y 2"
              />
              <TextField
                label="Longitud"
                value={form.longitud}
                onChange={(e) => setForm((f) => ({ ...f, longitud: e.target.value }))}
                helperText="Entre -82 y -75"
              />
            </Box>
            <Box>
              <Button variant="outlined" startIcon={<ImageRoundedIcon />} onClick={() => archivoRef.current?.click()}>
                {foto ? 'Cambiar imagen' : 'Adjuntar foto (opcional)'}
              </Button>
              <input ref={archivoRef} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={seleccionarArchivo} />
              {foto && (
                <Box sx={{ mt: 1.4, position: 'relative' }}>
                  <Box component="img" src={foto} alt="Vista previa" sx={{ width: '100%', maxHeight: 180, objectFit: 'cover', borderRadius: 2.5 }} />
                  <Button size="small" color="error" onClick={() => setFoto(null)} sx={{ mt: 0.6 }}>
                    Quitar imagen
                  </Button>
                </Box>
              )}
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              Las coordenadas y fotos son datos de demostración. No publiques información personal sensible.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.4 }}>
          <Button color="inherit" onClick={() => setDialogo(false)} disabled={enviando}>
            Cancelar
          </Button>
          <Button variant="contained" onClick={enviarReporte} disabled={enviando}>
            {enviando ? 'Enviando…' : 'Enviar reporte'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={Boolean(detalle)} onClose={() => setDetalle(null)} maxWidth="sm" fullWidth>
        {detalle && (
          <>
            <DialogTitle sx={{ fontWeight: 800 }}>{TIPOS_REPORTE[detalle.tipo] ?? detalle.tipo}</DialogTitle>
            <DialogContent>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 1.4 }}>
                <Chip
                  size="small"
                  label={detalle.estado}
                  sx={{ bgcolor: ESTADOS[detalle.estado]?.bg, color: ESTADOS[detalle.estado]?.color, fontWeight: 800 }}
                />
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                  {fechaHora(detalle.creado_en)} · {detalle.zona_nombre ?? 'Sin zona'}
                </Typography>
              </Box>
              {detalle.foto_url && (
                <Box component="img" src={detalle.foto_url} alt="Evidencia" sx={{ width: '100%', maxHeight: 260, objectFit: 'cover', borderRadius: 2.5, mb: 1.4 }} />
              )}
              <Typography sx={{ color: '#31506E', fontSize: '.92rem' }}>{detalle.descripcion}</Typography>
              <Typography variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
                Coordenadas: {numero(detalle.latitud, 4)}, {numero(detalle.longitud, 4)} · Reportado por {detalle.usuario_nombre}
              </Typography>

              {detalle.comentario_revision && (
                <Box sx={{ mt: 1.6, p: 1.4, bgcolor: '#F8FBFE', borderRadius: 2.5, border: '1px solid #E3EBF5' }}>
                  <Typography sx={{ fontWeight: 800, fontSize: '.76rem', mb: 0.3 }}>Comentario de revisión</Typography>
                  <Typography variant="body2" sx={{ color: '#31506E' }}>{detalle.comentario_revision}</Typography>
                </Box>
              )}

              {puedeRevisar && detalle.estado === 'PENDIENTE' && (
                <TextField
                  label="Comentario de revisión (opcional)"
                  value={comentario}
                  onChange={(e) => setComentario(e.target.value)}
                  fullWidth
                  multiline
                  minRows={2}
                  sx={{ mt: 2 }}
                />
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.4 }}>
              <Button color="inherit" onClick={() => setDetalle(null)}>
                Cerrar
              </Button>
              {puedeRevisar && detalle.estado === 'PENDIENTE' && (
                <>
                  <Button
                    color="error"
                    variant="outlined"
                    startIcon={<CancelRoundedIcon />}
                    disabled={revisando}
                    onClick={() => void revisar('RECHAZADO')}
                  >
                    Rechazar
                  </Button>
                  <Button
                    color="success"
                    variant="contained"
                    startIcon={<CheckCircleRoundedIcon />}
                    disabled={revisando}
                    onClick={() => void revisar('VALIDADO')}
                  >
                    Validar reporte
                  </Button>
                </>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>

      <Box sx={{ mt: 2, display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary' }}>
        <FormControlLabel
          disabled
          control={<Switch size="small" checked={false} />}
          label={<Typography variant="caption">Los reportes validados se muestran en el mapa como eventos confirmados.</Typography>}
          sx={{ ml: 0 }}
        />
      </Box>
    </Box>
  );
}
