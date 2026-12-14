import {
  Accessibility,
  BadgeIndianRupee,
  BedDouble,
  BookOpenCheck,
  BookOpenText,
  Brain,
  CalendarClock,
  CalendarPlus,
  ClipboardCheck,
  GraduationCap,
  Hospital,
  MessagesSquare,
  ShoppingBasket,
  Stethoscope,
  TimerReset,
  UsersRound,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react";

const SERVICE_ICONS = new Map<string, LucideIcon>([
  ["student-counselling", MessagesSquare],
  ["peer-connection", UsersRound],
  ["exam-wellbeing", Brain],
  ["academic-support", GraduationCap],
  ["study-skills", BookOpenCheck],
  ["assessment-guidance", ClipboardCheck],
  ["accessibility-support", Accessibility],
  ["accessible-learning-materials", BookOpenText],
  ["exam-accommodations", TimerReset],
  ["campus-health", Stethoscope],
  ["clinic-access", Hospital],
  ["medical-leave-support", CalendarPlus],
  ["food-and-housing", ShoppingBasket],
  ["meal-support", Utensils],
  ["hostel-and-housing", BedDouble],
  ["emergency-fee-relief", BadgeIndianRupee],
  ["learning-continuity-grant", Wallet],
  ["fee-extension", CalendarClock],
]);

export function serviceIcon(slug: string | undefined, fallback: LucideIcon): LucideIcon {
  return SERVICE_ICONS.get(slug ?? "") ?? fallback;
}
