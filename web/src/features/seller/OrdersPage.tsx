import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Divider, Drawer, FormControl, IconButton, InputLabel, MenuItem, Paper, Select, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { apiPost, apiRequest } from '../../api/client';
import type { OrderDetail, OrderPage, OrderStatus } from '../../api/contracts';

const FILTERS: Array<{ value: 'ALL' | OrderStatus; label: string }> = [
  { value: 'ALL', label: 'All orders' },
  { value: 'PENDING_SELLER_ACCEPTANCE', label: 'Needs review' },
  { value: 'ACCEPTED', label: 'Accepted' }, { value: 'PREPARING', label: 'Preparing' },
  { value: 'READY', label: 'Ready' }, { value: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { value: 'COMPLETED', label: 'Completed' }, { value: 'REJECTED', label: 'Rejected' },
];

const STATUS_LABEL: Record<OrderStatus, string> = {
  PENDING_SELLER_ACCEPTANCE: 'Needs review', ACCEPTED: 'Accepted', PREPARING: 'Preparing',
  READY: 'Ready', OUT_FOR_DELIVERY: 'Out for delivery', COMPLETED: 'Completed', REJECTED: 'Rejected', CANCELLED: 'Cancelled',
};

function nextStatuses(order: OrderDetail): OrderStatus[] {
  const { status, fulfillmentMethod } = order.order;
  if (status === 'PENDING_SELLER_ACCEPTANCE') return ['ACCEPTED', 'REJECTED'];
  if (status === 'ACCEPTED') return ['PREPARING'];
  if (status === 'PREPARING') return ['READY'];
  if (status === 'READY') return fulfillmentMethod === 'PICKUP' ? ['COMPLETED'] : ['OUT_FOR_DELIVERY'];
  if (status === 'OUT_FOR_DELIVERY') return ['COMPLETED'];
  return [];
}

function money(minor: number, currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 }).format(minor / 100);
}

function statusColor(status: OrderStatus): 'default' | 'success' | 'warning' | 'error' | 'info' {
  if (status === 'COMPLETED') return 'success';
  if (status === 'REJECTED' || status === 'CANCELLED') return 'error';
  if (status === 'PENDING_SELLER_ACCEPTANCE') return 'warning';
  if (status === 'OUT_FOR_DELIVERY' || status === 'READY') return 'info';
  return 'default';
}

export function OrdersPage({ tenantId }: { tenantId: string }) {
  const [filter, setFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [items, setItems] = useState<OrderDetail[]>([]);
  const offsetRef = useRef(0);
  const [hasMore, setHasMore] = useState(false);
  const [selected, setSelected] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async (append = false) => {
    append ? setLoadingMore(true) : setLoading(true);
    setError('');
    const nextOffset = append ? offsetRef.current + 50 : 0;
    const statusQuery = filter === 'ALL' ? '' : `&status=${filter}`;
    try {
      const page = await apiRequest<OrderPage>(`/api/v1/seller/tenants/${tenantId}/orders?offset=${nextOffset}&limit=50${statusQuery}`);
      setItems((current) => append ? [...current, ...page.items] : page.items);
      offsetRef.current = page.offset;
      setHasMore(page.hasMore);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Orders could not be loaded.');
    } finally {
      setLoading(false); setLoadingMore(false);
    }
  }, [filter, tenantId]);

  useEffect(() => { offsetRef.current = 0; void load(false); }, [load]);

  async function transition(targetStatus: OrderStatus) {
    if (!selected) return;
    setError('');
    try {
      const updated = await apiPost<OrderDetail>(`/api/v1/seller/tenants/${tenantId}/orders/${selected.order.id}/transitions`, {
        targetStatus, expectedVersion: selected.version,
      });
      setSelected(updated);
      await load(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Order could not be updated. Refresh and retry.');
    }
  }

  const rows = items;

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          justifyContent: "space-between",
          alignItems: { sm: 'center' }
        }}>
        <Box>
          <Typography variant="h4" sx={{
            fontWeight: 780
          }}>Orders</Typography>
          <Typography
            sx={{
              color: "text.secondary",
              mt: 0.5
            }}>Review incoming orders and update their progress.</Typography>
        </Box>
        <Stack direction="row" spacing={1.5}>
          <FormControl size="small" sx={{ minWidth: 180 }}>
            <InputLabel id="order-filter-label">Status</InputLabel>
            <Select labelId="order-filter-label" label="Status" value={filter} onChange={(e) => setFilter(e.target.value as 'ALL' | OrderStatus)}>
              {FILTERS.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
            </Select>
          </FormControl>
          <IconButton aria-label="Refresh orders" onClick={() => void load(false)}><RefreshRoundedIcon /></IconButton>
        </Stack>
      </Stack>
      {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void load(false)}>Retry</Button>}>{error}</Alert>}
      <TableContainer component={Paper} sx={{ borderRadius: 4 }}>
        <Table>
          <TableHead><TableRow>
            <TableCell>Order</TableCell><TableCell>Placed</TableCell><TableCell>Status</TableCell>
            <TableCell>Fulfilment</TableCell><TableCell>Payment</TableCell><TableCell align="right">Total</TableCell>
          </TableRow></TableHead>
          <TableBody>
            {loading ? <TableRow><TableCell colSpan={6} align="center" sx={{ py: 7 }}><CircularProgress size={28} /></TableCell></TableRow>
              : rows.map((detail) => <TableRow key={detail.order.id} hover sx={{ cursor: 'pointer' }} onClick={() => setSelected(detail)}>
                <TableCell><Typography sx={{
                  fontWeight: 700
                }}>#{detail.order.id.slice(0, 8).toUpperCase()}</Typography><Typography variant="caption" sx={{
                  color: "text.secondary"
                }}>{detail.order.items.length} item{detail.order.items.length === 1 ? '' : 's'}</Typography></TableCell>
                <TableCell>{new Date(detail.order.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</TableCell>
                <TableCell><Chip size="small" color={statusColor(detail.order.status)} label={STATUS_LABEL[detail.order.status]} /></TableCell>
                <TableCell>{detail.order.fulfillmentMethod === 'PICKUP' ? 'Pickup' : 'Delivery'}</TableCell>
                <TableCell>{detail.order.paymentMethod === 'COD' ? 'Cash on delivery' : 'Direct UPI'}</TableCell>
                <TableCell align="right" sx={{ fontWeight: 700 }}>{money(detail.order.subtotalMinor)}</TableCell>
              </TableRow>)}
            {!loading && rows.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 7 }}>
              <Typography sx={{
                fontWeight: 700
              }}>No orders here yet</Typography><Typography variant="body2" sx={{
              color: "text.secondary"
            }}>New customer orders will appear in this queue.</Typography>
            </TableCell></TableRow>}
          </TableBody>
        </Table>
        {hasMore && <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><Button onClick={() => void load(true)} disabled={loadingMore}>{loadingMore ? 'Loading…' : 'Load more'}</Button></Box>}
      </TableContainer>

      <Drawer anchor="right" open={selected !== null} onClose={() => setSelected(null)} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 520 }, p: 3 } } }}>
        {selected && <OrderDetails detail={selected} onClose={() => setSelected(null)} onTransition={transition} />}
      </Drawer>
    </Stack>
  );
}

function OrderDetails({ detail, onClose, onTransition }: { detail: OrderDetail; onClose: () => void; onTransition: (target: OrderStatus) => void }) {
  const actions = nextStatuses(detail);
  return (
    <Stack spacing={2.5}>
      <Stack
        direction="row"
        sx={{
          justifyContent: "space-between",
          alignItems: "flex-start"
        }}>
        <Box><Typography variant="overline" sx={{
          color: "primary.main"
        }}>Order details</Typography><Typography variant="h5" sx={{
          fontWeight: 760
        }}>#{detail.order.id.slice(0, 8).toUpperCase()}</Typography></Box>
        <IconButton aria-label="Close order details" onClick={onClose}><CloseRoundedIcon /></IconButton>
      </Stack>
      <Chip sx={{ alignSelf: 'flex-start' }} color={statusColor(detail.order.status)} label={STATUS_LABEL[detail.order.status]} />
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 3 }}>
        <Typography
          sx={{
            fontWeight: 700,
            mb: 1
          }}>Items</Typography>
        {detail.order.items.map((item, index) => <Stack
          key={`${item.variantId}-${index}`}
          direction="row"
          sx={{
            justifyContent: "space-between",
            py: 0.8
          }}>
          <Box><Typography>{item.productName}</Typography><Typography variant="caption" sx={{
            color: "text.secondary"
          }}>{item.variantName} · Qty {item.quantity}</Typography></Box>
          <Typography sx={{
            fontWeight: 650
          }}>{money(item.lineTotalMinor)}</Typography>
        </Stack>)}
        <Divider sx={{ my: 1 }} /><Stack direction="row" sx={{
        justifyContent: "space-between"
      }}><Typography sx={{
        fontWeight: 700
      }}>Total</Typography><Typography sx={{
        fontWeight: 800
      }}>{money(detail.order.subtotalMinor)}</Typography></Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: 2, borderRadius: 3 }}>
        <Typography
          sx={{
            fontWeight: 700,
            mb: 1
          }}>Fulfilment and payment</Typography>
        <Typography variant="body2">{detail.order.fulfillmentMethod === 'PICKUP' ? 'Customer pickup' : detail.order.deliveryAddress ?? 'Delivery address not provided'}</Typography>
        <Typography
          variant="body2"
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>{detail.order.paymentMethod === 'COD' ? 'Cash on delivery' : `Direct UPI · ${detail.order.sellerUpiVpa ?? 'Shop UPI'}`} · {detail.order.paymentStatus.replaceAll('_', ' ').toLowerCase()}</Typography>
      </Paper>
      {detail.history.length > 0 && <Box><Typography
        sx={{
          fontWeight: 700,
          mb: 1
        }}>Updates</Typography><Stack divider={<Divider flexItem />}>
        {detail.history.map((event, index) => <Stack
          key={`${event.createdAt}-${index}`}
          direction="row"
          sx={{
            justifyContent: "space-between",
            py: 1,
            gap: 2
          }}>
          <Box><Typography variant="body2" sx={{
            fontWeight: 650
          }}>{STATUS_LABEL[event.status]}</Typography>{event.note && <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>{event.note}</Typography>}</Box>
          <Typography
            variant="caption"
            sx={{
              color: "text.secondary",
              whiteSpace: "nowrap"
            }}>{new Date(event.createdAt).toLocaleString('en-IN')}</Typography>
        </Stack>)}
      </Stack></Box>}
      {actions.length > 0 && <Stack spacing={1} sx={{ mt: 1 }}>
        {actions.map((target) => <Button key={target} variant="contained" color={target === 'REJECTED' ? 'error' : 'primary'} onClick={() => onTransition(target)}>
          {target === 'ACCEPTED' ? 'Accept order' : target === 'REJECTED' ? 'Reject order' : `Mark ${STATUS_LABEL[target].toLowerCase()}`}
        </Button>)}
      </Stack>}
    </Stack>
  );
}
