import { getCurrentTenant } from "@/lib/tenant";
import { getSession } from "@/lib/session";
import { can } from "@/lib/rbac";
import { listStudents } from "@/lib/repositories/students";
import { studentListQuery } from "@/lib/validators";
import { getSchoolFeatures } from "@/lib/repositories/platform";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const tenant = await getCurrentTenant();
  const features = await getSchoolFeatures(tenant.id);
  if (!features.students) {
    return Response.json(
      { error: "Learner management is disabled." },
      { status: 404, headers: { "cache-control": "no-store" } },
    );
  }
  const session = await getSession(tenant.id);

  if (!session) {
    return Response.json(
      { error: "Unauthorized" },
      { status: 401, headers: { "cache-control": "no-store" } },
    );
  }

  if (!can(session.role, "students:read")) {
    return Response.json(
      { error: "Forbidden" },
      { status: 403, headers: { "cache-control": "no-store" } },
    );
  }

  const url = new URL(request.url);
  const parsed = studentListQuery.safeParse({
    q: url.searchParams.get("q") ?? "",
    page: url.searchParams.get("page") ?? "1",
  });

  if (!parsed.success) {
    return Response.json(
      { error: "Invalid query" },
      { status: 400, headers: { "cache-control": "no-store" } },
    );
  }

  const result = await listStudents(tenant.id, parsed.data);

  return Response.json(
    {
      data: result.rows.map((row) => ({
        id: row.id,
        admissionNo: row.admissionNo,
        firstName: row.firstName,
        lastName: row.lastName,
        status: row.status,
        class: row.schoolClass?.name ?? null,
        guardians: row._count.guardians,
      })),
      meta: { total: result.total, page: result.page, pages: result.pages },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
