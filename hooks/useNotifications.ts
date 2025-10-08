"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NotificationDoc, GetNotificationsResponse } from "@/types/notifications";

export type UseNotificationsOptions = {
  limit?: number;
  page?: number;
  pollMs?: number; // set to 0 to disable polling
};

export function useNotifications(opts: UseNotificationsOptions = {}) {
  const limit = opts.limit ?? 20;
  const pollMs = opts.pollMs ?? 15000; // 15s

  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<number | null>(null);

  const fetchNotifications = useCallback(async (page = 1) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/notifications?limit=${limit}&page=${page}`);
      const data: GetNotificationsResponse & { error?: string } = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to fetch notifications");
      
      setNotifications(prev => page === 1 ? (data.notifications || []) : [...prev, ...(data.notifications || [])]);
      setUnreadCount(data.unreadCount || 0);
      return data.notifications?.length || 0;
    } catch (e) {
      console.error('Failed to fetch notifications:', e);
      return 0;
    } finally {
      setLoading(false);
    }
  }, [limit]);

  const markRead = useCallback(async (id: string) => {
    try {
      await fetch(`/api/notifications`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      // optimistic update
      setNotifications((prev) => prev.map((n) => (n._id?.toString?.() === id || (n as any)._id === id) ? { ...n, readAt: new Date() as any } : n));
      setUnreadCount((c) => Math.max(0, c - 1));
    } catch {}
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await fetch(`/api/notifications/mark-all`, { method: "PATCH" });
      setNotifications((prev) => prev.map((n) => ({ ...n, readAt: new Date() as any })));
      setUnreadCount(0);
    } catch {}
  }, []);

  const refresh = useCallback(async () => {
    return fetchNotifications(1);
  }, [fetchNotifications]);

  useEffect(() => {
    if (opts.page !== undefined) {
      fetchNotifications(opts.page);
    }
  }, [fetchNotifications, opts.page]);

  useEffect(() => {
    if (pollMs && pollMs > 0) {
      timerRef.current = window.setInterval(fetchNotifications, pollMs);
      return () => {
        if (timerRef.current) window.clearInterval(timerRef.current);
      };
    }
  }, [fetchNotifications, pollMs]);

  return {
    notifications,
    unreadCount,
    loading,
    refresh,
    markRead,
    markAllRead,
  };
}
