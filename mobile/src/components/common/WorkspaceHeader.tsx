import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { getSyncStatusCounts } from '../../repositories/localRepository';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { GiganLogoMark } from './GiganLogo';
import { AppButton, BottomSheetModal } from './UIPrimitives';

/**
 * Top bar displayed on main screens:
 *  - Shows the active workspace name & badge (Personal vs Family) and opens the
 *    Workspace Switcher bottom sheet when tapped.
 *  - Always displays a clear Online / Offline badge so the user knows their connectivity mode.
 *  - Displays live sync badge (pending/conflict/failed counts) that navigates to `/sync`.
 */
export function WorkspaceHeader(props: { title?: string }): React.JSX.Element {
  const { colors, themeMode, setThemeMode } = useTheme();
  const [sheetOpen, setSheetOpen] = useState(false);
  const workspaces = useAppStore((s) => s.workspaces);
  const switchWorkspace = useAppStore((s) => s.switchWorkspace);
  const signOut = useAppStore((s) => s.signOut);
  const isOnline = useAppStore((s) => s.isOnline);
  const syncProgress = useAppStore((s) => s.syncProgress);
  const activeWorkspace = useActiveWorkspace();

  const { data: counts } = useLiveQuery(
    () =>
      activeWorkspace
        ? getSyncStatusCounts(activeWorkspace.id)
        : Promise.resolve({
            pending: 0,
            syncing: 0,
            failed: 0,
            conflict: 0,
            synced: 0,
            oldestPendingAt: null,
          }),
    [activeWorkspace?.id],
    { pending: 0, syncing: 0, failed: 0, conflict: 0, synced: 0, oldestPendingAt: null },
    ['transactions', 'categories', 'goals', 'savings', 'receipts', 'sync_queue'],
  );

  const isSyncing =
    syncProgress.phase === 'validating' ||
    syncProgress.phase === 'uploading_receipts' ||
    syncProgress.phase === 'pushing' ||
    syncProgress.phase === 'pulling';

  const hasIssue = counts.conflict > 0 || counts.failed > 0;
  const unsyncedTotal = counts.pending + counts.failed + counts.conflict;

  return (
    <View style={[styles.bar, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
      <Pressable
        onPress={() => setSheetOpen(true)}
        style={[styles.wsChip, { backgroundColor: colors.primarySoft }]}
      >
        <GiganLogoMark size={20} />
        <Text numberOfLines={1} style={[styles.wsName, { color: colors.primary }]}>
          {activeWorkspace?.name ?? 'Personal'}
        </Text>
        <Ionicons name="chevron-down" size={14} color={colors.primary} />
      </Pressable>

      {props.title ? (
        <Text numberOfLines={1} style={[styles.screenTitle, { color: colors.text }]}>
          {props.title}
        </Text>
      ) : (
        <View style={{ flex: 1 }} />
      )}

      <View style={styles.rightCluster}>
        {/* Explicit Online / Offline Badge */}
        <View
          style={[
            styles.statusPill,
            {
              backgroundColor: isOnline ? colors.incomeSoft : colors.warningSoft,
              borderWidth: 1,
              borderColor: isOnline ? colors.income : colors.warning,
            },
          ]}
        >
          <View
            style={[
              styles.liveDot,
              { backgroundColor: isOnline ? colors.income : colors.warning },
            ]}
          />
          <Text
            style={[
              styles.statusText,
              { color: isOnline ? colors.income : colors.warning },
            ]}
          >
            {isOnline ? 'Online' : 'Offline'}
          </Text>
        </View>

        {/* Sync Status Badge */}
        <Pressable
          onPress={() => router.push('/sync')}
          style={[
            styles.statusPill,
            {
              backgroundColor: hasIssue
                ? colors.dangerSoft
                : unsyncedTotal > 0 || isSyncing
                  ? colors.infoSoft
                  : colors.surfaceAlt,
            },
          ]}
        >
          <Ionicons
            name={
              hasIssue
                ? 'warning'
                : isSyncing
                  ? 'sync'
                  : unsyncedTotal > 0
                    ? 'cloud-upload'
                    : 'cloud-done'
            }
            size={14}
            color={
              hasIssue
                ? colors.danger
                : unsyncedTotal > 0 || isSyncing
                  ? colors.info
                  : colors.primary
            }
          />
          <Text
            style={[
              styles.statusText,
              {
                color: hasIssue
                  ? colors.danger
                  : unsyncedTotal > 0 || isSyncing
                    ? colors.info
                    : colors.primary,
              },
            ]}
          >
            {isSyncing
              ? 'Sync...'
              : hasIssue
                ? `${counts.conflict + counts.failed} Masalah`
                : unsyncedTotal > 0
                  ? `${unsyncedTotal} Pending`
                  : 'Synced'}
          </Text>
        </Pressable>
      </View>

      <BottomSheetModal
        visible={sheetOpen}
        title="Pilih Workspace Aktif"
        onClose={() => setSheetOpen(false)}
      >
        <Text style={[styles.sheetHint, { color: colors.textMuted }]}>
          Data keuangan setiap workspace terpisah sepenuhnya dan tidak pernah tercampur.
        </Text>
        {workspaces.map((ws) => {
          const selected = ws.id === activeWorkspace?.id;
          return (
            <Pressable
              key={ws.id}
              onPress={async () => {
                await switchWorkspace(ws.id);
                setSheetOpen(false);
              }}
              style={[
                styles.wsOption,
                {
                  backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt,
                  borderColor: selected ? colors.primary : colors.border,
                },
              ]}
            >
              <Ionicons
                name={ws.type === 'family' ? 'people' : 'person'}
                size={20}
                color={selected ? colors.primary : colors.text}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.wsOptionName, { color: colors.text }]}>{ws.name}</Text>
                <Text style={[styles.wsOptionSub, { color: colors.textMuted }]}>
                  {ws.type === 'personal'
                    ? 'Workspace Pribadi'
                    : `Workspace Keluarga • ${ws.memberCount} anggota • Role: ${ws.role.toUpperCase()}`}
                </Text>
              </View>
              {selected ? (
                <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
              ) : null}
            </Pressable>
          );
        })}

        <Pressable
          onPress={() => {
            setSheetOpen(false);
            router.push('/family');
          }}
          style={[styles.manageFamilyLink, { borderColor: colors.border }]}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
          <Text style={[styles.manageFamilyText, { color: colors.primary }]}>
            Buat atau Gabung Workspace Keluarga
          </Text>
        </Pressable>

        <View style={[styles.themeSection, { borderTopColor: colors.border }]}>
          <Text style={[styles.sheetHint, { color: colors.textMuted, marginBottom: 8 }]}>
            Mode Tampilan (Tema):
          </Text>
          <View style={[styles.themeRow, { backgroundColor: colors.surfaceAlt }]}>
            {(
              [
                ['light', 'sunny', 'Light'],
                ['dark', 'moon', 'Dark'],
                ['system', 'phone-portrait-outline', 'System'],
              ] as const
            ).map(([mode, icon, label]) => {
              const active = themeMode === mode;
              return (
                <Pressable
                  key={mode}
                  onPress={() => {
                    void setThemeMode(mode);
                  }}
                  style={[
                    styles.themeBtn,
                    active && { backgroundColor: colors.primary },
                  ]}
                >
                  <Ionicons name={icon} size={14} color={active ? '#FFFFFF' : colors.text} />
                  <Text
                    style={{
                      fontSize: fontSize.xs,
                      fontWeight: '700',
                      color: active ? '#FFFFFF' : colors.text,
                    }}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.logoutSection, { borderTopColor: colors.border }]}>
          <AppButton
            title="Keluar dari Akun (Logout)"
            variant="secondary"
            icon="log-out-outline"
            onPress={() => {
              setSheetOpen(false);
              void signOut().then(() => router.replace('/auth'));
            }}
          />
        </View>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    gap: 6,
  },
  wsChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    maxWidth: 150,
  },
  wsName: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  screenTitle: {
    flex: 1,
    fontSize: fontSize.sm,
    fontWeight: '700',
    textAlign: 'center',
  },
  rightCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sheetHint: {
    fontSize: fontSize.xs,
    marginBottom: spacing.md,
  },
  wsOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  wsOptionName: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  wsOptionSub: {
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  manageFamilyLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    borderTopWidth: 1,
    marginTop: spacing.xs,
  },
  manageFamilyText: {
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  themeSection: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    marginTop: spacing.xs,
  },
  themeRow: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 4,
    gap: 4,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    borderRadius: radius.sm,
  },
  logoutSection: {
    borderTopWidth: 1,
    paddingTop: spacing.md,
    marginTop: spacing.md,
  },
});
