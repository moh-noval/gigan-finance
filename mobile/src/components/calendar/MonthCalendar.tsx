import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DaySummary } from '../../services/finance/aggregations';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import {
  addMonths,
  endOfMonth,
  formatMonthYear,
  fromDateKey,
  startOfMonth,
  todayKey,
  WEEKDAY_SHORT,
} from '../../utils/date';
import { formatMoneyShort } from '../../utils/money';

/**
 * Monthly financial calendar grid (flow.md Section 13).
 * Shows transaction indicators and compact daily income/expense totals inside each date cell.
 */
export function MonthCalendar(props: {
  monthAnchor: string;
  selectedDate: string;
  daySummaries: ReadonlyMap<string, DaySummary>;
  onChangeMonth: (nextAnchor: string) => void;
  onSelectDate: (dateKey: string) => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const firstKey = startOfMonth(props.monthAnchor);
  const lastKey = endOfMonth(props.monthAnchor);
  const firstDate = fromDateKey(firstKey);
  const daysInMonth = fromDateKey(lastKey).getDate();
  const leadingBlanks = (firstDate.getDay() + 6) % 7; // Monday = 0
  const yearMonth = firstKey.slice(0, 7);
  const today = todayKey();

  const cells: (string | null)[] = [];
  for (let i = 0; i < leadingBlanks; i += 1) cells.push(null);
  for (let d = 1; d <= daysInMonth; d += 1) {
    cells.push(`${yearMonth}-${d < 10 ? `0${d}` : d}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <View>
      <View style={styles.header}>
        <Pressable
          onPress={() => props.onChangeMonth(addMonths(firstKey, -1))}
          style={[styles.navBtn, { backgroundColor: colors.surfaceAlt }]}
        >
          <Ionicons name="chevron-back" size={18} color={colors.text} />
        </Pressable>
        <Text style={[styles.monthTitle, { color: colors.text }]}>
          {formatMonthYear(firstKey)}
        </Text>
        <Pressable
          onPress={() => props.onChangeMonth(addMonths(firstKey, 1))}
          style={[styles.navBtn, { backgroundColor: colors.surfaceAlt }]}
        >
          <Ionicons name="chevron-forward" size={18} color={colors.text} />
        </Pressable>
      </View>

      <View style={styles.weekRow}>
        {WEEKDAY_SHORT.map((w) => (
          <Text key={w} style={[styles.weekLabel, { color: colors.textMuted }]}>
            {w}
          </Text>
        ))}
      </View>

      <View style={styles.grid}>
        {cells.map((dateKey, idx) => {
          if (!dateKey) {
            return <View key={`blank_${idx}`} style={styles.cell} />;
          }
          const dayNum = Number.parseInt(dateKey.slice(8, 10), 10);
          const summary = props.daySummaries.get(dateKey);
          const isSelected = dateKey === props.selectedDate;
          const isToday = dateKey === today;

          return (
            <Pressable
              key={dateKey}
              onPress={() => props.onSelectDate(dateKey)}
              style={[
                styles.cell,
                {
                  backgroundColor: isSelected
                    ? colors.primarySoft
                    : isToday
                      ? colors.surfaceAlt
                      : 'transparent',
                  borderColor: isSelected ? colors.primary : colors.border,
                },
              ]}
            >
              <View style={styles.dayTop}>
                <Text
                  style={[
                    styles.dayNumber,
                    { color: isSelected ? colors.primary : colors.text },
                  ]}
                >
                  {dayNum}
                </Text>
                {summary && summary.count > 0 ? (
                  <View style={[styles.txDot, { backgroundColor: colors.primary }]} />
                ) : null}
              </View>

              {summary?.income ? (
                <Text numberOfLines={1} style={[styles.microAmount, { color: colors.income }]}>
                  +{formatMoneyShort(summary.income)}
                </Text>
              ) : null}
              {summary?.expense ? (
                <Text numberOfLines={1} style={[styles.microAmount, { color: colors.expense }]}>
                  -{formatMoneyShort(summary.expense)}
                </Text>
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekLabel: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: fontSize.xs,
    fontWeight: '600',
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  cell: {
    width: '14.285%',
    minHeight: 58,
    borderWidth: 0.5,
    borderRadius: 6,
    padding: 4,
  },
  dayTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayNumber: {
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  txDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  microAmount: {
    fontSize: 9,
    fontWeight: '700',
    marginTop: 1,
  },
});

