import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, RequireSignIn } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";
import { SidebarUser } from "@/components/layout/SidebarUser";
import { RoomBookLogo } from "@/components/RoomBookLogo";
import { CalendarCheck, CalendarDays } from "lucide-react";
import Availability from "./pages/Availability";
import Index from "./pages/Index";
import MyBookings from "./pages/MyBookings";
import NotFound from "./pages/NotFound";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";

const queryClient = new QueryClient();

const navItems = [
  { label: "Availability", href: "/availability", icon: CalendarDays },
  { label: "My bookings", href: "/my-bookings", icon: CalendarCheck },
];

const Protected = ({ children }: { children: React.ReactNode }) => (
  <RequireSignIn>
    <AppShell
      appName="RoomBook"
      logo={<RoomBookLogo />}
      nav={navItems}
      footer={<SidebarUser />}
    >
      {children}
    </AppShell>
  </RequireSignIn>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner />
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/signin" element={<SignIn />} />
            <Route path="/signup" element={<SignUp />} />
            <Route
              path="/availability"
              element={
                <Protected>
                  <Availability />
                </Protected>
              }
            />
            <Route
              path="/my-bookings"
              element={
                <Protected>
                  <MyBookings />
                </Protected>
              }
            />
            {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
