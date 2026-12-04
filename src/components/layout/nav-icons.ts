import {
  BookUser,
  CalendarDays,
  FileText,
  Home,
  Map,
  ShoppingCart,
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
  shopping: ShoppingCart,
  household: SprayCan,
  finance: Wallet,
  trips: Map,
  documents: FileText,
  contacts: BookUser,
  family: UsersRound,
  ai: Sparkles,
};
