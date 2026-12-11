import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const sourceRoots = ['apps', 'packages', 'docker-compose.yml', 'package.json'];
const ignoredDirs = new Set(['node_modules', '.git', 'dist', 'coverage', 'build']);
const ignoredPrefixes = ['.jop-backup'];

const walk = (target) => {
  const absolute = path.resolve(root, target);
  let stat;
  try {
    stat = statSync(absolute);
  } catch {
    return [];
  }

  if (stat.isFile()) return [absolute];

  const files = [];
  for (const name of readdirSync(absolute)) {
    if (ignoredDirs.has(name) || ignoredPrefixes.some((prefix) => name.startsWith(prefix))) continue;
    const child = path.resolve(absolute, name);
    const childStat = statSync(child);
    if (childStat.isDirectory()) files.push(...walk(path.relative(root, child)));
    else files.push(child);
  }
  return files;
};

const files = sourceRoots.flatMap(walk);
const findings = { critical: [], warning: [] };

let tracked = [];
try {
  tracked = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' })
    .split('\0')
    .filter(Boolean);
} catch {
  // Repository metadata is optional for the audit.
}

for (const relative of tracked) {
  const base = path.basename(relative);
  if (/^\.env(?:\.|$)/.test(base) && base !== '.env.example' && !base.endsWith('.env.example')) {
    findings.critical.push(`Tracked environment file: ${relative}`);
  }
  if (/\.(?:pem|key|p12|pfx)$/.test(relative)) {
    findings.critical.push(`Tracked private-key or certificate file: ${relative}`);
  }
}

const envSchemaText = (() => {
  try {
    return readFileSync(path.resolve(root, 'apps/api/src/config/env.js'), 'utf8');
  } catch {
    return '';
  }
})();

const webEnvTemplateText = (() => {
  try {
    return readFileSync(path.resolve(root, 'apps/web/.env.example'), 'utf8');
  } catch {
    return '';
  }
})();

const schemaKeys = new Set(
  [...envSchemaText.matchAll(/^  ([A-Z][A-Z0-9_]*)\s*:/gm)].map((match) => match[1])
);
const webEnvKeys = new Set(
  [...webEnvTemplateText.matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((match) => match[1])
);

for (const file of files) {
  const relative = path.relative(root, file);
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    continue;
  }

  for (const match of text.matchAll(/process\.env(?:\.([A-Z][A-Z0-9_]*)|\[['"]([A-Z][A-Z0-9_]*)['"]\])/g)) {
    const key = match[1] || match[2];
    if (key && !schemaKeys.has(key)) {
      findings.warning.push(`${relative}: process.env.${key} is not declared in env.js`);
    }
  }

  for (const match of text.matchAll(/import\.meta\.env\.([A-Z][A-Z0-9_]*)/g)) {
    const key = match[1];
    if (!/^(?:DEV|PROD|MODE|SSR|BASE_URL)$/.test(key) && !webEnvKeys.has(key)) {
      findings.warning.push(`${relative}: import.meta.env.${key} should have a documented Vite environment entry`);
    }
  }

  if (!/(^|\/)(tests?|dist|coverage|node_modules)(\/|$)/.test(relative)) {
    const envFile = /(^|\/)(?:\.env(?:[^/]*)?|[^/]*\.env(?:[^/]*)?)$/.test(relative);
    if (!envFile) {
      for (const match of text.matchAll(/(?:mongodb(?:\+srv)?:\/\/[^\s"'`]+)/gi)) {
        const uri = match[0];
        if (!/(?:localhost|127\.0\.0\.1|mongo:\d+)/.test(uri)) {
          findings.warning.push(`${relative}: external MongoDB URI is hardcoded or embedded: ${uri.slice(0, 28)}...`);
        }
      }
    }

    for (const match of text.matchAll(/(?:const|let|var)\s+([A-Z][A-Z0-9_]*)\s*=\s*['"`]([^'"`]+)['"`]/g)) {
      const name = match[1];
      if (!/(SECRET|PRIVATE_KEY|API_KEY|WEBHOOK_KEY|ENCRYPTION_KEY)$/.test(name)) continue;
      const finding = `${relative}: possible hardcoded secret: ${name}`;
      if (/mock|apply-|\.jop-backup/.test(relative)) findings.warning.push(finding);
      else findings.critical.push(finding);
    }

    for (const match of text.matchAll(/(?:JWT_SECRET|JWT_REFRESH_SECRET|PROVIDER_CREDENTIALS_KEY)\s*:\s*['"]([^'"]+)['"](?:,)?/gi)) {
      findings.warning.push(`${relative}: secret-like Docker Compose value should use a required environment variable: ${match[1].slice(0, 24)}...`);
    }

    for (const match of text.matchAll(/(?:JWT_SECRET|JWT_REFRESH_SECRET|PROVIDER_CREDENTIALS_KEY)\s*:[^\n]*\$\{[^}]*:-([^}]*)\}/gi)) {
      findings.warning.push(`${relative}: secret fallback is hardcoded for ${match[0].split(':')[0].trim()}`);
    }
  }
}

console.log('Configuration and hardcoded-secret audit');
console.log(`Critical findings: ${findings.critical.length}`);
for (const finding of [...new Set(findings.critical)]) console.log(`- CRITICAL: ${finding}`);
console.log(`Warnings: ${findings.warning.length}`);
for (const finding of [...new Set(findings.warning)].slice(0, 100)) console.log(`- WARNING: ${finding}`);

if (findings.critical.length > 0) process.exitCode = 1;
