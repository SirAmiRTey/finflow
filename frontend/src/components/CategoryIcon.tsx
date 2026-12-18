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
  Cigarette,
  Fuel,
  Bus,
  Pill,
  Shirt,
  Dumbbell,
  BookOpen,
  Zap,
  Stethoscope,
} from 'lucide-react';

export type CategoryIconComponent = React.ComponentType<{ className?: string }>;

export const ICON_MAP: Record<string, CategoryIconComponent> = {
  'shopping-cart': ShoppingCart,
  shoppingcart: ShoppingCart,
  groceries: ShoppingCart,
  utensils: Utensils,
  restaurant: Utensils,
  dining: Utensils,
  food: Utensils,
  car: Car,
  transport: Car,
  taxi: Car,
  snapp: Car,
  home: Home,
  housing: Home,
  rent: Home,
  briefcase: Briefcase,
  salary: Briefcase,
  laptop: Laptop,
  freelance: Laptop,
  tech: Laptop,
  receipt: Receipt,
  bills: Receipt,
  utilities: Receipt,
  'heart-pulse': HeartPulse,
  heartpulse: HeartPulse,
  health: HeartPulse,
  medical: HeartPulse,
  'shopping-bag': ShoppingBag,
  shoppingbag: ShoppingBag,
  shopping: ShoppingBag,
  bag: ShoppingBag,
  'trending-up': TrendingUp,
  trendingup: TrendingUp,
  investment: TrendingUp,
  landmark: Landmark,
  bank_fee: Landmark,
  'bank-fee': Landmark,
  layers: Layers,
  other: Layers,
  tag: Tag,
  coffee: Coffee,
  cafe: Coffee,
  plane: Plane,
  travel: Plane,
  gift: Gift,
  'graduation-cap': GraduationCap,
  graduationcap: GraduationCap,
  education: GraduationCap,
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
  income: Banknote,
  sparkles: Sparkles,
  film: Film,
  entertainment: Film,
  folder: Folder,
  'circle-dollar-sign': CircleDollarSign,
  circledollarsign: CircleDollarSign,
  'gamepad-2': Gamepad2,
  gamepad2: Gamepad2,
  code: Code,
  software: Code,
  cigarette: Cigarette,
  smoking: Cigarette,
  fuel: Fuel,
  bus: Bus,
  pill: Pill,
  shirt: Shirt,
  dumbbell: Dumbbell,
  'book-open': BookOpen,
  bookopen: BookOpen,
  zap: Zap,
  stethoscope: Stethoscope,
};

const KEYWORD_ICON_RULES: ReadonlyArray<readonly [readonly string[], CategoryIconComponent]> = [
  [['smoking', 'smoke', 'cigarette', 'tobacco', 'vape', 'سیگار', 'دخانیات', 'قلیان'], Cigarette],
  [['cafe', 'coffee', 'espresso', 'tea', 'کافه', 'قهوه', 'چای'], Coffee],
  [['grocer', 'market', 'supermarket', 'hyper', 'سوپرمارکت', 'هایپر', 'خواربار', 'میوه', 'نان'], ShoppingCart],
  [['food', 'restaurant', 'dining', 'lunch', 'dinner', 'breakfast', 'fastfood', 'غذا', 'رستوران', 'ناهار', 'شام', 'صبحانه', 'فست'], Utensils],
  [['fuel', 'petrol', 'gasoline', 'بنزین', 'سوخت'], Fuel],
  [['bus', 'metro', 'subway', 'train', 'transit', 'مترو', 'اتوبوس', 'قطار'], Bus],
  [['transport', 'snapp', 'tapsi', 'taxi', 'uber', 'car', 'ride', 'اسنپ', 'تپسی', 'تاکسی', 'حمل', 'ماشین', 'خودرو'], Car],
  [['cloth', 'shirt', 'fashion', 'apparel', 'لباس', 'پوشاک'], Shirt],
  [['shop', 'mall', 'store', 'خرید', 'فروشگاه'], ShoppingBag],
  [['pharmacy', 'drug', 'medicine', 'pill', 'دارو', 'قرص'], Pill],
  [['health', 'medical', 'doctor', 'clinic', 'hospital', 'dental', 'پزشک', 'درمان', 'سلامت', 'دندان', 'بیمارستان'], HeartPulse],
  [['electric', 'power', 'برق'], Zap],
  [['bill', 'util', 'water', 'internet', 'telecom', 'قبض', 'قبوض', 'اینترنت', 'شارژ', 'آب', 'گاز'], Receipt],
  [['rent', 'home', 'house', 'housing', 'apartment', 'اجاره', 'خانه', 'مسکن'], Home],
  [['gym', 'fitness', 'sport', 'workout', 'ورزش', 'باشگاه'], Dumbbell],
  [['game', 'gaming', 'بازی', 'گیم'], Gamepad2],
  [['entertain', 'cinema', 'movie', 'film', 'سرگرمی', 'سینما', 'فیلم'], Film],
  [['music', 'spotify', 'موسیقی', 'آهنگ'], Music],
  [['tech', 'software', 'subscription', 'saas', 'laptop', 'code', 'تکنولوژی', 'نرم‌افزار', 'نرم افزار', 'اشتراک', 'لپ‌تاپ'], Laptop],
  [['phone', 'mobile', 'موبایل', 'تلفن'], Phone],
  [['travel', 'flight', 'hotel', 'trip', 'سفر', 'مسافرت', 'پرواز', 'هتل', 'بلیط'], Plane],
  [['edu', 'school', 'univ', 'course', 'book', 'آموزش', 'دانشگاه', 'کتاب', 'دوره', 'کلاس'], GraduationCap],
  [['gift', 'present', 'charity', 'donate', 'هدیه', 'کادو', 'خیریه'], Gift],
  [['repair', 'maint', 'service', 'تعمیر', 'سرویس'], Wrench],
  [['invest', 'stock', 'crypto', 'gold', 'سرمایه', 'بورس', 'طلا', 'ارز'], TrendingUp],
  [['bank', 'fee', 'commission', 'بانک', 'کارمزد'], Landmark],
  [['salary', 'income', 'wage', 'payroll', 'freelance', 'حقوق', 'درآمد', 'دستمزد', 'پاداش'], Briefcase],
];

const GENERIC_ICON_KEYS = new Set(['', 'folder', 'default']);

export function resolveCategoryIcon(
  icon?: string | null,
  name?: string | null,
  defaultIcon: CategoryIconComponent = Folder
): CategoryIconComponent {
  const rawIcon = (icon || '').trim();
  const normalizedIcon = rawIcon.toLowerCase().replace(/_/g, '-');

  if (normalizedIcon && !GENERIC_ICON_KEYS.has(normalizedIcon)) {
    const direct = ICON_MAP[normalizedIcon] || ICON_MAP[rawIcon.toLowerCase()];
    if (direct) return direct;
  }

  const haystack = `${rawIcon} ${name || ''}`.toLowerCase().trim();
  if (haystack) {
    for (const [keywords, IconComp] of KEYWORD_ICON_RULES) {
      for (const kw of keywords) {
        if (haystack.includes(kw)) {
          return IconComp;
        }
      }
    }
  }

  if (normalizedIcon === 'folder') {
    return Folder;
  }

  return defaultIcon;
}

interface CategoryIconProps {
  icon?: string | null;
  name?: string | null;
  className?: string;
  defaultIcon?: CategoryIconComponent;
}

export const CategoryIcon: React.FC<CategoryIconProps> = ({
  icon,
  name,
  className = 'w-4 h-4',
  defaultIcon = Folder,
}) => {
  const IconComponent = resolveCategoryIcon(icon, name, defaultIcon);
  return <IconComponent className={className} />;
};
