import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import {
  dismissOptionalUpdateForSession,
  getCurrentAppVersion,
  performAppUpdate,
} from '../../services/updates/updateService';
import { useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { AppButton } from './UIPrimitives';

/**
 * Displays Optional or Mandatory update modal (flow.md Section 16).
 * - Mandatory update blocks access until updated.
 * - Optional update can be dismissed for the remainder of the session.
 * - Local SQLite and offline transactions are never deleted during update.
 */
export function UpdatePromptModal(): React.JSX.Element | null {
  const { colors } = useTheme();
  const decision = useAppStore((s) => s.updateDecision);
  const info = useAppStore((s) => s.updateInfo);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const showToast = useAppStore((s) => s.showToast);
  const [updating, setUpdating] = useState(false);

  if (decision === 'none' || !info) return null;
  const isMandatory = decision === 'mandatory';

  const handleUpdate = async (): Promise<void> => {
    setUpdating(true);
    try {
      await performAppUpdate(info);
    } catch {
      showToast('error', 'Gagal memulai pembaruan. Silakan coba lagi melalui toko aplikasi.');
    } finally {
      setUpdating(false);
    }
  };

  const handleDismiss = (): void => {
    dismissOptionalUpdateForSession();
    setUpdateStatus('none', info);
  };

  return (
    <Modal visible animationType="fade" transparent>
      <View style={[styles.backdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.box, { backgroundColor: colors.surface }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="rocket" size={28} color={colors.primary} />
          </View>
          <Text style={[styles.title, { color: colors.text }]}>
            {isMandatory ? 'Pembaruan Wajib Tersedia' : 'Versi Baru Tersedia'}
          </Text>
          <Text style={[styles.versionLine, { color: colors.textMuted }]}>
            Versi saat ini: {getCurrentAppVersion()} • Versi terbaru: {info.latestVersion}
          </Text>
          {isMandatory ? (
            <Text style={[styles.mandatoryNote, { color: colors.danger }]}>
              Versi yang Anda gunakan sudah tidak didukung (minimum v{info.minimumSupportedVersion}).
              Perbarui aplikasi untuk melanjutkan. Data transaksi offline Anda tetap aman.
            </Text>
          ) : null}
          {info.releaseNotes ? (
            <View style={[styles.notesBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.notesTitle, { color: colors.text }]}>Catatan Rilis:</Text>
              <Text style={[styles.notesBody, { color: colors.textMuted }]}>{info.releaseNotes}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            {!isMandatory ? (
              <AppButton
                title="Nanti"
                variant="secondary"
                onPress={handleDismiss}
                style={{ flex: 1 }}
              />
            ) : null}
            <AppButton
              title="Update Sekarang"
              loading={updating}
              onPress={() => {
                void handleUpdate();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  box: {
    borderRadius: radius.xl,
    padding: spacing.xl,
    alignItems: 'center',
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: '700',
    textAlign: 'center',
  },
  versionLine: {
    fontSize: fontSize.xs,
    marginTop: 4,
    marginBottom: spacing.md,
  },
  mandatoryNote: {
    fontSize: fontSize.xs,
    textAlign: 'center',
    marginBottom: spacing.md,
    lineHeight: 18,
  },
  notesBox: {
    width: '100%',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
  },
  notesTitle: {
    fontSize: fontSize.xs,
    fontWeight: '700',
    marginBottom: 4,
  },
  notesBody: {
    fontSize: fontSize.xs,
    lineHeight: 18,
  },
  actions: {
    flexDirection: 'row',
    width: '100%',
    gap: spacing.sm,
  },
});

