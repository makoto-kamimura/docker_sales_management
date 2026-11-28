/**
 * 画面の共通の部品。色は constants/Colors の palette から取り、画面ごとに直書きしない。
 *
 * iOS 26 (Liquid Glass) のスタックのヘッダーは透けていて、中身がヘッダーの下から描かれる。
 * 画面の根元を Screen (ScrollView + contentInsetAdjustmentBehavior="automatic") にして、
 * ヘッダーと重なる分だけ iOS に余白を足させる (重ならないときは何も足さない)。
 */
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type ViewStyle } from 'react-native';
import { router, type Href } from 'expo-router';

import { palette } from '@/constants/Colors';

/** 本文の最大幅。タブレットや横向きで行が長くなりすぎないようにする */
const MAX_WIDTH = 640;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24 } as const;
export const radius = { sm: 8, md: 12, lg: 14, pill: 999 } as const;

/** スクロールする画面の根元。キーボードが出たら入力欄が隠れないよう、下に余白を足す */
export function Screen({ children, contentStyle, ...rest }: ComponentProps<typeof ScrollView> & { contentStyle?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.screenContent, contentStyle]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
      automaticallyAdjustKeyboardInsets
      {...rest}
    >
      {children}
    </ScrollView>
  );
}

/** FlatList などに渡す、Screen と同じ設定 */
export const listProps = {
  style: { flex: 1, backgroundColor: palette.background },
  contentInsetAdjustmentBehavior: 'automatic',
  keyboardShouldPersistTaps: 'handled',
  automaticallyAdjustKeyboardInsets: true,
} as const;

/** 読み込み中・ログインが必要などの、中央に置く案内 */
export function Centered({ children, loading }: { children?: ReactNode; loading?: boolean }) {
  return (
    <View style={styles.centered}>
      {loading ? <ActivityIndicator color={palette.accent} /> : null}
      {children}
    </View>
  );
}

/** ログインが必要な画面の案内 */
export function LoginRequired({ message = 'ログインが必要です。' }: { message?: string }) {
  return (
    <Centered>
      <Text style={[styles.muted, { textAlign: 'center' }]}>{message}</Text>
      <View style={{ width: '100%', maxWidth: 320, gap: space.sm, marginTop: space.lg }}>
        <ButtonLink href="/login" title="ログイン" />
        <ButtonLink href="/register" title="会員登録" variant="secondary" />
      </View>
    </Centered>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function SectionTitle({ children, first }: { children: ReactNode; first?: boolean }) {
  return <Text style={[styles.section, first && { marginTop: 0 }]}>{children}</Text>;
}

export function Card({ children, style, tone = 'plain' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'plain' | 'accent' | 'subtle' }) {
  return <View style={[styles.card, tone === 'accent' && styles.cardAccent, tone === 'subtle' && styles.cardSubtle, style]}>{children}</View>;
}

type FieldProps = ComponentProps<typeof TextInput> & { label: string; hint?: string };

/** ラベル付きの入力欄 */
export function Field({ label, hint, style, multiline, ...rest }: FieldProps) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        placeholderTextColor={palette.placeholder}
        multiline={multiline}
        style={[styles.input, multiline && styles.textarea, style]}
        {...rest}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

/** 入力欄の見た目だけ (ラベルなし。検索窓・数量など) */
export const inputStyle = {
  borderWidth: 1,
  borderColor: palette.line,
  borderRadius: radius.sm,
  paddingHorizontal: space.md,
  paddingVertical: Platform.OS === 'ios' ? 12 : 8,
  fontSize: 16,
  color: palette.text,
  backgroundColor: palette.surface,
} as const;

type Variant = 'primary' | 'secondary' | 'danger';

type ButtonProps = {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  disabled?: boolean;
  busy?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
};

export function Button({ title, onPress, variant = 'primary', disabled, busy, size = 'md', style }: ButtonProps) {
  const off = disabled || busy;
  return (
    <Pressable
      onPress={onPress}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        buttonBox[variant],
        pressed && { opacity: 0.8 },
        off && { opacity: 0.5 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={variant === 'primary' ? palette.onAccent : palette.accent} /> : null}
      <Text style={[styles.buttonText, size === 'sm' && styles.buttonTextSm, { color: buttonText[variant] }]}>{title}</Text>
    </Pressable>
  );
}

/**
 * 押すと画面を移る Pressable。
 * expo-router の <Link asChild> は子の style をオブジェクトとして混ぜるので、関数や配列の style が消える
 * (ボタンの地の色が付かず、白い文字が見えなくなる)。画面を移る押し場所はこれを使う
 */
export function PressableLink({ href, ...rest }: Omit<ComponentProps<typeof Pressable>, 'onPress'> & { href: Href }) {
  return <Pressable accessibilityRole="link" onPress={() => router.push(href)} {...rest} />;
}

/** 画面を移るボタン */
export function ButtonLink({ href, ...props }: Omit<ButtonProps, 'onPress' | 'busy'> & { href: Href }) {
  return (
    <PressableLink
      href={href}
      style={({ pressed }) => [styles.button, props.size === 'sm' && styles.buttonSm, buttonBox[props.variant ?? 'primary'], pressed && { opacity: 0.8 }, props.style]}
    >
      <Text style={[styles.buttonText, props.size === 'sm' && styles.buttonTextSm, { color: buttonText[props.variant ?? 'primary'] }]}>{props.title}</Text>
    </PressableLink>
  );
}

/** 文の中のリンク (差し色) */
export function TextLink({ href, onPress, children, center }: { href?: Href; onPress?: () => void; children: ReactNode; center?: boolean }) {
  const text = <Text style={[styles.link, center && { textAlign: 'center' }]}>{children}</Text>;
  if (href) {
    return <PressableLink href={href} hitSlop={8} style={styles.linkBox}>{text}</PressableLink>;
  }
  return <Pressable onPress={onPress} accessibilityRole="link" hitSlop={8} style={styles.linkBox}>{text}</Pressable>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <View style={styles.error} accessibilityRole="alert">
      <Text style={styles.errorText}>{children}</Text>
    </View>
  );
}

/** 選択肢 (メニュー・注文・金額など) */
export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: active }} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: palette.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

/** 選べるカード (住所・支払い方法) */
export function Option({ title, note, active, onPress }: { title: string; note?: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: active }} style={[styles.option, active && styles.optionActive]}>
      <View style={[styles.radio, active && styles.radioActive]}>{active ? <View style={styles.radioDot} /> : null}</View>
      <View style={{ flex: 1 }}>
        <Text style={styles.optionTitle}>{title}</Text>
        {note ? <Text style={styles.optionNote}>{note}</Text> : null}
      </View>
    </Pressable>
  );
}

/** 見出しと値を左右に並べる行 (金額の明細など) */
export function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[styles.rowLabel, strong && styles.strong]}>{label}</Text>
      <Text style={[styles.rowValue, strong && styles.strong]}>{value}</Text>
    </View>
  );
}

export const text = StyleSheet.create({
  body: { fontSize: 15, lineHeight: 22, color: palette.text },
  small: { fontSize: 13, lineHeight: 19, color: palette.textSub },
  muted: { fontSize: 12, lineHeight: 17, color: palette.muted },
  strong: { fontWeight: '700', color: palette.text },
});

const buttonBox: Record<Variant, ViewStyle> = {
  primary: { backgroundColor: palette.accent, borderColor: palette.accent },
  secondary: { backgroundColor: palette.surface, borderColor: palette.line },
  danger: { backgroundColor: palette.surface, borderColor: palette.danger },
};
const buttonText: Record<Variant, string> = {
  primary: palette.onAccent,
  secondary: palette.text,
  danger: palette.danger,
};

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  screenContent: { padding: space.lg, paddingBottom: space.xl * 2, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' },
  centered: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl, gap: space.sm, backgroundColor: palette.background },
  muted: { fontSize: 14, color: palette.muted },
  title: { fontSize: 22, fontWeight: '700', color: palette.text, letterSpacing: 0.3 },
  section: { marginTop: space.xl, marginBottom: space.sm, fontSize: 13, fontWeight: '700', color: palette.muted, letterSpacing: 0.5 },
  card: { padding: space.lg, borderRadius: radius.lg, backgroundColor: palette.surface, borderWidth: 1, borderColor: palette.line },
  cardAccent: { borderColor: palette.accentLine, backgroundColor: palette.surface },
  cardSubtle: { borderColor: palette.subtle, backgroundColor: palette.subtle },
  field: { marginTop: space.lg },
  label: { fontSize: 13, fontWeight: '600', color: palette.textSub, marginBottom: 6 },
  hint: { fontSize: 12, color: palette.muted, marginTop: 4 },
  input: { ...inputStyle },
  textarea: { minHeight: 120, textAlignVertical: 'top', paddingTop: 12 },
  button: {
    minHeight: 48, paddingHorizontal: space.lg, borderRadius: radius.md, borderWidth: 1,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm,
  },
  buttonSm: { minHeight: 36, paddingHorizontal: space.md, borderRadius: radius.sm },
  buttonText: { fontSize: 16, fontWeight: '700' },
  buttonTextSm: { fontSize: 13, fontWeight: '600' },
  link: { color: palette.accent, fontSize: 14, fontWeight: '600' },
  linkBox: { paddingVertical: 6 },
  error: { marginTop: space.md, padding: space.md, borderRadius: radius.sm, backgroundColor: palette.dangerSoft },
  errorText: { color: palette.danger, fontSize: 13, lineHeight: 19 },
  chip: { borderWidth: 1, borderColor: palette.line, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, backgroundColor: palette.surface },
  chipActive: { backgroundColor: palette.accent, borderColor: palette.accent },
  chipText: { fontSize: 13, color: palette.text },
  option: {
    flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, marginTop: space.sm,
    borderRadius: radius.md, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.surface,
  },
  optionActive: { borderColor: palette.accent, backgroundColor: palette.accentSoft },
  optionTitle: { fontSize: 15, fontWeight: '600', color: palette.text },
  optionNote: { fontSize: 12, lineHeight: 17, color: palette.muted, marginTop: 2 },
  radio: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, borderColor: palette.line, alignItems: 'center', justifyContent: 'center' },
  radioActive: { borderColor: palette.accent },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent },
  row: { flexDirection: 'row', alignItems: 'baseline', paddingVertical: 4, gap: space.md },
  rowLabel: { flex: 1, fontSize: 14, color: palette.textSub },
  rowValue: { fontSize: 14, color: palette.text },
  strong: { fontWeight: '700', fontSize: 16, color: palette.text },
});
