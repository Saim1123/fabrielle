export type GoogleOAuthEnvironment = {
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

export function getGoogleOAuthEnvironment(environment: NodeJS.ProcessEnv = process.env): GoogleOAuthEnvironment {
  return {
    GOOGLE_CLIENT_ID: environment.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: environment.GOOGLE_CLIENT_SECRET,
  };
}

export function getGoogleOAuthCredentials(environment: GoogleOAuthEnvironment) {
  const clientId = environment.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = environment.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function isGoogleOAuthConfigured(environment: GoogleOAuthEnvironment): boolean {
  return getGoogleOAuthCredentials(environment) !== null;
}
