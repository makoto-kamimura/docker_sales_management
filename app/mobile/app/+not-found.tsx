import { Stack } from 'expo-router';
import { Text } from 'react-native';

import { ButtonLink, Centered, text } from '@/components/ui';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'ページが見つかりません' }} />
      <Centered>
        <Text style={[text.body, { textAlign: 'center' }]}>お探しの画面は見つかりませんでした。</Text>
        <ButtonLink href="/" title="ホームへ戻る" style={{ marginTop: 16, alignSelf: 'stretch' }} />
      </Centered>
    </>
  );
}
