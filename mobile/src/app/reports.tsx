import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TransactionRow } from '../components/cards/TransactionRow';
import {
  CategoryBreakdownList,
  IncomeExpenseBarChart,
} from '../components/charts/FinanceCharts';
import { AppButton, Card } from '../components/common/UIPrimitives';
import type { TransactionType } from '../entities/finance';
import { useLiveQuery } from '../hooks/useLiveQuery';
import {
  getOpeningBalance,
  listEntities,
  listTransactionsInRange,
} from '../repositories/localRepository';
import {
  dailyBuckets,
  summarize,
  totalsByCategory,
} from '../services/finance/aggregations';
import { listGoalsWithProgress } from '../services/finance/financeService';
import {
  exportAndSharePdfReport,
  type FinancialReportPayload,
  previewPdfReport,
} from '../services/reports/pdfReportService';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { endOfMonth, MONTH_NAMES } from '../utils/date';
import { errorMessage } from '../utils/errors';
import { formatMoney } from '../utils/money';

/**
 * Financial Reports & PDF Export screen (flow.md Section 14):
 *  - Filters: Month, Year, Category, Transaction Type.
 *  - Monthly summary: Income, Expense, Net Difference, Category breakdowns, Chart,
 *    Savings summary, Financial Goals progress, and Transaction details.
 *  - Preview Report (Print Preview) & Download / Share PDF.
 */
export default function ReportsScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const showToast = useAppStore((s) => s.showToast);
  const wsId = activeWorkspace?.id ?? '';

  const now = new Date();
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1); // 1..12
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | 'all'>('all');
  const [selectedType, setSelectedType] = useState<'all' | TransactionType>('all');
  const [exporting, setExporting] = useState(false);

  const monthStr = month < 10 ? `0${month}` : String(month);
  const fromDate = `${year}-${monthStr}-01`;
  const toDate = endOfMonth(fromDate);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { transactions: [], categories: [], goals: [], openingBalance: 0 };
      const [transactions, categories, goals, openingBalance] = await Promise.all([
        listTransactionsInRange(wsId, fromDate, toDate),
        listEntities(wsId, 'categories', 'ASC'),
        listGoalsWithProgress(wsId),
        getOpeningBalance(wsId),
      ]);
      return { transactions, categories, goals, openingBalance };
    },
    [wsId, fromDate, toDate],
    { transactions: [], categories: [], goals: [], openingBalance: 0 },
    ['transactions', 'categories', 'goals', 'aggregates', 'opening_balance'],
  );

  const filteredTx = useMemo(
    () =>
      data.transactions.filter((t) => {
        if (selectedCategoryId !== 'all' && t.categoryId !== selectedCategoryId) return false;
        if (selectedType !== 'all' && t.type !== selectedType) return false;
        return true;
      }),
    [data.transactions, selectedCategoryId, selectedType],
  );

  const summary = useMemo(() => summarize(filteredTx), [filteredTx]);
  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );
  const goalsById = useMemo(
    () => new Map(data.goals.map((g) => [g.id, g])),
    [data.goals],
  );
  const expenseByCat = useMemo(() => totalsByCategory(filteredTx, 'expense'), [filteredTx]);
  const incomeByCat = useMemo(() => totalsByCategory(filteredTx, 'income'), [filteredTx]);
  const buckets = useMemo(
    () => dailyBuckets(filteredTx, fromDate, toDate),
    [filteredTx, fromDate, toDate],
  );

  const periodLabel = `${MONTH_NAMES[month - 1]} ${year}`;

  const buildPayload = (): FinancialReportPayload => ({
    workspaceName: activeWorkspace?.name ?? 'Personal',
    periodLabel,
    openingBalance: data.openingBalance,
    summary,
    expenseByCategory: expenseByCat,
    incomeByCategory: incomeByCat,
    categoriesById,
    goals: data.goals,
    transactions: filteredTx,
  });

  const handleExportPdf = async (): Promise<void> => {
    setExporting(true);
    try {
      await exportAndSharePdfReport(buildPayload());
      showToast('success', 'Laporan PDF berhasil dibuat.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  const handlePreview = async (): Promise<void> => {
    setExporting(true);
    try {
      await previewPdfReport(buildPayload());
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      {/* Filters Card */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Filter Laporan ({periodLabel})</Text>

        {/* Year selector */}
        <View style={styles.yearRow}>
          {[year - 1, year, year + 1].map((y) => (
            <Pressable
              key={y}
              onPress={() => setYear(y)}
              style={[
                styles.chip,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.text }}>
                Tahun {y}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Month selector */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginVertical: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {MONTH_NAMES.map((mName, idx) => {
              const mNum = idx + 1;
              const active = mNum === month;
              return (
                <Pressable
                  key={mName}
                  onPress={() => setMonth(mNum)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {mName}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Transaction Type Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {(
              [
                ['all', 'Semua Jenis'],
                ['income', 'Pemasukan'],
                ['expense', 'Pengeluaran'],
                ['goal_contribution', 'Setor ke Kas Tetap'],
                ['goal_withdrawal', 'Tarik dari Kas Tetap'],
              ] as const
            ).map(([k, lbl]) => {
              const active = selectedType === k;
              return (
                <Pressable
                  key={k}
                  onPress={() => setSelectedType(k)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {lbl}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Category Filter */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable
              onPress={() => setSelectedCategoryId('all')}
              style={[
                styles.chip,
                {
                  backgroundColor:
                    selectedCategoryId === 'all' ? colors.primary : colors.surfaceAlt,
                  borderColor: selectedCategoryId === 'all' ? colors.primary : colors.border,
                },
              ]}
            >
              <Text
                style={{
                  fontSize: fontSize.xs,
                  fontWeight: '700',
                  color: selectedCategoryId === 'all' ? '#FFFFFF' : colors.text,
                }}
              >
                Semua Kategori
              </Text>
            </Pressable>
            {data.categories.map((c) => {
              const active = selectedCategoryId === c.id;
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelectedCategoryId(c.id)}
                  style={[
                    styles.chip,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        <View style={styles.pdfBtnRow}>
          <AppButton
            title="Preview Laporan"
            variant="secondary"
            icon="eye-outline"
            loading={exporting}
            onPress={() => {
              void handlePreview();
            }}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Download / Bagikan PDF"
            icon="share-outline"
            loading={exporting}
            onPress={() => {
              void handleExportPdf();
            }}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {/* Summary Totals */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          Ringkasan Kas Berjalan ({periodLabel})
        </Text>
        <View style={styles.sumRow}>
          <Text style={{ color: colors.textMuted }}>Saldo Awal Kas Berjalan</Text>
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            {formatMoney(data.openingBalance)}
          </Text>
        </View>
        <View style={styles.sumRow}>
          <Text style={{ color: colors.textMuted }}>Pemasukan Murni</Text>
          <Text style={{ color: colors.income, fontWeight: '700' }}>
            +{formatMoney(summary.income)}
          </Text>
        </View>
        <View style={styles.sumRow}>
          <Text style={{ color: colors.textMuted }}>Pengeluaran Murni</Text>
          <Text style={{ color: colors.expense, fontWeight: '700' }}>
            -{formatMoney(summary.expense)}
          </Text>
        </View>
        {summary.goalOut + summary.savingOut > 0 ? (
          <View style={styles.sumRow}>
            <Text style={{ color: colors.textMuted }}>Tarik dari Kas Tetap (Masuk Kas Utama)</Text>
            <Text style={{ color: colors.income, fontWeight: '700' }}>
              +{formatMoney(summary.goalOut + summary.savingOut)}
            </Text>
          </View>
        ) : null}
        {summary.goalIn + summary.savingIn > 0 ? (
          <View style={styles.sumRow}>
            <Text style={{ color: colors.textMuted }}>Setor ke Kas Tetap (Keluar Kas Utama)</Text>
            <Text style={{ color: colors.expense, fontWeight: '700' }}>
              -{formatMoney(summary.goalIn + summary.savingIn)}
            </Text>
          </View>
        ) : null}
        <View style={styles.sumRow}>
          <Text style={{ color: colors.text, fontWeight: '700' }}>
            Selisih Bersih Kas Berjalan Periode
          </Text>
          <Text style={{ color: colors.text, fontWeight: '800' }}>
            {formatMoney(summary.cashNet)}
          </Text>
        </View>
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Grafik Bulanan</Text>
        <IncomeExpenseBarChart buckets={buckets} />
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Pengeluaran per Kategori</Text>
        <CategoryBreakdownList
          items={expenseByCat}
          grandTotal={summary.expense}
          categoriesById={categoriesById}
          transactions={filteredTx}
          transactionType="expense"
        />
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Pemasukan per Kategori</Text>
        <CategoryBreakdownList
          items={incomeByCat}
          grandTotal={summary.income}
          categoriesById={categoriesById}
          transactions={filteredTx}
          transactionType="income"
        />
      </Card>

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          Detail Transaksi ({filteredTx.length})
        </Text>
        {filteredTx.map((tx) => (
          <TransactionRow
            key={tx.id}
            transaction={tx}
            category={tx.categoryId ? categoriesById.get(tx.categoryId) : null}
            goalName={tx.goalId ? goalsById.get(tx.goalId)?.name : null}
          />
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: spacing.sm },
  yearRow: { flexDirection: 'row', gap: spacing.xs },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  pdfBtnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  sumRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
});

