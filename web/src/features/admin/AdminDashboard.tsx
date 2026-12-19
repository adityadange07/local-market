import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiPost, apiRequest, readSession } from '../../api/client';
import { useAuth } from '../../app/AuthProvider';
import { LoginPage } from '../auth/LoginPage';
import { ShopApplicationsPage } from './ShopApplicationsPage';
import { SubscriptionPlansPage } from './SubscriptionPlansPage';
import { SubscriptionPaymentsPage } from './SubscriptionPaymentsPage';
import { SubscriptionInvoicesPage } from './SubscriptionInvoicesPage';
import { AuditLogPage } from './AuditLogPage';
import { CategoriesPage } from './CategoriesPage';
import { CustomersPage } from './CustomersPage';
import { AnalyticsPage } from './AnalyticsPage';
import { SupportQueuePage } from './SupportQueuePage';

interface EnrollmentStart { secret: string; otpauthUri: string; expiresAt: string; }
interface StepUpToken { accessToken: string; tokenType: string; expiresIn: number; }
interface EnrollmentComplete { stepUpSession: StepUpToken; recoveryCodes: string[]; }
type GateMode = 'loading' | 'enroll' | 'verify' | 'ready';
type AdminSection = 'shops' | 'plans' | 'payments' | 'invoices' | 'categories' | 'customers' | 'audit' | 'analytics' | 'support';

export function AdminDashboard() {
  const auth = useAuth();
  const [mode, setMode] = useState<GateMode>('loading');
  const [enrollment, setEnrollment] = useState<EnrollmentStart | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [section, setSection] = useState<AdminSection>('shops');
  const requireStepUp = useCallback(() => setMode('verify'), []);

  useEffect(() => {
    if (!auth.authenticated) return;
    let live = true;
    setMode('loading'); setError('');
    void apiRequest<EnrollmentStart>('/api/v1/auth/admin/mfa/enrollment/start', { method: 'POST' })
      .then((result) => { if (live) { setEnrollment(result); setMode('enroll'); } })
      .catch((reason: unknown) => {
        if (!live) return;
        if (reason instanceof ApiError && reason.status === 409) setMode('verify');
        else { setError(reason instanceof Error ? reason.message : 'Administrator MFA could not be prepared.'); setMode('verify'); }
      });
    return () => { live = false; };
  }, [auth.authenticated]);

  function applyStepUpToken(token: StepUpToken) {
    const current = readSession();
    if (!current) throw new Error('Your sign-in session expired. Sign in again.');
    auth.setSession({ ...current, accessToken: token.accessToken, tokenType: 'Bearer', expiresIn: token.expiresIn });
    setMode('ready');
  }

  async function verifyMfa(event: FormEvent) {
    event.preventDefault();
    if (code.length !== 6) return;
    setBusy(true); setError('');
    try {
      if (mode === 'enroll') {
        const result = await apiPost<EnrollmentComplete>('/api/v1/auth/admin/mfa/enrollment/verify', { code });
        setRecoveryCodes(result.recoveryCodes);
        applyStepUpToken(result.stepUpSession);
      } else {
        const result = await apiPost<StepUpToken>('/api/v1/auth/admin/mfa/verify', { code });
        applyStepUpToken(result);
      }
      setCode('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The authenticator code could not be verified.');
    } finally { setBusy(false); }
  }

  if (!auth.authenticated) return <LoginPage administrator />;
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', px: 2, py: { xs: 4, md: 8 } }}>
      <Box sx={{ maxWidth: 760, mx: 'auto' }}>
        <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', mb: 4 }}>
          <Box><Typography variant="overline" color="primary">Local Shop OS</Typography><Typography variant="h4" sx={{ fontWeight: 800 }}>Platform administration</Typography></Box>
          <Button color="inherit" onClick={() => void auth.signOut()}>Sign out</Button>
        </Stack>
        {mode === 'loading' ? <Box sx={{ minHeight: 240, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : (
          <Card sx={{ borderRadius: 4 }}><CardContent sx={{ p: { xs: 2.5, sm: 4 } }}>
            {mode === 'ready' ? <Stack spacing={2}>
              <Alert severity="success">Administrator MFA is verified. Elevated access is active for a short session.</Alert>
              {recoveryCodes.length > 0 && <Alert severity="warning"><Typography sx={{ fontWeight: 700 }} gutterBottom>Save these recovery codes now</Typography><Typography component="span" sx={{ fontFamily: 'monospace', wordBreak: 'break-word' }}>{recoveryCodes.join(' · ')}</Typography></Alert>}
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap' }}><Button variant={section === 'analytics' ? 'contained' : 'outlined'} onClick={() => setSection('analytics')}>Overview</Button><Button variant={section === 'shops' ? 'contained' : 'outlined'} onClick={() => setSection('shops')}>Shop applications</Button><Button variant={section === 'categories' ? 'contained' : 'outlined'} onClick={() => setSection('categories')}>Categories</Button><Button variant={section === 'customers' ? 'contained' : 'outlined'} onClick={() => setSection('customers')}>Customers</Button><Button variant={section === 'support' ? 'contained' : 'outlined'} onClick={() => setSection('support')}>Support</Button><Button variant={section === 'plans' ? 'contained' : 'outlined'} onClick={() => setSection('plans')}>Subscription plans</Button><Button variant={section === 'payments' ? 'contained' : 'outlined'} onClick={() => setSection('payments')}>Subscription payments</Button><Button variant={section === 'invoices' ? 'contained' : 'outlined'} onClick={() => setSection('invoices')}>Invoices</Button><Button variant={section === 'audit' ? 'contained' : 'outlined'} onClick={() => setSection('audit')}>Audit log</Button></Stack>
              {section === 'analytics' ? <AnalyticsPage onStepUpRequired={requireStepUp} /> : section === 'shops' ? <ShopApplicationsPage onStepUpRequired={requireStepUp} /> : section === 'categories' ? <CategoriesPage onStepUpRequired={requireStepUp} /> : section === 'customers' ? <CustomersPage onStepUpRequired={requireStepUp} /> : section === 'support' ? <SupportQueuePage onStepUpRequired={requireStepUp} /> : section === 'plans' ? <SubscriptionPlansPage onStepUpRequired={requireStepUp} /> : section === 'payments' ? <SubscriptionPaymentsPage onStepUpRequired={requireStepUp} /> : section === 'invoices' ? <SubscriptionInvoicesPage onStepUpRequired={requireStepUp} /> : <AuditLogPage onStepUpRequired={requireStepUp} />}
            </Stack> : <Stack spacing={2.5}>
              {error && <Alert severity="error">{error}</Alert>}
              <Box><Typography variant="h5" sx={{ fontWeight: 750 }}>{mode === 'enroll' ? 'Set up authenticator' : 'Verify administrator MFA'}</Typography><Typography color="text.secondary" sx={{ mt: 0.75 }}>{mode === 'enroll' ? 'Add this account to an authenticator app, then enter its current six-digit code.' : 'Enter a current six-digit code from your registered authenticator app to continue.'}</Typography></Box>
              {mode === 'enroll' && enrollment && <Alert severity="info"><Stack spacing={1}><Typography>Scan the setup URI with your authenticator app. If scanning is unavailable, enter this setup key:</Typography><Typography component="code" sx={{ fontFamily: 'monospace', fontWeight: 700, wordBreak: 'break-all' }}>{enrollment.secret}</Typography><Typography variant="caption">Setup expires {new Date(enrollment.expiresAt).toLocaleString()}.</Typography><Button component="a" href={enrollment.otpauthUri} size="small" sx={{ alignSelf: 'flex-start' }}>Open authenticator setup</Button></Stack></Alert>}
              <Box component="form" onSubmit={(event) => void verifyMfa(event)}><Stack spacing={2}><TextField label="6-digit authenticator code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} required autoFocus slotProps={{ htmlInput: { inputMode: 'numeric', autoComplete: 'one-time-code', maxLength: 6 } }} /><Button type="submit" variant="contained" disabled={busy || code.length !== 6}>{busy ? <CircularProgress size={20} color="inherit" /> : mode === 'enroll' ? 'Enable MFA and continue' : 'Verify and continue'}</Button></Stack></Box>
            </Stack>}
          </CardContent></Card>
        )}
      </Box>
    </Box>
  );
}
