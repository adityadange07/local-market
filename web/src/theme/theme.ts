import { createTheme } from '@mui/material/styles';

export const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#246b4b', dark: '#194c35', light: '#e4f0e7' },
    secondary: { main: '#d68a42' },
    success: { main: '#33815a' },
    warning: { main: '#bb7624' },
    error: { main: '#b64236' },
    background: { default: '#f4f6f1', paper: '#ffffff' },
    text: { primary: '#202a24', secondary: '#68736c' },
    divider: '#e2e8e1',
  },
  shape: { borderRadius: 14 },
  typography: {
    fontFamily: 'Inter, "Noto Sans", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    h4: { letterSpacing: '-0.035em' },
    h5: { letterSpacing: '-0.025em' },
    button: { textTransform: 'none', fontWeight: 700 },
  },
  components: {
    MuiButton: { styleOverrides: { root: { borderRadius: 11, minHeight: 42 } } },
    MuiPaper: { styleOverrides: { root: { backgroundImage: 'none' } } },
    MuiTableCell: { styleOverrides: { head: { color: '#68736c', fontWeight: 700, backgroundColor: '#fafbf9' } } },
  },
});
