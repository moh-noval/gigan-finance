import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { TransactionRow } from '../components/cards/TransactionRow';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ConfirmDialog,
  EmptyState,
  TextField,
} from '../components/common/UIPrimitives';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  CATEGORY_TYPE_LABEL,
} from '../constants/categories';
import type { Category, CategoryType, Transaction } from '../entities/finance';
import { useLiveQuery } from '../hooks/useLiveQuery';
import { listEntities } from '../repositories/localRepository';
import { deleteCategory, upsertCategory } from '../services/finance/financeService';
import { useActiveWorkspace, useAppStore } from '../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../theme';
import { errorMessage } from '../utils/errors';
import { formatMoney } from '../utils/money';

/**
 * Category Management screen (flow.md Section 11):
 *  - Add, Edit, Soft-Delete (Archive), Activate/Deactivate categories.
 *  - Pick icon, color, and category type (Income, Expense, Saving, Goal, Other).
 *  - Deleting a category uses soft-delete so historical transactions are never corrupted.
 */
export default function CategoriesScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const showToast = useAppStore((s) => s.showToast);
  const wsId = activeWorkspace?.id ?? '';

  const [filterType, setFilterType] = useState<CategoryType | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [type, setType] = useState<CategoryType>('expense');
  const [icon, setIcon] = useState<string>(CATEGORY_ICONS[0]);
  const [color, setColor] = useState<string>(CATEGORY_COLORS[0]);
  const [isActive, setIsActive] = useState(true);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [detailCategory, setDetailCategory] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { categories: [] as Category[], transactions: [] as Transaction[] };
      const [categories, transactions] = await Promise.all([
        listEntities(wsId, 'categories', 'ASC'),
        listEntities(wsId, 'transactions', 'DESC'),
      ]);
      return { categories, transactions };
    },
    [wsId],
    { categories: [] as Category[], transactions: [] as Transaction[] },
    ['categories', 'transactions'],
  );

  const statsByCategoryId = useMemo(() => {
    const map = new Map<string, { count: number; total: number; list: Transaction[] }>();
    for (const tx of data.transactions) {
      if (tx.deletedAt || !tx.categoryId) continue;
      const cur = map.get(tx.categoryId) ?? { count: 0, total: 0, list: [] };
      cur.count += 1;
      cur.total += tx.amount;
      cur.list.push(tx);
      map.set(tx.categoryId, cur);
    }
    return map;
  }, [data.transactions]);

  const visible = data.categories.filter((c) => filterType === 'all' || c.type === filterType);

  const openNew = (): void => {
    setEditing(null);
    setName('');
    setType('expense');
    setIcon(CATEGORY_ICONS[6]);
    setColor(CATEGORY_COLORS[9]);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (c: Category): void => {
    setEditing(c);
    setName(c.name);
    setType(c.type);
    setIcon(c.icon);
    setColor(c.color);
    setIsActive(c.isActive);
    setModalOpen(true);
  };

  const handleSave = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setSaving(true);
    try {
      await upsertCategory({
        id: editing?.id,
        workspaceId: activeWorkspace.id,
        name,
        type,
        icon,
        color,
        isActive,
      });
      setModalOpen(false);
      showToast('success', 'Kategori berhasil disimpan.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (c: Category): Promise<void> => {
    try {
      await upsertCategory({
        id: c.id,
        workspaceId: c.workspaceId,
        name: c.name,
        type: c.type,
        icon: c.icon,
        color: c.color,
        isActive: !c.isActive,
      });
    } catch (err) {
      showToast('error', errorMessage(err));
    }
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteCategory(deleteTarget.id);
      setDeleteTarget(null);
      showToast('success', 'Kategori diarsipkan (riwayat transaksi tetap terjaga).');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}>
      <AppButton
        title="Tambah Kategori Baru"
        icon="add-circle"
        onPress={openNew}
        style={{ marginBottom: spacing.md }}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
        <View style={{ flexDirection: 'row', gap: spacing.xs }}>
          {(['all', 'expense', 'income', 'goal', 'other'] as const).map((k) => {
            const active = filterType === k;
            return (
              <Pressable
                key={k}
                onPress={() => setFilterType(k)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.text,
                    fontSize: fontSize.xs,
                    fontWeight: '700',
                  }}
                >
                  {k === 'all' ? 'Semua' : CATEGORY_TYPE_LABEL[k]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <Card>
        {visible.map((c) => {
          const stat = statsByCategoryId.get(c.id) ?? { count: 0, total: 0, list: [] };
          return (
            <View key={c.id} style={[styles.row, { borderBottomColor: colors.border }]}>
              <Pressable
                onPress={() => setDetailCategory(c)}
                style={{ flexDirection: 'row', alignItems: 'center', flex: 1, gap: spacing.md }}
              >
                <View style={[styles.iconBox, { backgroundColor: `${c.color}22` }]}>
                  <Ionicons
                    name={(c.icon || 'pricetag') as keyof typeof Ionicons.glyphMap}
                    size={20}
                    color={c.color}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.catName, { color: colors.text }]}>{c.name}</Text>
                  <Text style={[styles.catSub, { color: colors.textMuted }]}>
                    {CATEGORY_TYPE_LABEL[c.type]} • {stat.count}x ({formatMoney(stat.total)})
                  </Text>
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.primary, marginTop: 2 }}>
                    Ketuk untuk lihat rincian transaksi &gt;
                  </Text>
                </View>
              </Pressable>
              <Pressable
                onPress={() => openEdit(c)}
                hitSlop={8}
                style={{ paddingHorizontal: 4 }}
              >
                <Ionicons name="create-outline" size={18} color={colors.primary} />
              </Pressable>
              <Switch
                value={c.isActive}
                onValueChange={() => {
                  void handleToggleActive(c);
                }}
              />
              <Pressable onPress={() => setDeleteTarget(c)} hitSlop={8}>
                <Ionicons name="trash-outline" size={18} color={colors.danger} />
              </Pressable>
            </View>
          );
        })}
      </Card>

      {/* Per-Category Transaction Detail Modal */}
      <BottomSheetModal
        visible={Boolean(detailCategory)}
        title={`Rincian Kategori: ${detailCategory?.name ?? ''}`}
        onClose={() => setDetailCategory(null)}
      >
        {detailCategory ? (
          <View>
            {(() => {
              const stat = statsByCategoryId.get(detailCategory.id) ?? {
                count: 0,
                total: 0,
                list: [],
              };
              return (
                <>
                  <Card style={{ backgroundColor: colors.surfaceAlt }}>
                    <Text style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                      Total Akumulasi ({stat.count} Transaksi)
                    </Text>
                    <Text
                      style={{
                        fontSize: fontSize.xl,
                        fontWeight: '800',
                        color: detailCategory.color || colors.primary,
                        marginTop: 2,
                      }}
                    >
                      {formatMoney(stat.total)}
                    </Text>
                  </Card>

                  {stat.list.length === 0 ? (
                    <EmptyState
                      icon="receipt-outline"
                      title="Belum Ada Transaksi"
                      description="Belum ada transaksi yang tercatat menggunakan kategori ini."
                    />
                  ) : (
                    stat.list.map((tx) => (
                      <TransactionRow
                        key={tx.id}
                        transaction={tx}
                        category={detailCategory}
                        onPress={() => {
                          setDetailCategory(null);
                          router.push(`/transaction/${tx.id}`);
                        }}
                      />
                    ))
                  )}
                </>
              );
            })()}
          </View>
        ) : null}
      </BottomSheetModal>

      <BottomSheetModal
        visible={modalOpen}
        title={editing ? 'Edit Kategori' : 'Tambah Kategori'}
        onClose={() => setModalOpen(false)}
      >
        <TextField
          label="Nama Kategori *"
          value={name}
          onChangeText={setName}
          placeholder="Contoh: Langganan Internet"
        />

        <Text style={[styles.label, { color: colors.text }]}>Jenis Kategori</Text>
        <View style={styles.typeWrap}>
          {(['expense', 'income', 'goal', 'other'] as const).map((t) => {
            const active = t === type;
            return (
              <Pressable
                key={t}
                onPress={() => setType(t)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? '#FFFFFF' : colors.text,
                    fontSize: fontSize.xs,
                    fontWeight: '700',
                  }}
                >
                  {CATEGORY_TYPE_LABEL[t]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Pilih Warna</Text>
        <View style={styles.paletteWrap}>
          {CATEGORY_COLORS.map((hex) => (
            <Pressable
              key={hex}
              onPress={() => setColor(hex)}
              style={[
                styles.colorSwatch,
                {
                  backgroundColor: hex,
                  borderWidth: color === hex ? 3 : 0,
                  borderColor: colors.text,
                },
              ]}
            />
          ))}
        </View>

        <Text style={[styles.label, { color: colors.text }]}>Pilih Ikon</Text>
        <View style={styles.paletteWrap}>
          {CATEGORY_ICONS.map((ic) => {
            const active = ic === icon;
            return (
              <Pressable
                key={ic}
                onPress={() => setIcon(ic)}
                style={[
                  styles.iconChoice,
                  {
                    backgroundColor: active ? `${color}28` : colors.surfaceAlt,
                    borderColor: active ? color : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={ic as keyof typeof Ionicons.glyphMap}
                  size={18}
                  color={active ? color : colors.text}
                />
              </Pressable>
            );
          })}
        </View>

        <AppButton
          title="Simpan Kategori"
          loading={saving}
          onPress={() => {
            void handleSave();
          }}
          style={{ marginTop: spacing.md }}
        />
      </BottomSheetModal>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Hapus Kategori?"
        message={`Kategori "${deleteTarget?.name ?? ''}" akan diarsipkan (soft delete) agar transaksi lama yang menggunakan kategori ini tidak rusak.`}
        confirmLabel="Arsipkan"
        danger
        loading={saving}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { padding: spacing.lg },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  catName: { fontSize: fontSize.md, fontWeight: '600' },
  catSub: { fontSize: fontSize.xs, marginTop: 2 },
  label: { fontSize: fontSize.sm, fontWeight: '600', marginBottom: 6, marginTop: spacing.xs },
  typeWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  paletteWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  colorSwatch: { width: 30, height: 30, borderRadius: 15 },
  iconChoice: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});

