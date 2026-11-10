import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { TransactionRow } from '../../components/cards/TransactionRow';
import {
  CategoryBreakdownList,
  IncomeExpenseBarChart,
} from '../../components/charts/FinanceCharts';
import {
  AppButton,
  BottomSheetModal,
  Card,
  DatePickerField,
  EmptyState,
  MoneyField,
  ProgressBar,
} from '../../components/common/UIPrimitives';
import { WorkspaceHeader } from '../../components/common/WorkspaceHeader';
import { DashboardSkeleton } from '../../components/skeletons/Skeleton';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import {
  getOpeningBalance,
  listEntities,
  setOpeningBalance,
} from '../../repositories/localRepository';
import {
  dailyBuckets,
  groupByDay,
  monthlyBuckets,
  summarize,
  totalsByCategory,
  weeklyBuckets,
} from '../../services/finance/aggregations';
import { listGoalsWithProgress } from '../../services/finance/financeService';
import { syncWorkspace } from '../../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import {
  endOfMonth,
  endOfWeek,
  formatDateLong,
  startOfMonth,
  startOfWeek,
  todayKey,
} from '../../utils/date';
import { formatMoney, progressPercent } from '../../utils/money';

type PeriodFilter = 'daily' | 'weekly' | 'monthly' | 'custom';

/**
 * Dashboard / Home screen (flow.md Section 12):
 *  - Financial summary: Total Income, Total Expense, Net Balance, Total Savings, Goals Progress.
 *  - Charts: Income vs Expense, Weekly comparison, Monthly comparison, Category breakdown.
 *  - Period filter: Daily, Weekly, Monthly, Custom date range.
 *  - Daily transaction summaries (clickable -> day detail) + Recent transactions.
 *  - Strictly scoped to the active workspace.
 */
export default function DashboardScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const googleEmail = useAppStore((s) => s.googleEmail);
  const needsSyncWarning = useAppStore((s) => s.needsSyncWarning);
  const showToast = useAppStore((s) => s.showToast);

  const today = todayKey();
  const [period, setPeriod] = useState<PeriodFilter>('monthly');
  const [chartTab, setChartTab] = useState<'period' | 'weekly' | 'monthly'>('period');
  const [catTab, setCatTab] = useState<'expense' | 'income'>('expense');
  const [customFrom, setCustomFrom] = useState<string>(startOfMonth(today));
  const [customTo, setCustomTo] = useState<string>(endOfMonth(today));
  const [refreshing, setRefreshing] = useState(false);
  const [openingModalOpen, setOpeningModalOpen] = useState(false);
  const [openingInput, setOpeningInput] = useState<number>(0);
  const [savingOpening, setSavingOpening] = useState(false);

  const wsId = activeWorkspace?.id ?? '';

  const { data, loading, reload } = useLiveQuery(
    async () => {
      if (!wsId) {
        return { transactions: [], categories: [], goals: [], openingBalance: 0 };
      }
      const [transactions, categories, goals, openingBalance] = await Promise.all([
        listEntities(wsId, 'transactions', 'DESC'),
        listEntities(wsId, 'categories', 'ASC'),
        listGoalsWithProgress(wsId),
        getOpeningBalance(wsId),
      ]);
      return { transactions, categories, goals, openingBalance };
    },
    [wsId],
    { transactions: [], categories: [], goals: [], openingBalance: 0 },
    ['transactions', 'categories', 'goals', 'aggregates', 'opening_balance'],
  );

  const range = useMemo(() => {
    if (period === 'daily') return { from: today, to: today };
    if (period === 'weekly') return { from: startOfWeek(today), to: endOfWeek(today) };
    if (period === 'monthly') return { from: startOfMonth(today), to: endOfMonth(today) };
    return { from: customFrom, to: customTo };
  }, [period, today, customFrom, customTo]);

  const filteredTx = useMemo(
    () =>
      data.transactions.filter(
        (t) => t.transactionDate >= range.from && t.transactionDate <= range.to,
      ),
    [data.transactions, range],
  );

  const summary = useMemo(() => summarize(filteredTx), [filteredTx]);
  const allTimeSummary = useMemo(() => summarize(data.transactions), [data.transactions]);
  const currentTotalBalance = useMemo(
    () => data.openingBalance + allTimeSummary.cashNet,
    [data.openingBalance, allTimeSummary],
  );
  const dayGroups = useMemo(() => groupByDay(filteredTx), [filteredTx]);
  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );
  const goalsById = useMemo(
    () => new Map(data.goals.map((g) => [g.id, g])),
    [data.goals],
  );

  const goalsOverall = useMemo(() => {
    const target = data.goals.reduce((acc, g) => acc + g.targetAmount, 0);
    const current = data.goals.reduce((acc, g) => acc + g.currentAmount, 0);
    return { current, target, percent: progressPercent(current, target) };
  }, [data.goals]);

  const handleOpenOpeningModal = (): void => {
    setOpeningInput(data.openingBalance);
    setOpeningModalOpen(true);
  };

  const handleSaveOpeningBalance = async (): Promise<void> => {
    if (!wsId) return;
    setSavingOpening(true);
    try {
      await setOpeningBalance(wsId, openingInput);
      setOpeningModalOpen(false);
      showToast('success', 'Saldo awal berhasil disimpan.');
    } finally {
      setSavingOpening(false);
    }
  };

  const chartBuckets = useMemo(() => {
    if (chartTab === 'weekly') return weeklyBuckets(data.transactions, today, 6);
    if (chartTab === 'monthly') return monthlyBuckets(data.transactions, today, 6);
    return dailyBuckets(filteredTx, range.from, range.to);
  }, [chartTab, data.transactions, filteredTx, range, today]);

  const categoryTotals = useMemo(
    () => totalsByCategory(filteredTx, catTab),
    [filteredTx, catTab],
  );

  const handleRefresh = async (): Promise<void> => {
    setRefreshing(true);
    try {
      if (activeWorkspace?.spreadsheetId && googleEmail) {
        const res = await syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
          includeFailed: true,
        });
        if (res.errorMessage) {
          showToast('error', res.errorMessage);
        }
      }
      await reload();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <WorkspaceHeader />

      {loading && data.transactions.length === 0 ? (
        <DashboardSkeleton />
      ) : (
        <ScrollView
          contentContainerStyle={styles.container}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} />}
        >
          {needsSyncWarning ? (
            <Card
              style={{ backgroundColor: colors.warningSoft, borderColor: colors.warning }}
              onPress={() => router.push('/sync')}
            >
              <Text style={[styles.warnTitle, { color: colors.warning }]}>
                Pemberitahuan Sinkronisasi Offline (&gt; 1 Bulan)
              </Text>
              <Text style={[styles.warnSub, { color: colors.warning }]}>
                Terdapat data transaksi offline yang melewati batas 1 bulan. Ketuk di sini untuk
                melakukan sinkronisasi ke Google Spreadsheet.
              </Text>
            </Card>
          ) : null}

          {!activeWorkspace?.spreadsheetId ? (
            <Card
              style={{ backgroundColor: colors.infoSoft, borderColor: colors.info }}
              onPress={() => router.push('/spreadsheet')}
            >
              <View style={styles.sheetPromptRow}>
                <Ionicons name="logo-google" size={22} color={colors.info} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.warnTitle, { color: colors.info }]}>
                    Hubungkan Google Spreadsheet ({activeWorkspace?.name})
                  </Text>
                  <Text style={[styles.warnSub, { color: colors.info }]}>
                    Data Anda saat ini tersimpan aman di perangkat (SQLite). Hubungkan Google
                    Spreadsheet agar tersinkron ke cloud milik Anda.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.info} />
              </View>
            </Card>
          ) : null}

          {/* Period Filter */}
          <View style={[styles.periodRow, { backgroundColor: colors.surfaceAlt }]}>
            {(
              [
                ['daily', 'Harian'],
                ['weekly', 'Mingguan'],
                ['monthly', 'Bulanan'],
                ['custom', 'Rentang'],
              ] as const
            ).map(([key, label]) => {
              const active = period === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setPeriod(key)}
                  style={[
                    styles.periodBtn,
                    active && { backgroundColor: colors.primary },
                  ]}
                >
                  <Text
                    style={[
                      styles.periodBtnText,
                      { color: active ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {period === 'custom' ? (
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                <View style={{ flex: 1 }}>
                  <DatePickerField
                    label="Dari Tanggal"
                    value={customFrom}
                    onChangeDate={setCustomFrom}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <DatePickerField
                    label="Sampai Tanggal"
                    value={customTo}
                    onChangeDate={setCustomTo}
                  />
                </View>
              </View>
            </Card>
          ) : null}

          {/* Total Balance & Period Summary Hero Card (Kas Berjalan / Utama) */}
          <View style={[styles.heroCard, { backgroundColor: colors.primary }]}>
            <View style={styles.heroTopRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.heroLabel}>Saldo Kas Berjalan (Kas Utama)</Text>
                <Text style={styles.heroAmount}>{formatMoney(currentTotalBalance)}</Text>
              </View>
              <Pressable onPress={handleOpenOpeningModal} style={styles.openingBtn}>
                <Ionicons name="wallet-outline" size={14} color="#FFFFFF" />
                <Text style={styles.openingBtnText}>Atur Saldo Awal</Text>
              </Pressable>
            </View>
            <Text style={styles.heroSubLabel}>
              Saldo Awal Kas Berjalan: {formatMoney(data.openingBalance)} • Selisih Kas Berjalan
              Periode ({range.from} s/d {range.to}): {formatMoney(summary.cashNet)}
            </Text>
            <View style={styles.heroGrid}>
              <View style={styles.heroCol}>
                <Text style={styles.heroSubLabel}>Masuk Kas Berjalan</Text>
                <Text style={styles.heroSubVal}>+{formatMoney(summary.cashIn)}</Text>
                {summary.goalOut + summary.savingOut > 0 ? (
                  <Text style={styles.heroSubNote}>
                    Termasuk +{formatMoney(summary.goalOut + summary.savingOut)} tarik dari Kas
                    Tetap
                  </Text>
                ) : null}
              </View>
              <View style={styles.heroCol}>
                <Text style={styles.heroSubLabel}>Keluar Kas Berjalan</Text>
                <Text style={styles.heroSubVal}>-{formatMoney(summary.cashOut)}</Text>
                {summary.goalIn + summary.savingIn > 0 ? (
                  <Text style={styles.heroSubNote}>
                    Termasuk -{formatMoney(summary.goalIn + summary.savingIn)} setor ke Kas Tetap
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          {/* Unified Goals (Kas Tetap) Summary Card */}
          <Card onPress={() => router.push('/(tabs)/goals')}>
            <View style={styles.cardHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.smallCardLabel, { color: colors.textMuted }]}>
                  Saldo Kas Tetap / Goals ({data.goals.length} Target • {goalsOverall.percent}%)
                </Text>
                <Text style={[styles.smallCardValue, { color: colors.primary }]}>
                  {formatMoney(goalsOverall.current)}{' '}
                  <Text style={{ fontSize: fontSize.xs, fontWeight: '600', color: colors.textMuted }}>
                    / {formatMoney(goalsOverall.target)}
                  </Text>
                </Text>
                <Text style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
                  Kas Tetap terpisah dari Kas Berjalan kecuali ada setoran atau penarikan dana
                </Text>
              </View>
              <Ionicons name="flag" size={20} color={colors.primary} />
            </View>
            <ProgressBar percent={goalsOverall.percent} />
          </Card>

          {/* Quick Actions */}
          <View style={styles.quickRow}>
            <AppButton
              title="Scan Struk AI"
              icon="camera"
              variant="secondary"
              onPress={() => router.push('/scan-receipt')}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Laporan PDF"
              icon="document-text"
              variant="secondary"
              onPress={() => router.push('/reports')}
              style={{ flex: 1 }}
            />
          </View>

          {/* Charts Card */}
          <Card>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Grafik Pemasukan & Pengeluaran
              </Text>
              <View style={styles.miniTabs}>
                {(
                  [
                    ['period', 'Harian'],
                    ['weekly', 'Mingguan'],
                    ['monthly', 'Bulanan'],
                  ] as const
                ).map(([k, lbl]) => (
                  <Pressable
                    key={k}
                    onPress={() => setChartTab(k)}
                    style={[
                      styles.miniTab,
                      {
                        backgroundColor:
                          chartTab === k ? colors.primarySoft : 'transparent',
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.miniTabText,
                        { color: chartTab === k ? colors.primary : colors.textMuted },
                      ]}
                    >
                      {lbl}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <IncomeExpenseBarChart buckets={chartBuckets} />
          </Card>

          {/* Category Breakdown Card */}
          <Card>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Rincian per Kategori
              </Text>
              <View style={styles.miniTabs}>
                <Pressable
                  onPress={() => setCatTab('expense')}
                  style={[
                    styles.miniTab,
                    catTab === 'expense' && { backgroundColor: colors.expenseSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniTabText,
                      { color: catTab === 'expense' ? colors.expense : colors.textMuted },
                    ]}
                  >
                    Pengeluaran
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setCatTab('income')}
                  style={[
                    styles.miniTab,
                    catTab === 'income' && { backgroundColor: colors.incomeSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.miniTabText,
                      { color: catTab === 'income' ? colors.income : colors.textMuted },
                    ]}
                  >
                    Pemasukan
                  </Text>
                </Pressable>
              </View>
            </View>
            <CategoryBreakdownList
              items={categoryTotals}
              grandTotal={catTab === 'expense' ? summary.expense : summary.income}
              categoriesById={categoriesById}
              transactions={filteredTx}
              transactionType={catTab}
            />
            <Pressable
              onPress={() => router.push('/categories')}
              style={styles.manageCatBtn}
            >
              <Ionicons name="pricetags-outline" size={14} color={colors.primary} />
              <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.primary }}>
                Kelola Semua Kategori
              </Text>
            </Pressable>
          </Card>

          {/* Daily Transaction Summaries (clickable -> Day Detail) */}
          <Card>
            <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: spacing.sm }]}>
              Ringkasan Harian Kas Berjalan (Ketuk Tanggal untuk Detail)
            </Text>
            {dayGroups.length === 0 ? (
              <EmptyState
                icon="calendar-outline"
                title="Belum Ada Transaksi"
                description="Catat pemasukan atau pengeluaran pertama Anda pada periode ini."
                actionTitle="Tambah Transaksi"
                onAction={() => router.push('/(tabs)/add')}
              />
            ) : (
              dayGroups.slice(0, 10).map((day) => (
                <Pressable
                  key={day.date}
                  onPress={() => router.push(`/day/${day.date}`)}
                  style={[styles.dayItem, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.dayDate, { color: colors.text }]}>
                      {formatDateLong(day.date)}
                    </Text>
                    <Text style={[styles.dayMeta, { color: colors.textMuted }]}>
                      {day.count} transaksi • Kas berjalan bersih: {formatMoney(day.cashNet)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    {day.cashIn > 0 ? (
                      <Text style={[styles.dayInc, { color: colors.income }]}>
                        +{formatMoney(day.cashIn)}
                      </Text>
                    ) : null}
                    {day.cashOut > 0 ? (
                      <Text style={[styles.dayExp, { color: colors.expense }]}>
                        -{formatMoney(day.cashOut)}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
                </Pressable>
              ))
            )}
          </Card>

          {/* Recent Transactions */}
          {filteredTx.length > 0 ? (
            <Card>
              <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: spacing.xs }]}>
                Riwayat Transaksi Kas Berjalan (Utama)
              </Text>
              {filteredTx.slice(0, 12).map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  category={tx.categoryId ? categoriesById.get(tx.categoryId) : null}
                  goalName={tx.goalId ? goalsById.get(tx.goalId)?.name : null}
                  onPress={() => router.push(`/transaction/${tx.id}`)}
                />
              ))}
            </Card>
          ) : null}
        </ScrollView>
      )}

      <BottomSheetModal
        visible={openingModalOpen}
        title="Atur Saldo Awal Kas Berjalan"
        onClose={() => setOpeningModalOpen(false)}
      >
        <Text style={{ fontSize: fontSize.xs, color: colors.textMuted, marginBottom: spacing.md }}>
          Masukkan jumlah uang Kas Berjalan (Kas Utama) yang sudah Anda miliki sebelum mulai
          mencatat transaksi baru. Kas Berjalan tidak terpengaruh oleh Saldo Awal Kas Tetap (Goals),
          kecuali saat Anda melakukan Setoran ke Kas Tetap (-) atau Penarikan dari Kas Tetap (+).
        </Text>
        <MoneyField
          label="Nominal Saldo Awal Kas Berjalan (Rp)"
          value={openingInput}
          onChangeValue={setOpeningInput}
        />
        <AppButton
          title="Simpan Saldo Awal Kas Berjalan"
          loading={savingOpening}
          onPress={() => {
            void handleSaveOpeningBalance();
          }}
        />
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  warnTitle: { fontSize: fontSize.sm, fontWeight: '700' },
  warnSub: { fontSize: fontSize.xs, marginTop: 2, lineHeight: 17 },
  sheetPromptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  periodRow: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 4,
    marginBottom: spacing.md,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  periodBtnText: { fontSize: fontSize.xs, fontWeight: '700' },
  heroCard: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    marginBottom: spacing.md,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  openingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  openingBtnText: {
    color: '#FFFFFF',
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  heroLabel: { color: '#CCFBF1', fontSize: fontSize.xs, fontWeight: '600' },
  heroAmount: {
    color: '#FFFFFF',
    fontSize: fontSize.display,
    fontWeight: '800',
    marginVertical: 6,
  },
  heroGrid: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
  },
  heroCol: { flex: 1 },
  heroSubLabel: { color: '#CCFBF1', fontSize: fontSize.xs },
  heroSubVal: { color: '#FFFFFF', fontSize: fontSize.md, fontWeight: '700', marginTop: 2 },
  heroSubNote: { color: '#CCFBF1', fontSize: 10, marginTop: 2 },
  smallCardLabel: { fontSize: fontSize.xs, fontWeight: '600' },
  smallCardValue: { fontSize: fontSize.lg, fontWeight: '800', marginTop: 4 },
  manageCatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: spacing.md,
  },
  quickRow: { flexDirection: 'row', gap: spacing.md, marginBottom: spacing.md },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sectionTitle: { fontSize: fontSize.md, fontWeight: '700' },
  miniTabs: { flexDirection: 'row', gap: 4 },
  miniTab: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  miniTabText: { fontSize: fontSize.xs, fontWeight: '700' },
  dayItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  dayDate: { fontSize: fontSize.sm, fontWeight: '700' },
  dayMeta: { fontSize: fontSize.xs, marginTop: 2 },
  dayInc: { fontSize: fontSize.xs, fontWeight: '700' },
  dayExp: { fontSize: fontSize.xs, fontWeight: '700' },
});

