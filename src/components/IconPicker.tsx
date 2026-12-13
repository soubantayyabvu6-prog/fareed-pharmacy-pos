import React from 'react';
import {
  Activity,
  Baby,
  Bandage,
  Beaker,
  Box,
  CircleDot,
  ClipboardPlus,
  Cross,
  Droplet,
  Eye,
  FlaskConical,
  HeartPulse,
  Hospital,
  Package,
  Pill,
  ShieldPlus,
  Sparkles,
  Stethoscope,
  Syringe,
  Tablets,
  Thermometer,
  Truck,
  UserCheck,
  Wind,
} from 'lucide-react';

export const CATEGORY_ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Pill,
  Tablets,
  FlaskConical,
  Syringe,
  Droplet,
  Sparkles,
  Wind,
  Bandage,
  Baby,
  HeartPulse,
  Thermometer,
  Package,
  Activity,
  Beaker,
  Box,
  CircleDot,
  ClipboardPlus,
  Cross,
  Eye,
  Hospital,
  ShieldPlus,
  Stethoscope,
  Truck,
  UserCheck,
};

export const CATEGORY_ICON_KEYS = [
  'Pill',
  'Tablets',
  'FlaskConical',
  'Syringe',
  'Droplet',
  'Sparkles',
  'Wind',
  'Bandage',
  'Baby',
  'HeartPulse',
  'Thermometer',
  'Package',
  'Activity',
  'Beaker',
  'Box',
  'CircleDot',
  'ClipboardPlus',
  'Cross',
  'Eye',
  'Hospital',
  'ShieldPlus',
  'Stethoscope',
  'Truck',
  'UserCheck',
];

export function CategoryIcon({
  name,
  className = 'w-4 h-4',
}: {
  name: string;
  className?: string;
}) {
  const IconComp = CATEGORY_ICON_MAP[name] || Package;
  return <IconComp className={className} />;
}
