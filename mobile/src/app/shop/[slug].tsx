import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '@/api/client';
import type { PublicProduct, Storefront } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';

interface ProductList { items: PublicProduct[]; }
const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function StorefrontScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const [store, setStore] = useState<Storefront | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    if (!slug) return;
    setState('loading');
    try {
      const [details, catalogue] = await Promise.all([
        apiGet<Storefront>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}`),
        apiGet<ProductList>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products?limit=100`),
      ]);
      setStore(details);
      setProducts(catalogue.items);
      setState('ready');
    } catch { setState('error'); }
  }, [slug]);

  useEffect(() => { void load(); }, [load]);

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()} accessibilityRole="button"><Text style={styles.back}>‹  Back to shops</Text></Pressable>
    {state === 'loading' && <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading storefront…</Text></View>}
    {state === 'error' && <View style={styles.state}><Text style={styles.title}>Shop unavailable</Text><Text style={styles.body}>This shop may no longer be published. Try again in a moment.</Text><Pressable onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View>}
    {state === 'ready' && store && <>
      <View style={styles.hero}><View style={styles.logo}><Text style={styles.logoText}>{store.displayName.slice(0, 1).toUpperCase()}</Text></View><Text style={styles.name}>{store.displayName}</Text><Text style={styles.description}>{store.description || 'A local Nagpur shop, right around the corner.'}</Text><Text style={styles.address}>{[store.address?.locality, store.address?.city].filter(Boolean).join(' · ') || 'Nagpur'}</Text></View>
      <View style={styles.fulfillment}>{store.fulfillment?.deliveryEnabled && <Text style={styles.tag}>Delivery</Text>}{store.fulfillment?.pickupEnabled && <Text style={styles.tag}>Pickup</Text>}{store.fulfillment?.minimumOrderMinor ? <Text style={styles.minimum}>Minimum {money(store.fulfillment.minimumOrderMinor)}</Text> : null}</View>
      <View style={styles.section}><Text style={styles.sectionTitle}>Shop catalogue</Text>{products.length === 0 ? <View style={styles.empty}><Text style={styles.body}>This shop hasn’t added products yet.</Text></View> : products.map((product) => <View key={product.id} style={styles.product}><View style={styles.productIcon}><Text style={styles.productLetter}>{product.name.slice(0, 1).toUpperCase()}</Text></View><View style={styles.productInfo}><Text style={styles.productName}>{product.name}</Text><Text numberOfLines={2} style={styles.productDescription}>{product.description || product.categoryName}</Text></View><Text style={styles.price}>{money(product.priceMinor)}</Text></View>)}</View>
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 14 }, back: { color: colors.green, fontWeight: '700', fontSize: 14, paddingVertical: 8 }, hero: { backgroundColor: colors.green, borderRadius: 22, padding: spacing.lg, alignItems: 'flex-start', marginTop: 5 }, logo: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#D9EBDD', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }, logoText: { color: colors.green, fontSize: 25, fontWeight: '800' }, name: { color: colors.white, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 }, description: { color: '#E4F1E8', fontSize: 14, lineHeight: 21, marginTop: 7 }, address: { color: '#C5E7D2', fontSize: 12, marginTop: 10, fontWeight: '700' }, fulfillment: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, tag: { color: colors.green, backgroundColor: colors.pale, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, fontSize: 11, fontWeight: '800' }, minimum: { color: colors.muted, fontSize: 12, marginLeft: 'auto' }, section: { gap: 10, marginTop: 6 }, sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '800', marginBottom: 2 }, product: { flexDirection: 'row', alignItems: 'center', gap: 11, padding: 12, borderRadius: 16, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line }, productIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale, borderRadius: 13 }, productLetter: { color: colors.green, fontSize: 18, fontWeight: '800' }, productInfo: { flex: 1, gap: 4 }, productName: { color: colors.ink, fontSize: 14, fontWeight: '700' }, productDescription: { color: colors.muted, fontSize: 11 }, price: { color: colors.green, fontWeight: '800', fontSize: 13 }, empty: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderColor: colors.line, borderWidth: 1 }, state: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12 }, title: { color: colors.ink, fontSize: 22, fontWeight: '800', textAlign: 'center' }, body: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }, button: { marginTop: 8, borderRadius: 12, backgroundColor: colors.green, paddingHorizontal: 18, paddingVertical: 12 }, buttonText: { color: colors.white, fontWeight: '800' } });
