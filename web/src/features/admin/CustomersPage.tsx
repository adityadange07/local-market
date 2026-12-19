import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { AdminCustomer } from '../../api/contracts';

export function CustomersPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [phone, setPhone] = useState('');
  const [appliedPhone, setAppliedPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (search: string) => {
    setLoading(true); setError('');
    const params = new URLSearchParams();
    if (search) params.set('phone', search);
    try { setCustomers(await apiRequest<AdminCustomer[]>(`/api/v1/admin/customers${params.size ? `?${params}` : ''}`)); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Customer lookup could not be completed.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void load(appliedPhone); }, [load, appliedPhone]);

  function search(event: FormEvent) {
    event.preventDefault(); setAppliedPhone(phone.trim());
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Customer lookup</Typography><Typography color="text.secondary">Search by verified mobile number. Phone numbers are masked in results.</Typography></Box>
      <Box component="form" onSubmit={search}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}><TextField label="Mobile number (optional)" value={phone} onChange={(event) => setPhone(event.target.value)} fullWidth autoComplete="off" helperText="Leave blank to view the latest 100 accounts." slotProps={{ htmlInput: { maxLength: 32 } }} /><Button type="submit" variant="contained" disabled={loading}>Search</Button><Button type="button" onClick={() => { setPhone(''); setAppliedPhone(''); }} disabled={loading}>Clear</Button></Stack></Box>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : customers.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 5, textAlign: 'center' }}><Typography variant="h6">No customers found</Typography><Typography color="text.secondary">Try a different mobile number.</Typography></CardContent></Card> : (
        <><Typography variant="body2" color="text.secondary">Showing {customers.length}{customers.length === 100 && !appliedPhone ? ' most recent' : ''} account{customers.length === 1 ? '' : 's'}.</Typography><Stack spacing={1.25}>{customers.map((customer) => (
          <Card key={customer.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1 }}><Box><Typography variant="h6" sx={{ fontWeight: 700 }}>{customer.maskedPhone}</Typography><Typography variant="caption" color="text.secondary">Customer {customer.id}</Typography></Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Chip size="small" label={customer.status} color={customer.status === 'ACTIVE' ? 'success' : 'default'} /><Typography variant="caption" color="text.secondary">Joined {new Date(customer.createdAt).toLocaleDateString()}</Typography></Stack></Stack></CardContent></Card>
        ))}</Stack></>
      )}
    </Stack>
  );
}
