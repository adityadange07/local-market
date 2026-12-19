import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Checkbox, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { apiPost, apiPut, apiRequest } from '../../api/client';
import type { SellerStore, StoreHour, StorePaymentSettings } from '../../api/contracts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const initialHours = (): StoreHour[] => DAYS.map((_, index) => ({ dayOfWeek: index + 1, opensAt: null, closesAt: null, closed: index === 6 }));
type StoreForm = { displayName: string; description: string; slug: string };
type AddressForm = { addressLine1: string; addressLine2: string; landmark: string; locality: string; city: string; state: string; postalCode: string; latitude: string; longitude: string };
type FulfillmentForm = { deliveryEnabled: boolean; pickupEnabled: boolean; deliveryRadiusMeters: string; minimumOrder: string; timezone: string };
const EMPTY_ADDRESS: AddressForm = { addressLine1: '', addressLine2: '', landmark: '', locality: '', city: 'Nagpur', state: 'Maharashtra', postalCode: '', latitude: '', longitude: '' };

export function StoreSettingsPage({ tenantId, shopApproved }: { tenantId: string; shopApproved: boolean }) {
  const [store, setStore] = useState<SellerStore | null>(null);
  const [payment, setPayment] = useState<StorePaymentSettings>({ upiVpa: null, payeeName: null, updatedAt: null });
  const [profile, setProfile] = useState<StoreForm>({ displayName: '', description: '', slug: '' });
  const [address, setAddress] = useState<AddressForm>(EMPTY_ADDRESS);
  const [fulfillment, setFulfillment] = useState<FulfillmentForm>({ deliveryEnabled: false, pickupEnabled: true, deliveryRadiusMeters: '', minimumOrder: '0', timezone: 'Asia/Kolkata' });
  const [hours, setHours] = useState<StoreHour[]>(initialHours);
  const [upiVpa, setUpiVpa] = useState('');
  const [payeeName, setPayeeName] = useState('');
  const [tab, setTab] = useState(0);
  const [publishConfirm, setPublishConfirm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [storeData, paymentData] = await Promise.all([
        apiRequest<SellerStore>(`/api/v1/seller/tenants/${tenantId}/store`),
        apiRequest<StorePaymentSettings>(`/api/v1/seller/tenants/${tenantId}/store/payment-settings`),
      ]);
      setStore(storeData); setProfile({ displayName: storeData.displayName, description: storeData.description ?? '', slug: storeData.slug });
      const a = storeData.address;
      setAddress(a ? { addressLine1: a.addressLine1, addressLine2: a.addressLine2 ?? '', landmark: a.landmark ?? '', locality: a.locality, city: a.city, state: a.state, postalCode: a.postalCode, latitude: String(a.latitude), longitude: String(a.longitude) } : EMPTY_ADDRESS);
      const f = storeData.fulfillment;
      setFulfillment(f ? { deliveryEnabled: f.deliveryEnabled, pickupEnabled: f.pickupEnabled, deliveryRadiusMeters: f.deliveryRadiusMeters == null ? '' : String(f.deliveryRadiusMeters), minimumOrder: (f.minimumOrderMinor / 100).toFixed(2), timezone: f.timezone } : { deliveryEnabled: false, pickupEnabled: true, deliveryRadiusMeters: '', minimumOrder: '0', timezone: 'Asia/Kolkata' });
      const byDay = new Map(storeData.hours.map((hour) => [hour.dayOfWeek, hour]));
      setHours(DAYS.map((_, index) => {
        const hour = byDay.get(index + 1) ?? initialHours()[index];
        return hour ? { ...hour, opensAt: hour.opensAt?.slice(0, 5) ?? null, closesAt: hour.closesAt?.slice(0, 5) ?? null } : initialHours()[index];
      }));
      setPayment(paymentData); setUpiVpa(paymentData.upiVpa ?? ''); setPayeeName(paymentData.payeeName ?? '');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Store settings could not be loaded.'); }
    finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { void load(); }, [load]);

  async function save(event: FormEvent, task: () => Promise<unknown>, message: string) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try { await task(); setNotice(message); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Store settings could not be saved.'); }
    finally { setSaving(false); }
  }

  function saveProfile(event: FormEvent) {
    return save(event, () => apiPut(`/api/v1/seller/tenants/${tenantId}/store`, profile), 'Store profile saved.');
  }

  function saveAddress(event: FormEvent) {
    const lat = Number(address.latitude), lng = Number(address.longitude);
    if (!address.latitude.trim() || !address.longitude.trim() || !Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      event.preventDefault(); setError('Enter valid latitude and longitude coordinates for your shop.'); return;
    }
    return save(event, () => apiPut(`/api/v1/seller/tenants/${tenantId}/store/address`, { ...address, latitude: lat, longitude: lng }), 'Store address saved.');
  }

  function saveFulfillment(event: FormEvent) {
    if (!fulfillment.deliveryEnabled && !fulfillment.pickupEnabled) { event.preventDefault(); setError('Enable delivery, pickup, or both.'); return; }
    return save(event, () => apiPut(`/api/v1/seller/tenants/${tenantId}/store/fulfillment`, {
      deliveryEnabled: fulfillment.deliveryEnabled, pickupEnabled: fulfillment.pickupEnabled,
      deliveryRadiusMeters: fulfillment.deliveryEnabled ? Number(fulfillment.deliveryRadiusMeters) : null,
      minimumOrderMinor: Math.round(Number(fulfillment.minimumOrder) * 100), timezone: fulfillment.timezone.trim(),
    }), 'Fulfillment settings saved.');
  }

  function saveHours(event: FormEvent) {
    const payload = hours.map((hour) => ({ dayOfWeek: hour.dayOfWeek, closed: hour.closed,
      opensAt: hour.closed ? null : hour.opensAt, closesAt: hour.closed ? null : hour.closesAt }));
    if (payload.some((hour) => !hour.closed && (!hour.opensAt || !hour.closesAt || hour.closesAt <= hour.opensAt))) {
      event.preventDefault(); setError('Every open day needs a closing time later than its opening time.'); return;
    }
    return save(event, () => apiPut(`/api/v1/seller/tenants/${tenantId}/store/hours`, { hours: payload }), 'Weekly hours saved.');
  }

  function savePayment(event: FormEvent) {
    return save(event, () => apiPut(`/api/v1/seller/tenants/${tenantId}/store/payment-settings`, { upiVpa: upiVpa.trim(), payeeName: payeeName.trim() }), 'Direct UPI settings saved.');
  }

  async function publish() {
    setSaving(true); setError(''); setNotice('');
    try { await apiPost<SellerStore>(`/api/v1/seller/tenants/${tenantId}/store/publish`, {}); setNotice('Your shop is published and available to customers.'); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Shop could not be published. Complete the required settings first.'); }
    finally { setSaving(false); }
  }

  if (loading) return <Box sx={{ display: 'grid', placeItems: 'center', py: 12 }}><CircularProgress /></Box>;
  if (!store) return <Stack spacing={2}><Alert severity="error">{error || 'Store settings could not be loaded.'}</Alert><Button onClick={() => void load()}>Retry</Button></Stack>;

  const complete = Boolean(store.address && store.fulfillment && store.hours.length === 7 && store.hours.some((hour) => !hour.closed));
  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          justifyContent: "space-between",
          alignItems: { sm: 'center' }
        }}>
        <Box><Typography variant="h4" sx={{
          fontWeight: 780
        }}>Store settings</Typography><Typography
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>Manage your storefront, location, opening hours, and customer fulfillment options.</Typography></Box>
        <Stack direction="row" spacing={1} sx={{
          alignItems: "center"
        }}><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{store.status.replaceAll('_', ' ')}</Typography><Button variant="contained" onClick={() => setPublishConfirm(true)} disabled={saving || store.status === 'PUBLISHED' || !complete || !shopApproved}>Publish shop</Button></Stack>
      </Stack>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
      {store.status !== 'PUBLISHED' && <Alert severity={complete && shopApproved ? 'info' : 'warning'}>{!shopApproved ? 'Your shop must be approved by the Local Shop OS team before publication.' : complete ? 'Settings are complete. You can publish your shop.' : 'Complete your address, fulfillment settings, and seven days of hours before publishing.'}</Alert>}
      <Paper sx={{ borderRadius: 4, overflow: 'hidden' }}>
        <Tabs value={tab} onChange={(_, value: number) => setTab(value)} variant="scrollable" scrollButtons="auto" aria-label="Store settings sections">
          <Tab label="Profile" /><Tab label="Address" /><Tab label="Fulfillment" /><Tab label="Opening hours" /><Tab label="UPI payments" />
        </Tabs>
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
          {tab === 0 && <Box component="form" onSubmit={saveProfile}><Stack spacing={2} sx={{
            maxWidth: 720
          }}>
            <Typography variant="h6" sx={{
              fontWeight: 720
            }}>Public store profile</Typography>
            <TextField required label="Store display name" value={profile.displayName} onChange={(event) => setProfile({ ...profile, displayName: event.target.value })} slotProps={{
              htmlInput: { minLength: 2, maxLength: 160 }
            }} />
            <TextField required label="Store URL slug" helperText={`Shareable path: /shop/${profile.slug || 'your-shop'}`} value={profile.slug} onChange={(event) => setProfile({ ...profile, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} slotProps={{
              htmlInput: { pattern: '[a-z0-9]+(-[a-z0-9]+)*', minLength: 2, maxLength: 80 }
            }} />
            <TextField multiline minRows={4} label="About your shop" value={profile.description} onChange={(event) => setProfile({ ...profile, description: event.target.value })} slotProps={{
              htmlInput: { maxLength: 2000 }
            }} />
            <Button type="submit" variant="contained" disabled={saving}>{saving ? <CircularProgress size={20} /> : 'Save profile'}</Button>
          </Stack></Box>}
          {tab === 1 && <Box component="form" onSubmit={saveAddress}><Stack spacing={2} sx={{
            maxWidth: 720
          }}>
            <Typography variant="h6" sx={{
              fontWeight: 720
            }}>Shop location</Typography><Typography variant="body2" sx={{
            color: "text.secondary"
          }}>The address and coordinates help nearby customers discover your shop and determine delivery distance.</Typography>
            <TextField required label="Address line 1" value={address.addressLine1} onChange={(event) => setAddress({ ...address, addressLine1: event.target.value })} slotProps={{
              htmlInput: { maxLength: 180 }
            }} />
            <TextField label="Address line 2" value={address.addressLine2} onChange={(event) => setAddress({ ...address, addressLine2: event.target.value })} slotProps={{
              htmlInput: { maxLength: 180 }
            }} />
            <TextField label="Landmark" value={address.landmark} onChange={(event) => setAddress({ ...address, landmark: event.target.value })} slotProps={{
              htmlInput: { maxLength: 120 }
            }} />
            <TextField required label="Area / locality" value={address.locality} onChange={(event) => setAddress({ ...address, locality: event.target.value })} slotProps={{
              htmlInput: { maxLength: 120 }
            }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}><TextField required fullWidth label="City" value={address.city} onChange={(event) => setAddress({ ...address, city: event.target.value })} /><TextField required fullWidth label="State" value={address.state} onChange={(event) => setAddress({ ...address, state: event.target.value })} /></Stack>
            <TextField required label="PIN code" value={address.postalCode} onChange={(event) => setAddress({ ...address, postalCode: event.target.value.replace(/\D/g, '').slice(0, 6) })} slotProps={{
              htmlInput: { pattern: '[0-9]{6}', maxLength: 6 }
            }} />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}><TextField required fullWidth type="number" label="Latitude" value={address.latitude} onChange={(event) => setAddress({ ...address, latitude: event.target.value })} slotProps={{
              htmlInput: { min: -90, max: 90, step: 'any' }
            }} /><TextField required fullWidth type="number" label="Longitude" value={address.longitude} onChange={(event) => setAddress({ ...address, longitude: event.target.value })} slotProps={{
              htmlInput: { min: -180, max: 180, step: 'any' }
            }} /></Stack>
            <Button type="submit" variant="contained" disabled={saving}>{saving ? <CircularProgress size={20} /> : 'Save address'}</Button>
          </Stack></Box>}
          {tab === 2 && <Box component="form" onSubmit={saveFulfillment}><Stack spacing={2} sx={{
            maxWidth: 720
          }}>
            <Typography variant="h6" sx={{
              fontWeight: 720
            }}>Delivery and pickup</Typography><FormControlLabel control={<Checkbox checked={fulfillment.deliveryEnabled} onChange={(event) => setFulfillment({ ...fulfillment, deliveryEnabled: event.target.checked })} />} label="I deliver customer orders" /><FormControlLabel control={<Checkbox checked={fulfillment.pickupEnabled} onChange={(event) => setFulfillment({ ...fulfillment, pickupEnabled: event.target.checked })} />} label="Customers can pick up orders" />
            {fulfillment.deliveryEnabled && <TextField required type="number" label="Delivery radius (meters)" value={fulfillment.deliveryRadiusMeters} onChange={(event) => setFulfillment({ ...fulfillment, deliveryRadiusMeters: event.target.value })} helperText="Choose between 100 m and 50 km. You manage delivery directly." slotProps={{
              htmlInput: { min: 100, max: 50000, step: 100 }
            }} />}
            <TextField required type="number" label="Minimum order value (₹)" value={fulfillment.minimumOrder} onChange={(event) => setFulfillment({ ...fulfillment, minimumOrder: event.target.value })} slotProps={{
              htmlInput: { min: 0, step: 0.01 }
            }} />
            <TextField required select label="Timezone" value={fulfillment.timezone} onChange={(event) => setFulfillment({ ...fulfillment, timezone: event.target.value })}><MenuItem value="Asia/Kolkata">India Standard Time (Asia/Kolkata)</MenuItem></TextField>
            <Button type="submit" variant="contained" disabled={saving || (!fulfillment.deliveryEnabled && !fulfillment.pickupEnabled)}>{saving ? <CircularProgress size={20} /> : 'Save fulfillment'}</Button>
          </Stack></Box>}
          {tab === 3 && <Box component="form" onSubmit={saveHours}><Stack spacing={2}>
            <Typography variant="h6" sx={{
              fontWeight: 720
            }}>Weekly opening hours</Typography><Typography variant="body2" sx={{
            color: "text.secondary"
          }}>Use one same-day opening window per day. At least one day must be open to publish.</Typography>
            {hours.map((hour, index) => <Stack
              key={hour.dayOfWeek}
              direction={{ xs: 'column', sm: 'row' }}
              spacing={1.5}
              sx={{
                alignItems: { sm: 'center' },
                py: 0.5
              }}>
              <Typography sx={{ width: { sm: 120 }, fontWeight: 650 }}>{DAYS[index]}</Typography><FormControlLabel control={<Checkbox checked={hour.closed} onChange={(event) => setHours((current) => current.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, closed: event.target.checked, opensAt: event.target.checked ? null : '09:00', closesAt: event.target.checked ? null : '18:00' } : item))} />} label="Closed" />
              {!hour.closed && <><TextField size="small" type="time" label="Opens" value={hour.opensAt ?? ''} onChange={(event) => setHours((current) => current.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, opensAt: event.target.value } : item))} slotProps={{
                inputLabel: { shrink: true }
              }} /><TextField size="small" type="time" label="Closes" value={hour.closesAt ?? ''} onChange={(event) => setHours((current) => current.map((item) => item.dayOfWeek === hour.dayOfWeek ? { ...item, closesAt: event.target.value } : item))} slotProps={{
                inputLabel: { shrink: true }
              }} /></>}
            </Stack>)}
            <Button type="submit" variant="contained" disabled={saving}>{saving ? <CircularProgress size={20} /> : 'Save weekly hours'}</Button>
          </Stack></Box>}
          {tab === 4 && <Box component="form" onSubmit={savePayment}><Stack spacing={2} sx={{
            maxWidth: 720
          }}>
            <Typography variant="h6" sx={{
              fontWeight: 720
            }}>UPI Direct payment details</Typography><Alert severity="info">Customers pay your shop directly. Local Shop OS does not collect customer order payments.</Alert>
            <TextField label="Shop UPI ID (VPA)" placeholder="yourshop@bank" value={upiVpa} onChange={(event) => setUpiVpa(event.target.value)} slotProps={{
              htmlInput: { maxLength: 256 }
            }} />
            <TextField label="Payee name" value={payeeName} onChange={(event) => setPayeeName(event.target.value)} slotProps={{
              htmlInput: { maxLength: 120 }
            }} />
            {payment.updatedAt && <Typography variant="caption" sx={{
              color: "text.secondary"
            }}>Last updated {new Date(payment.updatedAt).toLocaleString('en-IN')}</Typography>}
            <Button type="submit" variant="contained" disabled={saving}>{saving ? <CircularProgress size={20} /> : 'Save UPI details'}</Button>
          </Stack></Box>}
        </Box>
      </Paper>
      <Dialog open={publishConfirm} onClose={() => setPublishConfirm(false)}>
        <DialogTitle>Publish your shop?</DialogTitle><DialogContent><Typography>Your storefront and eligible products will become visible to customers in the marketplace. You can update store details after publishing.</Typography></DialogContent>
        <DialogActions sx={{ p: 2.5 }}><Button onClick={() => setPublishConfirm(false)}>Keep editing</Button><Button variant="contained" onClick={() => { setPublishConfirm(false); void publish(); }}>Publish shop</Button></DialogActions>
      </Dialog>
    </Stack>
  );
}
