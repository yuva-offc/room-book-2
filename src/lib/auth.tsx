/**
 * Sign-in for an app that keeps its own users (Supabase and Neon have their
 * own). Signing in or out shows on every screen at once, and is kept between
 * visits.
 *
 *   // src/App.tsx: the sign-in page is open to everyone, the rest needs a user
 *   <Routes>
 *     <Route path="/login" element={<Login />} />
 *     <Route path="/*" element={<RequireSignIn><AppShell ...>...</AppShell></RequireSignIn>} />
 *   </Routes>
 *
 *   // the sign-in button on the Login page: on to where they were going
 *   const navigate = useNavigate();
 *   const location = useLocation();
 *   signIn({ name: "Alex Morgan", email: "alex@example.com", role: "admin" });
 *   navigate(location.state?.from ?? "/");
 *
 *   // anywhere: who is signed in (null when nobody is), and signing out
 *   const user = useUser();
 *   <Button onClick={signOut}>Sign out</Button>
 *
 * This decides what the screens show. It is not protection: anyone can change
 * what their own browser stores. When the app has a server, anything private
 * is checked there too.
 */
import type { ReactNode } from "react";
import { Navigate, useLocation } from "react-router-dom";

import { createStore } from "@/lib/store";

export interface User {
  name: string;
  email?: string;
  /** What this person may do, when the app has kinds of user. */
  role?: string;
}

const session = createStore<User | null>("session", () => null);

/** Who is signed in, or null. Redraws when that changes. */
export function useUser(): User | null {
  return session.use();
}

export function signIn(user: User): void {
  session.set(user);
}

export function signOut(): void {
  session.set(null);
}

/** Shows its content only to someone signed in; sends anyone else to /login. */
export function RequireSignIn({ children }: { children: ReactNode }) {
  const user = useUser();
  const location = useLocation();
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <>{children}</>;
}
