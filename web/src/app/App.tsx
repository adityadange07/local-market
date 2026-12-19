import { CssBaseline, ThemeProvider } from '@mui/material';
import { AuthProvider } from './AuthProvider';
import { SellerDashboard } from '../features/seller/SellerDashboard';
import { MarketplacePage } from '../features/marketplace/MarketplacePage';
import { PublicShopPage } from '../features/marketplace/PublicShopPage';
import { CustomerRouter } from '../features/customer/CustomerPortal';
import { AdminDashboard } from '../features/admin/AdminDashboard';
import { theme } from '../theme/theme';

export function App() {
  const path = window.location.pathname;
  const shopMatch = path.match(/^\/shop\/([^/]+)\/?$/);
  const page = path === '/admin' || path.startsWith('/admin/')
    ? <AuthProvider><AdminDashboard /></AuthProvider>
    : path === '/seller' || path.startsWith('/seller/')
    ? <AuthProvider><SellerDashboard /></AuthProvider>
    : path === '/customer' || path.startsWith('/customer/')
      ? <AuthProvider><CustomerRouter /></AuthProvider>
    : shopMatch ? <PublicShopPage slug={decodeURIComponent(shopMatch[1])} /> : <MarketplacePage />;
  return <ThemeProvider theme={theme}><CssBaseline />{page}</ThemeProvider>;
}
