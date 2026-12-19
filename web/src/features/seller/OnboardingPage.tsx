import { useState, type FormEvent } from 'react';
import { Alert, Button, Card, CardContent, CircularProgress, Stack, TextField, Typography } from '@mui/material';
import { apiPost } from '../../api/client';
import type { ShopApplication } from '../../api/contracts';

export function OnboardingPage({ onCreated }: { onCreated: (application: ShopApplication) => void }) {
  const [accountName, setAccountName] = useState('');
  const [storeName, setStoreName] = useState('');
  const [slug, setSlug] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  function updateStoreName(value: string) {
    setStoreName(value);
    setSlug(value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 80));
  }

  async function submit(event: FormEvent) {
    event.preventDefault(); setError(''); setBusy(true);
    try {
      const created = await apiPost<ShopApplication>('/api/v1/seller/applications', { accountName, storeName, slug });
      onCreated(created);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Shop application could not be submitted.');
    } finally { setBusy(false); }
  }

  return (
    <Card sx={{ maxWidth: 720, mx: 'auto', borderRadius: 4 }}>
      <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
        <Stack spacing={3} component="form" onSubmit={submit}>
          <div>
            <Typography
              variant="overline"
              sx={{
                color: "primary.main",
                fontWeight: 800
              }}>Seller onboarding</Typography>
            <Typography variant="h4" sx={{
              fontWeight: 750
            }}>Bring your shop online</Typography>
            <Typography
              sx={{
                color: "text.secondary",
                mt: 1
              }}>Create your shop application. Our team will review it before your public storefront is enabled.</Typography>
          </div>
          {error && <Alert severity="error">{error}</Alert>}
          <TextField label="Business or account name" value={accountName} onChange={(e) => setAccountName(e.target.value)} required slotProps={{
            htmlInput: { minLength: 2, maxLength: 160 }
          }} />
          <TextField label="Shop display name" value={storeName} onChange={(e) => updateStoreName(e.target.value)} required slotProps={{
            htmlInput: { minLength: 2, maxLength: 160 }
          }} />
          <TextField label="Storefront URL name" value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 80))}
            required helperText={`Your shop link will include /shop/${slug || 'your-shop-name'}`} slotProps={{
            htmlInput: { pattern: '[a-z0-9]+(-[a-z0-9]+)*', minLength: 2, maxLength: 80 }
          }} />
          <Button type="submit" variant="contained" size="large" disabled={busy || accountName.trim().length < 2 || storeName.trim().length < 2 || slug.length < 2}>
            {busy ? <CircularProgress size={22} color="inherit" /> : 'Submit shop for review'}
          </Button>
        </Stack>
      </CardContent>
    </Card>
  );
}
