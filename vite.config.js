import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

// mode 'single' (npm run build:single): JS, CSS, 지도 데이터를 모두 HTML 파일 하나에 넣는다.
// 그 파일 하나만 보내거나 올리면 서버 없이 브라우저에서 바로 열린다.
// 휴대폰의 파일 미리보기, 앱 안 브라우저는 <script type="module">을 막는 경우가 있어
// 일반 <script>(iife)로 만들고, 예전 휴대폰 브라우저도 돌도록 문법 수준을 낮춘다 (2026-12-14 모바일에서 안 열림 제보).
const single = {
  plugins: [viteSingleFile(), classicScript()],
  build: {
    outDir: 'dist-single',
    target: ['es2018', 'safari13'],
    rollupOptions: { output: { format: 'iife' } },
  },
};

// iife 번들은 module이 아니므로 type="module", crossorigin을 떼고, DOM이 준비된 뒤 실행되도록 body 끝으로 옮긴다
function classicScript() {
  return {
    name: 'classic-script',
    enforce: 'post',
    // 파일 하나로 합치기(viteSingleFile)가 끝나 디스크에 쓴 뒤에 고친다
    writeBundle(options, bundle) {
      for (const name of Object.keys(bundle)) {
        if (!name.endsWith('.html')) continue;
        const path = resolve(options.dir, name);
        let html = readFileSync(path, 'utf8');
        const m = html.match(/<script type="module" crossorigin>([\s\S]*?)<\/script>/);
        if (!m) continue;
        html = html.replace(m[0], '');
        html = html.replace('</body>', () => `<script>${m[1]}</script>\n</body>`);
        writeFileSync(path, html);
      }
    },
  };
}

export default defineConfig(({ mode }) => ({
  ...(mode === 'single' ? single : {}),
  test: {
    include: ['tests/**/*.test.js'],
  },
}));
