import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  Card,
  EmptyState,
  ErrorBanner,
  ProgressBar,
} from '../components/common/UIPrimitives';
import type { AnyEntity } from '../entities/finance';
import { useLiveQuery } from '../hooks/useLiveQuery';
import {
  cleanupSyncedLocalData,
  getEntityById,
  getLocalStorageStats,
  getSyncStatusCounts,
  listSyncLogs,
  listSyncQueue,
  type LocalStorageStats,
  type SyncQueueItem,
} from '../repositories/localRepository';
import { resolveConflict, syncWorkspace } from '../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { formatDateTime } from '../utils/date';
import { errorMessage } from '../utils/errors';

/**
 * Offline Sync Status, Conflict Resolution & Sync Logs screen (flow.md Section 7):
 *  - Shows counts for Pending, Syncing, Synced, Failed, and Conflict items.
 *  - Manual Sync button + Retry Failed button + Progress indicator.
 *  - Interactive Conflict Resolution: compares local device version vs Google Sheets version
 *    and lets the user choose without ever losing data.
 *  - Displays recent synchronization logs.
 */
export default function SyncScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const isOnline = useAppStore((s) => s.isOnline);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const syncProgress = useAppStore((s) => s.syncProgress);
  const showToast = useAppStore((s) => s.showToast);

  const [running, setRunning] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const wsId = activeWorkspace?.id ?? '';

  const emptyStorageStats: LocalStorageStats = {
    transactionsCount: 0,
    categoriesCount: 0,
    goalsCount: 0,
    receiptsCount: 0,
    syncedRecordsCount: 0,
    unsyncedRecordsCount: 0,
    cleanableSyncedCount: 0,
    estimatedSizeBytes: 0,
  };

  const { data, reload } = useLiveQuery(
    async () => {
      if (!wsId) {
        return {
          counts: {
            pending: 0,
            syncing: 0,
            failed: 0,
            conflict: 0,
            synced: 0,
            oldestPendingAt: null,
          },
          storage: emptyStorageStats,
          queue: [] as (SyncQueueItem & { localData: AnyEntity | null })[],
          logs: [],
        };
      }
      const [counts, storage, rawQueue, logs] = await Promise.all([
        getSyncStatusCounts(wsId),
        getLocalStorageStats(wsId),
        listSyncQueue(wsId, ['pending', 'failed', 'conflict']),
        listSyncLogs(wsId, 40),
      ]);
      const queueWithLocal = await Promise.all(
        rawQueue.map(async (q) => {
          const entry = await getEntityById(q.entity, q.entityId, true);
          return { ...q, localData: entry?.item ?? null };
        }),
      );
      return { counts, storage, queue: queueWithLocal, logs };
    },
    [wsId],
    {
      counts: {
        pending: 0,
        syncing: 0,
        failed: 0,
        conflict: 0,
        synced: 0,
        oldestPendingAt: null,
      },
      storage: emptyStorageStats,
      queue: [],
      logs: [],
    },
    ['transactions', 'categories', 'goals', 'savings', 'receipts', 'sync_queue', 'sync_log'],
  );

  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return `${bytes} B`;
    const kb = bytes / 1024;
    if (kb < 1024) return `${kb.toFixed(1)} KB`;
    return `${(kb / 1024).toFixed(2)} MB`;
  };

  const handleCleanupSyncedLocal = async (): Promise<void> => {
    if (!wsId) return;
    setCleaning(true);
    try {
      const res = await cleanupSyncedLocalData(wsId);
      await reload();
      showToast(
        'success',
        `Pembersihan selesai: ${res.removedRecords} data lama & ${res.removedReceiptFiles} file foto struk yang sudah sinkron berhasil dihapus dari penyimpanan lokal.`,
      );
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setCleaning(false);
    }
  };

  const handleManualSync = async (): Promise<void> => {
    setError(null);
    if (!activeWorkspace?.spreadsheetId) {
      setError('Workspace ini belum dihubungkan ke Google Spreadsheet.');
      return;
    }
    if (!googleEmail) {
      setError('Akun Google belum terhubung. Buka menu Google Spreadsheet terlebih dahulu.');
      return;
    }
    if (!isOnline) {
      setError('Tidak ada koneksi internet. Perubahan tetap tersimpan aman di antrean.');
      return;
    }

    setRunning(true);
    try {
      const res = await syncWorkspace({
        workspaceId: activeWorkspace.id,
        spreadsheetId: activeWorkspace.spreadsheetId,
        driveFolderId: activeWorkspace.driveFolderId,
        includeFailed: true,
      });
      if (res.errorMessage) {
        setError(res.errorMessage);
      } else {
        showToast(
          'success',
          `Sinkronisasi selesai (${res.pushed} dikirim, ${res.pulled} diterima).`,
        );
      }
      await reload();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRunning(false);
    }
  };

  const progressPct =
    syncProgress.total > 0
      ? Math.round((syncProgress.completed / syncProgress.total) * 100)
      : 0;

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <ErrorBanner message={error} onRetry={handleManualSync} />

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          Status Sinkronisasi ({activeWorkspace?.name})
        </Text>
        <View style={styles.statusGrid}>
          {(
            [
              ['Synced', data.counts.synced, colors.income],
              ['Pending', data.counts.pending, colors.info],
              ['Failed', data.counts.failed, colors.danger],
              ['Conflict', data.counts.conflict, colors.warning],
            ] as const
          ).map(([label, val, col]) => (
            <View key={label} style={[styles.statPill, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.statNum, { color: col }]}>{val}</Text>
              <Text style={[styles.statLbl, { color: colors.textMuted }]}>{label}</Text>
            </View>
          ))}
        </View>

        {syncProgress.phase !== 'idle' ? (
          <View style={{ marginVertical: spacing.sm }}>
            <Text style={[styles.progressMsg, { color: colors.textMuted }]}>
              {syncProgress.message}
            </Text>
            <ProgressBar percent={progressPct} />
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm }}>
          <AppButton
            title="Sinkronkan Sekarang"
            icon="sync"
            loading={running}
            onPress={() => {
              void handleManualSync();
            }}
            style={{ flex: 1 }}
          />
          {!activeWorkspace?.spreadsheetId ? (
            <AppButton
              title="Atur Sheet"
              variant="secondary"
              icon="logo-google"
              onPress={() => router.push('/spreadsheet')}
            />
          ) : null}
        </View>
      </Card>

      {/* Offline Local Storage Status & Synced Residual Cleanup (Requirement #3) */}
      <Card>
        <View style={styles.cardHeaderLine}>
          <Ionicons name="hardware-chip-outline" size={20} color={colors.primary} />
          <Text style={[styles.title, { color: colors.text, marginBottom: 0 }]}>
            Status Penyimpanan Lokal (Offline Storage)
          </Text>
        </View>
        <Text style={[styles.storageSub, { color: colors.textMuted }]}>
          Data transaksi dan foto struk disimpan secara lokal di perangkat agar aplikasi tetap
          berjalan lancar saat offline.
        </Text>

        <View style={[styles.storageBox, { backgroundColor: colors.surfaceAlt }]}>
          <View style={styles.storageRow}>
            <Text style={[styles.storageLbl, { color: colors.textMuted }]}>
              Estimasi Pemakaian Memori Lokal
            </Text>
            <Text style={[styles.storageVal, { color: colors.primary }]}>
              {formatBytes(data.storage.estimatedSizeBytes)}
            </Text>
          </View>
          <View style={styles.storageRow}>
            <Text style={[styles.storageLbl, { color: colors.textMuted }]}>
              Rincian Data Aktif di Perangkat
            </Text>
            <Text style={[styles.storageVal, { color: colors.text }]}>
              {data.storage.transactionsCount} Transaksi • {data.storage.goalsCount} Goals •{' '}
              {data.storage.receiptsCount} Struk
            </Text>
          </View>
          <View style={styles.storageRow}>
            <Text style={[styles.storageLbl, { color: colors.textMuted }]}>
              Data Sudah Sinkron vs Belum Sinkron
            </Text>
            <Text style={[styles.storageVal, { color: colors.text }]}>
              {data.storage.syncedRecordsCount} Synced • {data.storage.unsyncedRecordsCount} Pending
            </Text>
          </View>
          <View style={styles.storageRow}>
            <Text style={[styles.storageLbl, { color: colors.textMuted }]}>
              File / Cache Pasca-Sinkron Dapat Dibersihkan
            </Text>
            <Text
              style={[
                styles.storageVal,
                {
                  color:
                    data.storage.cleanableSyncedCount > 0 ? colors.warning : colors.income,
                },
              ]}
            >
              {data.storage.cleanableSyncedCount} Item
            </Text>
          </View>
        </View>

        <Text style={[styles.storageNote, { color: colors.textMuted }]}>
          Jika terdapat data lama atau file foto struk lokal yang sudah berhasil tersinkron ke
          Google Spreadsheet/Drive namun belum terhapus dari memori HP, gunakan tombol di bawah ini
          (data yang belum sinkron tidak akan pernah dihapus):
        </Text>

        <AppButton
          title="Hapus Data & File Lokal yang Sudah Sinkron"
          variant="secondary"
          icon="trash-bin-outline"
          loading={cleaning}
          onPress={() => {
            void handleCleanupSyncedLocal();
          }}
        />
      </Card>

      {/* Google Drive & Spreadsheet Storage Capacity Notice (Requirement #4) */}
      <Card style={{ backgroundColor: colors.infoSoft, borderColor: colors.info }}>
        <View style={styles.cardHeaderLine}>
          <Ionicons name="cloud-outline" size={20} color={colors.info} />
          <Text style={[styles.title, { color: colors.info, marginBottom: 0 }]}>
            Informasi Kapasitas Google Drive & Spreadsheet
          </Text>
        </View>
        <Text style={[styles.storageSub, { color: colors.info, marginTop: 6 }]}>
          Seluruh data keuangan dan bukti foto struk online disimpan di Google Spreadsheet dan
          Google Drive milik Anda sendiri. Untuk melihat sisa kapasitas penyimpanan Google Drive dan
          Google Spreadsheet, silakan cek langsung pada akun email Google ({googleEmail ?? 'Gmail'})
          masing-masing.
        </Text>
        <AppButton
          title="Cek Kapasitas di Akun Google Drive Saya"
          variant="secondary"
          icon="open-outline"
          onPress={() => {
            void Linking.openURL('https://drive.google.com/drive/quota');
          }}
          style={{ marginTop: spacing.xs }}
        />
      </Card>

      {/* Queue & Conflict Resolution */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          Antrean Perubahan & Resolusi Konflik ({data.queue.length})
        </Text>
        {data.queue.length === 0 ? (
          <EmptyState
            icon="checkmark-done-circle-outline"
            title="Semua Data Tersinkron"
            description="Tidak ada antrean perubahan atau konflik yang menunggu."
          />
        ) : (
          data.queue.map((q) => {
            const remoteObj = q.remoteSnapshot
              ? (JSON.parse(q.remoteSnapshot) as AnyEntity)
              : null;
            return (
              <View key={q.id} style={[styles.queueBox, { borderColor: colors.border }]}>
                <Text style={[styles.queueHeader, { color: colors.text }]}>
                  [{q.status.toUpperCase()}] {q.entity} • Percobaan: {q.attempts}
                </Text>
                {q.lastError ? (
                  <Text style={[styles.errLine, { color: colors.danger }]}>{q.lastError}</Text>
                ) : null}

                {q.status === 'conflict' && remoteObj ? (
                  <View style={styles.conflictBox}>
                    <Text style={[styles.conflictNote, { color: colors.warning }]}>
                      Data ini diubah oleh perangkat lain di Google Sheets pada waktu bersamaan.
                      Pilih versi yang ingin dipertahankan:
                    </Text>
                    <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs }}>
                      <AppButton
                        title="Pakai Versi Perangkat Ini"
                        onPress={() => {
                          void resolveConflict({
                            entity: q.entity,
                            entityId: q.entityId,
                            resolution: 'keep_local',
                            remoteRecord: remoteObj as never,
                          }).then(() => reload());
                        }}
                        style={{ flex: 1 }}
                      />
                      <AppButton
                        title="Pakai Versi Google Sheets"
                        variant="secondary"
                        onPress={() => {
                          void resolveConflict({
                            entity: q.entity,
                            entityId: q.entityId,
                            resolution: 'use_remote',
                            remoteRecord: remoteObj as never,
                          }).then(() => reload());
                        }}
                        style={{ flex: 1 }}
                      />
                    </View>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </Card>

      {/* Sync Logs */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Log Sinkronisasi Terbaru</Text>
        {data.logs.map((log) => (
          <View key={log.id} style={[styles.logRow, { borderBottomColor: colors.border }]}>
            <Text
              style={[
                styles.logLevel,
                {
                  color:
                    log.level === 'error'
                      ? colors.danger
                      : log.level === 'warn'
                        ? colors.warning
                        : colors.income,
                },
              ]}
            >
              {log.level.toUpperCase()} • {formatDateTime(log.createdAt)}
            </Text>
            <Text style={[styles.logMsg, { color: colors.text }]}>{log.message}</Text>
          </View>
        ))}
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: spacing.sm },
  statusGrid: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  statPill: {
    flex: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    alignItems: 'center',
  },
  statNum: { fontSize: fontSize.lg, fontWeight: '800' },
  statLbl: { fontSize: fontSize.xs, marginTop: 2 },
  progressMsg: { fontSize: fontSize.xs, marginBottom: 4 },
  queueBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  queueHeader: { fontSize: fontSize.xs, fontWeight: '700' },
  errLine: { fontSize: fontSize.xs, marginTop: 4 },
  conflictBox: { marginTop: spacing.sm },
  conflictNote: { fontSize: fontSize.xs, lineHeight: 17 },
  logRow: { paddingVertical: 8, borderBottomWidth: 1 },
  logLevel: { fontSize: 10, fontWeight: '700' },
  logMsg: { fontSize: fontSize.xs, marginTop: 2 },
  cardHeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: 4,
  },
  storageSub: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    marginBottom: spacing.sm,
  },
  storageBox: {
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: 6,
  },
  storageRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  storageLbl: {
    fontSize: fontSize.xs,
    flex: 1,
  },
  storageVal: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  storageNote: {
    fontSize: fontSize.xs,
    lineHeight: 17,
    marginBottom: spacing.sm,
  },
});

