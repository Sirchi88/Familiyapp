import { Bath, BedDouble, Baby, Car, CookingPot, DoorOpen, Flower2, Hammer, Home, ListTodo, Monitor, Shirt, Sofa, Sparkles, Sprout, ToyBrick, Trees, Warehouse, Wrench, type LucideIcon } from "lucide-react";

export const KIND_LABELS = {
  task: "Aufgabe",
  cleaning: "Reinigung",
  plants: "Pflanzen",
  maintenance: "Wartung",
  project: "Projekt / Reparatur",
} as const;

export const KIND_ICONS: Record<keyof typeof KIND_LABELS, LucideIcon> = {
  task: ListTodo,
  cleaning: Sparkles,
  plants: Sprout,
  maintenance: Wrench,
  project: Hammer,
};

export const PRIORITY_LABELS = { low: "Niedrig", normal: "Normal", high: "Hoch" } as const;

export const ROOM_ICON_MAP: Record<string, LucideIcon> = {
  home: Home,
  "cooking-pot": CookingPot,
  sofa: Sofa,
  bath: Bath,
  "bed-double": BedDouble,
  "toy-brick": ToyBrick,
  warehouse: Warehouse,
  car: Car,
  "flower-2": Flower2,
  shirt: Shirt,
  monitor: Monitor,
  "door-open": DoorOpen,
  trees: Trees,
  baby: Baby,
};
