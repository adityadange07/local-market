import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress, Dialog, DialogContent, DialogTitle, FormControl, Grid, IconButton, MenuItem, Paper, Select, Stack, Typography } from '@mui/material';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import CloseRoundedIcon from '@mui/icons-material/CloseRounded';
import { ApiError, apiPost, apiRequest, apiUrl, readSession } from '../../api/client';
import type { Category, CustomerCart, Product, PublicProductVariant, PublicStorefront, ShopReviewPage } from '../../api/contracts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const money = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100);

export function PublicShopPage({ slug }: { slug: string }) {
  const [store, setStore] = useState<PublicStorefront | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [reviews, setReviews] = useState<ShopReviewPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<Product | null>(null);
  const [variants, setVariants] = useState<PublicProductVariant[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [addingVariant, setAddingVariant] = useState('');
  const [needsCustomerLogin, setNeedsCustomerLogin] = useState(false);
  const [cartConflict, setCartConflict] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadProducts = useCallback(async (categorySlug: string) => {
    const params = new URLSearchParams({ limit: '100' });
    if (categorySlug) params.set('category', categorySlug);
    const result = await apiRequest<{ items: Product[] }>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products?${params}`);
    setProducts(result.items);
  }, [slug]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [storeData, categoryList] = await Promise.all([
        apiRequest<PublicStorefront>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}`),
        apiRequest<Category[]>('/api/v1/marketplace/categories'),
      ]);
      setStore(storeData); setCategories(categoryList); await loadProducts('');
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'This shop could not be loaded.'); }
    finally { setLoading(false); }
  }, [loadProducts, slug]);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    let live = true;
    void apiRequest<ShopReviewPage>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/reviews?offset=0&limit=20`)
      .then((result) => { if (live) setReviews(result); })
      .catch(() => { if (live) setReviews(null); });
    return () => { live = false; };
  }, [slug]);

  const autoOpened = useRef(false);
  useEffect(() => {
    const productSlug = new URLSearchParams(window.location.search).get('product');
    const product = productSlug ? products.find((item) => item.slug === productSlug) : undefined;
    if (product && !autoOpened.current) { autoOpened.current = true; void openProduct(product); }
  }, [products]);

  async function openProduct(product: Product) {
    setSelected(product); setVariants([]); setVariantsLoading(true); setNeedsCustomerLogin(false); setCartConflict(false);
    try { setVariants(await apiRequest<PublicProductVariant[]>(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products/${encodeURIComponent(product.slug)}/variants`)); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Product options could not be loaded.'); }
    finally { setVariantsLoading(false); }
  }

  async function addToCart(variant: PublicProductVariant) {
    if (!selected) return;
    const returnTo = `/shop/${encodeURIComponent(slug)}?product=${encodeURIComponent(selected.slug)}`;
    if (!readSession()) { window.location.assign(`/customer/login?returnTo=${encodeURIComponent(returnTo)}`); return; }
    setAddingVariant(variant.id); setError('');
    setNeedsCustomerLogin(false); setCartConflict(false);
    try {
      await apiPost<CustomerCart>('/api/v1/customer/cart/items', { shopSlug: slug, variantId: variant.id, quantity: 1 });
      window.location.assign('/customer/cart');
    } catch (reason) {
      if (reason instanceof ApiError && (reason.status === 401 || reason.status === 403)) setNeedsCustomerLogin(true);
      if (reason instanceof ApiError && reason.status === 409) setCartConflict(true);
      setError(reason instanceof Error ? reason.message : 'This item could not be added to your cart.');
    } finally { setAddingVariant(''); }
  }

  if (loading) return <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><CircularProgress /></Box>;
  if (!store) return (
    <Box
      sx={{
        maxWidth: 760,
        mx: "auto",
        px: 2,
        py: 8
      }}><Alert severity="error">{error || 'This shop is not available.'}</Alert><Button href="/" startIcon={<ArrowBackRoundedIcon />} sx={{ mt: 2 }}>Back to marketplace</Button></Box>
  );

  const today = new Date().getDay() === 0 ? 7 : new Date().getDay();
  const todaysHours = store.hours.find((hour) => hour.dayOfWeek === today);
  const fulfillment = store.fulfillment;
  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box sx={{ bgcolor: 'primary.main', color: 'white', px: 2, py: 2 }}><Stack
        direction="row"
        sx={{
          alignItems: "center",
          maxWidth: 1120,
          mx: "auto"
        }}><Button href="/" color="inherit" startIcon={<ArrowBackRoundedIcon />}>Marketplace</Button><Box sx={{ flex: 1 }} /><Button href="/customer/cart" color="inherit">Cart</Button><Typography
        sx={{
          fontWeight: 800,
          ml: 2
        }}>Local Shop OS</Typography></Stack></Box>
      <Box
        sx={{
          maxWidth: 1120,
          mx: "auto",
          px: 2,
          py: { xs: 3, md: 5 }
        }}>
        <Paper sx={{ p: { xs: 2.5, md: 4 }, borderRadius: 5, mb: 4 }}>
          <Stack spacing={2}>
            <Typography variant="overline" sx={{
              color: "primary.main"
            }}>Neighborhood storefront</Typography>
            <Typography
              variant="h3"
              sx={{
                fontWeight: 800,
                fontSize: { xs: 34, md: 48 }
              }}>{store.displayName}</Typography>
            {store.description && <Typography
              sx={{
                color: "text.secondary",
                maxWidth: 760
              }}>{store.description}</Typography>}
            <Stack
              direction="row"
              sx={{
                flexWrap: "wrap",
                gap: 1
              }}><Chip label={`${store.address?.locality ?? ''}, ${store.address?.city ?? ''}`} /><Chip label={todaysHours?.closed ? 'Closed today' : todaysHours?.opensAt && todaysHours.closesAt ? `Today ${todaysHours.opensAt.slice(0, 5)}–${todaysHours.closesAt.slice(0, 5)}` : 'Hours unavailable'} color="primary" variant="outlined" />
              {fulfillment?.deliveryEnabled && <Chip label={`Delivery · ${(fulfillment.deliveryRadiusMeters ?? 0) / 1000} km radius`} variant="outlined" />}{fulfillment?.pickupEnabled && <Chip label="Pickup available" variant="outlined" />}</Stack>
            {store.address && <Typography variant="body2" sx={{
              color: "text.secondary"
            }}>{store.address.addressLine1}{store.address.addressLine2 ? `, ${store.address.addressLine2}` : ''}, {store.address.locality}, {store.address.city}, {store.address.state} {store.address.postalCode}</Typography>}
          </Stack>
        </Paper>

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            justifyContent: "space-between",
            alignItems: { sm: 'center' },
            mb: 2.5
          }}>
          <Box><Typography variant="h4" sx={{
            fontWeight: 780
          }}>Shop products</Typography><Typography sx={{
            color: "text.secondary"
          }}>Prices and availability are confirmed by the shop.</Typography></Box>
          <FormControl size="small" sx={{ minWidth: 200 }}><Select aria-label="Filter by category" displayEmpty value={category} onChange={async (event) => { setCategory(event.target.value); setLoading(true); try { await loadProducts(event.target.value); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Products could not be loaded.'); } finally { setLoading(false); } }}>
            <MenuItem value="">All categories</MenuItem>{categories.map((item) => <MenuItem key={item.id} value={item.slug}>{item.name}</MenuItem>)}
          </Select></FormControl>
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {products.length === 0 ? <Paper sx={{ p: 5, textAlign: 'center', borderRadius: 4 }}><Typography sx={{
          fontWeight: 700
        }}>No products in this category</Typography><Typography
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>Check back soon or choose another category.</Typography></Paper>
          : <Grid container spacing={2}>{products.map((product) => <Grid key={product.id} size={{ xs: 12, sm: 6, md: 4 }}>
            <Card sx={{ height: '100%', borderRadius: 4 }}><CardActionArea onClick={() => void openProduct(product)} sx={{ height: '100%' }}>{product.primaryImageId && <Box component="img" src={apiUrl(`/api/v1/marketplace/shops/${encodeURIComponent(slug)}/products/${encodeURIComponent(product.slug)}/images/${encodeURIComponent(product.primaryImageId)}`)} alt={product.name} loading="lazy" sx={{ width: '100%', height: 180, objectFit: 'cover', display: 'block', bgcolor: 'action.hover' }} />}<CardContent sx={{ p: 2.5 }}>
              <Stack spacing={1}><Chip size="small" label={product.categoryName} sx={{ alignSelf: 'flex-start' }} /><Typography variant="h6" sx={{
                fontWeight: 750
              }}>{product.name}</Typography>{product.description && <Typography
                variant="body2"
                sx={{
                  color: "text.secondary",
                  minHeight: 42
                }}>{product.description}</Typography>}<Typography variant="h6" sx={{
                fontWeight: 800
              }}>{money(product.priceMinor)}{product.compareAtPriceMinor && product.compareAtPriceMinor > product.priceMinor && <Typography
                component="span"
                variant="body2"
                sx={{
                  color: "text.secondary",
                  textDecoration: 'line-through',
                  ml: 1
                }}>{money(product.compareAtPriceMinor)}</Typography>}</Typography><Button size="small" sx={{ alignSelf: 'flex-start' }}>View options</Button></Stack>
            </CardContent></CardActionArea></Card>
          </Grid>)}</Grid>}
        {reviews && <Paper variant="outlined" sx={{ mt: 4, p: { xs: 2, sm: 3 }, borderRadius: 4 }}><Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, gap: 1 }}><Typography variant="h5" sx={{ fontWeight: 780 }}>Customer reviews</Typography><Chip color="primary" variant="outlined" label={reviews.totalReviews ? `★ ${reviews.averageRating.toFixed(1)} · ${reviews.totalReviews} review${reviews.totalReviews === 1 ? '' : 's'}` : 'No reviews yet'} /></Stack>
          {reviews.items.map((review) => <Box key={review.id} sx={{ borderTop: '1px solid', borderColor: 'divider', pt: 1.5 }}><Stack direction="row" sx={{ justifyContent: 'space-between', gap: 1 }}><Typography sx={{ color: '#B57416', letterSpacing: 1 }}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</Typography><Typography variant="caption" color="text.secondary">{new Date(review.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</Typography></Stack>{review.body && <Typography sx={{ mt: 0.5 }}>{review.body}</Typography>}</Box>)}
        </Stack></Paper>}
        {store.hours.length > 0 && <Paper sx={{ mt: 4, p: 3, borderRadius: 4 }}><Typography
          variant="h6"
          sx={{
            fontWeight: 720,
            mb: 1.5
          }}>Weekly hours</Typography><Stack spacing={0.7}>{[...store.hours].sort((a, b) => a.dayOfWeek - b.dayOfWeek).map((hour) => <Stack key={hour.dayOfWeek} direction="row" sx={{
          justifyContent: "space-between"
        }}><Typography variant="body2">{DAYS[hour.dayOfWeek - 1]}</Typography><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{hour.closed ? 'Closed' : `${hour.opensAt?.slice(0, 5)}–${hour.closesAt?.slice(0, 5)}`}</Typography></Stack>)}</Stack></Paper>}
      </Box>

      <Dialog open={selected !== null} onClose={() => setSelected(null)} fullWidth maxWidth="sm"><DialogTitle sx={{ pr: 7 }}>{selected?.name}<IconButton aria-label="Close product options" onClick={() => setSelected(null)} sx={{ position: 'absolute', right: 8, top: 8 }}><CloseRoundedIcon /></IconButton></DialogTitle>
        <DialogContent><Stack spacing={2} sx={{ pb: 2 }}>{selected?.description && <Typography sx={{
          color: "text.secondary"
        }}>{selected.description}</Typography>}
          {error && <Alert severity="error">{error}{needsCustomerLogin && <Button href={`/customer/login?returnTo=${encodeURIComponent(`/shop/${slug}?product=${selected?.slug ?? ''}`)}`} size="small" sx={{ ml: 1 }}>Sign in as a customer</Button>}{cartConflict && <Button href="/customer/cart" size="small" sx={{ ml: 1 }}>Review your cart</Button>}</Alert>}
          {variantsLoading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}><CircularProgress /></Box> : variants.length === 0 ? <Alert severity="info">This product has no active options available right now.</Alert> : variants.map((variant) => <Paper key={variant.id} variant="outlined" sx={{ p: 2, borderRadius: 3 }}><Stack
            direction="row"
            spacing={2}
            sx={{
              alignItems: "center",
              justifyContent: "space-between"
            }}><Box><Typography sx={{
            fontWeight: 700
          }}>{variant.name}</Typography><Typography variant="caption" sx={{
            color: "text.secondary"
          }}>{variant.variantCode}</Typography></Box><Typography sx={{
            fontWeight: 750
          }}>{money(variant.priceMinor ?? selected?.priceMinor ?? 0)}</Typography><Button variant="contained" onClick={() => void addToCart(variant)} disabled={addingVariant !== ''}>{addingVariant === variant.id ? <CircularProgress size={20} color="inherit" /> : 'Add to cart'}</Button></Stack></Paper>)}
          {fulfillment?.minimumOrderMinor != null && fulfillment.minimumOrderMinor > 0 && <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>Minimum order {money(fulfillment.minimumOrderMinor)}. Delivery is managed by the shop.</Typography>}
        </Stack></DialogContent>
      </Dialog>
    </Box>
  );
}
