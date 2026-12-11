import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';

/** Packages the auth add-on's UI primitives import (see resources/auth/ui). */
const AUTH_UI_DEPENDENCIES = {
  '@radix-ui/react-label': '^2.1.10',
  '@radix-ui/react-separator': '^1.1.10',
  '@radix-ui/react-slot': '^1.2.4',
  'class-variance-authority': '^0.7.1',
};

/** Auth pages and the routes they get, matching the forgewp-auth reference project. */
const AUTH_PAGES = [
  { file: 'LoginPage.tsx', name: 'LoginPage', route: '/login' },
  { file: 'SignUpPage.tsx', name: 'SignUpPage', route: '/signup' },
  { file: 'VerifyEmailPage.tsx', name: 'VerifyEmailPage', route: '/verify-email' },
  { file: 'ForgotPasswordPage.tsx', name: 'ForgotPasswordPage', route: '/forgot-password' },
  { file: 'ResetPasswordPage.tsx', name: 'ResetPasswordPage', route: '/reset-password' },
  // The login, email-check and reset forms send a signed-in user to /account.
  { file: 'DashboardPage.tsx', name: 'DashboardPage', route: '/account' },
];

function readJson(filePath) {
  return JSON.parse(readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, data) {
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

function replaceInFile(filePath, replacements) {
  if (!existsSync(filePath)) {
    throw new Error(
      `Missing ${path.basename(filePath)} in scaffold.\n` +
        'The CLI template may be out of date — run pnpm sync:template in the ForgeWP repo.',
    );
  }

  let content = readFileSync(filePath, 'utf8');
  for (const [from, to] of replacements) {
    content = content.split(from).join(to);
  }
  writeFileSync(filePath, content, 'utf8');
}

export function applyProjectConfig(targetDir, config) {
  const { packageName, themeName, slug, description, textDomain, version } =
    config;

  const pkgPath = path.join(targetDir, 'package.json');
  const pkg = readJson(pkgPath);
  pkg.name = packageName;
  pkg.private = true;
  pkg.version = version;

  const isReactAdapter = (config.adapter || 'react') === 'react';
  const features = isReactAdapter ? (config.features || []) : [];
  const hasEcommerce = features.includes('ecommerce');
  const hasAuth = features.includes('auth');

  if (!hasEcommerce) {
    if (pkg.dependencies && pkg.dependencies['@forgewp/woocommerce']) {
      delete pkg.dependencies['@forgewp/woocommerce'];
    }
  } else {
    // cms/products.ts (written below) imports defineProducts from this package.
    if (!pkg.dependencies) pkg.dependencies = {};
    if (!pkg.dependencies['@forgewp/woocommerce']) pkg.dependencies['@forgewp/woocommerce'] = '^0.2.1';
  }

  // If we are inside the ForgeWP monorepo, use workspace:* for the compiler and react dependencies
  // to ensure pnpm links them locally instead of trying to fetch from the registry.
  const isWorkspace = existsSync(path.join(targetDir, '..', 'pnpm-workspace.yaml'));
  if (isWorkspace) {
    if (pkg.devDependencies?.['@forgewp/compiler']) {
      pkg.devDependencies['@forgewp/compiler'] = 'workspace:*';
    }
    if (pkg.dependencies?.['@forgewp/react']) {
      pkg.dependencies['@forgewp/react'] = 'workspace:*';
      for (const k of ['@forgewp/woocommerce', '@forgewp/plugin-seo']) if (pkg.dependencies?.[k]) pkg.dependencies[k] = 'workspace:*';
    }
  }

  if (hasAuth) {
    if (!pkg.dependencies) pkg.dependencies = {};
    pkg.dependencies['@forgewp/auth'] = isWorkspace ? 'workspace:*' : '^0.1.2';
    // The auth pages' form primitives (src/components/ui/label.tsx, separator.tsx)
    // import these; versions match projects/forgewp-auth.
    for (const [name, version] of Object.entries(AUTH_UI_DEPENDENCIES)) {
      if (!pkg.dependencies[name]) pkg.dependencies[name] = version;
    }
  }

  if (pkg.dependencies) {
    pkg.dependencies = Object.fromEntries(
      Object.entries(pkg.dependencies).sort(([a], [b]) => a.localeCompare(b)),
    );
  }
  writeJson(pkgPath, pkg);

  const wpConfigPath = path.join(targetDir, 'wp.config.ts');
  if (existsSync(wpConfigPath)) {
    let content = readFileSync(wpConfigPath, 'utf8');

    // Dynamically replace the metadata fields to preserve all other layout and color settings
    content = content.replace(/name:\s*'[^']*'/, `name: ${JSON.stringify(themeName)}`);
    content = content.replace(/slug:\s*'[^']*'/, `slug: ${JSON.stringify(slug)}`);
    content = content.replace(/version:\s*'[^']*'/, `version: ${JSON.stringify(version)}`);
    content = content.replace(/description:\s*'[^']*'/, `description: ${JSON.stringify(description)}`);
    content = content.replace(/textDomain:\s*'[^']*'/, `textDomain: ${JSON.stringify(textDomain)}`);
    content = content.replace(/style:\s*'[^']*'/, `style: ${JSON.stringify(config.style || 'shadcn')}`);

    // Ensure frameworkAdapter is set
    if (!content.includes('frameworkAdapter:')) {
      if (content.includes('defineConfig(')) {
        content = content.replace(
          /(defineConfig\(\{)/,
          `$1\n  frameworkAdapter: ${JSON.stringify(config.adapter || 'react')},`
        );
      } else {
        content = content.replace(
          /(const config:\s*ForgeWPThemeConfig\s*=\s*\{)/,
          `$1\n  frameworkAdapter: ${JSON.stringify(config.adapter || 'react')},`
        );
      }
    } else {
      content = content.replace(
        /frameworkAdapter:\s*'[^']*'/,
        `frameworkAdapter: ${JSON.stringify(config.adapter || 'react')}`
      );
    }

    if (hasAuth && !content.includes('auth:')) {
      const authConfigBlock = `  auth: {
    loginField: 'usernameAndEmail',
    defaultRole: 'subscriber',
    reservedUsernames: ['admin', 'system', 'root', 'administrator'],
    features: {
      registration: true,
      emailVerification: true,
      blockLoginUntilVerified: true,
      autoLoginAfterSignup: false,
    },
    emails: {
      verification: {
        subject: 'Verify your ForgeWP Account',
        body: 'Welcome to ForgeWP! Click this link to verify your email address:\\n\\n{verification_url}',
      },
      passwordReset: {
        subject: 'Password Reset Request',
        body: 'Click the link below to reset your password:\\n\\n{reset_url}',
      },
    },
  },`;

      if (content.includes('defineConfig(')) {
        content = content.replace(
          /(defineConfig\(\{)/,
          `$1\n${authConfigBlock}`
        );
      } else {
        content = content.replace(
          /(const config:\s*ForgeWPThemeConfig\s*=\s*\{)/,
          `$1\n${authConfigBlock}`
        );
      }
    }

    writeFileSync(wpConfigPath, content, 'utf8');
  }

  const indexHtmlPath = path.join(targetDir, 'index.html');
  if (existsSync(indexHtmlPath)) {
    replaceInFile(indexHtmlPath, [
      ['ForgeWP Starter', themeName],
      ['ForgeWP HTML Starter', themeName],
    ]);
  }

  const nextLayoutPath = path.join(targetDir, 'src', 'app', 'layout.tsx');
  if (config.adapter === 'nextjs' && existsSync(nextLayoutPath)) {
    replaceInFile(nextLayoutPath, [['ForgeWP Next Starter', themeName]]);
  }

  const tsConfigPath = path.join(targetDir, 'tsconfig.json');
  if (existsSync(tsConfigPath)) {
    const tsconfig = readJson(tsConfigPath);
    if (tsconfig.compilerOptions?.paths) {
      delete tsconfig.compilerOptions.paths['@forgewp/react'];
      delete tsconfig.compilerOptions.paths['@forgewp/compiler'];
      delete tsconfig.compilerOptions.paths['@forgewp/compiler/*'];
      delete tsconfig.compilerOptions.paths['@forgewp/auth'];
      delete tsconfig.compilerOptions.paths['@forgewp/woocommerce'];
      writeJson(tsConfigPath, tsconfig);
    }
  }

  // Configure cms folder and sandbox file pre-seeding
  const cmsDir = path.join(targetDir, 'cms');
  if (hasEcommerce || hasAuth) {
    if (!existsSync(cmsDir)) {
      mkdirSync(cmsDir, { recursive: true });
    }
  }

  // Handle products.ts
  const productsTsPath = path.join(cmsDir, 'products.ts');
  const productsJsonPath = path.join(cmsDir, 'products.json');
  if (hasEcommerce) {
    const defaultProductsTs = `import { defineProducts } from '@forgewp/woocommerce';\n\nexport const products = defineProducts([]);\n\nexport const _taxonomy_product_cat = [];\nexport const _taxonomy_product_tag = [];\n\nexport default products;\n`;
    writeFileSync(productsTsPath, defaultProductsTs, 'utf8');
    if (existsSync(productsJsonPath)) rmSync(productsJsonPath, { force: true });
  } else {
    if (existsSync(productsTsPath)) rmSync(productsTsPath, { force: true });
    if (existsSync(productsJsonPath)) rmSync(productsJsonPath, { force: true });
  }

  // Handle Auth files
  const usersTsPath = path.join(cmsDir, 'users.ts');
  const usersJsonPath = path.join(cmsDir, 'users.json');
  const rolesTsPath = path.join(cmsDir, 'roles.ts');
  const rolesJsonPath = path.join(cmsDir, 'roles.json');
  const sessionsPath = path.join(cmsDir, 'sessions.json');

  if (hasAuth) {
    const defaultUsersTs = `import { defineWpUsers } from '@forgewp/react';\n\nexport const users = defineWpUsers([\n  {\n    id: 1,\n    username: "admin",\n    email: "admin@forgewp.local",\n    displayName: "Concrete Designer",\n    roles: ["administrator"],\n    avatarUrl: "https://picsum.photos/seed/avatar1/150/150",\n    emailVerified: true\n  },\n  {\n    id: 2,\n    username: "subscriber",\n    email: "user@forgewp.local",\n    displayName: "Sub Concrete",\n    roles: ["subscriber"],\n    avatarUrl: "https://picsum.photos/seed/avatar2/150/150",\n    emailVerified: true\n  },\n  {\n    id: 3,\n    username: "editor",\n    email: "editor@forgewp.local",\n    displayName: "Concrete Editor",\n    roles: ["editor"],\n    avatarUrl: "https://picsum.photos/seed/avatar3/150/150",\n    emailVerified: true\n  },\n  {\n    id: 4,\n    username: "customer",\n    email: "customer@forgewp.local",\n    displayName: "Concrete Customer",\n    roles: ["customer"],\n    avatarUrl: "https://picsum.photos/seed/avatar4/150/150",\n    emailVerified: true\n  }\n]);\n\nexport default users;\n`;
    const defaultRolesTs = `import { defineWpRoles } from '@forgewp/react';\n\nexport const roles = defineWpRoles({\n  administrator: ["manage_options", "edit_theme_options", "edit_posts", "edit_others_posts", "publish_posts", "read"],\n  editor: ["edit_posts", "edit_others_posts", "publish_posts", "read"],\n  author: ["edit_posts", "publish_posts", "read"],\n  subscriber: ["read"],\n  customer: ["read"]\n});\n\nexport default roles;\n`;
    const defaultSessions = [];

    writeFileSync(usersTsPath, defaultUsersTs, 'utf8');
    writeFileSync(rolesTsPath, defaultRolesTs, 'utf8');
    writeJson(sessionsPath, defaultSessions);
    if (existsSync(usersJsonPath)) rmSync(usersJsonPath, { force: true });
    if (existsSync(rolesJsonPath)) rmSync(rolesJsonPath, { force: true });
  } else {
    if (existsSync(usersTsPath)) rmSync(usersTsPath, { force: true });
    if (existsSync(usersJsonPath)) rmSync(usersJsonPath, { force: true });
    if (existsSync(rolesTsPath)) rmSync(rolesTsPath, { force: true });
    if (existsSync(rolesJsonPath)) rmSync(rolesJsonPath, { force: true });
    if (existsSync(sessionsPath)) rmSync(sessionsPath, { force: true });
  }

  // Copy the auth UI primitives, form components and pages from resources/auth
  // (a copy of packages/compiler/templates/auth, the same files
  // `forgewp make:sandbox auth` uses) and register their routes.
  if (hasAuth) {
    const resourcesAuthDir = path.join(targetDir, 'resources', 'auth');
    if (!existsSync(resourcesAuthDir)) {
      throw new Error(
        'Missing resources/auth in the scaffold, so the Auth add-on cannot be added.\n' +
          'The CLI template may be out of date — run pnpm sync:template in the ForgeWP repo.',
      );
    }
    const copyDir = (srcDir, destDir) => {
      if (!existsSync(srcDir)) return;
      mkdirSync(destDir, { recursive: true });
      for (const entry of readdirSync(srcDir)) {
        const dest = path.join(destDir, entry);
        if (!existsSync(dest)) writeFileSync(dest, readFileSync(path.join(srcDir, entry), 'utf8'), 'utf8');
      }
    };
    copyDir(path.join(resourcesAuthDir, 'ui'), path.join(targetDir, 'src', 'components', 'ui'));
    copyDir(path.join(resourcesAuthDir, 'components'), path.join(targetDir, 'src', 'components'));

    const pagesSrcDir = path.join(resourcesAuthDir, 'pages');
    const pagesDestDir = path.join(targetDir, 'src', 'app', 'pages');
    mkdirSync(pagesDestDir, { recursive: true });
    for (const page of AUTH_PAGES) {
      const dest = path.join(pagesDestDir, page.file);
      if (!existsSync(dest)) writeFileSync(dest, readFileSync(path.join(pagesSrcDir, page.file), 'utf8'), 'utf8');
    }

    const routesPath = path.join(targetDir, 'src', 'app', 'routes.tsx');
    if (existsSync(routesPath)) {
      let routesContent = readFileSync(routesPath, 'utf8');
      if (!routesContent.includes('/forgot-password')) {
        const importBlock = AUTH_PAGES.map(
          (page) => `import * as ${page.name} from "./pages/${page.file.replace(/\.tsx$/, '')}";\n`,
        ).join('');
        const routesBlock = AUTH_PAGES.map(
          (page) => `      <Route path="${page.route}" component={withLayout(${page.name})} />\n`,
        ).join('');
        // Imports go after the template's own imports, so the file still starts with them.
        routesContent = routesContent.replace(
          /(import \* as HomePage from "\.\/page";\n)/,
          `$1${importBlock}`,
        );
        if (!routesContent.includes(importBlock)) routesContent = importBlock + routesContent;
        if (/<Route path="\/" component=\{.*?\} \/>/.test(routesContent)) {
          routesContent = routesContent.replace(/<Route path="\/" component=\{.*?\} \/>/, (match) => `${match}\n${routesBlock}`);
        } else {
          routesContent = routesContent.replace(/<Switch>/i, `<Switch>\n${routesBlock}`);
        }
        writeFileSync(routesPath, routesContent, 'utf8');
      }
    }
  }

  // 5. Clean up temporary resources directory if it exists
  const resourcesDir = path.join(targetDir, 'resources');
  if (existsSync(resourcesDir)) {
    try {
      rmSync(resourcesDir, { recursive: true, force: true });
    } catch (e) {
      console.warn('[scaffold] Failed to clean up resources folder:', e.message);
    }
  }
}
