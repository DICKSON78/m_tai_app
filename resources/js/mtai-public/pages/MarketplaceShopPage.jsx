import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Share2, Store } from 'lucide-react';
import api from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { buildShopShareUrl } from '../../services/shopShare';

export default function MarketplaceShopPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const highlightedProductId = searchParams.get('product');
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [shop, setShop] = useState(null);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.get(`/public/shops/${id}`);
        setShop(res.data.data || res.data);
        const pres = await api.get(`/public/shops/${id}/products`, { params: { page: 1, per_page: 24 } });
        setProducts(pres.data.data || []);
      } catch (e) {
        console.error(e);
        setShop(null);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [id]);

  const handleShareShop = useCallback(async () => {
    const url = buildShopShareUrl(id);
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${shop?.business_name || 'M-TAI Shop'} — M-TAI`,
          text: `Browse products from ${shop?.business_name || 'this shop'} on M-TAI.`,
          url,
        });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      }
      setToast('Shop link copied');
      setTimeout(() => setToast(null), 2500);
    } catch {
      // ignore dismissed share dialog
    }
  }, [id, shop?.business_name]);

  const handleBuy = useCallback(async (product) => {
    const returnTo = `/marketplace/${id}?product=${product.id}`;
    if (!user) {
      navigate(`/register?redirect=${encodeURIComponent(returnTo)}`, {
        state: { from: returnTo, message: t('navbar.create_account_to_buy') },
      });
      return;
    }
    try {
      await api.post('/cart', { product_id: product.id, quantity: 1 });
      setToast(t('shop.add_to_cart'));
      setTimeout(() => setToast(null), 2500);
    } catch (e) {
      navigate(`/register?redirect=${encodeURIComponent(returnTo)}`);
    }
  }, [user, navigate, id, t]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-[#00D4AA]"></div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="py-24 px-6 bg-gray-50 min-h-[60vh] flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-2xl border border-gray-200 p-8 text-center shadow-sm">
          <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4 text-gray-400">
            <Store size={28} />
          </div>
          <h2 className="text-xl font-bold text-gray-900 mb-2">Shop Unavailable</h2>
          <p className="text-sm text-gray-500 mb-6">
            This shop is currently closed, suspended, or no longer publicly listed on M-TAI.
          </p>
          <Link to="/marketplace" className="inline-block px-6 py-3 bg-[#0A140C] text-white rounded-full text-sm font-bold hover:bg-black transition">
            {t('navbar.marketplace')}
          </Link>
        </div>
      </div>
    );
  }

  const returnShopPath = `/marketplace/${id}`;

  return (
    <div className="bg-gray-50 min-h-[60vh]">
      {toast && (
        <div className="fixed top-20 right-4 z-50 bg-[#0A140C] text-white px-6 py-3 rounded-xl shadow-lg text-sm">{toast}</div>
      )}
      <section className="bg-[#0A140C] py-16">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <Link to="/marketplace" className="text-white/50 text-sm hover:text-white">← {t('navbar.marketplace')}</Link>
            <h1 className="text-3xl font-black text-white mt-2">{shop.business_name}</h1>
            <p className="text-white/50 text-sm mt-1">
              {shop.code}
              {(shop.district || shop.region) ? ` · ${[shop.district, shop.region].filter(Boolean).join(', ')}` : ''}
              {` · ${t('navbar.view_only')}`}
            </p>
            {!user && (
              <div className="flex flex-wrap items-center gap-3 mt-4">
                <Link
                  to={`/register?redirect=${encodeURIComponent(returnShopPath)}`}
                  className="inline-block px-6 py-2.5 bg-gradient-to-r from-[#00D4AA] to-[#00B894] text-[#0A140C] text-sm font-bold rounded-full"
                >
                  {t('navbar.create_account_to_buy')}
                </Link>
                <Link
                  to={`/login?redirect=${encodeURIComponent(returnShopPath)}`}
                  className="inline-block px-5 py-2.5 border border-white/20 text-white text-sm font-semibold rounded-full hover:bg-white/10 transition"
                >
                  {t('common.login')}
                </Link>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleShareShop}
            className="self-start sm:self-center inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 text-white text-sm font-semibold hover:bg-white/20 transition"
          >
            <Share2 size={16} /> Share Shop
          </button>
        </div>
      </section>
      <section className="py-10">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {products.map((p) => {
            const isHighlighted = highlightedProductId && String(p.id) === String(highlightedProductId);
            return (
              <div
                key={p.id}
                className={`bg-white rounded-2xl overflow-hidden transition ${
                  isHighlighted ? 'border-2 border-[#00D4AA] shadow-md' : 'border border-gray-200'
                }`}
              >
                <div className="aspect-square bg-gray-100">
                  {p.image ? (
                    <img src={p.image_url || `/storage/${p.image}`} alt={p.name} className="w-full h-full object-cover" loading="lazy" />
                  ) : null}
                </div>
                <div className="p-4">
                  <h3 className="font-semibold text-gray-800 line-clamp-1">{p.name}</h3>
                  <p className="text-lg font-bold text-[#00B894] my-2">TZS {Number(p.selling_price || 0).toLocaleString()}</p>
                  <button onClick={() => handleBuy(p)} className="w-full py-2.5 bg-[#0A140C] text-white text-sm font-bold rounded-full hover:bg-black transition">
                    {user ? t('shop.add_to_cart') : t('navbar.create_account_to_buy')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {products.length === 0 && <p className="text-center text-gray-500 py-16">{t('table.no_data')}</p>}
      </section>
    </div>
  );
}
