import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#0B2A4A', light: '#1E4E7A', dark: '#071B33', contrastText: '#ffffff' },
    secondary: { main: '#0EA5E9', light: '#38BDF8', dark: '#0284C7', contrastText: '#ffffff' },
    success: { main: '#16A34A' },
    warning: { main: '#F59E0B' },
    error: { main: '#DC2626' },
    info: { main: '#0EA5E9' },
    background: { default: '#F3F7FC', paper: '#FFFFFF' },
    text: { primary: '#0B2545', secondary: '#5B7290' },
    divider: '#E3EBF5',
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: [
      'Inter',
      'Segoe UI',
      'Roboto',
      'Helvetica',
      'Arial',
      'system-ui',
      'sans-serif',
    ].join(','),
    h1: { fontWeight: 800, letterSpacing: '-0.03em' },
    h2: { fontWeight: 800, letterSpacing: '-0.02em' },
    h3: { fontWeight: 800, letterSpacing: '-0.02em' },
    h4: { fontWeight: 800, letterSpacing: '-0.02em', color: '#0B2545' },
    h5: { fontWeight: 700, color: '#0B2545' },
    h6: { fontWeight: 700, color: '#0B2545' },
    subtitle1: { fontWeight: 600 },
    button: { textTransform: 'none', fontWeight: 700 },
  },
  components: {
    MuiCard: {
      defaultProps: { elevation: 0 },
      styleOverrides: {
        root: {
          border: '1px solid #E3EBF5',
          boxShadow: '0 10px 30px rgba(11, 42, 74, 0.05)',
          borderRadius: 16,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        rounded: { borderRadius: 16 },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: { borderRadius: 10, paddingInline: 18, minHeight: 40 },
        containedPrimary: {
          background: 'linear-gradient(135deg, #0B2A4A 0%, #123F6B 100%)',
          boxShadow: '0 6px 16px rgba(11, 42, 74, 0.22)',
        },
        containedSecondary: {
          background: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)',
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: { fontWeight: 700, borderRadius: 8 },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: { borderRadius: 10, backgroundColor: '#fff' },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        head: {
          backgroundColor: '#F5F9FE',
          color: '#39546F',
          fontWeight: 700,
          fontSize: '0.78rem',
          textTransform: 'uppercase',
          letterSpacing: '0.03em',
          borderBottom: '1px solid #E3EBF5',
        },
        body: { borderBottom: '1px solid #EEF3F9', fontSize: '0.875rem' },
      },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: '#0B2545', fontSize: '0.78rem', borderRadius: 8 } },
    },
    MuiDialog: {
      styleOverrides: { paper: { borderRadius: 18 } },
    },
  },
});
