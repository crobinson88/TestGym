import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { syncEngine } from "@/lib/sync";

export function SyncProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const userId = session?.user?.id ?? null;

  // Keyed on the user, not the session object: every token refresh hands back a
  // new session, which would otherwise tear sync down and start it again.
  useEffect(() => {
    if (!userId) return;
    void syncEngine.start();
    return () => {
      void syncEngine.stop();
    };
  }, [userId]);

  return <>{children}</>;
}
