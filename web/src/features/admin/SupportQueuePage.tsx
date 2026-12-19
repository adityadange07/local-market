import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { AdminSupportTicket, SupportTicketStatus } from '../../api/contracts';

const statuses: Array<SupportTicketStatus | 'ALL'> = ['ALL', 'OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'];

function nextStatuses(current: SupportTicketStatus): SupportTicketStatus[] {
  switch (current) {
    case 'OPEN': return ['IN_PROGRESS', 'RESOLVED', 'CLOSED'];
    case 'IN_PROGRESS': return ['RESOLVED', 'CLOSED'];
    case 'RESOLVED': return ['IN_PROGRESS', 'CLOSED'];
    case 'CLOSED': return [];
  }
}

export function SupportQueuePage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [tickets, setTickets] = useState<AdminSupportTicket[]>([]);
  const [filter, setFilter] = useState<SupportTicketStatus | 'ALL'>('OPEN');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<{ ticket: AdminSupportTicket; status: SupportTicketStatus } | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ limit: '50', offset: '0' });
    if (filter !== 'ALL') params.set('status', filter);
    try { setTickets(await apiRequest<AdminSupportTicket[]>(`/api/v1/admin/support-tickets?${params}`)); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Support queue could not be loaded.');
    } finally { setLoading(false); }
  }, [filter, onStepUpRequired]);

  useEffect(() => { void load(); }, [load]);

  async function updateStatus() {
    if (!selected || note.trim().length < 8) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/support-tickets/${selected.ticket.id}/status`, {
        method: 'POST', body: JSON.stringify({ status: selected.status, note: note.trim() }),
      });
      setSelected(null); setNote(''); setNotice(`Ticket moved to ${selected.status.toLowerCase().replaceAll('_', ' ')}.`); await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Ticket status could not be updated.');
    } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}><Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Support queue</Typography><Typography color="text.secondary">Customer requests and auditable status changes.</Typography></Box><Button onClick={() => void load()} disabled={loading}>Refresh</Button></Stack>
      <FormControl sx={{ maxWidth: 280 }}><InputLabel id="support-status-filter">Status</InputLabel><Select labelId="support-status-filter" label="Status" value={filter} onChange={(event) => setFilter(event.target.value as SupportTicketStatus | 'ALL')}>{statuses.map((status) => <MenuItem key={status} value={status}>{status === 'ALL' ? 'All statuses' : status.replaceAll('_', ' ')}</MenuItem>)}</Select></FormControl>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : tickets.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 5, textAlign: 'center' }}><Typography variant="h6">No tickets in this queue</Typography><Typography color="text.secondary">New customer requests will appear here.</Typography></CardContent></Card> : <Stack spacing={1.5}>{tickets.map((ticket) => (
        <Card key={ticket.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack spacing={1.5}>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1 }}><Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{ticket.subject}</Typography><Chip size="small" label={ticket.status.replaceAll('_', ' ').toLowerCase()} /></Stack><Typography variant="caption" color="text.secondary">{ticket.maskedPhone} · customer {ticket.customerId} · opened {new Date(ticket.createdAt).toLocaleString()}</Typography>{ticket.orderId && <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">Order {ticket.orderId} · tenant {ticket.tenantId}</Typography>}</Box><Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}>{nextStatuses(ticket.status).map((status) => <Button key={status} size="small" variant={status === 'CLOSED' ? 'outlined' : 'contained'} color={status === 'CLOSED' ? 'error' : 'primary'} onClick={() => { setSelected({ ticket, status }); setNote(''); }}>{status.replaceAll('_', ' ').toLowerCase()}</Button>)}</Stack></Stack>
          <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{ticket.message}</Typography>{ticket.resolutionNote && <Alert severity={ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? 'success' : 'info'}>{ticket.resolutionNote}</Alert>}
        </Stack></CardContent></Card>
      ))}</Stack>}
      <Dialog open={selected !== null} onClose={() => busy ? undefined : setSelected(null)} fullWidth maxWidth="sm"><DialogTitle>Update support ticket</DialogTitle><DialogContent><Typography color="text.secondary" sx={{ mb: 2 }}>Move this case to {selected?.status.replaceAll('_', ' ').toLowerCase()}. The note is recorded and shown to the customer.</Typography><TextField autoFocus fullWidth multiline minRows={3} label="Update note" value={note} onChange={(event) => setNote(event.target.value)} helperText={`${note.trim().length}/1000 characters (at least 8)`} slotProps={{ htmlInput: { maxLength: 1000 } }} /></DialogContent><DialogActions><Button onClick={() => setSelected(null)} disabled={busy}>Cancel</Button><Button variant="contained" onClick={() => void updateStatus()} disabled={busy || note.trim().length < 8}>{busy ? <CircularProgress size={20} color="inherit" /> : 'Save update'}</Button></DialogActions></Dialog>
    </Stack>
  );
}
