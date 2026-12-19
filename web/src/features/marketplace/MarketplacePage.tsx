import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Card, CardActionArea, CardContent, Chip, CircularProgress, FormControl, Grid, InputLabel, MenuItem, Paper, Select, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import PlaceOutlinedIcon from '@mui/icons-material/PlaceOutlined';
import SearchRoundedIcon from '@mui/icons-material/SearchRounded';
import StorefrontOutlinedIcon from '@mui/icons-material/StorefrontOutlined';
import { apiRequest } from '../../api/client';
import type { Category, MarketplacePage, NearbyShop, ProductSearchResult, ShopSearchResult } from '../../api/contracts';

const NAGPUR = { latitude: 21.1458, longitude: 79.0882 };
const money = (minor: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(minor / 100);

export function MarketplacePage() {
  const [tab, setTab] = useState<'nearby' | 'shops' | 'products'>('nearby');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [categories, setCategories] = useState<Category[]>([]);
  const [nearby, setNearby] = useState<NearbyShop[]>([]);
  const [shops, setShops] = useState<ShopSearchResult[]>([]);
  const [products, setProducts] = useState<ProductSearchResult[]>([]);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [coordinates, setCoordinates] = useState(NAGPUR);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState('');

  const loadNearby = useCallback(async (point = coordinates, append = false) => {
    append ? setLoadingMore(true) : setLoading(true); setError('');
    const next = append ? offset + 20 : 0;
    try {
      const page = await apiRequest<MarketplacePage<NearbyShop>>(`/api/v1/marketplace/shops/nearby?latitude=${point.latitude}&longitude=${point.longitude}&radiusMeters=15000&limit=20&offset=${next}`);
      setNearby((current) => append ? [...current, ...page.items] : page.items); setTotal(page.total); setOffset(page.offset);
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Nearby shops could not be loaded.'); }
    finally { setLoading(false); setLoadingMore(false); }
  }, [coordinates, offset]);

  useEffect(() => {
    void apiRequest<Category[]>('/api/v1/marketplace/categories').then(setCategories)
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Categories could not be loaded.'));
    void loadNearby(NAGPUR);
  }, []);

  async function search(event?: FormEvent, append = false) {
    event?.preventDefault();
    if (query.trim().length < 2) { setError('Enter at least two characters to search.'); return; }
    const searchMode = tab === 'nearby' ? 'shops' : tab;
    if (searchMode !== tab) setTab(searchMode);
    append ? setLoadingMore(true) : setLoading(true); setError('');
    const next = append ? offset + 20 : 0;
    const params = new URLSearchParams({ q: query.trim(), city: 'Nagpur', limit: '20', offset: String(next) });
    if (searchMode === 'products' && category) params.set('category', category);
    try {
      if (searchMode === 'products') {
        const page = await apiRequest<MarketplacePage<ProductSearchResult>>(`/api/v1/marketplace/products/search?${params}`);
        setProducts((current) => append ? [...current, ...page.items] : page.items); setTotal(page.total); setOffset(page.offset);
      } else {
        const page = await apiRequest<MarketplacePage<ShopSearchResult>>(`/api/v1/marketplace/shops/search?${params}`);
        setShops((current) => append ? [...current, ...page.items] : page.items); setTotal(page.total); setOffset(page.offset);
      }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Search could not be completed.'); }
    finally { setLoading(false); setLoadingMore(false); }
  }

  function useMyLocation() {
    if (!navigator.geolocation) { setError('Location is not available in this browser.'); return; }
    navigator.geolocation.getCurrentPosition((position) => {
      const point = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      setCoordinates(point); void loadNearby(point);
    }, () => setError('Location permission was not granted. Showing shops near Nagpur city centre.'), { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 });
  }

  function switchTab(next: 'nearby' | 'shops' | 'products') {
    setTab(next); setError(''); setOffset(0); setTotal(0);
    if (next === 'nearby') { setQuery(''); void loadNearby(coordinates); }
    else if (query.trim().length >= 2) window.setTimeout(() => void search(undefined, false), 0);
  }

  const hasMore = offset + 20 < total;
  const title = tab === 'nearby' ? 'Shops near Nagpur' : tab === 'shops' ? 'Search shops' : 'Search products';

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'background.default' }}>
      <Box sx={{ bgcolor: 'primary.main', color: 'white', px: 2, py: { xs: 4, md: 6 } }}>
        <Stack
          spacing={2.5}
          sx={{
            maxWidth: 1180,
            mx: "auto"
          }}>
          <Stack direction="row" spacing={1} sx={{
            alignItems: "center"
          }}><StorefrontOutlinedIcon /><Typography sx={{
            fontWeight: 800
          }}>Local Shop OS</Typography><Box sx={{ flex: 1 }} /><Button color="inherit" href="/customer/cart">Cart</Button><Button color="inherit" href="/customer/login">Customer sign in</Button><Button color="inherit" href="/seller">Seller sign in</Button></Stack>
          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              fontSize: { xs: 34, md: 48 },
              maxWidth: 760
            }}>Your neighborhood, at your fingertips.</Typography>
          <Typography sx={{ opacity: 0.88 }}>Discover independent shops and products around Nagpur.</Typography>
          <Stack component="form" onSubmit={(event) => void search(event)} direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ maxWidth: 760, p: 1, bgcolor: 'white', borderRadius: 3 }}>
            <TextField fullWidth placeholder={tab === 'products' ? 'Search products' : 'Search shops'} value={query} onChange={(event) => setQuery(event.target.value)} sx={{ '& fieldset': { border: 0 } }} slotProps={{
              htmlInput: { minLength: 2, maxLength: 100 }
            }} />
            {tab === 'products' && <FormControl sx={{ minWidth: 180 }}><InputLabel id="category-label">Category</InputLabel><Select labelId="category-label" label="Category" value={category} onChange={(event) => setCategory(event.target.value)}><MenuItem value="">All categories</MenuItem>{categories.map((item) => <MenuItem key={item.id} value={item.slug}>{item.name}</MenuItem>)}</Select></FormControl>}
            <Button type="submit" variant="contained" startIcon={<SearchRoundedIcon />} sx={{ px: 3 }}>Search</Button>
          </Stack>
        </Stack>
      </Box>

      <Box
        sx={{
          maxWidth: 1180,
          mx: "auto",
          px: 2,
          py: 4
        }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          sx={{
            justifyContent: "space-between",
            alignItems: { sm: 'center' },
            mb: 3
          }}>
          <Tabs value={tab} onChange={(_, value) => switchTab(value)} aria-label="Marketplace views"><Tab value="nearby" label="Nearby shops" /><Tab value="shops" label="Find a shop" /><Tab value="products" label="Find a product" /></Tabs>
          {tab === 'nearby' && <Button startIcon={<PlaceOutlinedIcon />} onClick={useMyLocation}>Use my location</Button>}
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography
          variant="h5"
          sx={{
            fontWeight: 760,
            mb: 2
          }}>{title}</Typography>
        {loading ? <Box sx={{ display: 'grid', placeItems: 'center', py: 10 }}><CircularProgress /></Box> : tab === 'nearby'
          ? <ShopGrid items={nearby.map((shop) => ({ storeId: shop.storeId, slug: shop.slug, name: shop.name, description: shop.description, locality: shop.locality, city: shop.city, postalCode: shop.postalCode, deliveryEnabled: shop.deliveryEnabled, pickupEnabled: shop.pickupEnabled, distanceMeters: shop.distanceMeters }))} />
          : tab === 'shops' ? <ShopGrid items={shops} /> : <ProductGrid items={products} />}
        {!loading && (tab === 'nearby' ? nearby.length === 0 : tab === 'shops' ? shops.length === 0 : products.length === 0) && <Paper sx={{ p: 5, textAlign: 'center', borderRadius: 4 }}><Typography sx={{
          fontWeight: 700
        }}>{tab === 'nearby' && !error ? 'No shops found nearby yet' : query.length >= 2 ? 'No matches found' : 'Search to discover local businesses'}</Typography><Typography
          sx={{
            color: "text.secondary",
            mt: 0.5
          }}>Try another search, category, or location.</Typography></Paper>}
        {!loading && hasMore && <Box sx={{ display: 'flex', justifyContent: 'center', mt: 3 }}><Button variant="outlined" onClick={() => tab === 'nearby' ? void loadNearby(coordinates, true) : void search(undefined, true)} disabled={loadingMore}>{loadingMore ? <CircularProgress size={20} /> : 'Load more'}</Button></Box>}
      </Box>
    </Box>
  );
}

type ShopCardModel = ShopSearchResult & { distanceMeters?: number };

function ShopGrid({ items }: { items: ShopCardModel[] }) {
  return (
    <Grid container spacing={2}>{items.map((shop) => <Grid key={shop.storeId} size={{ xs: 12, sm: 6, md: 4 }}>
      <Card sx={{ borderRadius: 4, height: '100%' }}><CardActionArea component="a" href={`/shop/${encodeURIComponent(shop.slug)}`} sx={{ height: '100%' }}><CardContent sx={{ p: 2.5 }}>
        <Stack spacing={1.2}><Typography variant="h6" sx={{
          fontWeight: 760
        }}>{shop.name}</Typography><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{shop.locality}, {shop.city} {shop.postalCode}</Typography>{shop.description && <Typography variant="body2" sx={{ minHeight: 42 }}>{shop.description}</Typography>}
          <Stack direction="row" spacing={0.7}>{shop.deliveryEnabled && <Chip size="small" label="Seller delivery" color="primary" variant="outlined" />}{shop.pickupEnabled && <Chip size="small" label="Pickup" variant="outlined" />}</Stack>
          {shop.distanceMeters !== undefined && <Typography variant="caption" sx={{
            color: "text.secondary"
          }}>{shop.distanceMeters < 1000 ? `${Math.round(shop.distanceMeters)} m away` : `${(shop.distanceMeters / 1000).toFixed(1)} km away`}</Typography>}
        </Stack>
      </CardContent></CardActionArea></Card>
    </Grid>)}</Grid>
  );
}

function ProductGrid({ items }: { items: ProductSearchResult[] }) {
  return (
    <Grid container spacing={2}>{items.map((product) => <Grid key={product.productId} size={{ xs: 12, sm: 6, md: 4 }}>
      <Card sx={{ borderRadius: 4, height: '100%' }}><CardActionArea component="a" href={`/shop/${encodeURIComponent(product.shopSlug)}?product=${encodeURIComponent(product.productSlug)}`} sx={{ height: '100%' }}><CardContent sx={{ p: 2.5 }}>
        <Stack spacing={1}><Chip size="small" label={product.categoryName} sx={{ alignSelf: 'flex-start' }} /><Typography variant="h6" sx={{
          fontWeight: 760
        }}>{product.productName}</Typography><Typography sx={{
          fontWeight: 750
        }}>{money(product.priceMinor)}</Typography><Typography variant="body2" sx={{
          color: "text.secondary"
        }}>{product.shopName} · {product.city}</Typography></Stack>
      </CardContent></CardActionArea></Card>
    </Grid>)}</Grid>
  );
}
