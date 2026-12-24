import { Activity, KeyRound, LayoutDashboard, Send, Users, Webhook } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ApiPage } from "@/lib/api-client";

export type PageName = "overview" | "keys" | "workspaces" | "destinations" | "events" | "deliveries";

export type Destination = {
  id: string;
  name: string;
  url: string;
  description: string | null;
  status: string;
  createdAt: string;
  updatedAt: string;
};
export type DestinationFeed = ApiPage<Destination>;
export type EventItem = { id: string; eventType: string; createdAt: string; occurredAt?: string | null };
export type DeliveryItem = {
  id: string;
  eventId: string;
  eventType: string;
  destinationName: string;
  status: string;
  attemptCount: number;
  createdAt: string;
};
export type ApiKey = { id: string; name: string; prefix: string; createdAt: string; lastUsedAt?: string | null };
export type CreatedKey = ApiKey & { secret: string; environment: string };
export type ToastMessage = { kind: "success" | "error"; text: string };

export type OverviewData = {
  keys?: ApiKey[];
  keysLoading: boolean;
  keysError?: Error;
  destinations?: DestinationFeed;
  destinationsLoading: boolean;
  destinationsError?: Error;
  events?: ApiPage<EventItem>;
  eventsLoading: boolean;
  eventsError?: Error;
  deliveries?: ApiPage<DeliveryItem>;
  deliveriesLoading: boolean;
  deliveriesError?: Error;
};

export const navItems: { id: PageName; label: string; icon: LucideIcon }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "keys", label: "API keys", icon: KeyRound },
  { id: "workspaces", label: "Workspaces", icon: Users },
  { id: "destinations", label: "Destinations", icon: Webhook },
  { id: "events", label: "Events", icon: Activity },
  { id: "deliveries", label: "Deliveries", icon: Send },
];

export const pageMeta: Record<PageName, { title: string; description: string }> = {
  overview: { title: "Overview", description: "A clear picture of your HookPilot workspace." },
  keys: { title: "API keys", description: "Create and manage credentials for your integrations." },
  workspaces: { title: "Workspaces", description: "Switch workspaces and manage available environments." },
  destinations: { title: "Destinations", description: "Manage the endpoints that receive your webhook events." },
  events: { title: "Events", description: "Publish and inspect events accepted by the active environment." },
  deliveries: { title: "Deliveries", description: "Track delivery attempts and replay failed requests." },
};
