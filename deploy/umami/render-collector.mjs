import { readFile, writeFile } from 'node:fs/promises';

const [id, output] = process.argv.slice(2);
if (!output || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id ?? '')) {
  throw new Error('Usage: node render-collector.mjs <Umami website UUID> <output.js>');
}
const source = await readFile(new URL('./pingx.js', import.meta.url), 'utf8');
await writeFile(output, source.replace('__PINGX_UMAMI_WEBSITE_ID__', id.toLowerCase()), { flag: 'wx' });
