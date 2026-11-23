"use client";
// Remembers the list a person was on (Aufgaben & Tickets, Alle, IT-Board, IT-Hilfe, Mein Dashboard) – including tab
// and filters – so the "back" link on a ticket goes exactly there. Cookie "last_list", one day, only this browser.
import { useEffect } from "react";
import { LAST_LIST_COOKIE } from "@/lib/shell/lastList";

export function RememberList() {
  useEffect(() => {
    const value = encodeURIComponent(window.location.pathname + window.location.search);
    document.cookie = `${LAST_LIST_COOKIE}=${value}; path=/; max-age=86400; samesite=lax`;
  }, []);
  return null;
}
