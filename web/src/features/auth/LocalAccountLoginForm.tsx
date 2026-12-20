import { useState, type FormEvent } from 'react';
import { Alert, Button, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { apiPost } from '../../api/client';
import { getDeviceId } from '../../api/device';
import type { TokenResponse } from '../../api/contracts';
import { useAuth } from '../../app/AuthProvider';

export function LocalAccountLoginForm({ username, onUseOtp, onSignedIn }: {
  username: 'admin' | 'seller' | 'customer'; onUseOtp?: () => void; onSignedIn?: () => void;
}) {
  const auth = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function signIn(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const tokens = await apiPost<TokenResponse>('/api/v1/auth/local-account', {
        username, password, deviceId: getDeviceId(),
      });
      auth.setSession(tokens);
      onSignedIn?.();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Local sign-in failed.');
    } finally {
      setBusy(false);
    }
  }

  return <Stack component="form" spacing={2.5} onSubmit={signIn}>
    {error && <Alert severity="error">{error}</Alert>}
    <TextField label="Username" value={username} autoComplete="username" slotProps={{ htmlInput: { readOnly: true } }} />
    <TextField label="Password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" required helperText="Local development password: Test@123" />
    <Button type="submit" variant="contained" size="large" disabled={busy || !password}>
      {busy ? <CircularProgress size={22} color="inherit" /> : `Sign in as ${username}`}
    </Button>
    {username === 'seller' && <Typography variant="caption" color="text.secondary">The local seller account opens shop onboarding when no shop is registered.</Typography>}
    {onUseOtp && <Button variant="text" onClick={onUseOtp} disabled={busy}>Use OTP sign-in</Button>}
  </Stack>;
}
