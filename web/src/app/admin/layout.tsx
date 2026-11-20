// /admin – admin dashboard. Only for people with the admin role (+ authenticator code).
// The database checks this again in every function.
import type { ReactNode } from "react";
import { getMessages } from "@/i18n/server";
import { getWikiRights } from "@/lib/wiki/permissions";
import { Alert } from "@/components/ui/Alert";
import { AdminTabs } from "@/components/admin/AdminTabs";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const { t } = await getMessages();
  const { isAdmin } = await getWikiRights();
  if (!isAdmin) return <Alert kind="error">{t.wikiEdit.errors.notAllowed}</Alert>;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">🛠 {t.admin.title}</h1>
        <p className="text-sm text-neutral-600">{t.admin.intro}</p>
      </div>
      <AdminTabs
        tabs={[
          { href: "/admin", label: t.admin.tabs.overview },
          { href: "/admin/personen", label: t.admin.tabs.people },
          { href: "/admin/zugriff", label: t.admin.tabs.access },
          { href: "/admin/aktivitaeten", label: t.admin.tabs.activity },
          { href: "/admin/einsicht", label: t.admin.tabs.views },
        ]}
      />
      {children}
    </div>
  );
}
