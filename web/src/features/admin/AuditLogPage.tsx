import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Divider, Stack, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { AuditEvent } from '../../api/contracts';

const PAGE_SIZE = 50;

export function AuditLogPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');

  const loadPage = useCallback(async (append: boolean, tail?: AuditEvent) => {
    if (append && !tail) return;
    if (append) setLoadingMore(true); else setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (tail) { params.set('beforeCreatedAt', tail.createdAt); params.set('beforeId', tail.id); }
    try {
      const page = await apiRequest<AuditEvent[]>(`/api/v1/admin/audit-logs?${params.toString()}`);
      setEvents((current) => append ? [...current, ...page] : page);
      setHasMore(page.length === PAGE_SIZE);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Audit events could not be loaded.');
    } finally { setLoading(false); setLoadingMore(false); }
  }, [onStepUpRequired]);

  useEffect(() => { void loadPage(false); }, [loadPage]);

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Audit log</Typography><Typography color="text.secondary">Recent platform events are append-only and contain redacted change summaries.</Typography></Box>
      {error && <Alert severity="error">{error}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : events.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent sx={{ py: 5, textAlign: 'center' }}><Typography variant="h6">No audit events</Typography><Typography color="text.secondary">Sensitive platform actions will be recorded here.</Typography></CardContent></Card> : <Stack spacing={1.5}>{events.map((event) => (
        <Card key={event.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', gap: 1 }}><Box><Typography variant="h6" sx={{ fontWeight: 700 }}>{event.actionCode}</Typography><Typography color="text.secondary">{event.objectType} · {event.objectId}</Typography></Box><Typography variant="caption" color="text.secondary">{new Date(event.createdAt).toLocaleString()}</Typography></Stack>
          <Divider sx={{ my: 1.5 }} />
          <Stack spacing={0.5}><Typography variant="body2">Actor {event.actorUserId} · scope {event.actorScope}{event.tenantId ? ` · tenant ${event.tenantId}` : ''}</Typography>{event.correlationId && <Typography variant="caption" color="text.secondary">Trace {event.correlationId}</Typography>}<Box component="pre" sx={{ m: 0, mt: 1, p: 1.5, bgcolor: 'action.hover', borderRadius: 2, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', fontSize: '0.8rem' }}>{event.changeSummary}</Box></Stack>
        </CardContent></Card>
      ))}</Stack>}
      {!loading && hasMore && <Button onClick={() => void loadPage(true, events.at(-1))} disabled={loadingMore}>{loadingMore ? <CircularProgress size={20} /> : 'Load older events'}</Button>}
    </Stack>
  );
}
