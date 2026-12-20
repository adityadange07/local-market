import { useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, TextInput, View } from 'react-native';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';
import { apiPost, type OtpRequestResponse, type OtpVerifyResponse } from '@/api/client';

export default function LoginScreen() {
  const auth = useAuth();
  const [phone, setPhone] = useState('');
  const [challengeId, setChallengeId] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function requestCode() {
    setBusy(true); setError('');
    try {
      const result = await apiPost<OtpRequestResponse>('/api/v1/auth/otp/request', {
        phone: phone.trim(), purpose: 'CUSTOMER_LOGIN', deviceId: auth.deviceId,
      });
      setChallengeId(result.challengeId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not send the sign-in code.');
    } finally { setBusy(false); }
  }

  async function verifyCode() {
    setBusy(true); setError('');
    try {
      const result = await apiPost<OtpVerifyResponse>('/api/v1/auth/otp/verify', {
        challengeId, phone: phone.trim(), purpose: 'CUSTOMER_LOGIN', code, deviceId: auth.deviceId,
      });
      if (!result.verified || !result.tokens?.accessToken) throw new Error('The code could not sign you in. Request a new one.');
      await auth.setTokens(result.tokens);
      router.replace('/account');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Code verification failed.');
    } finally { setBusy(false); }
  }

  return <SafeAreaView style={styles.safe}>
    <View style={styles.content}>
      <Pressable onPress={() => router.back()} accessibilityRole="button"><Text style={styles.back}>‹  Back</Text></Pressable>
      <View style={styles.brandMark}><Text style={styles.brandLetter}>L</Text></View>
      <Text style={styles.kicker}>CUSTOMER ACCOUNT</Text>
      <Text style={styles.title}>{challengeId ? 'Enter your code' : 'Welcome to Local Shop OS'}</Text>
      <Text style={styles.body}>{challengeId ? `We sent a one-time code to ${phone}.` : 'Sign in with your mobile number to manage your local orders and account.'}</Text>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
      {!challengeId ? <>
        <Text style={styles.label}>Mobile number</Text>
        <TextInput style={styles.input} value={phone} onChangeText={setPhone} placeholder="98765 43210" placeholderTextColor="#89948D" keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={16} />
        <Text style={styles.hint}>Indian mobile number; +91 is added automatically</Text>
        <Pressable disabled={busy || phone.trim().length < 10 || !auth.deviceId} onPress={() => void requestCode()} style={[styles.button, (busy || phone.trim().length < 10 || !auth.deviceId) && styles.disabled]}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>Send one-time code</Text>}
        </Pressable>
      </> : <>
        <Text style={styles.label}>6-digit code</Text>
        <TextInput style={[styles.input, styles.codeInput]} value={code} onChangeText={(value) => setCode(value.replace(/\D/g, '').slice(0, 6))} placeholder="••••••" placeholderTextColor="#89948D" keyboardType="number-pad" autoComplete="sms-otp" textContentType="oneTimeCode" maxLength={6} autoFocus />
        <Pressable disabled={busy || code.length !== 6} onPress={() => void verifyCode()} style={[styles.button, (busy || code.length !== 6) && styles.disabled]}>
          {busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.buttonText}>Verify and continue</Text>}
        </Pressable>
        <Pressable disabled={busy} onPress={() => { setChallengeId(''); setCode(''); setError(''); }} style={styles.secondary}><Text style={styles.secondaryText}>Use a different number</Text></Pressable>
      </>}
      <Text style={styles.privacy}>Your sign-in code is short-lived and can only be used once.</Text>
    </View>
  </SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { flex: 1, padding: spacing.lg, paddingTop: spacing.md }, back: { color: colors.green, fontSize: 15, fontWeight: '700', paddingVertical: 10 }, brandMark: { marginTop: 26, width: 50, height: 50, borderRadius: 16, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center' }, brandLetter: { color: colors.white, fontSize: 25, fontWeight: '800' }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1, marginTop: 28 }, title: { color: colors.ink, fontSize: 30, lineHeight: 36, fontWeight: '800', letterSpacing: -0.8, marginTop: 8 }, body: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 9, marginBottom: 28 }, label: { color: colors.ink, fontSize: 13, fontWeight: '700', marginBottom: 8 }, input: { backgroundColor: colors.white, color: colors.ink, borderColor: colors.line, borderWidth: 1, borderRadius: 14, minHeight: 54, paddingHorizontal: 16, fontSize: 16 }, codeInput: { letterSpacing: 8, fontSize: 21 }, hint: { color: colors.muted, fontSize: 12, marginTop: 8 }, button: { minHeight: 52, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 20 }, buttonText: { color: colors.white, fontWeight: '800', fontSize: 15 }, disabled: { opacity: 0.55 }, error: { color: '#A43131', backgroundColor: '#FCEBEB', padding: 12, borderRadius: 12, marginBottom: 18, fontSize: 13 }, secondary: { padding: 14, alignItems: 'center' }, secondaryText: { color: colors.green, fontSize: 14, fontWeight: '700' }, privacy: { color: colors.muted, fontSize: 12, lineHeight: 18, marginTop: 'auto', paddingTop: 28, textAlign: 'center' } });
