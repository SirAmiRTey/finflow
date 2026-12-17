import React from 'react';
import {
  ShoppingCart,
  Utensils,
  Car,
  Home,
  Briefcase,
  Laptop,
  Receipt,
  HeartPulse,
  ShoppingBag,
  TrendingUp,
  Landmark,
  Layers,
  Tag,
  Coffee,
  Plane,
  Gift,
  GraduationCap,
  Music,
  Phone,
  Shield,
  Smile,
  Wrench,
  Tv,
  Activity,
  Wallet,
  Banknote,
  Sparkles,
  Film,
  Folder,
  CircleDollarSign,
  Gamepad2,
  Code,
} from 'lucide-react';

export const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  'shopping-cart': ShoppingCart,
  shoppingcart: ShoppingCart,
  utensils: Utensils,
  restaurant: Utensils,
  dining: Utensils,
  car: Car,
  transport: Car,
  home: Home,
  housing: Home,
  briefcase: Briefcase,
  salary: Briefcase,
  laptop: Laptop,
  freelance: Laptop,
  receipt: Receipt,
  bills: Receipt,
  'heart-pulse': HeartPulse,
  heartpulse: HeartPulse,
  health: HeartPulse,
  'shopping-bag': ShoppingBag,
  shoppingbag: ShoppingBag,
  shopping: ShoppingBag,
  bag: ShoppingBag,
  'trending-up': TrendingUp,
  trendingup: TrendingUp,
  investment: TrendingUp,
  landmark: Landmark,
  bank_fee: Landmark,
  layers: Layers,
  other: Layers,
  tag: Tag,
  coffee: Coffee,
  plane: Plane,
  gift: Gift,
  'graduation-cap': GraduationCap,
  graduationcap: GraduationCap,
  music: Music,
  phone: Phone,
  shield: Shield,
  smile: Smile,
  tool: Wrench,
  wrench: Wrench,
  tv: Tv,
  activity: Activity,
  wallet: Wallet,
  banknote: Banknote,
  sparkles: Sparkles,
  film: Film,
  folder: Folder,
  'circle-dollar-sign': CircleDollarSign,
  circledollarsign: CircleDollarSign,
  'gamepad-2': Gamepad2,
  gamepad2: Gamepad2,
  code: Code,
};

interface CategoryIconProps {
  icon?: string | null;
  className?: string;
  defaultIcon?: React.ComponentType<{ className?: string }>;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  className = 'w-4 h-4',
  defaultIcon: DefaultIcon = Folder,
}) => {
  if (!icon) return <DefaultIcon className={className} />;

  const key = icon.toLowerCase().trim().replace(/_/g, '-');
  const IconComponent = ICON_MAP[key] || ICON_MAP[icon.toLowerCase().trim()] || DefaultIcon;

  return <IconComponent className={className} />;
};
