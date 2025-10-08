import { NextResponse, NextRequest } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getCompanyData, getDb } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const company: any = await getCompanyData();
    const sub = company.subscription || {};

    // Default to a free trial month if missing
    const now = new Date();
    const periodStart = sub.periodStart ? new Date(sub.periodStart) : now;
    const periodEnd = sub.periodEnd
      ? new Date(sub.periodEnd)
      : new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    return NextResponse.json({
      ...sub, // return subscription object data directly
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to load subscription" },
      { status: 500 }
    );
  }
}

// Demo/administrative endpoint to extend current period by 30 days or set plan/status
export async function POST(req: NextRequest) {
  try {
    const company: any = await getCompanyData();
    const db = await getDb();
    const body = await req.json().catch(() => ({}));
    const { action, plan, status, extendDays = 30 } = body || {};

    const now = new Date();
    const currentEnd = new Date(company?.subscription?.periodEnd || now);
    const baseStart = company?.subscription?.periodStart
      ? new Date(company.subscription.periodStart)
      : now;

    let newSub = { ...(company.subscription || {}) } as any;

    if (action === "extend") {
      const startFrom = currentEnd > now ? currentEnd : now;
      const newEnd = new Date(
        startFrom.getTime() + Number(extendDays) * 24 * 60 * 60 * 1000
      );
      newSub.periodStart = baseStart.toISOString();
      newSub.periodEnd = newEnd.toISOString();
      newSub.status = "active";
    }

    if (plan) newSub.plan = plan;
    if (status) newSub.status = status;

    await db.collection("companies").updateOne(
      { name: company.name },
      {
        $set: {
          plan: plan || company.subscription.plan || newSub.plan || "Free",
          subscription: newSub,
        },
      }
    );

    return NextResponse.json({ ok: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error?.message || "Failed to update subscription" },
      { status: 500 }
    );
  }
}
