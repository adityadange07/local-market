import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiMutate } from '@/api/client';
import type { CustomerCart } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function CartScreen() {
  const auth = useAuth();
  const [cart, setCart] = useState<CustomerCart | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyItem, setBusyItem] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setCart(await apiGet<CustomerCart>('/api/v1/customer/cart', auth.accessToken)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Your cart could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function changeQuantity(itemId: string, quantity: number) {
    if (!auth.accessToken) return;
    setBusyItem(itemId); setError('');
    try {
      if (quantity < 1) setCart(await apiMutate<CustomerCart>(`/api/v1/customer/cart/items/${itemId}`, 'DELETE', undefined, auth.accessToken));
      else setCart(await apiMutate<CustomerCart>(`/api/v1/customer/cart/items/${itemId}`, 'PUT', { quantity }, auth.accessToken));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Cart could not be updated.'); }
    finally { setBusyItem(''); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Continue shopping</Text></Pressable>
    <Text style={styles.kicker}>YOUR BASKET</Text><Text style={styles.title}>Shopping cart</Text>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading your cart…</Text></View> : !auth.accessToken ? <View style={styles.card}><Text style={styles.cardTitle}>Sign in to see your cart</Text><Text style={styles.body}>Your cart belongs to your customer account.</Text><Pressable style={styles.button} onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign in</Text></Pressable></View> : error ? <View style={styles.card}><Text style={styles.cardTitle}>Cart unavailable</Text><Text style={styles.body}>{error}</Text><Pressable onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View> : !cart?.items.length ? <View style={styles.card}><Text style={styles.cardTitle}>Your cart is empty</Text><Text style={styles.body}>Browse Nagpur shops and add something you love.</Text><Pressable style={styles.button} onPress={() => router.replace('/')}><Text style={styles.buttonText}>Explore shops</Text></Pressable></View> : <>
      <View style={styles.shopCard}><Text style={styles.shopLabel}>ORDER FROM</Text><Text style={styles.shopName}>{cart.shopName}</Text><Text style={styles.shopNote}>One shop per order</Text></View>
      {cart.items.map((item) => <View key={item.id} style={styles.item}><View style={styles.itemInfo}><Text style={styles.itemName}>{item.productName}</Text><Text style={styles.itemVariant}>{item.variantName} · {money(item.unitPriceMinor)}</Text><Text style={styles.itemTotal}>{money(item.lineTotalMinor)}</Text></View><View style={styles.stepper}><Pressable disabled={busyItem === item.id} onPress={() => void changeQuantity(item.id, item.quantity - 1)} style={styles.step}><Text style={styles.stepText}>−</Text></Pressable><Text style={styles.quantity}>{busyItem === item.id ? '…' : item.quantity}</Text><Pressable disabled={busyItem === item.id} onPress={() => void changeQuantity(item.id, item.quantity + 1)} style={styles.step}><Text style={styles.stepText}>＋</Text></Pressable></View></View>)}
      <View style={styles.summary}><Text style={styles.summaryLabel}>Subtotal</Text><Text style={styles.summaryValue}>{money(cart.subtotalMinor)}</Text></View>
      <Text style={styles.paymentNote}>Pay the shop directly by UPI or cash on delivery at checkout.</Text>
      <Pressable disabled style={[styles.button, styles.comingSoon]}><Text style={styles.buttonText}>Checkout · next step</Text></Pressable>
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 13 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 8 }, title: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 }, state: { minHeight: 200, alignItems: 'center', justifyContent: 'center', gap: 12 }, body: { color: colors.muted, fontSize: 13, lineHeight: 20 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 18, borderColor: colors.line, borderWidth: 1, gap: 8, marginTop: 8 }, cardTitle: { color: colors.ink, fontSize: 17, fontWeight: '800' }, button: { minHeight: 48, backgroundColor: colors.green, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginTop: 8, paddingHorizontal: 16 }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, shopCard: { backgroundColor: colors.pale, borderRadius: 15, padding: 15, marginTop: 4 }, shopLabel: { color: colors.green, fontSize: 10, letterSpacing: 0.8, fontWeight: '800' }, shopName: { color: colors.ink, fontSize: 17, fontWeight: '800', marginTop: 4 }, shopNote: { color: colors.muted, fontSize: 11, marginTop: 3 }, item: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, padding: 14, borderRadius: 16, borderColor: colors.line, borderWidth: 1 }, itemInfo: { flex: 1, gap: 4 }, itemName: { color: colors.ink, fontSize: 14, fontWeight: '700' }, itemVariant: { color: colors.muted, fontSize: 11 }, itemTotal: { color: colors.green, fontSize: 13, fontWeight: '800', marginTop: 2 }, stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 }, step: { width: 31, height: 31, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale }, stepText: { color: colors.green, fontSize: 17, fontWeight: '700' }, quantity: { color: colors.ink, fontWeight: '700', minWidth: 16, textAlign: 'center' }, summary: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 14, borderTopColor: colors.line, borderTopWidth: 1, marginTop: 5 }, summaryLabel: { color: colors.ink, fontSize: 15, fontWeight: '700' }, summaryValue: { color: colors.ink, fontSize: 17, fontWeight: '800' }, paymentNote: { color: colors.muted, fontSize: 12, lineHeight: 18 }, comingSoon: { opacity: 0.45 } });
