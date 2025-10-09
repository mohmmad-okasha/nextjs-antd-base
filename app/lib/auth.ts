import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import { MongoDBAdapter } from "@next-auth/mongodb-adapter";
import clientPromise from "@/lib/mongodb";
import { saveLog } from "@/lib/logs";
import { compare } from "bcryptjs";
 
export const authOptions: NextAuthOptions = {
  adapter: MongoDBAdapter(clientPromise),
  providers: [
    CredentialsProvider({
      name: "Credentials",
      credentials: {
        userName: { label: "Username", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials?.userName || !credentials.password) {
          return null;
        }
        const client = await clientPromise;
        const usersCollection = client.db().collection("users");
        
        // Find user by the exact username provided from the login form
        const user = await usersCollection.findOne({ userName: credentials.userName.toLowerCase() });
        
        if (!user) {
            return null; // User not found
        }

        const isValid = await compare(credentials.password, user.password);

        if (!isValid) {
            return null; // Password does not match
        }

        // Return the user object in the format NextAuth expects
        return {
          id: user._id.toString(),
          email: user.email,
          name: user.userName,
          userType: (user as any).userType || "entry",
          compName: (user as any).compName || "",
        };
      },
    }),
  ],
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }: any) {
      if (user) {
        token.userType = (user as any).userType || token.userType || "entry";
        token.compName = (user as any).compName || token.compName || "";
        // persist user id for APIs that need it
        token.userId = (user as any).id || token.userId || token.sub;
      }
      return token;
    },
    async session({ session, token }: any) {
      if (session?.user) {
        (session.user as any).userType = token.userType || "entry";
        (session.user as any).compName = token.compName || "";
        // expose id on session.user for client and server handlers
        (session.user as any).id = (token as any).userId || (token as any).sub || "";
      }
      return session;
    },
  },
  events: {
    async signIn({ user, account }: any) {
      try {
        const userName = (user as any)?.name || (user as any)?.userName;
        if (userName) await saveLog("Login",{},userName,user?.compName);
        // After successful login, trigger an expiry scan for the user's company
        const compName = (user as any)?.compName || "";
         
      } catch {}
    },
    async signOut({ session, token }: any) {
      try {
        const userName = (session as any)?.user?.name || (token as any)?.name;
        if (userName) await saveLog("Logout",{} );
      } catch {}
    },
  },
  debug: process.env.NODE_ENV !== "production",
  pages: {
    signIn: "/login",
    signOut: "/login",
    error: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET,
};
