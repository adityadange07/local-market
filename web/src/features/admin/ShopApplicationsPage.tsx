import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { ShopApplication, ShopApplicationList } from '../../api/contracts';

export function ShopApplicationsPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [applications, setApplications] = useState<ShopApplication[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rejecting, setRejecting] = useState<ShopApplication | null>(null);
  const [reason, setReason] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const page = await apiRequest<ShopApplicationList>('/api/v1/admin/shop-applications?limit=50');
      setApplications(page.items);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Shop applications could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(); }, [load]);

  async function approve(application: ShopApplication) {
    setBusyId(application.tenantId); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/shop-applications/${application.tenantId}/approve`, { method: 'POST' });
      setNotice(`${application.storeName} was approved. The seller must finish setup and publish the store.`);
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The application could not be approved. Refresh and review its status.');
    } finally { setBusyId(null); }
  }

  async function reject() {
    if (!rejecting || reason.trim().length < 10) return;
    const application = rejecting;
    setBusyId(application.tenantId); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/shop-applications/${application.tenantId}/reject`, {
        method: 'POST', body: JSON.stringify({ reason: reason.trim() }),
      });
      setRejecting(null); setReason('');
      setNotice(`${application.storeName} was rejected. The seller can see the recorded reason.`);
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The application could not be rejected. Refresh and review its status.');
    } finally { setBusyId(null); }
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}>
        <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Shop applications</Typography><Typography color="text.secondary">Review Nagpur sellers before their stores become eligible for publication.</Typography></Box>
        <Button onClick={() => void load()} disabled={loading}>Refresh queue</Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : applications.length === 0 ? (
        <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 6, textAlign: 'center' }}><Typography variant="h6">No applications waiting</Typography><Typography color="text.secondary">New seller applications will appear here for review.</Typography></CardContent></Card>
      ) : <Stack spacing={1.5}>{applications.map((application) => (
        <Card key={application.tenantId} variant="outlined" sx={{ borderRadius: 3 }}><CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} sx={{ justifyContent: 'space-between', gap: 2 }}>
            <Box sx={{ minWidth: 0, flex: 1 }}>
              <Typography variant="h6" sx={{ fontWeight: 720 }}>{application.storeName}</Typography>
              <Typography color="text.secondary">Account: {application.accountName}</Typography>
              <Divider sx={{ my: 1.5 }} />
              <Typography variant="body2">Store link: <Box component="span" sx={{ fontFamily: 'monospace' }}>/shop/{application.slug}</Box></Typography>
              <Typography variant="caption" color="text.secondary">Submitted {new Date(application.createdAt).toLocaleString()} · {application.status.replaceAll('_', ' ').toLowerCase()}</Typography>
            </Box>
            <Stack direction={{ xs: 'row', md: 'column' }} sx={{ justifyContent: 'center', minWidth: { md: 150 }, gap: 1 }}>
              <Button variant="contained" disabled={busyId !== null} onClick={() => void approve(application)}>{busyId === application.tenantId ? <CircularProgress size={20} color="inherit" /> : 'Approve'}</Button>
              <Button color="error" variant="outlined" disabled={busyId !== null} onClick={() => { setRejecting(application); setReason(''); }}>Reject</Button>
            </Stack>
          </Stack>
        </CardContent></Card>
      ))}</Stack>}
      <Dialog open={rejecting !== null} onClose={() => busyId ? undefined : setRejecting(null)} fullWidth maxWidth="sm">
        <DialogTitle>Reject shop application</DialogTitle>
        <DialogContent><DialogContentText sx={{ mb: 2 }}>Give {rejecting?.storeName ?? 'this seller'} a clear reason. The decision is recorded for the seller and in the audit log.</DialogContentText><TextField autoFocus fullWidth multiline minRows={3} label="Reason" value={reason} onChange={(event) => setReason(event.target.value)} helperText={`${reason.trim().length}/500 characters (at least 10)`} slotProps={{ htmlInput: { maxLength: 500 } }} /></DialogContent>
        <DialogActions><Button onClick={() => setRejecting(null)} disabled={busyId !== null}>Cancel</Button><Button color="error" variant="contained" onClick={() => void reject()} disabled={busyId !== null || reason.trim().length < 10}>{busyId === rejecting?.tenantId ? <CircularProgress size={20} color="inherit" /> : 'Record rejection'}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
