import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewProps,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppStore } from '../../stores/appStore';
import { fontSize, radius, spacing, useTheme } from '../../theme';
import {
  addDays,
  addMonths,
  formatDateLong,
  formatMonthYear,
  isValidDateKey,
  startOfMonth,
  startOfWeek,
  todayKey,
  WEEKDAY_SHORT,
} from '../../utils/date';
import { formatMoneyInput, parseMoneyInput } from '../../utils/money';

/**
 * Core reusable UI primitives (flow.md Section 20 & 21):
 * Every button has a real action + loading state, every input displays validation errors,
 * and modals/dialogs/toasts follow a consistent design language.
 */

export function AppButton(props: {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  icon?: keyof typeof Ionicons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
}): React.JSX.Element {
  const { colors } = useTheme();
  const variant = props.variant ?? 'primary';
  const disabled = Boolean(props.disabled || props.loading);

  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : variant === 'secondary'
          ? colors.surfaceAlt
          : 'transparent';
  const fg =
    variant === 'primary' || variant === 'danger'
      ? '#FFFFFF'
      : variant === 'secondary'
        ? colors.text
        : colors.primary;

  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={props.onPress}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? colors.border : 'transparent',
          borderWidth: variant === 'secondary' ? 1 : 0,
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
        props.style,
      ]}
    >
      {props.loading ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {props.icon ? <Ionicons name={props.icon} size={18} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{props.title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Card(props: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  const boxStyle = [
    styles.card,
    { backgroundColor: colors.surface, borderColor: colors.border },
    props.style,
  ];
  if (props.onPress) {
    return (
      <Pressable onPress={props.onPress} style={({ pressed }) => [...boxStyle, pressed && { opacity: 0.9 }]}>
        {props.children}
      </Pressable>
    );
  }
  return <View style={boxStyle}>{props.children}</View>;
}

export function TextField(
  props: TextInputProps & {
    label: string;
    error?: string | null;
    helperText?: string;
  },
): React.JSX.Element {
  const { colors } = useTheme();
  const { label, error, helperText, style, secureTextEntry, ...rest } = props;
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);
  const isPasswordField = Boolean(secureTextEntry);

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { color: colors.text }]}>{label}</Text>
      <View style={styles.inputContainer}>
        <TextInput
          placeholderTextColor={colors.textMuted}
          secureTextEntry={isPasswordField ? !isPasswordVisible : false}
          style={[
            styles.input,
            {
              backgroundColor: colors.surface,
              borderColor: error ? colors.danger : colors.border,
              color: colors.text,
            },
            isPasswordField && styles.passwordInput,
            style,
          ]}
          {...rest}
        />
        {isPasswordField ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPasswordVisible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            onPress={() => setIsPasswordVisible((v) => !v)}
            hitSlop={10}
            style={styles.eyeButton}
          >
            <Ionicons
              name={isPasswordVisible ? 'eye-outline' : 'eye-off-outline'}
              size={20}
              color={colors.textMuted}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>
      ) : helperText ? (
        <Text style={[styles.helperText, { color: colors.textMuted }]}>{helperText}</Text>
      ) : null}
    </View>
  );
}

/**
 * Hook that tracks software keyboard height so forms and modals can dynamically
 * pad their scroll content and never get covered by the keyboard.
 */
function useKeyboardHeight(): number {
  const [kbHeight, setKbHeight] = useState(0);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      setKbHeight(e.endCoordinates?.height ?? 280);
    });
    const hideSub = Keyboard.addListener(hideEvent, () => {
      setKbHeight(0);
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return kbHeight;
}

/**
 * Responsive keyboard-aware ScrollView for all form screens.
 * Ensures inputs are never hidden behind the keyboard and remain scrollable.
 */
export function KeyboardAwareFormScroll(
  props: ScrollViewProps & { children: React.ReactNode },
): React.JSX.Element {
  const { children, contentContainerStyle, style, ...rest } = props;
  const kbHeight = useKeyboardHeight();

  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 64 : 0}
    >
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          contentContainerStyle,
          kbHeight > 0 && {
            paddingBottom:
              Platform.OS === 'ios' ? spacing.xxl : kbHeight + spacing.xxl,
          },
        ]}
        {...rest}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function MoneyField(props: {
  label: string;
  value: number;
  onChangeValue: (amount: number) => void;
  error?: string | null;
  placeholder?: string;
}): React.JSX.Element {
  const { colors } = useTheme();
  const formatted = props.value > 0 ? formatMoneyInput(String(props.value)) : '';

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { color: colors.text }]}>{props.label}</Text>
      <View
        style={[
          styles.moneyRow,
          {
            backgroundColor: colors.surface,
            borderColor: props.error ? colors.danger : colors.border,
          },
        ]}
      >
        <Text style={[styles.currencyPrefix, { color: colors.textMuted }]}>Rp</Text>
        <TextInput
          keyboardType="number-pad"
          returnKeyType="done"
          value={formatted}
          onChangeText={(txt) => props.onChangeValue(parseMoneyInput(txt) ?? 0)}
          placeholder={props.placeholder ?? '0'}
          placeholderTextColor={colors.textMuted}
          style={[styles.moneyInput, { color: colors.text }]}
        />
      </View>
      {props.error ? <Text style={[styles.errorText, { color: colors.danger }]}>{props.error}</Text> : null}
    </View>
  );
}

/**
 * Interactive Calendar Date Picker field that replaces manual "YYYY-MM-DD" text inputs.
 */
export function DatePickerField(props: {
  label: string;
  value: string;
  onChangeDate: (dateKey: string) => void;
  error?: string | null;
  placeholder?: string;
  allowClear?: boolean;
}): React.JSX.Element {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const validValue = isValidDateKey(props.value) ? props.value : '';
  const [cursorMonth, setCursorMonth] = useState<string>(validValue || todayKey());

  const openPicker = (): void => {
    Keyboard.dismiss();
    setCursorMonth(isValidDateKey(props.value) ? props.value : todayKey());
    setOpen(true);
  };

  const monthPrefix = cursorMonth.slice(0, 7);
  const firstCell = startOfWeek(startOfMonth(cursorMonth));
  const cells = Array.from({ length: 42 }, (_, idx) => addDays(firstCell, idx));
  const today = todayKey();

  return (
    <View style={styles.fieldWrap}>
      <Text style={[styles.label, { color: colors.text }]}>{props.label}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={openPicker}
        style={({ pressed }) => [
          styles.dateFieldBtn,
          {
            backgroundColor: colors.surface,
            borderColor: props.error ? colors.danger : colors.border,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <Ionicons name="calendar-outline" size={18} color={colors.primary} />
        <View style={{ flex: 1 }}>
          {validValue ? (
            <>
              <Text style={[styles.dateFieldMain, { color: colors.text }]}>
                {formatDateLong(validValue)}
              </Text>
              <Text style={[styles.dateFieldSub, { color: colors.textMuted }]}>{validValue}</Text>
            </>
          ) : (
            <Text style={[styles.dateFieldPlaceholder, { color: colors.textMuted }]}>
              {props.placeholder ?? 'Pilih tanggal...'}
            </Text>
          )}
        </View>
        <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
      </Pressable>
      {props.error ? (
        <Text style={[styles.errorText, { color: colors.danger }]}>{props.error}</Text>
      ) : null}

      <BottomSheetModal visible={open} title={props.label} onClose={() => setOpen(false)}>
        <View style={styles.calHeaderRow}>
          <Pressable
            onPress={() => setCursorMonth((m) => addMonths(m, -1))}
            style={[styles.calNavBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Ionicons name="chevron-back" size={18} color={colors.text} />
          </Pressable>
          <Text style={[styles.calMonthLabel, { color: colors.text }]}>
            {formatMonthYear(cursorMonth)}
          </Text>
          <Pressable
            onPress={() => setCursorMonth((m) => addMonths(m, 1))}
            style={[styles.calNavBtn, { backgroundColor: colors.surfaceAlt }]}
          >
            <Ionicons name="chevron-forward" size={18} color={colors.text} />
          </Pressable>
        </View>

        <View style={styles.calWeekRow}>
          {WEEKDAY_SHORT.map((d) => (
            <Text key={d} style={[styles.calWeekLabel, { color: colors.textMuted }]}>
              {d}
            </Text>
          ))}
        </View>

        <View style={styles.calGrid}>
          {cells.map((dateKey) => {
            const inMonth = dateKey.startsWith(monthPrefix);
            const isSelected = dateKey === validValue;
            const isToday = dateKey === today;
            const dayNum = Number.parseInt(dateKey.slice(8, 10), 10);

            return (
              <Pressable
                key={dateKey}
                onPress={() => {
                  props.onChangeDate(dateKey);
                  setOpen(false);
                }}
                style={[
                  styles.calCell,
                  isSelected && { backgroundColor: colors.primary },
                  !isSelected && isToday && { borderWidth: 1, borderColor: colors.primary },
                ]}
              >
                <Text
                  style={[
                    styles.calDayNum,
                    {
                      color: isSelected
                        ? '#FFFFFF'
                        : inMonth
                          ? colors.text
                          : colors.textMuted,
                      opacity: inMonth || isSelected ? 1 : 0.4,
                    },
                  ]}
                >
                  {dayNum}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.calFooterActions}>
          <AppButton
            title="Pilih Hari Ini"
            variant="secondary"
            icon="today-outline"
            onPress={() => {
              const t = todayKey();
              props.onChangeDate(t);
              setOpen(false);
            }}
            style={{ flex: 1 }}
          />
          {props.allowClear && validValue ? (
            <AppButton
              title="Kosongkan"
              variant="ghost"
              icon="close-circle-outline"
              onPress={() => {
                props.onChangeDate('');
                setOpen(false);
              }}
            />
          ) : null}
        </View>
      </BottomSheetModal>
    </View>
  );
}

export function ProgressBar(props: { percent: number; color?: string }): React.JSX.Element {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(100, props.percent));
  return (
    <View style={[styles.progressTrack, { backgroundColor: colors.surfaceAlt }]}>
      <View
        style={[
          styles.progressFill,
          { width: `${clamped}%`, backgroundColor: props.color ?? colors.primary },
        ]}
      />
    </View>
  );
}

export function EmptyState(props: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  actionTitle?: string;
  onAction?: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <View style={styles.emptyWrap}>
      <View style={[styles.emptyIconCircle, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={props.icon} size={28} color={colors.primary} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.text }]}>{props.title}</Text>
      <Text style={[styles.emptyDesc, { color: colors.textMuted }]}>{props.description}</Text>
      {props.actionTitle && props.onAction ? (
        <AppButton
          title={props.actionTitle}
          onPress={props.onAction}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
    </View>
  );
}

export function ErrorBanner(props: {
  message: string | null;
  onRetry?: () => void;
}): React.JSX.Element | null {
  const { colors } = useTheme();
  if (!props.message) return null;
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: colors.dangerSoft, borderColor: colors.danger },
      ]}
    >
      <Ionicons name="alert-circle" size={20} color={colors.danger} />
      <Text style={[styles.bannerText, { color: colors.danger }]}>{props.message}</Text>
      {props.onRetry ? (
        <Pressable onPress={props.onRetry}>
          <Text style={[styles.retryLink, { color: colors.danger }]}>Coba Lagi</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function BottomSheetModal(props: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kbHeight = useKeyboardHeight();

  return (
    <Modal visible={props.visible} animationType="slide" transparent onRequestClose={props.onClose}>
      <KeyboardAvoidingView
        style={[styles.modalBackdrop, { backgroundColor: colors.overlay }]}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={props.onClose} />
        <View
          style={[
            styles.sheetContainer,
            {
              backgroundColor: colors.surface,
              paddingBottom: spacing.lg + Math.max(insets.bottom, 12),
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <Text style={[styles.sheetTitle, { color: colors.text }]}>{props.title}</Text>
            <Pressable onPress={props.onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={
              kbHeight > 0
                ? {
                    paddingBottom:
                      Platform.OS === 'ios'
                        ? spacing.lg
                        : Math.min(kbHeight, 260) + spacing.lg,
                  }
                : undefined
            }
          >
            {props.children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function ConfirmDialog(props: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}): React.JSX.Element {
  const { colors } = useTheme();
  return (
    <Modal visible={props.visible} animationType="fade" transparent onRequestClose={props.onCancel}>
      <View style={[styles.dialogBackdrop, { backgroundColor: colors.overlay }]}>
        <View style={[styles.dialogBox, { backgroundColor: colors.surface }]}>
          <Text style={[styles.sheetTitle, { color: colors.text }]}>{props.title}</Text>
          <Text style={[styles.dialogMsg, { color: colors.textMuted }]}>{props.message}</Text>
          <View style={styles.dialogActions}>
            <AppButton
              title="Batal"
              variant="secondary"
              onPress={props.onCancel}
              style={{ flex: 1 }}
            />
            <AppButton
              title={props.confirmLabel ?? 'Ya, Lanjutkan'}
              variant={props.danger ? 'danger' : 'primary'}
              loading={props.loading}
              onPress={props.onConfirm}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function ToastHost(): React.JSX.Element | null {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useAppStore((s) => s.toast);
  const clearToast = useAppStore((s) => s.clearToast);

  React.useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(clearToast, 3600);
    return () => clearTimeout(t);
  }, [toast, clearToast]);

  if (!toast) return null;
  const bg =
    toast.type === 'error'
      ? colors.danger
      : toast.type === 'success'
        ? colors.income
        : colors.primaryDark;

  return (
    <Pressable
      onPress={clearToast}
      style={[
        styles.toast,
        { backgroundColor: bg, bottom: 72 + Math.max(insets.bottom, 16) },
      ]}
    >
      <Ionicons
        name={
          toast.type === 'error'
            ? 'alert-circle'
            : toast.type === 'success'
              ? 'checkmark-circle'
              : 'information-circle'
        }
        size={18}
        color="#FFFFFF"
      />
      <Text style={styles.toastText}>{toast.text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 46,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  buttonText: {
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  card: {
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  fieldWrap: {
    marginBottom: spacing.md,
  },
  label: {
    fontSize: fontSize.sm,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputContainer: {
    position: 'relative',
    justifyContent: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    fontSize: fontSize.md,
  },
  passwordInput: {
    paddingRight: 44,
  },
  eyeButton: {
    position: 'absolute',
    right: 12,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  moneyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
  },
  currencyPrefix: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    marginRight: spacing.sm,
  },
  moneyInput: {
    flex: 1,
    paddingVertical: 11,
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  dateFieldBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },
  dateFieldMain: {
    fontSize: fontSize.md,
    fontWeight: '600',
  },
  dateFieldSub: {
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  dateFieldPlaceholder: {
    fontSize: fontSize.md,
    paddingVertical: 2,
  },
  calHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  calNavBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  calMonthLabel: {
    fontSize: fontSize.md,
    fontWeight: '700',
  },
  calWeekRow: {
    flexDirection: 'row',
    marginBottom: spacing.xs,
  },
  calWeekLabel: {
    width: '14.28%',
    textAlign: 'center',
    fontSize: fontSize.xs,
    fontWeight: '700',
  },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: spacing.md,
  },
  calCell: {
    width: '14.28%',
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  calDayNum: {
    fontSize: fontSize.sm,
    fontWeight: '600',
  },
  calFooterActions: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
  },
  errorText: {
    fontSize: fontSize.xs,
    marginTop: 4,
  },
  helperText: {
    fontSize: fontSize.xs,
    marginTop: 4,
  },
  progressTrack: {
    height: 8,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.pill,
  },
  emptyWrap: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  emptyTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptyDesc: {
    fontSize: fontSize.sm,
    textAlign: 'center',
    marginTop: 4,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerText: {
    flex: 1,
    fontSize: fontSize.sm,
  },
  retryLink: {
    fontSize: fontSize.sm,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    maxHeight: '88%',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: spacing.lg,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  sheetTitle: {
    fontSize: fontSize.lg,
    fontWeight: '700',
  },
  dialogBackdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
  },
  dialogBox: {
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  dialogMsg: {
    fontSize: fontSize.sm,
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    lineHeight: 20,
  },
  dialogActions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  toast: {
    position: 'absolute',
    bottom: 92,
    left: spacing.lg,
    right: spacing.lg,
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    elevation: 6,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  toastText: {
    color: '#FFFFFF',
    fontSize: fontSize.sm,
    fontWeight: '600',
    flex: 1,
  },
});

