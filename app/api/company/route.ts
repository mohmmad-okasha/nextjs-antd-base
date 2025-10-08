import { NextResponse } from "next/server";
import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { ObjectId } from "mongodb";
import { getServerSession } from "next-auth";
import { getDb } from "@/lib/api-helpers";

export async function GET(req: Request) {
  const session = await getServerSession(authOptions);
  if ((session?.user as any)?.userType !== "superadmin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const db = await getDb();
    const companies = await db.collection("companies").find({}).toArray();
    return NextResponse.json({ companies });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}

export async function POST(req: Request) {
    const session = await getServerSession(authOptions);
    if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { name, plan, usersLimit, filesLimit } = await req.json();
        if (!name) {
            return NextResponse.json({ error: "Company name is required" }, { status: 400 });
        }

        const db = await getDb();
        await db.collection("companies").insertOne({ name, plan, usersLimit, filesLimit, usersCount: 0, filesCount: 0, createdAt: new Date() });
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function PUT(req: Request) {
    const session = await getServerSession(authOptions);
    if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id, update } = await req.json();
        if (!id || !update) {
            return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
        }

        const db = await getDb();
        const res = await db.collection("companies").updateOne({ _id: new ObjectId(id) }, { $set: update });
        if (res.matchedCount === 0) {
            return NextResponse.json({ error: "Company not found" }, { status: 404 });
        }
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}

export async function DELETE(req: Request) {
    const session = await getServerSession(authOptions);
    if ((session?.user as any)?.userType !== "superadmin") {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    try {
        const { id } = await req.json();
        if (!id) {
            return NextResponse.json({ error: "Missing id" }, { status: 400 });
        }

        const db = await getDb();
        const company = await db.collection("companies").findOne({ _id: new ObjectId(id) });
        if (!company) {
            return NextResponse.json({ error: "Company not found" }, { status: 404 });
        }
        // also delete all users of that company
        await db.collection("users").deleteMany({ compName: company.name });
        await db.collection("companies").deleteOne({ _id: new ObjectId(id) });
        return NextResponse.json({ ok: true });
    } catch (error: any) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }
}