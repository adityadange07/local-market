import { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiPost } from '@/api/client';
import type { CustomerOrderDetail, CustomerReview } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

const money = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const readable = (value: string) => value.toLowerCase().replaceAll('_', ' ');

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const auth = useAuth();
  const [detail, setDetail] = useState<CustomerOrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [review, setReview] = useState<CustomerReview | null>(null);
  const [rating, setRating] = useState(5);
  const [reviewBody, setReviewBody] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);
  const [reviewError, setReviewError] = useState('');
  const load = useCallback(async () => {
    if (!auth.accessToken || !id) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const result = await apiGet<CustomerOrderDetail>(`/api/v1/customer/orders/${encodeURIComponent(id)}`, auth.accessToken);
      setDetail(result);
      if (result.order.status === 'COMPLETED') {
        try { setReview(await apiGet<CustomerReview>(`/api/v1/customer/orders/${encodeURIComponent(id)}/reviews`, auth.accessToken)); }
        catch { setReview(null); }
      }
    }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Order details could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken, id]);

  async function submitReview() {
    if (!auth.accessToken || !id || reviewBusy) return;
    setReviewBusy(true); setReviewError('');
    try { setReview(await apiPost<CustomerReview>(`/api/v1/customer/orders/${encodeURIComponent(id)}/reviews`, { rating, body: reviewBody.trim() || null }, auth.accessToken)); }
    catch (reason) { setReviewError(reason instanceof Error ? reason.message : 'Your review could not be submitted.'); }
    finally { setReviewBusy(false); }
  }
  useEffect(() => { void load(); }, [load]);

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Your orders</Text></Pressable>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading order…</Text></View> : error ? <View style={styles.card}><Text style={styles.heading}>Order unavailable</Text><Text style={styles.body}>{error}</Text><Pressable onPress={() => void load()} style={styles.button}><Text style={styles.buttonText}>Try again</Text></Pressable></View> : detail ? <>
      <Text style={styles.kicker}>ORDER DETAILS</Text><Text style={styles.title}>{detail.order.shopName}</Text><Text style={styles.orderId}>#{detail.order.id.slice(0, 8).toUpperCase()}</Text>
      <View style={styles.statusCard}><Text style={styles.statusLabel}>CURRENT STATUS</Text><Text style={styles.status}>{readable(detail.order.status)}</Text><Text style={styles.body}>{detail.order.fulfillmentMethod === 'DELIVERY' ? 'Shop-managed delivery' : 'Pickup from the shop'} · {detail.order.paymentMethod === 'COD' ? 'Cash on delivery' : 'UPI Direct'}</Text></View>
      <View style={styles.section}><Text style={styles.heading}>Items</Text>{detail.order.items.map((item, index) => <View key={`${item.variantId}-${index}`} style={styles.line}><View style={styles.lineInfo}><Text style={styles.itemName}>{item.productName}</Text><Text style={styles.body}>{item.variantName} × {item.quantity}</Text></View><Text style={styles.amount}>{money(item.lineTotalMinor)}</Text></View>)}<View style={styles.summary}><Text style={styles.heading}>Subtotal</Text><Text style={styles.total}>{money(detail.order.subtotalMinor)}</Text></View></View>
      {detail.order.deliveryAddress ? <View style={styles.section}><Text style={styles.heading}>Delivery address</Text><Text style={styles.body}>{detail.order.deliveryAddress}</Text></View> : null}
      {detail.order.paymentMethod === 'UPI_DIRECT' && detail.order.sellerUpiVpa ? <View style={styles.payment}><Text style={styles.paymentHeading}>Pay the shop directly</Text><Text style={styles.body}>{detail.order.sellerPayeeName || detail.order.shopName} · {detail.order.sellerUpiVpa}</Text></View> : null}
      {detail.order.status === 'COMPLETED' ? <View style={styles.section}><Text style={styles.heading}>Your review</Text>{review ? <><Text style={styles.stars}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Text><Text style={styles.body}>{review.body || 'Thanks for rating this shop.'}</Text><Text style={styles.eventDate}>Review submitted</Text></> : <><Text style={styles.body}>How was your experience with this shop?</Text><View style={styles.rating}>{[1, 2, 3, 4, 5].map((value) => <Pressable key={value} accessibilityRole="button" accessibilityLabel={`${value} stars`} onPress={() => setRating(value)}><Text style={styles.star}>{value <= rating ? '★' : '☆'}</Text></Pressable>)}</View><TextInput value={reviewBody} onChangeText={setReviewBody} placeholder="Add a comment (optional)" placeholderTextColor={colors.muted} maxLength={1000} multiline style={styles.reviewInput} /><Text style={styles.eventDate}>{reviewBody.length}/1000 characters</Text>{reviewError ? <Text style={styles.reviewError}>{reviewError}</Text> : null}<Pressable disabled={reviewBusy} onPress={() => void submitReview()} style={[styles.button, reviewBusy && styles.disabled]}><Text style={styles.buttonText}>{reviewBusy ? 'Submitting…' : 'Submit review'}</Text></Pressable></>}</View> : null}
      <View style={styles.section}><Text style={styles.heading}>Status updates</Text>{detail.history.map((event, index) => <View key={`${event.createdAt}-${index}`} style={styles.timeline}><View style={styles.dot} /><View style={styles.eventInfo}><Text style={styles.eventStatus}>{readable(event.status)}</Text>{event.note ? <Text style={styles.body}>{event.note}</Text> : null}<Text style={styles.eventDate}>{new Date(event.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Text></View></View>)}</View>
    </> : null}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, state: { minHeight: 220, alignItems: 'center', justifyContent: 'center', gap: 12 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 4 }, title: { color: colors.ink, fontSize: 26, fontWeight: '800', letterSpacing: -0.6 }, orderId: { color: colors.muted, fontSize: 12, marginTop: -8 }, statusCard: { backgroundColor: colors.pale, borderRadius: 16, padding: 15, gap: 7, marginTop: 6 }, statusLabel: { color: colors.green, fontSize: 10, letterSpacing: 0.8, fontWeight: '800' }, status: { color: colors.ink, fontSize: 18, fontWeight: '800', textTransform: 'capitalize' }, body: { color: colors.muted, fontSize: 12, lineHeight: 18 }, section: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1, borderRadius: 16, padding: 15, gap: 12 }, heading: { color: colors.ink, fontSize: 15, fontWeight: '800' }, line: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }, lineInfo: { flex: 1, gap: 3 }, itemName: { color: colors.ink, fontSize: 13, fontWeight: '700' }, amount: { color: colors.ink, fontSize: 12, fontWeight: '700' }, summary: { borderTopColor: colors.line, borderTopWidth: 1, paddingTop: 12, flexDirection: 'row', justifyContent: 'space-between' }, total: { color: colors.ink, fontSize: 16, fontWeight: '800' }, payment: { backgroundColor: colors.white, borderRadius: 15, borderColor: colors.line, borderWidth: 1, padding: 15, gap: 5 }, paymentHeading: { color: colors.green, fontSize: 14, fontWeight: '800' }, timeline: { flexDirection: 'row', gap: 10 }, dot: { width: 10, height: 10, marginTop: 4, borderRadius: 5, backgroundColor: colors.green }, eventInfo: { flex: 1, gap: 3 }, eventStatus: { color: colors.ink, fontSize: 13, fontWeight: '700', textTransform: 'capitalize' }, eventDate: { color: colors.muted, fontSize: 10 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderColor: colors.line, borderWidth: 1, gap: 8 }, button: { minHeight: 45, backgroundColor: colors.green, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }, disabled: { opacity: 0.5 }, buttonText: { color: colors.white, fontWeight: '800' }, rating: { flexDirection: 'row', gap: 8 }, star: { color: '#D58A20', fontSize: 30 }, stars: { color: '#D58A20', fontSize: 23, letterSpacing: 2 }, reviewInput: { minHeight: 86, textAlignVertical: 'top', borderWidth: 1, borderColor: colors.line, borderRadius: 12, padding: 12, color: colors.ink, fontSize: 13 }, reviewError: { color: '#A43131', fontSize: 12 } });
