import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, Typography } from '@mui/material';
import { apiRequest } from '../../api/client';
import type { SellerNotification, SellerNotificationPage } from '../../api/contracts';

export function NotificationsPage({ tenantId }: { tenantId: string }) {
  const [items, setItems] = useState<SellerNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true); setError('');
    try {
      const result = await apiRequest<SellerNotificationPage>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/notifications?offset=0&limit=50`);
      setItems(result.items);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Notifications could not be loaded.'); }
    finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { void load(); }, [load]);

  async function markRead(item: SellerNotification) {
    if (item.readAt || marking) return;
    setMarking(item.id); setError('');
    try {
      await apiRequest<void>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/notifications/${encodeURIComponent(item.id)}/read`, { method: 'POST' });
      setItems((current) => current.map((entry) => entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not mark the notification as read.'); }
    finally { setMarking(null); }
  }

  return <Box>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3, justifyContent: 'space-between', alignItems: { xs: 'stretch', sm: 'center' } }}>
      <Box><Typography variant="h4" sx={{ fontWeight: 800 }}>Notifications</Typography><Typography color="text.secondary">Order and subscription updates for this shop.</Typography></Box>
      <Button variant="outlined" onClick={() => void load()} disabled={loading}>Refresh</Button>
    </Stack>
    {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => void load()}>Retry</Button>}>{error}</Alert>}
    {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 180 }}><CircularProgress /></Box> : items.length === 0 ? <Card variant="outlined"><CardContent><Typography sx={{ fontWeight: 700 }}>No notifications yet</Typography><Typography color="text.secondary">Shop updates will appear here.</Typography></CardContent></Card> : <Stack spacing={1.5}>
      {items.map((item) => <Card key={item.id} variant="outlined" sx={{ borderColor: item.readAt ? 'divider' : 'primary.light', bgcolor: item.readAt ? 'background.paper' : 'action.hover' }}>
        <CardContent><Stack direction="row" spacing={2} sx={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <Box sx={{ minWidth: 0 }}><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Typography sx={{ fontWeight: 750 }}>{item.title}</Typography>{!item.readAt && <Chip label="New" size="small" color="primary" />}</Stack>
            <Typography sx={{ mt: 1 }}>{item.message}</Typography><Typography variant="caption" color="text.secondary">{new Date(item.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Typography></Box>
          {!item.readAt && <Button size="small" disabled={marking !== null} onClick={() => void markRead(item)}>{marking === item.id ? 'Saving…' : 'Mark read'}</Button>}
        </Stack></CardContent>
      </Card>)}
    </Stack>}
  </Box>;
}
