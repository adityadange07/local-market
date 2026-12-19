import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Drawer, IconButton, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import { apiPost, apiPut, apiRequest, apiUrl } from '../../api/client';
import type { Category, Inventory, Product, ProductImage, ProductVariant, StockMovement } from '../../api/contracts';

type ProductForm = { categoryId: string; sku: string; slug: string; name: string; description: string; price: string; compareAt: string };
type VariantForm = { variantCode: string; name: string; sku: string; price: string };
const EMPTY_PRODUCT: ProductForm = { categoryId: '', sku: '', slug: '', name: '', description: '', price: '', compareAt: '' };
const EMPTY_VARIANT: VariantForm = { variantCode: '', name: '', sku: '', price: '' };
const money = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100);

export function CatalogPage({ tenantId }: { tenantId: string }) {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [shopSlug, setShopSlug] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [variants, setVariants] = useState<ProductVariant[]>([]);
  const [inventories, setInventories] = useState<Record<string, Inventory>>({});
  const [movements, setMovements] = useState<Record<string, StockMovement[]>>({});
  const [images, setImages] = useState<ProductImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [productDialog, setProductDialog] = useState(false);
  const [variantDialog, setVariantDialog] = useState(false);
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_PRODUCT);
  const [variantForm, setVariantForm] = useState<VariantForm>(EMPTY_VARIANT);
  const [stockDeltas, setStockDeltas] = useState<Record<string, string>>({});
  const [stockReasons, setStockReasons] = useState<Record<string, string>>({});
  const [variantsLoading, setVariantsLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [productList, categoryList, store] = await Promise.all([
        apiRequest<{ items: Product[] }>(`/api/v1/seller/tenants/${tenantId}/products?limit=100`),
        apiRequest<Category[]>('/api/v1/marketplace/categories'),
        apiRequest<{ slug: string }>(`/api/v1/seller/tenants/${tenantId}/store`),
      ]);
      setProducts(productList.items); setCategories(categoryList); setShopSlug(store.slug);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Catalogue could not be loaded.'); }
    finally { setLoading(false); }
  }, [tenantId]);

  useEffect(() => { void load(); }, [load]);

  const loadVariants = useCallback(async (product: Product) => {
    setSelected(product); setError(''); setVariantsLoading(true);
    setVariants([]); setInventories({}); setMovements({}); setImages([]);
    try {
      const [result, imageList] = await Promise.all([
        apiRequest<ProductVariant[]>(`/api/v1/seller/tenants/${tenantId}/products/${product.id}/variants`),
        apiRequest<ProductImage[]>(`/api/v1/seller/tenants/${tenantId}/products/${product.id}/images`),
      ]);
      setImages(imageList);
      setVariants(result);
      const inventoryPairs = await Promise.all(result.map(async (variant) => {
        const [inventory, history] = await Promise.all([
          apiRequest<Inventory>(`/api/v1/seller/tenants/${tenantId}/variants/${variant.id}/inventory`),
          apiRequest<StockMovement[]>(`/api/v1/seller/tenants/${tenantId}/variants/${variant.id}/inventory/movements?limit=5`),
        ]);
        return [variant.id, inventory, history] as const;
      }));
      setInventories(Object.fromEntries(inventoryPairs.map(([id, inventory]) => [id, inventory])));
      setMovements(Object.fromEntries(inventoryPairs.map(([id, , history]) => [id, history])));
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Product variants could not be loaded.'); }
    finally { setVariantsLoading(false); }
  }, [tenantId]);

  function openCreate() { setSelected(null); setEditingProduct(null); setProductForm(EMPTY_PRODUCT); setProductDialog(true); }
  function openEdit(product: Product) {
    setSelected(null);
    setEditingProduct(product);
    setProductForm({ categoryId: product.categoryId, sku: product.sku ?? '', slug: product.slug, name: product.name,
      description: product.description ?? '', price: (product.priceMinor / 100).toFixed(2),
      compareAt: product.compareAtPriceMinor == null ? '' : (product.compareAtPriceMinor / 100).toFixed(2) });
    setProductDialog(true);
  }

  async function saveProduct(event: FormEvent) {
    event.preventDefault(); setError(''); setNotice('');
    const priceMinor = Math.round(Number(productForm.price) * 100);
    const compareAtPriceMinor = productForm.compareAt ? Math.round(Number(productForm.compareAt) * 100) : null;
    if (!Number.isSafeInteger(priceMinor) || priceMinor <= 0 || (compareAtPriceMinor !== null && compareAtPriceMinor < priceMinor)) {
      setError('Enter a valid selling price. The compare-at price must be at least the selling price.'); return;
    }
    setSaving(true);
    const payload = { categoryId: productForm.categoryId, sku: productForm.sku.trim(), slug: productForm.slug.trim(),
      name: productForm.name.trim(), description: productForm.description.trim(), priceMinor,
      compareAtPriceMinor };
    try {
      if (editingProduct) await apiPut<Product>(`/api/v1/seller/tenants/${tenantId}/products/${editingProduct.id}`, payload);
      else await apiPost<Product>(`/api/v1/seller/tenants/${tenantId}/products`, payload);
      setProductDialog(false); setNotice('Product saved as a draft. Add a variant and stock before publishing.'); await load();
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Product could not be saved.'); }
    finally { setSaving(false); }
  }

  async function changeProductState(product: Product, action: 'publish' | 'archive') {
    setSaving(true); setError(''); setNotice('');
    try {
      await apiPost<Product>(`/api/v1/seller/tenants/${tenantId}/products/${product.id}/${action}`, {});
      setNotice(action === 'publish' ? 'Product published.' : 'Product archived.'); await load();
      if (selected?.id === product.id) setSelected(null);
    } catch (reason) { setError(reason instanceof Error ? reason.message : `Product could not be ${action}ed.`); }
    finally { setSaving(false); }
  }

  async function saveVariant(event: FormEvent) {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError('');
    try {
      await apiPost<ProductVariant>(`/api/v1/seller/tenants/${tenantId}/products/${selected.id}/variants`, {
        variantCode: variantForm.variantCode.trim().toUpperCase(), name: variantForm.name.trim(), sku: variantForm.sku.trim(),
        priceMinor: variantForm.price ? Math.round(Number(variantForm.price) * 100) : null,
      });
      setVariantDialog(false); setVariantForm(EMPTY_VARIANT); setNotice('Variant added with zero stock.'); await loadVariants(selected);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Variant could not be added.'); }
    finally { setSaving(false); }
  }

  async function adjustStock(variantId: string, event: FormEvent) {
    event.preventDefault(); const delta = Number(stockDeltas[variantId]); const reasonText = stockReasons[variantId]?.trim();
    if (!Number.isInteger(delta) || delta === 0 || !reasonText) return;
    setSaving(true); setError('');
    try {
      await apiPost<Inventory>(`/api/v1/seller/tenants/${tenantId}/variants/${variantId}/inventory/adjustments`, { quantityDelta: delta, reason: reasonText });
      setStockDeltas((current) => ({ ...current, [variantId]: '' })); setStockReasons((current) => ({ ...current, [variantId]: '' }));
      if (selected) await loadVariants(selected); setNotice('Stock adjusted and movement recorded.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Stock could not be adjusted.'); }
    finally { setSaving(false); }
  }

  async function uploadImage(event: ChangeEvent<HTMLInputElement>) {
    if (!selected) return;
    const file = event.target.files?.[0]; event.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setError('Choose an image no larger than 5 MiB.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const form = new FormData(); form.append('file', file);
      await apiRequest<ProductImage>(`/api/v1/seller/tenants/${tenantId}/products/${selected.id}/images`, { method: 'POST', body: form });
      await loadVariants(selected); setNotice('Image uploaded. It will be public only after passing the safety scan and product publication.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Image could not be uploaded.'); }
    finally { setSaving(false); }
  }

  async function deleteImage(image: ProductImage) {
    if (!selected || !window.confirm('Delete this product image?')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await apiRequest<void>(`/api/v1/seller/tenants/${tenantId}/products/${selected.id}/images/${image.id}`, { method: 'DELETE' });
      await loadVariants(selected); setNotice('Product image deleted.');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Image could not be deleted.'); }
    finally { setSaving(false); }
  }

  return (
    <Stack spacing={3}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={2}
        sx={{
          alignItems: { sm: 'center' },
          justifyContent: "space-between"
        }}>
        <Box><Typography variant="h4" sx={{
          fontWeight: 780
        }}>Catalogue</Typography><Typography
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>Manage products, variants, prices, and available stock.</Typography></Box>
        <Stack direction="row" spacing={1}><IconButton aria-label="Refresh catalogue" onClick={() => void load()}><RefreshRoundedIcon /></IconButton><Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openCreate}>Add product</Button></Stack>
      </Stack>
      {error && <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => void load()}>Retry</Button>}>{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      <TableContainer component={Paper} sx={{ borderRadius: 4 }}><Table>
        <TableHead><TableRow><TableCell>Product</TableCell><TableCell>Category</TableCell><TableCell>Price</TableCell><TableCell>Status</TableCell><TableCell align="right">Actions</TableCell></TableRow></TableHead>
        <TableBody>
          {loading ? <TableRow><TableCell colSpan={5} align="center" sx={{ py: 7 }}><CircularProgress size={28} /></TableCell></TableRow>
            : products.map((product) => <TableRow key={product.id} hover>
              <TableCell><Button color="inherit" onClick={() => void loadVariants(product)} sx={{ p: 0, textAlign: 'left', textTransform: 'none', display: 'block' }}><Typography sx={{
                fontWeight: 700
              }}>{product.name}</Typography><Typography variant="caption" sx={{
                color: "text.secondary"
              }}>{product.slug}{product.sku ? ` · ${product.sku}` : ''}</Typography></Button></TableCell>
              <TableCell>{product.categoryName}</TableCell><TableCell>{money(product.priceMinor)}</TableCell><TableCell><Chip size="small" label={product.status} color={product.status === 'PUBLISHED' ? 'success' : product.status === 'ARCHIVED' ? 'default' : 'warning'} /></TableCell>
              <TableCell align="right"><Stack direction="row" sx={{
                justifyContent: "flex-end"
              }}><Button size="small" onClick={() => openEdit(product)} disabled={product.status === 'ARCHIVED'}>Edit</Button>{product.status === 'DRAFT' && <Button size="small" onClick={() => void changeProductState(product, 'publish')} disabled={saving}>Publish</Button>}{product.status !== 'ARCHIVED' && <Button size="small" color="error" onClick={() => void changeProductState(product, 'archive')} disabled={saving}>Archive</Button>}</Stack></TableCell>
            </TableRow>)}
          {!loading && products.length === 0 && <TableRow><TableCell colSpan={5} align="center" sx={{ py: 7 }}><Typography sx={{
            fontWeight: 700
          }}>No products yet</Typography><Typography variant="body2" sx={{
            color: "text.secondary"
          }}>Add your first product to start building the shop catalogue.</Typography></TableCell></TableRow>}
        </TableBody>
      </Table></TableContainer>

      <Dialog open={productDialog} onClose={() => setProductDialog(false)} fullWidth maxWidth="sm"><Box component="form" onSubmit={saveProduct}>
        <DialogTitle>{editingProduct ? 'Edit product' : 'Add product'}</DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
          <TextField select required label="Category" value={productForm.categoryId} onChange={(event) => setProductForm({ ...productForm, categoryId: event.target.value })}>{categories.map((category) => <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>)}</TextField>
          <TextField required label="Product name" value={productForm.name} onChange={(event) => setProductForm({ ...productForm, name: event.target.value })} slotProps={{
            htmlInput: { minLength: 2, maxLength: 180 }
          }} />
          <TextField required label="URL slug" helperText="Lowercase letters, numbers, and hyphens" value={productForm.slug} onChange={(event) => setProductForm({ ...productForm, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') })} slotProps={{
            htmlInput: { pattern: '[a-z0-9]+(-[a-z0-9]+)*', minLength: 2 }
          }} />
          <TextField label="SKU" value={productForm.sku} onChange={(event) => setProductForm({ ...productForm, sku: event.target.value.toUpperCase() })} slotProps={{
            htmlInput: { maxLength: 64 }
          }} />
          <TextField required type="number" label="Price (₹)" value={productForm.price} onChange={(event) => setProductForm({ ...productForm, price: event.target.value })} slotProps={{
            htmlInput: { min: 0.01, step: 0.01 }
          }} />
          <TextField type="number" label="Compare at (₹)" value={productForm.compareAt} onChange={(event) => setProductForm({ ...productForm, compareAt: event.target.value })} slotProps={{
            htmlInput: { min: 0.01, step: 0.01 }
          }} />
          <TextField multiline minRows={3} label="Description" value={productForm.description} onChange={(event) => setProductForm({ ...productForm, description: event.target.value })} slotProps={{
            htmlInput: { maxLength: 4000 }
          }} />
        </Stack></DialogContent>
        <DialogActions sx={{ p: 3, pt: 1 }}><Button onClick={() => setProductDialog(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving || !categories.length}>{saving ? <CircularProgress size={20} /> : 'Save draft'}</Button></DialogActions>
      </Box></Dialog>

      <Drawer anchor="right" open={selected !== null} onClose={() => setSelected(null)} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 600 }, p: 3 } } }}>
        {selected && <Stack spacing={2.5}>
          <Stack
            direction="row"
            sx={{
              justifyContent: "space-between",
              alignItems: "flex-start"
            }}><Box><Typography variant="overline" sx={{
            color: "primary.main"
          }}>Product inventory</Typography><Typography variant="h5" sx={{
            fontWeight: 760
          }}>{selected.name}</Typography><Typography variant="body2" sx={{
            color: "text.secondary"
          }}>Stock adjustments are recorded in the movement history.</Typography></Box><IconButton aria-label="Close product details" onClick={() => setSelected(null)}><CloseRoundedIcon /></IconButton></Stack>
          <Paper variant="outlined" sx={{ p: 2, borderRadius: 3 }}><Stack spacing={1.5}>
            <Stack
              direction="row"
              sx={{
                justifyContent: "space-between",
                alignItems: "center"
              }}><Box><Typography sx={{
              fontWeight: 750
            }}>Product images</Typography><Typography variant="caption" sx={{
              color: "text.secondary"
            }}>JPEG, PNG, or WebP · up to 5 MiB per image</Typography></Box>
              <Button component="label" variant="outlined" disabled={saving || selected.status === 'ARCHIVED'}>Upload image<input hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => void uploadImage(event)} /></Button>
            </Stack>
            {images.length === 0 ? <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>No images uploaded yet.</Typography> : <Stack spacing={1}>
              {images.map((image) => <Stack
                key={image.id}
                direction="row"
                spacing={1.5}
                sx={{
                  alignItems: "center",
                  p: 1,
                  bgcolor: 'background.default',
                  borderRadius: 2
                }}>
                {image.scanStatus === 'CLEAN' && selected.status === 'PUBLISHED'
                  ? <Box component="img" src={apiUrl(`/api/v1/marketplace/shops/${encodeURIComponent(shopSlug)}/products/${encodeURIComponent(selected.slug)}/images/${image.id}`)} alt={`${selected.name} product`} sx={{ width: 64, height: 64, borderRadius: 1.5, objectFit: 'cover' }} />
                  : <Box sx={{ width: 64, height: 64, borderRadius: 1.5, bgcolor: 'divider', display: 'grid', placeItems: 'center' }}><Typography variant="caption">Image</Typography></Box>}
                <Box sx={{ flex: 1 }}><Typography variant="body2" sx={{
                  fontWeight: 650
                }}>{image.contentType.replace('image/', '').toUpperCase()} · {(image.byteSize / 1024).toFixed(0)} KiB</Typography><Typography variant="caption" sx={{
                  color: "text.secondary"
                }}>Safety scan: {image.scanStatus.replaceAll('_', ' ').toLowerCase()}</Typography></Box>
                <Button size="small" color="error" onClick={() => void deleteImage(image)} disabled={saving}>Delete</Button>
              </Stack>)}
            </Stack>}
          </Stack></Paper>
          <Button variant="outlined" startIcon={<AddRoundedIcon />} onClick={() => setVariantDialog(true)} disabled={selected.status === 'ARCHIVED'}>Add variant</Button>
          {variantsLoading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 5 }}><CircularProgress /></Box> : variants.length === 0 ? <Paper variant="outlined" sx={{ p: 3, borderRadius: 3 }}><Typography sx={{
            fontWeight: 700
          }}>No variants</Typography><Typography variant="body2" sx={{
            color: "text.secondary"
          }}>Add a variant before you can manage inventory.</Typography></Paper> : variants.map((variant) => {
            const inventory = inventories[variant.id];
            return (
              <Paper key={variant.id} variant="outlined" sx={{ p: 2, borderRadius: 3 }}><Stack spacing={1.5}>
                  <Stack direction="row" sx={{
                    justifyContent: "space-between"
                  }}><Box><Typography sx={{
                    fontWeight: 750
                  }}>{variant.name}</Typography><Typography variant="caption" sx={{
                    color: "text.secondary"
                  }}>{variant.variantCode}{variant.sku ? ` · ${variant.sku}` : ''}</Typography></Box><Typography sx={{
                    fontWeight: 750
                  }}>{money(variant.priceMinor ?? selected.priceMinor)}</Typography></Stack>
                  {inventory && <Stack direction="row" spacing={2}><Typography variant="body2">On hand: <b>{inventory.quantityOnHand}</b></Typography><Typography variant="body2">Reserved: <b>{inventory.reservedQuantity}</b></Typography><Typography variant="body2">Available: <b>{inventory.availableQuantity}</b></Typography></Stack>}
                  <Box component="form" onSubmit={(event: FormEvent) => void adjustStock(variant.id, event)}><Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}><TextField size="small" type="number" label="Quantity change (+ / −)" value={stockDeltas[variant.id] ?? ''} onChange={(event) => setStockDeltas((current) => ({ ...current, [variant.id]: event.target.value }))} required slotProps={{
                    htmlInput: { step: 1 }
                  }} /><TextField size="small" fullWidth label="Reason" value={stockReasons[variant.id] ?? ''} onChange={(event) => setStockReasons((current) => ({ ...current, [variant.id]: event.target.value }))} required slotProps={{
                    htmlInput: { maxLength: 240 }
                  }} /><Button type="submit" variant="contained" disabled={saving || !stockDeltas[variant.id] || Number(stockDeltas[variant.id]) === 0 || !stockReasons[variant.id]?.trim()}>Adjust</Button></Stack></Box>
                  {(movements[variant.id] ?? []).length > 0 && <Box><Typography variant="caption" sx={{
                    fontWeight: 700
                  }}>Recent stock movements</Typography>{movements[variant.id].map((movement) => <Stack
                    key={movement.id}
                    direction="row"
                    sx={{
                      justifyContent: "space-between",
                      mt: 0.5
                    }}><Typography variant="caption">{movement.reason}</Typography><Typography variant="caption" color={movement.quantityDelta > 0 ? 'success.main' : 'text.secondary'}>{movement.quantityDelta > 0 ? '+' : ''}{movement.quantityDelta} · {new Date(movement.createdAt).toLocaleDateString('en-IN')}</Typography></Stack>)}</Box>}
                </Stack></Paper>
            );
          })}
        </Stack>}
      </Drawer>

      <Dialog open={variantDialog} onClose={() => setVariantDialog(false)} fullWidth maxWidth="xs"><Box component="form" onSubmit={saveVariant}><DialogTitle>Add product variant</DialogTitle><DialogContent><Stack spacing={2} sx={{ pt: 1 }}>
        <TextField required label="Variant code" helperText="Unique code, such as 1KG" value={variantForm.variantCode} onChange={(event) => setVariantForm({ ...variantForm, variantCode: event.target.value.toUpperCase() })} slotProps={{
          htmlInput: { pattern: '[A-Z0-9][A-Z0-9._-]{0,63}', maxLength: 64 }
        }} />
        <TextField required label="Display name" value={variantForm.name} onChange={(event) => setVariantForm({ ...variantForm, name: event.target.value })} slotProps={{
          htmlInput: { maxLength: 120 }
        }} />
        <TextField label="Variant SKU" value={variantForm.sku} onChange={(event) => setVariantForm({ ...variantForm, sku: event.target.value.toUpperCase() })} slotProps={{
          htmlInput: { maxLength: 64 }
        }} />
        <TextField type="number" label="Override price (₹)" helperText="Leave blank to use product price" value={variantForm.price} onChange={(event) => setVariantForm({ ...variantForm, price: event.target.value })} slotProps={{
          htmlInput: { min: 0.01, step: 0.01 }
        }} />
      </Stack></DialogContent><DialogActions sx={{ p: 3, pt: 1 }}><Button onClick={() => setVariantDialog(false)}>Cancel</Button><Button type="submit" variant="contained" disabled={saving}>{saving ? <CircularProgress size={20} /> : 'Add variant'}</Button></DialogActions></Box></Dialog>
    </Stack>
  );
}
