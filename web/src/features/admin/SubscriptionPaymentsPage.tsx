import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Divider, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { PaymentAttempt, WebhookEvent } from '../../api/contracts';

function amount(payment: PaymentAttempt) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: payment.currency, maximumFractionDigits: 2 }).format(payment.amountMinor / 100);
}

export function SubscriptionPaymentsPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [pending, setPending] = useState<PaymentAttempt[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [decision, setDecision] = useState<{ payment: PaymentAttempt; approved: boolean } | null>(null);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [attempts, events] = await Promise.all([
        apiRequest<PaymentAttempt[]>('/api/v1/admin/subscription-payments?limit=100'),
        apiRequest<WebhookEvent[]>('/api/v1/admin/subscription-payments/webhook-events?status=FAILED&limit=100'),
      ]);
      setPending(attempts); setWebhooks(events);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Subscription payment review could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(); }, [load]);

  async function reviewPayment() {
    if (!decision || reason.trim().length < 8) return;
    const current = decision;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/subscription-payments/${current.payment.id}/verify`, {
        method: 'POST', body: JSON.stringify({ approved: current.approved, reason: reason.trim() }),
      });
      setDecision(null); setReason('');
      setNotice(current.approved ? 'Payment verified; the subscription state was updated.' : 'Payment report rejected; the seller can submit a new reference.');
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The payment decision could not be recorded. Refresh and review its state.');
    } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}>
        <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Subscription payments</Typography><Typography color="text.secondary">Verify seller-reported offline payments. Customer order payments are not handled here.</Typography></Box>
        <Button onClick={() => void load()} disabled={loading}>Refresh</Button>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : (
        <>
          <Typography variant="h6">Manual reports awaiting review ({pending.length})</Typography>
          {pending.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Typography color="text.secondary">No manual payment reports are awaiting review.</Typography></CardContent></Card> : <Stack spacing={1.5}>{pending.map((payment) => (
            <Card key={payment.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 2 }}>
              <Box sx={{ minWidth: 0 }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{amount(payment)} · {payment.method.replaceAll('_', ' ').toLowerCase()}</Typography><Typography color="text.secondary">Reference: {payment.reference ?? 'Not provided'}</Typography><Typography variant="caption" color="text.secondary">Tenant {payment.tenantId} · Invoice {payment.invoiceId}</Typography><br /><Typography variant="caption" color="text.secondary">Reported {new Date(payment.createdAt).toLocaleString()}</Typography></Box>
              <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Button variant="contained" onClick={() => { setDecision({ payment, approved: true }); setReason(''); }}>Verify</Button><Button color="error" variant="outlined" onClick={() => { setDecision({ payment, approved: false }); setReason(''); }}>Reject</Button></Stack>
            </Stack></CardContent></Card>
          ))}</Stack>}
          <Divider sx={{ my: 1 }} />
          <Typography variant="h6">Failed gateway webhook events ({webhooks.length})</Typography>
          <Typography variant="body2" color="text.secondary">This view shows event metadata only; provider error details and signatures are not displayed.</Typography>
          {webhooks.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Typography color="text.secondary">No failed events in the latest 100 records.</Typography></CardContent></Card> : <Stack spacing={1}>{webhooks.map((event) => (
            <Card key={event.id} variant="outlined" sx={{ borderRadius: 2 }}><CardContent sx={{ py: '12px !important' }}><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1 }}><Typography sx={{ fontWeight: 650 }}>{event.eventType} · {event.processingStatus}</Typography><Typography variant="caption" color="text.secondary">Received {new Date(event.receivedAt).toLocaleString()} · event {event.providerEventId}</Typography></Stack></CardContent></Card>
          ))}</Stack>}
        </>
      )}
      <Dialog open={decision !== null} onClose={() => busy ? undefined : setDecision(null)} fullWidth maxWidth="sm">
        <DialogTitle>{decision?.approved ? 'Verify subscription payment' : 'Reject payment report'}</DialogTitle>
        <DialogContent><DialogContentText sx={{ mb: 2 }}>{decision?.approved ? 'Confirm that the payment reference and amount match the received funds.' : 'Record why this reference was not accepted. The seller may then submit a corrected reference.'}</DialogContentText><TextField autoFocus fullWidth multiline minRows={3} label="Review reason" value={reason} onChange={(event) => setReason(event.target.value)} helperText={`${reason.trim().length}/240 characters (at least 8)`} slotProps={{ htmlInput: { maxLength: 240 } }} /></DialogContent>
        <DialogActions><Button onClick={() => setDecision(null)} disabled={busy}>Cancel</Button><Button variant="contained" color={decision?.approved ? 'primary' : 'error'} onClick={() => void reviewPayment()} disabled={busy || reason.trim().length < 8}>{busy ? <CircularProgress size={20} color="inherit" /> : decision?.approved ? 'Verify payment' : 'Reject report'}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
