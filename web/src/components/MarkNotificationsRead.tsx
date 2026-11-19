"use client";
// Marks notifications as read shortly after the list was shown (the list itself still shows what was new).
import { useEffect } from "react";
import { markAllRead } from "@/lib/notify/actions";

export function MarkNotificationsRead({ hasUnread }: { hasUnread: boolean }) {
  useEffect(() => {
    if (!hasUnread) return;
    const timer = setTimeout(() => {
      markAllRead();
    }, 1500);
    return () => clearTimeout(timer);
  }, [hasUnread]);
  return null;
}
