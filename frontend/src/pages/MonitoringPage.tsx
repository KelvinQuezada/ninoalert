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
import AddCircleOutlineRoundedIcon from '@mui/icons-material/AddCircleOutlineRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import WifiRoundedIcon from '@mui/icons-material/WifiRounded';
import WifiOffRoundedIcon from '@mui/icons-material/WifiOffRounded';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PageHeader } from '../components/PageHeader';
import { SectionCard } from '../components/SectionCard';
import { EmptyState } from '../components/EmptyState';
import { LoadingBlock } from '../components/Loading';
import { RiskChip } from '../components/RiskChip';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { iotApi, medicionesApi, mensajeError, sensoresApi, zonasApi } from '../services/api';
import type { Medicion, Sensor, Zona } from '../types';
import { TIPOS_SENSOR, fechaHora, horaCorta, numero } from '../utils/riesgo';

const ESTADO_SENSOR: Record<string, { color: string; fondo: string }> = {
  ACTIVO: { color: '#15803D', fondo: 'rgba(22,163,74,.10)' },
  INACTIVO: { color: '#64748B', fondo: 'rgba(148,163,184,.16)' },
  MANTENIMIENTO: { color: '#B45309', fondo: 'rgba(245,158,11,.14)' },
};

const CAMPOS: Record<string, { clave: keyof Formulario; etiqueta: string; unidad: string }[]> = {
  LLUVIA: [{ clave: 'precipitacionMm', etiqueta: 'Precipitación', unidad: 'mm' }],
  NIVEL_AGUA: [{ clave: 'nivelAguaCm', etiqueta: 'Nivel de agua', unidad: 'cm' }],
  HUMEDAD_SUELO: [{ clave: 'humedadSueloPct', etiqueta: 'Humedad del suelo', unidad: '%' }],
  TEMPERATURA: [{ clave: 'temperaturaC', etiqueta: 'Temperatura', unidad: '°C' }],
  MULTISENSOR: [
    { clave: 'precipitacionMm', etiqueta: 'Precipitación', unidad: 'mm' },
    { clave: 'nivelAguaCm', etiqueta: 'Nivel de agua', unidad: 'cm' },
    { clave: 'humedadSueloPct', etiqueta: 'Humedad del suelo', unidad: '%' },
    { clave: 'temperaturaC', etiqueta: 'Temperatura', unidad: '°C' },
  ],
};

type Formulario = {
  precipitacionMm: string;
  nivelAguaCm: string;
  humedadSueloPct: string;
  temperaturaC: string;
};

const FORM_VACIO: Formulario = {
  precipitacionMm: '',
  nivelAguaCm: '',
  humedadSueloPct: '',
  temperaturaC: '',
};

function valorMetrica(m: Medicion, tipo: string): number | null {
  switch (tipo) {
    case 'LLUVIA':
      return m.precipitacion_mm;
    case 'NIVEL_AGUA':
      return m.nivel_agua_cm;
    case 'HUMEDAD_SUELO':
      return m.humedad_suelo_pct;
    case 'TEMPERATURA':
      return m.temperatura_c;
    default: {
      const valores = [m.precipitacion_mm, m.nivel_agua_cm, m.humedad_suelo_pct, m.temperatura_c].filter(
        (v): v is number => v !== null
      );
      return valores.length ? valores[0] : null;
    }
  }
}

export function MonitoringPage() {
  const { tieneRol } = useAuth();
  const { ultimoEvento } = useSocket();
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [mediciones, setMediciones] = useState<Medicion[]>([]);
  const [zonaFiltro, setZonaFiltro] = useState('TODAS');
  const [tipoFiltro, setTipoFiltro] = useState('TODOS');
  const [sensorSeleccionado, setSensorSeleccionado] = useState<string>('');
  const [tab, setTab] = useState(0);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [dialogo, setDialogo] = useState(false);
  const [form, setForm] = useState<Formulario>(FORM_VACIO);
  const [sensorManual, setSensorManual] = useState('');
  const [zonaManual, setZonaManual] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [simulando, setSimulando] = useState(false);
  const [aviso, setAviso] = useState('');

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [z, s, m] = await Promise.all([
        zonasApi.listar(false),
        sensoresApi.listar(),
        medicionesApi.listar({ limite: 250 }),
      ]);
      setZonas(z);
      setSensores(s);
      setMediciones(m);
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
    if (['medicion', 'simulador', 'alerta-nueva'].includes(ultimoEvento.tipo)) {
      const t = setTimeout(() => void cargar(true), 900);
      return () => clearTimeout(t);
    }
  }, [ultimoEvento, cargar]);

  const sensoresFiltrados = useMemo(
    () =>
      sensores.filter(
        (s) =>
          (zonaFiltro === 'TODAS' || s.zona_id === zonaFiltro) &&
          (tipoFiltro === 'TODOS' || s.tipo === tipoFiltro)
      ),
    [sensores, zonaFiltro, tipoFiltro]
  );

  useEffect(() => {
    if (!sensorSeleccionado && sensoresFiltrados.length) {
      setSensorSeleccionado(sensoresFiltrados[0].id);
    } else if (sensorSeleccionado && !sensoresFiltrados.some((s) => s.id === sensorSeleccionado)) {
      setSensorSeleccionado(sensoresFiltrados[0]?.id ?? '');
    }
  }, [sensoresFiltrados, sensorSeleccionado]);

  const sensor = sensores.find((s) => s.id === sensorSeleccionado);

  const medicionesSensor = useMemo(() => {
    if (!sensor) return [];
    return mediciones
      .filter((m) => m.sensor_id === sensor.id)
      .slice()
      .reverse()
      .map((m) => ({
        hora: m.registrado_en,
        valor: valorMetrica(m, sensor.tipo),
        fuente: m.fuente,
      }))
      .filter((m): m is { hora: string; valor: number; fuente: Medicion['fuente'] } => m.valor !== null);
  }, [mediciones, sensor]);

  const medicionesFiltradas = useMemo(
    () =>
      mediciones.filter(
        (m) =>
          (zonaFiltro === 'TODAS' || m.zona_id === zonaFiltro) &&
          (tipoFiltro === 'TODOS' || m.sensor_tipo === tipoFiltro) &&
          (!sensorSeleccionado || !sensor || m.sensor_id === sensorSeleccionado || tab === 0)
      ),
    [mediciones, zonaFiltro, tipoFiltro, sensorSeleccionado, sensor, tab]
  );

  const ejecutarSimulador = async () => {
    setSimulando(true);
    setAviso('');
    try {
      const r = (await iotApi.simular()) as { lecturas: number; zonas: number; alertas: number };
      setAviso(`Simulación completada: ${r.lecturas} lecturas en ${r.zonas} zonas y ${r.alertas} alerta(s).`);
      await cargar(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setSimulando(false);
    }
  };

  const abrirManual = () => {
    const zonaInicial =
      zonaFiltro !== 'TODAS' ? zonaFiltro : sensoresFiltrados[0]?.zona_id ?? zonas[0]?.id ?? '';
    const sensorInicial = sensores.find((s) => s.zona_id === zonaInicial)?.id ?? '';
    setForm(FORM_VACIO);
    setZonaManual(zonaInicial);
    setSensorManual(sensorInicial);
    setDialogo(true);
  };

  const sensoresZonaManual = useMemo(
    () => sensores.filter((s) => s.zona_id === zonaManual),
    [sensores, zonaManual]
  );

  const guardarManual = async () => {
    if (!sensorManual) {
      setError('Selecciona un sensor.');
      return;
    }
    const sensorObj = sensores.find((s) => s.id === sensorManual);
    const campos = CAMPOS[sensorObj?.tipo ?? 'MULTISENSOR'] ?? CAMPOS.MULTISENSOR;
    const cuerpo: Record<string, unknown> = { sensorId: sensorManual };
    let enviados = 0;
    for (const c of campos) {
      const valor = form[c.clave];
      if (valor.trim() !== '') {
        const n = Number(valor.replace(',', '.'));
        if (!Number.isFinite(n)) {
          setError(`El valor de ${c.etiqueta} no es válido.`);
          return;
        }
        cuerpo[c.clave] = n;
        enviados += 1;
      }
    }
    if (!enviados) {
      setError('Ingresa al menos una medición.');
      return;
    }
    setGuardando(true);
    try {
      const resultado = (await medicionesApi.crear(cuerpo)) as {
        evaluacion?: { evaluacion?: { nivel?: string } } | null;
      };
      const nivel = resultado?.evaluacion?.evaluacion?.nivel;
      const zonaNombre = zonas.find((z) => z.id === zonaManual)?.nombre;
      setDialogo(false);
      setAviso(
        nivel
          ? `Medición registrada en ${zonaNombre ?? 'la zona'}: el motor la evaluó como ${nivel}.`
          : 'Medición manual registrada y evaluada por el motor de riesgos.'
      );
      await cargar(true);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setGuardando(false);
    }
  };

  const camposFormulario = CAMPOS[sensorManual ? sensores.find((s) => s.id === sensorManual)?.tipo ?? 'MULTISENSOR' : 'MULTISENSOR'] ?? CAMPOS.MULTISENSOR;

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="Monitoreo ambiental"
        subtitulo="Lecturas de los sensores de demostración, historial de mediciones y registro manual de datos."
        acciones={
          <>
            {tieneRol('ADMINISTRADOR', 'OPERADOR') && (
              <>
                <Button variant="outlined" startIcon={<AddCircleOutlineRoundedIcon />} onClick={abrirManual}>
                  Medición manual
                </Button>
                <Button
                  variant="outlined"
                  color="secondary"
                  startIcon={<ScienceRoundedIcon />}
                  onClick={ejecutarSimulador}
                  disabled={simulando}
                >
                  {simulando ? 'Simulando…' : 'Simulador IoT'}
                </Button>
              </>
            )}
            <Button variant="contained" startIcon={<RefreshRoundedIcon />} onClick={() => void cargar()} disabled={cargando}>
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

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', lg: '1fr 1fr 1fr' },
          gap: 2,
          mb: 2.4,
        }}
      >
        <TextField
          select
          label="Zona"
          size="small"
          value={zonaFiltro}
          onChange={(e) => setZonaFiltro(e.target.value)}
          fullWidth
        >
          <MenuItem value="TODAS">Todas las zonas</MenuItem>
          {zonas.map((z) => (
            <MenuItem key={z.id} value={z.id}>
              {z.nombre}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Tipo de sensor"
          size="small"
          value={tipoFiltro}
          onChange={(e) => setTipoFiltro(e.target.value)}
          fullWidth
        >
          <MenuItem value="TODOS">Todos los tipos</MenuItem>
          {Object.entries(TIPOS_SENSOR).map(([k, v]) => (
            <MenuItem key={k} value={k}>
              {v}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          label="Sensor para gráfico"
          size="small"
          value={sensorSeleccionado}
          onChange={(e) => setSensorSeleccionado(e.target.value)}
          fullWidth
        >
          {sensoresFiltrados.length === 0 && <MenuItem value="">Sin sensores</MenuItem>}
          {sensoresFiltrados.map((s) => (
            <MenuItem key={s.id} value={s.id}>
              {s.codigo} · {s.nombre}
            </MenuItem>
          ))}
        </TextField>
      </Box>

      {cargando ? (
        <LoadingBlock alto={380} />
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', xl: '1.6fr 1fr' }, gap: 2 }}>
          <SectionCard
            titulo={sensor ? `${sensor.nombre}` : 'Historial del sensor'}
            subtitulo={
              sensor
                ? `${TIPOS_SENSOR[sensor.tipo] ?? sensor.tipo} · Zona ${sensor.zona_nombre ?? '—'} · últimas lecturas disponibles`
                : 'Selecciona un sensor para ver su historial'
            }
            accion={
              sensor ? (
                <Chip
                  size="small"
                  label={sensor.estado}
                  sx={{
                    bgcolor: ESTADO_SENSOR[sensor.estado]?.fondo,
                    color: ESTADO_SENSOR[sensor.estado]?.color,
                    fontWeight: 800,
                  }}
                />
              ) : undefined
            }
          >
            {medicionesSensor.length === 0 ? (
              <EmptyState titulo="Sin lecturas" descripcion="Este sensor todavía no tiene mediciones registradas." />
            ) : (
              <Box sx={{ height: 330 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={medicionesSensor} margin={{ top: 10, right: 12, left: -14, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
                    <XAxis
                      dataKey="hora"
                      tickFormatter={(v) => horaCorta(v as string)}
                      tick={{ fontSize: 11, fill: '#7A93AE' }}
                      axisLine={false}
                      tickLine={false}
                      minTickGap={30}
                    />
                    <YAxis tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
                    <ChartTooltip
                      contentStyle={{ borderRadius: 10, border: '1px solid #E3EBF5', fontSize: '.78rem' }}
                      labelFormatter={(v) => fechaHora(v as string)}
                      formatter={(v) => [numero(Number(v), 2), sensor ? TIPOS_SENSOR[sensor.tipo] : 'Valor']}
                    />
                    <Line
                      type="monotone"
                      dataKey="valor"
                      stroke="#0EA5E9"
                      strokeWidth={2.4}
                      dot={false}
                      activeDot={{ r: 5 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            )}
          </SectionCard>

          <SectionCard titulo="Sensores" subtitulo={`${sensoresFiltrados.length} sensor(es) según los filtros`} sinPadding>
            <Box sx={{ maxHeight: 368, overflowY: 'auto' }}>
              {sensoresFiltrados.length === 0 ? (
                <EmptyState titulo="Sin sensores" descripcion="Ajusta los filtros para ver otros dispositivos." />
              ) : (
                sensoresFiltrados.map((s) => (
                  <Box
                    key={s.id}
                    onClick={() => setSensorSeleccionado(s.id)}
                    sx={{
                      px: 2.2,
                      py: 1.4,
                      borderBottom: '1px solid #EEF3F9',
                      cursor: 'pointer',
                      background: s.id === sensorSeleccionado ? '#F0F8FF' : 'transparent',
                      '&:hover': { background: '#F7FAFE' },
                    }}
                  >
                    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}>
                        {s.estado === 'ACTIVO' ? (
                          <WifiRoundedIcon sx={{ fontSize: 17, color: '#16A34A' }} />
                        ) : (
                          <WifiOffRoundedIcon sx={{ fontSize: 17, color: '#94A3B8' }} />
                        )}
                        <Box sx={{ minWidth: 0 }}>
                          <Typography sx={{ fontWeight: 700, fontSize: '.82rem' }} noWrap>
                            {s.codigo}
                          </Typography>
                          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
                            {s.zona_nombre}
                          </Typography>
                        </Box>
                      </Box>
                      <Chip
                        size="small"
                        label={TIPOS_SENSOR[s.tipo] ?? s.tipo}
                        sx={{ bgcolor: '#EEF5FC', color: '#31506E', fontSize: '.65rem' }}
                      />
                    </Box>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mt: 0.6 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        Última lectura: {fechaHora(s.ultima_lectura)}
                      </Typography>
                      {s.es_simulado && (
                        <Chip
                          size="small"
                          label="Simulado"
                          sx={{ height: 18, fontSize: '.6rem', bgcolor: 'rgba(245,158,11,.12)', color: '#92600A' }}
                        />
                      )}
                    </Box>
                  </Box>
                ))
              )}
            </Box>
          </SectionCard>
        </Box>
      )}

      <Box sx={{ mt: 2.4 }}>
        <SectionCard titulo="Registro de mediciones" subtitulo="Últimos registros en la base de datos" sinPadding>
          <Tabs
            value={tab}
            onChange={(_, v) => setTab(v)}
            sx={{ px: 2, borderBottom: '1px solid #E3EBF5', minHeight: 44 }}
          >
            <Tab label="Todas las mediciones" sx={{ fontWeight: 700, fontSize: '.8rem' }} />
            <Tab label="Solo el sensor seleccionado" sx={{ fontWeight: 700, fontSize: '.8rem' }} />
          </Tabs>
          <Box sx={{ overflowX: 'auto', maxHeight: 430 }}>
            <Table size="small" stickyHeader>
              <TableHead>
                <TableRow>
                  <TableCell>Fecha y hora</TableCell>
                  <TableCell>Sensor</TableCell>
                  <TableCell>Zona</TableCell>
                  <TableCell align="right">Lluvia (mm)</TableCell>
                  <TableCell align="right">Nivel (cm)</TableCell>
                  <TableCell align="right">Humedad (%)</TableCell>
                  <TableCell align="right">Temp. (°C)</TableCell>
                  <TableCell>Fuente</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {medicionesFiltradas.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8}>
                      <EmptyState titulo="Sin mediciones" descripcion="No hay registros que coincidan con los filtros." />
                    </TableCell>
                  </TableRow>
                ) : (
                  medicionesFiltradas.map((m) => (
                    <TableRow key={m.id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap' }}>{fechaHora(m.registrado_en)}</TableCell>
                      <TableCell>
                        <Typography sx={{ fontSize: '.8rem', fontWeight: 700 }}>
                          {m.sensor_codigo ?? '—'}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {TIPOS_SENSOR[m.sensor_tipo ?? ''] ?? m.sensor_tipo}
                        </Typography>
                      </TableCell>
                      <TableCell>{m.zona_nombre}</TableCell>
                      <TableCell align="right">{m.precipitacion_mm === null ? '—' : numero(m.precipitacion_mm, 2)}</TableCell>
                      <TableCell align="right">{m.nivel_agua_cm === null ? '—' : numero(m.nivel_agua_cm, 2)}</TableCell>
                      <TableCell align="right">{m.humedad_suelo_pct === null ? '—' : numero(m.humedad_suelo_pct, 2)}</TableCell>
                      <TableCell align="right">{m.temperatura_c === null ? '—' : numero(m.temperatura_c, 2)}</TableCell>
                      <TableCell>
                        <Tooltip title={m.fuente === 'SIMULADOR' ? 'Dato generado por el simulador' : m.fuente === 'MANUAL' ? 'Registrado manualmente por un operador' : 'Enviado por un dispositivo IoT'}>
                          <Chip
                            size="small"
                            label={m.fuente}
                            sx={{
                              fontSize: '.62rem',
                              bgcolor:
                                m.fuente === 'SIMULADOR'
                                  ? 'rgba(245,158,11,.12)'
                                  : m.fuente === 'MANUAL'
                                    ? 'rgba(14,165,233,.12)'
                                    : 'rgba(22,163,74,.12)',
                              color: m.fuente === 'SIMULADOR' ? '#92600A' : m.fuente === 'MANUAL' ? '#0369A1' : '#15803D',
                            }}
                          />
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </Box>
        </SectionCard>
      </Box>

      <Dialog open={dialogo} onClose={() => !guardando && setDialogo(false)} maxWidth="sm" fullWidth>
        <DialogTitle sx={{ fontWeight: 800 }}>Registrar medición manual</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
            La medición se evalúa automáticamente con el motor de riesgos y puede generar alertas preventivas.
          </Typography>
          <Stack spacing={2}>
            <TextField
              select
              label="Zona"
              value={zonaManual}
              onChange={(e) => {
                const zonaId = e.target.value;
                setZonaManual(zonaId);
                setSensorManual(sensores.find((s) => s.zona_id === zonaId)?.id ?? '');
                setForm(FORM_VACIO);
              }}
              fullWidth
            >
              {zonas.map((z) => (
                <MenuItem key={z.id} value={z.id}>
                  {z.nombre}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Sensor"
              value={sensorManual}
              onChange={(e) => {
                setSensorManual(e.target.value);
                setForm(FORM_VACIO);
              }}
              fullWidth
              helperText={
                sensoresZonaManual.length
                  ? undefined
                  : 'Esta zona no tiene sensores registrados.'
              }
            >
              {sensoresZonaManual.map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.codigo} · {s.nombre}
                </MenuItem>
              ))}
            </TextField>
            <Divider />
            {camposFormulario.map((c) => (
              <TextField
                key={c.clave}
                label={`${c.etiqueta} (${c.unidad})`}
                value={form[c.clave]}
                onChange={(e) => setForm((f) => ({ ...f, [c.clave]: e.target.value }))}
                fullWidth
                inputProps={{ inputMode: 'decimal' }}
              />
            ))}
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary' }}>
              <SensorsRoundedIcon sx={{ fontSize: 16 }} />
              <Typography variant="caption">
                Puedes completar solo los campos disponibles en el sensor.
              </Typography>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.4 }}>
          <Button color="inherit" onClick={() => setDialogo(false)} disabled={guardando}>
            Cancelar
          </Button>
          <Button variant="contained" onClick={guardarManual} disabled={guardando}>
            {guardando ? 'Guardando…' : 'Registrar medición'}
          </Button>
        </DialogActions>
      </Dialog>

      <Box sx={{ mt: 2, display: 'flex', gap: 1, alignItems: 'center', color: 'text.secondary' }}>
        <RiskChip nivel="AMARILLO" etiquetaCompleta />
        <Typography variant="caption">
          Los datos mostrados son simulados para demostración. No usar para decisiones de evacuación.
        </Typography>
      </Box>
    </Box>
  );
}
