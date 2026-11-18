// /chat – old address of the AI chat: opens the chat window and goes to the wiki.
"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { OPEN_CHAT_EVENT } from "@/components/chat/ChatWidget";

export default function ChatPage() {
  const router = useRouter();
  useEffect(() => {
    window.dispatchEvent(new Event(OPEN_CHAT_EVENT));
    router.replace("/wiki");
  }, [router]);
  return null;
}
