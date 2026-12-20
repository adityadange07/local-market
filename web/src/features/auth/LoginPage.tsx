import { useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { apiPost } from '../../api/client';
import { getDeviceId } from '../../api/device';
import type { OtpPurpose, OtpRequestResponse, OtpVerifyResponse } from '../../api/contracts';
import { useAuth } from '../../app/AuthProvider';
import { LocalAccountLoginForm } from './LocalAccountLoginForm';

export function LoginPage({ administrator = false }: { administrator?: boolean } = {}) {
  const auth = useAuth();
  const [phone, setPhone] = useState('+91');
  const [purpose, setPurpose] = useState<OtpPurpose>(administrator ? 'ADMIN_LOGIN' : 'SELLER_LOGIN');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [localAccountMode, setLocalAccountMode] = useState(import.meta.env.DEV);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function requestCode(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await apiPost<OtpRequestResponse>('/api/v1/auth/otp/request', {
        phone: phone.trim(), purpose, deviceId: getDeviceId(),
      });
      setChallengeId(result.challengeId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not send the code. Try again.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent) {
    event.preventDefault();
    if (!challengeId) return;
    setError('');
    setBusy(true);
    try {
      const result = await apiPost<OtpVerifyResponse>('/api/v1/auth/otp/verify', {
        challengeId, phone: phone.trim(), purpose, code, deviceId: getDeviceId(),
      });
      if (!result.verified || !result.tokens?.accessToken) throw new Error('This code could not sign you in. Request a new code.');
      if (administrator && result.nextAction !== 'ADMIN_MFA_REQUIRED') throw new Error('This account is not eligible for platform administration.');
      auth.setSession(result.tokens);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Code verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', px: 2, py: 5,
      background: 'radial-gradient(circle at 85% 10%, #dcecdf 0, transparent 34%), #f4f6f1' }}>
      <Card sx={{ width: 'min(100%, 440px)', borderRadius: 5 }}>
        <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
          <Stack spacing={3}>
            <Stack direction="row" spacing={1.5} sx={{
              alignItems: "center"
            }}>
              <Box sx={{ width: 46, height: 46, display: 'grid', placeItems: 'center', borderRadius: 3, bgcolor: 'primary.main', color: 'white' }}>
                <StorefrontOutlinedIcon />
              </Box>
              <Box>
                <Typography variant="h5" sx={{
                  fontWeight: 800
                }}>Local Shop OS</Typography>
                <Typography variant="body2" sx={{
                  color: "text.secondary"
                }}>{administrator ? 'Platform administration' : 'Seller workspace · Nagpur'}</Typography>
              </Box>
            </Stack>
            <Box>
              <Chip label={challengeId ? 'Step 2 of 2' : 'Secure sign in'} size="small" color="success" variant="outlined" sx={{ mb: 1 }} />
              <Typography variant="h4" sx={{
                fontWeight: 750
              }}>{challengeId ? 'Enter your code' : 'Welcome back'}</Typography>
              <Typography
                sx={{
                  color: "text.secondary",
                  mt: 0.75
                }}>
                {challengeId ? `We sent a one-time code to ${phone}.` : administrator ? 'Sign in with your provisioned platform administrator number.' : 'Manage orders, shop details and billing from one place.'}
              </Typography>
            </Box>
            {error && <Alert severity="error">{error}</Alert>}
            {localAccountMode ? (
              <LocalAccountLoginForm username={administrator ? 'admin' : 'seller'} onUseOtp={() => setLocalAccountMode(false)} />
            ) : !challengeId ? (
              <Box component="form" onSubmit={requestCode}>
                <Stack spacing={2.5}>
                  {!administrator && <ToggleButtonGroup exclusive fullWidth value={purpose} onChange={(_, value: OtpPurpose | null) => value && setPurpose(value)} size="small">
                    <ToggleButton value="SELLER_LOGIN">Sign in</ToggleButton>
                    <ToggleButton value="SELLER_REGISTRATION">New seller</ToggleButton>
                  </ToggleButtonGroup>}
                  <TextField label="Mobile number" value={phone} onChange={(event) => setPhone(event.target.value)} autoComplete="tel" required helperText="Use your registered number, including +91" slotProps={{
                    htmlInput: { maxLength: 16 }
                  }} />
                  <Button type="submit" variant="contained" size="large" disabled={busy || phone.trim().length < 10}>
                    {busy ? <CircularProgress size={22} color="inherit" /> : 'Send one-time code'}
                  </Button>
                </Stack>
              </Box>
            ) : (
              <Box component="form" onSubmit={verifyCode}>
                <Stack spacing={2.5}>
                  <TextField label="6-digit code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
                    required autoFocus slotProps={{
                    htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6, style: { letterSpacing: '0.35em', fontSize: '1.3rem' } }
                  }} />
                  <Button type="submit" variant="contained" size="large" disabled={busy || code.length !== 6}>
                    {busy ? <CircularProgress size={22} color="inherit" /> : 'Verify and continue'}
                  </Button>
                  <Button variant="text" onClick={() => { setChallengeId(null); setCode(''); setError(''); }} disabled={busy}>Use a different number</Button>
                </Stack>
              </Box>
            )}
            {import.meta.env.DEV && !localAccountMode && !challengeId && (
              <Button variant="text" onClick={() => setLocalAccountMode(true)}>Use local {administrator ? 'admin' : 'seller'} account</Button>
            )}
            <Typography
              variant="caption"
              sx={{
                color: "text.secondary",
                textAlign: "center"
              }}>
              By continuing, you confirm this number is yours and can receive sign-in codes.
            </Typography>
          </Stack>
        </CardContent>
      </Card>
    </Box>
  );
}
