import { useCallback, useEffect, useState } from 'react';
import { fetchStorefront } from './api/client';
import { CartDrawer } from './components/CartDrawer';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { PolicyModal } from './components/PolicyModal';
import type {
  AppView,
  CartItem,
  CustomerReview,
  JerseySize,
  Order,
  Product,
  ProductCategory,
  PublicStorefrontData,
  ShippingQuote,
} from './types';
import { AdminView } from './views/AdminView';
import { CatalogView } from './views/CatalogView';
import { CheckoutView } from './views/CheckoutView';
import { HomeView } from './views/HomeView';
import { ProductDetailView } from './views/ProductDetailView';
import { TrackOrderView } from './views/TrackOrderView';

const CART_STORAGE_KEY = 'dibes_cart_v1';

function loadSavedCart(): CartItem[] {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [storefront, setStorefront] = useState<PublicStorefrontData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [view, setView] = useState<AppView>('home');
  const [catalogFilter, setCatalogFilter] = useState<
    ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers'
  >('all');
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [trackOrderNumber, setTrackOrderNumber] = useState('');

  const [cart, setCart] = useState<CartItem[]>(loadSavedCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [shippingQuote, setShippingQuote] = useState<ShippingQuote | null>(null);
  const [selectedShippingId, setSelectedShippingId] = useState('pac');

  const [policyModal, setPolicyModal] = useState<{ title: string | null; content: string }>({
    title: null,
    content: '',
  });
  const [toast, setToast] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    try {
      const data = await fetchStorefront();
      setStorefront(data);
      setLoadError('');
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar a loja.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2600);
  }

  function handleNavigate(
    targetView: AppView,
    filter?: ProductCategory | 'all' | 'bestsellers' | 'new' | 'offers'
  ) {
    if (filter) setCatalogFilter(filter);
    setView(targetView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleSelectProduct(product: Product) {
    setSelectedProduct(product);
    setView('product');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleAddToCart(product: Product, size: JerseySize, quantity = 1, openDrawer = true) {
    const avail = product.stockBySize[size] ?? 0;
    if (avail <= 0) return;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && i.size === size);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: Math.min(avail, next[idx].quantity + quantity) };
        return next;
      }
      return [...prev, { productId: product.id, size, quantity: Math.min(avail, quantity) }];
    });
    if (openDrawer) {
      setCartOpen(true);
    } else {
      showToast(`${product.name} (${size}) adicionada à sacola.`);
    }
  }

  function handleBuyNow(product: Product, size: JerseySize, quantity: number) {
    handleAddToCart(product, size, quantity, false);
    setCartOpen(false);
    setView('checkout');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleUpdateQty(productId: string, size: JerseySize, delta: number) {
    const product = storefront?.products.find((p) => p.id === productId);
    const maxAvail = product ? product.stockBySize[size] ?? 20 : 20;
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.productId !== productId || item.size !== size) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: Math.min(maxAvail, nextQty) };
        })
        .filter((v): v is CartItem => v !== null)
    );
  }

  function handleChangeSize(productId: string, oldSize: JerseySize, newSize: JerseySize) {
    if (oldSize === newSize) return;
    setCart((prev) => {
      const current = prev.find((i) => i.productId === productId && i.size === oldSize);
      if (!current) return prev;
      const withoutOld = prev.filter((i) => !(i.productId === productId && i.size === oldSize));
      const existingNew = withoutOld.find((i) => i.productId === productId && i.size === newSize);
      if (existingNew) {
        return withoutOld.map((i) =>
          i.productId === productId && i.size === newSize
            ? { ...i, quantity: i.quantity + current.quantity }
            : i
        );
      }
      return [...withoutOld, { ...current, size: newSize }];
    });
  }

  function handleRemoveFromCart(productId: string, size: JerseySize) {
    setCart((prev) => prev.filter((i) => !(i.productId === productId && i.size === size)));
  }

  function handleOrderCreated(_order: Order) {
    setCart([]);
    setCouponCode('');
    setCouponDiscount(0);
    loadData();
  }

  function handleReviewAdded(review: CustomerReview) {
    setStorefront((prev) =>
      prev ? { ...prev, reviews: [review, ...prev.reviews] } : prev
    );
  }

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#09090B] flex flex-col items-center justify-center text-white px-4">
        <p className="font-display text-4xl font-bold tracking-[0.08em] text-[#DFC487]">
          DIBES IMPORTADOS
        </p>
        <p className="mt-3 text-xs tracking-[0.2em] text-zinc-400 uppercase">
          Carregando loja...
        </p>
      </div>
    );
  }

  if (loadError || !storefront) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex flex-col items-center justify-center text-center px-6">
        <h1 className="font-display text-4xl font-bold text-[#09090B]">
          Não foi possível carregar a loja
        </h1>
        <p className="mt-2 text-sm text-[#71717A] max-w-md">{loadError}</p>
        <button
          type="button"
          onClick={() => {
            setLoading(true);
            loadData();
          }}
          className="mt-6 bg-[#09090B] text-white text-xs font-semibold tracking-wider px-6 py-3 cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#09090B]">
      <Navbar
        storeName={storefront.settings.storeName}
        cartCount={cartCount}
        currentView={view}
        onNavigate={handleNavigate}
        onOpenCart={() => setCartOpen(true)}
      />

      <main className="flex-1">
        {view === 'home' && (
          <HomeView
            products={storefront.products}
            banners={storefront.banners}
            reviews={storefront.reviews}
            settings={storefront.settings}
            onNavigate={handleNavigate}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={(p, s) => handleAddToCart(p, s, 1, true)}
            onReviewAdded={handleReviewAdded}
          />
        )}

        {view === 'catalog' && (
          <CatalogView
            products={storefront.products}
            settings={storefront.settings}
            initialFilter={catalogFilter}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={(p, s) => handleAddToCart(p, s, 1, true)}
          />
        )}

        {view === 'product' && selectedProduct && (
          <ProductDetailView
            product={
              storefront.products.find((p) => p.id === selectedProduct.id) || selectedProduct
            }
            allProducts={storefront.products}
            settings={storefront.settings}
            onBack={() => handleNavigate('catalog')}
            onAddToCart={(p, s, q) => handleAddToCart(p, s, q, true)}
            onBuyNow={handleBuyNow}
            onSelectProduct={handleSelectProduct}
            onQuickAdd={(p, s) => handleAddToCart(p, s, 1, true)}
          />
        )}

        {view === 'checkout' && (
          <CheckoutView
            items={cart}
            products={storefront.products}
            settings={storefront.settings}
            gatewayStatus={storefront.gatewayStatus}
            initialCouponCode={couponCode}
            initialCouponDiscount={couponDiscount}
            initialShippingQuote={shippingQuote}
            initialShippingId={selectedShippingId}
            onBack={() => handleNavigate('catalog')}
            onOrderCreated={handleOrderCreated}
            onGoTrack={(num) => {
              setTrackOrderNumber(num);
              handleNavigate('track');
            }}
          />
        )}

        {view === 'track' && <TrackOrderView initialOrderNumber={trackOrderNumber} />}

        {view === 'admin' && <AdminView onStorefrontUpdated={loadData} />}
      </main>

      {view !== 'admin' && (
        <Footer
          settings={storefront.settings}
          onNavigate={handleNavigate}
          onOpenPolicy={(title, content) => setPolicyModal({ title, content })}
        />
      )}

      {view !== 'admin' && (
        <FloatingWhatsApp
          whatsappNumber={storefront.settings.whatsappNumber}
          storeName={storefront.settings.storeName}
        />
      )}

      <CartDrawer
        open={cartOpen}
        items={cart}
        products={storefront.products}
        settings={storefront.settings}
        couponCode={couponCode}
        couponDiscount={couponDiscount}
        shippingQuote={shippingQuote}
        selectedShippingId={selectedShippingId}
        onClose={() => setCartOpen(false)}
        onUpdateQty={handleUpdateQty}
        onChangeSize={handleChangeSize}
        onRemove={handleRemoveFromCart}
        onApplyCoupon={(code, discount) => {
          setCouponCode(code);
          setCouponDiscount(discount);
        }}
        onSetShipping={(quote, optionId) => {
          setShippingQuote(quote);
          setSelectedShippingId(optionId);
        }}
        onProceedCheckout={() => {
          setCartOpen(false);
          handleNavigate('checkout');
        }}
      />

      <PolicyModal
        title={policyModal.title}
        content={policyModal.content}
        onClose={() => setPolicyModal({ title: null, content: '' })}
      />

      {toast && (
        <div className="fixed top-20 right-5 z-50 bg-[#09090B] text-[#DFC487] border border-[#C5A059]/60 px-5 py-3 text-xs font-semibold shadow-xl animate-fade-in-up">
          {toast}
        </div>
      )}
    </div>
  );
}
