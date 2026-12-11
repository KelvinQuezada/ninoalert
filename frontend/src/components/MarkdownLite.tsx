import { Box } from '@mui/material';
import type { ReactNode } from 'react';

/** Renderiza negritas y listas simples sin interpretar HTML (evita XSS). */
function inline(texto: string): ReactNode[] {
  const partes = texto.split(/(\*\*[^*]+\*\*)/g);
  return partes.map((parte, i) => {
    if (parte.startsWith('**') && parte.endsWith('**')) {
      return <strong key={i}>{parte.slice(2, -2)}</strong>;
    }
    return <span key={i}>{parte}</span>;
  });
}

export function MarkdownLite({ contenido }: { contenido: string }) {
  const lineas = contenido.split('\n');
  const bloques: ReactNode[] = [];
  let lista: string[] = [];

  const cerrarLista = () => {
    if (lista.length) {
      bloques.push(
        <ul key={`ul-${bloques.length}`}>
          {lista.map((item, i) => (
            <li key={i}>{inline(item)}</li>
          ))}
        </ul>
      );
      lista = [];
    }
  };

  lineas.forEach((linea, idx) => {
    const texto = linea.trim();
    if (!texto) {
      cerrarLista();
      bloques.push(<Box key={`br-${idx}`} sx={{ height: 8 }} />);
      return;
    }
    if (/^[•\-*]\s+/.test(texto)) {
      lista.push(texto.replace(/^[•\-*]\s+/, ''));
      return;
    }
    cerrarLista();
    if (/^#{1,3}\s+/.test(texto)) {
      bloques.push(
        <Box key={idx} sx={{ fontWeight: 800, mb: 0.6, mt: 0.5, color: '#0B2545' }}>
          {inline(texto.replace(/^#{1,3}\s+/, ''))}
        </Box>
      );
      return;
    }
    bloques.push(<p key={idx}>{inline(texto)}</p>);
  });
  cerrarLista();

  return <Box className="md-lite">{bloques}</Box>;
}
