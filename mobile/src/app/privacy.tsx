import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton, BottomSheetModal, Card } from '../components/common/UIPrimitives';
import { useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';

/**
 * Privacy & Transparency onboarding screen (flow.md Section 5).
 * Displays the exact mandatory privacy message before registration, plus full
 * Privacy Policy and Terms of Service modals.
 */
export default function PrivacyScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const setPrivacyAccepted = useAppStore((s) => s.setPrivacyAccepted);
  const [policyModal, setPolicyModal] = useState<'privacy' | 'terms' | null>(null);

  const handleStartRegistration = async (): Promise<void> => {
    await setPrivacyAccepted(true);
    router.replace('/auth');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={[styles.heroBadge, { backgroundColor: colors.primarySoft }]}>
          <Ionicons name="shield-checkmark" size={36} color={colors.primary} />
        </View>

        <Text style={[styles.headline, { color: colors.text }]}>Selamat Datang!</Text>
        <Text style={[styles.subHeadline, { color: colors.primary }]}>
          Privasi Keuangan Anda Adalah Prioritas Kami.
        </Text>

        <Card style={{ marginTop: spacing.lg }}>
          <Text style={[styles.paragraph, { color: colors.text }]}>
            Aplikasi ini dirancang agar data keuangan Anda tetap berada dalam kendali Anda sendiri.
          </Text>
          <Text style={[styles.paragraph, { color: colors.text }]}>
            Seluruh data keuangan seperti pemasukan, pengeluaran, saldo, tabungan, dan tujuan
            keuangan disimpan menggunakan Google Spreadsheet milik Anda sendiri.
          </Text>
          <Text style={[styles.paragraph, { color: colors.text }]}>
            Kami sebagai pengembang tidak mengumpulkan data transaksi keuangan Anda ke database
            aplikasi.
          </Text>
          <Text style={[styles.paragraph, { color: colors.text }]}>
            Kami hanya mengelola informasi biodata dan administrasi akun, seperti nama, alamat,
            identitas pengguna, serta informasi keanggotaan keluarga untuk keperluan operasional
            aplikasi.
          </Text>
          <Text style={[styles.paragraph, { color: colors.text }]}>
            Kami tidak menyediakan dashboard bagi developer untuk melihat data keuangan pribadi
            maupun keluarga Anda.
          </Text>
          <Text style={[styles.paragraphBold, { color: colors.primary }]}>
            Anda tetap memiliki kendali terhadap data keuangan Anda sendiri.
          </Text>
        </Card>

        <View style={styles.linksRow}>
          <AppButton
            title="Privacy Policy"
            variant="secondary"
            icon="document-text-outline"
            onPress={() => setPolicyModal('privacy')}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Terms of Service"
            variant="secondary"
            icon="reader-outline"
            onPress={() => setPolicyModal('terms')}
            style={{ flex: 1 }}
          />
        </View>

        <AppButton
          title="Daftar Sekarang"
          icon="arrow-forward-circle"
          onPress={() => {
            void handleStartRegistration();
          }}
          style={{ marginTop: spacing.md }}
        />
      </ScrollView>

      <BottomSheetModal
        visible={policyModal === 'privacy'}
        title="Kebijakan Privasi (Privacy Policy)"
        onClose={() => setPolicyModal(null)}
      >
        <Text style={[styles.modalBody, { color: colors.text }]}>
          1. Data yang Dikumpulkan di Database Administrasi (Supabase):{'\n'}
          • Identitas akun (UUID, alamat email autentikasi).{'\n'}
          • Biodata wajib: Nama lengkap dan alamat lengkap.{'\n'}
          • Administrasi workspace personal & keluarga, daftar anggota, kode undangan (disimpan
          dalam bentuk hash SHA-256), serta perangkat yang login.{'\n\n'}
          2. Data yang TIDAK Pernah Dikumpulkan ke Supabase:{'\n'}
          • Nominal pemasukan, pengeluaran, saldo, riwayat transaksi, tabungan, maupun tujuan
          keuangan (Financial Goals).{'\n\n'}
          3. Penyimpanan Data Keuangan (Google Sheets & Google Drive):{'\n'}
          • Data transaksi disimpan langsung dari perangkat Anda ke Google Spreadsheet milik Anda
          menggunakan OAuth token akun Google Anda (scope: spreadsheets & drive.file).{'\n'}
          • Foto struk belanja disimpan di Google Drive milik Anda dan tautannya dicatat di
          Spreadsheet Anda.{'\n\n'}
          4. Pemrosesan AI / OCR Pihak Ketiga:{'\n'}
          • Apabila Anda menggunakan fitur Scan Struk Belanja, foto struk dikirim melalui fungsi
          proxy terautentikasi ke layanan AI pihak ketiga (Google Gemini Vision API) semata-mata
          untuk mengekstrak teks struk. Foto maupun hasil ekstraksi tidak disimpan di server
          pengembang.{'\n\n'}
          5. Retensi & Penghapusan Akun:{'\n'}
          • Data administrasi disimpan selama akun Anda aktif. Anda dapat menghapus akun secara
          permanen kapan saja melalui menu Pengaturan → Hapus Akun. File Google Spreadsheet tetap
          menjadi milik Anda di Google Drive.
        </Text>
      </BottomSheetModal>

      <BottomSheetModal
        visible={policyModal === 'terms'}
        title="Ketentuan Layanan (Terms of Service)"
        onClose={() => setPolicyModal(null)}
      >
        <Text style={[styles.modalBody, { color: colors.text }]}>
          1. Penggunaan Aplikasi:{'\n'}
          • Setiap pengguna wajib melakukan registrasi satu kali dengan nama lengkap dan alamat yang
          benar.{'\n\n'}
          2. Tanggung Jawab Google Spreadsheet:{'\n'}
          • Karena data keuangan berada di Google Spreadsheet milik Anda sendiri, Anda bertanggung
          jawab menjaga keamanan akun Google Anda dan mengatur izin akses (Share) ketika berbagi
          workspace keluarga.{'\n\n'}
          3. Fitur AI Scan Struk:{'\n'}
          • Hasil pembacaan AI wajib Anda periksa dan konfirmasi sebelum disimpan menjadi
          transaksi.{'\n\n'}
          4. Ketersediaan Layanan:{'\n'}
          • Aplikasi mendukung penggunaan offline-first di perangkat dan menyinkronkan data ke
          Google Sheets saat koneksi internet tersedia.
        </Text>
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    padding: spacing.xl,
  },
  heroBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  headline: {
    fontSize: fontSize.xxl,
    fontWeight: '800',
    textAlign: 'center',
  },
  subHeadline: {
    fontSize: fontSize.md,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 4,
  },
  paragraph: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    marginBottom: spacing.sm,
  },
  paragraphBold: {
    fontSize: fontSize.sm,
    fontWeight: '700',
    lineHeight: 21,
    marginTop: spacing.xs,
  },
  linksRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  modalBody: {
    fontSize: fontSize.sm,
    lineHeight: 21,
    paddingBottom: spacing.xl,
  },
});

