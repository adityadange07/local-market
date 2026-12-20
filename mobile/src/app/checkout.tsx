import { useCallback, useRef, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiPost } from '@/api/client';
import type { CustomerAddress, CustomerCart, CustomerOrder, Storefront } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

type Fulfillment = 'DELIVERY' | 'PICKUP';
type Payment = 'UPI_DIRECT' | 'COD';
const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function CheckoutScreen() {
  const auth = useAuth();
  const key = useRef({ fingerprint: '', value: '' });
  const [cart, setCart] = useState<CustomerCart | null>(null);
  const [store, setStore] = useState<Storefront | null>(null);
  const [addresses, setAddresses] = useState<CustomerAddress[]>([]);
  const [fulfillment, setFulfillment] = useState<Fulfillment>('PICKUP');
  const [payment, setPayment] = useState<Payment>('COD');
  const [addressId, setAddressId] = useState('');
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const currentCart = await apiGet<CustomerCart>('/api/v1/customer/cart', auth.accessToken);
      setCart(currentCart);
      const [customerAddresses, storefront] = await Promise.all([
        apiGet<CustomerAddress[]>('/api/v1/customer/addresses', auth.accessToken),
        currentCart.shopSlug ? apiGet<Storefront>(`/api/v1/marketplace/shops/${encodeURIComponent(currentCart.shopSlug)}`) : Promise.resolve(null),
      ]);
      setAddresses(customerAddresses);
      setStore(storefront);
      const defaultAddress = customerAddresses.find((item) => item.defaultAddress) ?? customerAddresses[0];
      if (defaultAddress) setAddressId(defaultAddress.id);
      if (storefront?.fulfillment?.deliveryEnabled) setFulfillment('DELIVERY');
      else setFulfillment('PICKUP');
      if (!storefront?.fulfillment?.pickupEnabled && storefront?.fulfillment?.deliveryEnabled) setFulfillment('DELIVERY');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Checkout details could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);

  useFocusEffect(useCallback(() => { void load(); }, [load]));

  async function placeOrder() {
    if (!auth.accessToken || !cart?.items.length) return;
    setError(''); setBusy(true);
    const fingerprint = `${cart.id}|${fulfillment}|${addressId}|${payment}`;
    if (key.current.fingerprint !== fingerprint) {
      key.current = { fingerprint, value: `mobile-${Date.now()}-${Math.random().toString(36).slice(2, 14)}` };
    }
    try {
      const created = await apiPost<CustomerOrder>('/api/v1/customer/checkout', {
        fulfillmentMethod: fulfillment,
        addressId: fulfillment === 'DELIVERY' ? addressId : null,
        paymentMethod: payment,
      }, auth.accessToken, { 'Idempotency-Key': key.current.value });
      setOrder(created);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your order could not be placed.'); }
    finally { setBusy(false); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Back to cart</Text></Pressable>
    {order ? <View style={styles.confirmation}><View style={styles.check}><Text style={styles.checkText}>✓</Text></View><Text style={styles.title}>Order placed</Text><Text style={styles.body}>Your order with {order.shopName} is {order.status.toLowerCase().replaceAll('_', ' ')}.</Text><View style={styles.orderCard}><Text style={styles.orderLabel}>ORDER</Text><Text style={styles.orderId}>{order.id.slice(0, 8).toUpperCase()}</Text><Text style={styles.orderDetail}>{order.fulfillmentMethod === 'DELIVERY' ? 'Delivery' : 'Pickup'} · {order.paymentMethod === 'COD' ? 'Cash on delivery' : 'UPI Direct'}</Text><Text style={styles.orderAmount}>{money(order.subtotalMinor)}</Text>{order.paymentMethod === 'UPI_DIRECT' && order.sellerUpiVpa ? <Text style={styles.upi}>Pay {order.sellerPayeeName || 'the shop'} directly at {order.sellerUpiVpa}</Text> : null}</View><Pressable onPress={() => router.replace({ pathname: '/order/[id]', params: { id: order.id } })} style={styles.primary}><Text style={styles.primaryText}>Track this order</Text></Pressable><Pressable onPress={() => router.replace('/')} style={styles.link}><Text style={styles.link}>Back to shops</Text></Pressable></View>
      : !auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Preparing checkout…</Text></View>
      : !auth.accessToken ? <View style={styles.card}><Text style={styles.sectionTitle}>Sign in to checkout</Text><Text style={styles.body}>Your order will be linked to your customer account.</Text><Pressable onPress={() => router.push('/login')} style={styles.primary}><Text style={styles.primaryText}>Sign in</Text></Pressable></View>
      : error && !cart ? <View style={styles.card}><Text style={styles.sectionTitle}>Checkout unavailable</Text><Text style={styles.body}>{error}</Text><Pressable onPress={() => void load()} style={styles.primary}><Text style={styles.primaryText}>Try again</Text></Pressable></View>
      : !cart?.items.length ? <View style={styles.card}><Text style={styles.sectionTitle}>Your cart is empty</Text><Pressable onPress={() => router.replace('/')} style={styles.primary}><Text style={styles.primaryText}>Explore shops</Text></Pressable></View>
      : <>
        <Text style={styles.kicker}>ONE SHOP PER ORDER</Text><Text style={styles.title}>Checkout</Text><Text style={styles.shopName}>{cart.shopName}</Text>
        <Text style={styles.label}>How would you like your order?</Text>
        <View style={styles.choiceRow}>{store?.fulfillment?.pickupEnabled && <Pressable onPress={() => setFulfillment('PICKUP')} style={[styles.choice, fulfillment === 'PICKUP' && styles.choiceSelected]}><Text style={styles.choiceTitle}>Pickup</Text><Text style={styles.choiceHint}>Collect from shop</Text></Pressable>}{store?.fulfillment?.deliveryEnabled && <Pressable onPress={() => setFulfillment('DELIVERY')} style={[styles.choice, fulfillment === 'DELIVERY' && styles.choiceSelected]}><Text style={styles.choiceTitle}>Delivery</Text><Text style={styles.choiceHint}>Delivered by shop</Text></Pressable>}</View>
        {fulfillment === 'DELIVERY' && <View style={styles.section}><Text style={styles.label}>Delivery address</Text>{addresses.length === 0 && <View style={styles.card}><Text style={styles.body}>Add a delivery address before placing this order.</Text></View>}{addresses.map((address) => <Pressable key={address.id} onPress={() => setAddressId(address.id)} style={[styles.address, address.id === addressId && styles.choiceSelected]}><View style={[styles.radio, address.id === addressId && styles.radioOn]} /><View style={styles.addressInfo}><Text style={styles.addressTitle}>{address.label} · {address.recipientName}</Text><Text style={styles.addressText}>{address.addressLine1}, {address.locality}, {address.city} {address.postalCode}</Text></View></Pressable>)}<Pressable onPress={() => router.push('/addresses')}><Text style={styles.link}>+ Add or manage addresses</Text></Pressable></View>}
        <Text style={styles.label}>Payment method</Text><View style={styles.choiceRow}><Pressable onPress={() => setPayment('UPI_DIRECT')} style={[styles.choice, payment === 'UPI_DIRECT' && styles.choiceSelected]}><Text style={styles.choiceTitle}>UPI Direct</Text><Text style={styles.choiceHint}>Pay the shop</Text></Pressable><Pressable onPress={() => setPayment('COD')} style={[styles.choice, payment === 'COD' && styles.choiceSelected]}><Text style={styles.choiceTitle}>Cash on delivery</Text><Text style={styles.choiceHint}>Pay when you receive it</Text></Pressable></View>
        <View style={styles.summary}><Text style={styles.summaryLabel}>Order subtotal</Text><Text style={styles.summaryValue}>{money(cart.subtotalMinor)}</Text></View><Text style={styles.notice}>The shop will confirm your order and arrange delivery or pickup directly.</Text>
        {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
        <Pressable disabled={busy || (fulfillment === 'DELIVERY' && !addressId)} onPress={() => void placeOrder()} style={[styles.primary, (busy || (fulfillment === 'DELIVERY' && !addressId)) && styles.disabled]}>{busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Place order</Text>}</Pressable>
      </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 13 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 5 }, title: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 }, shopName: { color: colors.muted, fontSize: 14, fontWeight: '700', marginTop: -7 }, label: { color: colors.ink, fontSize: 14, fontWeight: '800', marginTop: 8 }, choiceRow: { flexDirection: 'row', gap: 9 }, choice: { flex: 1, backgroundColor: colors.white, borderRadius: 14, borderWidth: 1, borderColor: colors.line, padding: 13, gap: 6 }, choiceSelected: { borderColor: colors.green, backgroundColor: '#EFF6F0' }, choiceTitle: { color: colors.ink, fontSize: 13, fontWeight: '800' }, choiceHint: { color: colors.muted, fontSize: 11 }, section: { gap: 8 }, address: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 13, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.white }, radio: { width: 18, height: 18, borderRadius: 10, borderWidth: 1.5, borderColor: colors.muted }, radioOn: { borderColor: colors.green, backgroundColor: colors.green }, addressInfo: { flex: 1, gap: 4 }, addressTitle: { color: colors.ink, fontSize: 12, fontWeight: '700' }, addressText: { color: colors.muted, fontSize: 11, lineHeight: 16 }, link: { color: colors.green, fontWeight: '800', paddingTop: 7 }, summary: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 8, paddingTop: 14, flexDirection: 'row', justifyContent: 'space-between' }, summaryLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' }, summaryValue: { color: colors.ink, fontSize: 18, fontWeight: '800' }, notice: { color: colors.muted, fontSize: 12, lineHeight: 18 }, primary: { minHeight: 50, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, marginTop: 4 }, primaryText: { color: colors.white, fontWeight: '800', fontSize: 14 }, disabled: { opacity: 0.45 }, state: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 12 }, body: { color: colors.muted, fontSize: 13, lineHeight: 19 }, card: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: spacing.lg, gap: 8 }, sectionTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, error: { color: '#A43131', backgroundColor: '#FCEBEB', padding: 12, borderRadius: 12, fontSize: 12 }, confirmation: { flex: 1, justifyContent: 'center', gap: 13, paddingTop: 24 }, check: { width: 58, height: 58, borderRadius: 20, backgroundColor: colors.pale, alignItems: 'center', justifyContent: 'center' }, checkText: { color: colors.green, fontSize: 30, fontWeight: '800' }, orderCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: spacing.lg, gap: 8, marginTop: 8 }, orderLabel: { color: colors.muted, fontSize: 10, fontWeight: '800', letterSpacing: 0.8 }, orderId: { color: colors.ink, fontSize: 20, fontWeight: '800' }, orderDetail: { color: colors.muted, fontSize: 12 }, orderAmount: { color: colors.green, fontSize: 20, fontWeight: '800', marginTop: 4 }, upi: { color: colors.ink, backgroundColor: colors.pale, borderRadius: 10, padding: 11, fontSize: 12, lineHeight: 18, marginTop: 5 } });
