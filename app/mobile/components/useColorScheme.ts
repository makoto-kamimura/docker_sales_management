// 画面の配色はライト前提で直書きしている箇所が多いため、端末がダークモードでもライトに固定する
// (app.json の userInterfaceStyle も light。ダークにすると黒背景に黒文字になる)
export function useColorScheme(): 'light' | 'dark' {
  return 'light';
}
