// /admin/animationen – test page for ten small animations (Caleb 21.12.2026). Only admins see it.
// Nothing here changes data; it is for trying them out and deciding where they fit in Wich Intern.
import { getMessages } from "@/i18n/server";
import { Animationen } from "@/components/admin/Animationen";

export default async function AnimationenPage() {
  const { t } = await getMessages();
  const ta = t.admin.anim;
  return (
    <div className="space-y-4">
      <section className="space-y-1">
        <h2 className="text-lg font-semibold">{ta.title}</h2>
        <p className="text-sm text-neutral-600">{ta.intro}</p>
      </section>
      <Animationen t={ta} />
    </div>
  );
}
