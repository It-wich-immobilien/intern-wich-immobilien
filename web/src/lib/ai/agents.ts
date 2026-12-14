// KI-Agenten (WICH-6.7): jeder Agent erscheint wie eine Person – Name, KI-Porträt mit „KI“-Kennzeichen, Fähigkeit.
// Texte (Rolle, Fähigkeiten, Grenzen) stehen in i18n/messages unter "agents.<id>".
// Protokoll: Tabelle ai_agent_actions (0039) – nur was der Agent getan hat, keine Gesprächsinhalte.
//
// Bilder liegen in web/public/agenten/ (ohne Anmeldung abrufbar – nur unbedenkliche Bilder):
//   avatar: quadratisches Porträt (512 × 512, JPG) – Liste, Chat, Profil. null = Platzhalter mit Anfangsbuchstaben.
//   photo:  optionales Querformat-Foto (Arbeitsplatz) – oben auf dem Profil.
// Porträts sind KI-generiert; in der App steht immer das „KI“-Kennzeichen daneben.
//
// Im Chat: Antwortet die KI als Agent, beginnt ihre Antwort mit einer Markierung wie [[felix]].
// Der Chat blendet sie aus und zeigt stattdessen Porträt und Name (siehe lib/ai/ticketDraft.ts).

// AUF-6 (09.12.2026): Felix is now called Ingo (KI), Lena is Olivia (KI). The technical ids stay "felix" / "lena"
// (database, protocol, chat markers [[felix]] / [[lena]], addresses) – only the name and the pictures changed.
export const AGENT_IDS = ["felix", "lena"] as const;
export type AgentId = (typeof AGENT_IDS)[number];

export type Agent = {
  id: AgentId;
  name: string;
  avatar: string | null; // Pfad unter web/public, z. B. "/agenten/felix.jpg"; null = Platzhalter
  photo: string | null; // Querformat für das Profil, null = ohne
  since: string; // im Einsatz seit (ISO-Datum)
  ticket: string; // Ticket, unter dem der Agent entwickelt wird
};

export const AGENTS: Record<AgentId, Agent> = {
  felix: { id: "felix", name: "Ingo", avatar: "/agenten/ingo.jpg", photo: "/agenten/ingo-buero.jpg", since: "2026-11-27", ticket: "WICH-6" },
  lena: { id: "lena", name: "Olivia", avatar: "/agenten/olivia.jpg", photo: "/agenten/olivia-buero.jpg", since: "2026-11-27", ticket: "WICH-8" },
};

// Name mit Zusatz „(KI)“ – überall, wo ein KI-Assistent genannt wird (Vorgabe Niclas 30.11.2026: niemand soll ihn für einen Menschen halten)
export const agentLabel = (a: { name: string }) => `${a.name} (KI)`;

export const isAgentId = (v: string): v is AgentId => (AGENT_IDS as readonly string[]).includes(v);

// Address of a profile: the public name (AUF-6, Niclas 06.12.2026: Felix → Ingo, Lena → Olivia). The internal id stays
// (database, logs, chat markers); /ki-team/felix and /ki-team/lena lead to the new address.
export const AGENT_SLUGS: Record<AgentId, string> = { felix: "ingo", lena: "olivia" };
export const agentPath = (id: AgentId) => `/ki-team/${AGENT_SLUGS[id]}`;
export const agentIdFromSlug = (slug: string): AgentId | null =>
  (Object.entries(AGENT_SLUGS).find(([, s]) => s === slug)?.[0] as AgentId | undefined) ?? null;

export const agentMarker = (id: AgentId) => `[[${id}]]`;
