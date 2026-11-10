import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { TRANSACTION_TYPE_LABEL } from '../../constants/finance';
import type {
  Category,
  Goal,
  Saving,
  Transaction,
  TransactionType,
} from '../../entities/finance';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { todayKey } from '../../utils/date';
import { formatMoney } from '../../utils/money';
import { transactionInputSchema } from '../../utils/validation';
import { AppButton, DatePickerField, MoneyField, TextField } from '../common/UIPrimitives';

/**
 * Reusable Transaction Form supporting Pengeluaran (Expense), Pemasukan (Income),
 * Setor ke Goal (Goal Contribution), and Tarik Dana Goal (Goal Withdrawal).
 * Includes direct shortcut to `/categories` so every category used in the app
 * can be customized by the user at any time.
 */

const TYPE_OPTIONS: readonly TransactionType[] = [
  'expense',
  'income',
  'goal_contribution',
  'goal_withdrawal',
];

export interface TransactionFormValues {
  type: TransactionType;
  amount: number;
  categoryId: string | null;
  transactionDate: string;
  description: string;
  savingId: string | null;
  goalId: string | null;
}

export function TransactionForm(props: {
  initial?: Partial<Transaction>;
  categories: readonly Category[];
  savings?: readonly Saving[];
  goals: readonly (Goal & { currentAmount?: number })[];
  submitting?: boolean;
  submitLabel?: string;
  onSubmit: (values: TransactionFormValues) => Promise<void>;
}): React.JSX.Element {
  const { colors } = useTheme();
  const initialType: TransactionType =
    props.initial?.type === 'saving_deposit'
      ? 'goal_contribution'
      : props.initial?.type === 'saving_withdrawal'
        ? 'goal_withdrawal'
        : (props.initial?.type ?? 'expense');

  const [type, setType] = useState<TransactionType>(initialType);
  const [amount, setAmount] = useState<number>(props.initial?.amount ?? 0);
  const [categoryId, setCategoryId] = useState<string | null>(props.initial?.categoryId ?? null);
  const [transactionDate, setTransactionDate] = useState<string>(
    props.initial?.transactionDate ?? todayKey(),
  );
  const [description, setDescription] = useState<string>(props.initial?.description ?? '');
  const [goalId, setGoalId] = useState<string | null>(props.initial?.goalId ?? null);
  const [error, setError] = useState<string | null>(null);

  const filteredCategories = useMemo(() => {
    const active = props.categories.filter((c) => c.isActive || c.id === categoryId);
    if (type === 'income') return active.filter((c) => c.type === 'income' || c.type === 'other');
    if (type === 'expense') return active.filter((c) => c.type === 'expense' || c.type === 'other');
    return active.filter((c) => c.type === 'goal' || c.type === 'saving' || c.type === 'other');
  }, [props.categories, type, categoryId]);

  const isGoalTx = type === 'goal_contribution' || type === 'goal_withdrawal';

  const handleSubmit = async (): Promise<void> => {
    setError(null);
    if (isGoalTx && !goalId) {
      setError('Pilih Goal terlebih dahulu.');
      return;
    }

    if (type === 'goal_withdrawal' && goalId) {
      const targetGoal = props.goals.find((g) => g.id === goalId);
      if (
        targetGoal &&
        typeof targetGoal.currentAmount === 'number' &&
        amount > targetGoal.currentAmount
      ) {
        setError(
          `Nominal penarikan melebihi dana tersedia di Goal "${targetGoal.name}" (${formatMoney(targetGoal.currentAmount)}).`,
        );
        return;
      }
    }

    const parsed = transactionInputSchema.safeParse({
      type,
      amount,
      categoryId,
      transactionDate,
      description,
      savingId: null,
      goalId: isGoalTx ? goalId : null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Periksa kembali input Anda.');
      return;
    }

    await props.onSubmit({
      type,
      amount,
      categoryId,
      transactionDate,
      description: description.trim(),
      savingId: null,
      goalId: isGoalTx ? goalId : null,
    });
  };

  return (
    <View>
      <Text style={[styles.sectionLabel, { color: colors.text }]}>Jenis Transaksi</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginBottom: spacing.md }}
      >
        <View style={styles.typeRow}>
          {TYPE_OPTIONS.map((opt) => {
            const active = opt === type;
            return (
              <Pressable
                key={opt}
                onPress={() => {
                  setType(opt);
                  setCategoryId(null);
                }}
                style={[
                  styles.typeChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surfaceAlt,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeChipText,
                    { color: active ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {TRANSACTION_TYPE_LABEL[opt]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      <MoneyField label="Nominal (Rupiah)" value={amount} onChangeValue={setAmount} />

      <DatePickerField
        label="Pilih Tanggal Transaksi"
        value={transactionDate}
        onChangeDate={setTransactionDate}
      />

      {isGoalTx && (
        <View style={{ marginBottom: spacing.md }}>
          <View
            style={{
              padding: spacing.sm,
              borderRadius: radius.md,
              backgroundColor:
                type === 'goal_contribution' ? colors.incomeSoft : colors.warningSoft,
              marginBottom: spacing.sm,
            }}
          >
            <Text
              style={{
                fontSize: fontSize.xs,
                fontWeight: '700',
                color: type === 'goal_contribution' ? colors.income : colors.warning,
              }}
            >
              {type === 'goal_contribution'
                ? 'Setor dari Kas Berjalan (Utama) ➔ Masuk ke Kas Tetap (Goal)'
                : 'Tarik dari Kas Tetap (Goal) ➔ Masuk ke Kas Berjalan (Utama)'}
            </Text>
            <Text style={{ fontSize: 11, color: colors.text, marginTop: 2, lineHeight: 16 }}>
              {type === 'goal_contribution'
                ? 'Setoran ini akan mengurangi Saldo Kas Berjalan (Utama) dan menambah Saldo Kas Tetap (Goal), serta tercatat otomatis di riwayat Kas Berjalan dan Kas Tetap.'
                : 'Penarikan ini akan mengurangi Saldo Kas Tetap (Goal) dan otomatis masuk menambah Saldo Kas Berjalan (Utama), serta tercatat di riwayat Kas Tetap dan Kas Berjalan.'}
            </Text>
          </View>
          <View style={styles.headerWithAction}>
            <Text style={[styles.sectionLabel, { color: colors.text, marginBottom: 0 }]}>
              {type === 'goal_withdrawal'
                ? 'Pilih Kas Tetap (Goal) Sumber Penarikan Dana'
                : 'Pilih Kas Tetap (Goal) Tujuan Setoran'}
            </Text>
            <Pressable onPress={() => router.push('/(tabs)/goals')}>
              <Text style={[styles.manageLink, { color: colors.primary }]}>+ Buat Goal</Text>
            </Pressable>
          </View>
          {props.goals.length === 0 ? (
            <Text style={[styles.hint, { color: colors.textMuted }]}>
              Belum ada Goal. Buat Goal di menu Goals terlebih dahulu.
            </Text>
          ) : (
            <View style={styles.chipGrid}>
              {props.goals.map((g) => {
                const selected = g.id === goalId;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => {
                      setGoalId(g.id);
                      if (g.categoryId && !categoryId) {
                        setCategoryId(g.categoryId);
                      }
                    }}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: selected ? colors.primarySoft : colors.surfaceAlt,
                        borderColor: selected ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Ionicons name="flag" size={15} color={colors.primary} />
                    <View>
                      <Text style={[styles.catChipText, { color: colors.text }]}>{g.name}</Text>
                      {typeof g.currentAmount === 'number' ? (
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          Saldo: {formatMoney(g.currentAmount)}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </View>
      )}

      <View style={styles.headerWithAction}>
        <Text style={[styles.sectionLabel, { color: colors.text, marginBottom: 0 }]}>
          Kategori ({TRANSACTION_TYPE_LABEL[type]})
        </Text>
        <Pressable onPress={() => router.push('/categories')}>
          <Text style={[styles.manageLink, { color: colors.primary }]}>
            + Atur / Tambah Kategori
          </Text>
        </Pressable>
      </View>

      <View style={[styles.chipGrid, { marginBottom: spacing.md }]}>
        {filteredCategories.map((c) => {
          const selected = c.id === categoryId;
          return (
            <Pressable
              key={c.id}
              onPress={() => setCategoryId(selected ? null : c.id)}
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
              <Text style={[styles.catChipText, { color: colors.text }]}>{c.name}</Text>
            </Pressable>
          );
        })}
      </View>

      <TextField
        label="Deskripsi / Catatan"
        value={description}
        onChangeText={setDescription}
        placeholder="Contoh: Belanja bulanan pasar"
        multiline
      />

      {error ? <Text style={[styles.err, { color: colors.danger }]}>{error}</Text> : null}

      <AppButton
        title={props.submitLabel ?? 'Simpan Transaksi'}
        icon="checkmark-circle"
        loading={props.submitting}
        onPress={() => {
          void handleSubmit();
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  headerWithAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  manageLink: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  typeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  typeChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  typeChipText: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  catChipText: {
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
  hint: {
    fontSize: fontSize.xs,
  },
  err: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    marginBottom: spacing.md,
  },
});
