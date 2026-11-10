import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ConfirmDialog,
  MoneyField,
  TextField,
} from '../../components/common/UIPrimitives';
import { WorkspaceHeader } from '../../components/common/WorkspaceHeader';
import type { UserDevice } from '../../entities/admin';
import {
  getOpeningBalance,
  setOpeningBalance,
} from '../../repositories/localRepository';
import {
  deleteMyAccount,
  listMyDevices,
  updateMyProfile,
} from '../../services/supabase/adminService';
import {
  checkForAppUpdate,
  getCurrentAppVersion,
} from '../../services/updates/updateService';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatDateTime } from '../../utils/date';
import { errorMessage } from '../../utils/errors';

/**
 * Settings & Additional Menus screen (flow.md Section 21):
 *  - Navigation to Google Spreadsheet, Sinkronisasi, Manajemen Kategori, Workspace & Keluarga, Laporan PDF.
 *  - Account Biodata management, Device management, Version check, Account Deletion, and Logout.
 */
export default function SettingsTabScreen(): React.JSX.Element {
  const { colors, themeMode, setThemeMode } = useTheme();
  const profile = useAppStore((s) => s.profile);
  const userEmail = useAppStore((s) => s.userEmail);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const refreshWorkspaces = useAppStore((s) => s.refreshWorkspaces);
  const setUpdateStatus = useAppStore((s) => s.setUpdateStatus);
  const signOut = useAppStore((s) => s.signOut);
  const showToast = useAppStore((s) => s.showToast);
  const activeWorkspace = useActiveWorkspace();

  const [editProfileOpen, setEditProfileOpen] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [openingOpen, setOpeningOpen] = useState(false);
  const [openingAmount, setOpeningAmount] = useState<number>(0);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const [fullName, setFullName] = useState(profile?.fullName ?? '');
  const [whatsappNumber, setWhatsappNumber] = useState(profile?.whatsappNumber ?? '');
  const [province, setProvince] = useState(profile?.province ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [address, setAddress] = useState(profile?.address ?? '');
  const [devices, setDevices] = useState<UserDevice[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFullName(profile?.fullName ?? '');
    setWhatsappNumber(profile?.whatsappNumber ?? '');
    setProvince(profile?.province ?? '');
    setCity(profile?.city ?? '');
    setAddress(profile?.address ?? '');
  }, [profile]);

  const handleSaveProfile = async (): Promise<void> => {
    setLoading(true);
    try {
      await updateMyProfile({
        fullName,
        whatsappNumber,
        province,
        city,
        address,
      });
      await refreshWorkspaces();
      setEditProfileOpen(false);
      showToast('success', 'Biodata akun berhasil diperbarui.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDevices = async (): Promise<void> => {
    setDevicesOpen(true);
    try {
      const list = await listMyDevices();
      setDevices(list);
    } catch (err) {
      showToast('error', errorMessage(err));
    }
  };

  const handleOpenOpeningBalance = async (): Promise<void> => {
    if (!activeWorkspace) return;
    const val = await getOpeningBalance(activeWorkspace.id);
    setOpeningAmount(val);
    setOpeningOpen(true);
  };

  const handleSaveOpeningBalance = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setLoading(true);
    try {
      await setOpeningBalance(activeWorkspace.id, openingAmount);
      setOpeningOpen(false);
      showToast('success', 'Saldo awal berhasil diperbarui.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleCheckUpdate = async (): Promise<void> => {
    const res = await checkForAppUpdate();
    if (res.decision === 'none') {
      showToast('info', `Anda sudah menggunakan versi terbaru (v${res.currentVersion}).`);
    } else {
      setUpdateStatus(res.decision, res.remoteInfo);
    }
  };

  const handleDeleteAccount = async (): Promise<void> => {
    setLoading(true);
    try {
      await deleteMyAccount();
      await signOut();
      setDeleteConfirmOpen(false);
      router.replace('/auth');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const menuItems: {
    icon: keyof typeof Ionicons.glyphMap;
    title: string;
    subtitle: string;
    onPress: () => void;
  }[] = [
    {
      icon: 'logo-google',
      title: 'Google Spreadsheet',
      subtitle: activeWorkspace?.spreadsheetId
        ? `Terhubung (${googleEmail ?? 'Akun Google'})`
        : 'Hubungkan atau buat spreadsheet keuangan',
      onPress: () => router.push('/spreadsheet'),
    },
    {
      icon: 'sync',
      title: 'Sinkronisasi & Antrean Offline',
      subtitle: 'Sync manual, resolusi konflik, dan log sinkronisasi',
      onPress: () => router.push('/sync'),
    },
    {
      icon: 'wallet-outline',
      title: 'Saldo Awal Workspace',
      subtitle: 'Masukkan saldo awal tabungan/kas sebelum mencatat transaksi baru',
      onPress: () => {
        void handleOpenOpeningBalance();
      },
    },
    {
      icon: 'pricetags',
      title: 'Manajemen Kategori',
      subtitle: 'Atur semua kategori Pemasukan, Pengeluaran, Goals, dan Lainnya',
      onPress: () => router.push('/categories'),
    },
    {
      icon: 'people',
      title: 'Workspace & Manajemen Keluarga',
      subtitle: 'Buat keluarga, kode undangan, kelola anggota & berpindah workspace',
      onPress: () => router.push('/family'),
    },
    {
      icon: 'document-text',
      title: 'Laporan Keuangan & Export PDF',
      subtitle: 'Laporan bulanan, filter kategori, pratinjau & unduh PDF',
      onPress: () => router.push('/reports'),
    },
    {
      icon: 'phone-portrait-outline',
      title: 'Perangkat Terdaftar',
      subtitle: 'Lihat daftar perangkat yang terhubung ke akun Anda',
      onPress: () => {
        void handleOpenDevices();
      },
    },
    {
      icon: 'cloud-download-outline',
      title: `Periksa Pembaruan Aplikasi (v${getCurrentAppVersion()})`,
      subtitle: 'Cek versi terbaru melalui Supabase & EAS Update',
      onPress: () => {
        void handleCheckUpdate();
      },
    },
  ];

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <WorkspaceHeader title="Pengaturan" />
      <ScrollView contentContainerStyle={styles.container}>
        <Card onPress={() => setEditProfileOpen(true)}>
          <View style={styles.profileRow}>
            <View style={[styles.avatar, { backgroundColor: colors.primarySoft }]}>
              <Ionicons name="person" size={24} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.profileName, { color: colors.text }]}>
                {profile?.fullName ?? 'Pengguna'}
              </Text>
              <Text style={[styles.profileSub, { color: colors.textMuted }]}>
                {userEmail ?? '-'}
                {profile?.whatsappNumber ? ` • WA: ${profile.whatsappNumber}` : ''}
              </Text>
              {profile?.city || profile?.province ? (
                <Text style={[styles.profileSub, { color: colors.primary, fontWeight: '600' }]}>
                  {[profile?.city, profile?.province].filter(Boolean).join(', ')}
                </Text>
              ) : null}
              <Text numberOfLines={2} style={[styles.profileSub, { color: colors.textMuted }]}>
                {profile?.address ?? ''}
              </Text>
            </View>
            <Ionicons name="create-outline" size={20} color={colors.primary} />
          </View>
        </Card>

        {/* Theme Mode Selector (Light / Dark / System) */}
        <Card>
          <Text style={[styles.menuTitle, { color: colors.text, marginBottom: spacing.sm }]}>
            Mode Tampilan (Tema Aplikasi)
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
                  <Ionicons
                    name={icon}
                    size={15}
                    color={active ? '#FFFFFF' : colors.text}
                  />
                  <Text
                    style={[
                      styles.themeBtnText,
                      { color: active ? '#FFFFFF' : colors.text },
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={{ paddingVertical: spacing.sm }}>
          {menuItems.map((item, idx) => (
            <Pressable
              key={item.title}
              onPress={item.onPress}
              style={[
                styles.menuRow,
                idx < menuItems.length - 1 && {
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                },
              ]}
            >
              <View style={[styles.menuIcon, { backgroundColor: colors.surfaceAlt }]}>
                <Ionicons name={item.icon} size={20} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.menuTitle, { color: colors.text }]}>{item.title}</Text>
                <Text style={[styles.menuSub, { color: colors.textMuted }]}>{item.subtitle}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
            </Pressable>
          ))}
        </Card>

        {/*Separated Danger Zone with generous spacing to prevent accidental clicks (Requirement #8) */}
        <View style={[styles.dangerZoneWrap, { borderTopColor: colors.border }]}>
          <Text style={[styles.dangerZoneHint, { color: colors.textMuted }]}>
            Untuk keluar dari akun (Logout), ketuk nama Workspace di bagian atas layar. Tombol di
            bawah ini khusus untuk menghapus akun secara permanen:
          </Text>
          <AppButton
            title="Hapus Akun Permanen"
            variant="danger"
            icon="trash-outline"
            onPress={() => setDeleteConfirmOpen(true)}
          />
        </View>
      </ScrollView>

      <BottomSheetModal
        visible={editProfileOpen}
        title="Ubah Biodata Akun"
        onClose={() => setEditProfileOpen(false)}
      >
        <TextField label="Nama Lengkap *" value={fullName} onChangeText={setFullName} />
        <TextField
          label="Nomor WhatsApp *"
          value={whatsappNumber}
          onChangeText={setWhatsappNumber}
          keyboardType="phone-pad"
          placeholder="081234567890"
        />
        <TextField
          label="Provinsi"
          value={province}
          onChangeText={setProvince}
          placeholder="Contoh: DKI Jakarta"
        />
        <TextField
          label="Kota / Kabupaten"
          value={city}
          onChangeText={setCity}
          placeholder="Contoh: Jakarta Selatan"
        />
        <TextField
          label="Alamat Lengkap *"
          value={address}
          onChangeText={setAddress}
          multiline
        />
        <AppButton
          title="Simpan Biodata"
          loading={loading}
          onPress={() => {
            void handleSaveProfile();
          }}
        />
      </BottomSheetModal>

      <BottomSheetModal
        visible={openingOpen}
        title="Atur Saldo Awal Workspace"
        onClose={() => setOpeningOpen(false)}
      >
        <Text style={[styles.menuSub, { color: colors.textMuted, marginBottom: spacing.md }]}>
          Masukkan saldo uang/tabungan awal yang sudah Anda miliki pada workspace{' '}
          {activeWorkspace?.name ?? 'ini'} sebelum memulai pencatatan transaksi baru.
        </Text>
        <MoneyField
          label="Nominal Saldo Awal (Rp)"
          value={openingAmount}
          onChangeValue={setOpeningAmount}
        />
        <AppButton
          title="Simpan Saldo Awal"
          loading={loading}
          onPress={() => {
            void handleSaveOpeningBalance();
          }}
        />
      </BottomSheetModal>

      <BottomSheetModal
        visible={devicesOpen}
        title="Perangkat Terdaftar"
        onClose={() => setDevicesOpen(false)}
      >
        {devices.map((d) => (
          <View
            key={d.id}
            style={[styles.deviceItem, { borderBottomColor: colors.border }]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.text }]}>
                {d.deviceName ?? d.platform.toUpperCase()} (v{d.appVersion ?? '1.0.0'})
              </Text>
              <Text style={[styles.menuSub, { color: colors.textMuted }]}>
                Aktif terakhir: {formatDateTime(d.lastActiveAt)}
              </Text>
            </View>
          </View>
        ))}
      </BottomSheetModal>

      <ConfirmDialog
        visible={deleteConfirmOpen}
        title="Hapus Akun Permanen?"
        message="Seluruh biodata dan keanggotaan workspace di Supabase akan dihapus. File Google Spreadsheet di Google Drive Anda tetap menjadi milik Anda."
        confirmLabel="Ya, Hapus Akun"
        danger
        loading={loading}
        onCancel={() => setDeleteConfirmOpen(false)}
        onConfirm={() => {
          void handleDeleteAccount();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { fontSize: fontSize.lg, fontWeight: '700' },
  profileSub: { fontSize: fontSize.xs, marginTop: 2 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: 12,
  },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuTitle: { fontSize: fontSize.sm, fontWeight: '700' },
  menuSub: { fontSize: fontSize.xs, marginTop: 2 },
  deviceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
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
    gap: 6,
    paddingVertical: 9,
    borderRadius: radius.sm,
  },
  themeBtnText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  dangerZoneWrap: {
    marginTop: 56,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xl,
    borderTopWidth: 1,
  },
  dangerZoneHint: {
    fontSize: fontSize.xs,
    lineHeight: 18,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
});

