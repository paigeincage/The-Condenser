export interface Project {
  id: string;
  userId: string;
  organizationId?: string | null;
  address: string;
  community: string;
  lot: string;
  status: string;
  date: string;
  stage: string;
  startDate: string | null;
  targetDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items?: PunchItem[];
  files?: SourceFile[];
  _count?: { items: number; files: number; communications?: number };
  statusCounts?: { pending: number; wip: number; done: number; na?: number };
  playbook?: {
    id: string;
    templateKey: string;
    scheduleMode: 'weekdays' | 'calendar';
    startDate: string;
  } | null;
}

export const BUILD_STAGES = [
  'Pre-construction', 'Framing', 'Drywall', 'Paint', 'Trim', 'Tile', 'Punch', 'Complete',
] as const;

export interface DashboardFeedItem {
  id: string;
  projectId?: string;
  title: string;
  subtitle?: string;
  timestamp?: string;
  accent?: 'warn' | 'info' | 'success';
}

export interface DashboardSummary {
  heroes: {
    openItems: number;
    priorityItems: number;
    closedThisWeek: number;
    avgDaysOpen: number | null;
    staleItems?: number;
    overdueItems?: number;
    pendingEtaItems?: number;
    recentCommunications?: number;
    activeHomes: number;
    completedThisMonth: number;
    completedThisQuarter: number;
    avgBuildDays: number | null;
  };
  stageData: { stage: string; count: number }[];
  velocity: { month: string; avgDays: number }[];
  punchActivity: { week: string; count: number }[];
  tradeLoad: { name: string; value: number; count: number }[];
  needsAttention: DashboardFeedItem[];
  upcoming: DashboardFeedItem[];
  recentActivity: DashboardFeedItem[];
  hasProjects: boolean;
}

export interface ItemPhotoRef {
  id: string;
  punchItemId: string;
  walkSessionId?: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  captureSource: string;
  confidence?: number | null;
  createdAt: string;
  contentUrl: string;
}

export interface PunchItem {
  id: string;
  projectId: string;
  text: string;
  trade: string;
  assignee: string;
  status: 'pending' | 'wip' | 'done' | 'na';
  priority: 'normal' | 'elevated' | 'hot';
  source: string;
  sourceFileId: string | null;
  location: string;
  notes: string;
  sendDate: string | null;
  dueDate: string | null;
  etaRequestedAt?: string | null;
  etaDate?: string | null;
  etaStatus?: 'none' | 'requested' | 'confirmed';
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  tradeSteps?: TradeStep[];
  photos?: ItemPhotoRef[];
  project?: {
    id: string;
    address: string;
    community: string;
    lot: string;
    stage: string;
    status: string;
  };
}

export interface Contact {
  id: string;
  userId: string;
  organizationId?: string | null;
  name: string;
  email: string;
  phone: string;
  company: string;
  trade: string;
  notes: string;
  preferredChannel: 'email' | 'text' | 'both';
  channelOverrideUntil: string | null;
  createdAt: string;
}

export interface SourceFile {
  id: string;
  projectId: string;
  originalName: string;
  mimeType: string;
  storagePath: string;
  sizeBytes: number;
  pageCount: number | null;
  extractionStatus: 'pending' | 'processing' | 'done' | 'failed';
  extractedItemCount: number;
  createdAt: string;
}

export interface Template {
  id: string;
  name: string;
  type: 'email' | 'text';
  kind?: 'scope' | 'eta_request' | 'followup';
  subject: string;
  body: string;
  isDefault: boolean;
  createdAt: string;
}

export interface CommunicationLog {
  id: string;
  userId: string;
  organizationId?: string | null;
  projectId: string | null;
  trade: string;
  recipientName: string;
  recipientAddress: string;
  channel: 'email' | 'text' | 'copy' | 'share' | 'pdf' | 'print';
  kind: 'scope' | 'eta_request' | 'followup';
  subject: string;
  body: string;
  itemIds: string[];
  photoIds: string[];
  sentAt: string;
  project?: {
    id: string;
    address: string;
    community: string;
    lot: string;
  } | null;
  user?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface OrganizationMember {
  id: string;
  organizationId: string;
  userId: string;
  role: 'owner' | 'admin' | 'member';
  createdAt: string;
  user: {
    id: string;
    name: string;
    email: string;
    company?: string;
    phone?: string;
  };
}

export interface Organization {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  members: OrganizationMember[];
}

export interface TradeStep {
  id: string;
  punchItemId: string;
  trade: string;
  sequence: number;
  status: 'waiting' | 'active' | 'done';
  note: string;
  dueDate: string | null;
  createdAt: string;
}

export interface ExtractedItem {
  text: string;
  trade: string;
  priority: 'normal' | 'elevated' | 'hot';
  location: string | null;
  repaired: boolean;
  extractedPhotos?: Array<{ name: string; url: string }>;
}
