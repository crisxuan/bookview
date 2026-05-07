import { fetchBookFullText } from "@/lib/server/book-fetch";
import { type BookResource } from "@/lib/book-resources";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  let payload: { resource?: BookResource };

  try {
    payload = (await request.json()) as { resource?: BookResource };
  } catch {
    return Response.json(
      { error: "请求体必须是 JSON。" },
      { status: 400 },
    );
  }

  const resource = payload.resource;
  if (!resource || typeof resource.id !== "string" || typeof resource.title !== "string") {
    return Response.json(
      { error: "缺少 resource 字段。" },
      { status: 400 },
    );
  }

  try {
    const fetched = await fetchBookFullText(resource);
    if (!fetched) {
      return Response.json({ status: "unavailable" }, { status: 200 });
    }

    return Response.json({ status: "ok", book: fetched });
  } catch (error) {
    console.warn("[book-fetch] failed", error);
    return Response.json(
      {
        status: "error",
        error: error instanceof Error ? error.message : "全文抓取失败。",
      },
      { status: 200 },
    );
  }
}
