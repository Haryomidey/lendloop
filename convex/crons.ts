import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();
crons.interval("retry automation messages", { minutes: 1 }, internal.automations.sweep, {});
export default crons;
