import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '@/api/client';
import type { CustomerOrderDetail, CustomerOrderPage } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const readable = (value: string) => value.toLowerCase().replaceAll('_', ' ');

export default function OrdersScreen() {
  const auth = useAuth();
  const [orders, setOrders] = useState<CustomerOrderDetail[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setOrders((await apiGet<CustomerOrderPage>('/api/v1/customer/orders?offset=0&limit=50', auth.accessToken)).items); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Your orders could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);

  useEffect(() => { void load(); }, [load]);

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Back</Text></Pressable><Text style={styles.kicker}>CUSTOMER ACCOUNT</Text><Text style={styles.title}>Your orders</Text>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading orders…</Text></View> : !auth.accessToken ? <View style={styles.card}><Text style={styles.cardTitle}>Sign in to see your orders</Text><Text style={styles.body}>Orders are private to your customer account.</Text><Pressable onPress={() => router.push('/login')} style={styles.button}><Text style={styles.buttonText}>Sign in</Text></Pressable></View> : error ? <View style={styles.card}><Text style={styles.cardTitle}>Orders unavailable</Text><Text style={styles.body}>{error}</Text><Pressable onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View> : orders.length === 0 ? <View style={styles.card}><Text style={styles.cardTitle}>No orders yet</Text><Text style={styles.body}>Your orders from Nagpur shops will show up here.</Text><Pressable onPress={() => router.replace('/')} style={styles.button}><Text style={styles.buttonText}>Explore shops</Text></Pressable></View> : orders.map(({ order }) => <Pressable key={order.id} onPress={() => router.push({ pathname: '/order/[id]', params: { id: order.id } })} style={styles.order}><View style={styles.row}><Text style={styles.shop}>{order.shopName}</Text><Text style={[styles.status, terminal(order.status) && styles.statusDone]}>{readable(order.status)}</Text></View><Text style={styles.meta}>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })} · {order.fulfillmentMethod === 'DELIVERY' ? 'Delivery' : 'Pickup'}</Text><View style={styles.row}><Text style={styles.meta}>{order.items.length} item{order.items.length === 1 ? '' : 's'} · {order.paymentMethod === 'COD' ? 'Cash' : 'UPI Direct'}</Text><Text style={styles.total}>{money(order.subtotalMinor)}</Text></View><Text style={styles.link}>View order details  ›</Text></Pressable>)}
  </ScrollView></SafeAreaView>;
}

function terminal(status: string) { return ['COMPLETED', 'CANCELLED', 'REJECTED'].includes(status); }
const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 5 }, title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7 }, state: { minHeight: 210, alignItems: 'center', justifyContent: 'center', gap: 12 }, body: { color: colors.muted, fontSize: 13, lineHeight: 19 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 8 }, cardTitle: { color: colors.ink, fontSize: 16, fontWeight: '800' }, button: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, marginTop: 4 }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, order: { padding: 15, gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 }, row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, shop: { color: colors.ink, fontSize: 15, fontWeight: '800', flex: 1 }, status: { textTransform: 'capitalize', color: '#87541D', backgroundColor: '#F8EDDC', borderRadius: 10, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 5, fontSize: 10, fontWeight: '800' }, statusDone: { color: colors.green, backgroundColor: colors.pale }, meta: { color: colors.muted, fontSize: 11 }, total: { color: colors.ink, fontSize: 14, fontWeight: '800' }, link: { color: colors.green, fontSize: 12, fontWeight: '800', marginTop: 2 } });
