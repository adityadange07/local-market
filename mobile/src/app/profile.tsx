import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiMutate } from '@/api/client';
import type { CustomerProfile, CustomerProfileInput } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

export default function ProfileScreen() {
  const auth = useAuth();
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try {
      const result = await apiGet<CustomerProfile>('/api/v1/customer/profile', auth.accessToken);
      setProfile(result); setName(result.displayName); setEmail(result.email ?? '');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your profile could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);
  useEffect(() => { void load(); }, [load]);

  async function save() {
    if (!auth.accessToken || saving) return;
    if (!name.trim()) { setError('Enter your name.'); return; }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const updated = await apiMutate<CustomerProfile>('/api/v1/customer/profile', 'PUT', { displayName: name.trim(), email: email.trim() || null } satisfies CustomerProfileInput, auth.accessToken);
      setProfile(updated); setName(updated.displayName); setEmail(updated.email ?? ''); setNotice('Profile saved.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your profile could not be saved.'); }
    finally { setSaving(false); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Account</Text></Pressable>
    <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text><Text style={styles.title}>Your profile</Text>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading profile…</Text></View> : !auth.accessToken ? <View style={styles.card}><Text style={styles.heading}>Sign in to edit your profile</Text><Pressable style={styles.button} onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign in</Text></Pressable></View> : <View style={styles.card}>
      <Text style={styles.label}>Mobile number</Text><TextInput value={profile?.phoneE164 ?? ''} editable={false} style={[styles.input, styles.readOnly]} />
      <Text style={styles.label}>Your name</Text><TextInput value={name} onChangeText={setName} placeholder="Enter your name" placeholderTextColor={colors.muted} maxLength={120} style={styles.input} />
      <Text style={styles.label}>Email (optional)</Text><TextInput value={email} onChangeText={setEmail} placeholder="name@example.com" placeholderTextColor={colors.muted} keyboardType="email-address" autoCapitalize="none" maxLength={254} style={styles.input} />
      <Text style={styles.body}>Your verified mobile number is used to sign in and cannot be changed here.</Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}{notice ? <Text style={styles.notice}>{notice}</Text> : null}
      <Pressable disabled={saving} style={[styles.button, saving && styles.disabled]} onPress={() => void save()}><Text style={styles.buttonText}>{saving ? 'Saving…' : 'Save profile'}</Text></Pressable>
    </View>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 5 }, title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7 }, state: { minHeight: 210, alignItems: 'center', justifyContent: 'center', gap: 12 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 9 }, heading: { color: colors.ink, fontSize: 16, fontWeight: '800' }, label: { color: colors.ink, fontSize: 12, fontWeight: '800', marginTop: 5 }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.canvas, fontSize: 14 }, readOnly: { color: colors.muted }, body: { color: colors.muted, fontSize: 12, lineHeight: 18 }, button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, marginTop: 7 }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, disabled: { opacity: 0.5 }, error: { color: '#A43131', backgroundColor: '#FCEBEB', padding: 10, borderRadius: 10, fontSize: 12 }, notice: { color: colors.green, backgroundColor: colors.pale, padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '700' } });
