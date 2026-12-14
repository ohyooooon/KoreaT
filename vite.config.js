import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// mode 'single' (npm run build:single): JS, CSS, 지도 데이터를 모두 HTML 파일 하나에 넣는다.
// 그 파일 하나만 보내거나 올리면 서버 없이 브라우저에서 바로 열린다.
export default defineConfig(({ mode }) => ({
  plugins: mode === 'single' ? [viteSingleFile()] : [],
  build: mode === 'single' ? { outDir: 'dist-single' } : {},
  test: {
    include: ['tests/**/*.test.js'],
  },
}));
