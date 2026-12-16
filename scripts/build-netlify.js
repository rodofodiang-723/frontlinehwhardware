const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const storefront = path.join(root, 'index_24');
const admin = path.join(root, 'admin2');
const output = path.join(root, 'netlify-output');
const adminOutput = path.join(output, 'admin2');

fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(storefront, output, {
  recursive: true,
  filter: (source) => !source.toLowerCase().endsWith('.sql')
});
fs.mkdirSync(adminOutput, { recursive: true });

for (const filename of ['admin_2.html', 'admin_2.css', 'admin_2.js', 'admin-config.json']) {
  fs.copyFileSync(path.join(admin, filename), path.join(adminOutput, filename));
}

const runtimeConfigPath = path.join(adminOutput, 'admin-config.json');
const runtimeConfig = JSON.parse(fs.readFileSync(runtimeConfigPath, 'utf8'));
runtimeConfig.storefrontAssetPrefix = '../';
fs.writeFileSync(runtimeConfigPath, `${JSON.stringify(runtimeConfig, null, 2)}\n`);

const faviconAlias = path.join(output, 'index_24');
fs.mkdirSync(faviconAlias, { recursive: true });
fs.copyFileSync(
  path.join(storefront, 'frontlinehw-logo.svg'),
  path.join(faviconAlias, 'frontlinehw-logo.svg')
);
