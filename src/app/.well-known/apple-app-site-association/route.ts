import { connection } from "next/server";

/** the links that open in the iPhone app when it is installed. 404 until APPLE_TEAM_ID is set */
export async function GET() {
  await connection(); // read the variable when asked, not at build time
  const team = process.env.APPLE_TEAM_ID?.trim() ?? "";
  if (!/^[A-Z0-9]{10}$/.test(team)) return new Response(null, { status: 404 });
  return Response.json({
    applinks: {
      details: [
        {
          appIDs: [`${team}.com.edity.app`],
          components: [
            ...["/deal/?*", "/review/?*", "/m/?*", "/orders/?*", "/jobs/?*", "/templates/?*"].map((path) => ({ "/": path })),
            // an invite from a friend
            { "/": "/auth/sign-up", "?": { ref: "?*" } },
          ],
        },
      ],
    },
  });
}
