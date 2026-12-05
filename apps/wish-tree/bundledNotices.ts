import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Plugin } from 'vite';

/** 只在构建阶段收集实际打进 JS 的依赖声明；声明单独分发，不增加浏览器首屏请求。 */
export function bundledNotices(): Plugin {
  return {
    name: 'wish-tree-bundled-notices',
    apply: 'build',
    generateBundle(_options, bundle) {
      const roots = new Set<string>();
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue;
        for (const raw of Object.keys(chunk.modules)) {
          const id = raw.replace(/^\0/, '').split('?')[0].replaceAll('\\', '/');
          const marker = '/node_modules/';
          const at = id.lastIndexOf(marker);
          if (at < 0) continue;
          const parts = id.slice(at + marker.length).split('/');
          const name = parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
          const root = id.slice(0, at + marker.length) + name;
          if (existsSync(path.join(root, 'package.json'))) roots.add(root);
        }
      }
      const entries = [...roots].map(root => {
        const pkg = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
        const files = readdirSync(root, {withFileTypes:true}).filter(f => f.isFile() && /^(licen[sc]e|notice|copying)(?:[.-]|$)/i.test(f.name));
        const copyrights = typeof pkg.author === 'string' ? pkg.author : pkg.author?.name || '';
        return [pkg.name + '@' + pkg.version, typeof pkg.license==='string' ? pkg.license : '', copyrights,
          ...files.map(f => readFileSync(path.join(root, f.name), 'utf8'))].join('\n');
      }).sort();
      // MediaPipe npm 包声明 Apache-2.0，但未附全文；用已锁定的同许可文本随包分发。
      entries.push(readFileSync(path.resolve('node_modules/typescript/LICENSE.txt'), 'utf8'));
      this.emitFile({type:'asset',fileName:'THIRD-PARTY-NOTICES.txt',source:entries.join('\n\n----\n\n')});
    },
  };
}
