import React from 'react';
import { Feather } from '@expo/vector-icons';
import { colors } from '../lib/theme';

export type IconName = React.ComponentProps<typeof Feather>['name'];

export function Icon({ name, size = 18, color = colors.textSoft, style }: { name: IconName; size?: number; color?: string; style?: any }) {
  return <Feather name={name} size={size} color={color} style={style} />;
}
