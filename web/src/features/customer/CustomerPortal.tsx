import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, AppBar, Box, Button, Card, CardContent, Checkbox, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Paper, Radio, RadioGroup, Select, Stack, TextField, Toolbar, Typography } from '@mui/material';
import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { ApiError, apiPost, apiRequest } from '../../api/client';
import type { CustomerAddress, CustomerCart, CustomerOrderPage, CustomerSupportTicket, OrderView, PublicStorefront } from '../../api/contracts';
import { useAuth } from '../../app/AuthProvider';
import { CustomerLoginPage } from './CustomerLoginPage';

const money = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100);
const ADDRESS_EMPTY = { label: 'Home', recipientName: '', recipientPhone: '', addressLine1: '', addressLine2: '', landmark: '', locality: '', city: 'Nagpur', state: 'Maharashtra', postalCode: '', defaultAddress: false };

export function CustomerRouter() {
  const auth = useAuth();
  const isLogin = window.location.pathname === '/customer/login';
  if (isLogin) return <CustomerLoginPage />;
  if (!auth.authenticated) return <CustomerLoginPage />;
  return <CustomerPortal />;
}

function CustomerPortal() {
  const auth = useAuth();
  const isOrders = window.location.pathname.startsWith('/customer/orders');
  const isSupport = window.location.pathname.startsWith('/customer/support');
  const [cart, setCart] = useState<CustomerCart | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [store, setStore] = useState<PublicStorefront | null>(null);
  const [orders, setOrders] = useState<CustomerOrderPage['items']>([]);
  const [supportTickets, setSupportTickets] = useState<CustomerSupportTicket[]>([]);
  const [supportOrderId, setSupportOrderId] = useState('');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [selectedAddress, setSelectedAddress] = useState('');
  const [fulfillment, setFulfillment] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<'UPI_DIRECT' | 'COD'>('COD');
  const [receipt, setReceipt] = useState<OrderView | null>(null);
  const [addressDialog, setAddressDialog] = useState(false);
  const [addressDraft, setAddressDraft] = useState(ADDRESS_EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wrongAccount, setWrongAccount] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      setWrongAccount(false);
      if (isOrders) {
        const page = await apiRequest<CustomerOrderPage>('/api/v1/customer/orders?offset=0&limit=50'); setOrders(page.items);
      } else if (isSupport) {
        const [ticketList, orderPage] = await Promise.all([
          apiRequest<CustomerSupportTicket[]>('/api/v1/customer/support-tickets?offset=0&limit=50'),
          apiRequest<CustomerOrderPage>('/api/v1/customer/orders?offset=0&limit=50'),
        ]);
        setSupportTickets(ticketList); setOrders(orderPage.items);
      } else {
        const [cartData, addressList] = await Promise.all([
          apiRequest<CustomerCart>('/api/v1/customer/cart'), apiRequest<CustomerAddress[]>('/api/v1/customer/addresses'),
        ]);
        setCart(cartData); setAddresses(addressList);
        const preferred = addressList.find((address) => address.defaultAddress) ?? addressList[0];
        setSelectedAddress((current) => addressList.some((address) => address.id === current) ? current : preferred?.id ?? '');
        if (cartData.shopSlug) {
          const shop = await apiRequest<PublicStorefront>(`/api/v1/marketplace/shops/${encodeURIComponent(cartData.shopSlug)}`);
          setStore(shop);
          setFulfillment(shop.fulfillment?.deliveryEnabled ? 'DELIVERY' : 'PICKUP');
        } else setStore(null);
      }
    } catch (reason) {
      setWrongAccount(reason instanceof ApiError && (reason.status === 401 || reason.status === 403));
      setError(reason instanceof Error ? reason.message : 'Your customer account could not be loaded.');
    }
    finally { setLoading(false); }
  }, [isOrders, isSupport]);

  useEffect(() => { void load(); }, [load]);

  async function updateQuantity(itemId: string, quantity: number) {
    setBusy(true); setError('');
    try { setCart(await apiRequest<CustomerCart>(`/api/v1/customer/cart/items/${itemId}`, { method: 'PUT', body: JSON.stringify({ quantity }) })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Cart quantity could not be updated.'); }
    finally { setBusy(false); }
  }

  async function removeItem(itemId: string) {
    setBusy(true); setError('');
    try { setCart(await apiRequest<CustomerCart>(`/api/v1/customer/cart/items/${itemId}`, { method: 'DELETE' })); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Cart item could not be removed.'); }
    finally { setBusy(false); }
  }

  async function createAddress(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const created = await apiPost<CustomerAddress>('/api/v1/customer/addresses', { ...addressDraft, recipientPhone: addressDraft.recipientPhone.trim(), defaultAddress: addressDraft.defaultAddress || addresses.length === 0 });
      setAddresses((current) => [...current, created]); setSelectedAddress(created.id); setAddressDialog(false); setAddressDraft(ADDRESS_EMPTY);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Address could not be saved.'); }
    finally { setBusy(false); }
  }

  async function checkout() {
    if (!cart?.id) return;
    setBusy(true); setError('');
    const keyName = `localshop.checkout.idempotency.${cart.id}`;
    const idempotencyKey = sessionStorage.getItem(keyName) ?? crypto.randomUUID();
    sessionStorage.setItem(keyName, idempotencyKey);
    try {
      const order = await apiPost<OrderView>('/api/v1/customer/checkout', {
        fulfillmentMethod: fulfillment, addressId: fulfillment === 'DELIVERY' ? selectedAddress : null, paymentMethod,
      }, { 'Idempotency-Key': idempotencyKey });
      sessionStorage.removeItem(keyName); setReceipt(order); await load();
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 409) setError(`${reason.message} Review the cart and retry.`);
      else setError(reason instanceof Error ? reason.message : 'Checkout failed. You can retry safely.');
    } finally { setBusy(false); }
  }

  async function submitSupportTicket(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const ticket = await apiPost<CustomerSupportTicket>('/api/v1/customer/support-tickets', {
        orderId: supportOrderId || null, subject: supportSubject.trim(), message: supportMessage.trim(),
      });
      setSupportTickets((current) => [ticket, ...current]); setSupportSubject(''); setSupportMessage(''); setSupportOrderId('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your support request could not be sent.'); }
    finally { setBusy(false); }
  }

  if (loading) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar position="static" color="inherit" elevation={0} sx={{ borderBottom: '1px solid', borderColor: 'divider' }}><Toolbar sx={{ maxWidth: 1120, width: '100%', mx: 'auto', gap: 1.5 }}>
        <ShoppingBagOutlinedIcon color="primary" /><Typography
        sx={{
          fontWeight: 800,
          flex: 1
        }}>Local Shop OS</Typography><Button href="/">Marketplace</Button><Button href="/customer/cart" variant={!isOrders && !isSupport ? 'contained' : 'text'}>Cart</Button><Button href="/customer/orders" variant={isOrders ? 'contained' : 'text'}>Orders</Button><Button href="/customer/support" variant={isSupport ? 'contained' : 'text'}>Support</Button><Button color="inherit" onClick={() => void auth.signOut()}>Sign out</Button>
      </Toolbar></AppBar>
      <Box
        sx={{
          maxWidth: 1000,
          mx: "auto",
          px: 2,
          py: 4
        }}>
        {error && <Alert severity="error" sx={{ mb: 2 }} action={wrongAccount
          ? <Button color="inherit" size="small" onClick={() => void auth.signOut()}>Sign in as customer</Button>
          : <Button color="inherit" size="small" onClick={() => void load()}>Refresh</Button>}>{error}</Alert>}
        {receipt && <Paper sx={{ p: 3, mb: 3, borderRadius: 4, border: '1px solid', borderColor: 'success.main' }}><Stack spacing={1.5}>
          <Typography variant="h5" sx={{
            fontWeight: 760
          }}>Order placed</Typography><Typography>Order #{receipt.id.slice(0, 8).toUpperCase()} from {receipt.shopName}</Typography><Typography>Status: {receipt.status.replaceAll('_', ' ').toLowerCase()} · {money(receipt.subtotalMinor)}</Typography>
          {receipt.paymentMethod === 'UPI_DIRECT' && <Alert severity="info">Pay the shop directly{receipt.sellerPayeeName ? ` (${receipt.sellerPayeeName})` : ''}{receipt.sellerUpiVpa ? ` at ${receipt.sellerUpiVpa}` : ''}. Local Shop OS does not collect customer order payments.</Alert>}
          <Button href="/customer/orders" variant="outlined" sx={{ alignSelf: 'flex-start' }}>Track this order</Button>
        </Stack></Paper>}
        {isSupport ? <Stack spacing={3}>
          <Box><Typography variant="h4" sx={{ fontWeight: 780 }}>Support</Typography><Typography color="text.secondary">Send a request to the Local Shop OS team. For delivery and product issues, the shop manages your order directly.</Typography></Box>
          <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}><Box component="form" onSubmit={(event) => void submitSupportTicket(event)}><Stack spacing={2}><Typography variant="h6" sx={{ fontWeight: 730 }}>Open a support request</Typography><FormControl fullWidth><InputLabel id="support-order-label">Related order (optional)</InputLabel><Select labelId="support-order-label" label="Related order (optional)" value={supportOrderId} onChange={(event) => setSupportOrderId(event.target.value)}><MenuItem value="">General question</MenuItem>{orders.map((item) => <MenuItem key={item.order.id} value={item.order.id}>Order {item.order.id.slice(0, 8).toUpperCase()} · {item.order.shopName}</MenuItem>)}</Select></FormControl><TextField label="Subject" value={supportSubject} onChange={(event) => setSupportSubject(event.target.value)} required slotProps={{ htmlInput: { maxLength: 150 } }} /><TextField label="How can we help?" value={supportMessage} onChange={(event) => setSupportMessage(event.target.value)} required multiline minRows={4} slotProps={{ htmlInput: { maxLength: 4000 } }} /><Button type="submit" variant="contained" disabled={busy || !supportSubject.trim() || !supportMessage.trim()}>{busy ? <CircularProgress size={20} color="inherit" /> : 'Send request'}</Button></Stack></Box></Paper>
          <Box><Typography variant="h6" sx={{ fontWeight: 730, mb: 1.5 }}>Your requests</Typography>{supportTickets.length === 0 ? <Paper sx={{ p: 3, borderRadius: 3 }}><Typography color="text.secondary">You have not opened a support request.</Typography></Paper> : <Stack spacing={1.5}>{supportTickets.map((ticket) => <Card key={ticket.id} sx={{ borderRadius: 3 }}><CardContent><Stack spacing={1}><Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}><Typography sx={{ fontWeight: 700 }}>{ticket.subject}</Typography><Chip size="small" label={ticket.status.replaceAll('_', ' ').toLowerCase()} /></Stack><Typography variant="body2" color="text.secondary">{ticket.message}</Typography>{ticket.resolutionNote && <Alert severity={ticket.status === 'RESOLVED' || ticket.status === 'CLOSED' ? 'success' : 'info'}>{ticket.resolutionNote}</Alert>}<Typography variant="caption" color="text.secondary">Opened {new Date(ticket.createdAt).toLocaleString()}</Typography></Stack></CardContent></Card>)}</Stack>}</Box>
        </Stack> : isOrders ? <OrderHistory items={orders} /> : <>
          <Typography
            variant="h4"
            sx={{
              fontWeight: 780,
              mb: 2
            }}>Your cart</Typography>
          {!cart?.items.length ? <Paper sx={{ p: 5, textAlign: 'center', borderRadius: 4 }}><Typography variant="h6" sx={{
            fontWeight: 720
          }}>Your cart is empty</Typography><Typography
            sx={{
              color: "text.secondary",
              mt: 0.5,
              mb: 2
            }}>Browse local shops and add products to your cart.</Typography><Button href="/" variant="contained">Explore shops</Button></Paper> : <Stack spacing={2.5}>
            <Typography sx={{
              color: "text.secondary"
            }}>From <b>{cart.shopName}</b> · One shop per order</Typography>
            {cart.items.map((item) => <Card key={item.id} sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{
              alignItems: { sm: 'center' }
            }}>
              <Box sx={{ flex: 1 }}><Typography sx={{
                fontWeight: 720
              }}>{item.productName}</Typography><Typography variant="body2" sx={{
                color: "text.secondary"
              }}>{item.variantName} · {money(item.unitPriceMinor)} each</Typography></Box>
              <Stack direction="row" spacing={1} sx={{
                alignItems: "center"
              }}><IconButton aria-label="Decrease quantity" disabled={busy || item.quantity <= 1} onClick={() => void updateQuantity(item.id, item.quantity - 1)} size="small">−</IconButton><Typography>{item.quantity}</Typography><IconButton aria-label="Increase quantity" disabled={busy || item.quantity >= 100} onClick={() => void updateQuantity(item.id, item.quantity + 1)} size="small">+</IconButton><Typography
                sx={{
                  fontWeight: 700,
                  minWidth: 90,
                  textAlign: 'right'
                }}>{money(item.lineTotalMinor)}</Typography><Button color="error" onClick={() => void removeItem(item.id)} disabled={busy}>Remove</Button></Stack>
            </Stack></CardContent></Card>)}
            <Paper sx={{ p: { xs: 2, sm: 3 }, borderRadius: 4 }}><Stack spacing={2.5}>
              <Typography variant="h6" sx={{
                fontWeight: 750
              }}>Delivery and payment</Typography>
              <FormControl><RadioGroup value={fulfillment} onChange={(event) => setFulfillment(event.target.value as 'DELIVERY' | 'PICKUP')}>
                {store?.fulfillment?.deliveryEnabled && <FormControlLabel value="DELIVERY" control={<Radio />} label={`Shop delivery${store.fulfillment.deliveryRadiusMeters ? ` · up to ${(store.fulfillment.deliveryRadiusMeters / 1000).toFixed(1)} km` : ''}`} />}
                {store?.fulfillment?.pickupEnabled && <FormControlLabel value="PICKUP" control={<Radio />} label="Pick up from shop" />}
              </RadioGroup></FormControl>
              {fulfillment === 'DELIVERY' && <Stack spacing={1}><Stack
                direction="row"
                sx={{
                  justifyContent: "space-between",
                  alignItems: "center"
                }}><Typography sx={{
                fontWeight: 650
              }}>Delivery address</Typography><Button onClick={() => setAddressDialog(true)}>Add address</Button></Stack>
                {addresses.length === 0 ? <Alert severity="warning">Add an address to continue with delivery.</Alert> : <FormControl fullWidth><InputLabel id="delivery-address-label">Choose address</InputLabel><Select labelId="delivery-address-label" label="Choose address" value={selectedAddress} onChange={(event) => setSelectedAddress(event.target.value)}>{addresses.map((address) => <MenuItem key={address.id} value={address.id}>{address.label} · {address.addressLine1}, {address.locality}, {address.city}</MenuItem>)}</Select></FormControl>}
              </Stack>}
              {store?.fulfillment?.minimumOrderMinor != null && cart.subtotalMinor < store.fulfillment.minimumOrderMinor && <Alert severity="warning">This shop requires a minimum order of {money(store.fulfillment.minimumOrderMinor)}.</Alert>}
              <FormControl><Typography
                sx={{
                  fontWeight: 650,
                  mb: 0.5
                }}>Pay the shop directly</Typography><RadioGroup value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value as 'UPI_DIRECT' | 'COD')}>
                <FormControlLabel value="UPI_DIRECT" control={<Radio />} label="UPI Direct to shop (if configured)" /><FormControlLabel value="COD" control={<Radio />} label="Cash on delivery / pickup" />
              </RadioGroup></FormControl>
              <Stack direction="row" sx={{
                justifyContent: "space-between"
              }}><Typography variant="h6" sx={{
                fontWeight: 750
              }}>Subtotal</Typography><Typography variant="h6" sx={{
                fontWeight: 800
              }}>{money(cart.subtotalMinor)}</Typography></Stack>
              <Button variant="contained" size="large" onClick={() => void checkout()} disabled={busy || !store?.fulfillment || (fulfillment === 'DELIVERY' && !selectedAddress) || (store?.fulfillment?.minimumOrderMinor != null && cart.subtotalMinor < store.fulfillment.minimumOrderMinor)}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Place order'}</Button>
              <Typography variant="caption" sx={{
                color: "text.secondary"
              }}>Your order goes to one shop. The shop manages delivery or pickup and receives payment directly.</Typography>
            </Stack></Paper>
          </Stack>}
        </>}
      </Box>

      <Dialog open={addressDialog} onClose={() => setAddressDialog(false)} fullWidth maxWidth="sm"><Box component="form" onSubmit={createAddress}><DialogTitle>Add delivery address</DialogTitle><DialogContent><Stack spacing={1.5} sx={{ pt: 1 }}>
        <TextField required label="Address label" value={addressDraft.label} onChange={(event) => setAddressDraft({ ...addressDraft, label: event.target.value })} slotProps={{
          htmlInput: { maxLength: 50 }
        }} />
        <TextField required label="Recipient name" value={addressDraft.recipientName} onChange={(event) => setAddressDraft({ ...addressDraft, recipientName: event.target.value })} slotProps={{
          htmlInput: { maxLength: 120 }
        }} />
        <TextField label="Contact phone" helperText="Optional, include country code if provided" value={addressDraft.recipientPhone} onChange={(event) => setAddressDraft({ ...addressDraft, recipientPhone: event.target.value })} slotProps={{
          htmlInput: { maxLength: 16 }
        }} />
        <TextField required label="Address line 1" value={addressDraft.addressLine1} onChange={(event) => setAddressDraft({ ...addressDraft, addressLine1: event.target.value })} slotProps={{
          htmlInput: { maxLength: 180 }
        }} />
        <TextField label="Address line 2" value={addressDraft.addressLine2} onChange={(event) => setAddressDraft({ ...addressDraft, addressLine2: event.target.value })} slotProps={{
          htmlInput: { maxLength: 180 }
        }} />
        <TextField label="Landmark" value={addressDraft.landmark} onChange={(event) => setAddressDraft({ ...addressDraft, landmark: event.target.value })} slotProps={{
          htmlInput: { maxLength: 120 }
        }} />
        <TextField required label="Area / locality" value={addressDraft.locality} onChange={(event) => setAddressDraft({ ...addressDraft, locality: event.target.value })} slotProps={{
          htmlInput: { maxLength: 120 }
        }} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}><TextField fullWidth required label="City" value={addressDraft.city} onChange={(event) => setAddressDraft({ ...addressDraft, city: event.target.value })} /><TextField fullWidth required label="State" value={addressDraft.state} onChange={(event) => setAddressDraft({ ...addressDraft, state: event.target.value })} /></Stack>
        <TextField required label="PIN code" value={addressDraft.postalCode} onChange={(event) => setAddressDraft({ ...addressDraft, postalCode: event.target.value.replace(/\D/g, '').slice(0, 6) })} slotProps={{
          htmlInput: { pattern: '[0-9]{6}', maxLength: 6 }
        }} />
        <FormControlLabel control={<Checkbox checked={addressDraft.defaultAddress} onChange={(event) => setAddressDraft({ ...addressDraft, defaultAddress: event.target.checked })} />} label="Save as my default address" />
      </Stack></DialogContent><DialogActions sx={{ p: 3, pt: 1 }}><Button onClick={() => setAddressDialog(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={busy}>{busy ? <CircularProgress size={20} /> : 'Save address'}</Button></DialogActions></Box></Dialog>
    </Box>
  );
}

function OrderHistory({ items }: { items: CustomerOrderPage['items'] }) {
  return (
    <Stack spacing={2}><Box><Typography variant="h4" sx={{
      fontWeight: 780
    }}>Your orders</Typography><Typography sx={{
      color: "text.secondary"
    }}>Track orders from local shops.</Typography></Box>
      {items.length === 0 ? <Paper sx={{ p: 5, textAlign: 'center', borderRadius: 4 }}><Typography sx={{
        fontWeight: 700
      }}>No orders yet</Typography><Button href="/" sx={{ mt: 1 }}>Explore shops</Button></Paper> : items.map(({ order, history }) => <Paper key={order.id} sx={{ p: 2.5, borderRadius: 4 }}><Stack spacing={1.5}>
        <Stack
          direction="row"
          sx={{
            justifyContent: "space-between",
            alignItems: "center"
          }}><Box><Typography sx={{
          fontWeight: 750
        }}>{order.shopName}</Typography><Typography variant="caption" sx={{
          color: "text.secondary"
        }}>Order #{order.id.slice(0, 8).toUpperCase()} · {new Date(order.createdAt).toLocaleString('en-IN')}</Typography></Box><Typography sx={{
          fontWeight: 750
        }}>{order.status.replaceAll('_', ' ')}</Typography></Stack>
        {order.items.map((item, index) => <Stack key={`${item.variantId}-${index}`} direction="row" sx={{
          justifyContent: "space-between"
        }}><Typography variant="body2">{item.productName} · {item.variantName} × {item.quantity}</Typography><Typography variant="body2">{money(item.lineTotalMinor)}</Typography></Stack>)}
        <Typography sx={{
          fontWeight: 750
        }}>Total {money(order.subtotalMinor)} · {order.fulfillmentMethod.toLowerCase()} · {order.paymentMethod === 'COD' ? 'cash' : 'direct UPI'}</Typography>
        {history.length > 0 && <Typography variant="caption" sx={{
          color: "text.secondary"
        }}>Latest update: {history.at(-1)?.status.replaceAll('_', ' ').toLowerCase()}</Typography>}
        {order.paymentMethod === 'UPI_DIRECT' && order.sellerUpiVpa && <Alert severity="info">Pay the shop directly at {order.sellerUpiVpa}{order.sellerPayeeName ? ` · ${order.sellerPayeeName}` : ''}.</Alert>}
      </Stack></Paper>)}
    </Stack>
  );
}
