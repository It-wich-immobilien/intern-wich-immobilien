// Porträt eines KI-Agenten mit „KI“-Kennzeichen (WICH-6.7) – damit alle sehen: das ist eine KI, keine Kollegin, kein Kollege.
// Ohne Bild (avatar = null in lib/ai/agents.ts) erscheint ein Platzhalter mit dem Anfangsbuchstaben.
import { agentLabel, type Agent } from "@/lib/ai/agents";

const SIZES = {
  sm: { box: "h-7 w-7", text: "text-xs", badge: "-bottom-1 -right-1.5 px-1 text-[8px]" },
  md: { box: "h-12 w-12", text: "text-base", badge: "-bottom-1 -right-1.5 px-1 text-[9px]" },
  lg: { box: "h-24 w-24", text: "text-3xl", badge: "bottom-0 right-0 px-1.5 text-[11px]" },
};

// Felix/Lena (Agent) und das KI-Team Marketing (WICH-7.2) – es braucht nur Name und Porträt
export function AgentAvatar({ agent, size = "md", label = "KI" }: { agent: Pick<Agent, "name" | "avatar">; size?: keyof typeof SIZES; label?: string }) {
  const s = SIZES[size];
  return (
    <span className={`relative inline-block shrink-0 ${s.box}`}>
      {agent.avatar ? (
        // eslint-disable-next-line @next/next/no-img-element -- kleines statisches Bild aus /public
        <img src={agent.avatar} alt={agentLabel(agent)} className={`${s.box} rounded-full object-cover ring-1 ring-neutral-200`} />
      ) : (
        <span
          className={`grid ${s.box} place-items-center rounded-full border border-dashed border-brand/50 bg-brand/10 font-semibold text-brand ${s.text}`}
          role="img"
          aria-label={agentLabel(agent)}
        >
          {agent.name[0]}
        </span>
      )}
      <span className={`absolute rounded bg-neutral-900 font-bold leading-tight text-white ${s.badge}`} aria-hidden>
        {label}
      </span>
    </span>
  );
}
