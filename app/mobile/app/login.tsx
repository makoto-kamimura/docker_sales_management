import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, type TextInputInstance } from 'react-native';

import { Button, Card, ErrorText, Field, Screen, space, TextLink } from '@/components/ui';
import { palette } from '@/constants/Colors';
import { useAuth } from '@/lib/auth';
import { routeAfterLogin } from '@/lib/concierge';
import { fetchSsoName, signInWithSso, SSO_COPY } from '@/lib/sso';

export default function LoginScreen() {
  const { login, adopt } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sso, setSso] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  useEffect(() => {
    fetchSsoName().then(setSso);
  }, []);

  async function ssoLogin() {
    setErr(null); setBusy(true);
    try {
      const session = await signInWithSso('login', sso ?? 'SSO');
      if (session && session !== true) {
        await adopt(session, session.user);
        await routeAfterLogin();
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (busy) return;
    setErr(null); setBusy(true);
    try {
      await login(email, password);
      await routeAfterLogin();
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'エラー');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <View style={styles.head}>
        <Text style={styles.lead}>CraftFlow のアカウントでログインします。</Text>
      </View>
      <Card>
        <Field
          label="メールアドレス"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          submitBehavior="submit"
          placeholder="you@example.com"
        />
        <Field
          ref={passwordRef}
          label="パスワード"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          textContentType="password"
          autoComplete="current-password"
          returnKeyType="go"
          onSubmitEditing={submit}
        />
        <ErrorText>{err}</ErrorText>
        <Button title="ログイン" onPress={submit} busy={busy} disabled={!email || !password} style={{ marginTop: space.xl }} />
      </Card>
      {sso && (
        <View style={styles.sso}>
          <Text style={styles.or}>{SSO_COPY.or}</Text>
          <Button title={SSO_COPY.login(sso)} onPress={ssoLogin} disabled={busy} variant="secondary" />
          <Text style={styles.hint}>{SSO_COPY.loginHint(sso)}</Text>
        </View>
      )}
      <View style={styles.footer}>
        <Text style={styles.hint}>はじめての方は</Text>
        <TextLink href="/register">会員登録はこちら →</TextLink>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  head: { marginBottom: space.md },
  lead: { fontSize: 14, color: palette.textSub },
  sso: { marginTop: space.xl, gap: space.sm },
  or: { textAlign: 'center', fontSize: 12, color: palette.muted },
  hint: { textAlign: 'center', fontSize: 12, lineHeight: 17, color: palette.muted },
  footer: { marginTop: space.xl, alignItems: 'center' },
});
