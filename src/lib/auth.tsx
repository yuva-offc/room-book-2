/**
 * Sign-in for the app's own employees. The server keeps the session in a
 * cookie; this file asks the server who is signed in and offers sign-in,
 * sign-up and sign-out to the screens.
 *
 *   // src/App.tsx: wrap the app once, guard the pages that need a user
 *   <AuthProvider>
 *     <Route path="/signin" element={<SignIn />} />
 *     <Route path="/availability" element={<RequireSignIn><Index /></RequireSignIn>} />
 *   </AuthProvider>
 *
 *   const user = useUser();          // null when nobody is signed in
 *   const { signIn, signOut } = useAuth();
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { LoadingState } from "@/components/states/LoadingState";

export interface User {
  id: string;
  name: string;
  email: string;
}

export class AuthError extends Error {
  fields: string[];
  constructor(message: string, fields: string[] = []) {
    super(message);
    this.fields = fields;
  }
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

async function call(action: string, method: "GET" | "POST", body?: unknown) {
  const response = await fetch(`/api/auth?action=${action}`, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as {
    user?: User | null;
    error?: string;
    fields?: string[];
  };
  if (!response.ok) {
    throw new AuthError(data.error ?? "Something went wrong. Try again.", data.fields);
  }
  return data;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    call("me", "GET")
      .then((data) => setUser(data.user ?? null))
      .catch(() => setUser(null))
      .finally(() => setLoading(false));
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    const data = await call("signin", "POST", { email, password });
    setUser(data.user ?? null);
  }, []);

  const signUp = useCallback(async (name: string, email: string, password: string) => {
    const data = await call("signup", "POST", { name, email, password });
    setUser(data.user ?? null);
  }, []);

  const signOut = useCallback(async () => {
    await call("signout", "POST");
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ user, loading, signIn, signUp, signOut }),
    [user, loading, signIn, signUp, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Who is signed in, or null. */
export function useUser(): User | null {
  return useAuth().user;
}

/** Shows its content only to someone signed in; sends anyone else to /signin. */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <LoadingState variant="list" count={3} />;
  if (!user) {
    return <Navigate to="/signin" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
