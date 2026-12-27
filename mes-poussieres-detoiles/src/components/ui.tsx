import { Ionicons, type IoniconsIconName } from '@react-native-vector-icons/ionicons';
import type { ReactNode } from 'react';
import {
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/i18n';
import { colors, fonts, maxWidth, radius, space } from '@/theme';

export type IconName = IoniconsIconName;
export const Icon = ({ name, size = 22, color = colors.deep }: { name: IconName; size?: number; color?: string }) => (
  <Ionicons name={name} size={size} color={color} aria-hidden />
);

const textStyles = StyleSheet.create({
  title: { fontFamily: fonts.title, fontSize: 28, lineHeight: 36, color: colors.deep },
  heading: { fontFamily: fonts.title, fontSize: 20, lineHeight: 28, color: colors.deep },
  body: { fontFamily: fonts.regular, fontSize: 17, lineHeight: 25, color: colors.night },
  strong: { fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, color: colors.night },
  small: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.soft },
  label: { fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.deep },
});

export function T({ kind = 'body', color, style, ...props }: TextProps & { kind?: keyof typeof textStyles; color?: string }) {
  const heading = kind === 'title' || kind === 'heading';
  return <Text accessibilityRole={heading ? 'header' : undefined} {...props} style={[textStyles[kind], color ? { color } : null, style]} />;
}

/** Page défilante, centrée sur grand écran. `top` ajoute la marge sous l'encoche quand il n'y a pas d'en-tête. */
export function Screen({ children, top = false, gap = space.m }: { children: ReactNode; top?: boolean; gap?: number }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={top ? 0 : 90}>
      <ScrollView
        style={styles.flex}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.screen, { gap, paddingTop: space.m + (top ? insets.top : 0), paddingBottom: space.xl + insets.bottom }]}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'plain';
export function Button({ title, onPress, kind = 'primary', icon, busy = false, disabled = false, style }: {
  title: string; onPress: () => void; kind?: ButtonKind; icon?: IconName; busy?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>;
}) {
  const color = kind === 'primary' ? colors.white : kind === 'danger' ? colors.alert : colors.deep;
  const off = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy }}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary' && styles.primary, kind === 'secondary' && styles.secondary, kind === 'danger' && styles.danger, kind === 'plain' && styles.plain,
        (pressed || off) && styles.dim, style,
      ]}
    >
      {busy ? <ActivityIndicator color={color} /> : icon ? <Icon name={icon} size={20} color={color} /> : null}
      <Text style={[styles.buttonText, { color }]}>{title}</Text>
    </Pressable>
  );
}

export function Field({ label, help, error, style, ...props }: TextInputProps & { label: string; help?: string; error?: string | null }) {
  return (
    <View style={styles.field}>
      <T kind="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        placeholderTextColor={colors.soft}
        {...props}
        style={[styles.input, props.multiline && styles.multiline, error ? { borderColor: colors.alert } : null, style]}
      />
      {error ? <T kind="small" color={colors.alert} accessibilityLiveRegion="polite">{error}</T> : help ? <T kind="small">{help}</T> : null}
    </View>
  );
}

export type Option<V> = { value: V; label: string };
export function Chips<V extends string | number>({ label, options, value, onChange }: {
  label?: string; options: Option<V>[]; value: V | V[] | null; onChange: (value: V) => void;
}) {
  const many = Array.isArray(value);
  return (
    <View style={styles.field}>
      {label ? <T kind="label">{label}</T> : null}
      <View style={styles.wrap} accessibilityRole={many ? undefined : 'radiogroup'} accessibilityLabel={label}>
        {options.map((o) => {
          const on = many ? value.includes(o.value) : value === o.value;
          return (
            <Pressable
              key={o.value}
              accessibilityRole={many ? 'checkbox' : 'radio'}
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o.value)}
              style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.dim]}
            >
              <Text style={[styles.chipText, on && { color: colors.white }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Toggle({ label, help, value, onChange, disabled }: {
  label: string; help?: string; value: boolean; onChange: (value: boolean) => void; disabled?: boolean;
}) {
  return (
    <View style={styles.toggle}>
      <View style={styles.flex}>
        <T kind="strong">{label}</T>
        {help ? <T kind="small">{help}</T> : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityHint={help}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        trackColor={{ true: colors.forest, false: colors.line }}
        thumbColor={colors.white}
        {...(Platform.OS === 'web' ? { activeThumbColor: colors.white } : {})}
      />
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

/** Ligne à toucher, avec un titre, un détail et une flèche. */
export function Row({ title, detail, icon, badge, onPress, trailing = 'chevron-forward' }: {
  title: string; detail?: string; icon?: IconName; badge?: string; onPress: () => void; trailing?: IconName;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.dim]}>
      {icon ? <Icon name={icon} color={colors.forest} /> : null}
      <View style={styles.flex}>
        <T kind="strong">{title}</T>
        {detail ? <T kind="small">{detail}</T> : null}
      </View>
      {badge ? <Badge text={badge} tone="alert" /> : null}
      <Icon name={trailing} size={18} color={colors.soft} />
    </Pressable>
  );
}

export function List({ children }: { children: ReactNode }) {
  return <View style={styles.list}>{children}</View>;
}

export function Badge({ text, tone = 'calm' }: { text: string; tone?: 'calm' | 'alert' }) {
  return (
    <View style={[styles.badge, { backgroundColor: tone === 'alert' ? colors.peach : colors.yellow }]}>
      <Text style={styles.badgeText}>{text}</Text>
    </View>
  );
}

export function Notice({ text, tone = 'info' }: { text: string; tone?: 'info' | 'error' }) {
  return (
    <View style={[styles.notice, tone === 'error' && { backgroundColor: colors.alertSoft }]} accessibilityLiveRegion="polite" role={tone === 'error' ? 'alert' : undefined}>
      <Icon name={tone === 'error' ? 'alert-circle-outline' : 'information-circle-outline'} size={20} color={tone === 'error' ? colors.alert : colors.deep} />
      <T kind="small" color={colors.night} style={styles.flex}>{text}</T>
    </View>
  );
}

/** Attente, ou erreur avec un bouton pour réessayer. */
export function Pending({ error, onRetry }: { error: string | null; onRetry: () => void }) {
  const { s } = useI18n();
  if (!error) return <ActivityIndicator accessibilityLabel={s.common.loading} color={colors.forest} style={{ padding: space.l }} />;
  return (
    <View style={{ gap: space.s }}>
      <Notice tone="error" text={error} />
      <Button kind="secondary" title={s.common.retry} onPress={onRetry} />
    </View>
  );
}

/** Demande confirmation. `Alert` n'a pas de boutons sur le web. */
export function confirm(message: string, action: string, cancel: string): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(message));
  return new Promise((resolve) => {
    Alert.alert(action, message, [
      { text: cancel, style: 'cancel', onPress: () => resolve(false) },
      { text: action, style: 'destructive', onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screen: { paddingHorizontal: space.m, width: '100%', maxWidth, alignSelf: 'center' },
  button: { minHeight: 50, borderRadius: radius, paddingHorizontal: space.m, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s },
  buttonText: { fontFamily: fonts.medium, fontSize: 17, textAlign: 'center', flexShrink: 1 },
  primary: { backgroundColor: colors.deep },
  secondary: { borderWidth: 1.5, borderColor: colors.deep, backgroundColor: colors.white },
  danger: { borderWidth: 1.5, borderColor: colors.alert, backgroundColor: colors.white },
  plain: { minHeight: 44, paddingVertical: space.s },
  dim: { opacity: 0.6 },
  field: { gap: 6 },
  input: {
    minHeight: 50, borderWidth: 1, borderColor: colors.soft, borderRadius: radius, backgroundColor: colors.white,
    paddingHorizontal: 14, paddingVertical: 12, fontFamily: fonts.regular, fontSize: 17, color: colors.night,
  },
  multiline: { minHeight: 100, textAlignVertical: 'top' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.s },
  chip: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: colors.soft, backgroundColor: colors.white },
  chipOn: { backgroundColor: colors.deep, borderColor: colors.deep },
  chipText: { fontFamily: fonts.medium, fontSize: 15, color: colors.deep },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 48 },
  card: { backgroundColor: colors.white, borderRadius: radius, borderWidth: 1, borderColor: colors.line, padding: space.m, gap: 12 },
  list: { backgroundColor: colors.white, borderRadius: radius, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingHorizontal: space.m, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line, marginBottom: -1 },
  badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  badgeText: { fontFamily: fonts.medium, fontSize: 13, color: colors.night },
  notice: { flexDirection: 'row', gap: 10, backgroundColor: '#F1EFD9', borderRadius: radius, padding: 12 },
});
