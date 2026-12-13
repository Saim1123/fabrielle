import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "@better-auth/prisma-adapter";

import { prisma } from "./prisma";
import { evaluateAuthorization } from "./authorization-policy.mts";

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: "postgresql",
  }),

  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
  },

  databaseHooks: {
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
