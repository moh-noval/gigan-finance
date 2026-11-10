import { router } from 'expo-router';
import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppButton,
  Card,
  KeyboardAwareFormScroll,
} from '../../components/common/UIPrimitives';
import { WorkspaceHeader } from '../../components/common/WorkspaceHeader';
import {
  TransactionForm,
  type TransactionFormValues,
} from '../../components/forms/TransactionForm';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { listEntities } from '../../repositories/localRepository';
import {
  createTransaction,
  listGoalsWithProgress,
} from '../../services/finance/financeService';
import { syncWorkspace } from '../../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, spacing, useTheme } from '../../theme';
import { errorMessage } from '../../utils/errors';

/**
 * Add Transaction tab screen (flow.md Sections 9 & 10):
 *  - Offers quick button to AI Scan Struk Belanja.
 *  - Full manual TransactionForm for Income, Expense, Saving Deposit/Withdrawal, Goal Contribution.
 *  - Automatically triggers background sync if a Google Spreadsheet is connected.
 */
export default function AddTransactionTabScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const userId = useAppStore((s) => s.userId) ?? '';
  const isOnline = useAppStore((s) => s.isOnline);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const showToast = useAppStore((s) => s.showToast);

  const [submitting, setSubmitting] = useState(false);
  const wsId = activeWorkspace?.id ?? '';

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { categories: [], savings: [], goals: [] };
      const [categories, savings, goals] = await Promise.all([
        listEntities(wsId, 'categories', 'ASC'),
        listEntities(wsId, 'savings', 'ASC'),
        listGoalsWithProgress(wsId),
      ]);
      return { categories, savings, goals };
    },
    [wsId],
    { categories: [], savings: [], goals: [] },
    ['categories', 'savings', 'goals', 'aggregates', 'transactions'],
  );

  const handleCreate = async (values: TransactionFormValues): Promise<void> => {
    if (!activeWorkspace) return;
    if (activeWorkspace.role === 'viewer') {
      showToast('error', 'Role Anda di workspace ini adalah Viewer (hanya lihat).');
      return;
    }

    setSubmitting(true);
    try {
      await createTransaction({
        workspaceId: activeWorkspace.id,
        userId,
        ...values,
      });

      if (isOnline && googleEmail && activeWorkspace.spreadsheetId) {
        const res = await syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
        });
        if (res.errorMessage) {
          showToast('error', res.errorMessage);
        } else {
          showToast('success', 'Transaksi disimpan & disinkronkan ke Google Spreadsheet.');
        }
      } else {
        showToast(
          'success',
          'Transaksi tersimpan di perangkat (akan disinkronkan saat terhubung).',
        );
      }
      router.replace('/(tabs)');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <WorkspaceHeader title="Tambah Transaksi" />
      <KeyboardAwareFormScroll contentContainerStyle={styles.container}>
        <Card style={{ backgroundColor: colors.primarySoft, borderColor: colors.primary }}>
          <View style={styles.scanRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.scanTitle, { color: colors.primary }]}>
                Punya Struk Belanja?
              </Text>
              <Text style={[styles.scanSub, { color: colors.text }]}>
                Gunakan kamera atau galeri untuk membaca struk secara otomatis dengan AI.
              </Text>
            </View>
            <AppButton
              title="Scan Struk"
              icon="camera"
              onPress={() => router.push('/scan-receipt')}
            />
          </View>
        </Card>

        <Card>
          <TransactionForm
            categories={data.categories}
            savings={data.savings}
            goals={data.goals}
            submitting={submitting}
            onSubmit={handleCreate}
          />
        </Card>
      </KeyboardAwareFormScroll>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  scanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  scanTitle: { fontSize: fontSize.md, fontWeight: '700' },
  scanSub: { fontSize: fontSize.xs, marginTop: 2 },
});

