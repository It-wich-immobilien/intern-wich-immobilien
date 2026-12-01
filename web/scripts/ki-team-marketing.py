#!/usr/bin/env python3
# KI-Team Marketing (WICH-7.2): erzeugt web/src/lib/ki-team/marketing.ts aus den Unterlagen von Niclas.
# Nur auf dem Laptop, wenn Niclas neue Karten oder Aufgaben schickt. Braucht Python 3 und Node.
#
#   python3 web/scripts/ki-team-marketing.py \
#     "<KI Agenten>/2-Marketing/KI Agenten" \
#     "<Wich-Intern-Prototyp>/marketing-demo/daten.js" \
#     doku-updates/2026-11-30b.json \
#     web/src/lib/ki-team/marketing.ts
#
# 1. Ordner mit „KI-Assistenten im Marketing.md“ (aus der .docx mit pandoc: pandoc -t gfm --wrap=none … -o ….md);
#    daneben ../Aufgaben/Aufgabenliste Marketing.md (ebenso umgewandelt)
# 2. daten.js der Marketing-Demo (Aufgaben 1–55, freigegeben)
# 3. Doku-Datei mit den Fachwissen-Seiten (für die Links ins Wiki)
# 4. Ziel-Datei
import json, re, subprocess, sys, unicodedata
KA = sys.argv[1]; DEMO = sys.argv[2]; WIKI = sys.argv[3]; OUT = sys.argv[4]
def slug(s):
    s = s.replace("ä","ae").replace("ö","oe").replace("ü","ue").replace("Ä","ae").replace("Ö","oe").replace("Ü","ue").replace("ß","ss")
    s = unicodedata.normalize("NFKD", s).encode("ascii","ignore").decode()
    return re.sub(r"[^a-z0-9]+","-",s.lower()).strip("-")
def clean(s): return re.sub(r"\*\*|\\","",s).strip()
def rows(block):
    out=[]
    for line in block.split("\n"):
        if line.startswith("|") and not re.match(r"^\|[-| ]+\|$", line):
            cells=[clean(c) for c in line.strip().strip("|").split("|")]
            out.append(cells)
    return out[1:]  # drop header
cards_md = open(f"{KA}/KI-Assistenten im Marketing.md", encoding="utf-8").read()
demo = json.loads(subprocess.run(["node","-e","const src=require('fs').readFileSync(process.argv[1],'utf8');const w={};new Function('window',src)(w);process.stdout.write(JSON.stringify(w.D))",DEMO],capture_output=True,text=True,check=True).stdout)
wiki_paths = {p["path"] for p in json.load(open(WIKI, encoding="utf-8"))}
def wiki_of(name):
    p = f"marketing/fachwissen/{slug(name)}"
    return p if p in wiki_paths else None
assistants=[]; owner={}; fw_state={}; card_name={}
for m in re.finditer(r"## Karte \d+ · (\w+) \(KI\) · ([^\n]+)\n(.*?)(?=\n## Karte|\Z)", cards_md, re.S):
    name, etikett, body = m.group(1), m.group(2).strip(), m.group(3)
    front = body.split("**Vorderseite**")[1].split("**Rückseite**")[0]
    back = body.split("**Rückseite**")[1].split("**Aufgaben**")[0]
    tasks = body.split("**Aufgaben**")[1]
    f = {r[0]: r[1] for r in rows(front)}
    b = {r[0]: r[1] for r in rows(back)}
    split = lambda s: [x.strip() for x in s.split(" · ") if x.strip()]
    nrs=[]
    for r in rows(tasks):
        nr=int(r[0]); nrs.append(nr); owner[nr]=name; fw_state[nr]=r[2]; card_name[nr]=r[1]
    assistants.append({
        "id": slug(name), "name": name, "role": etikett,
        "about": f["Zwei Sätze"], "status": f["Stand"],
        "can": split(f["Das kann er" if "Das kann er" in f else "Das kann sie"]),
        "cannot": split(f["Das macht er nicht" if "Das macht er nicht" in f else "Das macht sie nicht"]),
        "mission": b["Auftrag"], "notMission": b["Nicht-Auftrag"], "limits": b["Grenzen"], "access": b["Zugänge"],
        "measure": split(b["Kennzahl und Gegenprobe"]), "edgeTests": split(b["Grenz-Tests vor dem Start"]),
        "tasks": nrs,
    })
# tasks 1-55 from demo, 56-111 from Aufgabenliste
liste = open(f"{KA}/../Aufgaben/Aufgabenliste Marketing.md", encoding="utf-8").read()
tasks={}
for a in demo["aufgaben"]:
    tasks[a["nr"]]={"nr":a["nr"],"name":a["name"],"text":a["satz"],"kind":{"Entscheidung vorbereiten":"entscheidung"}.get(a["art"],a["art"]),"block":a["block"],"knowledge":a["wissen"],"approved":True}
for bm in re.finditer(r"# Block (\d+) – ([^\n]+)\n(.*?)(?=\n# |\Z)", liste, re.S):
    block=re.sub(r"\s*&\s*"," und ",re.sub(r"\s*\(.*\)$","",bm.group(2)).strip())
    for r in rows(bm.group(3)):
        if not r or not r[0].isdigit(): continue
        nr=int(r[0])
        if nr in tasks: continue
        tasks[nr]={"nr":nr,"name":r[1],"text":r[2],"kind":None,"block":block,"knowledge":[],"approved":False}
# Aufgaben, die auf einer Karte stehen, in der Liste aber fehlen oder gestrichen sind (z. B. Nr. 64 bei Hugo, BUG-4):
# aus der Karte übernehmen – Name von der Karte, Bereich wie die Aufgabe davor, „später“
for nr in sorted(owner):
    if nr not in tasks:
        prev=max(n for n in tasks if n < nr)
        tasks[nr]={"nr":nr,"name":card_name[nr],"text":"","kind":None,"block":tasks[prev]["block"],"knowledge":[],"approved":False}
assert sorted(tasks)==list(range(1,112)), [n for n in range(1,112) if n not in tasks]
for nr,t in tasks.items():
    # Namen wie auf den Karten (dort „und“ statt „&“, BUG-2/BUG-3)
    t["name"]=card_name.get(nr) or re.sub(r"\s*&\s*"," und ",t["name"])
    t["assistant"]=slug(owner[nr]) if nr in owner else None
    t["knowledgeState"]=fw_state.get(nr) or ("vorhanden" if t["knowledge"] else "fehlt")
    t["knowledge"]=[{"name":k,"path":wiki_of(k)} for k in t["knowledge"]]
missing=sorted({k["name"] for t in tasks.values() for k in t["knowledge"] if not k["path"]})
ts = f'''// KI-Team Marketing (WICH-7.2) – erzeugt aus den Unterlagen von Niclas, nicht von Hand ändern:
//   „KI-Assistenten im Marketing“ (Stand 29.11.2026): 7 Karten (Vorderseite, Rückseite, Aufgaben)
//   „Aufgaben im Marketing“ Nr. 1–55 (freigegeben, aus der Marketing-Demo vom 30.11.2026)
//   „KI-Aufgabenliste Marketing“ Nr. 56–111 (Entwurf; Nr. 64 ist dort gestrichen, steht aber auf Hugos Karte und wird von dort übernommen)
// Neue Fassung von Niclas → web/scripts/ki-team-marketing.py erneut laufen lassen; Änderungen nachvollziehbar über Git.
// Fachwissen verlinkt auf die Wiki-Seiten unter /wiki/marketing/fachwissen (WICH-7.1); path null = noch keine Seite.

export type TeamTask = {{
  nr: number;
  name: string;
  text: string; // was der KI-Assistent macht (ein Satz)
  kind: "erstellen" | "auswerten" | "entscheidung" | null; // Art nach Blueprint; null = noch offen (Entwurf)
  block: string;
  knowledge: {{ name: string; path: string | null }}[];
  knowledgeState: string; // vorhanden · fehlt · fehlt, zurückgestellt
  approved: boolean; // in der freigegebenen Liste (1–55) = „bereit“; sonst „später“ (nur der Name wird gezeigt, BUG-2/BUG-3)
  assistant: string | null; // id, null = noch keinem KI-Assistenten zugeordnet
}};

export type TeamAssistant = {{
  id: string;
  name: string; // ohne „(KI)“ – angezeigt immer mit agentLabel()
  role: string;
  about: string;
  status: string;
  can: string[];
  cannot: string[];
  mission: string;
  notMission: string;
  limits: string;
  access: string;
  measure: string[];
  edgeTests: string[];
  tasks: number[];
  avatar: string | null; // KI-Porträt unter /public/agenten, null = Platzhalter
}};

export const MARKETING_SOURCE = {{ cards: "29.11.2026", tasks: "30.11.2026" }};
// Die ersten fünf Aufgaben: der Kreis um die Anzeige
export const FIRST_LOOP = [1, 4, 5, 6, 9];

export const MARKETING_TEAM: TeamAssistant[] = {json.dumps([dict(a, avatar=None) for a in assistants], ensure_ascii=False, indent=2)};

export const MARKETING_TASKS: TeamTask[] = {json.dumps([tasks[n] for n in sorted(tasks)], ensure_ascii=False, indent=2)};

export const teamAssistant = (id: string) => MARKETING_TEAM.find((a) => a.id === id) ?? null;
'''
open(OUT,"w",encoding="utf-8").write(ts)
print(len(assistants), [ (a["name"],len(a["tasks"])) for a in assistants]); print("unassigned",[n for n in tasks if tasks[n]["assistant"] is None]); print("missing wiki",missing)
print("kinds",{t["kind"] for t in tasks.values()})
