import { betterAuth } from "better-auth";
import { APIError } from "better-auth/api";
import { prismaAdapter } from "@better-auth/prisma-adapter";

import { prisma } from "./prisma";
import { evaluateAuthorization } from "./authorization-policy.mts";
import {
  authorizeInitialGoogleUserCreation,
  getInitialSetupEnvironment,
  getGoogleOAuthCredentials,
} from "./initial-setup.mts";

const googleOAuthCredentials = getGoogleOAuthCredentials(getInitialSetupEnvironment());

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
          let existingUserCount: number;
          try {
            existingUserCount = await prisma.user.count();
          } catch {
            throw APIError.from("INTERNAL_SERVER_ERROR", {
              message: "Authentication could not be completed.",
              code: "AUTHENTICATION_UNAVAILABLE",
            });
          }

          const decision = authorizeInitialGoogleUserCreation({
            user,
            context,
            existingUserCount,
            environment: getInitialSetupEnvironment(),
          });

          if (!decision.ok) {
            throw APIError.from("FORBIDDEN", {
              message: "New account setup is unavailable.",
              code: "INITIAL_SETUP_UNAVAILABLE",
            });
          }

          return { data: decision.data };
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
