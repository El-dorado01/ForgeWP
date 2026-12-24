import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

const CONTACT_CONTROLS = {
  contact_phone: { label: 'Phone Number', type: 'text', sanitize: 'sanitize_text_field' },
  contact_email: { label: 'Email Address', type: 'email', sanitize: 'sanitize_email' },
  contact_address: { label: 'Address', type: 'textarea', sanitize: 'sanitize_textarea_field' },
  business_hours: { label: 'Business Hours', type: 'text', sanitize: 'sanitize_text_field' },
};
const SOCIAL_KEYS = [
  'facebook',
  'instagram',
  'twitter',
  'youtube',
  'tiktok',
  'linkedin',
  'pinterest',
];

function readThemeSource(themeRoot) {
  const srcDir = themeRoot ? path.join(themeRoot, 'src') : '';
  if (!srcDir || !existsSync(srcDir)) return '';
  let source = '';
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(file);
      else if (/\.(jsx?|tsx?|mjs|html)$/.test(entry.name)) source += readFileSync(file, 'utf8') + '\n';
    }
  };
  walk(srcDir);
  return source;
}

/**
 * The contact and social options that need a Customizer control: those the theme
 * uses but does not list in cms/site-options. Listed options are edited in
 * Appearance → Theme Options, so a control here would show them twice. Without
 * a control, an unlisted option would have no edit screen at all.
 */
export function collectCustomizerOptions(themeRoot, configOptions, themeOptionNames = []) {
  const onThemeOptionsPage = new Set(themeOptionNames);
  const source = readThemeSource(themeRoot);
  const names = new Set();

  const addIfUsed = (name) => {
    if (new RegExp(`\\b${name}\\b`).test(source)) names.add(name);
  };
  Object.keys(CONTACT_CONTROLS).forEach(addIfUsed);
  // `social_${network}` builds the name at runtime, so any network may be read.
  if (source.includes('social_${')) SOCIAL_KEYS.forEach((key) => names.add(`social_${key}`));
  for (const [name] of source.matchAll(/\bsocial_[a-z0-9_]+\b/g)) {
    if (SOCIAL_KEYS.includes(name.slice('social_'.length))) names.add(name);
  }
  for (const name of Object.keys(configOptions || {})) {
    if (name.startsWith('social_') || CONTACT_CONTROLS[name]) names.add(name);
  }

  return [...names].filter((name) => !onThemeOptionsPage.has(name));
}

function buildSection(id, title, description, priority, controls, textDomain) {
  if (controls.length === 0) return '';
  const controlsPhp = controls
    .map(
      ({ name, label, type, sanitize }) => `
    $wp_customize->add_setting(
        '${name}',
        array(
            'type'              => 'option',
            'default'           => '',
            'sanitize_callback' => '${sanitize}',
        )
    );
    $wp_customize->add_control(
        '${name}',
        array(
            'label'   => __('${label}', '${textDomain}'),
            'section' => '${id}',
            'type'    => '${type}',
        )
    );`,
    )
    .join('\n');
  return `
    $wp_customize->add_section(
        '${id}',
        array(
            'title'       => __('${title}', '${textDomain}'),
            'priority'    => ${priority},
            'description' => __('${description}', '${textDomain}'),
        )
    );
${controlsPhp}
`;
}

/** Customizer sections for the names returned by collectCustomizerOptions(). */
export function buildCustomizerOptionsPhp(names, textDomain) {
  const social = names
    .filter((name) => name.startsWith('social_'))
    .map((name) => ({
      name,
      label: `${name
        .slice('social_'.length)
        .split('_')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')} URL`,
      type: 'url',
      sanitize: 'esc_url_raw',
    }));
  const contact = names
    .filter((name) => CONTACT_CONTROLS[name])
    .map((name) => ({ name, ...CONTACT_CONTROLS[name] }));

  return (
    buildSection(
      'forgewp_social_section',
      'Social Media Accounts',
      'Manage your social media profile URLs.',
      35,
      social,
      textDomain,
    ) +
    buildSection(
      'forgewp_contact_section',
      'Contact Information',
      'Manage contact details used throughout the site.',
      36,
      contact,
      textDomain,
    )
  );
}
