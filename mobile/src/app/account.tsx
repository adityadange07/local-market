import { router } from 'expo-router';
import { ActivityIndicator, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '@/constants/design';
import { useAuth } from '@/app/AuthProvider';

export default function AccountScreen() {
  const auth = useAuth();
  if (!auth.ready) return <View style={styles.loading}><ActivityIndicator color={colors.green} /></View>;

  return <SafeAreaView style={styles.safe}><View style={styles.content}>
    <Text style={styles.kicker}>YOUR ACCOUNT</Text>
    <Text style={styles.title}>{auth.tokens ? 'Welcome back' : 'Sign in to your account'}</Text>
    <Text style={styles.body}>{auth.tokens ? 'Your account is ready. Your sign-in session is stored securely on this device.' : 'Sign in to view your orders and manage your customer details.'}</Text>
    {auth.tokens ? <>
      <View style={styles.card}><View style={styles.avatar}><Text style={styles.avatarText}>✓</Text></View><View style={styles.identity}><Text style={styles.name}>Customer account</Text><Text style={styles.status}>Signed in securely</Text></View></View>
      <Pressable style={[styles.button, styles.outline]} onPress={() => router.push('/orders')}><Text style={styles.outlineText}>View my orders</Text></Pressable>
      <Pressable style={[styles.button, styles.outline]} onPress={() => router.push('/notifications')}><Text style={styles.outlineText}>Notifications</Text></Pressable>
      <Pressable style={[styles.button, styles.outline]} onPress={() => router.push('/addresses')}><Text style={styles.outlineText}>Manage delivery addresses</Text></Pressable>
      <Pressable style={[styles.button, styles.outline]} onPress={() => router.push('/profile')}><Text style={styles.outlineText}>Edit customer profile</Text></Pressable>
      <Pressable style={[styles.button, styles.outline]} onPress={() => router.push('/support')}><Text style={styles.outlineText}>Help and support</Text></Pressable>
      <Pressable style={[styles.button, styles.outline]} onPress={() => void auth.signOut()}><Text style={styles.outlineText}>Sign out</Text></Pressable>
    </> : <Pressable style={styles.button} accessibilityRole="button" onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign in with mobile</Text></Pressable>}
    <Pressable style={styles.back} onPress={() => router.replace('/')}><Text style={styles.backText}>Back to nearby shops</Text></Pressable>
  </View></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.canvas }, content: { flex: 1, padding: spacing.lg, paddingTop: spacing.xl }, loading: { flex: 1, backgroundColor: colors.canvas, alignItems: 'center', justifyContent: 'center' }, kicker: { color: colors.green, fontSize: 11, fontWeight: '800', letterSpacing: 1 }, title: { color: colors.ink, fontSize: 29, fontWeight: '800', letterSpacing: -0.7, marginTop: 9 }, body: { color: colors.muted, fontSize: 15, lineHeight: 22, marginTop: 9, marginBottom: 24 }, card: { flexDirection: 'row', alignItems: 'center', gap: 13, padding: 15, borderRadius: 16, borderColor: colors.line, borderWidth: 1, backgroundColor: colors.white }, avatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.pale }, avatarText: { color: colors.green, fontSize: 21, fontWeight: '800' }, identity: { gap: 4 }, name: { color: colors.ink, fontSize: 15, fontWeight: '700' }, status: { color: colors.muted, fontSize: 12 }, button: { minHeight: 52, borderRadius: 14, backgroundColor: colors.green, alignItems: 'center', justifyContent: 'center', marginTop: 8 }, buttonText: { color: colors.white, fontWeight: '800', fontSize: 15 }, outline: { backgroundColor: colors.white, borderColor: colors.line, borderWidth: 1 }, outlineText: { color: colors.green, fontSize: 15, fontWeight: '800' }, back: { alignItems: 'center', marginTop: 16, padding: 12 }, backText: { color: colors.green, fontSize: 14, fontWeight: '700' } });
