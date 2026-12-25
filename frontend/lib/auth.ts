import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "@better-auth/prisma-adapter";

import { prisma } from "./prisma";
import { evaluateAuthorization } from "./authorization-policy.mts";
import { getGoogleOAuthCredentials, getGoogleOAuthEnvironment } from "./google-oauth.mts";

const googleOAuthCredentials = getGoogleOAuthCredentials(getGoogleOAuthEnvironment());

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: { enabled: false },

  ...(googleOAuthCredentials
    ? { socialProviders: { google: googleOAuthCredentials } }
    : {}),

  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          const contextRecord = typeof context === "object" && context !== null
            ? context as { path?: unknown; body?: { provider?: unknown } }
            : null;
          const isGoogleSignIn = typeof contextRecord?.path === "string"
            && contextRecord.path.endsWith("/sign-in/social")
            && contextRecord.body?.provider === "google";

          if (user.emailVerified === true && isGoogleSignIn) {
            return { data: { ...user, role: "CUSTOMER", isActive: true } };
          }

          throw APIError.from("FORBIDDEN", {
            message: "Customer accounts require a verified Google account.",
            code: "CUSTOMER_ACCOUNT_UNAVAILABLE",
          });
        },
      },
    },
    session: {
      create: {
        before: async (session) => {
          let user;

          try {
            user = await prisma.user.findUnique({
              where: { id: session.userId },
              select: { id: true, role: true, isActive: true },
            });
          } catch {
            throw APIError.from("INTERNAL_SERVER_ERROR", {
              message: "Authentication could not be completed.",
              code: "AUTHENTICATION_UNAVAILABLE",
            });
          }

          const authorization = evaluateAuthorization(session.userId, user);
          if (!authorization.ok) {
            throw APIError.from("UNAUTHORIZED", {
              message: "Authentication failed.",
              code: "AUTHENTICATION_FAILED",
            });
          }
        },
      },
    },
  },

  user: {
    additionalFields: {
      role: {
        type: "string",
        required: false,
        defaultValue: "CUSTOMER",
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
    },
  },
});
