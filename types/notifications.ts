export type NotificationType = "info" | "success" | "warning" | "error";

export interface NotificationDoc {
  _id?: any;
  userId: string; // NextAuth user id (as string)
  compName?: string; // tenant/company segregation
  title: string;
  message?: string;
  url?: string;
  type?: NotificationType;
  createdAt: Date;
  readAt?: Date | null;
  meta?: Record<string, any> | null;
}

export interface GetNotificationsResponse {
  notifications: NotificationDoc[];
  unreadCount: number;
}
