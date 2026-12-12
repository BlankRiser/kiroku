import { createAuthClient } from "better-auth/react";

import { getServerUrl } from "@/lib/runtime-env";

export const authClient = createAuthClient({
  baseURL: getServerUrl(),
});
