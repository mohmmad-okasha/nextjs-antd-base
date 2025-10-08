import { NextResponse } from "next/server";
import { getCompanyData, getUserData, getUserLanguage, getUserTheme } from "@/lib/api-helpers";

export async function POST(req: Request) {
 
  try {
    const user = await getUserData();
    const company = await getCompanyData();
 
    if (!user || !company) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const {q} = await req.json();
    
    if (q === "logo"){
      return NextResponse.json({
        logo: (company as any).logoUrl 
      });
    }
    else if (q === "language"){
      return NextResponse.json({
        language: await getUserLanguage()
      });
    } else if (q === "theme") {
      return NextResponse.json({
        theme: await getUserTheme(),
      });
    } else if (q === "all"){
      return NextResponse.json({
         user,
         company
      });
    }
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || 'Failed to load' }, { status: 500 });
  }
}
