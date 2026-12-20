import { useEffect, useMemo, useState } from 'react';
import { Alert, AppBar, Box, Button, CircularProgress, Divider, Drawer, FormControl, IconButton, List, ListItemButton, ListItemIcon, ListItemText, MenuItem, Select, Stack, Toolbar, Typography } from '@mui/material';
import MenuRoundedIcon from '@mui/icons-material/MenuRounded';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import Inventory2OutlinedIcon from '@mui/icons-material/Inventory2Outlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import NotificationsOutlinedIcon from '@mui/icons-material/NotificationsOutlined';
import GroupsOutlinedIcon from '@mui/icons-material/GroupsOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import { apiRequest } from '../../api/client';
import type { ShopApplication, ShopApplicationList } from '../../api/contracts';
import { useAuth } from '../../app/AuthProvider';
import { LoginPage } from '../auth/LoginPage';
import { BillingPage } from './BillingPage';
import { CatalogPage } from './CatalogPage';
import { OnboardingPage } from './OnboardingPage';
import { OrdersPage } from './OrdersPage';
import { StoreSettingsPage } from './StoreSettingsPage';
import { NotificationsPage } from './NotificationsPage';
import { TeamPage } from './TeamPage';
import { ReportsPage } from './ReportsPage';

type WorkspaceView = 'orders' | 'catalog' | 'store' | 'billing' | 'notifications' | 'team' | 'reports';
const SELECTED_TENANT_KEY = 'localshop.web.tenant.v1';

export function SellerDashboard() {
  const auth = useAuth();
  const [applications, setApplications] = useState<ShopApplication[]>([]);
  const [tenantId, setTenantId] = useState(() => sessionStorage.getItem(SELECTED_TENANT_KEY) ?? '');
  const [view, setView] = useState<WorkspaceView>('orders');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!auth.authenticated) return;
    let live = true;
    setLoading(true); setError('');
    void apiRequest<ShopApplicationList>('/api/v1/seller/applications?limit=50')
      .then((result) => {
        if (!live) return;
        setApplications(result.items);
        const selectedExists = result.items.some((item) => item.tenantId === tenantId);
        const next = selectedExists ? tenantId : (result.items[0]?.tenantId ?? '');
        setTenantId(next);
        if (next) sessionStorage.setItem(SELECTED_TENANT_KEY, next);
      })
      .catch((reason: unknown) => { if (live) setError(reason instanceof Error ? reason.message : 'Your shops could not be loaded.'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [auth.authenticated]);

  const selected = useMemo(() => applications.find((item) => item.tenantId === tenantId) ?? null, [applications, tenantId]);

  function selectTenant(id: string) {
    setTenantId(id); sessionStorage.setItem(SELECTED_TENANT_KEY, id);
  }

  if (!auth.authenticated) return <LoginPage />;
  if (loading) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;

  if (!applications.length) {
    return (
      <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', py: { xs: 3, md: 8 }, px: 2 }}>
        <Stack
          direction="row"
          sx={{
            justifyContent: "space-between",
            maxWidth: 900,
            mx: "auto",
            mb: 4,
            alignItems: "center"
          }}>
          <Stack direction="row" spacing={1.5} sx={{
            alignItems: "center"
          }}><StorefrontOutlinedIcon color="primary" /><Typography variant="h6" sx={{
            fontWeight: 800
          }}>Local Shop OS</Typography></Stack>
          <Button onClick={() => void auth.signOut()}>Sign out</Button>
        </Stack>
        {error && <Alert severity="error" sx={{ maxWidth: 720, mx: 'auto', mb: 2 }}>{error}</Alert>}
        <OnboardingPage onCreated={(created) => { setApplications([created]); selectTenant(created.tenantId); }} />
      </Box>
    );
  }

  if (!selected) return <Box sx={{ p: 4 }}><Alert severity="error">Select a shop to continue.</Alert></Box>;

  const navigation = <>
    <Box sx={{ p: 2.5 }}><Stack direction="row" spacing={1.5} sx={{
      alignItems: "center"
    }}><Box sx={{ width: 38, height: 38, display: 'grid', placeItems: 'center', borderRadius: 2.5, bgcolor: 'primary.main', color: 'white' }}><StorefrontOutlinedIcon fontSize="small" /></Box>
      <Box><Typography sx={{
        fontWeight: 800
      }}>Local Shop OS</Typography><Typography variant="caption" sx={{
        color: "text.secondary"
      }}>Seller workspace</Typography></Box></Stack></Box>
    <Divider />
    <List sx={{ p: 1.5 }}>
      <ListItemButton selected={view === 'orders'} onClick={() => { setView('orders'); setMobileOpen(false); }} sx={{ borderRadius: 2.5, mb: 0.5 }}>
        <ListItemIcon><ShoppingBagOutlinedIcon /></ListItemIcon><ListItemText primary="Orders" />
      </ListItemButton>
      <ListItemButton selected={view === 'catalog'} onClick={() => { setView('catalog'); setMobileOpen(false); }} sx={{ borderRadius: 2.5, mb: 0.5 }}>
        <ListItemIcon><Inventory2OutlinedIcon /></ListItemIcon><ListItemText primary="Catalogue & inventory" />
      </ListItemButton>
      <ListItemButton selected={view === 'store'} onClick={() => { setView('store'); setMobileOpen(false); }} sx={{ borderRadius: 2.5, mb: 0.5 }}>
        <ListItemIcon><SettingsOutlinedIcon /></ListItemIcon><ListItemText primary="Store settings" />
      </ListItemButton>
      <ListItemButton selected={view === 'billing'} onClick={() => { setView('billing'); setMobileOpen(false); }} sx={{ borderRadius: 2.5 }}>
        <ListItemIcon><ReceiptLongOutlinedIcon /></ListItemIcon><ListItemText primary="Subscription & billing" />
      </ListItemButton>
      <ListItemButton selected={view === 'notifications'} onClick={() => { setView('notifications'); setMobileOpen(false); }} sx={{ borderRadius: 2.5 }}>
        <ListItemIcon><NotificationsOutlinedIcon /></ListItemIcon><ListItemText primary="Notifications" />
      </ListItemButton>
      <ListItemButton selected={view === 'team'} onClick={() => { setView('team'); setMobileOpen(false); }} sx={{ borderRadius: 2.5 }}>
        <ListItemIcon><GroupsOutlinedIcon /></ListItemIcon><ListItemText primary="Team" />
      </ListItemButton>
      <ListItemButton selected={view === 'reports'} onClick={() => { setView('reports'); setMobileOpen(false); }} sx={{ borderRadius: 2.5 }}>
        <ListItemIcon><AssessmentOutlinedIcon /></ListItemIcon><ListItemText primary="Reports" />
      </ListItemButton>
    </List>
    <Box sx={{ mt: 'auto', p: 2 }}><Typography variant="caption" sx={{
      color: "text.secondary"
    }}>Local seller tools for Nagpur</Typography></Box>
  </>;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider', width: { md: 'calc(100% - 264px)' }, ml: { md: '264px' } }}>
        <Toolbar sx={{ gap: 1.5, minHeight: '72px !important' }}>
          <IconButton aria-label="Open navigation" onClick={() => setMobileOpen(true)} sx={{ display: { md: 'none' } }}><MenuRoundedIcon /></IconButton>
          <Box sx={{ flex: 1, minWidth: 0 }}><Typography noWrap sx={{
            fontWeight: 750
          }}>{selected.storeName}</Typography><Typography variant="caption" sx={{
            color: "text.secondary"
          }}>Nagpur, Maharashtra</Typography></Box>
          {applications.length > 1 && <FormControl size="small" sx={{ minWidth: { xs: 130, sm: 190 } }}>
            <Select aria-label="Active shop" value={tenantId} onChange={(event) => selectTenant(event.target.value)}>
              {applications.map((application) => <MenuItem key={application.tenantId} value={application.tenantId}>{application.storeName}</MenuItem>)}
            </Select>
          </FormControl>}
          <Button color="inherit" onClick={() => void auth.signOut()}>Sign out</Button>
        </Toolbar>
      </AppBar>
      <Box component="nav" aria-label="Seller navigation" sx={{ width: { md: 264 }, flexShrink: { md: 0 } }}>
        <Drawer variant="temporary" open={mobileOpen} onClose={() => setMobileOpen(false)} ModalProps={{ keepMounted: true }} sx={{ display: { xs: 'block', md: 'none' }, '& .MuiDrawer-paper': { width: 264 } }}>{navigation}</Drawer>
        <Drawer variant="permanent" open sx={{ display: { xs: 'none', md: 'block' }, '& .MuiDrawer-paper': { width: 264, boxSizing: 'border-box', borderRight: '1px solid', borderColor: 'divider' } }}>{navigation}</Drawer>
      </Box>
      <Box component="main" sx={{ ml: { md: '264px' }, pt: '104px', px: { xs: 2, sm: 3, lg: 4 }, pb: 5, maxWidth: { md: 'calc(100% - 264px)' } }}>
        {selected.status !== 'APPROVED' && <Alert severity={selected.status === 'PENDING_APPROVAL' ? 'info' : 'warning'} sx={{ mb: 3 }}>
          {selected.status === 'PENDING_APPROVAL' ? 'Your shop application is under review. You can prepare your account while we review it.' : `Shop status: ${selected.status.replaceAll('_', ' ').toLowerCase()}.`}
        </Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {view === 'orders' ? <OrdersPage tenantId={tenantId} /> : view === 'catalog' ? <CatalogPage tenantId={tenantId} /> : view === 'store' ? <StoreSettingsPage tenantId={tenantId} shopApproved={selected.status === 'APPROVED'} /> : view === 'notifications' ? <NotificationsPage tenantId={tenantId} /> : view === 'team' ? <TeamPage tenantId={tenantId} /> : view === 'reports' ? <ReportsPage tenantId={tenantId} /> : <BillingPage tenantId={tenantId} />}
      </Box>
    </Box>
  );
}
