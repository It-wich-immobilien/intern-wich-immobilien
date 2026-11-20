"use client";
// 🌙 / ☀️ in the top bar: switches light ↔ dark mode. Remembered per browser (cookie "theme"),
// so the server can render the right colours straight away (no flashing).
import { useState } from "react";
import { Moon, Sun } from "lucide-react";

export const THEME_COOKIE = "theme";

export function ThemeToggle({ initial, labels }: { initial: "light" | "dark"; labels: { dark: string; light: string } }) {
  const [theme, setTheme] = useState(initial);
  function toggle() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    document.cookie = `${THEME_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
  }
  const label = theme === "dark" ? labels.light : labels.dark;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="rounded-lg p-2 text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
    >
      {theme === "dark" ? <Sun className="h-5 w-5" aria-hidden /> : <Moon className="h-5 w-5" aria-hidden />}
    </button>
  );
}
