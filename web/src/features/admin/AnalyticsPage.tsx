import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { AdminAnalyticsSummary } from '../../api/contracts';

export function AnalyticsPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [summary, setSummary] = useState<AdminAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setSummary(await apiRequest<AdminAnalyticsSummary>('/api/v1/admin/analytics/summary')); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Platform analytics could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(); }, [load]);

  const cards = summary ? [
    ['Customers', summary.customers.toLocaleString('en-IN'), 'Customer accounts'],
    ['Approved shops', summary.approvedShops.toLocaleString('en-IN'), 'Across the marketplace'],
    ['Applications to review', summary.pendingApplications.toLocaleString('en-IN'), 'Awaiting admin decision'],
    ['Published products', summary.publishedProducts.toLocaleString('en-IN'), 'From approved, published shops'],
    ['Orders placed today', summary.ordersToday.toLocaleString('en-IN'), 'Nagpur business date'],
    ['Value of orders placed today', new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(summary.orderValueTodayMinor / 100), 'Gross order value, not platform revenue; customers pay shops directly'],
    ['Live subscriptions', summary.liveSubscriptions.toLocaleString('en-IN'), 'Active or in grace period'],
    ['Manual payments pending', summary.pendingManualPayments.toLocaleString('en-IN'), 'Awaiting verification'],
    ['Failed webhooks', summary.failedWebhooks.toLocaleString('en-IN'), 'Payment events needing attention'],
  ] : [];

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}><Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Platform overview</Typography><Typography color="text.secondary">Operational counts and order activity for Nagpur.</Typography></Box><Button onClick={() => void load()} disabled={loading}>Refresh</Button></Stack>
      {error && <Alert severity="error">{error}</Alert>}
      {summary && <Typography variant="caption" color="text.secondary">Reporting date: {new Date(`${summary.reportingDate}T00:00:00+05:30`).toLocaleDateString('en-IN', { dateStyle: 'long' })}</Typography>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : summary && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(3,minmax(0,1fr))' }, gap: 1.5 }}>{cards.map(([title, value, help]) => (
        <Card key={title} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Typography variant="body2" color="text.secondary">{title}</Typography><Typography variant="h4" sx={{ fontWeight: 800, mt: 0.5 }}>{value}</Typography><Typography variant="caption" color="text.secondary">{help}</Typography></CardContent></Card>
      ))}</Box>}
    </Stack>
  );
}
