import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  Paper,
  Switch,
  Tooltip,
  Typography,
} from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import LayersRoundedIcon from '@mui/icons-material/LayersRounded';
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap } from 'react-leaflet';
import { PageHeader } from '../components/PageHeader';
import { ProyeccionCard } from '../components/ProyeccionCard';
import { RiskChip } from '../components/RiskChip';
import { LoadingBlock } from '../components/Loading';
import { useSocket } from '../context/SocketContext';
import { refugiosApi, reportesApi, riesgoApi, sensoresApi, zonasApi, mensajeError } from '../services/api';
import type { NivelRiesgo, PrediccionZona, Refugio, Reporte, Sensor, Zona } from '../types';
import { RIESGO_COLOR, RIESGO_LABEL, TIPOS_REPORTE, fechaHora, numero } from '../utils/riesgo';

function MapController({ centro }: { centro: [number, number] | null }) {
  const map = useMap();
  useEffect(() => {
    if (centro) map.flyTo(centro, Math.max(map.getZoom(), 11), { duration: 0.8 });
  }, [centro, map]);
  return null;
}

function popupRiesgo(nivel: NivelRiesgo) {
  return (
    <Chip
      size="small"
      label={RIESGO_LABEL[nivel]}
      sx={{ height: 20, fontSize: '.62rem', bgcolor: `${RIESGO_COLOR[nivel]}20`, color: RIESGO_COLOR[nivel], fontWeight: 800 }}
    />
  );
}

export function MapPage() {
  const { ultimoEvento } = useSocket();
  const [zonas, setZonas] = useState<Zona[]>([]);
  const [sensores, setSensores] = useState<Sensor[]>([]);
  const [reportes, setReportes] = useState<Reporte[]>([]);
  const [refugios, setRefugios] = useState<Refugio[]>([]);
  const [predicciones, setPredicciones] = useState<PrediccionZona[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [capas, setCapas] = useState({ zonas: true, sensores: true, reportes: true, refugios: true });
  const [centro, setCentro] = useState<[number, number] | null>(null);
  const [zonaActiva, setZonaActiva] = useState<string | null>(null);

  const cargar = useCallback(async (silencioso = false) => {
    if (!silencioso) setCargando(true);
    try {
      const [z, s, r, ref, preds] = await Promise.all([
        zonasApi.listar(true),
        sensoresApi.listar(),
        reportesApi.listar({ estado: 'VALIDADO' }),
        refugiosApi.listar(),
        riesgoApi.predicciones().catch(() => [] as PrediccionZona[]),
      ]);
      setZonas(z);
      setSensores(s);
      setReportes(r);
      setRefugios(ref);
      setPredicciones(preds);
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
    if (['alerta-nueva', 'alerta-actualizada', 'reporte', 'simulador', 'medicion'].includes(ultimoEvento.tipo)) {
      const t = setTimeout(() => void cargar(true), 1200);
      return () => clearTimeout(t);
    }
  }, [ultimoEvento, cargar]);

  const resumen = useMemo(() => {
    const conteo: Record<NivelRiesgo, number> = { VERDE: 0, AMARILLO: 0, NARANJA: 0, ROJO: 0 };
    zonas.forEach((z) => {
      if (z.riesgo) conteo[z.riesgo.nivel] += 1;
    });
    return conteo;
  }, [zonas]);

  const prediccionSeleccionada = useMemo(() => {
    if (!predicciones.length) return null;
    return (
      predicciones.find((p) => p.zona_id === zonaActiva) ??
      predicciones.find((p) => p.zona_id === zonas[0]?.id) ??
      predicciones[0]
    );
  }, [predicciones, zonaActiva, zonas]);

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="Mapa interactivo"
        subtitulo="Zonas monitoreadas, sensores, reportes ciudadanos validados y puntos de atención de demostración."
        acciones={
          <Tooltip title="Actualizar capas y datos">
            <IconButton
              onClick={() => void cargar()}
              disabled={cargando}
              sx={{ bgcolor: '#0B2A4A', color: '#fff', '&:hover': { bgcolor: '#123F6B' } }}
            >
              <RefreshRoundedIcon />
            </IconButton>
          </Tooltip>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', lg: '1fr 320px' }, gap: 2 }}>
        <Box>
          {cargando ? (
            <LoadingBlock alto={600} />
          ) : (
            <Box
              sx={{
                borderRadius: 4,
                overflow: 'hidden',
                border: '1px solid #DCE7F3',
                boxShadow: '0 18px 45px rgba(11,42,74,0.08)',
                height: { xs: 460, md: 620 },
              }}
            >
              <MapContainer
                center={[-1.7, -78.4]}
                zoom={6}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                  url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                <MapController centro={centro} />

                {capas.zonas &&
                  zonas.map((z) => {
                    const nivel = z.riesgo?.nivel ?? 'VERDE';
                    return (
                      <Circle
                        key={`zona-${z.id}`}
                        center={[z.latitud, z.longitud]}
                        radius={z.radio_km * 1000}
                        pathOptions={{
                          color: RIESGO_COLOR[nivel],
                          fillColor: RIESGO_COLOR[nivel],
                          fillOpacity: 0.22,
                          weight: 2.5,
                        }}
                        eventHandlers={{
                          click: () => {
                            setCentro([z.latitud, z.longitud]);
                            setZonaActiva(z.id);
                          },
                        }}
                      >
                        <Popup>
                          <Typography sx={{ fontWeight: 800, mb: 0.4 }}>{z.nombre}</Typography>
                          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.6 }}>
                            {popupRiesgo(nivel)}
                            <Typography variant="caption" sx={{ color: '#5B7290' }}>
                              Puntaje {numero(z.riesgo?.puntaje)}
                            </Typography>
                          </Box>
                          <Typography variant="body2" sx={{ color: '#5B7290' }}>
                            {z.provincia}
                            {z.canton ? ` · ${z.canton}` : ''}
                          </Typography>
                          <Typography variant="body2" sx={{ mt: 0.4 }}>
                            {z.riesgo?.resumen}
                          </Typography>
                          <Typography variant="caption" sx={{ display: 'block', mt: 0.8, color: '#8AA3BC' }}>
                            Radio aproximado {numero(z.radio_km, 0)} km · {z.sensores_activos ?? 0} sensor(es) activo(s)
                          </Typography>
                        </Popup>
                      </Circle>
                    );
                  })}

                {capas.sensores &&
                  sensores.map((s) => (
                    <CircleMarker
                      key={`sensor-${s.id}`}
                      center={[s.latitud, s.longitud]}
                      radius={4}
                      pathOptions={{
                        color: '#fff',
                        weight: 1.2,
                        fillColor: s.estado === 'ACTIVO' ? '#0EA5E9' : '#94A3B8',
                        fillOpacity: 0.85,
                      }}
                    >
                      <Popup>
                        <Typography sx={{ fontWeight: 800 }}>{s.codigo}</Typography>
                        <Typography variant="body2" sx={{ color: '#5B7290' }}>
                          {s.nombre}
                        </Typography>
                        <Divider sx={{ my: 0.7 }} />
                        <Typography variant="caption" sx={{ display: 'block' }}>
                          Estado: <strong>{s.estado}</strong> · {s.es_simulado ? 'simulado' : 'dispositivo real'}
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block' }}>
                          Última lectura: {fechaHora(s.ultima_lectura)}
                        </Typography>
                      </Popup>
                    </CircleMarker>
                  ))}

                {capas.reportes &&
                  reportes.map((r) => (
                    <CircleMarker
                      key={`reporte-${r.id}`}
                      center={[r.latitud, r.longitud]}
                      radius={7}
                      pathOptions={{ color: '#fff', weight: 2, fillColor: '#7C3AED', fillOpacity: 0.95 }}
                    >
                      <Popup>
                        <Typography sx={{ fontWeight: 800 }}>{TIPOS_REPORTE[r.tipo] ?? r.tipo}</Typography>
                        <Typography variant="body2" sx={{ mt: 0.4 }}>
                          {r.descripcion}
                        </Typography>
                        <Typography variant="caption" sx={{ display: 'block', mt: 0.6, color: '#8AA3BC' }}>
                          Reporte validado · {r.zona_nombre ?? 'Sin zona'} · {fechaHora(r.creado_en)}
                        </Typography>
                      </Popup>
                    </CircleMarker>
                  ))}

                {capas.refugios &&
                  refugios.map((r) => (
                    <CircleMarker
                      key={`refugio-${r.id}`}
                      center={[r.latitud, r.longitud]}
                      radius={7}
                      pathOptions={{ color: '#fff', weight: 2, fillColor: '#0F766E', fillOpacity: 0.95 }}
                    >
                      <Popup>
                        <Typography sx={{ fontWeight: 800 }}>{r.nombre}</Typography>
                        <Typography variant="body2" sx={{ mt: 0.3, color: '#5B7290' }}>
                          {r.direccion}
                        </Typography>
                        <Box sx={{ mt: 0.6, display: 'flex', gap: 0.6, flexWrap: 'wrap' }}>
                          <Chip size="small" label={r.es_demostrativo ? 'Punto demostrativo' : 'Verificado'} sx={{ height: 20, fontSize: '.6rem' }} />
                          {r.capacidad && (
                            <Chip size="small" label={`Capacidad ${r.capacidad}`} sx={{ height: 20, fontSize: '.6rem' }} />
                          )}
                        </Box>
                        <Typography variant="caption" sx={{ display: 'block', mt: 0.6, color: '#B45309' }}>
                          Registro de demostración, no verificado por autoridades.
                        </Typography>
                      </Popup>
                    </CircleMarker>
                  ))}

                {/* Punto fijo por zona: garantiza que el color del riesgo se vea
                    incluso con el mapa alejado, donde el círculo geográfico es pequeño. */}
                {capas.zonas &&
                  zonas.map((z) => {
                    const nivel = z.riesgo?.nivel ?? 'VERDE';
                    return (
                      <CircleMarker
                        key={`zona-centro-${z.id}`}
                        center={[z.latitud, z.longitud]}
                        radius={11}
                        interactive={false}
                        pathOptions={{
                          color: '#fff',
                          weight: 2.5,
                          fillColor: RIESGO_COLOR[nivel],
                          fillOpacity: 0.95,
                        }}
                      />
                    );
                  })}
              </MapContainer>
            </Box>
          )}
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Paper sx={{ p: 2.2, borderRadius: 4 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.2 }}>
              <LayersRoundedIcon sx={{ color: '#0EA5E9', fontSize: 20 }} />
              <Typography sx={{ fontWeight: 800, fontSize: '.92rem' }}>Capas del mapa</Typography>
            </Box>
            {(
              [
                ['zonas', 'Zonas de riesgo'],
                ['sensores', 'Sensores'],
                ['reportes', 'Reportes validados'],
                ['refugios', 'Puntos de atención'],
              ] as const
            ).map(([clave, texto]) => (
              <FormControlLabel
                key={clave}
                control={
                  <Switch
                    checked={capas[clave]}
                    onChange={(e) => setCapas((c) => ({ ...c, [clave]: e.target.checked }))}
                    size="small"
                  />
                }
                label={<Typography sx={{ fontSize: '.82rem' }}>{texto}</Typography>}
                sx={{ display: 'flex', ml: 0 }}
              />
            ))}
            <Divider sx={{ my: 1.4 }} />
            <Typography sx={{ fontSize: '.68rem', fontWeight: 800, letterSpacing: '.1em', color: 'text.secondary', mb: 1 }}>
              ESCALA DE RIESGO
            </Typography>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.8 }}>
              {(['VERDE', 'AMARILLO', 'NARANJA', 'ROJO'] as NivelRiesgo[]).map((n) => (
                <Box key={n} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    <Box sx={{ width: 12, height: 12, borderRadius: '50%', background: RIESGO_COLOR[n] }} />
                    <Typography sx={{ fontSize: '.78rem', fontWeight: 600 }}>{RIESGO_LABEL[n]}</Typography>
                  </Box>
                  <Chip size="small" label={resumen[n]} sx={{ height: 20, fontSize: '.66rem', bgcolor: `${RIESGO_COLOR[n]}18`, color: RIESGO_COLOR[n] }} />
                </Box>
              ))}
            </Box>
          </Paper>

          <ProyeccionCard prediccion={prediccionSeleccionada} cargando={cargando} altura={180} />

          <Paper sx={{ p: 2.2, borderRadius: 4, flexGrow: 1, overflow: 'hidden' }}>
            <Typography sx={{ fontWeight: 800, fontSize: '.92rem', mb: 1.2 }}>Zonas monitoreadas</Typography>
            <Box sx={{ maxHeight: 340, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.6 }}>
              {zonas.map((z) => (
                <Box
                  key={z.id}
                  onClick={() => {
                    setCentro([z.latitud, z.longitud]);
                    setZonaActiva(z.id);
                  }}
                  sx={{
                    p: 1.1,
                    borderRadius: 2.4,
                    cursor: 'pointer',
                    background: zonaActiva === z.id ? '#F0F8FF' : '#F8FBFE',
                    border: '1px solid #EEF3F9',
                    '&:hover': { borderColor: '#BAE0F7' },
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
                    <Typography sx={{ fontSize: '.78rem', fontWeight: 700, color: '#173A5E' }} noWrap>
                      {z.nombre}
                    </Typography>
                    <RiskChip nivel={z.riesgo?.nivel ?? 'VERDE'} />
                  </Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {z.provincia} · {z.sensores_activos ?? 0}/{z.sensores_count ?? 0} sensores
                  </Typography>
                </Box>
              ))}
            </Box>
          </Paper>
        </Box>
      </Box>

      <Typography variant="caption" sx={{ display: 'block', mt: 2, color: 'text.secondary' }}>
        Mapa base © OpenStreetMap. Las ubicaciones, zonas, refugios y reportes son datos ficticios de
        demostración y no representan información oficial.
      </Typography>
    </Box>
  );
}
