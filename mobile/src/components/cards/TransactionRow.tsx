import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import type { Category, Transaction } from '../../entities/finance';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatDateShort } from '../../utils/date';
import { formatMoney } from '../../utils/money';

/**
 * Displays a single transaction row with category icon/color, description,
 * formatted IDR amount, and sync status badge.
 *
 * When rendered in Kas Berjalan (default), `goal_contribution` is shown as an
 * outflow (-Rp) to Kas Tetap, and `goal_withdrawal` is shown as an inflow (+Rp)
 * into Kas Berjalan from Kas Tetap.
 */
export function TransactionRow(props: {
  transaction: Transaction;
  category?: Category | null;
  goalName?: string | null;
  onPress?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const { transaction: tx, category, goalName } = props;

  const isGoalDeposit =
    tx.type === 'goal_contribution' || tx.type === 'saving_deposit';
  const isGoalWithdrawal =
    tx.type === 'goal_withdrawal' || tx.type === 'saving_withdrawal';

  const isPositive = tx.type === 'income' || isGoalWithdrawal;
  const amountColor = isPositive ? colors.income : colors.expense;

  const iconName = (category?.icon ??
    (tx.type === 'income'
      ? 'arrow-down-circle'
      : tx.type === 'expense'
        ? 'arrow-up-circle'
        : isGoalWithdrawal
          ? 'download-outline'
          : 'upload-outline')) as keyof typeof Ionicons.glyphMap;
  const badgeColor = category?.color ?? amountColor;

  const rowTitle = isGoalDeposit
    ? `Setor ke Kas Tetap${goalName ? `: ${goalName}` : ''}`
    : isGoalWithdrawal
      ? `Tarik dari Kas Tetap${goalName ? `: ${goalName}` : ''}`
      : (category?.name ?? TRANSACTION_TYPE_LABEL[tx.type]);

  const cashFlowBadge = isGoalDeposit
    ? 'Keluar dari Kas Berjalan ➔ Masuk Kas Tetap'
    : isGoalWithdrawal
      ? 'Masuk ke Kas Berjalan ⬅ Dari Kas Tetap'
      : null;

  const statusLabel =
    tx.syncStatus === 'conflict'
      ? 'Konflik'
      : tx.syncStatus === 'failed'
        ? 'Gagal Sync'
        : tx.syncStatus === 'pending'
          ? 'Pending'
          : null;

  return (
    <Pressable
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.row,
        { borderBottomColor: colors.border, opacity: pressed ? 0.8 : 1 },
      ]}
    >
      <View style={[styles.iconBox, { backgroundColor: `${badgeColor}22` }]}>
        <Ionicons name={iconName} size={20} color={badgeColor} />
      </View>

      <View style={styles.mid}>
        <Text numberOfLines={1} style={[styles.title, { color: colors.text }]}>
          {rowTitle}
        </Text>
        {cashFlowBadge ? (
          <Text numberOfLines={1} style={[styles.flowHint, { color: colors.primary }]}>
            {cashFlowBadge}
          </Text>
        ) : null}
        <Text numberOfLines={1} style={[styles.sub, { color: colors.textMuted }]}>
          {tx.description ? `${tx.description} • ` : ''}
          {formatDateShort(tx.transactionDate)}
        </Text>
      </View>

      <View style={styles.right}>
        <Text style={[styles.amount, { color: amountColor }]}>
          {isPositive ? '+' : '-'}
          {formatMoney(tx.amount)}
        </Text>
        {statusLabel ? (
          <View
            style={[
              styles.syncBadge,
              {
                backgroundColor:
                  tx.syncStatus === 'conflict' || tx.syncStatus === 'failed'
                    ? colors.dangerSoft
                    : colors.warningSoft,
              },
            ]}
          >
            <Text
              style={[
                styles.syncBadgeText,
                {
                  color:
                    tx.syncStatus === 'conflict' || tx.syncStatus === 'failed'
                      ? colors.danger
                      : colors.warning,
                },
              ]}
            >
              {statusLabel}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: 1,
    gap: spacing.md,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mid: {
    flex: 1,
  },
  title: {
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  flowHint: {
    fontSize: 10,
    fontWeight: '700',
    marginTop: 1,
  },
  sub: {
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  right: {
    alignItems: 'flex-end',
  },
  amount: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  syncBadge: {
    marginTop: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  syncBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
});

