export type PlanType = 'monthly' | 'quarterly' | 'half_yearly' | 'yearly' | 'custom';

export type MemberStatus =
  | 'active'
  | 'expiring_soon'
  | 'expired'
  | 'pending_payment'
  | 'suspended';

export type PaymentStatus = 'pending' | 'pending_verification' | 'paid' | 'rejected';

export type PaymentMethod = 'upi_qr' | 'cash' | 'bank_transfer' | 'other';

export type GymStatus = 'pending_approval' | 'pending_payment' | 'active' | 'suspended';

export type AccessCodeStatus = 'unused' | 'used' | 'expired' | 'revoked';

export interface Gym {
  id: string;
  name: string;
  slug: string;
  owner_email: string;
  phone: string | null;
  address: string | null;
  is_active: boolean;
  status: GymStatus;
  activated_at?: string | null;
  suspended_reason?: string | null;
  created_at: string;
}

export interface GymSettings {
  id: string;
  gym_id: string;
  upi_id: string | null;
  upi_qr_url: string | null;
  upi_qr_path: string | null;
  logo_url?: string | null;
  logo_path?: string | null;
  cover_photo_url?: string | null;
  cover_photo_path?: string | null;
  payment_instructions: string;
  member_id_prefix: string;
  member_seq: number;
  expiring_soon_days: number;
  currency: string;
}

export interface OwnerProfile {
  id: string;
  gymId: string | null;
  email: string;
  fullName: string;
  role: 'owner' | 'super_admin';
}

export interface AccessCodeRecord {
  id: string;
  status: AccessCodeStatus;
  raw_status: 'unused' | 'used' | 'revoked';
  expires_in_hours: number;
  note: string | null;
  created_at: string;
  expires_at: string;
  redeemed_at: string | null;
  revoked_at: string | null;
  created_by_user: { id: string; full_name: string; email: string } | null;
  redeemed_owner: { id: string; full_name: string; email: string } | null;
  redeemed_gym: {
    id: string;
    name: string;
    slug: string;
    status: GymStatus;
    is_active: boolean;
  } | null;
}

export interface MembershipPlan {
  id: string;
  gym_id?: string;
  name: string;
  description: string | null;
  plan_type: PlanType;
  duration_months: number | null;
  duration_days: number | null;
  price: number;
  is_active: boolean;
  created_at?: string;
}

export interface MembershipRecord {
  id: string;
  plan_id?: string;
  plan_name_snapshot: string;
  fee_snapshot: number;
  start_date: string;
  end_date: string;
  status: MemberStatus | 'cancelled';
  is_renewal: boolean;
  previous_membership_id?: string | null;
  created_at: string;
}

export interface MemberRecord {
  id: string;
  member_code: string;
  full_name: string;
  phone: string;
  email: string | null;
  notes: string | null;
  photo_url?: string | null;
  is_active: boolean;
  current_status: MemberStatus;
  created_at: string;
  memberships?: MembershipRecord[];
  current_membership?: MembershipRecord | null;
}

export interface PaymentRecord {
  id: string;
  member_id: string;
  membership_id: string;
  plan_id: string;
  amount: number;
  payment_method: PaymentMethod;
  utr_number: string | null;
  screenshot_path: string | null;
  screenshot_url?: string | null;
  status: PaymentStatus;
  submission_token?: string;
  submitted_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  notes: string | null;
  created_at: string;
  members?: {
    id: string;
    member_code: string;
    full_name: string;
    phone: string;
    photo_url?: string | null;
  } | null;
  membership_plans?: {
    id?: string;
    name: string;
    plan_type?: PlanType;
  } | null;
  memberships?: {
    id: string;
    start_date: string;
    end_date: string;
    status: string;
    is_renewal: boolean;
  } | null;
}

export interface DashboardOverview {
  stats: {
    total_members: number;
    active_members: number;
    expiring_soon: number;
    expired_members: number;
    pending_payment_members: number;
    suspended_members: number;
    new_this_month: number;
    pending_payments: number;
    pending_verification: number;
    pending_amount: number;
    total_collected: number;
    monthly_collected: number;
  };
  monthly_chart: Array<{ key: string; label: string; collected: number }>;
  status_distribution: Array<{ name: string; value: number; color: string }>;
  expiring_soon_list: Array<{
    id: string;
    end_date: string;
    status: string;
    plan_name_snapshot: string;
    members: { id: string; member_code: string; full_name: string; phone: string } | null;
  }>;
  recent_payments: PaymentRecord[];
  as_of_date: string;
}

export interface AccessSnapshot {
  gym: { id: string; name: string; slug: string } | null;
  member: {
    id: string;
    member_code: string;
    full_name: string;
    current_status: MemberStatus;
    is_active: boolean;
    photo_url?: string | null;
  };
  membership: {
    id: string;
    plan_name: string;
    start_date: string;
    end_date: string;
    status: string;
    payment_status: string;
  } | null;
}

export interface GeneratedAccessQr extends AccessSnapshot {
  token: string;
  expires_at: string;
  ttl_seconds: number;
}

export interface AccessVerifyResponse {
  result: 'granted' | 'denied';
  reason: string;
  message: string;
  log_id: string | null;
  timestamp: string;
  last_access_at: string | null;
  member: {
    id: string;
    full_name: string;
    member_code: string;
    current_status: string;
    photo_url?: string | null;
  } | null;
  membership: {
    id: string;
    plan_name: string;
    start_date: string;
    end_date: string;
    status: string;
    payment_status: string;
  } | null;
}

export interface AccessDeviceRecord {
  id: string;
  device_name: string;
  status: 'active' | 'revoked';
  last_seen_at: string | null;
  created_at: string;
}

export interface AccessLogRecord {
  id: string;
  member_id?: string | null;
  device_id?: string | null;
  result: 'granted' | 'denied';
  reason: string;
  message: string;
  created_at: string;
  member?: {
    id: string;
    full_name: string;
    member_code: string;
    phone?: string;
  } | null;
  device?: {
    id: string;
    device_name: string;
  } | null;
}

export interface AccessLogsResponse {
  stats: {
    entries_today: number;
    granted_today: number;
    denied_today: number;
    expired_attempts_today: number;
    payment_pending_attempts_today: number;
    exits_today?: number;
    currently_inside_estimate?: number;
    exit_tracking_enabled: boolean;
    as_of_date: string;
  };
  peak_hours?: Array<{
    hour: number;
    label: string;
    count: number;
  }>;
  logs: AccessLogRecord[];
}

export interface MemberDashboardPayment {
  id: string;
  amount: number;
  status: PaymentStatus;
  payment_method: PaymentMethod;
  utr_number: string | null;
  submission_token?: string;
  submitted_at: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  plan_name: string;
}

export interface MemberDashboardCheckin {
  id: string;
  result: 'granted' | 'denied';
  reason: string;
  message: string;
  created_at: string;
}

export interface MemberDashboardResponse {
  gym: {
    id: string;
    name: string;
    slug: string;
    phone: string | null;
    address: string | null;
  } | null;
  member: {
    id: string;
    member_code: string;
    full_name: string;
    phone: string;
    email: string | null;
    current_status: MemberStatus;
    is_active: boolean;
    photo_url?: string | null;
    created_at: string | null;
  };
  membership: {
    id: string;
    plan_name: string;
    start_date: string;
    end_date: string;
    status: string;
    payment_status: string;
  } | null;
  open_payment: MemberDashboardPayment | null;
  payments: MemberDashboardPayment[];
  plans: Array<{
    id: string;
    name: string;
    description: string | null;
    plan_type: PlanType;
    duration_months: number | null;
    duration_days: number | null;
    price: number;
  }>;
  attendance?: {
    month_checkins: number;
    current_streak: number;
    total_checkins_60d: number;
    last_checkin_at: string | null;
  };
  recent_checkins: MemberDashboardCheckin[];
}
