// CraftFlow — モダン・ミニマル (温かい無彩色 + 朱色の差し色)
// 値は Web の CSS 変数 (app/web/src/app/globals.css の --color-coffee-* / cream / espresso / caramel) とそろえる。
// 画面では色を直書きせず、ここから取る
export const palette = {
  accent: '#ff5722',
  /** 差し色を敷くときの淡い地 (選択中・お知らせ) */
  accentSoft: 'rgba(255,87,34,0.08)',
  /** 差し色の淡い枠 */
  accentLine: 'rgba(255,87,34,0.35)',
  /** 画面の地 */
  background: '#f7f7f5',
  /** カード・入力欄の地 */
  surface: '#ffffff',
  /** 一段沈んだ地 (タグ・補足の箱) */
  subtle: '#ededea',
  /** 枠線 */
  line: '#dededa',
  /** 本文 */
  text: '#1b1b19',
  /** 本文より一段弱い文字 */
  textSub: '#494945',
  /** 補足の文字 (ラベル・日付) */
  muted: '#686863',
  /** プレースホルダー */
  placeholder: '#8c8c86',
  /** 濃い地 (ロゴの地の色) */
  ink: '#141413',
  onAccent: '#ffffff',
  danger: '#dc2626',
  dangerSoft: '#fef2f2',
  success: '#059669',
  successSoft: 'rgba(5,150,105,0.1)',
  /** ダイアログの後ろを暗くする幕 */
  scrim: 'rgba(20,20,19,0.4)',
} as const;

export default {
  light: {
    text: palette.text,
    background: palette.background,
    tint: palette.accent,
    tabIconDefault: '#bcbcb6',
    tabIconSelected: palette.accent,
  },
  dark: {
    text: '#f7f7f5',
    background: '#141413',
    tint: palette.accent,
    tabIconDefault: palette.muted,
    tabIconSelected: palette.accent,
  },
};
