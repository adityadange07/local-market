import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { apiRequest } from '../../api/client';
import type { SellerSalesSummary } from '../../api/contracts';

const money = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100);
const day = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function ReportsPage({ tenantId }: { tenantId: string }) {
  const end = day(new Date());
  const [toDate, setToDate] = useState(end);
  const [fromDate, setFromDate] = useState(() => { const date = new Date(); date.setDate(date.getDate() - 29); return day(date); });
  const [report, setReport] = useState<SellerSalesSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [requestVersion, setRequestVersion] = useState(0);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const params = new URLSearchParams({ fromDate, toDate });
      setReport(await apiRequest<SellerSalesSummary>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/reports/sales?${params}`));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sales report could not be loaded.'); }
    finally { setLoading(false); }
  }, [fromDate, tenantId, toDate, requestVersion]);
  useEffect(() => { void load(); }, [load]);

  const maxSales = Math.max(1, ...(report?.dailySales.map((item) => item.grossSalesMinor) ?? []));
  return <Box>
    <Typography variant="h4" sx={{ fontWeight: 800 }}>Business reports</Typography>
    <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>Completed shop orders and gross sales in India Standard Time.</Typography>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 3, alignItems: { sm: 'center' } }}>
      <TextField label="From" type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <TextField label="To" type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />
      <Button variant="outlined" disabled={loading} onClick={() => setRequestVersion((version) => version + 1)}>Refresh</Button>
    </Stack>
    {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" onClick={() => setRequestVersion((v) => v + 1)}>Retry</Button>}>{error}</Alert>}
    {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 180 }}><CircularProgress /></Box> : report && <>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 3 }}>
        <Metric label="Gross shop sales" value={money(report.grossSalesMinor)} />
        <Metric label="Completed orders" value={String(report.completedOrders)} />
        <Metric label="Average order value" value={money(report.averageOrderValueMinor)} />
      </Stack>
      <Card variant="outlined" sx={{ mb: 3 }}><CardContent><Typography variant="h6" sx={{ fontWeight: 750, mb: 2 }}>Daily completed sales</Typography>
        {report.dailySales.length === 0 ? <Typography color="text.secondary">No completed orders in this date range.</Typography> : <Stack spacing={1.3}>{report.dailySales.map((item) => <Stack key={item.date} direction="row" spacing={1.5} sx={{ alignItems: 'center' }}>
          <Typography variant="body2" sx={{ width: 100, flexShrink: 0 }}>{new Date(`${item.date}T12:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</Typography>
          <Box sx={{ flex: 1, height: 10, borderRadius: 5, bgcolor: 'action.hover', overflow: 'hidden' }}><Box sx={{ width: `${Math.max(3, item.grossSalesMinor / maxSales * 100)}%`, height: '100%', bgcolor: 'primary.main', borderRadius: 5 }} /></Box>
          <Typography variant="body2" sx={{ minWidth: 92, textAlign: 'right', fontWeight: 650 }}>{money(item.grossSalesMinor)}</Typography>
        </Stack>)}</Stack>}
      </CardContent></Card>
      <Card variant="outlined"><CardContent><Typography variant="h6" sx={{ fontWeight: 750, mb: 2 }}>Top products</Typography>
        {report.topProducts.length === 0 ? <Typography color="text.secondary">No product sales in this date range.</Typography> : <Stack spacing={1.2}>{report.topProducts.map((item) => <Stack key={item.productName} direction="row" spacing={1} sx={{ justifyContent: 'space-between', borderBottom: '1px solid', borderColor: 'divider', pb: 1 }}><Box><Typography sx={{ fontWeight: 650 }}>{item.productName}</Typography><Typography variant="caption" color="text.secondary">{item.unitsSold} unit{item.unitsSold === 1 ? '' : 's'} sold</Typography></Box><Typography sx={{ fontWeight: 700 }}>{money(item.grossSalesMinor)}</Typography></Stack>)}</Stack>}
      </CardContent></Card>
    </>}
  </Box>;
}

function Metric({ label, value }: { label: string; value: string }) {
  return <Card variant="outlined" sx={{ flex: 1 }}><CardContent><Typography variant="body2" color="text.secondary">{label}</Typography><Typography variant="h5" sx={{ fontWeight: 800, mt: 0.7 }}>{value}</Typography></CardContent></Card>;
}
