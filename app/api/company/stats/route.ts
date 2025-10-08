import { NextResponse, NextRequest } from "next/server";
import clientPromise from "@/lib/mongodb";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getToken } from "next-auth/jwt";
import { getDb, getLimitsByPlan } from "@/lib/api-helpers";

export async function GET(req: NextRequest) {
  try {
    const session: any = await getServerSession(authOptions as any);
    let compName = session?.user?.compName as string | undefined;

    const db = await getDb();
    const companies = db.collection("companies");

    // Fallback: if compName missing on session, derive from users collection using userName
    if (!compName) {
      // Fallback: try to read JWT directly
      const token: any = await getToken({ req: req as any, secret: process.env.NEXTAUTH_SECRET });
      compName = token?.compName as string | undefined;

      if (!compName) {
        // Final fallback: derive from users collection using userName from token/session
        let userName = token?.name || session?.user?.name;
        if (!userName) {
          // Try query param as a last resort (useful during initial wiring/debugging)
          userName = req.nextUrl.searchParams.get("userName") || undefined;
          if (!userName) {
            return NextResponse.json({ error: "Unauthorized: no session and no token userName" }, { status: 401 });
          }
        }
        const user = await db.collection("users").findOne(
          { userName },
          { projection: { _id: 0, compName: 1 } }
        );
        compName = user?.compName;
        if (!compName) {
          return NextResponse.json({ error: "Unauthorized: could not resolve compName for user" }, { status: 401 });
        }
      }
    }

    //count files,users and update companies collection
    const filesCount = await db.collection("files").countDocuments({ compName, deletedAt: null });
    const usersCount = await db.collection("users").countDocuments({ compName });
    await companies.updateOne({ name: compName }, { $set: { filesCount, usersCount } });

    //update limits
    const companyData = await companies.findOne({ name: compName });
    const limits = await getLimitsByPlan(companyData?.subscription.plan);
    //await companies.updateOne({ name: compName }, { $set: { usersLimit: limits?.usersLimit, filesLimit: limits?.filesLimit, ocrLimit: limits?.ocrLimit } });

 
    const company = await companies.findOne(
      { name: compName },
      {
        projection: {
          _id: 0,
          name: 1,
          subscription: 1,
          usersCount: 1,
          filesCount: 1,
          ocrCountMonth: 1,
        },
      }
    );

    if (!company) {
      return NextResponse.json({ error: "Company not found" }, { status: 404 });
    }

    return NextResponse.json({
      plan: company.subscription.plan || "Free",
      users: { used: company.usersCount || 0, limit: limits?.usersLimit || 0 },
      files: { used: company.filesCount || 0, limit: limits?.filesLimit || 0 },
      ocr: { used: company.ocrCountMonth || 0, limit: limits?.ocrLimit || 0 },
      name: company.name,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error?.message || "Failed to load stats" }, { status: 500 });
  }
}
