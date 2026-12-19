import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { SubscriptionPlan, SubscriptionPlanRequest } from '../../api/contracts';

const initialForm: SubscriptionPlanRequest = {
  code: '', name: '', description: '', billingInterval: 'MONTHLY', priceMinor: 0, graceDays: 7,
};

function formatPrice(plan: SubscriptionPlan) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: plan.currency, maximumFractionDigits: 2 }).format(plan.priceMinor / 100);
}

export function SubscriptionPlansPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deactivating, setDeactivating] = useState<SubscriptionPlan | null>(null);
  const [form, setForm] = useState(initialForm);
  const [price, setPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setPlans(await apiRequest<SubscriptionPlan[]>('/api/v1/admin/subscription-plans')); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Subscription plans could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(); }, [load]);

  async function createPlan(event: FormEvent) {
    event.preventDefault();
    const amount = Number(price);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 99999999) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const request: SubscriptionPlanRequest = { ...form, priceMinor: Math.round(amount * 100) };
      await apiRequest('/api/v1/admin/subscription-plans', { method: 'POST', body: JSON.stringify(request) });
      setDialogOpen(false); setForm(initialForm); setPrice('');
      setNotice('The plan version was created. Existing subscriptions keep their original price snapshot.');
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The plan could not be created.');
    } finally { setBusy(false); }
  }

  async function deactivatePlan() {
    if (!deactivating) return;
    const plan = deactivating;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/subscription-plans/${plan.id}/deactivate`, { method: 'POST' });
      setDeactivating(null); setNotice(`${plan.name} v${plan.version} was deactivated. Existing subscriptions are unchanged.`);
      await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The plan could not be deactivated.');
    } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}>
        <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Subscription plans</Typography><Typography color="text.secondary">Create versioned monthly and annual plans for sellers.</Typography></Box>
        <Stack direction="row" spacing={1}><Button onClick={() => void load()} disabled={loading}>Refresh</Button><Button variant="contained" onClick={() => setDialogOpen(true)}>New plan version</Button></Stack>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : plans.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 6, textAlign: 'center' }}><Typography variant="h6">No plans configured</Typography><Typography color="text.secondary">Create a plan before inviting sellers to subscribe.</Typography></CardContent></Card> : <Stack spacing={1.5}>{plans.map((plan) => (
        <Card key={plan.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 2 }}>
          <Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center', mb: 0.5 }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{plan.name}</Typography><Chip size="small" label={plan.active ? 'Active' : 'Inactive'} color={plan.active ? 'success' : 'default'} /></Stack><Typography color="text.secondary">{plan.code} · version {plan.version} · {plan.billingInterval.toLowerCase()} · {plan.graceDays} grace days</Typography>{plan.description && <Typography variant="body2" sx={{ mt: 1 }}>{plan.description}</Typography>}</Box>
          <Stack direction="row" spacing={2} sx={{ alignItems: 'center', justifyContent: 'space-between' }}><Typography variant="h6" sx={{ fontWeight: 750, whiteSpace: 'nowrap' }}>{formatPrice(plan)}</Typography>{plan.active && <Button color="error" variant="outlined" disabled={busy} onClick={() => setDeactivating(plan)}>Deactivate</Button>}</Stack>
        </Stack></CardContent></Card>
      ))}</Stack>}
      <Dialog open={dialogOpen} onClose={() => busy ? undefined : setDialogOpen(false)} fullWidth maxWidth="sm">
        <Box component="form" onSubmit={(event) => void createPlan(event)}>
          <DialogTitle>Create a subscription plan version</DialogTitle>
          <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
            <TextField label="Plan code" value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 48) })} helperText="Uppercase identifier; reusing a code creates the next version." required />
            <TextField label="Plan name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} slotProps={{ htmlInput: { maxLength: 120 } }} required />
            <TextField label="Description" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
            <FormControl><InputLabel id="plan-interval-label">Billing interval</InputLabel><Select labelId="plan-interval-label" label="Billing interval" value={form.billingInterval} onChange={(event) => setForm({ ...form, billingInterval: event.target.value as SubscriptionPlanRequest['billingInterval'] })}><MenuItem value="MONTHLY">Monthly</MenuItem><MenuItem value="ANNUAL">Annual</MenuItem></Select></FormControl>
            <TextField label="Price (INR)" type="number" value={price} onChange={(event) => setPrice(event.target.value)} slotProps={{ htmlInput: { min: '0.01', max: '99999999', step: '0.01' } }} required />
            <TextField label="Grace period (days)" type="number" value={form.graceDays} onChange={(event) => setForm({ ...form, graceDays: Number(event.target.value) })} slotProps={{ htmlInput: { min: 0, max: 30, step: 1 } }} required />
          </Stack></DialogContent>
          <DialogActions><Button onClick={() => setDialogOpen(false)} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" disabled={busy || !form.code || !form.name || Number(price) <= 0}>{busy ? <CircularProgress size={20} color="inherit" /> : 'Create version'}</Button></DialogActions>
        </Box>
      </Dialog>
      <Dialog open={deactivating !== null} onClose={() => busy ? undefined : setDeactivating(null)}>
        <DialogTitle>Deactivate this plan?</DialogTitle><DialogContent><DialogContentText>{deactivating?.name} version {deactivating?.version} will no longer be offered to new subscriptions. Existing subscriptions and invoices are not changed.</DialogContentText></DialogContent>
        <DialogActions><Button onClick={() => setDeactivating(null)} disabled={busy}>Cancel</Button><Button color="error" variant="contained" onClick={() => void deactivatePlan()} disabled={busy}>{busy ? <CircularProgress size={20} color="inherit" /> : 'Deactivate plan'}</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
