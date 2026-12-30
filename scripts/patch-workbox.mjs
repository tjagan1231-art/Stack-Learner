import { readFile, writeFile } from 'node:fs/promises'

const moduleRegistryPath = new URL('../node_modules/workbox-build/build/lib/module-registry.js', import.meta.url)

const source = await readFile(moduleRegistryPath, 'utf8')
const unsafeStatement =
  "        const importStatement = (0, common_tags_1.oneLine) `import {${moduleName} as ${localName}} from\n        '${pkgRoot}/${moduleName}.mjs';`;"
const safeStatement =
  '        const importStatement = (0, common_tags_1.oneLine) `import {${moduleName} as ${localName}} from\n        ${JSON.stringify(`${pkgRoot}/${moduleName}.mjs`)};`;'

if (source.includes(unsafeStatement)) {
  await writeFile(moduleRegistryPath, source.replace(unsafeStatement, safeStatement))
}
