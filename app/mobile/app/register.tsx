import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';

import { Button, Card, ErrorText, Field, Screen, space, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { routeAfterLogin } from '@/lib/concierge';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  async function submit() {
    if (busy) return;
    setErr(null); setBusy(true);
    try {
      await register(email, password, name);
      await routeAfterLogin();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={styles.lead}>注文の確認・ダウンロード・問い合わせに使うアカウントを作ります。</Text>
      <Card>
        <Field
          label="お名前"
          value={name}
          onChangeText={setName}
          textContentType="name"
          autoComplete="name"
          returnKeyType="next"
          onSubmitEditing={() => emailRef.current?.focus()}
          submitBehavior="submit"
          placeholder="山田 花子"
        />
        <Field
          ref={emailRef}
          label="メールアドレス"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="emailAddress"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
          placeholder="you@example.com"
        />
        <Field
          ref={passwordRef}
          label="パスワード"
          hint="8文字以上"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="newPassword"
          autoComplete="new-password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <ErrorText>{err}</ErrorText>
        <Button title="登録する" onPress={submit} busy={busy} disabled={!name || !email || !password} style={{ marginTop: space.xl }} />
      </Card>
      <View style={styles.footer}>
        <Text style={styles.hint}>アカウントをお持ちの方は</Text>
        <TextLink href="/login">ログイン →</TextLink>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  lead: { fontSize: 14, lineHeight: 20, color: palette.textSub, marginBottom: space.md },
  hint: { fontSize: 12, color: palette.muted },
  footer: { marginTop: space.xl, alignItems: 'center' },
});
