import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Select, Stack, TextField, Typography } from '@mui/material';
import { ApiError, apiRequest } from '../../api/client';
import type { AdminCategory, AdminCategoryRequest } from '../../api/contracts';

const blankForm: AdminCategoryRequest = { parentId: null, name: '', slug: '', description: '', sortOrder: 0, active: true };

export function CategoriesPage({ onStepUpRequired }: { onStepUpRequired: () => void }) {
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<AdminCategoryRequest>(blankForm);
  const [statusTarget, setStatusTarget] = useState<AdminCategory | null>(null);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setCategories(await apiRequest<AdminCategory[]>('/api/v1/admin/categories')); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Categories could not be loaded.');
    } finally { setLoading(false); }
  }, [onStepUpRequired]);
  useEffect(() => { void load(); }, [load]);

  const byId = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);

  function openCreate() { setEditing(null); setForm({ ...blankForm }); setFormOpen(true); }
  function openEdit(category: AdminCategory) {
    setEditing(category);
    setForm({ parentId: category.parentId, name: category.name, slug: category.slug, description: category.description ?? '', sortOrder: category.sortOrder, active: category.active });
    setFormOpen(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const path = editing ? `/api/v1/admin/categories/${editing.id}` : '/api/v1/admin/categories';
      await apiRequest(path, { method: editing ? 'PUT' : 'POST', body: JSON.stringify({ ...form, description: form.description?.trim() || null }) });
      setFormOpen(false); setNotice(editing ? 'Category updated.' : 'Category created.'); await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'The category could not be saved.');
    } finally { setBusy(false); }
  }

  async function changeActive() {
    if (!statusTarget) return;
    const target = statusTarget;
    setBusy(true); setError(''); setNotice('');
    try {
      await apiRequest(`/api/v1/admin/categories/${target.id}`, {
        method: 'PUT',
        body: JSON.stringify({ parentId: target.parentId, name: target.name, slug: target.slug, description: target.description, sortOrder: target.sortOrder, active: !target.active }),
      });
      setStatusTarget(null); setNotice(`${target.name} ${target.active ? 'deactivated' : 'activated'}.`); await load();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403) onStepUpRequired();
      else setError(cause instanceof Error ? cause.message : 'Category status could not be changed.');
    } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2.5} sx={{ mt: 3 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}><Box><Typography variant="h5" sx={{ fontWeight: 760 }}>Marketplace categories</Typography><Typography color="text.secondary">Manage the shared category tree used by seller catalogues.</Typography></Box><Button variant="contained" onClick={openCreate}>Add category</Button></Stack>
      {error && <Alert severity="error">{error}</Alert>}{notice && <Alert severity="success">{notice}</Alert>}
      {loading ? <Box sx={{ py: 8, display: 'grid', placeItems: 'center' }}><CircularProgress /></Box> : categories.length === 0 ? <Card variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Typography color="text.secondary">No categories have been configured.</Typography></CardContent></Card> : <Stack spacing={1.25}>{categories.map((category) => (
        <Card key={category.id} variant="outlined" sx={{ borderRadius: 3 }}><CardContent><Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1.5 }}>
          <Box><Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}><Typography variant="h6" sx={{ fontWeight: 700 }}>{category.name}</Typography><Chip size="small" label={category.active ? 'Active' : 'Inactive'} color={category.active ? 'success' : 'default'} /></Stack><Typography color="text.secondary">{category.slug} · order {category.sortOrder}{category.parentId ? ` · under ${byId.get(category.parentId)?.name ?? 'unknown parent'}` : ' · top-level'}</Typography>{category.description && <Typography variant="body2" sx={{ mt: 0.5 }}>{category.description}</Typography>}</Box>
          <Stack direction="row" spacing={1}><Button onClick={() => openEdit(category)}>Edit</Button><Button color={category.active ? 'error' : 'success'} onClick={() => setStatusTarget(category)}>{category.active ? 'Deactivate' : 'Activate'}</Button></Stack>
        </Stack></CardContent></Card>
      ))}</Stack>}
      <Dialog open={formOpen} onClose={() => busy ? undefined : setFormOpen(false)} fullWidth maxWidth="sm"><Box component="form" onSubmit={(event) => void save(event)}>
        <DialogTitle>{editing ? 'Edit category' : 'Create category'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <TextField label="Name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required slotProps={{ htmlInput: { maxLength: 100 } }} />
          <TextField label="URL slug" value={form.slug} onChange={(event) => setForm({ ...form, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 100) })} helperText="Lowercase letters, numbers, and hyphens." required />
          <TextField label="Description" value={form.description ?? ''} onChange={(event) => setForm({ ...form, description: event.target.value })} multiline minRows={2} slotProps={{ htmlInput: { maxLength: 500 } }} />
          <FormControl><InputLabel id="category-parent-label">Parent category</InputLabel><Select labelId="category-parent-label" label="Parent category" value={form.parentId ?? ''} onChange={(event) => setForm({ ...form, parentId: event.target.value || null })}><MenuItem value="">None</MenuItem>{categories.filter((item) => item.active && item.id !== editing?.id).map((item) => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}</Select></FormControl>
          <TextField label="Sort order" type="number" value={form.sortOrder} onChange={(event) => setForm({ ...form, sortOrder: Number(event.target.value) })} slotProps={{ htmlInput: { min: 0, step: 1 } }} required />
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setFormOpen(false)} disabled={busy}>Cancel</Button><Button type="submit" variant="contained" disabled={busy || !form.name.trim() || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(form.slug)}>{busy ? <CircularProgress size={20} color="inherit" /> : 'Save category'}</Button></DialogActions>
      </Box></Dialog>
      <Dialog open={statusTarget !== null} onClose={() => busy ? undefined : setStatusTarget(null)}><DialogTitle>{statusTarget?.active ? 'Deactivate category?' : 'Activate category?'}</DialogTitle><DialogContent><Typography color="text.secondary">{statusTarget?.active ? 'This category will stop appearing in customer discovery and seller product forms. Existing products will retain their category reference.' : 'This category will be available to sellers and customer discovery again.'}</Typography></DialogContent><DialogActions><Button onClick={() => setStatusTarget(null)} disabled={busy}>Cancel</Button><Button variant="contained" color={statusTarget?.active ? 'error' : 'success'} onClick={() => void changeActive()} disabled={busy}>{busy ? <CircularProgress size={20} color="inherit" /> : statusTarget?.active ? 'Deactivate' : 'Activate'}</Button></DialogActions></Dialog>
    </Stack>
  );
}
