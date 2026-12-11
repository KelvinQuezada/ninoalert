import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  IconButton,
  Paper,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import SmartToyRoundedIcon from '@mui/icons-material/SmartToyRounded';
import AddCommentRoundedIcon from '@mui/icons-material/AddCommentRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import PersonRoundedIcon from '@mui/icons-material/PersonRounded';
import InsightsRoundedIcon from '@mui/icons-material/InsightsRounded';
import ShieldRoundedIcon from '@mui/icons-material/ShieldRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import { PageHeader } from '../components/PageHeader';
import { EmptyState } from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { chatApi, mensajeError } from '../services/api';
import type { Conversacion, EstadoIA, MensajeChat } from '../types';
import { fechaHora, horaCorta } from '../utils/riesgo';

const SUGERENCIAS = [
  '¿Cuál es la zona con mayor riesgo ahora?',
  '¿Qué alertas están activas y qué significan?',
  '¿Qué recomendaciones hay para lluvias intensas?',
  'Resume el estado del nivel de los ríos.',
  '¿Qué datos son confirmados y cuáles simulados?',
];

export function ChatPage() {
  const { usuario } = useAuth();
  const theme = useTheme();
  const esMovil = useMediaQuery(theme.breakpoints.down('lg'));
  const [estadoIA, setEstadoIA] = useState<EstadoIA | null>(null);
  const [conversaciones, setConversaciones] = useState<Conversacion[]>([]);
  const [conversacionId, setConversacionId] = useState<string | null>(null);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [cargando, setCargando] = useState(true);
  const [cargandoMensajes, setCargandoMensajes] = useState(false);
  const [error, setError] = useState('');
  const [sidebar, setSidebar] = useState(false);
  const finRef = useRef<HTMLDivElement>(null);
  const nuevaConversacionRef = useRef(false);

  const cargarEstado = useCallback(async () => {
    try {
      const [estado, convs] = await Promise.all([chatApi.estado(), chatApi.conversaciones()]);
      setEstadoIA(estado);
      setConversaciones(convs);
      if (!conversacionId && !nuevaConversacionRef.current && convs.length > 0 && !esMovil) {
        setConversacionId(convs[0].id);
      }
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setCargando(false);
    }
  }, [conversacionId, esMovil]);

  useEffect(() => {
    void cargarEstado();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!conversacionId) {
      setMensajes([]);
      return;
    }
    setCargandoMensajes(true);
    chatApi
      .mensajes(conversacionId)
      .then(setMensajes)
      .catch((e) => setError(mensajeError(e)))
      .finally(() => setCargandoMensajes(false));
  }, [conversacionId]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensajes, enviando]);

  const enviar = async (contenido?: string) => {
    const mensaje = (contenido ?? texto).trim();
    if (!mensaje || enviando) return;
    setError('');
    setTexto('');
    setEnviando(true);
    const idTemporal = Date.now();
    const optimista: MensajeChat = {
      id: idTemporal,
      rol: 'usuario',
      contenido: mensaje,
      creado_en: new Date().toISOString(),
    };
    setMensajes((prev) => [...prev, optimista]);
    if (esMovil) setSidebar(false);
    try {
      const r = await chatApi.enviar(mensaje, conversacionId ?? undefined);
      if (!conversacionId) setConversacionId(r.conversacionId);
      setMensajes((prev) => [
        ...prev.filter((m) => m.id !== idTemporal),
        { ...optimista, contenido: mensaje },
        r.mensaje,
      ]);
      const convs = await chatApi.conversaciones();
      setConversaciones(convs);
    } catch (e) {
      setError(mensajeError(e));
      setMensajes((prev) => prev.filter((m) => m.id !== idTemporal));
    } finally {
      setEnviando(false);
    }
  };

  const nuevaConversacion = () => {
    nuevaConversacionRef.current = true;
    setConversacionId(null);
    setMensajes([]);
    setTexto('');
    setSidebar(false);
  };

  const eliminar = async (id: string) => {
    try {
      await chatApi.eliminar(id);
      setConversaciones((prev) => prev.filter((c) => c.id !== id));
      if (conversacionId === id) {
        setConversacionId(null);
        setMensajes([]);
      }
    } catch (e) {
      setError(mensajeError(e));
    }
  };

  const bienvenida = useMemo<MensajeChat>(
    () => ({
      rol: 'asistente' as const,
      id: 0,
      contenido:
        `Hola${usuario?.nombre ? `, ${usuario.nombre.split(' ')[0]}` : ''}. Soy **NiñoAlert AI**, el asistente de prevención de riesgos.\n\n` +
        'Puedo explicarte el estado de las zonas monitoreadas, las alertas activas y las mediciones registradas. ' +
        'Trabajo únicamente con los datos disponibles en la base de datos de esta demostración.\n\n' +
        '• Distingo entre datos **confirmados**, **simulados** y **desconocidos**.\n' +
        '• No emito órdenes de evacuación ni pronósticos oficiales.\n' +
        '• Ante una emergencia real, sigue las indicaciones de las autoridades.\n\n' +
        '¿Sobre qué te gustaría consultar?',
      creado_en: new Date().toISOString(),
    }),
    [usuario?.nombre]
  );

  const lista = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ p: 1.6, borderBottom: '1px solid #E3EBF5' }}>
        <Button fullWidth variant="contained" startIcon={<AddCommentRoundedIcon />} onClick={nuevaConversacion}>
          Nueva conversación
        </Button>
      </Box>
      <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 1 }}>
        {conversaciones.length === 0 ? (
          <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', p: 2, textAlign: 'center' }}>
            Aún no tienes conversaciones guardadas.
          </Typography>
        ) : (
          conversaciones.map((c) => (
            <Box
              key={c.id}
              onClick={() => {
                setConversacionId(c.id);
                if (esMovil) setSidebar(false);
              }}
              sx={{
                p: 1.2,
                borderRadius: 2.2,
                mb: 0.4,
                cursor: 'pointer',
                background: conversacionId === c.id ? '#EAF6FE' : 'transparent',
                border: '1px solid',
                borderColor: conversacionId === c.id ? '#BAE0F7' : 'transparent',
                '&:hover': { background: '#F4FAFF' },
                display: 'flex',
                gap: 0.6,
                alignItems: 'center',
              }}
            >
              <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                <Typography sx={{ fontSize: '.78rem', fontWeight: 700, color: '#173A5E' }} noWrap>
                  {c.titulo}
                </Typography>
                <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }} noWrap>
                  {c.ultimo_mensaje ?? 'Sin mensajes'}
                </Typography>
              </Box>
              <Tooltip title="Eliminar conversación">
                <IconButton
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    void eliminar(c.id);
                  }}
                >
                  <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>
            </Box>
          ))
        )}
      </Box>
      <Box sx={{ p: 1.6, borderTop: '1px solid #E3EBF5' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.8, mb: 0.5 }}>
          <ScienceRoundedIcon sx={{ fontSize: 15, color: estadoIA?.modo === 'DEMO' ? '#D97706' : '#0284C7' }} />
          <Typography sx={{ fontSize: '.68rem', fontWeight: 800, color: estadoIA?.modo === 'DEMO' ? '#92600A' : '#0369A1' }}>
            {estadoIA?.modo === 'DEMO' ? 'MODO DEMOSTRACIÓN' : 'MODELO LLM ACTIVO'}
          </Typography>
        </Box>
        <Typography sx={{ fontSize: '.64rem', color: 'text.secondary', lineHeight: 1.5 }}>
          {estadoIA?.descripcion ?? 'Consultando estado del asistente…'}
        </Typography>
      </Box>
    </Box>
  );

  return (
    <Box className="fade-in">
      <PageHeader
        titulo="NiñoAlert AI"
        subtitulo="Asistente de prevención basado en los datos del sistema. No inventa información ni ordena evacuaciones."
        acciones={
          <>
            <Chip
              icon={<ShieldRoundedIcon />}
              label={estadoIA?.modo === 'LLM' ? `LLM · ${estadoIA.modelo}` : 'Modo demo · reglas locales'}
              sx={{
                bgcolor: estadoIA?.modo === 'LLM' ? 'rgba(14,165,233,.11)' : 'rgba(245,158,11,.12)',
                color: estadoIA?.modo === 'LLM' ? '#0369A1' : '#92600A',
              }}
            />
            {esMovil && (
              <Button variant="outlined" startIcon={<MenuRoundedIcon />} onClick={() => setSidebar(true)}>
                Conversaciones
              </Button>
            )}
          </>
        }
      />

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError('')}>
          {error}
        </Alert>
      )}

      <Paper
        sx={{
          borderRadius: 4,
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: esMovil ? '1fr' : '280px 1fr',
          height: { xs: 'calc(100vh - 250px)', md: 'calc(100vh - 230px)' },
          minHeight: 480,
          border: '1px solid #E3EBF5',
        }}
      >
        {!esMovil && <Box sx={{ borderRight: '1px solid #E3EBF5', bgcolor: '#FBFDFF' }}>{lista}</Box>}

        <Box sx={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          <Box
            sx={{
              px: 2.4,
              py: 1.4,
              borderBottom: '1px solid #E3EBF5',
              display: 'flex',
              alignItems: 'center',
              gap: 1.2,
              bgcolor: '#fff',
            }}
          >
            <Avatar sx={{ bgcolor: '#0B2A4A', width: 34, height: 34 }}>
              <SmartToyRoundedIcon sx={{ fontSize: 19 }} />
            </Avatar>
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, fontSize: '.9rem' }}>Asistente NiñoAlert</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                {cargando ? 'Iniciando…' : 'Basado en datos de la base de datos y reglas de prevención'}
              </Typography>
            </Box>
            {estadoIA?.modo === 'DEMO' && (
              <Chip
                size="small"
                icon={<ScienceRoundedIcon />}
                label="Sin API Key"
                sx={{ bgcolor: 'rgba(245,158,11,.12)', color: '#92600A', display: { xs: 'none', sm: 'flex' } }}
              />
            )}
          </Box>

          <Box className="chat-scroll" sx={{ flexGrow: 1, px: { xs: 1.6, md: 3 }, py: 2.4, bgcolor: '#F9FCFF' }}>
            {cargandoMensajes ? (
              <Box sx={{ display: 'grid', placeItems: 'center', height: '100%' }}>
                <CircularProgress size={30} />
              </Box>
            ) : (
              <>
                {[bienvenida, ...mensajes].map((m) => (
                  <Box
                    key={`${m.id}-${m.creado_en}-${m.rol}`}
                    sx={{
                      display: 'flex',
                      gap: 1.2,
                      mb: 2.2,
                      flexDirection: m.rol === 'usuario' ? 'row-reverse' : 'row',
                      alignItems: 'flex-start',
                    }}
                  >
                    <Avatar
                      sx={{
                        width: 32,
                        height: 32,
                        bgcolor: m.rol === 'usuario' ? '#0EA5E9' : '#0B2A4A',
                        fontSize: '.75rem',
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {m.rol === 'usuario' ? <PersonRoundedIcon sx={{ fontSize: 18 }} /> : <SmartToyRoundedIcon sx={{ fontSize: 18 }} />}
                    </Avatar>
                    <Box sx={{ maxWidth: { xs: '85%', md: '76%' }, minWidth: 0 }}>
                      <Paper
                        elevation={0}
                        sx={{
                          px: 1.8,
                          py: 1.3,
                          borderRadius: 3,
                          borderTopLeftRadius: m.rol === 'usuario' ? 12 : 4,
                          borderTopRightRadius: m.rol === 'usuario' ? 4 : 12,
                          bgcolor: m.rol === 'usuario' ? '#0B6FA8' : '#fff',
                          color: m.rol === 'usuario' ? '#fff' : '#22405E',
                          border: m.rol === 'usuario' ? 'none' : '1px solid #E3EBF5',
                          fontSize: '.86rem',
                          lineHeight: 1.65,
                          wordBreak: 'break-word',
                        }}
                      >
                        {m.contenido.split('\n').map((linea, i) => (
                          <Typography
                            key={i}
                            component="div"
                            sx={{
                              fontSize: '.86rem',
                              lineHeight: 1.65,
                              whiteSpace: 'pre-wrap',
                              mb: linea.trim() === '' ? 0.6 : 0,
                              fontWeight: /^\*\*.*\*\*$/.test(linea.trim()) ? 800 : 400,
                            }}
                            dangerouslySetInnerHTML={{
                              __html: linea
                                .replace(/&/g, '&amp;')
                                .replace(/</g, '&lt;')
                                .replace(/>/g, '&gt;')
                                .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'),
                            }}
                          />
                        ))}
                      </Paper>
                      <Typography
                        variant="caption"
                        sx={{
                          display: 'block',
                          mt: 0.4,
                          color: 'text.secondary',
                          textAlign: m.rol === 'usuario' ? 'right' : 'left',
                          fontSize: '.64rem',
                        }}
                      >
                        {m.rol === 'usuario' ? 'Tú' : m.modo === 'DEMO' ? 'NiñoAlert AI · modo demo' : 'NiñoAlert AI'} ·{' '}
                        {horaCorta(m.creado_en)}
                      </Typography>
                    </Box>
                  </Box>
                ))}
                {enviando && (
                  <Box sx={{ display: 'flex', gap: 1.2, alignItems: 'center', mb: 2 }}>
                    <Avatar sx={{ width: 32, height: 32, bgcolor: '#0B2A4A' }}>
                      <SmartToyRoundedIcon sx={{ fontSize: 18 }} />
                    </Avatar>
                    <Paper sx={{ px: 1.8, py: 1.1, borderRadius: 3, border: '1px solid #E3EBF5' }}>
                      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                        <CircularProgress size={15} />
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          Analizando los datos del sistema…
                        </Typography>
                      </Box>
                    </Paper>
                  </Box>
                )}
                {!conversacionId && mensajes.length === 0 && (
                  <Box sx={{ mt: 1 }}>
                    <Typography sx={{ fontSize: '.7rem', fontWeight: 800, color: 'text.secondary', letterSpacing: '.08em', mb: 1 }}>
                      SUGERENCIAS
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                      {SUGERENCIAS.map((s) => (
                        <Chip
                          key={s}
                          label={s}
                          onClick={() => void enviar(s)}
                          icon={<InsightsRoundedIcon />}
                          sx={{
                            bgcolor: '#fff',
                            border: '1px solid #DCE7F3',
                            color: '#31506E',
                            fontSize: '.72rem',
                            '&:hover': { borderColor: '#0EA5E9', background: '#F0F9FF' },
                          }}
                        />
                      ))}
                    </Box>
                  </Box>
                )}
                <div ref={finRef} />
              </>
            )}
          </Box>

          <Box sx={{ p: { xs: 1.4, md: 2 }, borderTop: '1px solid #E3EBF5', bgcolor: '#fff' }}>
            <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-end' }}>
              <TextField
                fullWidth
                multiline
                maxRows={4}
                placeholder="Pregunta sobre zonas, alertas o mediciones…"
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void enviar();
                  }
                }}
                disabled={enviando}
              />
              <IconButton
                onClick={() => void enviar()}
                disabled={enviando || !texto.trim()}
                sx={{
                  bgcolor: '#0B2A4A',
                  color: '#fff',
                  width: 46,
                  height: 46,
                  '&:hover': { bgcolor: '#123F6B' },
                  '&.Mui-disabled': { bgcolor: '#DCE7F3', color: '#8AA3BC' },
                }}
              >
                <SendRoundedIcon />
              </IconButton>
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 0.8, color: 'text.secondary', fontSize: '.66rem' }}>
              El asistente usa únicamente datos de esta demostración. No sustituye alertas oficiales ni
              recomendaciones de emergencia.
            </Typography>
          </Box>
        </Box>
      </Paper>

      {esMovil && (
        <Paper
          sx={{
            position: 'fixed',
            inset: 0,
            zIndex: 1300,
            transform: sidebar ? 'translateX(0)' : 'translateX(-105%)',
            transition: 'transform .25s ease',
            width: '86%',
            maxWidth: 320,
            borderRadius: 0,
          }}
        >
          {lista}
        </Paper>
      )}
      {esMovil && sidebar && (
        <Box
          onClick={() => setSidebar(false)}
          sx={{ position: 'fixed', inset: 0, zIndex: 1299, bgcolor: 'rgba(7,27,51,.4)' }}
        />
      )}

      <Box sx={{ mt: 1.6, display: 'flex', gap: 1, flexWrap: 'wrap' }}>
        <Chip size="small" label="Datos confirmados / simulados / desconocidos" sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5' }} />
        <Chip size="small" icon={<ShieldRoundedIcon />} label="No emite órdenes de evacuación" sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5' }} />
        <Chip size="small" label={`Sesión iniciada ${fechaHora(new Date().toISOString())}`} sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5', color: '#7A93AE' }} />
      </Box>
    </Box>
  );
}
