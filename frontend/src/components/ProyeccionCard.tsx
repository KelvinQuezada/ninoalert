import type { ReactNode } from 'react';
import { Box, Chip, Divider, Stack, Typography } from '@mui/material';
import TrendingUpRoundedIcon from '@mui/icons-material/TrendingUpRounded';
import TrendingDownRoundedIcon from '@mui/icons-material/TrendingDownRounded';
import TrendingFlatRoundedIcon from '@mui/icons-material/TrendingFlatRounded';
import ShowChartRoundedIcon from '@mui/icons-material/ShowChartRounded';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { SectionCard } from './SectionCard';
import { EmptyState } from './EmptyState';
import { LoadingBlock } from './Loading';
import type { ConfianzaPrediccion, PrediccionZona } from '../types';
import { RIESGO_COLOR, fechaHora, horaCorta, numero } from '../utils/riesgo';

const CONFIANZA: Record<ConfianzaPrediccion, { bg: string; color: string; texto: string }> = {
  ALTA: { bg: 'rgba(22,163,74,.12)', color: '#15803D', texto: 'Confianza alta' },
  MEDIA: { bg: 'rgba(245,158,11,.14)', color: '#92600A', texto: 'Confianza media' },
  BAJA: { bg: 'rgba(148,163,184,.18)', color: '#475569', texto: 'Confianza baja' },
};

function tooltipEstilo() {
  return {
    borderRadius: 10,
    border: '1px solid #E3EBF5',
    boxShadow: '0 12px 30px rgba(11,42,74,0.12)',
    fontSize: '.78rem',
  } as const;
}

export function ProyeccionCard({
  prediccion,
  cargando = false,
  altura = 250,
  selector,
}: {
  prediccion: PrediccionZona | null;
  cargando?: boolean;
  altura?: number;
  selector?: ReactNode;
}) {
  if (cargando && !prediccion) {
    return (
      <SectionCard titulo="Proyección" subtitulo="Calculando tendencia de las últimas 6 horas…">
        <LoadingBlock alto={altura} />
      </SectionCard>
    );
  }

  if (!prediccion) {
    return (
      <SectionCard titulo="Proyección" subtitulo="Modelo estadístico de corto plazo · datos de demostración">
        <EmptyState
          titulo="Sin proyección disponible"
          descripcion="No se pudo calcular la tendencia para esta zona. La ausencia de proyección no confirma ausencia de riesgo."
        />
      </SectionCard>
    );
  }

  const confianza = CONFIANZA[prediccion.confianza];
  const naranja = prediccion.alcanza_naranja_en_h;
  const rojo = prediccion.alcanza_rojo_en_h;

  let frase = 'No se proyecta cruce del umbral naranja en las próximas 12 h.';
  if (prediccion.nivel_actual === null) {
    frase = 'Sin lecturas recientes de nivel del río: no es posible proyectar un cruce de umbral.';
  } else if (naranja === 0) {
    frase = 'El nivel del río ya se encuentra en o sobre el umbral naranja.';
  } else if (naranja !== null) {
    frase = `Alcanzaría nivel naranja en ~${numero(naranja, 1)} h.`;
    if (rojo !== null && rojo > 0) {
      frase += ` Nivel rojo estimado en ~${numero(rojo, 1)} h.`;
    }
  } else if (rojo !== null) {
    frase = `Alcanzaría nivel rojo en ~${numero(rojo, 1)} h.`;
  }

  const tendencia = prediccion.tendencia_cm_h;
  const iconoTendencia =
    tendencia === null || Math.abs(tendencia) < 0.05 ? (
      <TrendingFlatRoundedIcon sx={{ fontSize: 18 }} />
    ) : tendencia > 0 ? (
      <TrendingUpRoundedIcon sx={{ fontSize: 18 }} />
    ) : (
      <TrendingDownRoundedIcon sx={{ fontSize: 18 }} />
    );

  return (
    <SectionCard
      titulo="Proyección"
      subtitulo={`${prediccion.zona_nombre} · tendencia de las últimas 6 h y proyección a 3 h`}
      accion={
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
          {selector}
          <Chip
            size="small"
            label={confianza.texto}
            sx={{ bgcolor: confianza.bg, color: confianza.color, fontWeight: 800, fontSize: '.68rem' }}
          />
        </Stack>
      }
    >
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mb: 1.2 }}>
        <Chip
          icon={iconoTendencia}
          label={
            tendencia === null
              ? 'Tendencia sin dato'
              : `Río ${tendencia > 0 ? '+' : ''}${numero(tendencia, 2)} cm/h`
          }
          size="small"
          sx={{ bgcolor: '#EEF5FC', color: '#31506E', fontWeight: 700 }}
        />
        <Chip
          icon={<ShowChartRoundedIcon />}
          label={
            prediccion.proyeccion[2]?.nivel !== null && prediccion.proyeccion[2]?.nivel !== undefined
              ? `Nivel 3 h: ${numero(prediccion.proyeccion[2].nivel, 1)} cm`
              : 'Nivel 3 h: sin dato'
          }
          size="small"
          sx={{ bgcolor: '#fff', border: '1px solid #E3EBF5', color: '#31506E' }}
        />
        {prediccion.tendencia_lluvia_mm_h !== null && (
          <Chip
            label={`Lluvia ${prediccion.tendencia_lluvia_mm_h > 0 ? '+' : ''}${numero(prediccion.tendencia_lluvia_mm_h, 2)} mm/h`}
            size="small"
            sx={{ bgcolor: 'rgba(2,132,199,.09)', color: '#0369A1' }}
          />
        )}
      </Box>

      <Typography
        sx={{
          fontWeight: 800,
          fontSize: '.86rem',
          color: naranja !== null || rojo !== null ? '#B44A0B' : '#173A5E',
          mb: 1.2,
        }}
      >
        {frase}
      </Typography>

      <Box sx={{ height: altura }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={prediccion.serie} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 6" stroke="#EAF0F7" vertical={false} />
            <XAxis
              dataKey="hora"
              tickFormatter={(v) => horaCorta(v as string)}
              tick={{ fontSize: 11, fill: '#7A93AE' }}
              axisLine={false}
              tickLine={false}
              minTickGap={24}
            />
            <YAxis tick={{ fontSize: 11, fill: '#7A93AE' }} axisLine={false} tickLine={false} />
            <Tooltip
              contentStyle={tooltipEstilo()}
              labelFormatter={(v) => fechaHora(v as string)}
              formatter={(v, name) => [`${numero(Number(v), 1)} cm`, name === 'real' ? 'Nivel observado' : 'Proyección']}
            />
            <ReferenceLine
              y={prediccion.umbrales.naranja}
              stroke={RIESGO_COLOR.NARANJA}
              strokeDasharray="5 5"
              label={{ value: `Naranja ${prediccion.umbrales.naranja} cm`, position: 'insideTopRight', fill: RIESGO_COLOR.NARANJA, fontSize: 10 }}
            />
            <ReferenceLine
              y={prediccion.umbrales.rojo}
              stroke={RIESGO_COLOR.ROJO}
              strokeDasharray="5 5"
              label={{ value: `Rojo ${prediccion.umbrales.rojo} cm`, position: 'insideBottomRight', fill: RIESGO_COLOR.ROJO, fontSize: 10 }}
            />
            <Line
              type="monotone"
              dataKey="real"
              name="real"
              stroke="#0B6B8F"
              strokeWidth={2.4}
              dot={false}
              connectNulls={false}
            />
            <Line
              type="monotone"
              dataKey="proyectado"
              name="proyectado"
              stroke="#F97316"
              strokeWidth={2.4}
              strokeDasharray="6 5"
              dot={{ r: 3 }}
              connectNulls={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </Box>

      <Divider sx={{ my: 1.2 }} />
      <Stack spacing={0.4}>
        <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.55 }}>
          {prediccion.explicacion}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {prediccion.calidad_datos} Actualizado: {fechaHora(prediccion.generado_en)}
        </Typography>
        <Typography variant="caption" sx={{ color: '#B45309' }}>
          Proyección estadística sobre datos ficticios de demostración. No es un pronóstico oficial.
        </Typography>
      </Stack>
    </SectionCard>
  );
}
