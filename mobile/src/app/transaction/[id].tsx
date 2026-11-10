import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  Card,
  ConfirmDialog,
  EmptyState,
  KeyboardAwareFormScroll,
} from '../../components/common/UIPrimitives';
import {
  TransactionForm,
  type TransactionFormValues,
} from '../../components/forms/TransactionForm';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { getEntityById, listEntities } from '../../repositories/localRepository';
import { deleteTransaction, updateTransaction } from '../../services/finance/financeService';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatDateLong, formatDateTime } from '../../utils/date';
import { errorMessage } from '../../utils/errors';
import { formatMoney } from '../../utils/money';

/**
 * Single Transaction Detail, Edit & Delete screen.
 * Also displays linked receipt photo (local URI or Google Drive URL).
 */
export default function TransactionDetailScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id?: string }>();
  const txId = params.id ?? '';
  const activeWorkspace = useActiveWorkspace();
  const userId = useAppStore((s) => s.userId) ?? '';
  const showToast = useAppStore((s) => s.showToast);

  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const wsId = activeWorkspace?.id ?? '';

  const { data } = useLiveQuery(
    async () => {
      if (!wsId || !txId) {
        return { tx: null, categories: [], savings: [], goals: [], receipts: [] };
      }
      const [txEntry, categories, savings, goals, receipts] = await Promise.all([
        getEntityById('transactions', txId),
        listEntities(wsId, 'categories', 'ASC'),
        listEntities(wsId, 'savings', 'ASC'),
        listEntities(wsId, 'goals', 'ASC'),
        listEntities(wsId, 'receipts', 'DESC'),
      ]);
      return {
        tx: txEntry?.item ?? null,
        categories,
        savings,
        goals,
        receipts: receipts.filter((r) => r.transactionId === txId),
      };
    },
    [wsId, txId],
    { tx: null, categories: [], savings: [], goals: [], receipts: [] },
    ['transactions', 'categories', 'savings', 'goals', 'receipts'],
  );

  if (!data.tx) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, flex: 1 }]}>
        <EmptyState
          icon="document-outline"
          title="Transaksi Tidak Ditemukan"
          description="Transaksi mungkin telah dihapus."
          actionTitle="Kembali"
          onAction={() => router.back()}
        />
      </View>
    );
  }

  const tx = data.tx;
  const cat = data.categories.find((c) => c.id === tx.categoryId);
  const goal = tx.goalId ? data.goals.find((g) => g.id === tx.goalId) : null;
  const receipt = data.receipts[0] ?? null;

  const handleUpdate = async (values: TransactionFormValues): Promise<void> => {
    setSubmitting(true);
    try {
      await updateTransaction(tx.id, userId, values);
      setEditing(false);
      showToast('success', 'Transaksi berhasil diperbarui.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (): Promise<void> => {
    setSubmitting(true);
    try {
      await deleteTransaction(tx.id, userId);
      setConfirmDelete(false);
      showToast('success', 'Transaksi berhasil dihapus.');
      router.back();
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAwareFormScroll
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      {editing ? (
        <Card>
          <TransactionForm
            initial={tx}
            categories={data.categories}
            savings={data.savings}
            goals={data.goals}
            submitting={submitting}
            submitLabel="Simpan Perubahan"
            onSubmit={handleUpdate}
          />
          <AppButton
            title="Batal Edit"
            variant="ghost"
            onPress={() => setEditing(false)}
            style={{ marginTop: spacing.sm }}
          />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={[styles.badge, { color: colors.primary }]}>
              {TRANSACTION_TYPE_LABEL[tx.type]} • Status Sync: {tx.syncStatus.toUpperCase()}
            </Text>
            <Text style={[styles.amount, { color: colors.text }]}>{formatMoney(tx.amount)}</Text>

            <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Tanggal</Text>
              <Text style={[styles.metaVal, { color: colors.text }]}>
                {formatDateLong(tx.transactionDate)}
              </Text>
            </View>
            <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Kategori</Text>
              <Text style={[styles.metaVal, { color: colors.text }]}>
                {cat?.name ?? 'Tanpa Kategori'}
              </Text>
            </View>
            {goal ? (
              <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.metaKey, { color: colors.textMuted }]}>
                  Kas Tetap (Goal)
                </Text>
                <Text style={[styles.metaVal, { color: colors.primary }]}>{goal.name}</Text>
              </View>
            ) : null}
            {tx.type === 'goal_contribution' || tx.type === 'goal_withdrawal' ? (
              <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
                <Text style={[styles.metaKey, { color: colors.textMuted }]}>Aliran Kas</Text>
                <Text style={[styles.metaVal, { color: colors.text }]}>
                  {tx.type === 'goal_contribution'
                    ? 'Keluar dari Kas Berjalan (-) ➔ Masuk Kas Tetap (+)'
                    : 'Keluar dari Kas Tetap (-) ➔ Masuk Kas Berjalan (+)'}
                </Text>
              </View>
            ) : null}
            <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Deskripsi</Text>
              <Text style={[styles.metaVal, { color: colors.text }]}>
                {tx.description || '-'}
              </Text>
            </View>
            <View style={[styles.metaRow, { borderTopColor: colors.border }]}>
              <Text style={[styles.metaKey, { color: colors.textMuted }]}>Diperbarui</Text>
              <Text style={[styles.metaVal, { color: colors.text }]}>
                {formatDateTime(tx.updatedAt)} (v{tx.version})
              </Text>
            </View>
          </Card>

          {receipt?.localUri ? (
            <Card>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Foto Struk Belanja</Text>
              <Image source={{ uri: receipt.localUri }} style={styles.receiptImg} />
            </Card>
          ) : null}

          {tx.receiptUrl ? (
            <AppButton
              title="Buka Foto Struk di Google Drive"
              variant="secondary"
              icon="open-outline"
              onPress={() => {
                void Linking.openURL(tx.receiptUrl!);
              }}
              style={{ marginBottom: spacing.md }}
            />
          ) : null}

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <AppButton
              title="Edit Transaksi"
              icon="create-outline"
              onPress={() => setEditing(true)}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Hapus"
              variant="danger"
              icon="trash-outline"
              onPress={() => setConfirmDelete(true)}
              style={{ flex: 1 }}
            />
          </View>
        </>
      )}

      <ConfirmDialog
        visible={confirmDelete}
        title="Hapus Transaksi?"
        message="Data transaksi ini akan dihapus (soft delete) dan disinkronkan ke Google Spreadsheet."
        confirmLabel="Hapus"
        danger
        loading={submitting}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          void handleDelete();
        }}
      />
    </KeyboardAwareFormScroll>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  badge: { fontSize: fontSize.xs, fontWeight: '700' },
  amount: { fontSize: fontSize.display, fontWeight: '800', marginVertical: spacing.sm },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: spacing.md,
  },
  metaKey: { fontSize: fontSize.sm },
  metaVal: { fontSize: fontSize.sm, fontWeight: '600', flex: 1, textAlign: 'right' },
  sectionTitle: { fontSize: fontSize.md, fontWeight: '700', marginBottom: spacing.sm },
  receiptImg: { width: '100%', height: 280, borderRadius: radius.md, resizeMode: 'contain' },
});

