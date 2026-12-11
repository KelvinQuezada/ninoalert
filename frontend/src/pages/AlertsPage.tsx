import { useCallback, useEffect, useMemo, useState } from 'react';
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
  MenuItem,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import DoneAllRoundedIcon from '@mui/icons-material/DoneAllRounded';
import VisibilityRoundedIcon from '@mui/icons-material/VisibilityRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import { PageHeader } from '../components/PageHeader';
import { RiskChip } from '../components/RiskChip';
import { SectionCard } from '../components/SectionCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingBlock } from '../components/Loading';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { alertasApi, mensajeError, zonasApi } from '../services/api';
import type { Alerta, FactorRiesgo, NivelRiesgo, Zona } from '../types';
import { RIESGO_COLOR, fechaHora, numero } from '../utils/riesgo';

const ESTADOS = ['ACTIVA', 'RECONOCIDA', 'RESUELTA'] as const;
const NIVELES = ['VERDE', 'AMARILLO', 'NARANJA', 'ROJO'] as const;

const ESTADO_ESTILO: Record<string, { bg: string; color: string }> = {
  ACTIVA: { bg: 'rgba(220,38,38,.10)', color: '#B91C1C' },
  RECONOCIDA: { bg: 'rgba(249,115,22,.12)', color: '#B44A0B' },
  RESUELTA: { bg: 'rgba(22,163,74,.10)', color: '#15803D' },
};

function factoresDe(a: Alerta): FactorRiesgo[] {
  if (Array.isArray(a.factores)) return a.factores;
  if (typeof a.factores === 'string') {
    try {
      const parseado = JSON.parse(a.factores);
      return Array.isArray(parseado) ? parseado : [];
    } catch {
      return [];
    }
  }
  return [];
}

export function AlertsPage() {
  const { tieneRol } = useAuth();
  const { ultimoEvento } = useSocket();
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [estado, setEstado] = useState('TODAS');
  const [nivel, setNivel] = useState('TODOS');
  const [zonaId, setZonaId] = useState('TODAS');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [detalle, setDetalle] = useState<Alerta | null>(null);
  const [procesando, setProcesando] = useState(false);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [a, z] = await Promise.all([
        alertasApi.listar({ limite: 200 }),
        zonasApi.listar(false),
      ]);
      setAlertas(a);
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
    if (['alerta-nueva', 'alerta-actualizada', 'simulador'].includes(ultimoEvento.tipo)) {
      const t = setTimeout(() => void cargar(true), 900);
      return () => clearTimeout(t);
    }
  }, [ultimoEvento, cargar]);

  const filtradas = useMemo(
    () =>
      alertas.filter(
        (a) =>
          (estado === 'TODAS' || a.estado === estado) &&
          (nivel === 'TODOS' || a.nivel === nivel) &&
          (zonaId === 'TODAS' || a.zona_id === zonaId)
      ),
    [alertas, estado, nivel, zonaId]
  );

  const conteos = useMemo(() => {
    const base = { ACTIVA: 0, RECONOCIDA: 0, RESUELTA: 0 };
    alertas.forEach((a) => {
      if (a.estado in base) base[a.estado as keyof typeof base] += 1;
    });
    return base;
  }, [alertas]);

  const cambiar = async (alerta: Alerta, nuevo: 'ACTIVA' | 'RECONOCIDA' | 'RESUELTA') => {
    setProcesando(true);
    try {
      const actualizada = await alertasApi.cambiarEstado(alerta.id, nuevo);
      setAlertas((prev) => prev.map((a) => (a.id === actualizada.id ? { ...a, ...actualizada } : a)));
      setDetalle((d) => (d && d.id === actualizada.id ? { ...d, ...actualizada } : d));
      setError('');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setProcesando(false);
    }
  };

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="Centro de alertas"
        subtitulo="Alertas preventivas generadas por el motor de riesgos y su ciclo de vida: activa, reconocida y resuelta."
        acciones={
          <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={() => void cargar()} disabled={cargando}>
            Actualizar
          </Button>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(3,1fr)' }, gap: 2, mb: 2.4 }}>
        {([
          ['ACTIVA', NotificationsActiveRoundedIcon],
          ['RECONOCIDA', VisibilityRoundedIcon],
          ['RESUELTA', DoneAllRoundedIcon],
        ] as const).map(([e, Icono]) => (
          <Button
            key={e}
            onClick={() => setEstado(estado === e ? 'TODAS' : e)}
            variant={estado === e ? 'contained' : 'outlined'}
            color="inherit"
            startIcon={<Icono />}
            sx={{
              justifyContent: 'flex-start',
              py: 1.4,
              px: 2,
              borderColor: estado === e ? 'transparent' : '#DCE7F3',
              background: estado === e ? '#0B2A4A' : '#fff',
              color: estado === e ? '#fff' : '#31506E',
              '&:hover': { background: estado === e ? '#123F6B' : '#F0F9FF' },
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', gap: 2 }}>
              <span style={{ textTransform: 'none', fontWeight: 700 }}>{e}</span>
              <Chip
                size="small"
                label={conteos[e]}
                sx={{
                  height: 21,
                  bgcolor: estado === e ? 'rgba(255,255,255,.18)' : ESTADO_ESTILO[e].bg,
                  color: estado === e ? '#fff' : ESTADO_ESTILO[e].color,
                  fontWeight: 800,
                }}
              />
            </Box>
          </Button>
        ))}
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr' },
          gap: 2,
          mb: 2,
        }}
      >
        <TextField select size="small" label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <MenuItem value="TODAS">Todos los estados</MenuItem>
          {ESTADOS.map((e) => (
            <MenuItem key={e} value={e}>
              {e}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Nivel" value={nivel} onChange={(e) => setNivel(e.target.value)}>
          <MenuItem value="TODOS">Todos los niveles</MenuItem>
          {NIVELES.map((n) => (
            <MenuItem key={n} value={n}>
              {n}
            </MenuItem>
          ))}
        </TextField>
        <TextField select size="small" label="Zona" value={zonaId} onChange={(e) => setZonaId(e.target.value)}>
          <MenuItem value="TODAS">Todas las zonas</MenuItem>
          {zonas.map((z) => (
            <MenuItem key={z.id} value={z.id}>
              {z.nombre}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {cargando ? (
        <LoadingBlock alto={380} />
      ) : (
        <SectionCard
          titulo={`${filtradas.length} alerta(s)`}
          subtitulo="Las alertas automáticas se generan solo en niveles naranja y rojo."
          sinPadding
        >
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Nivel</TableCell>
                  <TableCell>Título</TableCell>
                  <TableCell>Zona</TableCell>
                  <TableCell>Estado</TableCell>
                  <TableCell align="right">Puntaje</TableCell>
                  <TableCell>Creada</TableCell>
                  <TableCell align="right">Acciones</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtradas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7}>
                      <EmptyState
                        titulo="Sin alertas para estos filtros"
                        descripcion="Prueba cambiando el estado, el nivel o la zona seleccionada."
                      />
                    </TableCell>
                  </TableRow>
                ) : (
                  filtradas.map((a) => (
                    <TableRow key={a.id} hover>
                      <TableCell>
                        <RiskChip nivel={a.nivel} />
                      </TableCell>
                      <TableCell>
                        <Typography sx={{ fontWeight: 700, fontSize: '.83rem', maxWidth: 320 }} noWrap>
                          {a.titulo}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {factoresDe(a).length} factor(es) evaluados
                        </Typography>
                      </TableCell>
                      <TableCell>{a.zona_nombre ?? '—'}</TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={a.estado}
                          sx={{
                            bgcolor: ESTADO_ESTILO[a.estado]?.bg,
                            color: ESTADO_ESTILO[a.estado]?.color,
                            fontWeight: 800,
                            fontSize: '.68rem',
                          }}
                        />
                      </TableCell>
                      <TableCell align="right">
                        <Typography sx={{ fontWeight: 800, color: RIESGO_COLOR[a.nivel] }}>{numero(a.puntaje)}</Typography>
                      </TableCell>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fechaHora(a.creado_en)}</TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.6} justifyContent="flex-end">
                          <Button size="small" onClick={() => setDetalle(a)} startIcon={<VisibilityRoundedIcon />}>
                            Ver
                          </Button>
                          {tieneRol('ADMINISTRADOR', 'OPERADOR') && a.estado === 'ACTIVA' && (
                            <Button
                              size="small"
                              color="warning"
                              disabled={procesando}
                              onClick={() => void cambiar(a, 'RECONOCIDA')}
                            >
                              Reconocer
                            </Button>
                          )}
                          {tieneRol('ADMINISTRADOR', 'OPERADOR') && a.estado !== 'RESUELTA' && (
                            <Button
                              size="small"
                              color="success"
                              disabled={procesando}
                              onClick={() => void cambiar(a, 'RESUELTA')}
                            >
                              Resolver
                            </Button>
                          )}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        </SectionCard>
      )}

      <Dialog open={Boolean(detalle)} onClose={() => setDetalle(null)} maxWidth="sm" fullWidth>
        {detalle && (
          <>
            <DialogTitle sx={{ fontWeight: 800 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2, flexWrap: 'wrap' }}>
                <RiskChip nivel={detalle.nivel} etiquetaCompleta />
                <Chip size="small" label={detalle.estado} sx={{ bgcolor: ESTADO_ESTILO[detalle.estado]?.bg, color: ESTADO_ESTILO[detalle.estado]?.color }} />
                <Chip size="small" label={detalle.origen} sx={{ bgcolor: '#EEF5FC', color: '#31506E' }} />
              </Box>
            </DialogTitle>
            <DialogContent>
              <Typography sx={{ fontWeight: 800, fontSize: '1.05rem', mb: 0.4 }}>{detalle.titulo}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {detalle.zona_nombre} · {fechaHora(detalle.creado_en)} · puntaje {numero(detalle.puntaje)}
              </Typography>
              <Typography sx={{ mt: 1.6, color: '#31506E', fontSize: '.9rem' }}>{detalle.descripcion}</Typography>

              <Box sx={{ mt: 2, p: 1.6, bgcolor: '#FFF7ED', borderRadius: 2.5, border: '1px solid #FED7AA' }}>
                <Typography sx={{ fontWeight: 800, fontSize: '.8rem', color: '#9A3412', mb: 0.4 }}>
                  Recomendación preventiva
                </Typography>
                <Typography sx={{ fontSize: '.84rem', color: '#7C2D12' }}>{detalle.recomendacion}</Typography>
              </Box>

              {factoresDe(detalle).length > 0 && (
                <>
                  <Divider sx={{ my: 2 }} />
                  <Typography sx={{ fontWeight: 800, fontSize: '.85rem', mb: 1 }}>Factores del motor de riesgo</Typography>
                  <Stack spacing={1}>
                    {factoresDe(detalle).map((f) => (
                      <Box key={f.clave}>
                        <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1 }}>
                          <Typography sx={{ fontSize: '.8rem', fontWeight: 600 }}>{f.etiqueta}</Typography>
                          <Typography sx={{ fontSize: '.8rem', fontWeight: 800, color: RIESGO_COLOR[f.nivel] }}>
                            {numero(f.valor)} {f.unidad}
                          </Typography>
                        </Box>
                        <Box sx={{ height: 7, borderRadius: 5, bgcolor: '#EEF3F9', mt: 0.4, overflow: 'hidden' }}>
                          <Box
                            sx={{
                              height: '100%',
                              width: `${Math.min(100, (f.puntos / Math.max(1, f.peso)) * 100)}%`,
                              background: RIESGO_COLOR[f.nivel],
                              borderRadius: 5,
                            }}
                          />
                        </Box>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {f.puntos} de {f.peso} puntos · umbrales {f.umbral?.join(' / ')}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                </>
              )}

              <Typography variant="caption" sx={{ display: 'block', mt: 2, color: '#B45309' }}>
                Alerta de demostración. No reemplaza las alertas oficiales de las autoridades.
              </Typography>
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2.4 }}>
              <Button color="inherit" onClick={() => setDetalle(null)}>
                Cerrar
              </Button>
              {tieneRol('ADMINISTRADOR', 'OPERADOR') && detalle.estado === 'ACTIVA' && (
                <Button color="warning" variant="outlined" disabled={procesando} onClick={() => void cambiar(detalle, 'RECONOCIDA')}>
                  Reconocer
                </Button>
              )}
              {tieneRol('ADMINISTRADOR', 'OPERADOR') && detalle.estado !== 'RESUELTA' && (
                <Button color="success" variant="contained" disabled={procesando} onClick={() => void cambiar(detalle, 'RESUELTA')}>
                  Marcar como resuelta
                </Button>
              )}
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
}
