import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ErrorBanner,
  KeyboardAwareFormScroll,
  TextField,
} from '../components/common/UIPrimitives';
import {
  findNearestIndonesianRegion,
  INDONESIAN_REGIONS,
  type RegionProvince,
} from '../constants/regions';
import { completeRegistration } from '../services/supabase/adminService';
import { useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { errorMessage } from '../utils/errors';
import { normalizeWhatsAppNumber, profileSchema } from '../utils/validation';

/**
 * Ensures users who confirmed their email after sign-up still complete
 * mandatory biodata (`fullName`, `whatsappNumber`, `province`, `city`, `address`)
 * and get their Personal Workspace created.
 */
export default function CompleteProfileScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const bootstrapSession = useAppStore((s) => s.bootstrapSession);
  const signOut = useAppStore((s) => s.signOut);
  const showToast = useAppStore((s) => s.showToast);

  const [fullName, setFullName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [selectedProvinceObj, setSelectedProvinceObj] = useState<RegionProvince | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUseCurrentLocation = (): void => {
    const geo = (
      globalThis as unknown as {
        navigator?: {
          geolocation?: {
            getCurrentPosition: (
              success: (pos: { coords: { latitude: number; longitude: number } }) => void,
              error?: () => void,
            ) => void;
          };
        };
      }
    ).navigator?.geolocation;

    if (!geo?.getCurrentPosition) {
      setRegionModalOpen(true);
      return;
    }

    geo.getCurrentPosition(
      (pos) => {
        const nearest = findNearestIndonesianRegion(pos.coords.latitude, pos.coords.longitude);
        setProvince(nearest.province);
        setCity(nearest.city);
        setLatitude(pos.coords.latitude);
        setLongitude(pos.coords.longitude);
        showToast('success', `Lokasi terdeteksi: ${nearest.city}, ${nearest.province}`);
      },
      () => {
        setRegionModalOpen(true);
      },
    );
  };

  const handleSave = async (): Promise<void> => {
    setError(null);
    const parsed = profileSchema.safeParse({
      fullName,
      whatsappNumber,
      province,
      city,
      address,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Biodata belum lengkap.');
      return;
    }
    setLoading(true);
    try {
      await completeRegistration({
        fullName: parsed.data.fullName,
        whatsappNumber: normalizeWhatsAppNumber(parsed.data.whatsappNumber),
        province: parsed.data.province,
        city: parsed.data.city,
        latitude,
        longitude,
        address: parsed.data.address,
      });
      await bootstrapSession();
      router.replace('/(tabs)');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAwareFormScroll contentContainerStyle={styles.container}>
        <ErrorBanner message={error} />
        <Card>
          <Text style={[styles.title, { color: colors.text }]}>Lengkapi Biodata Wajib</Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            Masukkan nama lengkap, nomor WhatsApp, daerah, dan alamat lengkap Anda untuk
            mengaktifkan Personal Workspace.
          </Text>
          <TextField
            label="Nama Lengkap *"
            value={fullName}
            onChangeText={setFullName}
            placeholder="Nama lengkap Anda"
          />
          <TextField
            label="Nomor WhatsApp *"
            value={whatsappNumber}
            onChangeText={setWhatsappNumber}
            placeholder="081234567890"
            keyboardType="phone-pad"
          />

          <Text style={[styles.fieldLabel, { color: colors.text }]}>Daerah / Lokasi *</Text>
          {province && city ? (
            <Text style={{ fontSize: fontSize.sm, fontWeight: '700', color: colors.primary, marginBottom: 6 }}>
              {city}, {province}
            </Text>
          ) : null}
          <View style={styles.locRow}>
            <AppButton
              title="Lokasi Saat Ini (GPS)"
              variant="secondary"
              icon="locate"
              onPress={handleUseCurrentLocation}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Pilih Daerah"
              variant="secondary"
              icon="map-outline"
              onPress={() => {
                setSelectedProvinceObj(null);
                setRegionModalOpen(true);
              }}
              style={{ flex: 1 }}
            />
          </View>

          <TextField
            label="Alamat Lengkap *"
            value={address}
            onChangeText={setAddress}
            placeholder="Alamat lengkap Anda"
            multiline
          />
          <AppButton
            title="Simpan & Masuk ke Dashboard"
            loading={loading}
            onPress={() => {
              void handleSave();
            }}
          />
        </Card>
        <AppButton
          title="Keluar (Logout)"
          variant="ghost"
          onPress={() => {
            void signOut().then(() => router.replace('/auth'));
          }}
        />
      </KeyboardAwareFormScroll>

      <BottomSheetModal
        visible={regionModalOpen}
        title={selectedProvinceObj ? `Pilih Kota di ${selectedProvinceObj.province}` : 'Pilih Provinsi'}
        onClose={() => {
          setRegionModalOpen(false);
          setSelectedProvinceObj(null);
        }}
      >
        {!selectedProvinceObj
          ? INDONESIAN_REGIONS.map((prov) => (
              <Pressable
                key={prov.province}
                onPress={() => setSelectedProvinceObj(prov)}
                style={[styles.regionRow, { borderBottomColor: colors.border }]}
              >
                <Text style={{ fontSize: fontSize.sm, fontWeight: '700', color: colors.text, flex: 1 }}>
                  {prov.province}
                </Text>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            ))
          : selectedProvinceObj.cities.map((c) => (
              <Pressable
                key={c.city}
                onPress={() => {
                  setProvince(selectedProvinceObj.province);
                  setCity(c.city);
                  setLatitude(c.latitude);
                  setLongitude(c.longitude);
                  setRegionModalOpen(false);
                  setSelectedProvinceObj(null);
                }}
                style={[styles.regionRow, { borderBottomColor: colors.border }]}
              >
                <Text style={{ fontSize: fontSize.sm, fontWeight: '700', color: colors.text, flex: 1 }}>
                  {c.city}
                </Text>
                <Ionicons name="checkmark" size={18} color={colors.primary} />
              </Pressable>
            ))}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  title: { fontSize: fontSize.lg, fontWeight: '700', marginBottom: 4 },
  sub: { fontSize: fontSize.xs, marginBottom: spacing.md },
  fieldLabel: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: 6 },
  locRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
});
