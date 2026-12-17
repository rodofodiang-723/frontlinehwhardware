const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const integratedSite = path.join(root, 'frontline-hardware-integrated');
const legacyAdmin = path.join(root, 'admin2');
const output = path.join(root, 'netlify-output');
const adminOutput = path.join(output, 'admin');
const legacyAdminOutput = path.join(output, 'admin2');
const deployAdmin = process.env.DEPLOY_ADMIN === '1';
function getEnvironmentValue(primaryName, fallbackName) {
  const primaryValue = process.env[primaryName]?.trim();
  const fallbackValue = process.env[fallbackName]?.trim();

  if (primaryValue && fallbackValue && primaryValue !== fallbackValue) {
    throw new Error(`Conflicting ${primaryName} and ${fallbackName} values.`);
  }

  return primaryValue || fallbackValue;
}

const supabaseUrl = getEnvironmentValue('SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_URL');
const supabasePublishableKey = getEnvironmentValue(
  'SUPABASE_PUBLISHABLE_KEY',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
);

if (Boolean(supabaseUrl) !== Boolean(supabasePublishableKey)) {
  throw new Error('Set both a Supabase URL and publishable key, or neither.');
}

if (supabaseUrl && !/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(supabaseUrl)) {
  throw new Error('Supabase URL must be an HTTPS Supabase project URL.');
}

if (supabasePublishableKey && !/^sb_publishable_[a-z0-9_-]+$/i.test(supabasePublishableKey)) {
  throw new Error('Supabase key must be a publishable key, not a secret key.');
}

for (const requiredPath of [
  path.join(integratedSite, 'index.html'),
  path.join(integratedSite, 'admin', 'index.html'),
  path.join(legacyAdmin, 'admin_2.html')
]) {
  if (!fs.existsSync(requiredPath)) {
    throw new Error(`Missing integrated site entry point: ${requiredPath}.`);
  }
}

fs.rmSync(output, { recursive: true, force: true });
fs.cpSync(integratedSite, output, {
  recursive: true,
  filter: (source) => {
    const relativePath = path.relative(integratedSite, source).replace(/\\/g, '/').toLowerCase();
    return relativePath !== '.netlifyignore' &&
      relativePath !== 'deployment-notes.txt' &&
      !relativePath.endsWith('.sql');
  }
});

fs.cpSync(legacyAdmin, legacyAdminOutput, {
  recursive: true,
  filter: (source) => {
    const relativePath = path.relative(legacyAdmin, source).replace(/\\/g, '/').toLowerCase();
    return !relativePath.endsWith('.sql');
  }
});

if(deployAdmin){
  fs.cpSync(legacyAdmin, output, {
    recursive: true,
    filter: (source) => {
      const relativePath = path.relative(legacyAdmin, source).replace(/\\/g, '/').toLowerCase();
      return !relativePath.endsWith('.sql');
    }
  });
  fs.copyFileSync(path.join(legacyAdmin, 'admin_2.html'), path.join(output, 'index.html'));

  for(const configPath of [
    path.join(output, 'admin-config.json'),
    path.join(legacyAdminOutput, 'admin-config.json')
  ]){
    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    config.storefrontAssetPrefix = '../';
    fs.writeFileSync(configPath, `${JSON.stringify(config, null, 2)}\n`);
  }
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

if (process.env.VERCEL === '1') {
  const analyticsPackagePath = path.join(root, 'node_modules', '@vercel', 'analytics', 'dist', 'index.mjs');
  const speedInsightsPackagePath = path.join(root, 'node_modules', '@vercel', 'speed-insights', 'dist', 'index.mjs');
  if (!fs.existsSync(analyticsPackagePath)) {
    throw new Error('Install project dependencies before building so Vercel Analytics is available.');
  }
  if (!fs.existsSync(speedInsightsPackagePath)) {
    throw new Error('Install project dependencies before building so Vercel Speed Insights is available.');
  }

  fs.copyFileSync(analyticsPackagePath, path.join(output, 'vercel-analytics.mjs'));
  fs.copyFileSync(speedInsightsPackagePath, path.join(output, 'vercel-speed-insights.mjs'));
  fs.writeFileSync(
    path.join(output, 'vercel-analytics-entry.mjs'),
    "import { inject } from './vercel-analytics.mjs';\ninject();\n"
  );
  fs.writeFileSync(
    path.join(output, 'vercel-speed-insights-entry.mjs'),
    "import { injectSpeedInsights } from './vercel-speed-insights.mjs';\ninjectSpeedInsights();\n"
  );

  function injectVercelTelemetry(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filePath = path.join(directory, entry.name);
      if (path.resolve(filePath) === path.resolve(adminOutput)) {
        continue;
      }

      if (entry.isDirectory()) {
        injectVercelTelemetry(filePath);
        continue;
      }

      if (!entry.isFile() || path.extname(entry.name).toLowerCase() !== '.html') {
        continue;
      }

      const html = fs.readFileSync(filePath, 'utf8');
      if (!/<html\b/i.test(html)) {
        continue;
      }

      const closingHead = /<\/head>/i;
      if (!closingHead.test(html)) {
        throw new Error(`Cannot inject Vercel Analytics into ${filePath}: missing </head>.`);
      }

      fs.writeFileSync(
        filePath,
        html.replace(
          closingHead,
          '<script type="module" src="/vercel-analytics-entry.mjs"></script>\n' +
            '<script type="module" src="/vercel-speed-insights-entry.mjs"></script>\n</head>'
        )
      );
    }
  }

  injectVercelTelemetry(output);
}

const adminLogoAlias = path.join(output, 'index_24');
fs.mkdirSync(adminLogoAlias, { recursive: true });
fs.copyFileSync(
  path.join(integratedSite, 'frontlinehw-logo.svg'),
  path.join(adminLogoAlias, 'frontlinehw-logo.svg')
);
