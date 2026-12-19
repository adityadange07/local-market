import { CssBaseline, ThemeProvider } from '@mui/material';
import { AuthProvider } from './AuthProvider';
import { SellerDashboard } from '../features/seller/SellerDashboard';
import { theme } from '../theme/theme';

export function App() {
  return <ThemeProvider theme={theme}><CssBaseline /><AuthProvider><SellerDashboard /></AuthProvider></ThemeProvider>;
}
