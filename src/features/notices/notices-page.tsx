import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { Card, CardHeader, PageHeader, EmptyState, Badge } from "@/components/ui";
import {
  AddNoticeForm,
  EditNoticeForm,
  ToggleNoticeForm,
  DeleteNoticeForm,
} from "./notice-forms";

export default async function NoticesPage() {
  await requirePermission("notice:manage");

  const notices = await db.campusNotice.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });

  return (
    <div>
      <PageHeader
        title="Campus notices"
        subtitle="Short informative reminders shown above the homepage hero"
      />

      <Card className="mb-6">
        <CardHeader
          title="Add notice"
          subtitle="Plain text only — visitors read it at a glance, no link needed."
        />
        <div className="p-5">
          <AddNoticeForm />
        </div>
      </Card>

      {notices.length === 0 ? (
        <Card>
          <EmptyState
            title="No notices"
            hint="Add a notice to show it at the top of the public homepage."
          />
        </Card>
      ) : (
        <Card>
          <CardHeader title={`${notices.length} notice${notices.length === 1 ? "" : "s"}`} />
          <ul className="divide-y divide-[var(--border)]">
            {notices.map((notice) => (
              <li
                key={notice.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <EditNoticeForm id={notice.id} text={notice.text} />
                  <div className="mt-2">
                    <Badge tone={notice.isActive ? "green" : "gray"}>
                      {notice.isActive ? "Shown on homepage" : "Hidden"}
                    </Badge>
                  </div>
                </div>
                <div className="flex items-start gap-1.5">
                  <ToggleNoticeForm id={notice.id} isActive={notice.isActive} />
                  <DeleteNoticeForm id={notice.id} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
