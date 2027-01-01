export interface NotificationPreferences {
  kickoffReminders: boolean;
  predictionSettled: boolean;
  streakAtRisk: boolean;
  vipExpiry: boolean;
  newVipTips: boolean;
  newFreeTips: boolean;
  quietHoursEnabled: boolean;
  quietHoursStart: number; // 0-23
  quietHoursEnd: number; // 0-23
  timezone: string; // IANA
}

export interface PushDevice {
  id: string;
  deviceLabel: string | null;
  host: string;
  createdAt: string;
  lastSuccessAt: string | null;
}
