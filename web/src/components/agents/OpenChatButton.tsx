"use client";
// Öffnet das KI-Chatfenster (z. B. auf dem Profil von Felix) – der Chat bleibt beim Seitenwechsel offen.
import { MessageCircle } from "lucide-react";
import { OPEN_CHAT_EVENT } from "@/components/chat/ChatWidget";

export function OpenChatButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.dispatchEvent(new Event(OPEN_CHAT_EVENT))} className="btn btn-primary inline-flex items-center gap-1.5">
      <MessageCircle className="h-4 w-4" aria-hidden /> {label}
    </button>
  );
}
