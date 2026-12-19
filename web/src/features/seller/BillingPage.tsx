import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Divider, Grid, Paper, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiPost, apiRequest } from '../../api/client';
import type { PaymentAttempt, Subscription, SubscriptionInvoice, SubscriptionPlan } from '../../api/contracts';

declare global {
  interface Window { Razorpay?: new (options: Record<string, unknown>) => { open: () => void }; }
}

let razorpayLoad: Promise<void> | null = null;

function money(minor: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100);
}

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  if (razorpayLoad) return razorpayLoad;
  razorpayLoad = new Promise((resolve, reject) => {
    const script = document.createElement('script'); script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.dataset.razorpayCheckout = 'true'; script.onload = () => resolve(); script.onerror = () => reject(new Error('Razorpay checkout could not be loaded.'));
    document.body.appendChild(script);
  });
  return razorpayLoad;
}

export function BillingPage({ tenantId }: { tenantId: string }) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [references, setReferences] = useState<Record<string, string>>({});
  const [attempts, setAttempts] = useState<Record<string, PaymentAttempt>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [activePlans, current, invoiceList] = await Promise.all([
        apiRequest<SubscriptionPlan[]>('/api/v1/subscriptions/plans'),
        apiRequest<Subscription>(`/api/v1/subscriptions/tenants/${tenantId}/current`).catch((reason: unknown) => {
          if (reason instanceof ApiError && reason.status === 404) return null;
          throw reason;
        }),
        apiRequest<SubscriptionInvoice[]>(`/api/v1/subscriptions/tenants/${tenantId}/invoices`),
      ]);
      const openInvoices = invoiceList.filter((invoice) => invoice.status === 'OPEN');
      const pending = await Promise.all(openInvoices.map(async (invoice) => {
        try {
          const attempt = await apiRequest<PaymentAttempt>(`/api/v1/subscriptions/tenants/${tenantId}/invoices/${invoice.id}/payment-attempt`);
          return [invoice.id, attempt] as const;
        } catch (reason) {
          if (reason instanceof ApiError && reason.status === 404) return null;
          throw reason;
        }
      }));
      setPlans(activePlans); setSubscription(current); setInvoices(invoiceList);
      setAttempts(Object.fromEntries(pending.filter((item): item is readonly [string, PaymentAttempt] => item !== null)));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Billing details could not be loaded.');
    } finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { void load(); }, [load]);

  async function subscribe(planId: string) {
    setBusy(planId); setError(''); setNotice('');
    try {
      await apiPost<Subscription>(`/api/v1/subscriptions/tenants/${tenantId}`, { planId });
      setNotice('Plan selected. Your subscription becomes active after payment verification.');
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not select this plan.'); }
    finally { setBusy(null); }
  }

  async function payOnline(invoice: SubscriptionInvoice) {
    setBusy(invoice.id); setError(''); setNotice('');
    try {
      const order = await apiPost<{ attemptId: string; gatewayOrderId: string; keyId: string; amountMinor: number; currency: string }>(
        `/api/v1/subscriptions/tenants/${tenantId}/invoices/${invoice.id}/razorpay-order`, {}, { 'Idempotency-Key': crypto.randomUUID() });
      await loadRazorpay();
      if (!window.Razorpay) throw new Error('Razorpay checkout is not available.');
      const checkout = new window.Razorpay({
        key: order.keyId, amount: order.amountMinor, currency: order.currency, order_id: order.gatewayOrderId,
        name: 'Local Shop OS', description: `${invoice.planName} subscription · ${invoice.invoiceNumber}`,
        theme: { color: '#246b4b' },
        handler: () => { setNotice('Payment submitted. We are waiting for secure confirmation from the payment provider.'); window.setTimeout(() => void load(), 2500); },
        modal: { ondismiss: () => { setBusy(null); } },
      });
      checkout.open();
      setBusy(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Online payment could not be started.'); setBusy(null); }
  }

  async function submitManual(invoice: SubscriptionInvoice, event: FormEvent) {
    event.preventDefault(); const reference = references[invoice.id]?.trim();
    if (!reference) return;
    setBusy(invoice.id); setError(''); setNotice('');
    try {
      const attempt = await apiPost<PaymentAttempt>(`/api/v1/subscriptions/tenants/${tenantId}/invoices/${invoice.id}/manual-payment`,
        { reference }, { 'Idempotency-Key': crypto.randomUUID() });
      setAttempts((current) => ({ ...current, [invoice.id]: attempt }));
      setNotice('Transfer reference submitted. The platform team will verify it before activation.');
      setReferences((current) => ({ ...current, [invoice.id]: '' }));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Payment reference could not be submitted.'); }
    finally { setBusy(null); }
  }

  if (loading) return <Box sx={{ display: 'grid', placeItems: 'center', py: 12 }}><CircularProgress /></Box>;

  return (
    <Stack spacing={3}>
      <Box><Typography variant="h4" sx={{
        fontWeight: 780
      }}>Subscription & billing</Typography><Typography
        sx={{
          color: "text.secondary",
          mt: 0.5
        }}>Manage your shop plan and platform subscription invoices.</Typography></Box>
      {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void load()}>Retry</Button>}>{error}</Alert>}
      {notice && <Alert severity="info">{notice}</Alert>}
      {subscription && <Paper sx={{ p: 3, borderRadius: 4 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{
          justifyContent: "space-between"
        }}>
          <Box><Typography variant="overline" sx={{
            color: "primary.main"
          }}>Current subscription</Typography><Typography variant="h5" sx={{
            fontWeight: 750
          }}>{subscription.planName}</Typography>
            <Typography sx={{
              color: "text.secondary"
            }}>Status: {subscription.status.replaceAll('_', ' ').toLowerCase()} · Renews/ends {new Date(subscription.periodEnd).toLocaleDateString('en-IN')}</Typography></Box>
          <Button variant="outlined" onClick={() => void load()}>Refresh status</Button>
        </Stack>
      </Paper>}
      {!subscription && <Box>
        <Typography
          variant="h6"
          sx={{
            fontWeight: 720,
            mb: 1
          }}>Choose a plan</Typography>
        <Typography
          sx={{
            color: "text.secondary",
            mb: 2
          }}>A plan becomes active only after payment is confirmed.</Typography>
        <Grid container spacing={2}>
          {plans.map((plan) => <Grid key={plan.id} size={{ xs: 12, md: 6 }}>
            <Card sx={{ borderRadius: 4, height: '100%' }}><CardContent sx={{ p: 3 }}>
              <Stack spacing={2}>
                <Box><Typography variant="h6" sx={{
                  fontWeight: 750
                }}>{plan.name}</Typography><Typography variant="body2" sx={{
                  color: "text.secondary"
                }}>{plan.description ?? `${plan.billingInterval.toLowerCase()} shop subscription`}</Typography></Box>
                <Typography variant="h4" sx={{
                  fontWeight: 800
                }}>{money(plan.priceMinor)}<Typography component="span" variant="body2" sx={{
                  color: "text.secondary"
                }}> / {plan.billingInterval.toLowerCase()}</Typography></Typography>
                <Button variant="contained" onClick={() => void subscribe(plan.id)} disabled={busy !== null}>{busy === plan.id ? <CircularProgress size={22} color="inherit" /> : 'Select plan'}</Button>
              </Stack>
            </CardContent></Card>
          </Grid>)}
          {plans.length === 0 && <Grid size={12}><Alert severity="info">No subscription plans are currently available. Contact Local Shop OS support.</Alert></Grid>}
        </Grid>
      </Box>}
      <Box>
        <Typography
          variant="h6"
          sx={{
            fontWeight: 720,
            mb: 1.5
          }}>Invoices</Typography>
        {invoices.length === 0 ? <Paper sx={{ p: 3, borderRadius: 4 }}><Typography sx={{
          color: "text.secondary"
        }}>Invoices will appear here after you select a plan.</Typography></Paper> :
          <Stack spacing={2}>{invoices.map((invoice) => <InvoiceCard key={invoice.id} invoice={invoice}
            busy={busy === invoice.id} reference={references[invoice.id] ?? ''} attempt={attempts[invoice.id]}
            onReference={(value) => setReferences((current) => ({ ...current, [invoice.id]: value }))}
            onManual={(event) => void submitManual(invoice, event)} onOnline={() => void payOnline(invoice)} />)}</Stack>}
      </Box>
    </Stack>
  );
}

function InvoiceCard({ invoice, busy, reference, attempt, onReference, onManual, onOnline }: {
  invoice: SubscriptionInvoice; busy: boolean; reference: string; attempt?: PaymentAttempt;
  onReference: (value: string) => void; onManual: (event: FormEvent) => void; onOnline: () => void;
}) {
  return (
    <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{
        justifyContent: "space-between"
      }}>
        <Box><Typography sx={{
          fontWeight: 750
        }}>{invoice.invoiceNumber}</Typography><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{invoice.planName} · {invoice.billingInterval.toLowerCase()} · due {new Date(invoice.dueAt).toLocaleDateString('en-IN')}</Typography></Box>
        <Stack direction="row" spacing={1} sx={{
          alignItems: "center"
        }}><Typography sx={{
          fontWeight: 750
        }}>{money(invoice.amountMinor, invoice.currency)}</Typography><Typography variant="caption" sx={{ px: 1, py: 0.5, borderRadius: 8, bgcolor: invoice.status === 'PAID' ? 'success.light' : 'warning.light' }}>{invoice.status}</Typography></Stack>
      </Stack>
      {invoice.status === 'OPEN' && <>
        <Divider sx={{ my: 2 }} />
        {attempt && <Alert severity="info" sx={{ mb: 2 }}>{attempt.method === 'MANUAL'
          ? `Transfer reference ${attempt.reference} is awaiting platform verification.`
          : 'A Razorpay payment is already in progress. Continue checkout to resume it.'}</Alert>}
        <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5} component="form" onSubmit={onManual}>
          <TextField size="small" fullWidth label="UPI / bank transfer reference" value={reference} onChange={(e) => onReference(e.target.value)} disabled={busy || Boolean(attempt)} slotProps={{
            htmlInput: { minLength: 6, maxLength: 100 }
          }} />
          <Button type="submit" variant="outlined" disabled={busy || reference.trim().length < 6 || Boolean(attempt)} sx={{ minWidth: 190 }}>Report transfer</Button>
          <Button variant="contained" onClick={onOnline} disabled={busy || attempt?.method === 'MANUAL'} sx={{ minWidth: 190 }}>{attempt?.method === 'RAZORPAY' ? 'Continue checkout' : 'Pay with Razorpay'}</Button>
        </Stack>
      </>}
    </Paper>
  );
}
