import { useCallback, useEffect, useState } from 'react';
import { Alert, Box, Button, Card, CardContent, CircularProgress, FormControl, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { apiRequest } from '../../api/client';
import type { TeamMember } from '../../api/contracts';

type Role = 'TENANT_MANAGER' | 'TENANT_STAFF';

export function TeamPage({ tenantId }: { tenantId: string }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<Role>('TENANT_STAFF');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setMembers(await apiRequest<TeamMember[]>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/members`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Team members could not be loaded.'); }
    finally { setLoading(false); }
  }, [tenantId]);
  useEffect(() => { void load(); }, [load]);

  async function addMember(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      await apiRequest<TeamMember>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/members`, { method: 'POST', body: JSON.stringify({ phone, roleCode: role }) });
      setPhone(''); setNotice('Team member added. They can sign in with their verified mobile number.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This person could not be added.'); }
    finally { setSaving(false); }
  }

  async function changeRole(member: TeamMember, nextRole: Role) {
    setError('');
    try {
      const updated = await apiRequest<TeamMember>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(member.userId)}`, { method: 'PUT', body: JSON.stringify({ roleCode: nextRole }) });
      setMembers((current) => current.map((item) => item.userId === updated.userId ? updated : item));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Role could not be changed.'); }
  }

  async function remove(member: TeamMember) {
    if (!window.confirm(`Remove ${member.phone} from this shop team?`)) return;
    setError('');
    try {
      await apiRequest<void>(`/api/v1/seller/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(member.userId)}`, { method: 'DELETE' });
      setMembers((current) => current.map((item) => item.userId === member.userId ? { ...item, status: 'REMOVED' } : item));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Team member could not be removed.'); }
  }

  return <Box>
    <Typography variant="h4" sx={{ fontWeight: 800 }}>Team</Typography>
    <Typography color="text.secondary" sx={{ mt: 0.5, mb: 3 }}>Add verified Local Shop OS accounts as a manager or staff member.</Typography>
    {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" onClick={() => void load()}>Reload</Button>}>{error}</Alert>}
    {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}
    <Card variant="outlined" sx={{ mb: 3 }}><CardContent component="form" onSubmit={addMember}>
      <Typography sx={{ fontWeight: 750, mb: 2 }}>Add a team member</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
        <TextField label="Verified mobile number" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+91 98765 43210" required fullWidth slotProps={{ htmlInput: { maxLength: 20 } }} />
        <FormControl sx={{ minWidth: 170 }}><Select aria-label="Team role" value={role} onChange={(event) => setRole(event.target.value as Role)}><MenuItem value="TENANT_STAFF">Staff</MenuItem><MenuItem value="TENANT_MANAGER">Manager</MenuItem></Select></FormControl>
        <Button type="submit" variant="contained" disabled={saving || phone.trim().length < 10}>{saving ? 'Adding…' : 'Add member'}</Button>
      </Stack>
      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>The person must have signed in to Local Shop OS at least once. Their membership becomes active immediately.</Typography>
    </CardContent></Card>
    {loading ? <Box sx={{ display: 'grid', placeItems: 'center', minHeight: 140 }}><CircularProgress /></Box> : members.length === 0 ? <Card variant="outlined"><CardContent><Typography>No team members found.</Typography></CardContent></Card> : <Stack spacing={1.5}>
      {members.map((member) => <Card key={member.userId} variant="outlined"><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}>
        <Box><Typography sx={{ fontWeight: 750 }}>{member.phone}</Typography><Typography variant="caption" color="text.secondary">{member.status.toLowerCase()} {member.joinedAt ? `· joined ${new Date(member.joinedAt).toLocaleDateString('en-IN')}` : ''}</Typography></Box>
        {member.roleCode === 'TENANT_OWNER' ? <Typography color="primary" sx={{ fontWeight: 750 }}>Owner</Typography> : <Stack direction="row" spacing={1}>
          <FormControl size="small"><Select aria-label={`Role for ${member.phone}`} value={member.roleCode} onChange={(event) => void changeRole(member, event.target.value as Role)} disabled={member.status === 'REMOVED'}><MenuItem value="TENANT_MANAGER">Manager</MenuItem><MenuItem value="TENANT_STAFF">Staff</MenuItem></Select></FormControl>
          {member.status === 'ACTIVE' && <Button color="error" onClick={() => void remove(member)}>Remove</Button>}
        </Stack>}
      </Stack></CardContent></Card>)}
    </Stack>}
  </Box>;
}
