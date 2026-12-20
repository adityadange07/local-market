import { useCallback, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiGet, apiPost } from '@/api/client';
import type { CustomerSupportTicket } from '@/api/contracts';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

export default function SupportScreen() {
  const auth = useAuth();
  const [tickets, setTickets] = useState<CustomerSupportTicket[]>([]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!auth.accessToken) { setLoading(false); return; }
    setLoading(true); setError('');
    try { setTickets(await apiGet<CustomerSupportTicket[]>('/api/v1/customer/support-tickets?offset=0&limit=50', auth.accessToken)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Your support requests could not be loaded.'); }
    finally { setLoading(false); }
  }, [auth.accessToken]);
  useEffect(() => { void load(); }, [load]);

  async function submit() {
    if (!auth.accessToken || saving) return;
    if (!subject.trim() || !message.trim()) { setError('Add a subject and describe what you need help with.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const created = await apiPost<CustomerSupportTicket>('/api/v1/customer/support-tickets', { orderId: null, subject: subject.trim(), message: message.trim() }, auth.accessToken);
      setTickets((current) => [created, ...current]); setSubject(''); setMessage(''); setNotice('Your request was sent.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Your request could not be sent.'); }
    finally { setSaving(false); }
  }

  return <SafeAreaView style={styles.safe}><ScrollView contentContainerStyle={styles.content}>
    <Pressable onPress={() => router.back()}><Text style={styles.back}>‹  Account</Text></Pressable>
    <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text><Text style={styles.title}>Help and support</Text>
    <Text style={styles.body}>Contact Local Shop OS about your account or the platform. For delivery, product, or pickup issues, contact the shop directly.</Text>
    {!auth.ready || loading ? <View style={styles.state}><ActivityIndicator color={colors.green} /><Text style={styles.body}>Loading your requests…</Text></View> : !auth.accessToken ? <View style={styles.card}><Text style={styles.heading}>Sign in to contact support</Text><Pressable style={styles.button} onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign in</Text></Pressable></View> : <>
      <View style={styles.card}><Text style={styles.heading}>Open a support request</Text>
        <Text style={styles.label}>Subject</Text><TextInput value={subject} onChangeText={setSubject} placeholder="What do you need help with?" placeholderTextColor={colors.muted} maxLength={150} style={styles.input} />
        <Text style={styles.label}>Details</Text><TextInput value={message} onChangeText={setMessage} placeholder="Include the details that will help us respond." placeholderTextColor={colors.muted} maxLength={4000} multiline style={[styles.input, styles.multiline]} />
        <Text style={styles.counter}>{message.length}/4000 characters</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}{notice ? <Text style={styles.notice}>{notice}</Text> : null}
        <Pressable disabled={saving || !subject.trim() || !message.trim()} onPress={() => void submit()} style={[styles.button, (saving || !subject.trim() || !message.trim()) && styles.disabled]}><Text style={styles.buttonText}>{saving ? 'Sending…' : 'Send request'}</Text></Pressable>
      </View>
      <View style={styles.section}><View style={styles.row}><Text style={styles.heading}>Your requests</Text><Pressable onPress={() => void load()}><Text style={styles.refresh}>Refresh</Text></Pressable></View>
        {tickets.length === 0 ? <Text style={styles.body}>You have not opened a support request.</Text> : tickets.map((ticket) => <View key={ticket.id} style={styles.ticket}>
          <View style={styles.row}><Text style={styles.ticketSubject}>{ticket.subject}</Text><Text style={styles.status}>{ticket.status.replaceAll('_', ' ').toLowerCase()}</Text></View>
          <Text style={styles.body}>{ticket.message}</Text>
          {ticket.resolutionNote ? <Text style={styles.resolution}>{ticket.resolutionNote}</Text> : null}
          <Text style={styles.date}>Opened {new Date(ticket.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</Text>
        </View>)}
      </View>
    </>}
  </ScrollView></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { padding: spacing.lg, paddingBottom: spacing.xxl, gap: 12 }, back: { color: colors.green, fontSize: 14, fontWeight: '700', paddingVertical: 8 }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 5 }, title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7 }, body: { color: colors.muted, fontSize: 12, lineHeight: 18 }, state: { minHeight: 190, alignItems: 'center', justifyContent: 'center', gap: 12 }, card: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 9 }, section: { backgroundColor: colors.white, padding: spacing.lg, borderRadius: 16, borderWidth: 1, borderColor: colors.line, gap: 12 }, heading: { color: colors.ink, fontSize: 16, fontWeight: '800', flex: 1 }, label: { color: colors.ink, fontSize: 12, fontWeight: '800', marginTop: 4 }, input: { minHeight: 46, borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 12, color: colors.ink, backgroundColor: colors.canvas, fontSize: 13 }, multiline: { minHeight: 120, paddingTop: 12, textAlignVertical: 'top' }, counter: { color: colors.muted, fontSize: 10, textAlign: 'right' }, button: { minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, marginTop: 4 }, buttonText: { color: colors.white, fontSize: 14, fontWeight: '800' }, disabled: { opacity: 0.48 }, error: { color: '#A43131', backgroundColor: '#FCEBEB', padding: 10, borderRadius: 10, fontSize: 12 }, notice: { color: colors.green, backgroundColor: colors.pale, padding: 10, borderRadius: 10, fontSize: 12, fontWeight: '700' }, row: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }, refresh: { color: colors.green, fontSize: 12, fontWeight: '800', padding: 3 }, ticket: { borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12, gap: 7 }, ticketSubject: { color: colors.ink, fontSize: 13, fontWeight: '800', flex: 1 }, status: { color: colors.green, fontSize: 10, fontWeight: '800', textTransform: 'capitalize' }, resolution: { color: colors.ink, backgroundColor: colors.pale, padding: 10, borderRadius: 10, fontSize: 12, lineHeight: 18 }, date: { color: colors.muted, fontSize: 10 } });
