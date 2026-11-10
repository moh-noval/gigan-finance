import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { GiganLogoMark } from '../components/common/GiganLogo';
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
import {
  checkRegistrationUniqueness,
  completeRegistration,
  recordDeviceAndActivity,
} from '../services/supabase/adminService';
import { isSupabaseConfigured, supabase } from '../services/supabase/client';
import { useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { errorMessage, fromSupabaseError } from '../utils/errors';
import { loginSchema, normalizeWhatsAppNumber, registerSchema } from '../utils/validation';

type AuthMode = 'login' | 'register' | 'verify_email' | 'recover' | 'reset_otp';

/**
 * Official Gigan Finance Login, Registration, Email OTP Verification, and Password Reset screen.
 * - Default view on app launch after splash screen: Login (`Masuk`) with link/button below to Register (`Daftar`).
 * - Enforces 1 Account = 1 Device, 1 WhatsApp Number, and 1 Email.
 * - Supports Current GPS Location detection or Indonesian Province/City picker during registration.
 * - Supports in-app 6-digit OTP verification for both Signup Confirmation and Password Reset.
 */
export default function AuthScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const bootstrapSession = useAppStore((s) => s.bootstrapSession);
  const showToast = useAppStore((s) => s.showToast);

  // Requirement #7: First view after splash screen is Login ("Masuk")
  const [mode, setMode] = useState<AuthMode>('login');

  // Registration & Login fields
  const [fullName, setFullName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [address, setAddress] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(true);

  // OTP & Recovery fields
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Region picker & GPS state
  const [regionModalOpen, setRegionModalOpen] = useState(false);
  const [selectedProvinceObj, setSelectedProvinceObj] = useState<RegionProvince | null>(null);
  const [regionSearch, setRegionSearch] = useState('');
  const [detectingGps, setDetectingGps] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredProvinces = useMemo(() => {
    const q = regionSearch.trim().toLowerCase();
    if (!q) return INDONESIAN_REGIONS;
    return INDONESIAN_REGIONS.filter(
      (p) =>
        p.province.toLowerCase().includes(q) ||
        p.cities.some((c) => c.city.toLowerCase().includes(q)),
    );
  }, [regionSearch]);

  /**
   * Detects the user's current GPS coordinates using navigator.geolocation
   * and maps them to the nearest Indonesian Province & City.
   */
  const handleUseCurrentLocation = (): void => {
    setError(null);
    const geo = (
      globalThis as unknown as {
        navigator?: {
          geolocation?: {
            getCurrentPosition: (
              success: (pos: { coords: { latitude: number; longitude: number } }) => void,
              error?: (err: { message?: string }) => void,
              options?: { enableHighAccuracy?: boolean; timeout?: number; maximumAge?: number },
            ) => void;
          };
        };
      }
    ).navigator?.geolocation;

    if (!geo?.getCurrentPosition) {
      showToast(
        'info',
        'Sensor GPS tidak merespons. Silakan pilih Provinsi & Kota/Kabupaten dari daftar.',
      );
      setRegionModalOpen(true);
      return;
    }

    setDetectingGps(true);
    geo.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lon } = pos.coords;
        const nearest = findNearestIndonesianRegion(lat, lon);
        setProvince(nearest.province);
        setCity(nearest.city);
        setLatitude(lat);
        setLongitude(lon);
        setDetectingGps(false);
        showToast(
          'success',
          `Lokasi terdeteksi: ${nearest.city}, ${nearest.province}`,
        );
      },
      () => {
        setDetectingGps(false);
        showToast(
          'info',
          'Tidak dapat mengakses GPS otomatis. Silakan pilih daerah secara manual.',
        );
        setRegionModalOpen(true);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 },
    );
  };

  /**
   * Handles new user registration with strict 1-Device, 1-WhatsApp, 1-Email check.
   */
  const handleRegister = async (): Promise<void> => {
    setError(null);
    const parsed = registerSchema.safeParse({
      fullName,
      whatsappNumber,
      province,
      city,
      address,
      email,
      password,
      acceptTerms,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Periksa kembali data registrasi Anda.');
      return;
    }

    const normalizedWa = normalizeWhatsAppNumber(parsed.data.whatsappNumber);

    setLoading(true);
    try {
      // Enforce 1 Account = 1 Device, 1 WhatsApp Number, 1 Email before creating auth user
      await checkRegistrationUniqueness({
        email: parsed.data.email,
        whatsappNumber: normalizedWa,
      });

      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
            whatsapp_number: normalizedWa,
            province: parsed.data.province,
            city: parsed.data.city,
            latitude,
            longitude,
            address: parsed.data.address,
          },
        },
      });
      if (signUpErr) throw fromSupabaseError(signUpErr);

      // Supabase returns empty identities array if email is already registered
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error('EMAIL_ALREADY_REGISTERED');
      }

      if (!data.session) {
        setOtpCode('');
        setMode('verify_email');
        showToast(
          'info',
          'Email konfirmasi resmi Gigan Finance telah dikirim. Masukkan kode 6 digit atau klik tautan di email.',
        );
        return;
      }

      await completeRegistration({
        fullName: parsed.data.fullName,
        address: parsed.data.address,
        whatsappNumber: normalizedWa,
        province: parsed.data.province,
        city: parsed.data.city,
        latitude,
        longitude,
      });
      await bootstrapSession();
      showToast('success', 'Registrasi berhasil! Personal workspace Anda telah siap.');
      router.replace('/(tabs)');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verifies the 6-digit signup OTP code sent to the user's email.
   */
  const handleVerifySignupOtp = async (): Promise<void> => {
    setError(null);
    const token = otpCode.trim();
    if (token.length < 6) {
      setError('Masukkan 6 digit kode verifikasi yang dikirim ke email Anda.');
      return;
    }
    setLoading(true);
    try {
      const { error: otpErr } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: 'signup',
      });
      if (otpErr) throw fromSupabaseError(otpErr);

      const normalizedWa = whatsappNumber ? normalizeWhatsAppNumber(whatsappNumber) : undefined;
      if (fullName.trim().length >= 2 && address.trim().length >= 5) {
        await completeRegistration({
          fullName: fullName.trim(),
          address: address.trim(),
          whatsappNumber: normalizedWa,
          province: province || undefined,
          city: city || undefined,
          latitude,
          longitude,
        });
      }
      await bootstrapSession();
      showToast('success', 'Akun Gigan Finance berhasil diverifikasi!');
      router.replace('/(tabs)');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Resends the official Gigan Finance signup confirmation email.
   */
  const handleResendConfirmation = async (): Promise<void> => {
    setError(null);
    setLoading(true);
    try {
      const { error: resendErr } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
      });
      if (resendErr) throw fromSupabaseError(resendErr);
      showToast('success', 'Kode verifikasi baru telah dikirim ke email Anda.');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Handles user login and immediately validates single-device lock & account status.
   */
  const handleLogin = async (): Promise<void> => {
    setError(null);
    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Email atau kata sandi tidak valid.');
      return;
    }

    setLoading(true);
    try {
      const { error: signInErr } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (signInErr) throw fromSupabaseError(signInErr);

      // Strictly enforce 1 Account = 1 Device & check if suspended by developer/admin
      try {
        await recordDeviceAndActivity();
      } catch (deviceErr) {
        await supabase.auth.signOut().catch(() => undefined);
        throw deviceErr;
      }

      await bootstrapSession();
      router.replace('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Sends password reset email with 6-digit recovery code.
   */
  const handleRecoverRequest = async (): Promise<void> => {
    setError(null);
    if (!email.trim().includes('@')) {
      setError('Masukkan alamat email terdaftar untuk pemulihan kata sandi.');
      return;
    }
    setLoading(true);
    try {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(
        email.trim().toLowerCase(),
      );
      if (resetErr) throw fromSupabaseError(resetErr);
      setOtpCode('');
      setNewPassword('');
      setMode('reset_otp');
      showToast(
        'success',
        'Instruksi & kode pemulihan kata sandi resmi Gigan Finance telah dikirim ke email Anda.',
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  /**
   * Verifies the 6-digit recovery OTP code and updates the user's password in-app.
   */
  const handleConfirmResetPassword = async (): Promise<void> => {
    setError(null);
    const token = otpCode.trim();
    if (token.length < 6) {
      setError('Masukkan 6 digit kode pemulihan dari email Anda.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Kata sandi baru wajib minimal 8 karakter.');
      return;
    }

    setLoading(true);
    try {
      const { error: verifyErr } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token,
        type: 'recovery',
      });
      if (verifyErr) throw fromSupabaseError(verifyErr);

      const { error: updateErr } = await supabase.auth.updateUser({
        password: newPassword,
      });
      if (updateErr) throw fromSupabaseError(updateErr);

      await supabase.auth.signOut().catch(() => undefined);
      setPassword('');
      setMode('login');
      showToast(
        'success',
        'Kata sandi berhasil diperbarui! Silakan masuk dengan kata sandi baru Anda.',
      );
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <KeyboardAwareFormScroll contentContainerStyle={styles.container}>
        {/* Official Gigan Finance Brand Header (Bunga Gigantea + Uang) */}
        <View style={styles.brandHeader}>
          <View style={styles.brandBadge}>
            <GiganLogoMark size={64} />
          </View>
          <Text style={[styles.brandTitle, { color: colors.text }]}>Gigan Finance</Text>
          <Text style={[styles.brandSubtitle, { color: colors.textMuted }]}>
            Platform Pencatatan Keuangan Pribadi & Keluarga
          </Text>
        </View>

        {!isSupabaseConfigured() ? (
          <ErrorBanner message="EXPO_PUBLIC_SUPABASE_URL & EXPO_PUBLIC_SUPABASE_ANON_KEY belum diisi di file .env." />
        ) : null}

        <ErrorBanner message={error} />

        {/* 1. LOGIN VIEW (Default First Screen After Splash) */}
        {mode === 'login' ? (
          <>
            <Card>
              <Text style={[styles.cardTitle, { color: colors.text }]}>Masuk ke Akun Anda</Text>
              <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                Silakan masuk menggunakan email dan kata sandi akun Gigan Finance Anda.
              </Text>

              <TextField
                label="Email"
                value={email}
                onChangeText={setEmail}
                placeholder="nama@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />
              <TextField
                label="Kata Sandi"
                value={password}
                onChangeText={setPassword}
                placeholder="Masukkan kata sandi"
                secureTextEntry
              />

              <AppButton
                title="Masuk Sekarang"
                icon="log-in-outline"
                loading={loading}
                onPress={() => {
                  void handleLogin();
                }}
              />

              <Pressable
                onPress={() => {
                  setMode('recover');
                  setError(null);
                }}
                style={styles.forgotLink}
              >
                <Text style={[styles.forgotText, { color: colors.primary }]}>
                  Lupa kata sandi? Pulihkan akun
                </Text>
              </Pressable>
            </Card>

            {/* Link / Button to Register Below Login Form (Requirement #7) */}
            <Card style={{ backgroundColor: colors.surfaceAlt, borderColor: colors.border }}>
              <Text style={[styles.switchPromptText, { color: colors.text }]}>
                Belum memiliki akun Gigan Finance?
              </Text>
              <Text style={[styles.switchPromptSub, { color: colors.textMuted }]}>
                1 akun berlaku resmi untuk 1 perangkat, 1 nomor WhatsApp, dan 1 alamat email.
              </Text>
              <AppButton
                title="Daftar Akun Baru"
                variant="secondary"
                icon="person-add-outline"
                onPress={() => {
                  setMode('register');
                  setError(null);
                }}
                style={{ marginTop: spacing.sm }}
              />
            </Card>
          </>
        ) : null}

        {/* 2. REGISTER VIEW */}
        {mode === 'register' ? (
          <>
            <Card>
              <Text style={[styles.cardTitle, { color: colors.text }]}>
                Daftar Akun Resmi Gigan Finance
              </Text>
              <Text style={[styles.cardSub, { color: colors.textMuted }]}>
                Lengkapi biodata di bawah ini. 1 akun hanya dapat digunakan pada 1 perangkat HP, 1
                nomor WhatsApp, dan 1 email.
              </Text>

              <TextField
                label="Nama Lengkap *"
                value={fullName}
                onChangeText={setFullName}
                placeholder="Contoh: Budi Santoso"
                autoCapitalize="words"
              />

              <TextField
                label="Nomor WhatsApp Aktif *"
                value={whatsappNumber}
                onChangeText={setWhatsappNumber}
                placeholder="Contoh: 081234567890"
                keyboardType="phone-pad"
                helperText="Wajib 1 nomor WhatsApp aktif untuk 1 akun"
              />

              {/* Location / Region Selection (GPS or Manual Picker) */}
              <View style={{ marginBottom: spacing.md }}>
                <Text style={[styles.fieldLabel, { color: colors.text }]}>
                  Daerah / Lokasi Tempat Tinggal *
                </Text>

                {province && city ? (
                  <View
                    style={[
                      styles.selectedRegionBox,
                      { backgroundColor: colors.primarySoft, borderColor: colors.primary },
                    ]}
                  >
                    <Ionicons name="location" size={20} color={colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.selectedRegionTitle, { color: colors.text }]}>
                        {city}, {province}
                      </Text>
                      <Text style={[styles.selectedRegionSub, { color: colors.textMuted }]}>
                        {latitude !== null && longitude !== null
                          ? `Koordinat GPS: ${latitude.toFixed(4)}, ${longitude.toFixed(4)}`
                          : 'Dipilih dari daftar daerah Indonesia'}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        setSelectedProvinceObj(null);
                        setRegionModalOpen(true);
                      }}
                    >
                      <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.primary }}>
                        Ubah
                      </Text>
                    </Pressable>
                  </View>
                ) : null}

                <View style={styles.locationBtnRow}>
                  <Pressable
                    onPress={handleUseCurrentLocation}
                    disabled={detectingGps}
                    style={[
                      styles.locOptionBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    {detectingGps ? (
                      <ActivityIndicator size="small" color={colors.primary} />
                    ) : (
                      <Ionicons name="locate" size={18} color={colors.primary} />
                    )}
                    <Text style={[styles.locOptionText, { color: colors.text }]}>
                      Lokasi Saat Ini (GPS)
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      setSelectedProvinceObj(null);
                      setRegionModalOpen(true);
                    }}
                    style={[
                      styles.locOptionBtn,
                      { backgroundColor: colors.surfaceAlt, borderColor: colors.border },
                    ]}
                  >
                    <Ionicons name="map-outline" size={18} color={colors.primary} />
                    <Text style={[styles.locOptionText, { color: colors.text }]}>
                      Pilih Daerah
                    </Text>
                  </Pressable>
                </View>
              </View>

              <TextField
                label="Alamat Lengkap *"
                value={address}
                onChangeText={setAddress}
                placeholder="Jl. Merdeka No. 10, RT 02/RW 05"
                multiline
              />

              <TextField
                label="Email *"
                value={email}
                onChangeText={setEmail}
                placeholder="nama@email.com"
                keyboardType="email-address"
                autoCapitalize="none"
              />

              <TextField
                label="Kata Sandi *"
                value={password}
                onChangeText={setPassword}
                placeholder="Minimal 8 karakter"
                helperText="Wajib minimal 8 karakter (ketuk ikon mata untuk lihat/sembunyikan)"
                secureTextEntry
              />

              <Pressable
                onPress={() => setAcceptTerms((v) => !v)}
                style={styles.checkboxRow}
              >
                <Ionicons
                  name={acceptTerms ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={colors.primary}
                />
                <Text style={[styles.checkboxLabel, { color: colors.text }]}>
                  Saya menyetujui Kebijakan Privasi & Ketentuan Layanan Gigan Finance (1 Akun untuk
                  1 Perangkat, 1 Nomor WA, dan 1 Email).
                </Text>
              </Pressable>

              <AppButton
                title="Daftar & Buat Akun"
                icon="checkmark-circle-outline"
                loading={loading}
                onPress={() => {
                  void handleRegister();
                }}
              />
            </Card>

            <Card style={{ backgroundColor: colors.surfaceAlt, borderColor: colors.border }}>
              <Text style={[styles.switchPromptText, { color: colors.text }]}>
                Sudah punya akun Gigan Finance?
              </Text>
              <AppButton
                title="Kembali ke Halaman Masuk (Login)"
                variant="secondary"
                icon="log-in-outline"
                onPress={() => {
                  setMode('login');
                  setError(null);
                }}
                style={{ marginTop: spacing.sm }}
              />
            </Card>
          </>
        ) : null}

        {/* 3. OFFICIAL EMAIL CONFIRMATION / OTP VIEW */}
        {mode === 'verify_email' ? (
          <Card>
            <View style={styles.officialBadgeRow}>
              <Ionicons name="mail-unread" size={24} color={colors.primary} />
              <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
                Verifikasi Resmi Gigan Finance
              </Text>
            </View>
            <Text style={[styles.cardSub, { color: colors.textMuted, marginTop: 6 }]}>
              Kami telah mengirimkan pesan konfirmasi resmi dari{' '}
              <Text style={{ fontWeight: '700', color: colors.text }}>Gigan Finance</Text> ke{' '}
              <Text style={{ fontWeight: '700', color: colors.primary }}>{email}</Text>. Masukkan 6
              digit Kode Verifikasi dari email tersebut di bawah ini:
            </Text>

            <TextField
              label="Kode Verifikasi 6 Digit (OTP)"
              value={otpCode}
              onChangeText={setOtpCode}
              placeholder="Contoh: 123456"
              keyboardType="number-pad"
              maxLength={8}
            />

            <AppButton
              title="Verifikasi & Aktifkan Akun"
              icon="shield-checkmark"
              loading={loading}
              onPress={() => {
                void handleVerifySignupOtp();
              }}
            />

            <View style={{ height: spacing.sm }} />
            <AppButton
              title="Kirim Ulang Email Verifikasi"
              variant="secondary"
              icon="refresh"
              loading={loading}
              onPress={() => {
                void handleResendConfirmation();
              }}
            />

            <Pressable
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              style={styles.forgotLink}
            >
              <Text style={[styles.forgotText, { color: colors.primary }]}>
                Sudah klik tombol konfirmasi di email? Masuk Sekarang
              </Text>
            </Pressable>
          </Card>
        ) : null}

        {/* 4. PASSWORD RECOVERY REQUEST VIEW */}
        {mode === 'recover' ? (
          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Reset Kata Sandi Gigan Finance
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              Masukkan alamat email terdaftar Anda. Tim Keamanan Gigan Finance akan mengirimkan kode
              pemulihan resmi ke email Anda.
            </Text>
            <TextField
              label="Email Terdaftar"
              value={email}
              onChangeText={setEmail}
              placeholder="nama@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
            />
            <AppButton
              title="Kirim Kode Reset Kata Sandi"
              icon="mail-outline"
              loading={loading}
              onPress={() => {
                void handleRecoverRequest();
              }}
            />
            <Pressable
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              style={styles.forgotLink}
            >
              <Text style={[styles.forgotText, { color: colors.primary }]}>
                Kembali ke Halaman Masuk
              </Text>
            </Pressable>
          </Card>
        ) : null}

        {/* 5. PASSWORD RECOVERY OTP + NEW PASSWORD VIEW */}
        {mode === 'reset_otp' ? (
          <Card>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Buat Kata Sandi Baru
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              Masukkan 6 digit kode pemulihan yang dikirim oleh Gigan Finance ke{' '}
              <Text style={{ fontWeight: '700', color: colors.primary }}>{email}</Text> beserta kata
              sandi baru Anda.
            </Text>

            <TextField
              label="Kode Pemulihan 6 Digit (OTP)"
              value={otpCode}
              onChangeText={setOtpCode}
              placeholder="Contoh: 654321"
              keyboardType="number-pad"
              maxLength={8}
            />

            <TextField
              label="Kata Sandi Baru *"
              value={newPassword}
              onChangeText={setNewPassword}
              placeholder="Minimal 8 karakter"
              helperText="Wajib minimal 8 karakter"
              secureTextEntry
            />

            <AppButton
              title="Simpan Kata Sandi Baru"
              icon="key-outline"
              loading={loading}
              onPress={() => {
                void handleConfirmResetPassword();
              }}
            />

            <Pressable
              onPress={() => {
                setMode('login');
                setError(null);
              }}
              style={styles.forgotLink}
            >
              <Text style={[styles.forgotText, { color: colors.primary }]}>
                Batal & Kembali ke Login
              </Text>
            </Pressable>
          </Card>
        ) : null}

        <AppButton
          title="Lihat Informasi Privasi & Keamanan Data"
          variant="ghost"
          icon="shield-checkmark-outline"
          onPress={() => router.push('/privacy')}
        />
      </KeyboardAwareFormScroll>

      {/* Indonesian Province & City Picker Modal */}
      <BottomSheetModal
        visible={regionModalOpen}
        title={selectedProvinceObj ? `Pilih Kota di ${selectedProvinceObj.province}` : 'Pilih Provinsi & Daerah'}
        onClose={() => {
          setRegionModalOpen(false);
          setSelectedProvinceObj(null);
        }}
      >
        {!selectedProvinceObj ? (
          <>
            <TextField
              label="Cari Provinsi atau Kota/Kabupaten"
              value={regionSearch}
              onChangeText={setRegionSearch}
              placeholder="Ketik nama provinsi atau kota..."
            />
            {filteredProvinces.map((prov) => (
              <Pressable
                key={prov.province}
                onPress={() => setSelectedProvinceObj(prov)}
                style={[styles.regionRow, { borderBottomColor: colors.border }]}
              >
                <Ionicons name="location-outline" size={18} color={colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.regionTitle, { color: colors.text }]}>{prov.province}</Text>
                  <Text style={[styles.regionSub, { color: colors.textMuted }]}>
                    {prov.cities.map((c) => c.city).slice(0, 3).join(', ')}...
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
              </Pressable>
            ))}
          </>
        ) : (
          <>
            <Pressable
              onPress={() => setSelectedProvinceObj(null)}
              style={[styles.backProvBtn, { backgroundColor: colors.surfaceAlt }]}
            >
              <Ionicons name="arrow-back" size={16} color={colors.primary} />
              <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.primary }}>
                Kembali ke Daftar Provinsi
              </Text>
            </Pressable>
            {selectedProvinceObj.cities.map((c) => (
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
                <Ionicons name="business-outline" size={18} color={colors.primary} />
                <Text style={[styles.regionTitle, { color: colors.text, flex: 1 }]}>{c.city}</Text>
                <Ionicons name="checkmark-circle-outline" size={18} color={colors.primary} />
              </Pressable>
            ))}
          </>
        )}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    padding: spacing.lg,
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: spacing.lg,
    marginTop: spacing.xs,
  },
  brandBadge: {
    width: 54,
    height: 54,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  brandTitle: {
    fontSize: fontSize.xxl,
    fontWeight: '800',
  },
  brandSubtitle: {
    fontSize: fontSize.xs,
    marginTop: 2,
    textAlign: 'center',
  },
  cardTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    marginBottom: 4,
  },
  cardSub: {
    fontSize: fontSize.xs,
    marginBottom: spacing.md,
    lineHeight: 18,
  },
  fieldLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  selectedRegionBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  selectedRegionTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  selectedRegionSub: {
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  locationBtnRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  locOptionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingVertical: 11,
    paddingHorizontal: spacing.sm,
  },
  locOptionText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  checkboxLabel: {
    flex: 1,
    fontSize: fontSize.xs,
    lineHeight: 18,
  },
  forgotLink: {
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  forgotText: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    textAlign: 'center',
  },
  switchPromptText: {
    fontSize: fontSize.md,
    fontWeight: '700',
    textAlign: 'center',
  },
  switchPromptSub: {
    fontSize: fontSize.xs,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 17,
  },
  officialBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  regionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  regionTitle: {
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  regionSub: {
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  backProvBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
});
