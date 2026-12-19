import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { SubscriptionInvoice } from '../../api/contracts';

function invoiceAmount(invoice: SubscriptionInvoice) {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: invoice.currency, maximumFractionDigits: 2 }).format(invoice.amountMinor / 100);
}

export function SubscriptionInvoicesPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [invoices, setInvoices] = useState<SubscriptionInvoice[]>([]);
  const [tenantFilter, setTenantFilter] = useState('');
  const [appliedTenant, setAppliedTenant] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (tenantId: string) => {
    setLoading(true); setError('');
    const params = new URLSearchParams({ limit: '100' });
    if (tenantId) params.set('tenantId', tenantId);
    try {
      setInvoices(await apiRequest<SubscriptionInvoice[]>(`/api/v1/admin/subscription-invoices?${params.toString()}`));
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Subscription invoices could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(appliedTenant); }, [load, appliedTenant]);

  function applyFilter(event: FormEvent) {
    event.preventDefault();
    const value = tenantFilter.trim();
    if (value && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      setError('Enter a valid tenant UUID or leave the field empty.'); return;
    }
    setAppliedTenant(value);
  }

  const visible = statusFilter === 'ALL' ? invoices : invoices.filter((invoice) => invoice.status === statusFilter);
  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Subscription invoices</Typography><Typography color="text.secondary">Read-only invoice lookup for subscription support and reconciliation.</Typography></Box>
      <Box component="form" onSubmit={applyFilter}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}><TextField label="Tenant ID (optional)" value={tenantFilter} onChange={(event) => setTenantFilter(event.target.value)} fullWidth slotProps={{ htmlInput: { maxLength: 36 } }} /><Button type="submit" variant="contained" disabled={loading}>Search invoices</Button><Button type="button" onClick={() => { setTenantFilter(''); setAppliedTenant(''); }} disabled={loading}>Clear</Button></Stack></Box>
      <Stack direction="row" spacing={1}>{['ALL', 'OPEN', 'PAID', 'VOID'].map((status) => <Button key={status} size="small" variant={statusFilter === status ? 'contained' : 'outlined'} onClick={() => setStatusFilter(status)}>{status}</Button>)}</Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : visible.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 5, textAlign: 'center' }}><Typography variant="h6">No invoices found</Typography><Typography color="text.secondary">{appliedTenant ? 'No invoices matched that tenant.' : 'Invoices will appear here as subscriptions are created.'}</Typography></CardContent></Card> : <Stack spacing={1.5}>{visible.map((invoice) => (
        <Card key={invoice.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 2 }}>
          <Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{invoice.invoiceNumber}</Typography><Chip size="small" label={invoice.status} color={invoice.status === 'PAID' ? 'success' : invoice.status === 'OPEN' ? 'warning' : 'default'} /></Stack><Typography color="text.secondary">{invoice.planName} · {invoice.billingInterval.toLowerCase()}</Typography><Typography variant="caption" color="text.secondary">Issued {new Date(invoice.issuedAt).toLocaleDateString()} · Due {new Date(invoice.dueAt).toLocaleDateString()}</Typography>{invoice.paidAt && <Typography variant="caption" sx={{ display: 'block' }} color="text.secondary">Paid {new Date(invoice.paidAt).toLocaleString()}</Typography>}</Box>
          <Typography variant="h6" sx={{ fontWeight: 750, whiteSpace: 'nowrap' }}>{invoiceAmount(invoice)}</Typography>
        </Stack></CardContent></Card>
      ))}</Stack>}
    </Stack>
  );
}
