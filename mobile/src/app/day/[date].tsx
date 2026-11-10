import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TransactionRow } from '../../components/cards/TransactionRow';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ConfirmDialog,
  EmptyState,
} from '../../components/common/UIPrimitives';
import {
  TransactionForm,
  type TransactionFormValues,
} from '../../components/forms/TransactionForm';
import type { Transaction } from '../../entities/finance';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { listEntities, listTransactionsInRange } from '../../repositories/localRepository';
import { summarize } from '../../services/finance/aggregations';
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from '../../services/finance/financeService';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatDateLong, todayKey } from '../../utils/date';
import { errorMessage } from '../../utils/errors';
import { formatMoney } from '../../utils/money';

/**
 * Day Detail screen (flow.md Section 13):
 *  - Displays Total Income, Total Expense, and Net Balance for the selected date.
 *  - Lists every transaction on that date with Detail, Edit, and Delete actions.
 *  - Provides an "Add Transaction" button pre-filled with the selected date.
 */
export default function DayDetailScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ date?: string; add?: string }>();
  const dateKey = params.date ?? todayKey();

  const activeWorkspace = useActiveWorkspace();
  const userId = useAppStore((s) => s.userId) ?? '';
  const showToast = useAppStore((s) => s.showToast);
  const wsId = activeWorkspace?.id ?? '';

  const [formOpen, setFormOpen] = useState(params.add === '1');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { transactions: [], categories: [], savings: [], goals: [] };
      const [transactions, categories, savings, goals] = await Promise.all([
        listTransactionsInRange(wsId, dateKey, dateKey),
        listEntities(wsId, 'categories', 'ASC'),
        listEntities(wsId, 'savings', 'ASC'),
        listEntities(wsId, 'goals', 'ASC'),
      ]);
      return { transactions, categories, savings, goals };
    },
    [wsId, dateKey],
    { transactions: [], categories: [], savings: [], goals: [] },
    ['transactions', 'categories', 'savings', 'goals'],
  );

  const summary = useMemo(() => summarize(data.transactions), [data.transactions]);
  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );
  const goalsById = useMemo(
    () => new Map(data.goals.map((g) => [g.id, g])),
    [data.goals],
  );

  const handleSubmitForm = async (values: TransactionFormValues): Promise<void> => {
    if (!activeWorkspace) return;
    setSubmitting(true);
    try {
      if (editingTx) {
        await updateTransaction(editingTx.id, userId, values);
        showToast('success', 'Transaksi berhasil diperbarui.');
      } else {
        await createTransaction({
          workspaceId: activeWorkspace.id,
          userId,
          ...values,
        });
        showToast('success', 'Transaksi berhasil ditambahkan.');
      }
      setFormOpen(false);
      setEditingTx(null);
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deletingTx) return;
    setSubmitting(true);
    try {
      await deleteTransaction(deletingTx.id, userId);
      setDeletingTx(null);
      showToast('success', 'Transaksi berhasil dihapus.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <Card>
        <Text style={[styles.dateTitle, { color: colors.text }]}>{formatDateLong(dateKey)}</Text>
        <View style={styles.summaryGrid}>
          <View style={[styles.statBox, { backgroundColor: colors.incomeSoft }]}>
            <Text style={[styles.statLabel, { color: colors.income }]}>Masuk Kas Berjalan</Text>
            <Text style={[styles.statVal, { color: colors.income }]}>
              +{formatMoney(summary.cashIn)}
            </Text>
            {summary.goalOut + summary.savingOut > 0 ? (
              <Text style={{ fontSize: 10, color: colors.income, marginTop: 2 }}>
                Termasuk +{formatMoney(summary.goalOut + summary.savingOut)} dari Kas Tetap
              </Text>
            ) : null}
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.expenseSoft }]}>
            <Text style={[styles.statLabel, { color: colors.expense }]}>Keluar Kas Berjalan</Text>
            <Text style={[styles.statVal, { color: colors.expense }]}>
              -{formatMoney(summary.cashOut)}
            </Text>
            {summary.goalIn + summary.savingIn > 0 ? (
              <Text style={{ fontSize: 10, color: colors.expense, marginTop: 2 }}>
                Termasuk -{formatMoney(summary.goalIn + summary.savingIn)} ke Kas Tetap
              </Text>
            ) : null}
          </View>
        </View>
        <View style={[styles.netBar, { backgroundColor: colors.surfaceAlt }]}>
          <Text style={[styles.netLabel, { color: colors.textMuted }]}>
            Saldo Bersih Kas Berjalan Harian
          </Text>
          <Text style={[styles.netVal, { color: colors.text }]}>{formatMoney(summary.cashNet)}</Text>
        </View>
      </Card>

      <AppButton
        title="Tambah Transaksi pada Tanggal Ini"
        icon="add-circle"
        onPress={() => {
          setEditingTx(null);
          setFormOpen(true);
        }}
        style={{ marginBottom: spacing.md }}
      />

      <Card>
        <Text style={[styles.listTitle, { color: colors.text }]}>
          Daftar Transaksi ({data.transactions.length})
        </Text>
        {data.transactions.length === 0 ? (
          <EmptyState
            icon="receipt-outline"
            title="Belum Ada Transaksi"
            description="Tidak ada transaksi tercatat pada tanggal ini."
          />
        ) : (
          data.transactions.map((tx) => (
            <View key={tx.id}>
              <TransactionRow
                transaction={tx}
                category={tx.categoryId ? categoriesById.get(tx.categoryId) : null}
                goalName={tx.goalId ? goalsById.get(tx.goalId)?.name : null}
                onPress={() => router.push(`/transaction/${tx.id}`)}
              />
              <View style={styles.inlineActions}>
                <Pressable
                  onPress={() => router.push(`/transaction/${tx.id}`)}
                  style={styles.inlineBtn}
                >
                  <Ionicons name="eye-outline" size={15} color={colors.primary} />
                  <Text style={[styles.inlineBtnText, { color: colors.primary }]}>Detail</Text>
                </Pressable>
                <Pressable
                  onPress={() => {
                    setEditingTx(tx);
                    setFormOpen(true);
                  }}
                  style={styles.inlineBtn}
                >
                  <Ionicons name="create-outline" size={15} color={colors.info} />
                  <Text style={[styles.inlineBtnText, { color: colors.info }]}>Edit</Text>
                </Pressable>
                <Pressable onPress={() => setDeletingTx(tx)} style={styles.inlineBtn}>
                  <Ionicons name="trash-outline" size={15} color={colors.danger} />
                  <Text style={[styles.inlineBtnText, { color: colors.danger }]}>Hapus</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}
      </Card>

      <BottomSheetModal
        visible={formOpen}
        title={editingTx ? 'Edit Transaksi' : `Tambah Transaksi (${dateKey})`}
        onClose={() => {
          setFormOpen(false);
          setEditingTx(null);
        }}
      >
        <TransactionForm
          initial={editingTx ?? { transactionDate: dateKey }}
          categories={data.categories}
          savings={data.savings}
          goals={data.goals}
          submitting={submitting}
          onSubmit={handleSubmitForm}
        />
      </BottomSheetModal>

      <ConfirmDialog
        visible={Boolean(deletingTx)}
        title="Hapus Transaksi?"
        message="Transaksi ini akan dihapus dan perubahan akan disinkronkan ke Google Spreadsheet."
        confirmLabel="Hapus"
        danger
        loading={submitting}
        onCancel={() => setDeletingTx(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  dateTitle: { fontSize: fontSize.lg, fontWeight: '700', marginBottom: spacing.md },
  summaryGrid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  statBox: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  statLabel: { fontSize: fontSize.xs, fontWeight: '600' },
  statVal: { fontSize: fontSize.md, fontWeight: '800', marginTop: 4 },
  netBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: radius.md,
    padding: spacing.md,
  },
  netLabel: { fontSize: fontSize.xs, fontWeight: '600' },
  netVal: { fontSize: fontSize.md, fontWeight: '800' },
  listTitle: { fontSize: fontSize.md, fontWeight: '700', marginBottom: spacing.sm },
  inlineActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
    paddingBottom: spacing.sm,
  },
  inlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  inlineBtnText: { fontSize: fontSize.xs, fontWeight: '700' },
});

