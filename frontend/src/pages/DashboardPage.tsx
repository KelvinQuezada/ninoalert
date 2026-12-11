import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import WaterDropRoundedIcon from '@mui/icons-material/WaterDropRounded';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import WavesRoundedIcon from '@mui/icons-material/WavesRounded';
import TerrainRoundedIcon from '@mui/icons-material/TerrainRounded';
import OpacityRoundedIcon from '@mui/icons-material/OpacityRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import ArrowForwardRoundedIcon from '@mui/icons-material/ArrowForwardRounded';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader';
import { RiskChip } from '../components/RiskChip';
import { SectionCard } from '../components/SectionCard';
import { StatCard } from '../components/StatCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingBlock, LoadingCards } from '../components/Loading';
import { ProyeccionCard } from '../components/ProyeccionCard';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { dashboardApi, iotApi, mensajeError, riesgoApi } from '../services/api';
import type { DashboardData, NivelRiesgo, PrediccionZona } from '../types';
import {
  RIESGO_COLOR,
  fechaHora,
  horaCorta,
  numero,
  ordenRiesgo,
  RIESGO_LABEL,
} from '../utils/riesgo';

const COLOR_NIVEL: Record<string, string> = {
  VERDE: RIESGO_COLOR.VERDE,
  AMARILLO: RIESGO_COLOR.AMARILLO,
  NARANJA: RIESGO_COLOR.NARANJA,
  ROJO: RIESGO_COLOR.ROJO,
};

function tooltipEstilo() {
  return {
    borderRadius: 10,
    border: '1px solid #E3EBF5',
    boxShadow: '0 12px 30px rgba(11,42,74,0.12)',
    fontSize: '.78rem',
  } as const;
}

export function DashboardPage() {
  const { usuario, tieneRol } = useAuth();
  const { ultimoEvento } = useSocket();
  const navegar = useNavigate();
  const [datos, setDatos] = useState<DashboardData | null>(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [simulando, setSimulando] = useState(false);
  const [avisoSimulador, setAvisoSimulador] = useState('');
  const [orden, setOrden] = useState<'riesgo' | 'nombre'>('riesgo');
  const [predicciones, setPredicciones] = useState<PrediccionZona[]>([]);
  const [zonaProyeccion, setZonaProyeccion] = useState('');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [resumen, proyecciones] = await Promise.allSettled([
        dashboardApi.resumen(),
        riesgoApi.predicciones(),
      ]);
      if (resumen.status === 'rejected') throw resumen.reason;
      setDatos(resumen.value);
      if (proyecciones.status === 'fulfilled') {
        setPredicciones(proyecciones.value);
      }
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
    if (['medicion', 'alerta-nueva', 'alerta-actualizada', 'simulador'].includes(ultimoEvento.tipo)) {
      const t = setTimeout(() => void cargar(true), 900);
      return () => clearTimeout(t);
    }
  }, [ultimoEvento, cargar]);

  const ejecutarSimulador = async () => {
    setSimulando(true);
    setAvisoSimulador('');
    try {
      const r = (await iotApi.simular()) as {
        lecturas: number;
        evaluaciones: number;
        alertas: number;
        intensidad: number;
      };
      setAvisoSimulador(
        `Ciclo simulado: ${r.lecturas} lecturas en ${r.evaluaciones} zonas · ${r.alertas} alerta(s) nueva(s) · intensidad ${r.intensidad}.`
      );
      await cargar(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setSimulando(false);
    }
  };

  const evaluacionesOrdenadas = useMemo(() => {
    if (!datos) return [];
    const copia = [...datos.evaluaciones];
    if (orden === 'riesgo') {
      copia.sort(
        (a, b) => ordenRiesgo(b.nivel) - ordenRiesgo(a.nivel) || b.puntaje - a.puntaje
      );
    } else {
      copia.sort((a, b) => a.zona_nombre.localeCompare(b.zona_nombre, 'es'));
    }
    return copia;
  }, [datos, orden]);

  useEffect(() => {
    if (zonaProyeccion || !evaluacionesOrdenadas.length) return;
    setZonaProyeccion(evaluacionesOrdenadas[0].zona_id);
  }, [evaluacionesOrdenadas, zonaProyeccion]);

  const prediccionSeleccionada = useMemo(() => {
    if (!predicciones.length) return null;
    return (
      predicciones.find((p) => p.zona_id === zonaProyeccion) ??
      predicciones.find((p) => p.zona_id === evaluacionesOrdenadas[0]?.zona_id) ??
      predicciones[0]
    );
  }, [predicciones, zonaProyeccion, evaluacionesOrdenadas]);

  const datosDona = useMemo(
    () =>
      datos
        ? (['AMARILLO', 'NARANJA', 'ROJO'] as NivelRiesgo[])
            .map((n) => ({ nombre: n, total: datos.alertasPorNivel[n] ?? 0 }))
            .filter((d) => d.total > 0)
        : [],
    [datos]
  );

  return (
    <Box className="fade-in">
      <PageHeader
        titulo={`Hola, ${usuario?.nombre?.split(' ')[0] ?? 'bienvenido'}`}
        subtitulo="Estado general del monitoreo de riesgos naturales en las zonas de demostración de todo el Ecuador."
        acciones={
          <>
            {tieneRol('ADMINISTRADOR', 'OPERADOR') && (
              <Button
                variant="outlined"
                color="secondary"
                startIcon={<ScienceRoundedIcon />}
                onClick={ejecutarSimulador}
                disabled={simulando}
              >
                {simulando ? 'Simulando…' : 'Simular lectura IoT'}
              </Button>
            )}
            <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={() => void cargar()} disabled={cargando}>
              Actualizar
            </Button>
          </>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2.4, borderRadius: 3 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}
      {avisoSimulador && (
        <Alert severity="success" sx={{ mb: 2.4, borderRadius: 3 }} onClose={() => setAvisoSimulador('')}>
          {avisoSimulador}
        </Alert>
      )}

      {cargando || !datos ? (
        <>
          <LoadingCards cantidad={4} />
          <Box sx={{ mt: 2.4 }}>
            <LoadingBlock alto={320} />
          </Box>
        </>
      ) : (
        <>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,1fr)', lg: 'repeat(4,1fr)' },
              gap: 2,
            }}
          >
            <StatCard
              icono={<TerrainRoundedIcon />}
              etiqueta="Nivel de riesgo general"
              valor={<RiskChip nivel={datos.kpis.nivelGeneral} etiquetaCompleta />}
              detalle={`${datos.kpis.zonasTotal} zonas monitoreadas`}
              color={COLOR_NIVEL[datos.kpis.nivelGeneral]}
              fondo={`${COLOR_NIVEL[datos.kpis.nivelGeneral]}1A`}
            />
            <StatCard
              icono={<NotificationsActiveRoundedIcon />}
              etiqueta="Alertas activas"
              valor={datos.kpis.alertasActivas}
              unidad={`/ ${datos.kpis.alertasTotal} totales`}
              detalle={`${datos.kpis.alertasCriticas} crítica(s) en nivel rojo`}
              color={RIESGO_COLOR.NARANJA}
              fondo="rgba(249,115,22,.12)"
            />
            <StatCard
              icono={<WaterDropRoundedIcon />}
              etiqueta="Lluvia máx. 24 h por zona"
              valor={numero(datos.kpis.precipitacion24h)}
              unidad="mm"
              detalle="Acumulado de sensores demostrativos"
              color="#0284C7"
              fondo="rgba(2,132,199,.10)"
            />
            <StatCard
              icono={<WavesRoundedIcon />}
              etiqueta="Nivel de río máximo"
              valor={numero(datos.kpis.nivelRioMax)}
              unidad="cm"
              detalle={`Humedad promedio ${numero(datos.kpis.humedadPromedio)} %`}
              color="#0B6B8F"
              fondo="rgba(11,107,143,.10)"
            />
          </Box>

          <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2.2 }}>
            <Chip
              icon={<SensorsRoundedIcon />}
              label={`${datos.kpis.sensoresActivos} de ${datos.kpis.sensoresTotal} sensores activos`}
              sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5', color: '#31506E' }}
            />
            <Chip
              icon={<OpacityRoundedIcon />}
              label={`${datos.kpis.sensoresSimulados} sensores simulados`}
              sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5', color: '#31506E' }}
            />
            <Chip
              icon={<ScienceRoundedIcon />}
              label="Datos de demostración · no oficiales"
              sx={{ bgcolor: 'rgba(245,158,11,.10)', color: '#8A6200', border: '1px solid rgba(245,158,11,.25)' }}
            />
            <Chip
              label={`Actualizado ${fechaHora(datos.actualizadoEn)}`}
              sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5', color: '#5B7290' }}
            />
          </Box>

          <Box sx={{ mt: 2.4 }}>
            <ProyeccionCard
              prediccion={prediccionSeleccionada}
              cargando={cargando}
              selector={
                <TextField
                  select
                  size="small"
                  label="Zona"
                  value={prediccionSeleccionada?.zona_id ?? ''}
                  onChange={(e) => setZonaProyeccion(e.target.value)}
                  sx={{ minWidth: 210, '& .MuiInputBase-root': { bgcolor: '#fff' } }}
                >
                  {evaluacionesOrdenadas.map((ev) => (
                    <MenuItem key={ev.zona_id} value={ev.zona_id}>
                      {ev.zona_nombre}
                    </MenuItem>
                  ))}
                </TextField>
              }
            />
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1.55fr 1fr' },
              gap: 2,
              mt: 2.4,
            }}
          >
            <SectionCard
              titulo="Lluvia acumulada por hora"
              subtitulo="Suma de todos los sensores en las últimas 24 horas (mm)"
              accion={<Chip size="small" label="24 h" sx={{ bgcolor: '#EEF5FC', color: '#0B2A4A' }} />}
            >
              <Box sx={{ height: 270 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={datos.series.lluvia} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gLluvia" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0EA5E9" stopOpacity={0.42} />
                        <stop offset="100%" stopColor="#0EA5E9" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
                    <XAxis
                      dataKey="hora"
                      tickFormatter={(v) => horaCorta(v as string)}
                      tick={{ fontSize: 11, fill: '#7A93AE' }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={26}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={tooltipEstilo()}
                      labelFormatter={(v) => fechaHora(v as string)}
                      formatter={(v) => [`${numero(Number(v))} mm`, 'Lluvia']}
                    />
                    <Area type="monotone" dataKey="valor" stroke="#0284C7" strokeWidth={2.4} fill="url(#gLluvia)" />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            </SectionCard>

            <SectionCard titulo="Alertas por nivel" subtitulo="Últimos 30 días">
              {datosDona.length === 0 ? (
                <EmptyState titulo="Sin alertas registradas" descripcion="El motor aún no ha generado alertas en el periodo." />
              ) : (
                <>
                  <Box sx={{ height: 190 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={datosDona} margin={{ top: 4, right: 8, left: -22, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
                        <XAxis dataKey="nombre" tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                        <Tooltip contentStyle={tooltipEstilo()} formatter={(v) => [`${v} alertas`, 'Total']} />
                        <Bar dataKey="total" radius={[8, 8, 0, 0]} barSize={42}>
                          {datosDona.map((d) => (
                            <Cell key={d.nombre} fill={COLOR_NIVEL[d.nombre]} />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </Box>
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8, mt: 1 }}>
                    {(['AMARILLO', 'NARANJA', 'ROJO'] as NivelRiesgo[]).map((n) => (
                      <Box key={n} sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <RiskChip nivel={n} etiquetaCompleta />
                        <Typography sx={{ fontWeight: 800, color: '#31506E' }}>{datos.alertasPorNivel[n] ?? 0}</Typography>
                      </Box>
                    ))}
                  </Box>
                </>
              )}
            </SectionCard>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', lg: '1.55fr 1fr' },
              gap: 2,
              mt: 2,
            }}
          >
            <SectionCard
              titulo="Estado de las zonas"
              subtitulo="Evaluación actual del motor de riesgos"
              sinPadding
              accion={
                <TextField
                  select
                  size="small"
                  value={orden}
                  onChange={(e) => setOrden(e.target.value as 'riesgo' | 'nombre')}
                  sx={{ width: 160, '& .MuiInputBase-root': { bgcolor: '#fff' } }}
                >
                  <MenuItem value="riesgo">Ordenar por riesgo</MenuItem>
                  <MenuItem value="nombre">Ordenar por nombre</MenuItem>
                </TextField>
              }
            >
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Zona</TableCell>
                      <TableCell>Riesgo</TableCell>
                      <TableCell align="right">Puntaje</TableCell>
                      <TableCell>Factor principal</TableCell>
                      <TableCell>Última medición</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {evaluacionesOrdenadas.map((ev) => {
                      const factor = [...ev.factores].sort((a, b) => b.puntos - a.puntos)[0];
                      return (
                        <TableRow key={ev.zona_id} hover>
                          <TableCell>
                            <Typography sx={{ fontWeight: 700, fontSize: '.84rem' }}>{ev.zona_nombre}</Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {ev.provincia}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <RiskChip nivel={ev.nivel} />
                          </TableCell>
                          <TableCell align="right">
                            <Typography sx={{ fontWeight: 800, color: COLOR_NIVEL[ev.nivel] }}>
                              {numero(ev.puntaje)}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" noWrap sx={{ maxWidth: 190 }}>
                              {factor ? `${factor.etiqueta}: ${numero(factor.valor)} ${factor.unidad}` : 'Sin datos'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {fechaHora(ev.ultima_medicion)}
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </Box>
            </SectionCard>

            <SectionCard
              titulo="Últimas alertas activas"
              subtitulo="Eventos preventivos generados por el motor"
              accion={
                <Button size="small" endIcon={<ArrowForwardRoundedIcon />} onClick={() => navegar('/alertas')}>
                  Ver todas
                </Button>
              }
            >
              {datos.ultimasAlertas.length === 0 ? (
                <EmptyState
                  titulo="Sin alertas activas"
                  descripcion="No hay alertas preventivas pendientes en este momento."
                />
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                  {datos.ultimasAlertas.map((a, i) => (
                    <Box key={a.id}>
                      {i > 0 && <Divider sx={{ my: 1.2 }} />}
                      <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'flex-start' }}>
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 800, fontSize: '.84rem', color: '#173A5E' }} noWrap>
                            {a.titulo}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {a.zona_nombre} · {fechaHora(a.creado_en)}
                          </Typography>
                        </Box>
                        <RiskChip nivel={a.nivel} />
                      </Box>
                      <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.4 }} noWrap>
                        {a.recomendacion}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              )}
            </SectionCard>
          </Box>

          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: 2,
              mt: 2,
            }}
          >
            <SectionCard titulo="Nivel de río (máx. por hora)" subtitulo="Últimas 24 horas (cm)">
              <Box sx={{ height: 230 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={datos.series.nivel} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gNivel" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0B6B8F" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#0B6B8F" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
                    <XAxis
                      dataKey="hora"
                      tickFormatter={(v) => horaCorta(v as string)}
                      tick={{ fontSize: 11, fill: '#7A93AE' }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={26}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={tooltipEstilo()}
                      labelFormatter={(v) => fechaHora(v as string)}
                      formatter={(v) => [`${numero(Number(v))} cm`, 'Nivel']}
                    />
                    <Area type="monotone" dataKey="valor" stroke="#0B6B8F" strokeWidth={2.4} fill="url(#gNivel)" />
                  </AreaChart>
                </ResponsiveContainer>
              </Box>
            </SectionCard>

            <SectionCard titulo="Historial de alertas" subtitulo="Cantidad por día en los últimos 7 días">
              {datos.historialAlertas.length === 0 ? (
                <EmptyState titulo="Sin historial" descripcion="Aún no hay alertas en los últimos 7 días." />
              ) : (
                <Box sx={{ height: 230 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={datos.historialAlertas} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
                      <XAxis
                        dataKey="dia"
                        tickFormatter={(v) =>
                          new Intl.DateTimeFormat('es-EC', { day: '2-digit', month: 'short' }).format(
                            new Date(`${v as string}T12:00:00`)
                          )
                        }
                        tick={{ fontSize: 11, fill: '#7A93AE' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                      <Tooltip contentStyle={tooltipEstilo()} />
                      <Bar dataKey="AMARILLO" name="Amarillo" stackId="a" fill={RIESGO_COLOR.AMARILLO} radius={[0, 0, 0, 0]} />
                      <Bar dataKey="NARANJA" name="Naranja" stackId="a" fill={RIESGO_COLOR.NARANJA} />
                      <Bar dataKey="ROJO" name="Rojo" stackId="a" fill={RIESGO_COLOR.ROJO} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </Box>
              )}
            </SectionCard>
          </Box>

          <Box sx={{ mt: 2, px: 0.5, color: 'text.secondary', display: 'flex', gap: 1, alignItems: 'flex-start' }}>
            <ScienceRoundedIcon sx={{ fontSize: 16, color: '#D97706', mt: 0.2 }} />
            <Typography variant="caption" sx={{ lineHeight: 1.6 }}>
              Este panel usa datos simulados con fines de demostración académica. La escala de riesgo
              ({RIESGO_LABEL.VERDE.toLowerCase()}, precaución, riesgo alto y crítico) no reemplaza las alertas
              oficiales del SGR, ECU 911 o INHAMI.
            </Typography>
          </Box>
        </>
      )}
    </Box>
  );
}
