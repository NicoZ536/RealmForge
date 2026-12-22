import { rasterUrl } from '../../../gfx/icons/url';
import { enlarge } from '../../../gfx/pixel';
import { LOGO_H, LOGO_W, paintLogo } from './logo-art';
import styles from './title.module.css';

/** Einmal je Sitzung gezeichnet. */
const cache: { url?: string } = {};
const logoUrl = (): string => (cache.url ??= rasterUrl(enlarge(paintLogo(), 3)));

export function Logo() {
  return (
    <h1 className={styles.logo} aria-label="Realmforge – Rise of a Kingdom">
      <img src={logoUrl()} alt="" width={LOGO_W * 2} height={LOGO_H * 2} draggable={false} />
      <span className={styles.claim} aria-hidden>Rise of a Kingdom</span>
    </h1>
  );
}
