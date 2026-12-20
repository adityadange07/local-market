import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '@/api/client';
import type { ShopSearchResult } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';

interface Page<T> { items: T[]; total: number; }

export default function HomeScreen() {
  const [shops, setShops] = useState<ShopSearchResult[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const load = useCallback(async () => {
    setState('loading');
    try {
      const page = await apiGet<Page<ShopSearchResult>>('/api/v1/marketplace/shops/search?q=shop&city=Nagpur&limit=12');
      setShops(page.items);
      setState('ready');
    } catch { setState('error'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  return <SafeAreaView style={styles.safe}>
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}><View><Text style={styles.brand}>Local Shop OS</Text><Text style={styles.location}>Shopping near Nagpur</Text></View><View style={styles.headerActions}><Pressable onPress={() => router.push('/orders')} accessibilityRole="button" style={styles.locationPill}><Text style={styles.locationPillText}>ORDERS</Text></Pressable><Pressable onPress={() => router.push('/cart')} accessibilityRole="button" style={styles.locationPill}><Text style={styles.locationPillText}>CART</Text></Pressable><Pressable onPress={() => router.push('/account')} accessibilityRole="button" style={styles.locationPill}><Text style={styles.locationPillText}>ACCOUNT</Text></Pressable></View></View>
      <View style={styles.hero}><Text style={styles.heroEyebrow}>YOUR NEIGHBOURHOOD, IN ONE PLACE</Text><Text style={styles.heroTitle}>Good shops.{'\n'}Close by.</Text><Text style={styles.heroBody}>Discover local stores, browse what they sell, and order directly from your neighbourhood.</Text></View>
      <View style={styles.sectionHeading}><View><Text style={styles.sectionTitle}>Shops around Nagpur</Text><Text style={styles.sectionSub}>Local sellers, ready when you are</Text></View><Pressable onPress={() => void load()} accessibilityRole="button"><Text style={styles.refresh}>Refresh</Text></Pressable></View>
      {state === 'loading' && <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.stateText}>Finding local shops…</Text></View>}
      {state === 'error' && <View style={styles.stateCard}><Text style={styles.stateTitle}>Couldn’t load shops</Text><Text style={styles.stateText}>Check your connection and try again.</Text><Pressable onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Try again</Text></Pressable></View>}
      {state === 'ready' && shops.length === 0 && <View style={styles.stateCard}><Text style={styles.stateTitle}>Shops are coming soon</Text><Text style={styles.stateText}>We’re bringing Nagpur’s neighbourhood stores online.</Text></View>}
      {state === 'ready' && shops.map((shop) => <Pressable key={shop.storeId} accessibilityRole="button" onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: shop.slug } })} style={styles.shopCard}><View style={styles.shopIcon}><Text style={styles.shopIconText}>{shop.name.trim().slice(0, 1).toUpperCase()}</Text></View><View style={styles.shopInfo}><Text numberOfLines={1} style={styles.shopName}>{shop.name}</Text><Text numberOfLines={1} style={styles.shopArea}>{shop.locality} · {shop.city}</Text><Text style={styles.shopServices}>{[shop.deliveryEnabled && 'Delivery', shop.pickupEnabled && 'Pickup'].filter(Boolean).join(' · ')}</Text></View><Text style={styles.chevron}>›</Text></Pressable>)}
      <Text style={styles.footer}>Shop local. Support Nagpur.</Text>
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.md },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing.sm }, headerActions: { flexDirection: 'row', gap: 7 }, brand: { color: colors.ink, fontSize: 21, fontWeight: '800', letterSpacing: -0.5 }, location: { color: colors.muted, fontSize: 13, marginTop: 3 },
  locationPill: { backgroundColor: colors.pale, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20 }, locationPillText: { color: colors.green, fontWeight: '800', fontSize: 11, letterSpacing: 0.7 },
  hero: { backgroundColor: colors.green, borderRadius: 24, padding: spacing.lg, minHeight: 220, justifyContent: 'flex-end', overflow: 'hidden' }, heroEyebrow: { color: '#C5E7D2', fontWeight: '700', fontSize: 10, letterSpacing: 1.1, marginBottom: 12 }, heroTitle: { color: '#FFFFFF', fontSize: 39, lineHeight: 42, fontWeight: '800', letterSpacing: -1.4 }, heroBody: { color: '#E4F1E8', fontSize: 14, lineHeight: 21, marginTop: 12, maxWidth: 300 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.sm }, sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 }, sectionSub: { color: colors.muted, fontSize: 12, marginTop: 4 }, refresh: { color: colors.green, fontWeight: '700', fontSize: 13, padding: 8 },
  shopCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: 18, padding: 13, gap: 13, borderWidth: 1, borderColor: colors.line }, shopIcon: { width: 52, height: 52, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale }, shopIconText: { color: colors.green, fontWeight: '800', fontSize: 21 }, shopInfo: { flex: 1, gap: 3 }, shopName: { color: colors.ink, fontSize: 15, fontWeight: '700' }, shopArea: { color: colors.muted, fontSize: 12 }, shopServices: { color: colors.green, fontSize: 11, fontWeight: '600', marginTop: 2 }, chevron: { color: colors.muted, fontSize: 26, paddingHorizontal: 4 },
  state: { minHeight: 130, alignItems: 'center', justifyContent: 'center', gap: 10 }, stateCard: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 18, padding: spacing.lg, alignItems: 'center', gap: 8 }, stateTitle: { color: colors.ink, fontSize: 16, fontWeight: '700' }, stateText: { color: colors.muted, fontSize: 13, textAlign: 'center' }, retry: { backgroundColor: colors.green, paddingHorizontal: 17, paddingVertical: 10, borderRadius: 12, marginTop: 5 }, retryText: { color: colors.white, fontWeight: '700', fontSize: 13 }, footer: { color: colors.muted, fontSize: 12, textAlign: 'center', marginTop: 7 },
});
