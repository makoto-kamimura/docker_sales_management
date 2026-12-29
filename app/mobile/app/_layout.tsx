import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useFonts } from 'expo-font';
import { DefaultTheme, Stack, ThemeProvider, type Theme } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import 'react-native-reanimated';

import { palette } from '@/constants/Colors';
import { AuthProvider } from '@/lib/auth';

export { ErrorBoundary } from 'expo-router';

// ナビゲーション (ヘッダー・タブ・画面の地) の色。expo-router 58 は React Navigation を取り込んでいるので、
// テーマは '@react-navigation/native' ではなく 'expo-router' の ThemeProvider で渡す (別のものだと届かない)
const theme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: palette.accent,
    background: palette.background,
    card: palette.surface,
    text: palette.text,
    border: palette.line,
    notification: palette.accent,
  },
};

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [loaded, error] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  useEffect(() => { if (error) throw error; }, [error]);
  useEffect(() => { if (loaded) SplashScreen.hideAsync(); }, [loaded]);

  if (!loaded) return null;
  return <RootLayoutNav />;
}

function RootLayoutNav() {
  return (
    <AuthProvider>
      <ThemeProvider value={theme}>
        {/* 配色はライト固定。端末がダークモードでもステータスバーの文字を黒にする */}
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerTintColor: palette.accent, headerTitleStyle: { color: palette.text }, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: palette.background } }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="login" options={{ title: 'ログイン' }} />
          <Stack.Screen name="auth/sso" options={{ headerShown: false, animation: 'none' }} />
          <Stack.Screen name="register" options={{ title: '会員登録' }} />
          <Stack.Screen name="products/[id]" options={{ title: '商品詳細' }} />
          <Stack.Screen name="checkout" options={{ title: 'ご注文確認' }} />
          <Stack.Screen name="orders/[id]" options={{ title: '注文詳細' }} />
          <Stack.Screen name="requests/[id]" options={{ title: '見積もりの確認' }} />
          {/* 管理 (スタッフ・管理者)。外出先で使う操作だけ。ほかは Web の管理画面 */}
          <Stack.Screen name="admin/orders/index" options={{ title: '注文管理' }} />
          <Stack.Screen name="admin/orders/[id]" options={{ title: '注文' }} />
          <Stack.Screen name="admin/production" options={{ title: '制作ボード' }} />
          <Stack.Screen name="admin/requests" options={{ title: '問い合わせ対応' }} />
          <Stack.Screen name="admin/tips" options={{ title: '投げ銭' }} />
        </Stack>
      </ThemeProvider>
    </AuthProvider>
  );
}
