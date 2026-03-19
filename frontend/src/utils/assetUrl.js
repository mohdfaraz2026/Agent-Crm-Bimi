const SETTINGS_ASSET_KEYS = new Set(['logo_light', 'logo_dark', 'site_favicon']);

export const normalizePublicAssetUrl = (key, value) => {
  if (!SETTINGS_ASSET_KEYS.has(key) || typeof value !== 'string') {
    return value;
  }

  const marker = '/uploads/settings/';
  const markerIndex = value.indexOf(marker);
  if (markerIndex === -1) {
    return value;
  }

  return value.slice(markerIndex);
};

