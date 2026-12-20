import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiMutate } from '@/api/client';
import type { CustomerNotification, CustomerNotificationPage } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

export default function NotificationsScreen() {
  const auth = useAuth();
  const [items, setItems] = useState<CustomerNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState<string | null>(null);
  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setItems((await apiGet<CustomerNotificationPage>('/api/v1/customer/notifications?offset=0&limit=50', auth.accessToken)).items); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Notifications could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);
  useEffect(() => { void load(); }, [load]);

  const markRead = async (item: CustomerNotification) => {
    if (!auth.accessToken || item.readAt || marking) return;
    setMarking(item.id);
    try {
      await apiMutate<void>(`/api/v1/customer/notifications/${encodeURIComponent(item.id)}/read`, 'POST', undefined, auth.accessToken);
      setItems((current) => current.map((notification) => notification.id === item.id ? { ...notification, readAt: new Date().toISOString() } : notification));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not mark this notification as read.'); }
    finally { setMarking(null); }
  };

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Back</Text></Pressable>
    <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text><Text style={styles.title}>Notifications</Text>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading notifications…</Text></View> : !auth.accessToken ? <View style={styles.card}><Text style={styles.heading}>Sign in to view notifications</Text><Pressable style={styles.button} onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign in</Text></Pressable></View> : error && items.length === 0 ? <View style={styles.card}><Text style={styles.heading}>Notifications unavailable</Text><Text style={styles.body}>{error}</Text><Pressable style={styles.button} onPress={() => void load()}><Text style={styles.buttonText}>Try again</Text></Pressable></View> : items.length === 0 ? <View style={styles.card}><Text style={styles.heading}>You’re all caught up</Text><Text style={styles.body}>Order updates and account notices will appear here.</Text></View> : <>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {items.map((item) => <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`${item.title}. ${item.message}${item.readAt ? '' : '. Unread'}`} onPress={() => void markRead(item)} style={[styles.item, !item.readAt && styles.unread]}>
        <View style={styles.row}><Text style={styles.heading}>{item.title}</Text>{!item.readAt ? <View style={styles.dot} /> : null}</View>
        <Text style={styles.body}>{item.message}</Text>
        <Text style={styles.date}>{new Date(item.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
        {!item.readAt ? <Text style={styles.action}>{marking === item.id ? 'Marking as read…' : 'Tap to mark as read'}</Text> : null}
      </Pressable>)}
      <Pressable style={styles.refresh} onPress={() => void load()}><Text style={styles.action}>Refresh notifications</Text></Pressable>
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 5 }, title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7 }, state: { minHeight: 210, alignItems: 'center', justifyContent: 'center', gap: 12 }, body: { color: colors.muted, fontSize: 13, lineHeight: 19 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 8 }, heading: { color: colors.ink, fontSize: 15, fontWeight: '800', flex: 1 }, button: { minHeight: 46, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, marginTop: 4 }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, item: { padding: 15, gap: 8, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.line, borderRadius: 16 }, unread: { borderColor: colors.green, backgroundColor: '#F8FCF8' }, row: { flexDirection: 'row', alignItems: 'center', gap: 9 }, dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.green }, date: { color: colors.muted, fontSize: 10 }, action: { color: colors.green, fontSize: 11, fontWeight: '800' }, refresh: { alignItems: 'center', padding: 12 }, error: { color: '#A43131', backgroundColor: '#FCEBEB', padding: 10, borderRadius: 10 } });
