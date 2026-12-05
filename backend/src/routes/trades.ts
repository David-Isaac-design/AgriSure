import { createTradeRouter } from "./trade.routes";

// Keep the plural route import as a compatibility entry point for older
// callers. The singular router owns the current Prisma, auth, and validation
// implementation.
export { createTradeRouter };
export default createTradeRouter();
