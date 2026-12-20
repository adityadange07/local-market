import { useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { apiPost } from '../../api/client';
import { getDeviceId } from '../../api/device';
import type { OtpRequestResponse, OtpVerifyResponse } from '../../api/contracts';
import { useAuth } from '../../app/AuthProvider';
import { LocalAccountLoginForm } from '../auth/LocalAccountLoginForm';

function returnPath() {
  const value = new URLSearchParams(window.location.search).get('returnTo');
  return value?.startsWith('/') && !value.startsWith('//') ? value : '/customer/cart';
}

export function CustomerLoginPage() {
  const auth = useAuth();
  const [phone, setPhone] = useState('+91');
  const [challengeId, setChallengeId] = useState('');
  const [localAccountMode, setLocalAccountMode] = useState(import.meta.env.DEV);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function requestOtp(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const result = await apiPost<OtpRequestResponse>('/api/v1/auth/otp/request', { phone: phone.trim(), purpose: 'CUSTOMER_LOGIN', deviceId: getDeviceId() });
      setChallengeId(result.challengeId);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Could not send the sign-in code.'); }
    finally { setBusy(false); }
  }

  async function verifyOtp(event: FormEvent) {
    event.preventDefault(); if (!challengeId) return;
    setBusy(true); setError('');
    try {
      const result = await apiPost<OtpVerifyResponse>('/api/v1/auth/otp/verify', { challengeId, phone: phone.trim(), purpose: 'CUSTOMER_LOGIN', code, deviceId: getDeviceId() });
      if (!result.verified || !result.tokens?.accessToken) throw new Error('The code could not sign you in. Request a new code.');
      try { await auth.signOut(); } catch { /* The old browser session is cleared even if server revocation is unavailable. */ }
      auth.setSession(result.tokens); window.location.replace(returnPath());
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Code verification failed.'); }
    finally { setBusy(false); }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2, py: 5, bgcolor: 'background.default' }}>
      <Card sx={{ width: 'min(100%, 440px)', borderRadius: 5 }}><CardContent sx={{ p: { xs: 3, sm: 4 } }}><Stack spacing={3}>
        <Stack direction="row" spacing={1.5} sx={{
          alignItems: "center"
        }}><Box sx={{ width: 46, height: 46, display: 'grid', placeItems: 'center', borderRadius: 3, bgcolor: 'primary.main', color: 'white' }}><StorefrontOutlinedIcon /></Box><Box><Typography variant="h5" sx={{
          fontWeight: 800
        }}>Local Shop OS</Typography><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>Customer account · Nagpur</Typography></Box></Stack>
        <Box><Chip label={challengeId ? 'Step 2 of 2' : 'Secure sign in'} size="small" color="success" variant="outlined" sx={{ mb: 1 }} /><Typography variant="h4" sx={{
          fontWeight: 750
        }}>{challengeId ? 'Enter your code' : 'Continue to checkout'}</Typography><Typography
          sx={{
            color: "text.secondary",
            mt: 0.75
          }}>{challengeId ? `We sent a one-time code to ${phone}.` : 'Use your mobile number to save your cart, place an order, and track its progress.'}</Typography></Box>
        {error && <Alert severity="error">{error}</Alert>}
        {localAccountMode ? <LocalAccountLoginForm username="customer" onUseOtp={() => setLocalAccountMode(false)} onSignedIn={() => window.location.replace(returnPath())} /> : !challengeId ? <Box component="form" onSubmit={requestOtp}><Stack spacing={2.5}><TextField label="Mobile number" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" required helperText="Include country code, for example +91" slotProps={{
          htmlInput: { maxLength: 16 }
        }} /><Button type="submit" variant="contained" size="large" disabled={busy || phone.trim().length < 10}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Send one-time code'}</Button></Stack></Box>
          : <Box component="form" onSubmit={verifyOtp}><Stack spacing={2.5}><TextField label="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required autoFocus slotProps={{
          htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6, style: { letterSpacing: '0.35em', fontSize: '1.3rem' } }
        }} /><Button type="submit" variant="contained" size="large" disabled={busy || code.length !== 6}>{busy ? <CircularProgress size={22} color="inherit" /> : 'Verify and continue'}</Button><Button variant="text" onClick={() => { setChallengeId(''); setCode(''); setError(''); }} disabled={busy}>Use a different number</Button></Stack></Box>}
        {import.meta.env.DEV && !localAccountMode && !challengeId && <Button variant="text" onClick={() => setLocalAccountMode(true)}>Use local customer account</Button>}
        <Button href="/" variant="text">Back to marketplace</Button>
      </Stack></CardContent></Card>
    </Box>
  );
}
