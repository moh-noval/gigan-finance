import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AppButton,
  BottomSheetModal,
  Card,
  ConfirmDialog,
  DatePickerField,
  EmptyState,
  MoneyField,
  ProgressBar,
  TextField,
} from '../../components/common/UIPrimitives';
import { WorkspaceHeader } from '../../components/common/WorkspaceHeader';
import type { Category, Transaction } from '../../entities/finance';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { listEntities } from '../../repositories/localRepository';
import {
  createTransaction,
  deleteGoal,
  type GoalWithProgress,
  listGoalsWithProgress,
  upsertGoal,
} from '../../services/finance/financeService';
import { syncWorkspace } from '../../services/sync/syncEngine';
import { useActiveWorkspace, useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import { formatDateShort, todayKey } from '../../utils/date';
import { errorMessage } from '../../utils/errors';
import { formatMoney, progressPercent } from '../../utils/money';

type HistoryFilter = 'all' | 'in' | 'out';
type DetailTab = 'history' | 'deposit' | 'withdraw' | 'initial';

/**
 * Goals (Kas Tetap) screen:
 *  - Business Logic:
 *      * Goals act as **Kas Tetap** (Fixed / Dedicated Reserve Funds), while the main
 *        Dashboard balance acts as **Kas Berjalan** (Running / Main Cash).
 *      * Kas Berjalan is NOT affected by a Goal's Initial Balance (`initialAmount`),
 *        except when a Deposit (`goal_contribution`) or Withdrawal (`goal_withdrawal`)
 *        occurs.
 *      * Depositing to a Goal deducts from Kas Berjalan (-Rp) and adds to Kas Tetap (+Rp),
 *        recorded in both Kas Berjalan and Kas Tetap histories.
 *      * Withdrawing from a Goal deducts from Kas Tetap (-Rp) and enters Kas Berjalan (+Rp),
 *        recorded in both Kas Tetap and Kas Berjalan histories.
 *  - UI Layout:
 *      * The main Goals list displays clean Goal summary cards without inline Deposit,
 *        Withdraw, or History buttons on the main screen.
 *      * Clicking a Goal item opens its dedicated Detail Modal containing Setor Dana,
 *        Tarik Dana, Edit/Hapus Goal, and the Goal's own Inflow/Outflow History.
 */
export default function GoalsTabScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const userId = useAppStore((s) => s.userId) ?? '';
  const isOnline = useAppStore((s) => s.isOnline);
  const googleEmail = useAppStore((s) => s.googleEmail);
  const showToast = useAppStore((s) => s.showToast);
  const wsId = activeWorkspace?.id ?? '';

  // Selected Goal ID (only shown after clicking a Goal card)
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<DetailTab>('history');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  // Deposit / Withdraw / Initial Balance form inside Selected Goal Detail modal
  const [fundAmount, setFundAmount] = useState(0);
  const [fundDate, setFundDate] = useState(todayKey());
  const [fundNote, setFundNote] = useState('');
  const [fundError, setFundError] = useState<string | null>(null);
  const [initialAmountInput, setInitialAmountInput] = useState(0);

  // Quick "Atur Saldo Awal Kas Tetap" modal from the Hero Card
  const [initialOverviewOpen, setInitialOverviewOpen] = useState(false);
  const [initialDraftByGoalId, setInitialDraftByGoalId] = useState<Record<string, number>>({});

  // Create / Edit Goal modal state
  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalWithProgress | null>(null);
  const [goalName, setGoalName] = useState('');
  const [goalTarget, setGoalTarget] = useState(0);
  const [goalInitial, setGoalInitial] = useState(0);
  const [goalCategoryId, setGoalCategoryId] = useState<string | null>(null);
  const [goalStart, setGoalStart] = useState(todayKey());
  const [goalTargetDate, setGoalTargetDate] = useState('');
  const [goalDesc, setGoalDesc] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [savingLoading, setSavingLoading] = useState(false);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) {
        return {
          goals: [] as GoalWithProgress[],
          categories: [] as Category[],
          transactions: [] as Transaction[],
        };
      }
      const [goals, categories, transactions] = await Promise.all([
        listGoalsWithProgress(wsId),
        listEntities(wsId, 'categories', 'ASC'),
        listEntities(wsId, 'transactions', 'DESC'),
      ]);
      return { goals, categories, transactions };
    },
    [wsId],
    {
      goals: [] as GoalWithProgress[],
      categories: [] as Category[],
      transactions: [] as Transaction[],
    },
    ['goals', 'categories', 'aggregates', 'transactions'],
  );

  const goalCategories = useMemo(
    () =>
      data.categories.filter(
        (c) =>
          (c.isActive || c.id === goalCategoryId) &&
          (c.type === 'goal' || c.type === 'saving' || c.type === 'other'),
      ),
    [data.categories, goalCategoryId],
  );

  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );

  const selectedGoal = useMemo(
    () => (selectedGoalId ? data.goals.find((g) => g.id === selectedGoalId) ?? null : null),
    [data.goals, selectedGoalId],
  );

  /** All non-deleted transactions linked to a Goal (`goal_contribution` or `goal_withdrawal`). */
  const allGoalTransactions = useMemo(
    () =>
      data.transactions.filter(
        (t) =>
          !t.deletedAt &&
          Boolean(t.goalId) &&
          (t.type === 'goal_contribution' ||
            t.type === 'goal_withdrawal' ||
            t.type === 'saving_deposit' ||
            t.type === 'saving_withdrawal'),
      ),
    [data.transactions],
  );

  /** Per-Goal breakdown of total inflows, outflows, and transaction list. */
  const flowByGoalId = useMemo(() => {
    const map = new Map<
      string,
      { totalIn: number; totalOut: number; history: Transaction[] }
    >();
    for (const tx of allGoalTransactions) {
      if (!tx.goalId) continue;
      const cur = map.get(tx.goalId) ?? { totalIn: 0, totalOut: 0, history: [] };
      const isOut = tx.type === 'goal_withdrawal' || tx.type === 'saving_withdrawal';
      if (isOut) {
        cur.totalOut += tx.amount;
      } else {
        cur.totalIn += tx.amount;
      }
      cur.history.push(tx);
      map.set(tx.goalId, cur);
    }
    return map;
  }, [allGoalTransactions]);

  const totals = useMemo(() => {
    const current = data.goals.reduce((acc, g) => acc + g.currentAmount, 0);
    const target = data.goals.reduce((acc, g) => acc + g.targetAmount, 0);
    const initialSum = data.goals.reduce((acc, g) => acc + g.initialAmount, 0);
    let depositSum = 0;
    let withdrawSum = 0;
    for (const flow of flowByGoalId.values()) {
      depositSum += flow.totalIn;
      withdrawSum += flow.totalOut;
    }
    return {
      current,
      target,
      initialSum,
      depositSum,
      withdrawSum,
      percent: progressPercent(current, target),
    };
  }, [data.goals, flowByGoalId]);

  const openGoalDetail = (g: GoalWithProgress): void => {
    setSelectedGoalId(g.id);
    setDetailTab('history');
    setHistoryFilter('all');
    setFundAmount(0);
    setFundDate(todayKey());
    setFundNote('');
    setFundError(null);
    setInitialAmountInput(g.initialAmount);
  };

  const switchDetailAction = (tab: DetailTab): void => {
    setDetailTab(tab);
    setFundAmount(0);
    setFundDate(todayKey());
    setFundNote('');
    setFundError(null);
    if (tab === 'initial' && selectedGoal) {
      setInitialAmountInput(selectedGoal.initialAmount);
    }
  };

  const openInitialOverviewModal = (): void => {
    const drafts: Record<string, number> = {};
    for (const g of data.goals) {
      drafts[g.id] = g.initialAmount;
    }
    setInitialDraftByGoalId(drafts);
    setInitialOverviewOpen(true);
  };

  const handleSaveSelectedGoalInitial = async (): Promise<void> => {
    if (!activeWorkspace || !selectedGoal) return;
    setSavingLoading(true);
    try {
      await upsertGoal({
        id: selectedGoal.id,
        workspaceId: activeWorkspace.id,
        name: selectedGoal.name,
        targetAmount: selectedGoal.targetAmount,
        initialAmount: Math.max(0, Math.round(initialAmountInput)),
        startDate: selectedGoal.startDate,
        targetDate: selectedGoal.targetDate,
        categoryId: selectedGoal.categoryId,
        description: selectedGoal.description,
        status: selectedGoal.status,
      });

      if (isOnline && googleEmail && activeWorkspace.spreadsheetId) {
        void syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
        });
      }

      setDetailTab('history');
      showToast(
        'success',
        `Saldo Awal Kas Tetap "${selectedGoal.name}" berhasil diatur menjadi ${formatMoney(initialAmountInput)}.`,
      );
    } catch (err) {
      setFundError(errorMessage(err));
    } finally {
      setSavingLoading(false);
    }
  };

  const handleSaveAllInitialBalances = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setSavingLoading(true);
    try {
      for (const g of data.goals) {
        const nextInit = Math.max(0, Math.round(initialDraftByGoalId[g.id] ?? g.initialAmount));
        if (nextInit !== g.initialAmount) {
          await upsertGoal({
            id: g.id,
            workspaceId: activeWorkspace.id,
            name: g.name,
            targetAmount: g.targetAmount,
            initialAmount: nextInit,
            startDate: g.startDate,
            targetDate: g.targetDate,
            categoryId: g.categoryId,
            description: g.description,
            status: g.status,
          });
        }
      }

      if (isOnline && googleEmail && activeWorkspace.spreadsheetId) {
        void syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
        });
      }

      setInitialOverviewOpen(false);
      showToast('success', 'Saldo Awal Kas Tetap (Goals) berhasil disimpan.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSavingLoading(false);
    }
  };

  const openNewGoal = (): void => {
    setEditingGoal(null);
    setGoalName('');
    setGoalTarget(0);
    setGoalInitial(0);
    setGoalCategoryId(goalCategories[0]?.id ?? null);
    setGoalStart(todayKey());
    setGoalTargetDate('');
    setGoalDesc('');
    setGoalModalOpen(true);
  };

  const openEditGoal = (g: GoalWithProgress): void => {
    setEditingGoal(g);
    setGoalName(g.name);
    setGoalTarget(g.targetAmount);
    setGoalInitial(g.initialAmount);
    setGoalCategoryId(g.categoryId);
    setGoalStart(g.startDate);
    setGoalTargetDate(g.targetDate ?? '');
    setGoalDesc(g.description);
    setGoalModalOpen(true);
  };

  const handleSaveGoal = async (): Promise<void> => {
    if (!activeWorkspace) return;
    setSavingLoading(true);
    try {
      await upsertGoal({
        id: editingGoal?.id,
        workspaceId: activeWorkspace.id,
        name: goalName,
        targetAmount: goalTarget,
        initialAmount: goalInitial,
        startDate: goalStart,
        targetDate: goalTargetDate.trim() || null,
        categoryId: goalCategoryId,
        description: goalDesc,
        status: editingGoal?.status ?? 'active',
      });
      setGoalModalOpen(false);
      showToast('success', 'Kas Tetap (Goal) berhasil disimpan.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSavingLoading(false);
    }
  };

  const handleSaveFundMovement = async (): Promise<void> => {
    if (!activeWorkspace || !selectedGoal) return;
    const isWithdraw = detailTab === 'withdraw';
    setFundError(null);

    if (fundAmount <= 0) {
      setFundError('Masukkan nominal dana lebih dari Rp 0.');
      return;
    }

    if (isWithdraw && fundAmount > selectedGoal.currentAmount) {
      setFundError(
        `Nominal penarikan melebihi saldo Kas Tetap "${selectedGoal.name}" (${formatMoney(selectedGoal.currentAmount)}).`,
      );
      return;
    }

    setSavingLoading(true);
    try {
      await createTransaction({
        workspaceId: activeWorkspace.id,
        userId,
        type: isWithdraw ? 'goal_withdrawal' : 'goal_contribution',
        amount: fundAmount,
        categoryId: selectedGoal.categoryId,
        transactionDate: fundDate,
        description:
          fundNote.trim() ||
          (isWithdraw
            ? `Tarik dana dari Kas Tetap (${selectedGoal.name}) ke Kas Berjalan`
            : `Setor dana dari Kas Berjalan ke Kas Tetap (${selectedGoal.name})`),
        goalId: selectedGoal.id,
      });

      if (isOnline && googleEmail && activeWorkspace.spreadsheetId) {
        void syncWorkspace({
          workspaceId: activeWorkspace.id,
          spreadsheetId: activeWorkspace.spreadsheetId,
          driveFolderId: activeWorkspace.driveFolderId,
        });
      }

      setDetailTab('history');
      setFundAmount(0);
      setFundNote('');
      showToast(
        'success',
        isWithdraw
          ? `Dana ${formatMoney(fundAmount)} ditarik dari "${selectedGoal.name}" dan masuk ke Kas Berjalan (Utama).`
          : `Dana ${formatMoney(fundAmount)} disetor dari Kas Berjalan (Utama) ke "${selectedGoal.name}".`,
      );
    } catch (err) {
      setFundError(errorMessage(err));
    } finally {
      setSavingLoading(false);
    }
  };

  const handleConfirmDelete = async (): Promise<void> => {
    if (!deleteTarget) return;
    setSavingLoading(true);
    try {
      await deleteGoal(deleteTarget.id);
      if (selectedGoalId === deleteTarget.id) {
        setSelectedGoalId(null);
      }
      setDeleteTarget(null);
      showToast('success', 'Kas Tetap (Goal) berhasil dihapus.');
    } catch (err) {
      showToast('error', errorMessage(err));
    } finally {
      setSavingLoading(false);
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <WorkspaceHeader title="Goals (Kas Tetap)" />
      <ScrollView contentContainerStyle={styles.container}>
        {/* Hero Summary Card: Kas Tetap */}
        <Card style={{ backgroundColor: colors.primary }}>
          <View style={styles.heroTopRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryLabel}>Total Saldo Kas Tetap (Seluruh Goals)</Text>
              <Text style={styles.summaryValue}>{formatMoney(totals.current)}</Text>
            </View>
            <Pressable
              onPress={() => {
                if (data.goals.length === 0) {
                  openNewGoal();
                } else {
                  openInitialOverviewModal();
                }
              }}
              style={styles.openingBtn}
            >
              <Ionicons name="wallet-outline" size={14} color="#FFFFFF" />
              <Text style={styles.openingBtnText}>Atur Saldo Awal</Text>
            </Pressable>
          </View>
          <View style={{ marginVertical: 8 }}>
            <ProgressBar percent={totals.percent} color="#CCFBF1" />
          </View>
          <Text style={styles.summarySub}>
            {totals.percent}% dari total target {formatMoney(totals.target)} ({data.goals.length}{' '}
            Kas Tetap)
          </Text>
          <View style={styles.heroFlowRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroFlowLbl}>Saldo Awal Kas Tetap</Text>
              <Text style={styles.heroFlowVal}>{formatMoney(totals.initialSum)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroFlowLbl}>Setoran Masuk (+)</Text>
              <Text style={styles.heroFlowVal}>+{formatMoney(totals.depositSum)}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroFlowLbl}>Ditarik ke Kas Utama (-)</Text>
              <Text style={styles.heroFlowVal}>-{formatMoney(totals.withdrawSum)}</Text>
            </View>
          </View>
        </Card>

        {/* Info Banner: Separation between Kas Tetap and Kas Berjalan */}
        <Card style={{ backgroundColor: colors.infoSoft, borderColor: colors.info }}>
          <View style={styles.infoBannerRow}>
            <Ionicons name="information-circle" size={20} color={colors.info} />
            <Text style={[styles.infoBannerText, { color: colors.text }]}>
              <Text style={{ fontWeight: '800', color: colors.info }}>Goals adalah Kas Tetap</Text>{' '}
              yang terpisah dari Kas Berjalan (Kas Utama). Ketuk salah satu item Goal di bawah untuk{' '}
              <Text style={{ fontWeight: '700' }}>Setor Dana</Text>,{' '}
              <Text style={{ fontWeight: '700' }}>Tarik Dana ke Kas Utama</Text>, atau melihat{' '}
              <Text style={{ fontWeight: '700' }}>Riwayat Kas Tetap</Text>.
            </Text>
          </View>
        </Card>

        <View style={styles.actionRow}>
          <AppButton
            title="Tambah Goal (Kas Tetap)"
            icon="flag"
            onPress={openNewGoal}
            style={{ flex: 1 }}
          />
          <AppButton
            title="Kelola Kategori"
            variant="secondary"
            icon="pricetags-outline"
            onPress={() => router.push('/categories')}
          />
        </View>

        {data.goals.length === 0 ? (
          <EmptyState
            icon="flag-outline"
            title="Belum Ada Kas Tetap (Goals)"
            description="Buat Kas Tetap seperti Tabungan Anak, Dana Pendidikan, Dana Darurat, atau Liburan. Ketuk item Goal kapan saja untuk setor dana, tarik dana ke Kas Berjalan, dan melihat riwayatnya."
            actionTitle="Buat Goal Pertama"
            onAction={openNewGoal}
          />
        ) : (
          data.goals.map((g) => {
            const pct = progressPercent(g.currentAmount, g.targetAmount);
            const cat = g.categoryId ? categoriesById.get(g.categoryId) : null;
            const badgeColor = cat?.color ?? colors.primary;
            const flow = flowByGoalId.get(g.id) ?? { totalIn: 0, totalOut: 0, history: [] };

            return (
              <Card key={g.id} onPress={() => openGoalDetail(g)}>
                <View style={styles.itemHead}>
                  <View style={[styles.iconBox, { backgroundColor: `${badgeColor}22` }]}>
                    <Ionicons
                      name={(cat?.icon || 'flag') as keyof typeof Ionicons.glyphMap}
                      size={20}
                      color={badgeColor}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.itemName, { color: colors.text }]}>{g.name}</Text>
                    <Text style={[styles.itemSub, { color: colors.textMuted }]}>
                      {cat ? `${cat.name} • ` : ''}Mulai {g.startDate}
                      {g.targetDate ? ` • Target ${g.targetDate}` : ''}
                    </Text>
                  </View>
                  <Text style={[styles.pctBadge, { color: badgeColor }]}>{pct}%</Text>
                  <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                </View>

                {g.description ? (
                  <Text style={[styles.descText, { color: colors.textMuted }]}>
                    {g.description}
                  </Text>
                ) : null}

                <ProgressBar percent={pct} color={badgeColor} />

                <View style={styles.amountFoot}>
                  <View>
                    <Text style={[styles.curText, { color: badgeColor }]}>
                      Saldo Kas Tetap: {formatMoney(g.currentAmount)}
                    </Text>
                    <Text style={[styles.initNote, { color: colors.textMuted }]}>
                      Target: {formatMoney(g.targetAmount)} • {flow.history.length} riwayat transaksi
                    </Text>
                  </View>
                  <View style={[styles.tapBadge, { backgroundColor: colors.primarySoft }]}>
                    <Text style={[styles.tapBadgeText, { color: colors.primary }]}>
                      Kelola &amp; Riwayat
                    </Text>
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </ScrollView>

      {/* Selected Goal Detail Modal (Setor Dana, Tarik Dana, & Riwayat Kas Tetap) */}
      <BottomSheetModal
        visible={Boolean(selectedGoal)}
        title={selectedGoal ? `Kas Tetap: ${selectedGoal.name}` : 'Detail Kas Tetap'}
        onClose={() => setSelectedGoalId(null)}
      >
        {selectedGoal ? (
          <View>
            {(() => {
              const pct = progressPercent(selectedGoal.currentAmount, selectedGoal.targetAmount);
              const cat = selectedGoal.categoryId
                ? categoriesById.get(selectedGoal.categoryId)
                : null;
              const badgeColor = cat?.color ?? colors.primary;
              const flow = flowByGoalId.get(selectedGoal.id) ?? {
                totalIn: 0,
                totalOut: 0,
                history: [],
              };
              const filteredHistory = flow.history.filter((tx) => {
                const isOut =
                  tx.type === 'goal_withdrawal' || tx.type === 'saving_withdrawal';
                if (historyFilter === 'in') return !isOut;
                if (historyFilter === 'out') return isOut;
                return true;
              });

              return (
                <>
                  {/* Goal Summary Header inside Detail Modal */}
                  <Card style={{ backgroundColor: colors.surfaceAlt }}>
                    <View style={styles.detailHeaderTop}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: fontSize.xs, color: colors.textMuted }}>
                          Saldo Kas Tetap Saat Ini
                        </Text>
                        <Text
                          style={{
                            fontSize: fontSize.xl,
                            fontWeight: '800',
                            color: badgeColor,
                            marginVertical: 2,
                          }}
                        >
                          {formatMoney(selectedGoal.currentAmount)}
                        </Text>
                        <Text style={{ fontSize: 11, color: colors.textMuted }}>
                          Target: {formatMoney(selectedGoal.targetAmount)} ({pct}%)
                        </Text>
                      </View>
                      <View style={{ flexDirection: 'row', gap: spacing.xs }}>
                        <Pressable
                          onPress={() => openEditGoal(selectedGoal)}
                          style={[styles.iconCircleBtn, { backgroundColor: colors.surface }]}
                        >
                          <Ionicons name="create-outline" size={18} color={colors.primary} />
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            setDeleteTarget({ id: selectedGoal.id, name: selectedGoal.name })
                          }
                          style={[styles.iconCircleBtn, { backgroundColor: colors.dangerSoft }]}
                        >
                          <Ionicons name="trash-outline" size={18} color={colors.danger} />
                        </Pressable>
                      </View>
                    </View>

                    <View style={{ marginVertical: 8 }}>
                      <ProgressBar percent={pct} color={badgeColor} />
                    </View>

                    <View style={[styles.detailBreakdownRow, { borderTopColor: colors.border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          Saldo Awal (Tetap)
                        </Text>
                        <Text
                          style={{ fontSize: fontSize.xs, fontWeight: '700', color: colors.text }}
                        >
                          {formatMoney(selectedGoal.initialAmount)}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          Setoran Masuk (+)
                        </Text>
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            fontWeight: '700',
                            color: colors.income,
                          }}
                        >
                          +{formatMoney(flow.totalIn)}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={{ fontSize: 10, color: colors.textMuted }}>
                          Ditarik ke Kas Utama (-)
                        </Text>
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            fontWeight: '700',
                            color: colors.expense,
                          }}
                        >
                          -{formatMoney(flow.totalOut)}
                        </Text>
                      </View>
                    </View>
                  </Card>

                  {/* Action Switcher: Setor Dana | Tarik Dana | Saldo Awal | Riwayat */}
                  <View style={styles.goalBtnRow}>
                    <Pressable
                      onPress={() => switchDetailAction('deposit')}
                      style={[
                        styles.goalActionBtn,
                        {
                          backgroundColor:
                            detailTab === 'deposit' ? colors.income : colors.incomeSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name="add-circle"
                        size={15}
                        color={detailTab === 'deposit' ? '#FFFFFF' : colors.income}
                      />
                      <Text
                        style={[
                          styles.goalActionText,
                          { color: detailTab === 'deposit' ? '#FFFFFF' : colors.income },
                        ]}
                      >
                        Setor
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => switchDetailAction('withdraw')}
                      style={[
                        styles.goalActionBtn,
                        {
                          backgroundColor:
                            detailTab === 'withdraw' ? colors.expense : colors.expenseSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name="remove-circle"
                        size={15}
                        color={detailTab === 'withdraw' ? '#FFFFFF' : colors.expense}
                      />
                      <Text
                        style={[
                          styles.goalActionText,
                          { color: detailTab === 'withdraw' ? '#FFFFFF' : colors.expense },
                        ]}
                      >
                        Tarik
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => switchDetailAction('initial')}
                      style={[
                        styles.goalActionBtn,
                        {
                          backgroundColor:
                            detailTab === 'initial' ? colors.info : colors.infoSoft,
                        },
                      ]}
                    >
                      <Ionicons
                        name="wallet-outline"
                        size={15}
                        color={detailTab === 'initial' ? '#FFFFFF' : colors.info}
                      />
                      <Text
                        style={[
                          styles.goalActionText,
                          { color: detailTab === 'initial' ? '#FFFFFF' : colors.info },
                        ]}
                      >
                        Saldo Awal
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => switchDetailAction('history')}
                      style={[
                        styles.goalActionBtn,
                        {
                          backgroundColor:
                            detailTab === 'history' ? colors.primary : colors.surfaceAlt,
                        },
                      ]}
                    >
                      <Ionicons
                        name="time-outline"
                        size={15}
                        color={detailTab === 'history' ? '#FFFFFF' : colors.primary}
                      />
                      <Text
                        style={[
                          styles.goalActionText,
                          { color: detailTab === 'history' ? '#FFFFFF' : colors.primary },
                        ]}
                      >
                        Riwayat ({flow.history.length})
                      </Text>
                    </Pressable>
                  </View>

                  {detailTab === 'initial' ? (
                    <Card>
                      <View
                        style={[
                          styles.balanceBanner,
                          { backgroundColor: colors.infoSoft },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            fontWeight: '700',
                            color: colors.info,
                          }}
                        >
                          Atur Saldo Awal Kas Tetap: &ldquo;{selectedGoal.name}&rdquo;
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            color: colors.text,
                            marginTop: 4,
                            lineHeight: 16,
                          }}
                        >
                          Masukkan jumlah dana awal yang sudah ada di Kas Tetap ini sebelum ada
                          setoran dari Kas Berjalan. Saldo Awal Kas Tetap tidak memotong dan tidak
                          mempengaruhi Saldo Kas Berjalan (Kas Utama).
                        </Text>
                      </View>

                      <MoneyField
                        label="Nominal Saldo Awal Kas Tetap (Rp)"
                        value={initialAmountInput}
                        onChangeValue={setInitialAmountInput}
                      />

                      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                        <AppButton
                          title="Batal"
                          variant="ghost"
                          onPress={() => switchDetailAction('history')}
                          style={{ flex: 1 }}
                        />
                        <AppButton
                          title="Simpan Saldo Awal Kas Tetap"
                          icon="checkmark-circle"
                          loading={savingLoading}
                          onPress={() => {
                            void handleSaveSelectedGoalInitial();
                          }}
                          style={{ flex: 2 }}
                        />
                      </View>
                    </Card>
                  ) : detailTab === 'deposit' || detailTab === 'withdraw' ? (
                    <Card>
                      <View
                        style={[
                          styles.balanceBanner,
                          {
                            backgroundColor:
                              detailTab === 'deposit' ? colors.incomeSoft : colors.warningSoft,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            fontWeight: '700',
                            color: detailTab === 'deposit' ? colors.income : colors.warning,
                          }}
                        >
                          {detailTab === 'deposit'
                            ? `Setor Dana dari Kas Berjalan (Utama) ➔ Masuk ke Kas Tetap "${selectedGoal.name}"`
                            : `Tarik Dana dari Kas Tetap "${selectedGoal.name}" ➔ Masuk ke Kas Berjalan (Utama)`}
                        </Text>
                        <Text
                          style={{
                            fontSize: 11,
                            color: colors.text,
                            marginTop: 4,
                            lineHeight: 16,
                          }}
                        >
                          {detailTab === 'deposit'
                            ? 'Setoran ini akan mengurangi Saldo Kas Berjalan (Utama), menambah Saldo Kas Tetap ini, serta tercatat otomatis di riwayat Kas Berjalan dan Kas Tetap.'
                            : `Penarikan ini akan mengurangi Saldo Kas Tetap (Tersedia: ${formatMoney(selectedGoal.currentAmount)}), otomatis masuk menambah Saldo Kas Berjalan (Utama), serta tercatat di riwayat Kas Tetap dan Kas Berjalan.`}
                        </Text>
                      </View>

                      <MoneyField
                        label={
                          detailTab === 'deposit'
                            ? 'Nominal Setoran dari Kas Berjalan (Rp) *'
                            : 'Nominal Penarikan ke Kas Berjalan (Rp) *'
                        }
                        value={fundAmount}
                        onChangeValue={setFundAmount}
                      />

                      <DatePickerField
                        label="Pilih Tanggal Transaksi"
                        value={fundDate}
                        onChangeDate={setFundDate}
                      />

                      <TextField
                        label="Catatan / Keterangan"
                        value={fundNote}
                        onChangeText={setFundNote}
                        placeholder={
                          detailTab === 'deposit'
                            ? 'Contoh: Sisihkan dari kas berjalan bulan ini'
                            : 'Contoh: Tarik dana ke kas berjalan untuk pembayaran'
                        }
                      />

                      {fundError ? (
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            fontWeight: '700',
                            color: colors.danger,
                            marginBottom: spacing.sm,
                          }}
                        >
                          {fundError}
                        </Text>
                      ) : null}

                      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                        <AppButton
                          title="Batal"
                          variant="ghost"
                          onPress={() => switchDetailAction('history')}
                          style={{ flex: 1 }}
                        />
                        <AppButton
                          title={
                            detailTab === 'deposit'
                              ? 'Simpan Setoran (+)'
                              : 'Konfirmasi Tarik Dana (-)'
                          }
                          variant={detailTab === 'deposit' ? 'primary' : 'danger'}
                          icon={detailTab === 'deposit' ? 'add-circle' : 'remove-circle'}
                          loading={savingLoading}
                          onPress={() => {
                            void handleSaveFundMovement();
                          }}
                          style={{ flex: 2 }}
                        />
                      </View>
                    </Card>
                  ) : (
                    <View>
                      <View style={[styles.filterRow, { backgroundColor: colors.surfaceAlt }]}>
                        {(
                          [
                            ['all', 'Semua Riwayat'],
                            ['in', 'Setoran Masuk (+)'],
                            ['out', 'Ditarik ke Kas Utama (-)'],
                          ] as const
                        ).map(([k, lbl]) => {
                          const active = historyFilter === k;
                          return (
                            <Pressable
                              key={k}
                              onPress={() => setHistoryFilter(k)}
                              style={[
                                styles.filterTab,
                                active && { backgroundColor: colors.primary },
                              ]}
                            >
                              <Text
                                style={{
                                  fontSize: 11,
                                  fontWeight: '700',
                                  color: active ? '#FFFFFF' : colors.text,
                                }}
                              >
                                {lbl}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      {filteredHistory.length === 0 ? (
                        <Text
                          style={{
                            fontSize: fontSize.xs,
                            color: colors.textMuted,
                            textAlign: 'center',
                            paddingVertical: spacing.lg,
                          }}
                        >
                          Belum ada riwayat setoran atau penarikan dana pada Kas Tetap ini.
                        </Text>
                      ) : (
                        filteredHistory.map((tx) => {
                          const isOut =
                            tx.type === 'goal_withdrawal' || tx.type === 'saving_withdrawal';
                          const catObj = tx.categoryId
                            ? categoriesById.get(tx.categoryId)
                            : undefined;
                          const amountColor = isOut ? colors.expense : colors.income;

                          return (
                            <Pressable
                              key={tx.id}
                              onPress={() => {
                                setSelectedGoalId(null);
                                router.push(`/transaction/${tx.id}`);
                              }}
                              style={[styles.histRow, { borderBottomColor: colors.border }]}
                            >
                              <View
                                style={[
                                  styles.histIconBox,
                                  {
                                    backgroundColor: isOut
                                      ? colors.expenseSoft
                                      : colors.incomeSoft,
                                  },
                                ]}
                              >
                                <Ionicons
                                  name={isOut ? 'arrow-up-circle' : 'arrow-down-circle'}
                                  size={20}
                                  color={amountColor}
                                />
                              </View>
                              <View style={{ flex: 1 }}>
                                <Text style={[styles.histTitle, { color: colors.text }]}>
                                  {isOut
                                    ? 'Penarikan Dana (Masuk ke Kas Berjalan)'
                                    : 'Setoran Masuk (Dari Kas Berjalan)'}
                                </Text>
                                <Text style={[styles.histSub, { color: colors.textMuted }]}>
                                  {tx.description ? `${tx.description} • ` : ''}
                                  {catObj ? `${catObj.name} • ` : ''}
                                  {formatDateShort(tx.transactionDate)}
                                </Text>
                              </View>
                              <Text style={[styles.histAmount, { color: amountColor }]}>
                                {isOut ? '-' : '+'}
                                {formatMoney(tx.amount)}
                              </Text>
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                  )}
                </>
              );
            })()}
          </View>
        ) : null}
      </BottomSheetModal>

      {/* Modal: Atur Saldo Awal Kas Tetap (Seluruh Goals) */}
      <BottomSheetModal
        visible={initialOverviewOpen}
        title="Atur Saldo Awal Kas Tetap (Goals)"
        onClose={() => setInitialOverviewOpen(false)}
      >
        <Text style={{ fontSize: fontSize.xs, color: colors.textMuted, marginBottom: spacing.md }}>
          Masukkan nominal Saldo Awal untuk masing-masing pos Kas Tetap (Goal) Anda. Saldo Awal Kas
          Tetap berdiri sendiri dan tidak memotong Saldo Kas Berjalan (Kas Utama).
        </Text>
        {data.goals.map((g) => (
          <View key={g.id} style={{ marginBottom: spacing.xs }}>
            <MoneyField
              label={`Saldo Awal: ${g.name} (Target: ${formatMoney(g.targetAmount)})`}
              value={initialDraftByGoalId[g.id] ?? g.initialAmount}
              onChangeValue={(val) =>
                setInitialDraftByGoalId((prev) => ({
                  ...prev,
                  [g.id]: val,
                }))
              }
            />
          </View>
        ))}
        <AppButton
          title="Simpan Semua Saldo Awal Kas Tetap"
          icon="checkmark-circle"
          loading={savingLoading}
          onPress={() => {
            void handleSaveAllInitialBalances();
          }}
        />
      </BottomSheetModal>

      {/* Create / Edit Goal Modal */}
      <BottomSheetModal
        visible={goalModalOpen}
        title={editingGoal ? 'Edit Kas Tetap (Goal)' : 'Buat Kas Tetap (Goal) Baru'}
        onClose={() => setGoalModalOpen(false)}
      >
        <TextField
          label="Nama Kas Tetap / Goal *"
          value={goalName}
          onChangeText={setGoalName}
          placeholder="Contoh: Tabungan Anak Budi / Dana Darurat"
        />

        <View style={styles.catHeaderRow}>
          <Text style={[styles.sectionLabel, { color: colors.text }]}>Kategori Goal</Text>
          <Pressable
            onPress={() => {
              setGoalModalOpen(false);
              router.push('/categories');
            }}
          >
            <Text style={[styles.manageLink, { color: colors.primary }]}>
              + Kelola Kategori
            </Text>
          </Pressable>
        </View>
        <View style={styles.chipGrid}>
          {goalCategories.map((c) => {
            const selected = c.id === goalCategoryId;
            return (
              <Pressable
                key={c.id}
                onPress={() => setGoalCategoryId(selected ? null : c.id)}
                style={[
                  styles.catChip,
                  {
                    backgroundColor: selected ? `${c.color}26` : colors.surfaceAlt,
                    borderColor: selected ? c.color : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={(c.icon || 'flag') as keyof typeof Ionicons.glyphMap}
                  size={14}
                  color={c.color}
                />
                <Text style={[styles.catChipText, { color: colors.text }]}>{c.name}</Text>
              </Pressable>
            );
          })}
        </View>

        <MoneyField
          label="Target Nominal Kas Tetap *"
          value={goalTarget}
          onChangeValue={setGoalTarget}
        />
        <MoneyField
          label="Saldo Awal Kas Tetap (Tidak Mempengaruhi Kas Berjalan)"
          value={goalInitial}
          onChangeValue={setGoalInitial}
        />
        <DatePickerField
          label="Pilih Tanggal Mulai"
          value={goalStart}
          onChangeDate={setGoalStart}
        />
        <DatePickerField
          label="Pilih Target Tanggal Pencapaian (Opsional)"
          value={goalTargetDate}
          onChangeDate={setGoalTargetDate}
          placeholder="Ketuk untuk pilih target tanggal..."
          allowClear
        />
        <TextField
          label="Deskripsi / Catatan"
          value={goalDesc}
          onChangeText={setGoalDesc}
          placeholder="Catatan tambahan"
        />
        <AppButton
          title="Simpan Kas Tetap (Goal)"
          loading={savingLoading}
          onPress={() => {
            void handleSaveGoal();
          }}
        />
      </BottomSheetModal>

      <ConfirmDialog
        visible={Boolean(deleteTarget)}
        title="Hapus Kas Tetap (Goal)?"
        message={`Apakah Anda yakin ingin menghapus "${deleteTarget?.name ?? ''}"?`}
        confirmLabel="Hapus"
        danger
        loading={savingLoading}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  summaryLabel: { color: '#CCFBF1', fontSize: fontSize.xs, fontWeight: '600' },
  summaryValue: { color: '#FFFFFF', fontSize: fontSize.xxl, fontWeight: '800', marginTop: 4 },
  summarySub: { color: '#CCFBF1', fontSize: fontSize.xs },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  openingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  openingBtnText: {
    color: '#FFFFFF',
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  heroFlowRow: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    gap: spacing.xs,
  },
  heroFlowLbl: { color: '#CCFBF1', fontSize: 10 },
  heroFlowVal: { color: '#FFFFFF', fontSize: fontSize.xs, fontWeight: '700', marginTop: 2 },
  infoBannerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  infoBannerText: {
    flex: 1,
    fontSize: fontSize.xs,
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  itemHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: { fontSize: fontSize.md, fontWeight: '700' },
  itemSub: { fontSize: fontSize.xs, marginTop: 2 },
  descText: { fontSize: fontSize.xs, marginBottom: spacing.sm },
  pctBadge: { fontSize: fontSize.md, fontWeight: '800' },
  amountFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  curText: { fontSize: fontSize.xs, fontWeight: '700' },
  initNote: { fontSize: 11, marginTop: 2 },
  tapBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  tapBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  detailHeaderTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  iconCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailBreakdownRow: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: spacing.sm,
    marginTop: spacing.xs,
    gap: spacing.xs,
  },
  goalBtnRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  goalActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  goalActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  filterRow: {
    flexDirection: 'row',
    borderRadius: radius.md,
    padding: 3,
    marginBottom: spacing.sm,
  },
  filterTab: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radius.sm,
    alignItems: 'center',
  },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  histIconBox: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  histTitle: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  histSub: {
    fontSize: 11,
    marginTop: 2,
  },
  histAmount: {
    fontSize: fontSize.xs,
    fontWeight: '800',
  },
  balanceBanner: {
    padding: spacing.sm,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  catHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  sectionLabel: { fontSize: fontSize.sm, fontWeight: '600' },
  manageLink: { fontSize: fontSize.xs, fontWeight: '700' },
  chipGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  catChipText: { fontSize: fontSize.xs, fontWeight: '600' },
});
