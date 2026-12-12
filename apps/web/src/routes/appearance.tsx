import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/appearance")({
  beforeLoad: () => {
    throw redirect({ to: "/settings/personalization" });
  },
});
