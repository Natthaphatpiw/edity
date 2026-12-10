/** which sign-in methods the server has keys for (server only: reads env) */
export const authMethods = () => ({ google: !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) });
