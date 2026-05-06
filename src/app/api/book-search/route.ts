import { searchProviders } from "@/lib/server/book-search-providers";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() ?? "";

  if (!query) {
    return Response.json({
      resources: [],
    });
  }

  const resources = await searchProviders(query);

  return Response.json({
    resources,
  });
}

