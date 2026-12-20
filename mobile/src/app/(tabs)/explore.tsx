import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet } from '@/api/client';
import type { ProductSearchResult, ShopSearchResult } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';

interface Page<T> { items: T[]; total: number; }
const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function ExploreScreen() {
  const [query, setQuery] = useState('');
  const [shops, setShops] = useState<ShopSearchResult[]>([]);
  const [products, setProducts] = useState<ProductSearchResult[]>([]);
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');

  async function search() {
    const term = query.trim();
    if (term.length < 2) return;
    setState('loading');
    try {
      const encoded = encodeURIComponent(term);
      const [shopPage, productPage] = await Promise.all([
        apiGet<Page<ShopSearchResult>>(`/api/v1/marketplace/shops/search?q=${encoded}&city=Nagpur&limit=20`),
        apiGet<Page<ProductSearchResult>>(`/api/v1/marketplace/products/search?q=${encoded}&city=Nagpur&limit=20`),
      ]);
      setShops(shopPage.items);
      setProducts(productPage.items);
      setState('ready');
    } catch { setState('error'); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <Text style={styles.kicker}>DISCOVER LOCAL</Text>
    <Text style={styles.title}>Explore Nagpur</Text>
    <Text style={styles.body}>Find a neighbourhood shop or search for a product.</Text>
    <View style={styles.searchRow}><TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="Try groceries or bakery" placeholderTextColor="#87938B" returnKeyType="search" onSubmitEditing={() => void search()} maxLength={100} /><Pressable accessibilityRole="button" disabled={query.trim().length < 2 || state === 'loading'} onPress={() => void search()} style={styles.searchButton}>{state === 'loading' ? <ActivityIndicator color={colors.white} /> : <Text style={styles.searchButtonText}>Search</Text>}</Pressable></View>
    {state === 'idle' && <View style={styles.suggestion}><Text style={styles.cardTitle}>Search shops and products</Text><Text style={styles.cardBody}>Results are limited to the Nagpur marketplace.</Text></View>}
    {state === 'error' && <View style={styles.suggestion}><Text style={styles.cardTitle}>Search isn’t available right now</Text><Text style={styles.cardBody}>Check your connection and try again.</Text><Pressable onPress={() => void search()}><Text style={styles.link}>Try again</Text></Pressable></View>}
    {state === 'ready' && shops.length === 0 && products.length === 0 && <View style={styles.suggestion}><Text style={styles.cardTitle}>No results found</Text><Text style={styles.cardBody}>Try a different shop or product name.</Text></View>}
    {state === 'ready' && shops.length > 0 && <View style={styles.section}><Text style={styles.sectionTitle}>Shops</Text>{shops.map((shop) => <Pressable key={shop.storeId} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: shop.slug } })} style={styles.result}><View style={styles.resultIcon}><Text style={styles.resultInitial}>{shop.name.slice(0, 1).toUpperCase()}</Text></View><View style={styles.resultInfo}><Text style={styles.resultName}>{shop.name}</Text><Text style={styles.resultMeta}>{shop.locality} · {shop.city}</Text></View><Text style={styles.arrow}>›</Text></Pressable>)}</View>}
    {state === 'ready' && products.length > 0 && <View style={styles.section}><Text style={styles.sectionTitle}>Products</Text>{products.map((product) => <Pressable key={product.productId} onPress={() => router.push({ pathname: '/shop/[slug]', params: { slug: product.shopSlug } })} style={styles.result}><View style={styles.productIcon}><Text style={styles.productInitial}>P</Text></View><View style={styles.resultInfo}><Text style={styles.resultName}>{product.productName}</Text><Text style={styles.resultMeta}>{product.categoryName} · {product.shopName}</Text></View><Text style={styles.price}>{money(product.priceMinor)}</Text></Pressable>)}</View>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 10 }, kicker: { color: colors.green, letterSpacing: 1, fontSize: 11, fontWeight: '800', marginTop: 18 }, title: { color: colors.ink, fontSize: 30, fontWeight: '800', letterSpacing: -0.8 }, body: { color: colors.muted, fontSize: 14, lineHeight: 21 }, searchRow: { flexDirection: 'row', gap: 8, marginTop: 10 }, input: { flex: 1, minHeight: 50, backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 13, paddingHorizontal: 13, color: colors.ink, fontSize: 14 }, searchButton: { minWidth: 78, alignItems: 'center', justifyContent: 'center', borderRadius: 13, backgroundColor: colors.green, paddingHorizontal: 13 }, searchButtonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, suggestion: { backgroundColor: colors.white, borderRadius: 17, borderColor: colors.line, borderWidth: 1, padding: spacing.lg, gap: 6, marginTop: 8 }, cardTitle: { color: colors.ink, fontWeight: '700', fontSize: 15 }, cardBody: { color: colors.muted, fontSize: 13, lineHeight: 19 }, link: { color: colors.green, fontWeight: '700', marginTop: 5 }, section: { gap: 9, marginTop: 18 }, sectionTitle: { color: colors.ink, fontSize: 18, fontWeight: '800', marginBottom: 2 }, result: { flexDirection: 'row', alignItems: 'center', gap: 11, backgroundColor: colors.white, padding: 12, borderRadius: 15, borderColor: colors.line, borderWidth: 1 }, resultIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale, borderRadius: 13 }, resultInitial: { color: colors.green, fontSize: 18, fontWeight: '800' }, productIcon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: '#F7EDDE', borderRadius: 13 }, productInitial: { color: '#9A5B1D', fontSize: 17, fontWeight: '800' }, resultInfo: { flex: 1, gap: 4 }, resultName: { color: colors.ink, fontSize: 14, fontWeight: '700' }, resultMeta: { color: colors.muted, fontSize: 11 }, arrow: { color: colors.muted, fontSize: 24 }, price: { color: colors.green, fontSize: 13, fontWeight: '800' } });
