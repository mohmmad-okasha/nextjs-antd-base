import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import clientPromise from "@/lib/mongodb";
import { ObjectId } from "mongodb";

// Company document shape (proposed)
// { _id, name, plan, usersLimit, filesLimit, active, activationDate, expiryDate, createdAt, updatedAt }

export async function GET() {
  try {
    const session = await getServerSession(authOptions as any);
    if ((session as any)?.user?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const client = await clientPromise;
    const companies = await client
      .db()
      .collection("companies")
      .find({}, {
        projection: {
          name: 1,
          plan: 1,
          usersLimit: 1,
          filesLimit: 1,
          active: 1,
          activationDate: 1,
          expiryDate: 1,
          usersCount: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      })
      .sort({ name: 1 })
      .toArray();

    return NextResponse.json({ companies });
  } catch (e: any) {
    return NextResponse.json({ companies: [], error: e.message || "Failed" }, { status: 500 });
  }
}

export async function PUT(req: Request) {
  try {
    const session = await getServerSession(authOptions as any);
    if ((session as any)?.user?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    const body = await req.json();
    const { name, plan, usersLimit, filesLimit, activationDate, expiryDate, active } = body || {};

    if (!name) return NextResponse.json({ error: "Missing name" }, { status: 400 });

    const client = await clientPromise;
    const companies = client.db().collection("companies");

    const exists = await companies.findOne({ name });
    if (exists) return NextResponse.json({ error: "Company exists" }, { status: 409 });

    const doc: any = {
      name,
      plan: plan || "free",
      usersLimit: typeof usersLimit === "number" ? usersLimit : 3,
      filesLimit: typeof filesLimit === "number" ? filesLimit : 1000,
      active: typeof active === "boolean" ? active : true,
      activationDate: activationDate ? new Date(activationDate) : null,
      expiryDate: expiryDate ? new Date(expiryDate) : null,
      usersCount: 0,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const res = await companies.insertOne(doc);
    return NextResponse.json({ ok: true, id: res.insertedId });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const session = await getServerSession(authOptions as any);
    if ((session as any)?.user?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { id, update } = body || {};
    if (!id || !update) return NextResponse.json({ error: "Missing fields" }, { status: 400 });

    const client = await clientPromise;
    const companies = client.db().collection("companies");

    const _id = (() => { try { return new ObjectId(id); } catch { return null; } })();
    if (!_id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const setDoc: any = { updatedAt: new Date() };
    if (update.name) setDoc.name = String(update.name);
    if (update.plan) setDoc.plan = String(update.plan);
    if (update.usersLimit !== undefined) setDoc.usersLimit = Number(update.usersLimit);
    if (update.filesLimit !== undefined) setDoc.filesLimit = Number(update.filesLimit);
    if (update.active !== undefined) setDoc.active = !!update.active;
    if (update.activationDate !== undefined) setDoc.activationDate = update.activationDate ? new Date(update.activationDate) : null;
    if (update.expiryDate !== undefined) setDoc.expiryDate = update.expiryDate ? new Date(update.expiryDate) : null;

    const res = await companies.updateOne({ _id }, { $set: setDoc });
    if (res.matchedCount === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getServerSession(authOptions as any);
    if ((session as any)?.user?.userType !== "superadmin") {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await req.json();
    if (!id) return NextResponse.json({ error: "Missing id" }, { status: 400 });

    const _id = (() => { try { return new ObjectId(id); } catch { return null; } })();
    if (!_id) return NextResponse.json({ error: "Invalid id" }, { status: 400 });

    const client = await clientPromise;
    const companies = client.db().collection("companies");

    const res = await companies.deleteOne({ _id });
    if (res.deletedCount === 0) return NextResponse.json({ error: "Not found" }, { status: 404 });

    return NextResponse.json({ ok: true });
  } catch (e: any) {
    return NextResponse.json({ error: e.message || "Failed" }, { status: 500 });
  }
}
