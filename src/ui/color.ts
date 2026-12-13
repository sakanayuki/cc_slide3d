import {
  Hct,
  MaterialDynamicColors as C,
  SchemeTonalSpot,
  hexFromArgb,
} from '@material/material-color-utilities';

const ROLES = {
  primary: C.primary,
  'on-primary': C.onPrimary,
  'primary-container': C.primaryContainer,
  'on-primary-container': C.onPrimaryContainer,
  'secondary-container': C.secondaryContainer,
  'on-secondary-container': C.onSecondaryContainer,
  surface: C.surface,
  'surface-container': C.surfaceContainer,
  'surface-container-high': C.surfaceContainerHigh,
  'on-surface': C.onSurface,
  'on-surface-variant': C.onSurfaceVariant,
  'inverse-surface': C.inverseSurface,
  'inverse-on-surface': C.inverseOnSurface,
};

/** シード色から M3 (Tonal Spot: テーマの色相を保つ) のカラースキームを作り CSS 変数に反映する */
export function applyScheme(seed: number, dark: boolean) {
  const scheme = new SchemeTonalSpot(Hct.fromInt(seed), dark, 0);
  const style = document.documentElement.style;
  for (const [name, role] of Object.entries(ROLES)) {
    style.setProperty(`--md-sys-color-${name}`, hexFromArgb(role.getArgb(scheme)));
  }
  style.colorScheme = dark ? 'dark' : 'light';
  const surface = hexFromArgb(C.surface.getArgb(scheme));
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', surface);
}
