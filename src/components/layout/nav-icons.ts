import {
  CalendarDays,
  Home,
  Map,
  Sparkles,
  SprayCan,
  UsersRound,
  UtensilsCrossed,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export const NAV_ICONS: Record<string, LucideIcon> = {
  dashboard: Home,
  calendar: CalendarDays,
  meals: UtensilsCrossed,
  household: SprayCan,
  finance: Wallet,
  trips: Map,
  family: UsersRound,
  ai: Sparkles,
};
