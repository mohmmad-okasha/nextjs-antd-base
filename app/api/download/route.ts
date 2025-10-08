import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const fileUrl = searchParams.get("url");
    const filenameParam = searchParams.get("filename") || "download";

    if (!fileUrl) {
      return NextResponse.json({ error: "Missing url" }, { status: 400 });
    }

    const parsed = new URL(fileUrl, req.nextUrl.origin);
    if (!(parsed.protocol === "http:" || parsed.protocol === "https:")) {
      return NextResponse.json({ error: "Invalid protocol" }, { status: 400 });
    }

    const upstream = await fetch(parsed.toString());
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Failed to fetch file" }, { status: upstream.status || 502 });
    }

    const contentType = upstream.headers.get("content-type") || "application/octet-stream";
    const disposition = `attachment; filename*=UTF-8''${encodeURIComponent(filenameParam)}`;

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": disposition,
        // Prevent caching of proxied downloads by default
        "Cache-Control": "no-store",
      },
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Server error" }, { status: 500 });
  }
}
