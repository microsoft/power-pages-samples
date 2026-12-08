import site from './siteConfig.json';

/**
 * Site settings are written to siteConfig.json by scripts/connect-mobile-app.mjs.
 * Nothing else in the app needs to change for a new site.
 */
const authority = `https://login.microsoftonline.com/${site.tenantId}`;

export const config = {
  siteUrl: site.siteUrl,
  privateSite: site.privateSite,
  clientId: site.clientId,
  authority,
  redirectUrl: 'com.powerpages.service311://auth',
  scopes: [
    'openid',
    'profile',
    'email',
    'offline_access',
    `${site.clientId}/PowerPages.Access`,
  ],
} as const;

export const isConfigured = () =>
  !!site.siteUrl &&
  !site.siteUrl.includes('YOUR-SITE') &&
  !!site.clientId &&
  !site.clientId.startsWith('00000000');
