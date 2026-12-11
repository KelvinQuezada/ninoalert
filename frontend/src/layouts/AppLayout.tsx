import { useEffect, useMemo, useState } from 'react';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Chip,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Toolbar,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import DashboardRoundedIcon from '@mui/icons-material/DashboardRounded';
import SensorsRoundedIcon from '@mui/icons-material/SensorsRounded';
import MapRoundedIcon from '@mui/icons-material/MapRounded';
import NotificationsActiveRoundedIcon from '@mui/icons-material/NotificationsActiveRounded';
import CampaignRoundedIcon from '@mui/icons-material/CampaignRounded';
import SmartToyRoundedIcon from '@mui/icons-material/SmartToyRounded';
import AdminPanelSettingsRoundedIcon from '@mui/icons-material/AdminPanelSettingsRounded';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import FiberManualRecordRoundedIcon from '@mui/icons-material/FiberManualRecordRounded';
import WarningAmberRoundedIcon from '@mui/icons-material/WarningAmberRounded';
import ScienceRoundedIcon from '@mui/icons-material/ScienceRounded';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Brand } from '../components/Brand';
import { RiskChip } from '../components/RiskChip';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import type { Rol } from '../types';
import { fechaHora } from '../utils/riesgo';

const ANCHO = 272;

interface ItemMenu {
  texto: string;
  ruta: string;
  icono: React.ReactNode;
  roles?: Rol[];
  seccion: string;
}

const MENU: ItemMenu[] = [
  { texto: 'Dashboard', ruta: '/dashboard', icono: <DashboardRoundedIcon />, seccion: 'OPERACIÓN' },
  { texto: 'Monitoreo', ruta: '/monitoreo', icono: <SensorsRoundedIcon />, seccion: 'OPERACIÓN' },
  { texto: 'Mapa interactivo', ruta: '/mapa', icono: <MapRoundedIcon />, seccion: 'OPERACIÓN' },
  { texto: 'Alertas', ruta: '/alertas', icono: <NotificationsActiveRoundedIcon />, seccion: 'GESTIÓN' },
  { texto: 'Reportes ciudadanos', ruta: '/reportes', icono: <CampaignRoundedIcon />, seccion: 'GESTIÓN' },
  { texto: 'NiñoAlert AI', ruta: '/chat', icono: <SmartToyRoundedIcon />, seccion: 'ASISTENTE' },
  { texto: 'Administración', ruta: '/admin', icono: <AdminPanelSettingsRoundedIcon />, roles: ['ADMINISTRADOR'], seccion: 'SISTEMA' },
];

const TITULOS: Record<string, { titulo: string; subtitulo: string }> = {
  '/dashboard': { titulo: 'Dashboard', subtitulo: 'Panel general de riesgos y monitoreo' },
  '/monitoreo': { titulo: 'Monitoreo ambiental', subtitulo: 'Mediciones de sensores y simulador IoT' },
  '/mapa': { titulo: 'Mapa interactivo', subtitulo: 'Sensores, zonas, reportes y puntos de atención' },
  '/alertas': { titulo: 'Centro de alertas', subtitulo: 'Alertas preventivas y su ciclo de vida' },
  '/reportes': { titulo: 'Reportes ciudadanos', subtitulo: 'Eventos reportados por la comunidad' },
  '/chat': { titulo: 'NiñoAlert AI', subtitulo: 'Asistente inteligente de prevención' },
  '/admin': { titulo: 'Administración', subtitulo: 'Usuarios, sensores, zonas y auditoría' },
};

export function AppLayout() {
  const theme = useTheme();
  const esMovil = useMediaQuery(theme.breakpoints.down('lg'));
  const [drawerMovil, setDrawerMovil] = useState(false);
  const [anclaNotificaciones, setAnclaNotificaciones] = useState<HTMLElement | null>(null);
  const [anclaUsuario, setAnclaUsuario] = useState<HTMLElement | null>(null);
  const { usuario, cerrarSesion } = useAuth();
  const { conectado, notificaciones, noLeidas, marcarLeidas, limpiarNotificaciones } = useSocket();
  const ubicacion = useLocation();
  const navegar = useNavigate();

  const meta = TITULOS[ubicacion.pathname] ?? { titulo: 'NiñoAlert', subtitulo: 'Prevención de riesgos naturales' };
  const items = useMemo(
    () => MENU.filter((i) => !i.roles || (usuario && i.roles.includes(usuario.rol))),
    [usuario]
  );
  const secciones = useMemo(() => [...new Set(items.map((i) => i.seccion))], [items]);

  useEffect(() => {
    setDrawerMovil(false);
  }, [ubicacion.pathname]);

  const iniciales = usuario?.nombre
    ?.split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const contenidoDrawer = (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', color: '#fff' }}>
      <Box sx={{ px: 2.6, pt: 3, pb: 2.2 }}>
        <Brand />
      </Box>

      <Box sx={{ flexGrow: 1, overflowY: 'auto', px: 1.6, pb: 2 }}>
        {secciones.map((seccion) => (
          <Box key={seccion} sx={{ mb: 1.4 }}>
            <Typography
              sx={{
                px: 1.4,
                py: 1,
                fontSize: '.63rem',
                fontWeight: 800,
                letterSpacing: '.16em',
                color: 'rgba(255,255,255,0.38)',
              }}
            >
              {seccion}
            </Typography>
            <List disablePadding>
              {items
                .filter((i) => i.seccion === seccion)
                .map((item) => {
                  const activo = ubicacion.pathname === item.ruta;
                  return (
                    <ListItemButton
                      key={item.ruta}
                      onClick={() => navegar(item.ruta)}
                      sx={{
                        borderRadius: 2.2,
                        mb: 0.4,
                        py: 1,
                        px: 1.4,
                        position: 'relative',
                        color: activo ? '#fff' : 'rgba(255,255,255,0.66)',
                        background: activo ? 'rgba(56,189,248,0.16)' : 'transparent',
                        '&:hover': { background: 'rgba(255,255,255,0.07)', color: '#fff' },
                        '&::before': activo
                          ? {
                              content: '""',
                              position: 'absolute',
                              left: 0,
                              top: 10,
                              bottom: 10,
                              width: 3,
                              borderRadius: 4,
                              background: '#38BDF8',
                            }
                          : {},
                      }}
                    >
                      <ListItemIcon sx={{ minWidth: 38, color: activo ? '#38BDF8' : 'inherit' }}>
                        {item.icono}
                      </ListItemIcon>
                      <ListItemText
                        primary={item.texto}
                        primaryTypographyProps={{ fontSize: '.875rem', fontWeight: activo ? 700 : 500 }}
                      />
                    </ListItemButton>
                  );
                })}
            </List>
          </Box>
        ))}
      </Box>

      <Box sx={{ px: 1.8, pb: 2 }}>
        <Box
          sx={{
            borderRadius: 2.5,
            p: 1.6,
            background: 'rgba(255,255,255,0.055)',
            border: '1px solid rgba(255,255,255,0.08)',
            mb: 1.4,
          }}
        >
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', mb: 0.6 }}>
            <ScienceRoundedIcon sx={{ fontSize: 17, color: '#FBBF24' }} />
            <Typography sx={{ fontSize: '.72rem', fontWeight: 800, color: '#FDE68A', letterSpacing: '.04em' }}>
              DATOS DE DEMOSTRACIÓN
            </Typography>
          </Box>
          <Typography sx={{ fontSize: '.68rem', color: 'rgba(255,255,255,0.55)', lineHeight: 1.5 }}>
            Sensores y eventos simulados. No son alertas oficiales ni pronósticos meteorológicos.
          </Typography>
        </Box>

        <Divider sx={{ borderColor: 'rgba(255,255,255,0.1)', mb: 1.4 }} />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.1 }}>
          <Avatar sx={{ width: 36, height: 36, bgcolor: '#0EA5E9', fontSize: '.82rem', fontWeight: 800 }}>
            {iniciales || 'NA'}
          </Avatar>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography noWrap sx={{ fontSize: '.79rem', fontWeight: 700 }}>
              {usuario?.nombre}
            </Typography>
            <Typography noWrap sx={{ fontSize: '.65rem', color: 'rgba(255,255,255,0.5)' }}>
              {usuario?.rol}
            </Typography>
          </Box>
          <Tooltip title="Cerrar sesión">
            <IconButton
              size="small"
              sx={{ color: 'rgba(255,255,255,0.65)' }}
              onClick={async () => {
                await cerrarSesion();
                navegar('/login');
              }}
            >
              <LogoutRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', background: '#F3F7FC' }}>
      {esMovil ? (
        <Drawer
          open={drawerMovil}
          onClose={() => setDrawerMovil(false)}
          ModalProps={{ keepMounted: true }}
          sx={{ '& .MuiDrawer-paper': { width: ANCHO, border: 0, background: 'linear-gradient(180deg,#0B2A4A 0%,#071B33 100%)' } }}
        >
          {contenidoDrawer}
        </Drawer>
      ) : (
        <Drawer
          variant="permanent"
          sx={{
            width: ANCHO,
            flexShrink: 0,
            '& .MuiDrawer-paper': {
              width: ANCHO,
              border: 0,
              background: 'linear-gradient(180deg,#0B2A4A 0%,#071B33 100%)',
            },
          }}
        >
          {contenidoDrawer}
        </Drawer>
      )}

      <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <AppBar
          position="sticky"
          elevation={0}
          color="transparent"
          sx={{
            background: 'rgba(255,255,255,0.88)',
            backdropFilter: 'blur(14px)',
            borderBottom: '1px solid #E3EBF5',
            color: '#0B2545',
          }}
        >
          <Toolbar sx={{ minHeight: { xs: 62, md: 70 }, gap: 1.5, px: { xs: 2, md: 3.4 } }}>
            {esMovil && (
              <IconButton edge="start" onClick={() => setDrawerMovil(true)} sx={{ color: '#0B2A4A' }}>
                <MenuRoundedIcon />
              </IconButton>
            )}
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>
              <Typography sx={{ fontWeight: 800, fontSize: { xs: '.98rem', md: '1.08rem' }, lineHeight: 1.2 }} noWrap>
                {meta.titulo}
              </Typography>
              <Typography
                noWrap
                sx={{ fontSize: '.72rem', color: 'text.secondary', display: { xs: 'none', sm: 'block' } }}
              >
                {meta.subtitulo}
              </Typography>
            </Box>

            <Chip
              size="small"
              icon={<FiberManualRecordRoundedIcon sx={{ fontSize: 12 }} />}
              label={conectado ? 'En vivo' : 'Sin conexión'}
              sx={{
                display: { xs: 'none', sm: 'flex' },
                bgcolor: conectado ? 'rgba(22,163,74,.10)' : 'rgba(148,163,184,.14)',
                color: conectado ? '#15803D' : '#64748B',
                '& .MuiChip-icon': { color: conectado ? '#16A34A' : '#94A3B8' },
              }}
            />

            <Chip
              size="small"
              icon={<ScienceRoundedIcon />}
              label="Demo"
              sx={{
                display: { xs: 'none', md: 'flex' },
                bgcolor: 'rgba(245,158,11,.12)',
                color: '#B45309',
                '& .MuiChip-icon': { color: '#D97706' },
              }}
            />

            <IconButton onClick={(e) => { setAnclaNotificaciones(e.currentTarget); marcarLeidas(); }}>
              <Badge badgeContent={noLeidas} color="error" max={9}>
                <NotificationsActiveRoundedIcon sx={{ color: '#39546F' }} />
              </Badge>
            </IconButton>

            <IconButton onClick={(e) => setAnclaUsuario(e.currentTarget)} sx={{ p: 0.4 }}>
              <Avatar sx={{ width: 36, height: 36, bgcolor: '#0B2A4A', fontSize: '.8rem', fontWeight: 800 }}>
                {iniciales || 'NA'}
              </Avatar>
            </IconButton>
          </Toolbar>
        </AppBar>

        <Box
          component="main"
          sx={{ flexGrow: 1, px: { xs: 2, md: 3.4 }, py: { xs: 2, md: 3 }, width: '100%', maxWidth: 1600, mx: 'auto' }}
        >
          <Outlet />
        </Box>

        <Box
          component="footer"
          sx={{ px: 3, py: 2, color: 'text.secondary', fontSize: '.72rem', display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between' }}
        >
          <span>NiñoAlert © {new Date().getFullYear()} · Proyecto de prevención de riesgos · Ecuador</span>
          <span>Datos simulados de demostración. No sustituye alertas oficiales.</span>
        </Box>
      </Box>

      <Popover
        open={Boolean(anclaNotificaciones)}
        anchorEl={anclaNotificaciones}
        onClose={() => setAnclaNotificaciones(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { width: 380, maxWidth: 'calc(100vw - 32px)', borderRadius: 3, mt: 1 } } }}
      >
        <Box sx={{ px: 2.2, py: 1.6, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography sx={{ fontWeight: 800 }}>Notificaciones</Typography>
          <Typography
            component="button"
            onClick={limpiarNotificaciones}
            sx={{ border: 0, background: 'none', color: '#0284C7', fontWeight: 700, fontSize: '.76rem', cursor: 'pointer' }}
          >
            Limpiar
          </Typography>
        </Box>
        <Divider />
        {notificaciones.length === 0 ? (
          <Box sx={{ p: 3, textAlign: 'center', color: 'text.secondary' }}>
            <WarningAmberRoundedIcon sx={{ color: '#B8CADC', fontSize: 30 }} />
            <Typography variant="body2" sx={{ mt: 1 }}>No hay notificaciones recientes.</Typography>
          </Box>
        ) : (
          <Box sx={{ maxHeight: 380, overflowY: 'auto' }}>
            {notificaciones.map((n) => (
              <Box
                key={n.id + n.fecha}
                onClick={() => { setAnclaNotificaciones(null); navegar('/alertas'); }}
                sx={{
                  px: 2.2,
                  py: 1.4,
                  borderBottom: '1px solid #EEF3F9',
                  cursor: 'pointer',
                  '&:hover': { background: '#F7FAFE' },
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 1, alignItems: 'center', mb: 0.4 }}>
                  <RiskChip nivel={n.nivel} />
                  <Typography sx={{ fontSize: '.66rem', color: 'text.secondary' }}>{fechaHora(n.fecha)}</Typography>
                </Box>
                <Typography sx={{ fontWeight: 700, fontSize: '.82rem', color: '#173A5E' }}>{n.titulo}</Typography>
                <Typography sx={{ fontSize: '.74rem', color: 'text.secondary', mt: 0.2 }} noWrap>
                  {n.mensaje}
                </Typography>
              </Box>
            ))}
          </Box>
        )}
      </Popover>

      <Menu
        anchorEl={anclaUsuario}
        open={Boolean(anclaUsuario)}
        onClose={() => setAnclaUsuario(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{ paper: { sx: { minWidth: 250, borderRadius: 3, mt: 1 } } }}
      >
        <Box sx={{ px: 2.2, py: 1.4 }}>
          <Typography sx={{ fontWeight: 800, fontSize: '.9rem' }}>{usuario?.nombre}</Typography>
          <Typography sx={{ fontSize: '.74rem', color: 'text.secondary' }}>{usuario?.correo}</Typography>
          <Chip label={usuario?.rol} size="small" sx={{ mt: 1, bgcolor: '#EEF5FC', color: '#0B2A4A' }} />
        </Box>
        <Divider />
        <MenuItem
          onClick={async () => {
            setAnclaUsuario(null);
            await cerrarSesion();
            navegar('/login');
          }}
          sx={{ py: 1.2 }}
        >
          <ListItemIcon><LogoutRoundedIcon fontSize="small" /></ListItemIcon>
          Cerrar sesión
        </MenuItem>
      </Menu>
    </Box>
  );
}
