import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublic = createRouteMatcher(["/"]);

/** Keeps signed-out visitors off the app pages. Data access is decided separately, inside each Convex function. */
export default clerkMiddleware(async (auth, request) => {
  if (!isPublic(request)) await auth.protect();
});

export const config = { matcher: ["/((?!_next|[^?]*\\.(?:css|js|png|jpg|svg|ico|webp|woff2?)).*)", "/(api|trpc)(.*)"] };
