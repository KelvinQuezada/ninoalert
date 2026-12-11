import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import PeopleAltRoundedIcon from '@mui/icons-material/PeopleAltRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import TerrainRoundedIcon from '@mui/icons-material/TerrainRounded';
import HistoryRoundedIcon from '@mui/icons-material/HistoryRounded';
import TuneRoundedIcon from '@mui/icons-material/TuneRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import { PageHeader } from '../components/PageHeader';
import { SectionCard } from '../components/SectionCard';
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingBlock } from '../components/Loading';
import { useAuth } from '../context/AuthContext';
import { adminApi, mensajeError } from '../services/api';
import type { EstadisticasAdmin, RegistroAuditoria, Rol, Usuario } from '../types';
import { fechaHora, numero } from '../utils/riesgo';

const ROLES: Rol[] = ['ADMINISTRADOR', 'OPERADOR', 'CIUDADANO'];

const ROL_COLOR: Record<string, { bg: string; color: string }> = {
  ADMINISTRADOR: { bg: 'rgba(220,38,38,.09)', color: '#B91C1C' },
  OPERADOR: { bg: 'rgba(249,115,22,.12)', color: '#B44A0B' },
  CIUDADANO: { bg: 'rgba(14,165,233,.11)', color: '#0369A1' },
};

export function AdminPage() {
  const { usuario } = useAuth();
  const [tab, setTab] = useState(0);
  const [estadisticas, setEstadisticas] = useState<EstadisticasAdmin | null>(null);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [auditoria, setAuditoria] = useState<RegistroAuditoria[]>([]);
  const [totalAuditoria, setTotalAuditoria] = useState(0);
  const [configuracion, setConfiguracion] = useState<Array<{ clave: string; valor: unknown; descripcion: string | null; actualizado_en: string }>>([]);
  const [buscar, setBuscar] = useState('');
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState<string | null>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [e, u, a, c] = await Promise.all([
        adminApi.estadisticas(),
        adminApi.usuarios(),
        adminApi.auditoria(150, 0),
        adminApi.configuracion(),
      ]);
      setEstadisticas(e);
      setUsuarios(u);
      setAuditoria(a.registros);
      setTotalAuditoria(a.total);
      setConfiguracion(c);
      setError('');
    } catch (err) {
      setError(mensajeError(err));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const actualizarUsuario = async (u: Usuario, cambios: { rol?: Rol; activo?: boolean }) => {
    setGuardando(u.id);
    try {
      await adminApi.actualizarUsuario(u.id, cambios);
      setUsuarios((prev) => prev.map((x) => (x.id === u.id ? { ...x, ...cambios } : x)));
      setError('');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(null);
    }
  };

  const usuariosFiltrados = usuarios.filter(
    (u) =>
      !buscar ||
      u.nombre.toLowerCase().includes(buscar.toLowerCase()) ||
      u.correo.toLowerCase().includes(buscar.toLowerCase())
  );

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="Administración"
        subtitulo="Gestión de usuarios, revisión de auditoría y configuración visible del sistema."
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

      {cargando || !estadisticas ? (
        <LoadingBlock alto={420} />
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,1fr)', lg: 'repeat(4,1fr)' },
              gap: 2,
              mb: 2.4,
            }}
          >
            <StatCard icono={<PeopleAltRoundedIcon />} etiqueta="Usuarios" valor={estadisticas.usuarios.total} detalle={`${estadisticas.usuarios.activos} activos`} color="#0EA5E9" fondo="rgba(14,165,233,.10)" />
            <StatCard icono={<CampaignRoundedIcon />} etiqueta="Reportes ciudadanos" valor={estadisticas.reportes.total} detalle={`${estadisticas.reportes.pendientes} pendientes de revisión`} color="#7C3AED" fondo="rgba(124,58,237,.10)" />
            <StatCard icono={<SensorsRoundedIcon />} etiqueta="Mediciones" valor={estadisticas.mediciones.total.toLocaleString('es-EC')} detalle={`${estadisticas.mediciones.hoy} en las últimas 24 h`} color="#0284C7" fondo="rgba(2,132,199,.10)" />
            <StatCard icono={<NotificationsActiveRoundedIcon />} etiqueta="Alertas" valor={estadisticas.alertas.total} detalle={`${estadisticas.alertas.activas} activas`} color="#F97316" fondo="rgba(249,115,22,.12)" />
          </Box>

          <Paper sx={{ borderRadius: 4, overflow: 'hidden', border: '1px solid #E3EBF5' }}>
            <Tabs
              value={tab}
              onChange={(_, v) => setTab(v)}
              sx={{ px: 2, borderBottom: '1px solid #E3EBF5', bgcolor: '#FBFDFF' }}
            >
              <Tab icon={<ShieldRoundedIcon />} iconPosition="start" label="Resumen" sx={{ fontWeight: 700, minHeight: 52 }} />
              <Tab icon={<PeopleAltRoundedIcon />} iconPosition="start" label="Usuarios" sx={{ fontWeight: 700, minHeight: 52 }} />
              <Tab icon={<HistoryRoundedIcon />} iconPosition="start" label="Auditoría" sx={{ fontWeight: 700, minHeight: 52 }} />
              <Tab icon={<TuneRoundedIcon />} iconPosition="start" label="Configuración" sx={{ fontWeight: 700, minHeight: 52 }} />
            </Tabs>

            {tab === 0 && (
              <Box sx={{ p: 2.6, display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' }, gap: 2.4 }}>
                <Box>
                  <Typography sx={{ fontWeight: 800, mb: 1.4 }}>Distribución del sistema</Typography>
                  {[
                    { icono: <TerrainRoundedIcon />, texto: 'Zonas activas', valor: estadisticas.zonas.total },
                    { icono: <SensorsRoundedIcon />, texto: 'Sensores activos', valor: `${estadisticas.sensores.activos} / ${estadisticas.sensores.total}` },
                    { icono: <CampaignRoundedIcon />, texto: 'Reportes validados', valor: `${estadisticas.reportes.validados} / ${estadisticas.reportes.total}` },
                    { icono: <NotificationsActiveRoundedIcon />, texto: 'Alertas activas', valor: `${estadisticas.alertas.activas} / ${estadisticas.alertas.total}` },
                  ].map((item) => (
                    <Box
                      key={item.texto}
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.4,
                        p: 1.4,
                        mb: 1,
                        borderRadius: 2.5,
                        background: '#F8FBFE',
                        border: '1px solid #EEF3F9',
                      }}
                    >
                      <Box sx={{ color: '#0EA5E9', display: 'flex' }}>{item.icono}</Box>
                      <Typography sx={{ flexGrow: 1, fontSize: '.85rem', fontWeight: 600, color: '#31506E' }}>{item.texto}</Typography>
                      <Typography sx={{ fontWeight: 800, color: '#0B2545' }}>{typeof item.valor === 'number' ? numero(item.valor, 0) : item.valor}</Typography>
                    </Box>
                  ))}
                </Box>
                <Box>
                  <Typography sx={{ fontWeight: 800, mb: 1.4 }}>Zonas con más alertas históricas</Typography>
                  {estadisticas.topZonas.map((z, i) => (
                    <Box key={z.nombre} sx={{ mb: 1.2 }}>
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.3 }}>
                        <Typography sx={{ fontSize: '.8rem', fontWeight: 600 }}>
                          {i + 1}. {z.nombre}
                        </Typography>
                        <Typography sx={{ fontSize: '.8rem', fontWeight: 800 }}>{z.alertas}</Typography>
                      </Box>
                      <Box sx={{ height: 7, bgcolor: '#EEF3F9', borderRadius: 5, overflow: 'hidden' }}>
                        <Box
                          sx={{
                            height: '100%',
                            width: `${Math.min(100, (z.alertas / Math.max(1, estadisticas.topZonas[0]?.alertas ?? 1)) * 100)}%`,
                            background: 'linear-gradient(90deg,#0EA5E9,#0B6B8F)',
                          }}
                        />
                      </Box>
                    </Box>
                  ))}
                  <Alert severity="warning" sx={{ mt: 2, borderRadius: 2.5 }}>
                    Los datos mostrados corresponden a una demostración académica y no a registros oficiales.
                  </Alert>
                </Box>
              </Box>
            )}

            {tab === 1 && (
              <Box sx={{ p: 2.6 }}>
                <Box sx={{ display: 'flex', gap: 2, mb: 2, flexWrap: 'wrap', alignItems: 'center' }}>
                  <TextField
                    size="small"
                    label="Buscar usuario"
                    value={buscar}
                    onChange={(e) => setBuscar(e.target.value)}
                    sx={{ minWidth: 280 }}
                  />
                  <Chip label={`${usuariosFiltrados.length} usuario(s)`} sx={{ bgcolor: '#EEF5FC', color: '#31506E' }} />
                </Box>
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Usuario</TableCell>
                        <TableCell>Rol</TableCell>
                        <TableCell>Teléfono</TableCell>
                        <TableCell>Último acceso</TableCell>
                        <TableCell>Activo</TableCell>
                        <TableCell align="right">Acciones</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {usuariosFiltrados.map((u) => {
                        const esYo = u.id === usuario?.id;
                        return (
                          <TableRow key={u.id} hover>
                            <TableCell>
                              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.2 }}>
                                <Avatar sx={{ width: 32, height: 32, bgcolor: '#0B2A4A', fontSize: '.74rem', fontWeight: 800 }}>
                                  {u.nombre.split(' ').slice(0, 2).map((p) => p[0]?.toUpperCase()).join('')}
                                </Avatar>
                                <Box>
                                  <Typography sx={{ fontWeight: 700, fontSize: '.82rem' }}>
                                    {u.nombre} {esYo && <Chip size="small" label="Tú" sx={{ height: 17, fontSize: '.58rem', ml: 0.5 }} />}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>{u.correo}</Typography>
                                </Box>
                              </Box>
                            </TableCell>
                            <TableCell>
                              <Chip
                                size="small"
                                label={u.rol}
                                sx={{ bgcolor: ROL_COLOR[u.rol]?.bg, color: ROL_COLOR[u.rol]?.color, fontWeight: 800, fontSize: '.65rem' }}
                              />
                            </TableCell>
                            <TableCell>{u.telefono ?? '—'}</TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{fechaHora(u.ultimo_acceso)}</TableCell>
                            <TableCell>
                              <Switch
                                size="small"
                                checked={Boolean(u.activo)}
                                disabled={esYo || guardando === u.id}
                                onChange={(e) => void actualizarUsuario(u, { activo: e.target.checked })}
                              />
                            </TableCell>
                            <TableCell align="right">
                              <TextField
                                select
                                size="small"
                                value={u.rol}
                                disabled={esYo || guardando === u.id}
                                onChange={(e) => void actualizarUsuario(u, { rol: e.target.value as Rol })}
                                sx={{ minWidth: 150, '& .MuiInputBase-root': { fontSize: '.74rem' } }}
                              >
                                {ROLES.map((r) => (
                                  <MenuItem key={r} value={r} sx={{ fontSize: '.78rem' }}>
                                    {r}
                                  </MenuItem>
                                ))}
                              </TextField>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </Box>
                <Typography variant="caption" sx={{ display: 'block', mt: 2, color: 'text.secondary' }}>
                  Por seguridad, no puedes desactivar tu propia cuenta ni cambiar tu propio rol.
                </Typography>
              </Box>
            )}

            {tab === 2 && (
              <Box sx={{ p: 2.6 }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1.6 }}>
                  <Typography sx={{ fontWeight: 800 }}>Registro de auditoría</Typography>
                  <Chip label={`${totalAuditoria} registro(s)`} sx={{ bgcolor: '#EEF5FC', color: '#31506E' }} />
                </Box>
                <Box sx={{ overflowX: 'auto', maxHeight: 520 }}>
                  <Table size="small" stickyHeader>
                    <TableHead>
                      <TableRow>
                        <TableCell>Fecha</TableCell>
                        <TableCell>Usuario</TableCell>
                        <TableCell>Acción</TableCell>
                        <TableCell>Entidad</TableCell>
                        <TableCell>Detalle</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {auditoria.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={5}>
                            <EmptyState titulo="Sin registros" descripcion="La auditoría se llenará con las acciones del sistema." />
                          </TableCell>
                        </TableRow>
                      ) : (
                        auditoria.map((r) => (
                          <TableRow key={r.id} hover>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{fechaHora(r.creado_en)}</TableCell>
                            <TableCell>{r.usuario_nombre ?? 'Sistema'}</TableCell>
                            <TableCell>
                              <Chip size="small" label={r.accion} sx={{ bgcolor: '#EEF5FC', color: '#31506E', fontSize: '.62rem', fontWeight: 700 }} />
                            </TableCell>
                            <TableCell>{r.entidad ?? '—'}</TableCell>
                            <TableCell>
                              <Tooltip title={r.detalle ? JSON.stringify(r.detalle) : ''}>
                                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', maxWidth: 280 }} noWrap>
                                  {r.detalle ? JSON.stringify(r.detalle) : '—'}
                                </Typography>
                              </Tooltip>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </Box>
              </Box>
            )}

            {tab === 3 && (
              <Box sx={{ p: 2.6 }}>
                <Typography sx={{ fontWeight: 800, mb: 0.4 }}>Configuración visible</Typography>
                <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
                  Parámetros internos registrados en la base de datos. Los secretos de entorno no se exponen aquí.
                </Typography>
                <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2,1fr)' }, gap: 1.6 }}>
                  {configuracion.map((c) => (
                    <Box key={c.clave} sx={{ p: 1.8, borderRadius: 3, border: '1px solid #E3EBF5', bgcolor: '#FBFDFF' }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                        <Typography sx={{ fontWeight: 800, fontSize: '.84rem', color: '#173A5E' }}>{c.clave}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>{fechaHora(c.actualizado_en)}</Typography>
                      </Box>
                      {c.descripcion && (
                        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mt: 0.3 }}>
                          {c.descripcion}
                        </Typography>
                      )}
                      <Divider sx={{ my: 1 }} />
                      <Typography
                        component="pre"
                        sx={{
                          m: 0,
                          fontSize: '.7rem',
                          color: '#31506E',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          maxHeight: 160,
                          overflow: 'auto',
                          fontFamily: 'Consolas, monospace',
                        }}
                      >
                        {JSON.stringify(c.valor, null, 2)}
                      </Typography>
                    </Box>
                  ))}
                </Box>
                <Box sx={{ mt: 2.4 }}>
                  <Typography sx={{ fontWeight: 800, mb: 1 }}>Buenas prácticas de seguridad</Typography>
                  <Stack spacing={0.8}>
                    {[
                      'Contraseñas cifradas con bcrypt y políticas mínimas de complejidad.',
                      'Sesiones con JWT y control de acceso por roles (ADMINISTRADOR, OPERADOR, CIUDADANO).',
                      'Secretos y credenciales fuera del repositorio mediante variables de entorno.',
                      'Limitación de tasa en autenticación y endpoints IoT.',
                      'Registro de auditoría de acciones sensibles.',
                    ].map((t) => (
                      <Box key={t} sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
                        <ShieldRoundedIcon sx={{ fontSize: 16, color: '#16A34A', mt: 0.2 }} />
                        <Typography variant="body2" sx={{ color: '#31506E' }}>{t}</Typography>
                      </Box>
                    ))}
                  </Stack>
                </Box>
              </Box>
            )}
          </Paper>
        </>
      )}
    </Box>
  );
}
