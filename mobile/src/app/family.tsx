import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ConfirmDialog,
  ErrorBanner,
  KeyboardAwareFormScroll,
  TextField,
} from '../components/common/UIPrimitives';
import type { JoinRequest, WorkspaceMember } from '../entities/admin';
import {
  createFamilyWorkspace,
  createInvitationCode,
  decideJoinRequest,
  leaveFamilyWorkspace,
  listPendingJoinRequests,
  listWorkspaceMembers,
  redeemInvitationCode,
  renameWorkspace,
  setMemberRole,
  setMemberStatus,
} from '../services/supabase/adminService';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { errorMessage } from '../utils/errors';
import { familyNameSchema, invitationCodeSchema } from '../utils/validation';

/**
 * Personal & Family Workspace Management screen (flow.md Section 8):
 *  - Switch between Personal and multiple Family workspaces without mixing data.
 *  - Create a new Family Workspace.
 *  - Join an existing Family Workspace using an invitation code.
 *  - Owner/Admin: rename family, generate invitation codes, approve/reject join requests,
 *    deactivate/reactivate/remove members, change roles (Admin/Member/Viewer),
 *    and view each member's Google email to share the Google Spreadsheet with Editor access.
 */
export default function FamilyWorkspaceScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const workspaces = useAppStore((s) => s.workspaces);
  const switchWorkspace = useAppStore((s) => s.switchWorkspace);
  const refreshWorkspaces = useAppStore((s) => s.refreshWorkspaces);
  const showToast = useAppStore((s) => s.showToast);
  const activeWorkspace = useActiveWorkspace();

  const [newFamilyName, setNewFamilyName] = useState('');
  const [joinCode, setJoinCode] = useState('');
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [requiresApproval, setRequiresApproval] = useState(true);

  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [requests, setRequests] = useState<JoinRequest[]>([]);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameVal, setRenameVal] = useState('');
  const [leaveConfirm, setLeaveConfirm] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isFamily = activeWorkspace?.type === 'family';
  const isOwner = activeWorkspace?.role === 'owner';
  const isManager = isOwner || activeWorkspace?.role === 'admin';

  const loadFamilyDetails = useCallback(async () => {
    if (!activeWorkspace || activeWorkspace.type !== 'family') {
      setMembers([]);
      setRequests([]);
      return;
    }
    try {
      const [mList, rList] = await Promise.all([
        listWorkspaceMembers(activeWorkspace.id),
        isManager ? listPendingJoinRequests(activeWorkspace.id) : Promise.resolve([]),
      ]);
      setMembers(mList);
      setRequests(rList);
    } catch (err) {
      setError(errorMessage(err));
    }
  }, [activeWorkspace, isManager]);

  useEffect(() => {
    void loadFamilyDetails();
  }, [loadFamilyDetails]);

  const handleCreateFamily = async (): Promise<void> => {
    setError(null);
    const parsed = familyNameSchema.safeParse({ name: newFamilyName });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Nama keluarga tidak valid.');
      return;
    }
    setLoading(true);
    try {
      const newId = await createFamilyWorkspace(parsed.data.name);
      await refreshWorkspaces();
      await switchWorkspace(newId);
      setNewFamilyName('');
      showToast('success', 'Workspace keluarga berhasil dibuat!');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleJoinFamily = async (): Promise<void> => {
    setError(null);
    const parsed = invitationCodeSchema.safeParse({ code: joinCode });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Kode undangan tidak valid.');
      return;
    }
    setLoading(true);
    try {
      const res = await redeemInvitationCode(parsed.data.code);
      await refreshWorkspaces();
      setJoinCode('');
      if (res.status === 'pending') {
        showToast(
          'info',
          'Permintaan bergabung terkirim! Menunggu persetujuan Owner keluarga.',
        );
      } else if (res.status === 'already_member') {
        await switchWorkspace(res.workspaceId);
        showToast('info', 'Anda sudah menjadi anggota keluarga ini.');
      } else {
        await switchWorkspace(res.workspaceId);
        showToast('success', 'Berhasil bergabung dengan keluarga!');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateInvite = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setLoading(true);
    try {
      const code = await createInvitationCode({
        workspaceId: activeWorkspace.id,
        requiresApproval,
      });
      setGeneratedCode(code);
      showToast('success', 'Kode undangan berhasil dibuat.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleRename = async (): Promise<void> => {
    if (!activeWorkspace) return;
    const parsed = familyNameSchema.safeParse({ name: renameVal });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Nama tidak valid.');
      return;
    }
    setLoading(true);
    try {
      await renameWorkspace(activeWorkspace.id, parsed.data.name);
      await refreshWorkspaces();
      setRenameOpen(false);
      showToast('success', 'Nama keluarga diperbarui.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveFamily = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setLoading(true);
    try {
      await leaveFamilyWorkspace(activeWorkspace.id);
      await refreshWorkspaces();
      setLeaveConfirm(false);
      showToast('info', 'Anda telah keluar dari workspace keluarga.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAwareFormScroll
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      <ErrorBanner message={error} />

      {/* 1. Workspace Switcher List */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          Daftar Workspace Anda ({workspaces.length})
        </Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          Ketuk workspace untuk berpindah. Data personal dan keluarga terpisah sepenuhnya.
        </Text>
        {workspaces.map((ws) => {
          const active = ws.id === activeWorkspace?.id;
          return (
            <Pressable
              key={ws.id}
              onPress={() => {
                void switchWorkspace(ws.id);
                setGeneratedCode(null);
              }}
              style={[
                styles.wsItem,
                {
                  backgroundColor: active ? colors.primarySoft : colors.surfaceAlt,
                  borderColor: active ? colors.primary : colors.border,
                },
              ]}
            >
              <Ionicons
                name={ws.type === 'family' ? 'people' : 'person'}
                size={20}
                color={active ? colors.primary : colors.text}
              />
              <View style={{ flex: 1 }}>
                <Text style={[styles.wsName, { color: colors.text }]}>{ws.name}</Text>
                <Text style={[styles.wsMeta, { color: colors.textMuted }]}>
                  {ws.type === 'personal'
                    ? 'Personal Workspace'
                    : `Family • ${ws.memberCount} anggota • Role: ${ws.role.toUpperCase()}`}
                </Text>
              </View>
              {active ? (
                <Text style={[styles.activeTag, { color: colors.primary }]}>AKTIF</Text>
              ) : null}
            </Pressable>
          );
        })}
      </Card>

      {/* 2. Active Family Management */}
      {isFamily && activeWorkspace ? (
        <Card>
          <View style={styles.headRow}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: colors.text }]}>
                Kelola Keluarga: {activeWorkspace.name}
              </Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                Role Anda: {activeWorkspace.role.toUpperCase()}
              </Text>
            </View>
            {isOwner ? (
              <AppButton
                title="Ubah Nama"
                variant="secondary"
                onPress={() => {
                  setRenameVal(activeWorkspace.name);
                  setRenameOpen(true);
                }}
              />
            ) : (
              <AppButton
                title="Keluar Keluarga"
                variant="danger"
                onPress={() => setLeaveConfirm(true)}
              />
            )}
          </View>

          {isManager ? (
            <View style={[styles.inviteBox, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Undang Anggota Keluarga
              </Text>
              <Pressable
                onPress={() => setRequiresApproval((v) => !v)}
                style={styles.toggleRow}
              >
                <Ionicons
                  name={requiresApproval ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={colors.primary}
                />
                <Text style={[styles.sub, { color: colors.text, marginBottom: 0 }]}>
                  Wajib persetujuan Owner sebelum anggota masuk
                </Text>
              </Pressable>

              <AppButton
                title="Buat Kode Undangan (Berlaku 72 Jam)"
                icon="key-outline"
                loading={loading}
                onPress={() => {
                  void handleGenerateInvite();
                }}
              />

              {generatedCode ? (
                <View style={[styles.codeDisplay, { borderColor: colors.primary }]}>
                  <Text style={[styles.codeHint, { color: colors.textMuted }]}>
                    Bagikan kode ini ke anggota keluarga (hanya ditampilkan sekali):
                  </Text>
                  <Text selectable style={[styles.codeBig, { color: colors.primary }]}>
                    {generatedCode}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Pending Join Requests (Owner/Admin) */}
          {isManager && requests.length > 0 ? (
            <View style={{ marginTop: spacing.md }}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Permintaan Bergabung ({requests.length})
              </Text>
              {requests.map((r) => (
                <View
                  key={r.id}
                  style={[styles.memberRow, { borderBottomColor: colors.border }]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.wsName, { color: colors.text }]}>{r.fullName}</Text>
                    <Text style={[styles.wsMeta, { color: colors.textMuted }]}>
                      Email: {r.email ?? '-'} • Google: {r.googleEmail ?? 'belum dihubungkan'}
                    </Text>
                  </View>
                  <AppButton
                    title="Terima"
                    onPress={() => {
                      void decideJoinRequest(r.id, true)
                        .then(() => {
                          showToast(
                            'success',
                            `Anggota disetujui! Jangan lupa bagikan akses Editor Google Spreadsheet ke ${r.googleEmail ?? r.email ?? 'email Google anggota'}.`,
                          );
                          return Promise.all([loadFamilyDetails(), refreshWorkspaces()]);
                        })
                        .catch((e) => showToast('error', errorMessage(e)));
                    }}
                  />
                  <AppButton
                    title="Tolak"
                    variant="danger"
                    onPress={() => {
                      void decideJoinRequest(r.id, false).then(() => loadFamilyDetails());
                    }}
                  />
                </View>
              ))}
            </View>
          ) : null}

          {/* Member List */}
          <Text style={[styles.sectionTitle, { color: colors.text, marginTop: spacing.md }]}>
            Anggota Keluarga ({members.length})
          </Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            Penting untuk Owner: Bagikan Google Spreadsheet keluarga ke alamat Email Google
            masing-masing anggota dengan izin &quot;Editor&quot; melalui tombol Share di Google
            Sheets agar anggota dapat menambah/mengedit transaksi.
          </Text>

          {members.map((m) => (
            <View key={m.id} style={[styles.memberCard, { borderColor: colors.border }]}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.wsName, { color: colors.text }]}>
                  {m.fullName} ({m.role.toUpperCase()})
                </Text>
                <Text selectable style={[styles.wsMeta, { color: colors.primary }]}>
                  Email Google (untuk Share Sheet): {m.googleEmail ?? m.email ?? 'Belum terhubung'}
                </Text>
                <Text style={[styles.wsMeta, { color: colors.textMuted }]}>
                  Status: {m.status === 'active' ? 'Aktif' : 'Nonaktif'}
                </Text>
              </View>

              {isManager && m.role !== 'owner' ? (
                <View style={styles.memberActions}>
                  {isOwner ? (
                    <Pressable
                      onPress={() => {
                        const nextRole =
                          m.role === 'member'
                            ? 'admin'
                            : m.role === 'admin'
                              ? 'viewer'
                              : 'member';
                        void setMemberRole(m.id, nextRole).then(() => loadFamilyDetails());
                      }}
                      style={[styles.smallTagBtn, { backgroundColor: colors.surfaceAlt }]}
                    >
                      <Text style={{ fontSize: fontSize.xs, color: colors.text }}>
                        Ubah Role
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      const nextStatus = m.status === 'active' ? 'inactive' : 'active';
                      void setMemberStatus(m.id, nextStatus).then(() => loadFamilyDetails());
                    }}
                    style={[styles.smallTagBtn, { backgroundColor: colors.warningSoft }]}
                  >
                    <Text style={{ fontSize: fontSize.xs, color: colors.warning }}>
                      {m.status === 'active' ? 'Nonaktifkan' : 'Aktifkan'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      void setMemberStatus(m.id, 'removed').then(() =>
                        Promise.all([loadFamilyDetails(), refreshWorkspaces()]),
                      );
                    }}
                    style={[styles.smallTagBtn, { backgroundColor: colors.dangerSoft }]}
                  >
                    <Text style={{ fontSize: fontSize.xs, color: colors.danger }}>Hapus</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ))}
        </Card>
      ) : null}

      {/* 3. Join Family with Invitation Code */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Gabung Workspace Keluarga</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          Masukkan kode undangan dari Owner keluarga. Data personal Anda tetap tersimpan dan tidak
          akan tercampur.
        </Text>
        <TextField
          label="Kode Undangan"
          value={joinCode}
          onChangeText={setJoinCode}
          placeholder="Contoh: A7K9M2P4"
          autoCapitalize="characters"
        />
        <AppButton
          title="Gabung Keluarga"
          icon="enter-outline"
          loading={loading}
          onPress={() => {
            void handleJoinFamily();
          }}
        />
      </Card>

      {/* 4. Create New Family Workspace */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>Buat Workspace Keluarga Baru</Text>
        <TextField
          label="Nama Keluarga"
          value={newFamilyName}
          onChangeText={setNewFamilyName}
          placeholder="Contoh: Keluarga Besar Budi"
        />
        <AppButton
          title="Buat Keluarga"
          icon="people"
          loading={loading}
          onPress={() => {
            void handleCreateFamily();
          }}
        />
      </Card>

      <BottomSheetModal
        visible={renameOpen}
        title="Ubah Nama Keluarga"
        onClose={() => setRenameOpen(false)}
      >
        <TextField label="Nama Keluarga Baru" value={renameVal} onChangeText={setRenameVal} />
        <AppButton
          title="Simpan Nama"
          loading={loading}
          onPress={() => {
            void handleRename();
          }}
        />
      </BottomSheetModal>

      <ConfirmDialog
        visible={leaveConfirm}
        title="Keluar dari Keluarga?"
        message="Anda tidak lagi melihat workspace keluarga ini, namun dapat bergabung kembali menggunakan kode undangan baru."
        confirmLabel="Keluar"
        danger
        loading={loading}
        onCancel={() => setLeaveConfirm(false)}
        onConfirm={() => {
          void handleLeaveFamily();
        }}
      />
    </KeyboardAwareFormScroll>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: 4 },
  sub: { fontSize: fontSize.xs, marginBottom: spacing.md, lineHeight: 18 },
  sectionTitle: { fontSize: fontSize.sm, fontWeight: '700', marginBottom: 6 },
  wsItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginBottom: spacing.sm,
  },
  wsName: { fontSize: fontSize.sm, fontWeight: '700' },
  wsMeta: { fontSize: fontSize.xs, marginTop: 2 },
  activeTag: { fontSize: fontSize.xs, fontWeight: '800' },
  headRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  inviteBox: {
    padding: spacing.md,
    borderRadius: radius.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  codeDisplay: {
    marginTop: spacing.md,
    padding: spacing.md,
    borderWidth: 1,
    borderRadius: radius.md,
    alignItems: 'center',
  },
  codeHint: { fontSize: fontSize.xs },
  codeBig: { fontSize: fontSize.xxl, fontWeight: '800', letterSpacing: 3, marginTop: 4 },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
  },
  memberCard: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  memberActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  smallTagBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
});

