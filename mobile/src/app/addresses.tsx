import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiMutate, apiPost } from '@/api/client';
import type { CustomerAddress, CustomerAddressInput } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

type Draft = Omit<CustomerAddressInput, 'latitude' | 'longitude'>;
const EMPTY: Draft = { label: 'Home', recipientName: '', recipientPhone: '', addressLine1: '', addressLine2: '', landmark: '', locality: '', city: 'Nagpur', state: 'Maharashtra', postalCode: '', defaultAddress: false };

export default function AddressesScreen() {
  const auth = useAuth();
  const [items, setItems] = useState<CustomerAddress[]>([]);
  const [editing, setEditing] = useState<CustomerAddress | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setItems(await apiGet<CustomerAddress[]>('/api/v1/customer/addresses', auth.accessToken)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Addresses could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);

  useEffect(() => { void load(); }, [load]);

  function update<K extends keyof Draft>(key: K, value: Draft[K]) { setDraft((current) => ({ ...current, [key]: value })); }
  function editAddress(item?: CustomerAddress) {
    setIsEditing(true);
    setEditing(item ?? null);
    setDraft(item ? { label: item.label, recipientName: item.recipientName, recipientPhone: item.recipientPhone ?? '', addressLine1: item.addressLine1, addressLine2: item.addressLine2 ?? '', landmark: item.landmark ?? '', locality: item.locality, city: item.city, state: item.state, postalCode: item.postalCode, defaultAddress: item.defaultAddress } : { ...EMPTY, defaultAddress: items.length === 0 });
    setError('');
  }

  async function save() {
    if (!auth.accessToken) return;
    setBusy(true); setError('');
    const phone = draft.recipientPhone?.trim() ?? '';
    const normalizedPhone = phone ? (phone.startsWith('+') ? phone : phone.startsWith('91') && phone.length === 12 ? `+${phone}` : `+91${phone.replace(/^0/, '')}`) : null;
    const payload: CustomerAddressInput = { ...draft, recipientPhone: normalizedPhone, addressLine2: draft.addressLine2?.trim() || null, landmark: draft.landmark?.trim() || null, latitude: null, longitude: null };
    try {
      if (editing) await apiMutate<CustomerAddress>(`/api/v1/customer/addresses/${editing.id}`, 'PUT', payload, auth.accessToken);
      else await apiPost<CustomerAddress>('/api/v1/customer/addresses', payload, auth.accessToken);
      setEditing(null);
      setIsEditing(false);
      await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Address could not be saved.'); }
    finally { setBusy(false); }
  }

  function remove(item: CustomerAddress) {
    Alert.alert('Remove address?', `Remove ${item.label} at ${item.addressLine1}?`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { void (async () => {
        if (!auth.accessToken) return;
        setBusy(true); setError('');
        try { await apiMutate<void>(`/api/v1/customer/addresses/${item.id}`, 'DELETE', undefined, auth.accessToken); await load(); }
        catch (reason) { setError(reason instanceof Error ? reason.message : 'Address could not be removed.'); }
        finally { setBusy(false); }
      })(); } },
    ]);
  }

  const field = (key: keyof Draft, label: string, options: { keyboardType?: 'default' | 'phone-pad' | 'number-pad'; required?: boolean; maxLength?: number } = {}) => <View key={key} style={styles.field}><Text style={styles.fieldLabel}>{label}</Text><TextInput style={styles.input} value={String(draft[key] ?? '')} onChangeText={(value) => update(key, value as Draft[typeof key])} placeholder={label} placeholderTextColor="#89948D" keyboardType={options.keyboardType} maxLength={options.maxLength} autoCapitalize="words" /></View>;

  return <SafeAreaView style={styles.safe}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
    <Pressable onPress={() => isEditing ? (setEditing(null), setIsEditing(false)) : router.back()}><Text style={styles.back}>‹  {isEditing ? 'Back to addresses' : 'Back'}</Text></Pressable>
    <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text><Text style={styles.title}>{isEditing ? editing ? 'Edit address' : 'Add address' : 'Delivery addresses'}</Text>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    {!auth.accessToken ? <View style={styles.card}><Text style={styles.body}>Sign in to manage your delivery addresses.</Text><Pressable onPress={() => router.push('/login')} style={styles.primary}><Text style={styles.primaryText}>Sign in</Text></Pressable></View>
      : loading ? <View style={styles.loading}><Text style={styles.body}>Loading addresses…</Text></View>
      : isEditing ? <View style={styles.form}>
        <View style={styles.chipRow}>{['Home', 'Work', 'Other'].map((label) => <Pressable key={label} onPress={() => update('label', label)} style={[styles.chip, draft.label === label && styles.chipSelected]}><Text style={[styles.chipText, draft.label === label && styles.chipTextSelected]}>{label}</Text></Pressable>)}</View>
        {field('recipientName', 'Recipient name')}{field('recipientPhone', 'Mobile number (optional)', { keyboardType: 'phone-pad', maxLength: 16 })}{field('addressLine1', 'House / street address')}{field('addressLine2', 'Apartment / area (optional)')}{field('landmark', 'Landmark (optional)')}{field('locality', 'Locality')}{field('city', 'City')}{field('state', 'State')}{field('postalCode', 'PIN code', { keyboardType: 'number-pad', maxLength: 6 })}
        <Pressable onPress={() => update('defaultAddress', !draft.defaultAddress)} style={styles.defaultRow}><View style={[styles.checkbox, draft.defaultAddress && styles.checkboxSelected]}>{draft.defaultAddress ? <Text style={styles.tick}>✓</Text> : null}</View><Text style={styles.defaultText}>Set as default address</Text></Pressable>
        <Pressable disabled={busy || draft.recipientName.trim().length < 2 || draft.addressLine1.trim().length < 3 || draft.locality.trim().length < 2 || !/^\d{6}$/.test(draft.postalCode)} onPress={() => void save()} style={[styles.primary, (busy || draft.recipientName.trim().length < 2 || draft.addressLine1.trim().length < 3 || draft.locality.trim().length < 2 || !/^\d{6}$/.test(draft.postalCode)) && styles.disabled]}><Text style={styles.primaryText}>{busy ? 'Saving…' : editing ? 'Save address' : 'Add address'}</Text></Pressable>
      </View> : <>
        {items.length === 0 ? <View style={styles.card}><Text style={styles.cardTitle}>No saved addresses</Text><Text style={styles.body}>Add an address for shop-managed delivery.</Text></View> : items.map((item) => <View key={item.id} style={styles.card}><View style={styles.addressHeader}><View style={styles.addressHeading}><Text style={styles.cardTitle}>{item.label}</Text>{item.defaultAddress && <Text style={styles.defaultBadge}>DEFAULT</Text>}</View><View style={styles.actions}><Pressable onPress={() => editAddress(item)}><Text style={styles.link}>Edit</Text></Pressable><Pressable disabled={busy} onPress={() => remove(item)}><Text style={styles.remove}>Remove</Text></Pressable></View></View><Text style={styles.addressText}>{item.recipientName}{item.recipientPhone ? ` · ${item.recipientPhone}` : ''}</Text><Text style={styles.addressText}>{[item.addressLine1, item.addressLine2, item.landmark, item.locality, item.city, item.state, item.postalCode].filter(Boolean).join(', ')}</Text></View>)}
        <Pressable onPress={() => editAddress()} style={styles.primary}><Text style={styles.primaryText}>+ Add new address</Text></Pressable>
      </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 6 }, title: { color: colors.ink, fontSize: 28, fontWeight: '800', letterSpacing: -0.7 }, loading: { minHeight: 180, alignItems: 'center', justifyContent: 'center' }, body: { color: colors.muted, fontSize: 13, lineHeight: 19 }, card: { backgroundColor: colors.white, padding: 15, borderRadius: 15, borderColor: colors.line, borderWidth: 1, gap: 7 }, cardTitle: { color: colors.ink, fontSize: 15, fontWeight: '800' }, addressHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }, addressHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 }, defaultBadge: { color: colors.green, backgroundColor: colors.pale, paddingHorizontal: 7, paddingVertical: 3, fontSize: 9, fontWeight: '800', borderRadius: 7 }, actions: { flexDirection: 'row', gap: 12 }, link: { color: colors.green, fontSize: 12, fontWeight: '800' }, remove: { color: '#A43131', fontSize: 12, fontWeight: '700' }, addressText: { color: colors.muted, fontSize: 12, lineHeight: 17 }, primary: { minHeight: 48, backgroundColor: colors.green, borderRadius: 13, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 14, marginTop: 3 }, primaryText: { color: colors.white, fontWeight: '800', fontSize: 14 }, form: { gap: 12 }, chipRow: { flexDirection: 'row', gap: 8 }, chip: { borderColor: colors.line, borderWidth: 1, backgroundColor: colors.white, borderRadius: 20, paddingHorizontal: 15, paddingVertical: 8 }, chipSelected: { backgroundColor: colors.pale, borderColor: colors.green }, chipText: { color: colors.muted, fontSize: 12, fontWeight: '700' }, chipTextSelected: { color: colors.green }, field: { gap: 5 }, fieldLabel: { color: colors.ink, fontSize: 12, fontWeight: '700' }, input: { minHeight: 45, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.white, color: colors.ink, borderRadius: 12, paddingHorizontal: 12, fontSize: 14 }, defaultRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 5 }, checkbox: { width: 20, height: 20, borderColor: colors.muted, borderWidth: 1.5, borderRadius: 5 }, checkboxSelected: { backgroundColor: colors.green, borderColor: colors.green, alignItems: 'center', justifyContent: 'center' }, tick: { color: colors.white, fontSize: 13, fontWeight: '800' }, defaultText: { color: colors.ink, fontSize: 13 }, disabled: { opacity: 0.45 }, error: { color: '#A43131', backgroundColor: '#FCEBEB', borderRadius: 10, padding: 10, fontSize: 12 } });
