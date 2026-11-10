import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import React, { useState } from 'react';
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
import {
  disconnectGoogleAccount,
  signInWithGoogle,
} from '../services/google/googleAuth';
import {
  type DriveSpreadsheetItem,
  extractSpreadsheetId,
  listUserSpreadsheets,
} from '../services/google/googleDriveService';
import {
  checkSpreadsheetAccess,
  createFinanceSpreadsheet,
  googleSheetsDataSource,
} from '../services/google/googleSheetsDataSource';
import {
  disconnectWorkspaceDataSource,
  saveWorkspaceDataSource,
  updateMyProfile,
} from '../services/supabase/adminService';
import { syncWorkspace } from '../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { errorMessage } from '../utils/errors';

/**
 * Connect & Manage Google Spreadsheet screen (flow.md Section 6):
 *  - Connect Google Account via OAuth (minimal scopes: spreadsheets + drive.file)
 *  - Create a brand-new Spreadsheet automatically (creates all 6 sheets + headers)
 *  - Connect an existing Spreadsheet by URL/ID or pick from Google Drive list
 *  - Validate / repair spreadsheet structure
 *  - Trigger initial / manual synchronization
 *  - Disconnect spreadsheet
 *  - Clear guidance for Family Workspace sharing via Google Sheets "Share" button
 */
export default function SpreadsheetScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const googleEmail = useAppStore((s) => s.googleEmail);
  const setGoogleEmail = useAppStore((s) => s.setGoogleEmail);
  const refreshWorkspaces = useAppStore((s) => s.refreshWorkspaces);
  const showToast = useAppStore((s) => s.showToast);

  const [newSheetTitle, setNewSheetTitle] = useState(
    `Keuangan ${activeWorkspace?.name ?? 'Personal'} - Gigan Finance`,
  );
  const [existingInput, setExistingInput] = useState(activeWorkspace?.spreadsheetId ?? '');
  const [driveFiles, setDriveFiles] = useState<DriveSpreadsheetItem[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [validationMessage, setValidationMessage] = useState<string | null>(null);

  const canManageWorkspace =
    activeWorkspace?.role === 'owner' || activeWorkspace?.role === 'admin';

  const handleConnectGoogle = async (): Promise<void> => {
    setError(null);
    setLoading(true);
    try {
      const info = await signInWithGoogle();
      setGoogleEmail(info.email);
      await updateMyProfile({ googleEmail: info.email });
      showToast('success', `Terhubung dengan akun Google ${info.email}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnectGoogle = async (): Promise<void> => {
    setLoading(true);
    try {
      await disconnectGoogleAccount();
      setGoogleEmail(null);
      showToast('info', 'Akun Google telah diputuskan dari perangkat ini.');
    } finally {
      setLoading(false);
    }
  };

  const handleCreateNewSpreadsheet = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setError(null);
    setLoading(true);
    try {
      const title =
        newSheetTitle.trim() || `Keuangan ${activeWorkspace.name} - Gigan Finance`;
      const created = await createFinanceSpreadsheet(title);
      await saveWorkspaceDataSource({
        workspaceId: activeWorkspace.id,
        spreadsheetId: created.spreadsheetId,
        ownerGoogleEmail: googleEmail,
      });
      await refreshWorkspaces();

      const syncRes = await syncWorkspace({
        workspaceId: activeWorkspace.id,
        spreadsheetId: created.spreadsheetId,
      });
      if (syncRes.errorMessage) {
        setError(syncRes.errorMessage);
      } else {
        showToast(
          'success',
          'Spreadsheet baru berhasil dibuat, diinisialisasi, dan disinkronkan!',
        );
      }
      setExistingInput(created.spreadsheetId);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleConnectExisting = async (rawIdOrUrl: string): Promise<void> => {
    if (!activeWorkspace) return;
    setError(null);
    const extracted = extractSpreadsheetId(rawIdOrUrl);
    if (!extracted) {
      setError('Masukkan URL Google Spreadsheet atau Spreadsheet ID yang valid.');
      return;
    }

    setLoading(true);
    try {
      await checkSpreadsheetAccess(extracted);
      const val = await googleSheetsDataSource.ensureStructure(extracted);
      if (canManageWorkspace) {
        await saveWorkspaceDataSource({
          workspaceId: activeWorkspace.id,
          spreadsheetId: extracted,
          ownerGoogleEmail: activeWorkspace.ownerGoogleEmail ?? googleEmail,
        });
        await refreshWorkspaces();
      }
      const syncRes = await syncWorkspace({
        workspaceId: activeWorkspace.id,
        spreadsheetId: extracted,
      });
      if (syncRes.errorMessage) {
        setError(syncRes.errorMessage);
      } else {
        setValidationMessage(
          val.valid
            ? 'Struktur spreadsheet valid & sinkronisasi awal berhasil.'
            : `Struktur diperbaiki otomatis (${[...val.missingSheets, ...val.repairedColumns].join('; ')}) & sinkronisasi berhasil.`,
        );
        showToast('success', 'Spreadsheet terhubung & tersinkronisasi!');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDrivePicker = async (): Promise<void> => {
    setError(null);
    setLoading(true);
    try {
      const files = await listUserSpreadsheets();
      setDriveFiles(files);
      setPickerOpen(true);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleValidateAndSync = async (): Promise<void> => {
    if (!activeWorkspace?.spreadsheetId) return;
    setError(null);
    setValidationMessage(null);
    setLoading(true);
    try {
      const val = await googleSheetsDataSource.ensureStructure(activeWorkspace.spreadsheetId);
      const syncRes = await syncWorkspace({
        workspaceId: activeWorkspace.id,
        spreadsheetId: activeWorkspace.spreadsheetId,
        includeFailed: true,
      });
      if (syncRes.errorMessage) {
        setError(syncRes.errorMessage);
      } else {
        setValidationMessage(
          `Struktur Sheet: ${val.valid ? 'Lengkap (6 sheet sesuai standar)' : 'Diperbaiki otomatis'} • Terkirim: ${syncRes.pushed}, Diterima: ${syncRes.pulled}`,
        );
        showToast('success', 'Validasi struktur & sinkronisasi berhasil!');
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnectSpreadsheet = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setLoading(true);
    try {
      await disconnectWorkspaceDataSource(activeWorkspace.id);
      await refreshWorkspaces();
      setDisconnectOpen(false);
      showToast('info', 'Koneksi spreadsheet untuk workspace ini telah diputuskan.');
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

      {validationMessage ? (
        <Card style={{ backgroundColor: colors.incomeSoft, borderColor: colors.income }}>
          <Text style={{ color: colors.income, fontSize: fontSize.xs, fontWeight: '700' }}>
            {validationMessage}
          </Text>
        </Card>
      ) : null}

      {/* 1. Google Account Connection */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>1. Koneksi Akun Google (OAuth)</Text>
        <Text style={[styles.sub, { color: colors.textMuted }]}>
          Akun Google digunakan untuk mengakses Google Spreadsheet milik Anda atau yang dibagikan
          oleh Owner keluarga kepada Anda.
        </Text>

        {googleEmail ? (
          <View style={[styles.connectedBox, { backgroundColor: colors.primarySoft }]}>
            <Ionicons name="checkmark-circle" size={20} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.connectedEmail, { color: colors.primary }]}>{googleEmail}</Text>
              <Text style={[styles.sub, { color: colors.textMuted }]}>
                Berikan email ini ke Owner jika Anda bergabung di Workspace Keluarga.
              </Text>
            </View>
            <AppButton
              title="Putuskan"
              variant="secondary"
              onPress={() => {
                void handleDisconnectGoogle();
              }}
            />
          </View>
        ) : (
          <AppButton
            title="Connect Google Account"
            icon="logo-google"
            loading={loading}
            onPress={() => {
              void handleConnectGoogle();
            }}
          />
        )}
      </Card>

      {/* Google Drive & Spreadsheet Capacity Notice (Requirement #4) */}
      <Card style={{ backgroundColor: colors.infoSoft, borderColor: colors.info }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: 4 }}>
          <Ionicons name="cloud-done-outline" size={20} color={colors.info} />
          <Text style={[styles.title, { color: colors.info, marginBottom: 0 }]}>
            Informasi Kapasitas Google Drive & Spreadsheet
          </Text>
        </View>
        <Text style={[styles.sub, { color: colors.info, marginBottom: spacing.sm }]}>
          Untuk melihat sisa kapasitas penyimpanan Google Drive dan Google Spreadsheet Anda, silakan
          cek langsung di akun email Google ({googleEmail ?? 'Gmail'}) masing-masing. Untuk melihat
          pemakaian penyimpanan offline di HP, buka menu Sinkronisasi.
        </Text>
        <AppButton
          title="Cek Kapasitas di Akun Google Drive"
          variant="secondary"
          icon="open-outline"
          onPress={() => {
            void Linking.openURL('https://drive.google.com/drive/quota');
          }}
        />
      </Card>

      {/* 2. Active Workspace Connection Status */}
      <Card>
        <Text style={[styles.title, { color: colors.text }]}>
          2. Status Spreadsheet Workspace ({activeWorkspace?.name})
        </Text>
        {activeWorkspace?.spreadsheetId ? (
          <>
            <View style={[styles.statusLine, { backgroundColor: colors.surfaceAlt }]}>
              <Text style={[styles.idLabel, { color: colors.textMuted }]}>Spreadsheet ID:</Text>
              <Text selectable style={[styles.idValue, { color: colors.text }]}>
                {activeWorkspace.spreadsheetId}
              </Text>
              {activeWorkspace.ownerGoogleEmail ? (
                <Text style={[styles.idLabel, { color: colors.textMuted, marginTop: 4 }]}>
                  Owner Spreadsheet: {activeWorkspace.ownerGoogleEmail}
                </Text>
              ) : null}
            </View>

            {activeWorkspace.type === 'family' ? (
              <View style={[styles.familyTip, { backgroundColor: colors.infoSoft }]}>
                <Ionicons name="information-circle" size={18} color={colors.info} />
                <Text style={[styles.familyTipText, { color: colors.info }]}>
                  Mode Keluarga: Owner cukup menekan tombol &quot;Buka di Google Sheets&quot; di
                  bawah lalu klik &quot;Share / Bagikan&quot; dan tambahkan email Google anggota
                  dengan akses &quot;Editor&quot;. Jika anggota belum diberi akses Editor, aplikasi
                  akan menampilkan informasi yang jelas saat anggota mencoba menyimpan data.
                </Text>
              </View>
            ) : null}

            <View style={styles.btnGrid}>
              <AppButton
                title="Validasi Struktur & Sinkronisasi"
                icon="sync"
                loading={loading}
                onPress={() => {
                  void handleValidateAndSync();
                }}
              />
              <AppButton
                title="Buka di Google Sheets (Share Akses)"
                variant="secondary"
                icon="open-outline"
                onPress={() => {
                  void Linking.openURL(
                    `https://docs.google.com/spreadsheets/d/${activeWorkspace.spreadsheetId}/edit`,
                  );
                }}
              />
              {canManageWorkspace ? (
                <AppButton
                  title="Putuskan Koneksi Spreadsheet"
                  variant="danger"
                  icon="unlink-outline"
                  onPress={() => setDisconnectOpen(true)}
                />
              ) : null}
            </View>
          </>
        ) : (
          <Text style={[styles.sub, { color: colors.warning }]}>
            Belum ada Google Spreadsheet yang terhubung pada workspace ini.
          </Text>
        )}
      </Card>

      {/* 3. Create or Pick Spreadsheet (for Owner / Admin) */}
      {canManageWorkspace ? (
        <>
          <Card>
            <Text style={[styles.title, { color: colors.text }]}>
              3. Buat Google Spreadsheet Baru Otomatis
            </Text>
            <Text style={[styles.sub, { color: colors.textMuted }]}>
              Sistem akan membuat Spreadsheet baru beserta 6 sheet wajib (Transactions, Categories,
              Financial Goals, Savings, Receipts, Settings) dan header secara otomatis.
            </Text>
            <TextField
              label="Nama Spreadsheet Baru"
              value={newSheetTitle}
              onChangeText={setNewSheetTitle}
            />
            <AppButton
              title="Buat Spreadsheet Baru & Hubungkan"
              icon="add-circle"
              loading={loading}
              onPress={() => {
                void handleCreateNewSpreadsheet();
              }}
            />
          </Card>

          <Card>
            <Text style={[styles.title, { color: colors.text }]}>
              4. Gunakan Spreadsheet yang Sudah Tersedia
            </Text>
            <TextField
              label="URL Google Spreadsheet atau Spreadsheet ID"
              value={existingInput}
              onChangeText={setExistingInput}
              placeholder="https://docs.google.com/spreadsheets/d/1AbC.../edit"
              autoCapitalize="none"
            />
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <AppButton
                title="Pilih dari Drive"
                variant="secondary"
                icon="folder-open-outline"
                loading={loading}
                onPress={() => {
                  void handleOpenDrivePicker();
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                title="Hubungkan"
                icon="link"
                loading={loading}
                onPress={() => {
                  void handleConnectExisting(existingInput);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </Card>
        </>
      ) : null}

      <BottomSheetModal
        visible={pickerOpen}
        title="Pilih Google Spreadsheet Anda"
        onClose={() => setPickerOpen(false)}
      >
        {driveFiles.length === 0 ? (
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            Tidak ditemukan spreadsheet atau Anda dapat menempelkan URL Spreadsheet secara langsung.
          </Text>
        ) : (
          driveFiles.map((f) => (
            <Pressable
              key={f.id}
              onPress={() => {
                setPickerOpen(false);
                setExistingInput(f.id);
                void handleConnectExisting(f.id);
              }}
              style={[styles.fileItem, { borderBottomColor: colors.border }]}
            >
              <Ionicons name="document-text" size={20} color={colors.income} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.fileName, { color: colors.text }]}>{f.name}</Text>
                <Text style={[styles.sub, { color: colors.textMuted }]}>{f.id}</Text>
              </View>
            </Pressable>
          ))
        )}
      </BottomSheetModal>

      <ConfirmDialog
        visible={disconnectOpen}
        title="Putuskan Koneksi Spreadsheet?"
        message="File Spreadsheet di Google Drive Anda tidak akan dihapus, namun aplikasi akan berhenti menyinkronkan workspace ini sampai dihubungkan kembali."
        confirmLabel="Putuskan"
        danger
        loading={loading}
        onCancel={() => setDisconnectOpen(false)}
        onConfirm={() => {
          void handleDisconnectSpreadsheet();
        }}
      />
    </KeyboardAwareFormScroll>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: 4 },
  sub: { fontSize: fontSize.xs, marginBottom: spacing.md, lineHeight: 18 },
  connectedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  connectedEmail: { fontSize: fontSize.sm, fontWeight: '700' },
  statusLine: {
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  idLabel: { fontSize: fontSize.xs },
  idValue: { fontSize: fontSize.xs, fontWeight: '700', marginTop: 2 },
  familyTip: {
    flexDirection: 'row',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  familyTipText: { flex: 1, fontSize: fontSize.xs, lineHeight: 18 },
  btnGrid: { gap: spacing.sm },
  fileItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  fileName: { fontSize: fontSize.sm, fontWeight: '700' },
});

