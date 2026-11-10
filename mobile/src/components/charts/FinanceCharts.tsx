import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';
import type { Category, Transaction } from '../../entities/finance';
import type { Bucket, CategoryTotal } from '../../services/finance/aggregations';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatMoney, formatMoneyShort } from '../../utils/money';
import { TransactionRow } from '../cards/TransactionRow';
import { BottomSheetModal, ProgressBar } from '../common/UIPrimitives';

/**
 * Lightweight, zero-native-crash SVG bar chart comparing income vs expense across buckets
 * (daily, weekly, or monthly) + interactive category breakdown list with per-category
 * transaction detail drill-down.
 */

export function IncomeExpenseBarChart(props: { buckets: readonly Bucket[] }): React.JSX.Element {
  const { colors } = useTheme();
  const buckets = props.buckets;
  const maxVal = Math.max(
    1,
    ...buckets.map((b) => Math.max(b.income, b.expense)),
  );

  const chartHeight = 140;
  const barAreaHeight = 110;
  const groupWidth = Math.max(42, Math.floor(300 / Math.max(1, buckets.length)));
  const svgWidth = Math.max(280, buckets.length * groupWidth);

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.income }]} />
          <Text style={[styles.legendLabel, { color: colors.textMuted }]}>Pemasukan</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.dot, { backgroundColor: colors.expense }]} />
          <Text style={[styles.legendLabel, { color: colors.textMuted }]}>Pengeluaran</Text>
        </View>
        <Text style={[styles.legendLabel, { color: colors.textMuted, marginLeft: 'auto' }]}>
          Puncak: {formatMoneyShort(maxVal)}
        </Text>
      </View>

      <Svg width="100%" height={chartHeight} viewBox={`0 0 ${svgWidth} ${chartHeight}`}>
        {buckets.map((b, idx) => {
          const xBase = idx * groupWidth + 10;
          const incH = Math.max(2, Math.round((b.income / maxVal) * barAreaHeight));
          const expH = Math.max(2, Math.round((b.expense / maxVal) * barAreaHeight));
          return (
            <React.Fragment key={`${b.from}_${idx}`}>
              <Rect
                x={xBase}
                y={barAreaHeight - incH + 6}
                width={10}
                height={incH}
                rx={3}
                fill={colors.income}
              />
              <Rect
                x={xBase + 13}
                y={barAreaHeight - expH + 6}
                width={10}
                height={expH}
                rx={3}
                fill={colors.expense}
              />
              <SvgText
                x={xBase + 11}
                y={chartHeight - 6}
                fontSize="10"
                fill={colors.textMuted}
                textAnchor="middle"
              >
                {b.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

export function CategoryBreakdownList(props: {
  items: readonly CategoryTotal[];
  grandTotal: number;
  categoriesById: ReadonlyMap<string, Category>;
  /** Optional transactions list so tapping any category opens its detailed transaction breakdown. */
  transactions?: readonly Transaction[];
  /** Optional transaction type filter ('income' | 'expense') when drilling down. */
  transactionType?: 'income' | 'expense';
  emptyText?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [selectedItem, setSelectedItem] = useState<CategoryTotal | null>(null);

  const selectedCategory = useMemo(
    () =>
      selectedItem?.categoryId ? props.categoriesById.get(selectedItem.categoryId) : undefined,
    [selectedItem, props.categoriesById],
  );

  const selectedTransactions = useMemo(() => {
    if (!selectedItem || !props.transactions) return [];
    return props.transactions.filter((tx) => {
      if (tx.deletedAt) return false;
      if (props.transactionType && tx.type !== props.transactionType) return false;
      return (tx.categoryId ?? null) === (selectedItem.categoryId ?? null);
    });
  }, [selectedItem, props.transactions, props.transactionType]);

  if (props.items.length === 0) {
    return (
      <Text style={[styles.emptyText, { color: colors.textMuted }]}>
        {props.emptyText ?? 'Belum ada transaksi pada periode ini.'}
      </Text>
    );
  }

  const selectedPct =
    selectedItem && props.grandTotal > 0
      ? Math.round((selectedItem.total / props.grandTotal) * 100)
      : 0;
  const selectedAvg =
    selectedItem && selectedItem.count > 0
      ? Math.round(selectedItem.total / selectedItem.count)
      : 0;

  return (
    <View style={{ gap: spacing.sm }}>
      {props.transactions ? (
        <Text style={[styles.tapHint, { color: colors.textMuted }]}>
          Ketuk salah satu kategori di bawah untuk melihat rincian transaksinya:
        </Text>
      ) : null}

      {props.items.map((item) => {
        const cat = item.categoryId ? props.categoriesById.get(item.categoryId) : undefined;
        const pct = props.grandTotal > 0 ? Math.round((item.total / props.grandTotal) * 100) : 0;
        const color = cat?.color ?? colors.primary;

        return (
          <Pressable
            key={item.categoryId ?? 'uncategorized'}
            disabled={!props.transactions}
            onPress={() => setSelectedItem(item)}
            style={({ pressed }) => [
              styles.catItemCard,
              {
                backgroundColor: colors.surfaceAlt,
                borderColor: colors.border,
                opacity: pressed ? 0.85 : 1,
              },
            ]}
          >
            <View style={styles.catTop}>
              <View style={[styles.catIconBadge, { backgroundColor: `${color}22` }]}>
                <Ionicons
                  name={(cat?.icon || 'pricetag') as keyof typeof Ionicons.glyphMap}
                  size={15}
                  color={color}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.catName, { color: colors.text }]}>
                  {cat?.name ?? 'Tanpa Kategori'}
                </Text>
                <Text style={[styles.catMeta, { color: colors.textMuted }]}>
                  {item.count} transaksi • {pct}% dari total
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={[styles.catAmount, { color: colors.text }]}>
                  {formatMoney(item.total)}
                </Text>
                {props.transactions ? (
                  <View style={styles.detailLinkRow}>
                    <Text style={[styles.detailLinkText, { color: colors.primary }]}>
                      Lihat Rincian
                    </Text>
                    <Ionicons name="chevron-forward" size={12} color={colors.primary} />
                  </View>
                ) : null}
              </View>
            </View>
            <ProgressBar percent={pct} color={color} />
          </Pressable>
        );
      })}

      {/* Per-Category Detailed Breakdown Modal */}
      <BottomSheetModal
        visible={Boolean(selectedItem)}
        title={`Rincian Kategori: ${selectedCategory?.name ?? 'Tanpa Kategori'}`}
        onClose={() => setSelectedItem(null)}
      >
        {selectedItem ? (
          <View>
            <View
              style={[
                styles.summaryBox,
                {
                  backgroundColor: colors.surfaceAlt,
                  borderColor: selectedCategory?.color ?? colors.primary,
                },
              ]}
            >
              <View style={styles.summaryTopRow}>
                <View
                  style={[
                    styles.summaryIconCircle,
                    {
                      backgroundColor: `${selectedCategory?.color ?? colors.primary}22`,
                    },
                  ]}
                >
                  <Ionicons
                    name={(selectedCategory?.icon || 'pricetag') as keyof typeof Ionicons.glyphMap}
                    size={22}
                    color={selectedCategory?.color ?? colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.summaryLabel, { color: colors.textMuted }]}>
                    Total Nominal Kategori Ini
                  </Text>
                  <Text style={[styles.summaryTotal, { color: colors.text }]}>
                    {formatMoney(selectedItem.total)}
                  </Text>
                </View>
                <View style={[styles.pctPill, { backgroundColor: colors.primarySoft }]}>
                  <Text style={[styles.pctPillText, { color: colors.primary }]}>
                    {selectedPct}%
                  </Text>
                </View>
              </View>

              <View style={[styles.summaryStatsRow, { borderTopColor: colors.border }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statSmallLbl, { color: colors.textMuted }]}>
                    Jumlah Transaksi
                  </Text>
                  <Text style={[styles.statSmallVal, { color: colors.text }]}>
                    {selectedItem.count}x Transaksi
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.statSmallLbl, { color: colors.textMuted }]}>
                    Rata-rata per Transaksi
                  </Text>
                  <Text style={[styles.statSmallVal, { color: colors.text }]}>
                    {formatMoney(selectedAvg)}
                  </Text>
                </View>
              </View>
            </View>

            <Text style={[styles.txListHeader, { color: colors.text }]}>
              Daftar Transaksi ({selectedTransactions.length})
            </Text>

            {selectedTransactions.length === 0 ? (
              <Text style={[styles.emptyText, { color: colors.textMuted }]}>
                Tidak ada rincian transaksi.
              </Text>
            ) : (
              selectedTransactions.map((tx) => (
                <TransactionRow
                  key={tx.id}
                  transaction={tx}
                  category={selectedCategory ?? null}
                  onPress={() => {
                    setSelectedItem(null);
                    router.push(`/transaction/${tx.id}`);
                  }}
                />
              ))
            )}
          </View>
        ) : null}
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.sm,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: radius.pill,
  },
  legendLabel: {
    fontSize: fontSize.xs,
  },
  emptyText: {
    fontSize: fontSize.sm,
    textAlign: 'center',
    paddingVertical: spacing.md,
  },
  tapHint: {
    fontSize: fontSize.xs,
    marginBottom: 2,
  },
  catItemCard: {
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: 7,
  },
  catTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  catIconBadge: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: {
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  catMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  catAmount: {
    fontSize: fontSize.sm,
    fontWeight: '800',
  },
  detailLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    marginTop: 2,
  },
  detailLinkText: {
    fontSize: 10,
    fontWeight: '700',
  },
  summaryBox: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  summaryTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  summaryIconCircle: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryLabel: {
    fontSize: fontSize.xs,
  },
  summaryTotal: {
    fontSize: fontSize.xl,
    fontWeight: '800',
    marginTop: 2,
  },
  pctPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  pctPillText: {
    fontSize: fontSize.sm,
    fontWeight: '800',
  },
  summaryStatsRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    gap: spacing.md,
  },
  statSmallLbl: {
    fontSize: 11,
  },
  statSmallVal: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    marginTop: 2,
  },
  txListHeader: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    marginBottom: spacing.xs,
  },
});
