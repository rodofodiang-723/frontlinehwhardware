const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const storefront = path.join(root, 'index_24');
const admin = path.join(root, 'admin2');
const output = path.join(root, 'netlify-output');
const adminOutput = path.join(output, 'admin2');
const supabaseUrl = process.env.SUPABASE_URL?.trim();
const supabasePublishableKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();

if (Boolean(supabaseUrl) !== Boolean(supabasePublishableKey)) {
  throw new Error('Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, or neither.');
}

if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  throw new Error('SUPABASE_URL must be an HTTPS Supabase project URL.');
}

if (supabasePublishableKey && !/^sb_publishable_[a-z0-9_-]+$/i.test(supabasePublishableKey)) {
  throw new Error('SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key, not a secret key.');
}

fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(storefront, output, {
  recursive: true,
  filter: (source) => !source.toLowerCase().endsWith('.sql')
});
fs.mkdirSync(adminOutput, { recursive: true });

for (const filename of ['admin_2.html', 'admin_2.css', 'admin_2.js', 'admin-config.json']) {
  fs.copyFileSync(path.join(admin, filename), path.join(adminOutput, filename));
}

if (supabaseUrl) {
  for (const configPath of [
    path.join(output, 'site-config.json'),
    path.join(adminOutput, 'admin-config.json')
  ]) {
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    config.supabase = {
      ...config.supabase,
      url: supabaseUrl,
      anonKey: supabasePublishableKey
    };
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  }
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
