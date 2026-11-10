import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  AppButton,
  Card,
  DatePickerField,
  ErrorBanner,
  KeyboardAwareFormScroll,
  MoneyField,
  TextField,
} from '../components/common/UIPrimitives';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { listEntities } from '../repositories/localRepository';
import {
  deleteOcrJob,
  enqueueOfflineReceipt,
  type ExtractedReceiptItem,
  listOfflineOcrJobs,
  type PendingOcrJob,
  persistReceiptImage,
  processQueuedOcrJob,
  scanReceiptOnline,
} from '../services/ai/receiptOcrService';
import { createTransaction } from '../services/finance/financeService';
import { syncWorkspace } from '../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { todayKey } from '../utils/date';
import { errorMessage } from '../utils/errors';
import { formatMoney } from '../utils/money';

/**
 * AI Receipt Scanning screen (flow.md Section 10):
 *  - Capture via Camera or pick from Gallery.
 *  - Transparent disclosure of third-party AI processing (Google Gemini Vision).
 *  - Offline support: if offline, saves photo to `ocr_queue` and processes when internet is back.
 *  - Extracts: store name, date, time, items (name, qty, unit price, total), subtotal, tax, discount, total, payment method.
 *  - Never auto-saves: always presents an editable confirmation form before creating the transaction.
 */
export default function ScanReceiptScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const userId = useAppStore((s) => s.userId) ?? '';
  const isOnline = useAppStore((s) => s.isOnline);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const showToast = useAppStore((s) => s.showToast);

  const wsId = activeWorkspace?.id ?? '';

  const [localUri, setLocalUri] = useState<string | null>(null);
  const [lastBase64, setLastBase64] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  // Editable confirmation fields
  const [hasExtracted, setHasExtracted] = useState(false);
  const [providerName, setProviderName] = useState('Google Gemini Vision OCR');
  const [storeName, setStoreName] = useState('');
  const [txDate, setTxDate] = useState(todayKey());
  const [txTime, setTxTime] = useState('');
  const [items, setItems] = useState<ExtractedReceiptItem[]>([]);
  const [subtotal, setSubtotal] = useState(0);
  const [tax, setTax] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [total, setTotal] = useState(0);
  const [paymentMethod, setPaymentMethod] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { categories: [], jobs: [] as PendingOcrJob[] };
      const [categories, jobs] = await Promise.all([
        listEntities(wsId, 'categories', 'ASC'),
        listOfflineOcrJobs(wsId),
      ]);
      return {
        categories: categories.filter(
          (c) => c.isActive && (c.type === 'expense' || c.type === 'other'),
        ),
        jobs,
      };
    },
    [wsId],
    { categories: [], jobs: [] as PendingOcrJob[] },
    ['categories', 'ocr_queue'],
  );

  const applyExtracted = (ext: {
    storeName: string;
    transactionDate: string;
    transactionTime: string;
    items: ExtractedReceiptItem[];
    subtotal: number;
    tax: number;
    discount: number;
    total: number;
    paymentMethod: string;
    providerName: string;
  }): void => {
    setStoreName(ext.storeName);
    setTxDate(ext.transactionDate);
    setTxTime(ext.transactionTime);
    setItems(ext.items);
    setSubtotal(ext.subtotal);
    setTax(ext.tax);
    setDiscount(ext.discount);
    setTotal(ext.total);
    setPaymentMethod(ext.paymentMethod);
    setProviderName(ext.providerName);
    setHasExtracted(true);
  };

  const handlePickImage = async (source: 'camera' | 'gallery'): Promise<void> => {
    if (!activeWorkspace) return;
    setError(null);

    const perm =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!perm.granted) {
      setError('Izin akses kamera/galeri diperlukan untuk memindai struk belanja.');
      return;
    }

    const res =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync({ quality: 0.8 })
        : await ImagePicker.launchImageLibraryAsync({ quality: 0.8 });

    if (res.canceled || !res.assets?.[0]?.uri) return;

    setLoading(true);
    try {
      const persisted = await persistReceiptImage(res.assets[0].uri);
      setLocalUri(persisted.localUri);
      setLastBase64(persisted.base64);
      setFileName(persisted.fileName);

      if (!isOnline) {
        await enqueueOfflineReceipt(activeWorkspace.id, persisted.localUri);
        showToast(
          'info',
          'Perangkat sedang offline. Foto struk disimpan sementara dan dapat diproses AI saat online.',
        );
        return;
      }

      const extracted = await scanReceiptOnline(persisted.base64);
      applyExtracted(extracted);
      showToast('success', 'Struk berhasil dibaca AI. Periksa hasil sebelum menyimpan.');
    } catch (err) {
      setError(errorMessage(err));
      // Allow manual confirmation even if AI fails
      setHasExtracted(true);
    } finally {
      setLoading(false);
    }
  };

  const handleRescanCurrentPhoto = async (): Promise<void> => {
    if (!lastBase64 && !localUri) return;
    setLoading(true);
    setError(null);
    try {
      let base64ToUse = lastBase64;
      if (!base64ToUse && localUri) {
        const persisted = await persistReceiptImage(localUri);
        base64ToUse = persisted.base64;
        setLastBase64(persisted.base64);
      }
      if (!base64ToUse) return;
      const extracted = await scanReceiptOnline(base64ToUse);
      applyExtracted(extracted);
      showToast('success', 'Struk berhasil dibaca ulang oleh AI!');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleProcessQueuedJob = async (job: PendingOcrJob): Promise<void> => {
    if (!isOnline) {
      showToast('error', 'Hubungkan ke internet terlebih dahulu untuk memproses struk dengan AI.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setLocalUri(job.localUri);
      setFileName(`struk_${job.id.slice(0, 8)}.jpg`);
      setActiveJobId(job.id);
      const ext = job.result ?? (await processQueuedOcrJob(job.id));
      applyExtracted(ext);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const computedItemsSum = items.reduce((acc, it) => acc + it.total, 0);

  const handleConfirmSave = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setError(null);

    const effectiveTotal =
      total > 0
        ? total
        : subtotal > 0
          ? Math.max(0, subtotal + tax - discount)
          : computedItemsSum > 0
            ? Math.max(0, computedItemsSum + tax - discount)
            : 0;

    if (effectiveTotal <= 0) {
      const msg =
        'Total Pembayaran masih Rp 0. Isi nominal pada kolom "Total Pembayaran *" terlebih dahulu sebelum menyimpan transaksi.';
      setError(msg);
      showToast('error', 'Isi nominal Total Pembayaran (> Rp 0) terlebih dahulu.');
      return;
    }

    const itemsSummary =
      items.length > 0
        ? items.map((i) => `${i.name} x${i.quantity} (${formatMoney(i.total)})`).join(', ')
        : '';
    const descParts = [
      storeName ? `Toko: ${storeName}` : '',
      txTime ? `Jam ${txTime}` : '',
      paymentMethod ? `Metode: ${paymentMethod}` : '',
      itemsSummary,
    ].filter(Boolean);

    setLoading(true);
    try {
      await createTransaction({
        workspaceId: activeWorkspace.id,
        userId,
        type: 'expense',
        amount: effectiveTotal,
        categoryId: selectedCategoryId ?? data.categories[0]?.id ?? null,
        transactionDate: txDate,
        description: descParts.join(' • ').slice(0, 300) || 'Belanja (Scan Struk)',
        localReceiptUri: localUri,
        localReceiptFileName: fileName,
      });

      if (activeJobId) {
        await deleteOcrJob(activeJobId);
      }

      if (isOnline && googleEmail && activeWorkspace.spreadsheetId) {
        void syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
        });
      }

      showToast(
        'success',
        'Transaksi Kas Berjalan & foto struk berhasil disimpan.',
      );
      router.replace('/(tabs)');
    } catch (err) {
      const msg = errorMessage(err);
      setError(msg);
      showToast('error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAwareFormScroll
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.container}
    >
      <Card style={{ backgroundColor: colors.infoSoft, borderColor: colors.info }}>
        <Text style={[styles.disclosureTitle, { color: colors.info }]}>
          Transparansi Pemrosesan AI Pihak Ketiga
        </Text>
        <Text style={[styles.disclosureBody, { color: colors.info }]}>
          Saat online, foto struk dikirim ke layanan AI ({providerName}) melalui koneksi terenkripsi
          untuk mengekstrak daftar belanja. Foto tidak disimpan di server developer dan AI tidak
          pernah menyimpan transaksi tanpa konfirmasi Anda.
        </Text>
      </Card>

      <ErrorBanner message={error} />

      <Card>
        <Text style={[styles.title, { color: colors.text }]}>1. Ambil atau Pilih Foto Struk</Text>
        <View style={styles.btnRow}>
          <AppButton
            title="Kamera"
            icon="camera"
            loading={loading}
            onPress={() => {
              void handlePickImage('camera');
            }}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Galeri"
            variant="secondary"
            icon="images"
            loading={loading}
            onPress={() => {
              void handlePickImage('gallery');
            }}
            style={{ flex: 1 }}
          />
        </View>
        {!isOnline ? (
          <Text style={[styles.offlineNote, { color: colors.warning }]}>
            Mode Offline: Foto struk akan disimpan di perangkat dan dapat dipindai AI setelah
            internet tersedia, atau Anda dapat mengisi form di bawah secara manual.
          </Text>
        ) : null}
      </Card>

      {/* Queued Offline Receipts */}
      {data.jobs.length > 0 ? (
        <Card>
          <Text style={[styles.title, { color: colors.text }]}>
            Antrean Foto Struk Offline ({data.jobs.length})
          </Text>
          {data.jobs.map((job) => (
            <View key={job.id} style={[styles.jobRow, { borderBottomColor: colors.border }]}>
              <Image source={{ uri: job.localUri }} style={styles.thumb} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.jobStatus, { color: colors.text }]}>
                  Status: {job.status.toUpperCase()}
                </Text>
                {job.error ? (
                  <Text style={{ fontSize: fontSize.xs, color: colors.danger }}>{job.error}</Text>
                ) : null}
              </View>
              <AppButton
                title="Proses AI"
                onPress={() => {
                  void handleProcessQueuedJob(job);
                }}
              />
            </View>
          ))}
        </Card>
      ) : null}

      {localUri ? (
        <Card>
          <View style={styles.catHeaderRow}>
            <Text style={[styles.title, { color: colors.text, marginBottom: 0 }]}>
              Pratinjau Foto Struk
            </Text>
            {isOnline ? (
              <Pressable
                onPress={() => {
                  void handleRescanCurrentPhoto();
                }}
                style={[styles.rescanBtn, { backgroundColor: colors.primarySoft }]}
              >
                <Ionicons name="sparkles" size={14} color={colors.primary} />
                <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.primary }}>
                  Scan Ulang dengan AI
                </Text>
              </Pressable>
            ) : null}
          </View>
          <Image source={{ uri: localUri }} style={styles.preview} />
        </Card>
      ) : null}

      {hasExtracted || localUri ? (
        <Card>
          <Text style={[styles.title, { color: colors.text }]}>
            2. Konfirmasi &amp; Edit Hasil Ekstraksi Struk
          </Text>
          <Text style={[styles.sub, { color: colors.textMuted }]}>
            Periksa dan perbaiki hasil pembacaan sebelum menekan Simpan Transaksi.
          </Text>

          <TextField label="Nama Toko" value={storeName} onChangeText={setStoreName} />
          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <DatePickerField
                label="Pilih Tanggal"
                value={txDate}
                onChangeDate={setTxDate}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField label="Waktu (HH:mm)" value={txTime} onChangeText={setTxTime} />
            </View>
          </View>

          <TextField
            label="Metode Pembayaran"
            value={paymentMethod}
            onChangeText={setPaymentMethod}
            placeholder="Tunai / QRIS / Kartu"
          />

          <Text style={[styles.sectionLabel, { color: colors.text }]}>
            Daftar Barang ({items.length})
          </Text>
          {items.map((it, idx) => (
            <View key={`${idx}_${it.name}`} style={[styles.itemBox, { borderColor: colors.border }]}>
              <TextField
                label={`Barang #${idx + 1}`}
                value={it.name}
                onChangeText={(txt) =>
                  setItems((prev) =>
                    prev.map((row, i) => (i === idx ? { ...row, name: txt } : row)),
                  )
                }
              />
              <View style={styles.btnRow}>
                <View style={{ flex: 1 }}>
                  <TextField
                    label="Qty"
                    keyboardType="numeric"
                    value={String(it.quantity)}
                    onChangeText={(txt) => {
                      const q = Number.parseFloat(txt) || 1;
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, quantity: q, total: Math.round(q * row.unitPrice) } : row,
                        ),
                      );
                    }}
                  />
                </View>
                <View style={{ flex: 2 }}>
                  <MoneyField
                    label="Harga Satuan"
                    value={it.unitPrice}
                    onChangeValue={(val) =>
                      setItems((prev) =>
                        prev.map((row, i) =>
                          i === idx
                            ? { ...row, unitPrice: val, total: Math.round(row.quantity * val) }
                            : row,
                        ),
                      )
                    }
                  />
                </View>
              </View>
            </View>
          ))}

          <MoneyField
            label="Subtotal"
            value={subtotal}
            onChangeValue={(val) => {
              setSubtotal(val);
              if (total === 0 && val > 0) {
                setTotal(Math.max(0, val + tax - discount));
              }
            }}
          />
          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <MoneyField label="Pajak" value={tax} onChangeValue={setTax} />
            </View>
            <View style={{ flex: 1 }}>
              <MoneyField label="Diskon" value={discount} onChangeValue={setDiscount} />
            </View>
          </View>
          <MoneyField label="Total Pembayaran *" value={total} onChangeValue={setTotal} />

          {items.length > 0 && Math.abs(computedItemsSum + tax - discount - total) > 500 ? (
            <Text style={[styles.offlineNote, { color: colors.warning, marginBottom: spacing.md }]}>
              Perhatian: Jumlah rincian barang ({formatMoney(computedItemsSum + tax - discount)})
              berbeda dengan Total Pembayaran ({formatMoney(total)}). Pastikan nominal Total sudah
              benar.
            </Text>
          ) : null}

          <View style={styles.catHeaderRow}>
            <Text style={[styles.sectionLabel, { color: colors.text, marginBottom: 0 }]}>
              Pilih Kategori
            </Text>
            <Pressable onPress={() => router.push('/categories')}>
              <Text style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.primary }}>
                + Kelola / Tambah Kategori
              </Text>
            </Pressable>
          </View>
          <View style={styles.catGrid}>
            {data.categories.map((c) => {
              const selected = c.id === (selectedCategoryId ?? data.categories[0]?.id);
              return (
                <Pressable
                  key={c.id}
                  onPress={() => setSelectedCategoryId(c.id)}
                  style={[
                    styles.catChip,
                    {
                      backgroundColor: selected ? `${c.color}26` : colors.surfaceAlt,
                      borderColor: selected ? c.color : colors.border,
                    },
                  ]}
                >
                  <Ionicons
                    name={(c.icon || 'pricetag') as keyof typeof Ionicons.glyphMap}
                    size={15}
                    color={c.color}
                  />
                  <Text style={{ fontSize: fontSize.xs, fontWeight: '600', color: colors.text }}>
                    {c.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <AppButton
            title="Konfirmasi & Simpan Transaksi"
            icon="checkmark-circle"
            loading={loading}
            onPress={() => {
              void handleConfirmSave();
            }}
            style={{ marginTop: spacing.md }}
          />
        </Card>
      ) : null}
    </KeyboardAwareFormScroll>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  disclosureTitle: { fontSize: fontSize.sm, fontWeight: '700' },
  disclosureBody: { fontSize: fontSize.xs, marginTop: 4, lineHeight: 18 },
  rescanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  title: { fontSize: fontSize.md, fontWeight: '700', marginBottom: 6 },
  sub: { fontSize: fontSize.xs, marginBottom: spacing.md, lineHeight: 17 },
  btnRow: { flexDirection: 'row', gap: spacing.sm },
  offlineNote: { fontSize: fontSize.xs, marginTop: spacing.sm, lineHeight: 18 },
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  thumb: { width: 48, height: 48, borderRadius: radius.sm },
  jobStatus: { fontSize: fontSize.xs, fontWeight: '700' },
  preview: {
    width: '100%',
    height: 220,
    borderRadius: radius.md,
    resizeMode: 'contain',
    marginTop: spacing.xs,
  },
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '700', marginBottom: 6 },
  catHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
    gap: spacing.xs,
  },
  itemBox: {
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
