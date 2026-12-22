import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useFabScroll } from '../../../../src/components/fab/fabStore';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../../../../src/api/client';
import Card from '../../../../src/components/Card';
import Header from '../../../../src/components/Header';
import { COLORS, FONTS, RADIUS, SHADOWS, SPACING } from '../../../../src/constants/theme';
import Gradient from '../../../../src/components/transport/Gradient';
import { THEME_GRADIENT } from '../../../../src/components/Header';
import CrudSheet, { AddFab, type FieldDef, type Option, type Values } from '../../../../src/components/crud/CrudSheet';
import { accountOptions, safe } from '../../../../src/api/manageOptions';
import BottomSheet from '../../../../src/components/BottomSheet';
import Button from '../../../../src/components/Button';
import { appAlert } from '../../../../src/utils/dialog';
import {
  DetailBody,
  DetailCard,
  FeedbackStrip,
  InfoRow,
  ItemLine,
  Ledger,
  SheetIcon,
  SheetIconButton,
  StatusHeader,
} from '../../../../src/components/details/DetailKit';

interface Account {
  id: number;
  name: string;
  code: string;
  type: string;
  balance: number;
  raw?: any;
}

interface JournalEntry {
  id: number;
  date: string;
  description: string;
  reference?: string;
  total_debit: number;
  total_credit: number;
  raw?: any;
}

interface FinanceSummary {
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
}

function extractErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === 'object') {
    const response = (error as { response?: { data?: unknown } }).response;
    const data = response?.data;
    if (typeof data === 'string' && data.length > 0) return data;
    const message = (data as { message?: string } | undefined)?.message;
    if (message) return message;
  }
  return fallback;
}

function extractArray(body: unknown): unknown[] {
  if (!body || typeof body !== 'object') return [];
  const b = body as Record<string, unknown>;
  const inner = b.data;
  if (inner && typeof inner === 'object') {
    const innerB = inner as Record<string, unknown>;
    if (Array.isArray(innerB.data)) return innerB.data;
    if (Array.isArray(inner)) return inner;
  }
  if (Array.isArray(b)) return b;
  return [];
}

function normalizeAccount(raw: unknown): Account | null {
  if (!raw || typeof raw !== 'object') return null;
  const a = raw as Record<string, unknown>;
  return {
    id: Number(a.id ?? 0),
    name: String(a.name ?? 'Unknown'),
    code: String(a.code ?? ''),
    type: String(a.type ?? a.account_type ?? '').toLowerCase(),
    balance: Number(a.balance ?? a.current_balance ?? 0),
    raw: a,
  };
}

function normalizeEntry(raw: unknown): JournalEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const e = raw as Record<string, unknown>;
  return {
    id: Number(e.id ?? 0),
    date: String(e.date ?? e.entry_date ?? e.created_at ?? ''),
    description: String(e.description ?? e.narration ?? ''),
    reference: e.reference ? String(e.reference) : undefined,
    total_debit: Number(e.total_debit ?? e.debit ?? 0),
    total_credit: Number(e.total_credit ?? e.credit ?? 0),
    raw: e,
  };
}

function formatTZS(amount: number): string {
  const rounded = Math.round(amount);
  const withSeparators = rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `TZS ${withSeparators}`;
}

function formatDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  asset: 'Assets',
  liability: 'Liabilities',
  equity: 'Equity',
  revenue: 'Revenue',
  expense: 'Expenses',
};

const ACCOUNT_TYPE_STYLES: Record<
  string,
  { icon: keyof typeof MaterialIcons.glyphMap; bg: string; text: string }
> = {
  asset: { icon: 'account-balance', bg: COLORS.teal[50], text: COLORS.primaryDark },
  liability: { icon: 'credit-card', bg: COLORS.red[100], text: COLORS.red[700] },
  equity: { icon: 'pie-chart', bg: COLORS.teal[100] ?? COLORS.teal[50], text: COLORS.primaryDark },
  revenue: { icon: 'trending-up', bg: COLORS.green[100], text: COLORS.green[700] },
  expense: { icon: 'payments', bg: COLORS.red[50], text: COLORS.red[700] },
};

const ACCOUNT_TYPES: Option[] = [
  { value: 'asset', label: 'Asset' },
  { value: 'liability', label: 'Liability' },
  { value: 'equity', label: 'Equity' },
  { value: 'revenue', label: 'Revenue' },
  { value: 'expense', label: 'Expense' },
];

const ACTIVE_OPTIONS: Option[] = [
  { value: 1, label: 'Active' },
  { value: 0, label: 'Inactive' },
];

type SheetKind = 'account' | 'journal';

export default function OwnerFinanceScreen() {
  const fabScroll = useFabScroll();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [entries, setEntries] = useState<JournalEntry[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState<{ kind: SheetKind; record?: any } | null>(null);
  // A posted journal entry opens in a read-only detail sheet.
  const [entry, setEntry] = useState<any | null>(null);
  const [accountOpts, setAccountOpts] = useState<Option[]>([]);

  useEffect(() => {
    if (sheet?.kind === 'journal' && !sheet.record) void safe(accountOptions).then(setAccountOpts);
  }, [sheet]);

  const fetchData = useCallback(async () => {
    setError(null);
    try {
      const [accountsRes, entriesRes] = await Promise.allSettled([
        api.get('/owner/finance/accounts'),
        api.get('/owner/finance/journal'),
      ]);

      if (accountsRes.status === 'fulfilled') {
        const raw = extractArray(accountsRes.value.data);
        setAccounts(raw.map(normalizeAccount).filter(Boolean) as Account[]);
      } else {
        setAccounts([]);
      }

      if (entriesRes.status === 'fulfilled') {
        const raw = extractArray(entriesRes.value.data);
        setEntries(raw.map(normalizeEntry).filter(Boolean) as JournalEntry[]);
      } else {
        setEntries([]);
      }

      if (accountsRes.status === 'rejected' && entriesRes.status === 'rejected') {
        setError(
          extractErrorMessage(accountsRes.reason, 'Could not load finance data.')
        );
      }
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not load finance data.'));
    }
  }, []);

  useEffect(() => {
    fetchData().finally(() => setInitialLoading(false));
  }, [fetchData]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  }, [fetchData]);

  const summary = useMemo<FinanceSummary>(() => {
    const totals: Record<string, number> = {};
    for (const acct of accounts) {
      totals[acct.type] = (totals[acct.type] ?? 0) + acct.balance;
    }
    return {
      totalAssets: totals.asset ?? 0,
      totalLiabilities: totals.liability ?? 0,
      totalEquity: totals.equity ?? 0,
    };
  }, [accounts]);

  const groupedAccounts = useMemo(() => {
    const groups: Record<string, Account[]> = {};
    for (const acct of accounts) {
      const key = acct.type;
      if (!groups[key]) groups[key] = [];
      groups[key].push(acct);
    }
    return groups;
  }, [accounts]);

  const sheetConfig = (() => {
    if (!sheet) return null;
    const r = sheet.record;
    if (sheet.kind === 'account') {
      const fields: FieldDef[] = [
        { key: 'code', label: 'Code', type: 'text', required: true, icon: 'tag', only: 'create', placeholder: 'e.g. 1010' },
        { key: 'name', label: 'Account name', type: 'text', required: true, icon: 'account-balance' },
        { key: 'type', label: 'Type', type: 'select', options: ACCOUNT_TYPES, required: true, only: 'create' },
        { key: 'sub_type', label: 'Sub type', type: 'text', icon: 'label', only: 'create' },
        { key: 'opening_balance', label: 'Opening balance (TZS)', type: 'number', icon: 'payments' },
        { key: 'is_active', label: 'Status', type: 'select', options: ACTIVE_OPTIONS, only: 'edit' },
        { key: 'description', label: 'Description', type: 'multiline' },
      ];
      return {
        title: r ? 'Edit account' : 'New account',
        subtitle: r ? `${r.code} · ${String(r.type ?? '').toUpperCase()}` : 'Chart of accounts',
        icon: 'account-balance' as const,
        fields,
        initial: r ? { ...r, is_active: r.is_active === false || r.is_active === 0 ? 0 : 1 } : { type: 'asset' },
        submit: (v: Values) =>
          r
            ? api.put(`/owner/finance/accounts/${r.id}`, { ...v, is_active: v.is_active == null ? undefined : !!Number(v.is_active) })
            : api.post('/owner/finance/accounts', v),
        remove: r ? () => api.delete(`/owner/finance/accounts/${r.id}`) : undefined,
      };
    }
    if (r) {
      return {
        title: r.description || 'Journal entry',
        subtitle: [formatDate(r.date ?? r.entry_date ?? ''), r.reference].filter(Boolean).join(' · '),
        icon: 'receipt-long' as const,
        fields: [] as FieldDef[],
        initial: r,
        readOnly: true,
        submit: async () => undefined,
        remove: () => api.delete(`/owner/finance/journal/${r.id}`),
      };
    }
    const fields: FieldDef[] = [
      { key: 'date', label: 'Date', type: 'date', required: true },
      { key: 'description', label: 'Description', type: 'text', required: true, icon: 'notes' },
      { key: 'reference', label: 'Reference', type: 'text', icon: 'tag' },
      {
        key: 'lines',
        label: 'Lines (debits must equal credits)',
        type: 'lines',
        minRows: 2,
        addLabel: 'Add line',
        columns: [
          { key: 'account_id', label: 'Account', type: 'picker', options: accountOpts },
          { key: 'debit', label: 'Debit', type: 'number' },
          { key: 'credit', label: 'Credit', type: 'number' },
        ],
      },
    ];
    return {
      title: 'New journal entry',
      subtitle: 'Double-entry transaction',
      icon: 'post-add' as const,
      fields,
      initial: {},
      submit: (v: Values) => api.post('/owner/finance/journal', v),
      remove: undefined,
    };
  })();


  if (initialLoading) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <Header title="Finance" onBack={() => router.back()} />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={COLORS.primary} />
          <Text style={styles.loadingText}>Loading finance data…</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <Header title="Finance" subtitle="Financial overview" onBack={() => router.back()} />
      <ScrollView
        {...fabScroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {error ? (
          <View style={styles.errorBanner}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        <View style={styles.heroCard}>

          <Gradient colors={THEME_GRADIENT} angle="diagonal" />
          <View style={styles.heroCircleOne} />
          <View style={styles.heroCircleTwo} />
          <View style={styles.heroTopRow}>
            <Text style={styles.heroLabel}>TOTAL EQUITY</Text>
            <MaterialIcons name="verified-user" size={16} color="rgba(255,255,255,0.9)" />
          </View>
          <Text
            style={styles.heroBalance}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.5}
          >
            {formatTZS(summary.totalEquity)}
          </Text>

          <View style={styles.heroFlowRow}>
            <View style={styles.heroFlowItem}>
              <View style={[styles.heroFlowIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                <MaterialIcons name="north-east" size={18} color={COLORS.white} />
              </View>
              <View style={styles.heroFlowText}>
                <Text style={styles.heroFlowLabel}>Assets</Text>
                <Text style={styles.heroFlowValue} numberOfLines={1}>
                  {formatTZS(summary.totalAssets)}
                </Text>
              </View>
            </View>
            <View style={styles.heroStatDivider} />
            <View style={styles.heroFlowItem}>
              <View style={[styles.heroFlowIcon, { backgroundColor: 'rgba(255,255,255,0.18)' }]}>
                <MaterialIcons name="south-west" size={18} color={COLORS.white} />
              </View>
              <View style={styles.heroFlowText}>
                <Text style={styles.heroFlowLabel}>Liabilities</Text>
                <Text style={styles.heroFlowValue} numberOfLines={1}>
                  {formatTZS(summary.totalLiabilities)}
                </Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Transactions</Text>
          <Text style={styles.sectionCount}>{entries.length}</Text>
        </View>
        {entries.length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyText}>No journal entries recorded yet.</Text>
          </Card>
        ) : (
          <Card style={styles.listCard}>
            {entries.slice(0, 10).map((entry, index) => {
              const isOut = entry.total_debit > 0;
              return (
                <TouchableOpacity
                  key={entry.id}
                  activeOpacity={0.8}
                  testID="finance-entry"
                  onPress={() => setEntry(entry.raw)}
                  style={[styles.statementRow, index < Math.min(entries.length, 10) - 1 && styles.statementDivider]}
                >
                  <View style={[styles.statementIcon, isOut ? styles.statementIconOut : styles.statementIconIn]}>
                    <MaterialIcons
                      name={isOut ? 'arrow-upward' : 'arrow-downward'}
                      size={18}
                      color={isOut ? COLORS.red[700] : COLORS.primaryDark}
                    />
                  </View>
                  <View style={styles.statementInfo}>
                    <Text style={styles.statementDesc} numberOfLines={1}>
                      {entry.description || 'Journal entry'}
                    </Text>
                    <View style={styles.statementMeta}>
                      <Text style={styles.statementDate}>{formatDate(entry.date)}</Text>
                      {entry.reference ? (
                        <Text style={styles.statementRef}> · {entry.reference}</Text>
                      ) : null}
                    </View>
                  </View>
                  <Text style={[styles.statementAmount, isOut ? styles.amountOut : styles.amountIn]}>
                    {isOut ? '−' : '+'}
                    {formatTZS(Math.abs(isOut ? entry.total_debit : entry.total_credit))}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </Card>
        )}

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Account Balances</Text>
        </View>
        {Object.keys(groupedAccounts).length === 0 ? (
          <Card style={styles.emptyCard}>
            <Text style={styles.emptyText}>No accounts found.</Text>
          </Card>
        ) : (
          Object.entries(groupedAccounts).map(([type, accts]) => {
            const acctStyle = ACCOUNT_TYPE_STYLES[type] ?? {
              icon: 'account-balance' as const,
              bg: COLORS.gray[100],
              text: COLORS.gray[700],
            };
            const label = ACCOUNT_TYPE_LABELS[type] ?? type;
            return (
              <Card key={type} style={styles.groupCard}>
                <View style={styles.groupHeader}>
                  <View style={[styles.groupBadge, { backgroundColor: acctStyle.bg }]}>
                    <MaterialIcons name={acctStyle.icon} size={14} color={acctStyle.text} />
                    <Text style={[styles.groupBadgeText, { color: acctStyle.text }]}>{label}</Text>
                  </View>
                </View>
                {accts.map((a, idx) => (
                  <TouchableOpacity
                    key={a.id || idx}
                    activeOpacity={0.8}
                    testID="finance-account"
                    onPress={() => setSheet({ kind: 'account', record: a.raw })}
                    style={[styles.accountRow, idx < accts.length - 1 && styles.accountDivider]}
                  >
                    <View style={styles.accountInfo}>
                      {a.code ? <Text style={styles.accountCode}>{a.code}</Text> : null}
                      <Text style={styles.accountName} numberOfLines={1}>{a.name}</Text>
                    </View>
                    <Text style={[styles.accountBalance, { color: COLORS.text }]}>
                      {formatTZS(a.balance)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </Card>
            );
          })
        )}
      </ScrollView>
      <AddFab
        testID="finance-add"
        label={accounts.length === 0 ? 'New account' : 'New entry'}
        onPress={() => setSheet({ kind: accounts.length === 0 ? 'account' : 'journal' })}
      />
      {sheetConfig ? (
        <CrudSheet
          visible
          title={sheetConfig.title}
          subtitle={sheetConfig.subtitle}
          icon={sheetConfig.icon}
          fields={sheetConfig.fields}
          initial={sheetConfig.initial}
          isEdit={!!sheet?.record}
          hideSubmit={(sheetConfig as { readOnly?: boolean }).readOnly}
          deleteLabel={sheet?.kind === 'journal' ? 'Delete entry' : 'Delete account'}
          onSubmit={async (v) => {
            await sheetConfig.submit(v);
            setSheet(null);
            fetchData();
          }}
          onDelete={
            sheetConfig.remove
              ? async () => {
                  await sheetConfig.remove!();
                  setSheet(null);
                  fetchData();
                }
              : undefined
          }
          extraActions={
            sheet?.kind === 'journal' && !sheet.record
              ? [{ label: 'New account instead', icon: 'account-balance', tone: 'neutral', onPress: () => setSheet({ kind: 'account' }) }]
              : []
          }
          onClose={() => setSheet(null)}
        >
        </CrudSheet>
      ) : null}
      {(() => {
        const e = entry;
        const lines: any[] = e?.lines ?? [];
        const debit = lines.reduce((sum, l) => sum + (Number(l.debit) || 0), 0);
        const credit = lines.reduce((sum, l) => sum + (Number(l.credit) || 0), 0);
        const balanced = Math.abs(debit - credit) < 0.01;
        const posted = String(e?.status ?? 'posted').toLowerCase();
        return (
          <BottomSheet
            visible={!!e}
            onClose={() => setEntry(null)}
            title={e?.description || 'Journal entry'}
            subtitle={e ? [formatDate(e.date ?? e.entry_date ?? ''), e.reference].filter(Boolean).join(' · ') : undefined}
            leading={<SheetIcon icon="receipt-long" />}
            testID="journal-sheet"
            footer={
              e ? (
                <>
                  <SheetIconButton
                    icon="delete-outline"
                    tone="danger"
                    label="Delete entry"
                    testID="journal-delete"
                    onPress={() =>
                      appAlert('Delete journal entry?', 'Its lines will be removed from the ledger.', [
                        { text: 'Keep', style: 'cancel' },
                        {
                          text: 'Delete',
                          style: 'destructive',
                          onPress: async () => {
                            try {
                              await api.delete(`/owner/finance/journal/${e.id}`);
                              setEntry(null);
                              fetchData();
                            } catch (err: any) {
                              appAlert('Could not delete', err?.response?.data?.message || 'Please try again.');
                            }
                          },
                        },
                      ])
                    }
                  />
                  <Button title="Close" variant="outline" size="md" style={{ flex: 1 }} onPress={() => setEntry(null)} testID="journal-close" />
                </>
              ) : null
            }
          >
            {e ? (
              <DetailBody testID="journal-detail">
                <DetailCard>
                  <StatusHeader
                    label={posted.charAt(0).toUpperCase() + posted.slice(1)}
                    color={posted === 'posted' ? COLORS.success : COLORS.gray[500]}
                    amount={formatTZS(debit)}
                  />
                  <FeedbackStrip
                    icon={balanced ? 'check-circle' : 'error-outline'}
                    label="Debits and credits"
                    value={balanced ? 'Balanced' : `Off by ${formatTZS(Math.abs(debit - credit))}`}
                    color={balanced ? COLORS.success : COLORS.error}
                  />
                </DetailCard>
                <DetailCard title="Lines" right={`${lines.length}`}>
                  {lines.map((l, i) => {
                    const dr = Number(l.debit) || 0;
                    return (
                      <ItemLine
                        key={String(l.id ?? i)}
                        first={i === 0}
                        name={l.account ? l.account.name : `Account #${l.account_id}`}
                        sub={l.account?.code ? `${l.account.code}${l.description ? ` · ${l.description}` : ''}` : l.description}
                        amount={formatTZS(dr || Number(l.credit) || 0)}
                        note={dr ? 'Debit' : 'Credit'}
                        noteColor={dr ? COLORS.info : COLORS.primaryDark}
                      />
                    );
                  })}
                  <Ledger rows={[['Total debit', formatTZS(debit)], ['Total credit', formatTZS(credit)]]} totalLabel="Amount" total={formatTZS(debit)} />
                </DetailCard>
                <DetailCard title="Details">
                  <InfoRow icon="tag" label="Entry no." value={e.entry_number} />
                  <InfoRow icon="event" label="Date" value={formatDate(e.date ?? e.entry_date ?? '')} />
                  <InfoRow icon="link" label="Reference" value={e.reference} />
                  <InfoRow icon="notes" label="Description" value={e.description} />
                </DetailCard>
              </DetailBody>
            ) : null}
          </BottomSheet>
        );
      })()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  jTable: { borderRadius: RADIUS.lg, overflow: 'hidden', borderWidth: 1, borderColor: COLORS.gray[200] },
  jRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACING.sm, paddingVertical: 10 },
  jHead: { backgroundColor: '#073B35' },
  jHeadText: { color: COLORS.white, fontFamily: FONTS.semibold },
  jCell: { flex: 1, fontSize: FONTS.size.xs, color: COLORS.text, fontFamily: FONTS.regular },
  jNum: { textAlign: 'right' },
  safe: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: SPACING.md,
  },
  loadingText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  scrollContent: {
    padding: SPACING.md,
    paddingBottom: 190,
  },
  errorBanner: {
    backgroundColor: COLORS.red[100],
    borderRadius: RADIUS.md,
    paddingVertical: SPACING.sm,
    paddingHorizontal: SPACING.md,
    marginBottom: SPACING.md,
  },
  errorText: {
    color: COLORS.red[700],
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
  },
  heroCard: {
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primaryDark,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.lg,
    overflow: 'hidden',
    ...SHADOWS.md,
  },
  heroCircleOne: {
    position: 'absolute',
    width: 170,
    height: 170,
    borderRadius: 85,
    right: -50,
    top: -70,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  heroCircleTwo: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    right: 50,
    bottom: -40,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
  },
  heroBalance: {
    color: COLORS.white,
    fontSize: 34,
    fontFamily: FONTS.bold,
    marginTop: SPACING.xs,
  },
  heroFlowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.lg,
  },
  heroFlowItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  heroFlowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  heroFlowText: {
    flex: 1,
  },
  heroFlowLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.medium,
  },
  heroFlowValue: {
    color: COLORS.white,
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
    marginTop: 1,
  },
  heroStatDivider: {
    width: StyleSheet.hairlineWidth,
    height: 34,
    backgroundColor: 'rgba(255,255,255,0.25)',
    marginHorizontal: SPACING.sm,
  },
  listCard: {
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.md,
  },
  statementRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm + 2,
    paddingVertical: SPACING.sm + 4,
  },
  statementDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.gray[200],
  },
  statementIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statementIconIn: {
    backgroundColor: COLORS.teal[50],
  },
  statementIconOut: {
    backgroundColor: COLORS.red[100],
  },
  statementInfo: {
    flex: 1,
  },
  statementDesc: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
  },
  statementMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  statementDate: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  statementRef: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.regular,
    color: COLORS.gray[400],
  },
  statementAmount: {
    fontSize: FONTS.size.md,
    fontFamily: FONTS.bold,
  },
  amountIn: {
    color: COLORS.primaryDark,
  },
  amountOut: {
    color: COLORS.red[700],
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: SPACING.md + 4,
    marginBottom: SPACING.sm + 2,
  },
  sectionTitle: {
    fontSize: FONTS.size.lg,
    fontFamily: FONTS.bold,
    color: COLORS.text,
  },
  sectionCount: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
    color: COLORS.gray[400],
  },
  emptyCard: {
    paddingVertical: SPACING.lg,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.regular,
    color: COLORS.textLight,
  },
  groupCard: {
    marginBottom: SPACING.sm + 4,
  },
  groupHeader: {
    marginBottom: SPACING.sm,
  },
  groupBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs + 2,
    borderRadius: RADIUS.full,
    paddingVertical: SPACING.xs,
    paddingHorizontal: SPACING.sm + 4,
  },
  groupBadgeText: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.bold,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.sm,
  },
  accountDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.gray[200],
  },
  accountInfo: {
    flex: 1,
  },
  accountCode: {
    fontSize: FONTS.size.xs,
    fontFamily: FONTS.semibold,
    color: COLORS.textLight,
  },
  accountName: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.semibold,
    color: COLORS.text,
    marginTop: 1,
  },
  accountBalance: {
    fontSize: FONTS.size.sm,
    fontFamily: FONTS.bold,
  },
});