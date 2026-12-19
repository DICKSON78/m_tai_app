import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import api from '../api/client';
import Header from '../components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../constants/theme';
import { confirmAction, showMessage } from '../utils/dialog';

/**
 * Du4Me / Do for Me — assistant side (Req §5–6).
 * Locate the customer → they authorise → prepare a NEW order in this store → they confirm.
 */

type Status = 'REQUESTED' | 'AUTHORIZED' | 'ORDER_DRAFT' | 'SUBMITTED' | 'CLOSED' | 'EXPIRED' | 'REVOKED' | 'CONFIRMING';

interface Masked { name: string; city?: string | null; shop?: string | null; kind: 'customer' | 'shop' }
interface Line { product_id: number; product_unit_id?: number | null; name: string; unit_label?: string | null; quantity: number; unit_price: number; line_total: number }
interface Session {
  id: number;
  status: Status;
  shop: { id: number; name: string };
  customer: Masked;
  items: Line[];
  total: number | null;
  customer_note?: string | null;
  payment_method?: string | null;
  delivery_address?: string | null;
  notes?: string | null;
  code_expires_at?: string | null;
  expires_at?: string | null;
  close_reason?: string | null;
  order_id?: number | null;
  created_at: string;
}
interface Unit { id: number; unit_label: string; price: number | string; is_default?: boolean }
interface Product { id: number; name: string; selling_price: number; unit?: string | null; units?: Unit[] }
interface Shop { id: number; name: string }

const OPEN: Status[] = ['REQUESTED', 'AUTHORIZED', 'ORDER_DRAFT', 'SUBMITTED', 'CONFIRMING'];
const money = (n: number | string | null | undefined) => `TZS ${Math.round(Number(n || 0)).toLocaleString()}`;
const errMsg = (e: any, fallback: string) =>
  e?.response?.data?.message || (e?.response?.data?.errors ? Object.values(e.response.data.errors).flat()[0] : null) || fallback;

function minutesLeft(iso?: string | null) {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.max(0, Math.ceil(ms / 60000));
}

const STATUS_LABEL: Record<string, string> = {
  REQUESTED: 'Waiting for approval',
  AUTHORIZED: 'Authorized',
  ORDER_DRAFT: 'Preparing order',
  SUBMITTED: 'Waiting for customer to confirm',
  CONFIRMING: 'Confirming…',
  CLOSED: 'Order placed',
  EXPIRED: 'Expired',
  REVOKED: 'Closed',
};

export default function AssistOrderScreen() {
  const params = useLocalSearchParams<{ session?: string }>();
  const [shops, setShops] = useState<Shop[]>([]);
  const [shopId, setShopId] = useState<number | null>(null);
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<Masked | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [recent, setRecent] = useState<Session[]>([]);
  const [busy, setBusy] = useState(false);

  const loadRecent = useCallback(async () => {
    try {
      const r = await api.get('/assisted-sessions');
      setRecent(r.data?.data ?? []);
    } catch {}
  }, []);

  useEffect(() => {
    api.get('/assisted-sessions/shops').then((r) => {
      const list: Shop[] = r.data?.data ?? [];
      setShops(list);
      if (list.length) setShopId(list[0].id);
    }).catch(() => {});
    void loadRecent();
  }, [loadRecent]);

  // Opened from a notification.
  useEffect(() => {
    if (!params.session) return;
    api.get(`/assisted-sessions/${params.session}`).then((r) => setSession(r.data?.data ?? null)).catch(() => {});
  }, [params.session]);

  // Poll while waiting on the customer (in-app approval or confirmation).
  const sessionRef = useRef(session);
  sessionRef.current = session;
  useEffect(() => {
    if (!session || !['REQUESTED', 'SUBMITTED', 'CONFIRMING'].includes(session.status)) return;
    const t = setInterval(async () => {
      const s = sessionRef.current;
      if (!s) return;
      try {
        const r = await api.get(`/assisted-sessions/${s.id}`);
        setSession(r.data?.data ?? s);
      } catch {}
    }, 5000);
    return () => clearInterval(t);
  }, [session?.id, session?.status]);

  const find = async () => {
    if (!shopId || !code.trim()) return;
    setBusy(true);
    setPreview(null);
    try {
      const r = await api.post('/assisted-sessions/lookup', { business_id: shopId, code: code.trim() });
      setPreview(r.data?.data ?? null);
    } catch (e) {
      showMessage('Not found', errMsg(e, 'Check the Customer ID or Shop ID.'), undefined, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const request = async () => {
    setBusy(true);
    try {
      const r = await api.post('/assisted-sessions', { business_id: shopId, code: code.trim() });
      setSession(r.data?.data);
      setPreview(null);
      setCode('');
      void loadRecent();
    } catch (e) {
      showMessage('Could not send request', errMsg(e, 'Please try again.'), undefined, { tone: 'error' });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setSession(null);
    void loadRecent();
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Du4Me" subtitle="Prepare an order for a customer" onBack={() => (session ? reset() : router.back())} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: SPACING.md, paddingBottom: 120 }} keyboardShouldPersistTaps="handled">
          {!session ? (
            <StartView
              shops={shops}
              shopId={shopId}
              setShopId={setShopId}
              code={code}
              setCode={(v) => { setCode(v); setPreview(null); }}
              preview={preview}
              busy={busy}
              onFind={find}
              onRequest={request}
              recent={recent}
              onOpen={setSession}
            />
          ) : (
            <SessionView session={session} setSession={setSession} onDone={reset} />
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function StartView(props: {
  shops: Shop[]; shopId: number | null; setShopId: (id: number) => void;
  code: string; setCode: (v: string) => void; preview: Masked | null; busy: boolean;
  onFind: () => void; onRequest: () => void; recent: Session[]; onOpen: (s: Session) => void;
}) {
  const { shops, shopId, setShopId, code, setCode, preview, busy, onFind, onRequest, recent, onOpen } = props;
  return (
    <>
      <View style={styles.infoCard}>
        <MaterialIcons name="support-agent" size={22} color={COLORS.primaryDark} />
        <Text style={styles.infoText}>
          Du4Me is not a login. The customer approves this one order in their own M-TAI app, then confirms the final items and total.
        </Text>
      </View>

      {shops.length > 1 ? (
        <>
          <Text style={styles.label}>Selling shop</Text>
          <View style={styles.chips}>
            {shops.map((s) => (
              <TouchableOpacity key={s.id} onPress={() => setShopId(s.id)} style={[styles.chip, shopId === s.id && styles.chipOn]}>
                <Text style={[styles.chipText, shopId === s.id && styles.chipTextOn]}>{s.name}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      ) : null}
      {shops.length === 0 ? <Text style={styles.muted}>Du4Me is available to staff of an active shop.</Text> : null}

      <Text style={styles.label}>Customer ID or Shop ID</Text>
      <View style={styles.row}>
        <TextInput
          value={code}
          onChangeText={setCode}
          placeholder="e.g. CTVK-000123"
          autoCapitalize="characters"
          style={[styles.input, { flex: 1 }]}
          testID="du4me-code"
          placeholderTextColor={COLORS.gray[400]}
        />
        <TouchableOpacity style={styles.btnSecondary} onPress={onFind} disabled={busy || !code.trim() || !shopId} testID="du4me-find">
          <Text style={styles.btnSecondaryText}>Find</Text>
        </TouchableOpacity>
      </View>

      {preview ? (
        <View style={styles.card} testID="du4me-preview">
          <View style={styles.row}>
            <View style={styles.avatar}><MaterialIcons name={preview.kind === 'shop' ? 'storefront' : 'person'} size={22} color={COLORS.primaryDark} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{preview.name}</Text>
              <Text style={styles.muted}>{[preview.shop, preview.city].filter(Boolean).join(' · ') || 'M-TAI customer'}</Text>
            </View>
          </View>
          <Text style={[styles.muted, { marginTop: 8 }]}>Confirm with the customer that this is them before sending the request.</Text>
          <TouchableOpacity style={[styles.btnPrimary, { marginTop: 12 }]} onPress={onRequest} disabled={busy} testID="du4me-request">
            {busy ? <ActivityIndicator color={COLORS.secondary} /> : <Text style={styles.btnPrimaryText}>Send authorization request</Text>}
          </TouchableOpacity>
        </View>
      ) : null}

      {recent.length ? <Text style={[styles.label, { marginTop: SPACING.lg }]}>Recent</Text> : null}
      {recent.map((s) => (
        <TouchableOpacity key={s.id} style={styles.card} onPress={() => onOpen(s)}>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{s.customer?.name}</Text>
              <Text style={styles.muted}>{s.shop?.name} · {new Date(s.created_at).toLocaleString()}</Text>
            </View>
            <StatusPill status={s.status} />
          </View>
        </TouchableOpacity>
      ))}
    </>
  );
}

function StatusPill({ status }: { status: Status }) {
  const open = OPEN.includes(status);
  const ok = status === 'CLOSED';
  return (
    <View style={[styles.pill, { backgroundColor: ok ? COLORS.teal[50] : open ? '#FEF3C7' : COLORS.gray[100] }]}>
      <Text style={[styles.pillText, { color: ok ? COLORS.primaryDark : open ? '#92400E' : COLORS.gray[600] }]}>{STATUS_LABEL[status] ?? status}</Text>
    </View>
  );
}

function SessionView({ session, setSession, onDone }: { session: Session; setSession: (s: Session) => void; onDone: () => void }) {
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<any>, fail: string) => {
    setBusy(true);
    try {
      const r = await fn();
      if (r?.data?.data) setSession(r.data.data);
      return r;
    } catch (e) {
      showMessage(fail, errMsg(e, 'Please try again.'), undefined, { tone: 'error' });
      return null;
    } finally {
      setBusy(false);
    }
  };

  const cancel = () =>
    confirmAction('Close this Du4Me session?', 'The customer will need to authorize again for a new order.', async () => {
      await act(() => api.post(`/assisted-sessions/${session.id}/cancel`), 'Could not close');
      onDone();
    }, 'Close session', true, { icon: 'support-agent' });

  const header = (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.avatar}><MaterialIcons name={session.customer?.kind === 'shop' ? 'storefront' : 'person'} size={22} color={COLORS.primaryDark} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.name}>{session.customer?.name}</Text>
          <Text style={styles.muted}>{[session.customer?.city, session.shop?.name].filter(Boolean).join(' · ')}</Text>
        </View>
        <StatusPill status={session.status} />
      </View>
    </View>
  );

  if (session.status === 'REQUESTED') {
    const left = minutesLeft(session.code_expires_at);
    return (
      <>
        {header}
        <View style={styles.card}>
          <ActivityIndicator color={COLORS.primaryDark} />
          <Text style={[styles.title, { textAlign: 'center', marginTop: 8 }]}>Waiting for the customer to approve</Text>
          <Text style={[styles.muted, { textAlign: 'center' }]}>
            They can tap Approve in their M-TAI app, or read you the 6-digit code shown there.{left != null ? ` Code valid for ${left} min.` : ''}
          </Text>
          <TextInput
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, '').slice(0, 6))}
            placeholder="••••••"
            keyboardType="number-pad"
            style={[styles.input, styles.otp]}
            testID="du4me-otp"
            placeholderTextColor={COLORS.gray[300]}
          />
          <TouchableOpacity
            style={[styles.btnPrimary, otp.length !== 6 && { opacity: 0.5 }]}
            disabled={busy || otp.length !== 6}
            onPress={() => act(() => api.post(`/assisted-sessions/${session.id}/verify`, { code: otp }), 'Code not accepted').then(() => setOtp(''))}
            testID="du4me-verify"
          >
            <Text style={styles.btnPrimaryText}>Verify code</Text>
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={cancel} style={styles.linkBtn}><Text style={styles.linkDanger}>Cancel request</Text></TouchableOpacity>
      </>
    );
  }

  if (session.status === 'AUTHORIZED' || session.status === 'ORDER_DRAFT') {
    return (
      <>
        {header}
        <DraftEditor session={session} setSession={setSession} busy={busy} act={act} />
        <TouchableOpacity onPress={cancel} style={styles.linkBtn}><Text style={styles.linkDanger}>Close session</Text></TouchableOpacity>
      </>
    );
  }

  if (session.status === 'SUBMITTED' || session.status === 'CONFIRMING') {
    return (
      <>
        {header}
        <Summary session={session} />
        <View style={styles.card}>
          <ActivityIndicator color={COLORS.primaryDark} />
          <Text style={[styles.muted, { textAlign: 'center', marginTop: 8 }]}>
            Sent. The customer reviews the items and total in their app. Nothing is ordered until they confirm.
          </Text>
        </View>
        <TouchableOpacity onPress={cancel} style={styles.linkBtn}><Text style={styles.linkDanger}>Close session</Text></TouchableOpacity>
      </>
    );
  }

  const placed = session.status === 'CLOSED';
  return (
    <>
      {header}
      {placed ? <Summary session={session} /> : null}
      <View style={[styles.card, { alignItems: 'center' }]} testID="du4me-final">
        <MaterialIcons name={placed ? 'check-circle' : 'info-outline'} size={40} color={placed ? COLORS.primaryDark : COLORS.gray[400]} />
        <Text style={[styles.title, { marginTop: 8 }]}>{placed ? 'Order placed' : STATUS_LABEL[session.status]}</Text>
        <Text style={[styles.muted, { textAlign: 'center' }]}>
          {placed
            ? 'The customer confirmed. Your Du4Me access has ended; the order now follows the normal shop workflow.'
            : 'This session is closed. A new order needs a new authorization from the customer.'}
        </Text>
        <TouchableOpacity style={[styles.btnPrimary, { marginTop: 12, alignSelf: 'stretch' }]} onPress={onDone}>
          <Text style={styles.btnPrimaryText}>Start a new Du4Me</Text>
        </TouchableOpacity>
      </View>
    </>
  );
}

function Summary({ session }: { session: Session }) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Order</Text>
      {session.items.map((l, i) => (
        <View key={i} style={styles.lineRow}>
          <Text style={styles.lineName} numberOfLines={1}>{l.quantity} × {l.name}{l.unit_label ? ` (${l.unit_label})` : ''}</Text>
          <Text style={styles.lineAmt}>{money(l.line_total)}</Text>
        </View>
      ))}
      <View style={[styles.lineRow, styles.totalRow]}>
        <Text style={styles.totalLabel}>Total</Text>
        <Text style={styles.totalAmt}>{money(session.total)}</Text>
      </View>
    </View>
  );
}

type Pick = { product: Product; unitId: number | null; qty: number };

function DraftEditor({ session, busy, act }: {
  session: Session; setSession: (s: Session) => void; busy: boolean;
  act: (fn: () => Promise<any>, fail: string) => Promise<any>;
}) {
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState('');
  const [picks, setPicks] = useState<Record<number, Pick>>({});
  const [payment, setPayment] = useState(session.payment_method || 'cash');
  const [address, setAddress] = useState(session.delivery_address || '');
  const [notes, setNotes] = useState(session.notes || '');

  useEffect(() => {
    const t = setTimeout(() => {
      api.get(`/public/shops/${session.shop.id}/products`, { params: { search: search || undefined, per_page: 50 } })
        .then((r) => {
          const list: Product[] = r.data?.data ?? [];
          setProducts(list);
          // Restore an existing draft once the catalogue is known.
          setPicks((cur) => {
            if (Object.keys(cur).length || !session.items?.length) return cur;
            const next: Record<number, Pick> = {};
            session.items.forEach((l) => {
              const p = list.find((x) => x.id === l.product_id) ?? ({ id: l.product_id, name: l.name, selling_price: l.unit_price } as Product);
              next[l.product_id] = { product: p, unitId: l.product_unit_id ?? null, qty: l.quantity };
            });
            return next;
          });
        })
        .catch(() => setProducts([]));
    }, 300);
    return () => clearTimeout(t);
  }, [search, session.shop.id]);

  const priceOf = (p: Product, unitId: number | null) => {
    const u = p.units?.find((x) => x.id === unitId) ?? p.units?.find((x) => x.is_default) ?? p.units?.[0];
    return Number(u ? u.price : p.selling_price);
  };

  const setQty = (p: Product, qty: number) =>
    setPicks((cur) => {
      const next = { ...cur };
      if (qty <= 0) delete next[p.id];
      else next[p.id] = { product: p, unitId: cur[p.id]?.unitId ?? (p.units?.find((u) => u.is_default)?.id ?? p.units?.[0]?.id ?? null), qty };
      return next;
    });

  const list = Object.values(picks);
  const total = useMemo(() => list.reduce((s, x) => s + priceOf(x.product, x.unitId) * x.qty, 0), [picks]);
  const left = minutesLeft(session.expires_at);

  const send = async () => {
    const items = list.map((x) => ({ product_id: x.product.id, product_unit_id: x.unitId, quantity: x.qty }));
    const saved = await act(() => api.put(`/assisted-sessions/${session.id}/draft`, {
      items, payment_method: payment, delivery_address: address || null, notes: notes || null,
    }), 'Could not save the order');
    if (saved) await act(() => api.post(`/assisted-sessions/${session.id}/submit`), 'Could not send to customer');
  };

  return (
    <>
      {session.customer_note ? (
        <View style={[styles.infoCard, { backgroundColor: '#FEF3C7' }]}>
          <MaterialIcons name="chat-bubble-outline" size={20} color="#92400E" />
          <Text style={[styles.infoText, { color: '#92400E' }]}>Customer asked: {session.customer_note}</Text>
        </View>
      ) : null}
      {left != null ? <Text style={styles.muted}>Authorized · {left} min left to prepare this order</Text> : null}

      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={`Search ${session.shop.name} products`}
        style={[styles.input, { marginTop: SPACING.sm }]}
        testID="du4me-search"
        placeholderTextColor={COLORS.gray[400]}
      />
      {products.map((p) => {
        const pick = picks[p.id];
        return (
          <View key={p.id} style={styles.productRow} testID="du4me-product">
            <View style={{ flex: 1 }}>
              <Text style={styles.name} numberOfLines={1}>{p.name}</Text>
              <Text style={styles.price}>{money(priceOf(p, pick?.unitId ?? null))}{!p.units?.length && p.unit ? ` / ${p.unit}` : ''}</Text>
              {p.units && p.units.length > 1 ? (
                <View style={[styles.chips, { marginTop: 4 }]}>
                  {p.units.map((u) => {
                    const on = (pick?.unitId ?? p.units!.find((x) => x.is_default)?.id ?? p.units![0].id) === u.id;
                    return (
                      <TouchableOpacity key={u.id} style={[styles.chipSm, on && styles.chipOn]}
                        onPress={() => setPicks((cur) => ({ ...cur, [p.id]: { product: p, unitId: u.id, qty: cur[p.id]?.qty ?? 1 } }))}>
                        <Text style={[styles.chipText, on && styles.chipTextOn]}>{u.unit_label}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              ) : null}
            </View>
            <View style={styles.stepper}>
              <TouchableOpacity onPress={() => setQty(p, (pick?.qty ?? 0) - 1)} style={styles.stepBtn}><MaterialIcons name="remove" size={18} color={COLORS.secondary} /></TouchableOpacity>
              <Text style={styles.qty}>{pick?.qty ?? 0}</Text>
              <TouchableOpacity onPress={() => setQty(p, (pick?.qty ?? 0) + 1)} style={styles.stepBtn} testID="du4me-add"><MaterialIcons name="add" size={18} color={COLORS.secondary} /></TouchableOpacity>
            </View>
          </View>
        );
      })}

      <Text style={styles.label}>Payment</Text>
      <View style={styles.chips}>
        {[['cash', 'Cash'], ['mobile_money', 'Mobile money'], ['bank_transfer', 'Bank']].map(([k, l]) => (
          <TouchableOpacity key={k} onPress={() => setPayment(k)} style={[styles.chip, payment === k && styles.chipOn]}>
            <Text style={[styles.chipText, payment === k && styles.chipTextOn]}>{l}</Text>
          </TouchableOpacity>
        ))}
      </View>
      <Text style={styles.label}>Delivery address (optional)</Text>
      <TextInput value={address} onChangeText={setAddress} style={styles.input} placeholder="Street, area, city" placeholderTextColor={COLORS.gray[400]} />
      <Text style={styles.label}>Notes (optional)</Text>
      <TextInput value={notes} onChangeText={setNotes} style={[styles.input, { minHeight: 60 }]} multiline placeholder="e.g. order received on WhatsApp" placeholderTextColor={COLORS.gray[400]} />

      <View style={[styles.card, { marginTop: SPACING.md }]}>
        <View style={styles.lineRow}>
          <Text style={styles.totalLabel}>{list.length} item{list.length === 1 ? '' : 's'}</Text>
          <Text style={styles.totalAmt}>{money(total)}</Text>
        </View>
        <TouchableOpacity
          style={[styles.btnPrimary, { marginTop: 10 }, (!list.length || busy) && { opacity: 0.5 }]}
          disabled={!list.length || busy}
          onPress={send}
          testID="du4me-submit"
        >
          {busy ? <ActivityIndicator color={COLORS.secondary} /> : <Text style={styles.btnPrimaryText}>Send to customer to confirm</Text>}
        </TouchableOpacity>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  infoCard: { flexDirection: 'row', gap: 10, backgroundColor: COLORS.teal[50], borderRadius: RADIUS.md, padding: SPACING.md, marginBottom: SPACING.md },
  infoText: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.secondary, lineHeight: 18 },
  label: { fontFamily: FONTS.semibold, fontSize: 13, color: COLORS.gray[600], marginTop: SPACING.md, marginBottom: 6 },
  input: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.gray[200], borderRadius: RADIUS.md, paddingHorizontal: 14, paddingVertical: 12, fontFamily: FONTS.regular, fontSize: 14, color: COLORS.secondary },
  otp: { textAlign: 'center', fontSize: 26, letterSpacing: 10, fontFamily: FONTS.bold, marginVertical: SPACING.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  card: { backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: SPACING.md, marginTop: SPACING.sm, ...SHADOWS.sm },
  avatar: { width: 42, height: 42, borderRadius: 21, backgroundColor: COLORS.teal[50], alignItems: 'center', justifyContent: 'center' },
  name: { fontFamily: FONTS.semibold, fontSize: 15, color: COLORS.secondary },
  title: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.secondary, marginBottom: 4 },
  muted: { fontFamily: FONTS.regular, fontSize: 12, color: COLORS.gray[500], marginTop: 2 },
  price: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.primaryDark, marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white },
  chipSm: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full, borderWidth: 1, borderColor: COLORS.gray[200], backgroundColor: COLORS.white },
  chipOn: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontFamily: FONTS.medium, fontSize: 12, color: COLORS.gray[600] },
  chipTextOn: { color: COLORS.secondary },
  pill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  pillText: { fontFamily: FONTS.semibold, fontSize: 11 },
  btnPrimary: { backgroundColor: COLORS.primary, borderRadius: RADIUS.md, paddingVertical: 14, alignItems: 'center' },
  btnPrimaryText: { fontFamily: FONTS.bold, fontSize: 14, color: COLORS.secondary },
  btnSecondary: { backgroundColor: COLORS.secondary, borderRadius: RADIUS.md, paddingVertical: 13, paddingHorizontal: 18 },
  btnSecondaryText: { fontFamily: FONTS.semibold, color: COLORS.white },
  linkBtn: { alignItems: 'center', paddingVertical: SPACING.md },
  linkDanger: { fontFamily: FONTS.semibold, color: COLORS.error },
  productRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.white, borderRadius: RADIUS.md, padding: 12, marginTop: 8, ...SHADOWS.sm },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, backgroundColor: COLORS.gray[100], alignItems: 'center', justifyContent: 'center' },
  qty: { minWidth: 22, textAlign: 'center', fontFamily: FONTS.bold, fontSize: 15, color: COLORS.secondary },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4, gap: 8 },
  lineName: { flex: 1, fontFamily: FONTS.regular, fontSize: 13, color: COLORS.secondary },
  lineAmt: { fontFamily: FONTS.medium, fontSize: 13, color: COLORS.secondary },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.gray[100], marginTop: 6, paddingTop: 8 },
  totalLabel: { fontFamily: FONTS.semibold, fontSize: 14, color: COLORS.gray[600] },
  totalAmt: { fontFamily: FONTS.bold, fontSize: 16, color: COLORS.secondary },
});
