import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MonthCalendar } from '../../components/calendar/MonthCalendar';
import { TransactionRow } from '../../components/cards/TransactionRow';
import { AppButton, Card } from '../../components/common/UIPrimitives';
import { WorkspaceHeader } from '../../components/common/WorkspaceHeader';
import { useLiveQuery } from '../../hooks/useLiveQuery';
import { listEntities, listTransactionsInRange } from '../../repositories/localRepository';
import { groupByDay, summarize } from '../../services/finance/aggregations';
import { useActiveWorkspace } from '../../stores/appStore';
import { fontSize, spacing, useTheme } from '../../theme';
import { endOfMonth, formatDateLong, startOfMonth, todayKey } from '../../utils/date';
import { formatMoney } from '../../utils/money';

/**
 * Financial Calendar screen (flow.md Section 13):
 *  - Monthly grid loaded instantaneously from local SQLite.
 *  - Shows daily indicators and compact income/expense numbers.
 *  - Selecting a date shows the summary preview and navigates to the full Day Detail screen.
 */
export default function CalendarTabScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const activeWorkspace = useActiveWorkspace();
  const wsId = activeWorkspace?.id ?? '';

  const [monthAnchor, setMonthAnchor] = useState<string>(todayKey());
  const [selectedDate, setSelectedDate] = useState<string>(todayKey());

  const from = startOfMonth(monthAnchor);
  const to = endOfMonth(monthAnchor);

  const { data } = useLiveQuery(
    async () => {
      if (!wsId) return { transactions: [], categories: [] };
      const [transactions, categories] = await Promise.all([
        listTransactionsInRange(wsId, from, to),
        listEntities(wsId, 'categories', 'ASC'),
      ]);
      return { transactions, categories };
    },
    [wsId, from, to],
    { transactions: [], categories: [] },
    ['transactions', 'categories'],
  );

  const daySummaries = useMemo(() => {
    const groups = groupByDay(data.transactions);
    return new Map(groups.map((g) => [g.date, g]));
  }, [data.transactions]);

  const categoriesById = useMemo(
    () => new Map(data.categories.map((c) => [c.id, c])),
    [data.categories],
  );

  const selectedDayTx = useMemo(
    () => data.transactions.filter((t) => t.transactionDate === selectedDate),
    [data.transactions, selectedDate],
  );
  const selectedSummary = useMemo(() => summarize(selectedDayTx), [selectedDayTx]);

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safe, { backgroundColor: colors.background }]}
    >
      <WorkspaceHeader title="Kalender Keuangan" />
      <ScrollView contentContainerStyle={styles.container}>
        <Card>
          <MonthCalendar
            monthAnchor={monthAnchor}
            selectedDate={selectedDate}
            daySummaries={daySummaries}
            onChangeMonth={setMonthAnchor}
            onSelectDate={(dateKey) => {
              setSelectedDate(dateKey);
              router.push(`/day/${dateKey}`);
            }}
          />
        </Card>

        <Card>
          <View style={styles.dayHeader}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.dateTitle, { color: colors.text }]}>
                {formatDateLong(selectedDate)}
              </Text>
              <Text style={[styles.subText, { color: colors.textMuted }]}>
                Pemasukan: {formatMoney(selectedSummary.income)} • Pengeluaran:{' '}
                {formatMoney(selectedSummary.expense)} • Bersih: {formatMoney(selectedSummary.net)}
              </Text>
            </View>
          </View>

          {selectedDayTx.map((tx) => (
            <TransactionRow
              key={tx.id}
              transaction={tx}
              category={tx.categoryId ? categoriesById.get(tx.categoryId) : null}
              onPress={() => router.push(`/transaction/${tx.id}`)}
            />
          ))}

          <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
            <AppButton
              title="Buka Detail Tanggal"
              variant="secondary"
              icon="open-outline"
              onPress={() => router.push(`/day/${selectedDate}`)}
              style={{ flex: 1 }}
            />
            <AppButton
              title="Tambah Transaksi"
              icon="add-circle"
              onPress={() => router.push({ pathname: '/day/[date]', params: { date: selectedDate, add: '1' } })}
              style={{ flex: 1 }}
            />
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { padding: spacing.lg },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  dateTitle: { fontSize: fontSize.md, fontWeight: '700' },
  subText: { fontSize: fontSize.xs, marginTop: 2 },
});

