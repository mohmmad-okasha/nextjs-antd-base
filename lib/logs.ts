import clientPromise from "@/lib/mongodb";
import { authOptions } from "@/lib/auth";
import { getServerSession } from "next-auth";

export async function saveLog(
  action?: string,
  details?: any,
  userName?: string,
  compName?: string,
 ) {
  try {
    const session = await getServerSession(authOptions);
    const user = session?.user as any;

    const client = await clientPromise;
    const logsCollection = client.db().collection("logs");
    await logsCollection.insertOne({
      userName: userName || user?.name,
      compName: compName || user?.compName,
      action,
      details,
      timestamp: new Date(),
    });
  } catch (error) {
    console.error("Failed to save log:", error);
  }
}
