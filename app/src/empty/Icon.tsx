import { memo } from 'react';
import { SvgXml } from 'react-native-svg';
import { ICONS, TAB_ON, type IconName } from './icons';

type Props = { name: IconName; size?: number; color?: string; line?: number; /** solid version for the tab you are on */ on?: boolean; /** colour behind a solid icon */ hole?: string };

/** Decoration only. A button with just an icon needs its own accessibilityLabel. */
export const Icon = memo(function Icon({ name, size = 24, color = '#fff3d6', line = 2, on = false, hole = '#ffc233' }: Props) {
  const art = ((on && TAB_ON[name]) || ICONS[name]).replaceAll('currentColor', color).replaceAll('HOLE', hole);
  return <SvgXml width={size} height={size} xml={`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round">${art}</svg>`} />;
});
