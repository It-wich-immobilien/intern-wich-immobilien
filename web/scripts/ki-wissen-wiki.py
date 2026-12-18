#!/usr/bin/env python3
# KI-Wissen ins Wiki (WICH-7.1): erzeugt eine doku-updates/*.json aus den Word-Dateien von Niclas
# (Firmenwissen + Fachwissen Marketing). Braucht Python 3 und pandoc. Nur auf dem Laptop.
#
#   python3 web/scripts/ki-wissen-wiki.py "<KI Agenten>" doku-updates/<datum>.json
#
# Ordner wie geliefert: 1-Firmenwissen/*.docx, 2-Marketing/Fachwissen/<Teil>/{Fachwissen …, Festlegungen …}.docx
# LOCKERUNG_FW/LOCKERUNG_FA: Teile mit Änderungen, die Niclas noch nicht durchgesehen hat (Hinweis oben auf der Seite) –
# bei einer neuen Fassung anpassen bzw. leeren.
import json, os, re, subprocess, sys, unicodedata
SRC = sys.argv[1]       # .../KI Agenten
OUT = sys.argv[2]
FW = os.path.join(SRC, "1-Firmenwissen")
FA = os.path.join(SRC, "2-Marketing", "Fachwissen")
# Changed on 30.11. by the "Lockerung" (FA 18), not yet reviewed by Niclas
LOCKERUNG_FW = {"2 Ton und Anrede", "3 Tabus", "4 Gebiete und Leistungen", "Festlegungen Firmenwissen"}
LOCKERUNG_FA = {"Fachwissen Anzeigen bewerten und testen", "Fachwissen Anzeigentexte und Motive", "Fachwissen Grafik und Anzeigenbild",
                "Fachwissen Kampagnen und Budget steuern", "Fachwissen Werbetexten"}

def md(path):
    r = subprocess.run(["pandoc", "-t", "gfm", "--wrap=none", path], capture_output=True, text=True, check=True)
    return r.stdout

def slug(s):
    s = s.replace("ä", "ae").replace("ö", "oe").replace("ü", "ue").replace("Ä", "ae").replace("Ö", "oe").replace("Ü", "ue").replace("ß", "ss")
    s = unicodedata.normalize("NFKD", s).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")

def split_title(text, fallback):
    lines = text.strip("\n").split("\n")
    first = lines[0].strip()
    if first.startswith("# "):
        title = first[2:].strip()
        body = "\n".join(lines[1:]).lstrip("\n")
    else:
        title, body = re.sub(r"^\*\*|\*\*$", "", first).strip() or fallback, "\n".join(lines[1:]).lstrip("\n")
    title = title.replace("\\", "")
    return title, body

def stand(body):
    m = re.search(r"^Stand:?\s*(.*?\d{1,2}\.\d{1,2}\.\d{4})", body, re.M)
    if not m:
        return ""
    d = re.findall(r"\d{1,2}\.\d{1,2}\.\d{4}", m.group(1))
    return d[-1] if d else ""

def header(kind, source, date, lockerung, festlegung=False):
    parts = []
    if festlegung:
        parts.append("> **Festlegungen von Niclas Wich** zu diesem Teil: Entscheidungen und Begründungen. KI-Assistenten laden diese Seite nicht, nur das Wissen auf der Seite darüber.")
    else:
        parts.append(f"> **KI-Status: freigegeben** · {kind} · **Stand:** {date or 'siehe unten'} · festgelegt von Niclas Wich")
    if lockerung:
        parts.append("> **Geändert am 30.11.2026** durch die Lockerung der Anzeigen-Regeln (FA 18). Diese Änderungen hat Niclas noch nicht durchgesehen.")
    parts.append(f"> Quelle: „{source}“ · Ändern nur über **„Änderung vorschlagen“**, Freigabe durch die Geschäftsführung.")
    return "\n>\n".join(parts) + "\n\n"

pages = []
EVERY = ["everyone"]

# ---- KI-Wissen (top) ----
pages.append({"path": "ki-wissen", "title": "KI-Wissen", "parent_path": None, "view_roles": EVERY, "content_md": """**Worum geht es?** Hier liegt das Wissen, mit dem unsere KI-Assistenten arbeiten. Es ist dasselbe Wissen, nach dem auch wir arbeiten: Wer wir sind, wie wir klingen, was tabu ist und wie eine Arbeit gemacht wird. Grundlage ist der Blueprint KI-Assistenten von Niclas (27.11.2026).

## Drei Ebenen
| Ebene | Was dort liegt | Wer ändert |
|---|---|---|
| **1 · Firmenwissen** | Wer wir sind, Ton und Anrede, Tabus, Gebiete und Leistungen, CI-Kurzregeln, Hausordnung für KI-Assistenten | nur die Geschäftsführung |
| **2 · Fachwissen je Bereich** | Wie eine Arbeit gemacht wird: Regeln, Abläufe, Begriffe | die Geschäftsführung gibt frei |
| **3 · Erfahrung** | Freigegebene Lernsätze: was draußen funktioniert hat | der Verantwortliche gibt frei (folgt) |

Bei Widerspruch gilt, was weiter vorn steht: Hausordnung und Firmenwissen, Grenzen auf der Karte des Assistenten, Fachwissen, Aufgabe, Erfahrung, Auftrag im Chat.

## Wo was liegt
- [Firmenwissen](/wiki/ki-wissen/firmenwissen): gilt für jeden KI-Assistenten in jeder Abteilung.
- [Fachwissen Marketing](/wiki/marketing/fachwissen): 26 Teile, je Teil das Wissen und darunter die Festlegungen von Niclas.

## Freigegeben heißt
- Jede Seite trägt oben **KI-Status: freigegeben** mit Stand und Quelle. KI-Assistenten laden nur freigegebene Seiten, und nur die Wissens-Seiten, nicht die Festlegungen.
- **Ändern** geht nur über **„Änderung vorschlagen“**. Bis die Geschäftsführung freigibt, bleibt die alte Fassung gültig. Jede Fassung bleibt im Verlauf sichtbar (Wissen wird nie gelöscht, nur abgelöst).
- Kommt eine neue Word-Fassung von Niclas, wird sie mit dem nächsten Update übernommen. Wurde die Seite inzwischen im Wiki geändert, wird nichts überschrieben: Die neue Fassung wartet unter **Freigaben**.
"""})

# ---- Firmenwissen ----
fw_children = []
for name in ["1 Wer wir sind", "2 Ton und Anrede", "3 Tabus", "4 Gebiete und Leistungen", "5 CI-Kurzregeln", "6 Hausordnung für KI-Assistenten"]:
    title, body = split_title(md(os.path.join(FW, name + ".docx")), name)
    title = re.sub(r"^\d+\s*·\s*", "", title)
    s = slug(re.sub(r"^\d+\s*", "", name))
    path = f"ki-wissen/firmenwissen/{s}"
    fw_children.append((title, path))
    pages.append({"path": path, "title": title, "parent_path": "ki-wissen/firmenwissen", "view_roles": EVERY,
                  "content_md": header("Firmenwissen", name + ".docx", stand(body), name in LOCKERUNG_FW) + body})
title, body = split_title(md(os.path.join(FW, "Festlegungen Firmenwissen.docx")), "Festlegungen Firmenwissen")
pages.append({"path": "ki-wissen/firmenwissen/festlegungen", "title": "Festlegungen Firmenwissen", "parent_path": "ki-wissen/firmenwissen", "view_roles": EVERY,
              "content_md": header("Firmenwissen", "Festlegungen Firmenwissen.docx", stand(body), True, festlegung=True) + body})
pages.insert(1, {"path": "ki-wissen/firmenwissen", "title": "Firmenwissen", "parent_path": "ki-wissen", "view_roles": EVERY,
                 "content_md": "**Worum geht es?** Ebene 1 des Blueprints: der Kern, den jeder KI-Assistent bei jeder Aufgabe lädt. Ändern darf nur die Geschäftsführung.\n\n"
                 + "\n".join(f"{i+1}. [{t}](/wiki/{p})" for i, (t, p) in enumerate(fw_children))
                 + "\n\nDazu: [Festlegungen Firmenwissen](/wiki/ki-wissen/firmenwissen/festlegungen) – Entscheidungen und Begründungen von Niclas.\n"})

# ---- Fachwissen Marketing ----
fa = []
for folder in sorted(os.listdir(FA)):
    d = os.path.join(FA, folder)
    if not os.path.isdir(d):
        continue
    docs = [f for f in os.listdir(d) if f.endswith(".docx")]
    know = [f for f in docs if not f.startswith("Festlegungen")]
    fest = [f for f in docs if f.startswith("Festlegungen")]
    assert len(know) == 1 and len(fest) == 1, (folder, docs)
    title, body = split_title(md(os.path.join(d, know[0])), know[0][:-5])
    title = title.replace("Fachwissen · ", "").replace("Fachwissen ", "").strip()
    s = slug(title)
    path = f"marketing/fachwissen/{s}"
    lock = folder in LOCKERUNG_FA
    fa.append((title, path, stand(body), lock))
    pages.append({"path": path, "title": title, "parent_path": "marketing/fachwissen", "view_roles": EVERY,
                  "content_md": header("Fachwissen Marketing", know[0], stand(body), lock) + body})
    ft, fb = split_title(md(os.path.join(d, fest[0])), fest[0][:-5])
    pages.append({"path": f"{path}/festlegungen", "title": f"Festlegungen · {title}", "parent_path": path, "view_roles": EVERY,
                  "content_md": header("Fachwissen Marketing", fest[0], stand(fb), lock, festlegung=True) + fb})
rows = "\n".join(f"| [{t}](/wiki/{p}) | {d} | {'Lockerung 30.11. noch nicht durchgesehen' if l else 'freigegeben'} |" for t, p, d, l in fa)
idx = next(i for i, p in enumerate(pages) if p["path"].startswith("marketing/fachwissen/"))
pages.insert(idx, {"path": "marketing/fachwissen", "title": "Fachwissen Marketing", "parent_path": "marketing", "view_roles": EVERY,
                   "content_md": "**Worum geht es?** Ebene 2 des Blueprints für das Marketing: wie jede Arbeit gemacht wird. Das [Firmenwissen](/wiki/ki-wissen/firmenwissen) geht immer vor. Unter jedem Teil stehen die Festlegungen von Niclas.\n\n"
                   + f"| Teil | Stand | Status |\n|---|---|---|\n{rows}\n\n"
                   + "Seit 30.11.2026 gilt für Anzeigen die Regel **FA 18 · Was in Anzeigen erlaubt ist** (Teil „Anzeigentexte und Anzeigenmotive“). Die dadurch geänderten Teile sind oben markiert.\n"})
json.dump(pages, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print(len(pages), "pages")
for p in pages[:12]: print(p["path"], "|", p["title"], "|", len(p["content_md"]))
print("...")
for p in pages[-4:]: print(p["path"], "|", p["title"])
