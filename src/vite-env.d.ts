// Vite の ?raw インポート（遅延注入 CSS 等）の型定義
declare module '*.css?raw' {
  const css: string;
  export default css;
}
