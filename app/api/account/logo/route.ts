import { NextResponse } from "next/server";

import clientPromise from "@/lib/mongodb";
import { getCloudinary } from "@/lib/cloudinary";
import { getCompName, getUserType } from "@/lib/api-helpers";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const compName = await getCompName();
  const userType = await getUserType();
  if (!compName || !userType)
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  if (userType !== "admin")
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const contentType = req.headers.get("content-type") || "";
  if (!contentType.includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "Expected multipart/form-data" },
      { status: 400 }
    );
  }

  try {
    const form = await req.formData();
    const file = form.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "No file" }, { status: 400 });

    let buffer: Buffer;
    if (typeof (file as any)?.arrayBuffer === "function") {
      buffer = Buffer.from(await (file as any).arrayBuffer());
    } else {
      buffer = Buffer.from(await new Response(file as any).arrayBuffer());
    }

    const cloud = getCloudinary();
    if (!cloud)
      return NextResponse.json(
        { error: "Cloudinary not configured" },
        { status: 500 }
      );

    const folder = `${compName}/branding`;
    const publicIdBase = `logo`;

    const uploaded = await new Promise<any>((resolve, reject) => {
      //remove old logo
      cloud.uploader
        .destroy(`${compName}/branding/logo`, (err: any, result: any) => {
          if (err) return reject(err);
        })
        .then(() => {
          const stream = cloud.uploader.upload_stream(
            {
              folder,
              public_id: publicIdBase,
              resource_type: "image",
              overwrite: true,
              invalidate: true,
            },
            (err: any, result: any) => (err ? reject(err) : resolve(result))
          );
          stream.end(buffer);
        });
    });

    const client = await clientPromise;
    await client
      .db()
      .collection("companies")
      .updateOne(
        { name: compName },
        {
          $set: {
            logoPublicId: uploaded.public_id,
            logoUrl: uploaded.secure_url,
          },
        }
      );

    return NextResponse.json({
      ok: true,
      logoUrl: uploaded.secure_url,
      logoPublicId: uploaded.public_id,
    });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Upload failed" },
      { status: 500 }
    );
  }
}
