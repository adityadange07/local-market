import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE, apiGet, apiPost } from '@/api/client';
import type { CustomerCart, PublicProduct, PublicVariant, ShopReviewPage, Storefront } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

interface ProductList { items: PublicProduct[]; }
const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function StorefrontScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const auth = useAuth();
  const [store, setStore] = useState<Storefront | null>(null);
  const [products, setProducts] = useState<PublicProduct[]>([]);
  const [reviews, setReviews] = useState<ShopReviewPage | null>(null);
  const [variants, setVariants] = useState<Record<string, PublicVariant[]>>({});
  const [expandedProduct, setExpandedProduct] = useState('');
  const [cartMessage, setCartMessage] = useState('');
  const [busyProduct, setBusyProduct] = useState('');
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

  useEffect(() => {
    if (!slug) return;
    void apiGet<ShopReviewPage>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/reviews?offset=0&limit=20`)
      .then(setReviews).catch(() => setReviews(null));
  }, [slug]);

  async function showVariants(product: PublicProduct) {
    if (!auth.accessToken) { router.push('/login'); return; }
    setCartMessage('');
    if (variants[product.slug]) { setExpandedProduct(expandedProduct === product.slug ? '' : product.slug); return; }
    setBusyProduct(product.slug);
    try {
      const list = await apiGet<PublicVariant[]>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products/${encodeURIComponent(product.slug)}/variants`);
      setVariants((current) => ({ ...current, [product.slug]: list }));
      setExpandedProduct(product.slug);
    } catch { setCartMessage('Product options could not be loaded. Try again.'); }
    finally { setBusyProduct(''); }
  }

  async function addVariant(product: PublicProduct, variant: PublicVariant) {
    if (!auth.accessToken) { router.push('/login'); return; }
    setBusyProduct(product.slug);
    try {
      await apiPost<CustomerCart>('/api/v1/customer/cart/items', { shopSlug: slug, variantId: variant.id, quantity: 1 }, auth.accessToken);
      setCartMessage(`${product.name} added to your cart.`);
      setExpandedProduct('');
    } catch (reason) { setCartMessage(reason instanceof Error ? reason.message : 'Could not add this item.'); }
    finally { setBusyProduct(''); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()} accessibilityRole="button"><Text style={styles.back}>‹  Back to shops</Text></Pressable>
    {state === 'loading' && <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading storefront…</Text></View>}
    {state === 'error' && <View style={styles.state}><Text style={styles.title}>Shop unavailable</Text><Text style={styles.body}>This shop may no longer be published. Try again in a moment.</Text><Pressable onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View>}
    {state === 'ready' && store && <>
      <View style={styles.hero}><View style={styles.logo}><Text style={styles.logoText}>{store.displayName.slice(0, 1).toUpperCase()}</Text></View><Text style={styles.name}>{store.displayName}</Text><Text style={styles.description}>{store.description || 'A local Nagpur shop, right around the corner.'}</Text><Text style={styles.address}>{[store.address?.locality, store.address?.city].filter(Boolean).join(' · ') || 'Nagpur'}</Text></View>
      <View style={styles.fulfillment}>{store.fulfillment?.deliveryEnabled && <Text style={styles.tag}>Delivery</Text>}{store.fulfillment?.pickupEnabled && <Text style={styles.tag}>Pickup</Text>}{store.fulfillment?.minimumOrderMinor ? <Text style={styles.minimum}>Minimum {money(store.fulfillment.minimumOrderMinor)}</Text> : null}</View>
      {reviews && <View style={styles.section}><Text style={styles.sectionTitle}>Customer reviews</Text><Text style={styles.reviewSummary}>{reviews.totalReviews ? `★ ${reviews.averageRating.toFixed(1)} · ${reviews.totalReviews} review${reviews.totalReviews === 1 ? '' : 's'}` : 'No reviews yet'}</Text>{reviews.items.map((review) => <View key={review.id} style={styles.review}><Text style={styles.reviewStars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text><Text style={styles.reviewDate}>{new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Text>{review.body ? <Text style={styles.body}>{review.body}</Text> : null}</View>)}</View>}
      {cartMessage ? <Text style={styles.cartMessage}>{cartMessage}</Text> : null}
      <View style={styles.section}><Text style={styles.sectionTitle}>Shop catalogue</Text>{products.length === 0 ? <View style={styles.empty}><Text style={styles.body}>This shop hasn’t added products yet.</Text></View> : products.map((product) => <View key={product.id} style={styles.productWrap}><View style={styles.product}>{product.primaryImageId ? <Image accessibilityLabel={`${product.name} product photo`} source={{ uri: `${API_BASE}/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products/${encodeURIComponent(product.slug)}/images/${encodeURIComponent(product.primaryImageId)}` }} resizeMode="cover" style={styles.productIcon} /> : <View style={styles.productIcon}><Text style={styles.productLetter}>{product.name.slice(0, 1).toUpperCase()}</Text></View>}<View style={styles.productInfo}><Text style={styles.productName}>{product.name}</Text><Text numberOfLines={2} style={styles.productDescription}>{product.description || product.categoryName}</Text></View><Text style={styles.price}>{money(product.priceMinor)}</Text></View><Pressable disabled={busyProduct === product.slug} onPress={() => void showVariants(product)} style={styles.addButton}>{busyProduct === product.slug ? <ActivityIndicator size="small" color={colors.green} /> : <Text style={styles.addText}>{expandedProduct === product.slug ? 'Hide options' : 'Choose option · Add'}</Text>}</Pressable>{expandedProduct === product.slug && <View style={styles.variantList}>{(variants[product.slug] ?? []).length === 0 ? <Text style={styles.productDescription}>No options are currently available.</Text> : variants[product.slug].map((variant) => <Pressable key={variant.id} disabled={busyProduct === product.slug} onPress={() => void addVariant(product, variant)} style={styles.variant}><Text style={styles.variantName}>{variant.name}</Text><Text style={styles.variantPrice}>{variant.priceMinor === null ? money(product.priceMinor) : money(variant.priceMinor)}  ＋</Text></Pressable>)}</View>}</View>)}</View>
      <Pressable onPress={() => router.push('/cart')} style={styles.cartLink}><Text style={styles.cartLinkText}>View cart</Text></Pressable>
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 14 }, back: { color: colors.green, fontWeight: '700', fontSize: 14, paddingVertical: 8 }, hero: { backgroundColor: colors.green, borderRadius: 22, padding: spacing.lg, alignItems: 'flex-start', marginTop: 5 }, logo: { width: 58, height: 58, borderRadius: 18, backgroundColor: '#D9EBDD', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }, logoText: { color: colors.green, fontSize: 25, fontWeight: '800' }, name: { color: colors.white, fontSize: 27, fontWeight: '800', letterSpacing: -0.5 }, description: { color: '#E4F1E8', fontSize: 14, lineHeight: 21, marginTop: 7 }, address: { color: '#C5E7D2', fontSize: 12, marginTop: 10, fontWeight: '700' }, fulfillment: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }, tag: { color: colors.green, backgroundColor: colors.pale, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 7, fontSize: 11, fontWeight: '800' }, minimum: { color: colors.muted, fontSize: 12, marginLeft: 'auto' }, section: { gap: 10, marginTop: 6, backgroundColor: colors.white, borderRadius: 16, padding: 15, borderColor: colors.line, borderWidth: 1 }, sectionTitle: { color: colors.ink, fontSize: 19, fontWeight: '800', marginBottom: 2 }, reviewSummary: { color: colors.green, fontSize: 13, fontWeight: '800' }, review: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 9, gap: 4 }, reviewStars: { color: '#D58A20', fontSize: 16 }, reviewDate: { color: colors.muted, fontSize: 10 }, productWrap: { backgroundColor: colors.white, borderRadius: 16, borderWidth: 1, borderColor: colors.line, padding: 10 }, product: { flexDirection: 'row', alignItems: 'center', gap: 11 }, productIcon: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale, borderRadius: 13 }, productLetter: { color: colors.green, fontSize: 18, fontWeight: '800' }, productInfo: { flex: 1, gap: 4 }, productName: { color: colors.ink, fontSize: 14, fontWeight: '700' }, productDescription: { color: colors.muted, fontSize: 11 }, price: { color: colors.green, fontWeight: '800', fontSize: 13 }, addButton: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 8, marginLeft: 56 }, addText: { color: colors.green, fontSize: 12, fontWeight: '800' }, variantList: { borderTopColor: colors.line, borderTopWidth: 1, marginTop: 5, paddingTop: 6 }, variant: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 10 }, variantName: { color: colors.ink, fontSize: 13 }, variantPrice: { color: colors.green, fontSize: 13, fontWeight: '800' }, cartMessage: { color: colors.green, backgroundColor: colors.pale, padding: 12, borderRadius: 12, fontSize: 13 }, cartLink: { alignItems: 'center', padding: 12 }, cartLinkText: { color: colors.green, fontWeight: '800' }, empty: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderColor: colors.line, borderWidth: 1 }, state: { flex: 1, minHeight: 260, alignItems: 'center', justifyContent: 'center', gap: 12 }, title: { color: colors.ink, fontSize: 22, fontWeight: '800', textAlign: 'center' }, body: { color: colors.muted, fontSize: 14, lineHeight: 20, textAlign: 'center' }, button: { marginTop: 8, borderRadius: 12, backgroundColor: colors.green, paddingHorizontal: 18, paddingVertical: 12 }, buttonText: { color: colors.white, fontWeight: '800' } });
