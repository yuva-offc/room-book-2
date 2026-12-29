/**
 * The signed-in employee's own bookings, upcoming first. Upcoming bookings can
 * be cancelled after confirming; the server checks ownership and start time.
 *
 *   <Route path="/my-bookings" element={<RequireSignIn><MyBookings /></RequireSignIn>} />
 */
import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarDays, LogOut, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/states/EmptyState";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { useAuth } from "@/lib/auth";

interface MyBooking {
  id: string;
  roomName: string;
  date: string;
  startTime: string;
  endTime: string;
  upcoming: boolean;
}

const MyBookings = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState<MyBooking[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [toCancel, setToCancel] = useState<MyBooking | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const response = await fetch("/api/bookings?action=mine");
      if (!response.ok) throw new Error("load failed");
      const data = (await response.json()) as { bookings: MyBooking[] };
      setBookings(data.bookings);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const confirmCancel = async () => {
    if (!toCancel) return;
    setCancelError(null);
    const response = await fetch("/api/bookings?action=cancel", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id: toCancel.id }),
    });
    if (!response.ok) {
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setCancelError(data.error ?? "Could not cancel the booking. Try again.");
      return;
    }
    setToCancel(null);
    load();
  };

  const onSignOut = async () => {
    await signOut();
    navigate("/signin", { replace: true });
  };

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-semibold">My bookings</h1>
            <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/availability">Availability</Link>
            </Button>
            <Button variant="outline" onClick={onSignOut}>
              <LogOut className="size-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-4 px-4 py-8 sm:px-6">
        {status === "loading" ? <LoadingState variant="table" count={3} /> : null}

        {status === "error" ? (
          <ErrorState message="We could not load your bookings." onRetry={load} />
        ) : null}

        {status === "ready" && bookings.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No bookings yet"
            description="Book a room on the availability page and it will appear here."
            action={
              <Button asChild>
                <Link to="/availability">Go to availability</Link>
              </Button>
            }
          />
        ) : null}

        {status === "ready" && bookings.length > 0 ? (
          <ul className="space-y-3">
            {bookings.map((booking) => (
              <li key={booking.id}>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                    <div className="space-y-1">
                      <p className="font-semibold">{booking.roomName}</p>
                      <p className="text-sm text-muted-foreground">
                        {booking.date} · {booking.startTime}–{booking.endTime}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <Badge variant={booking.upcoming ? "default" : "secondary"}>
                        {booking.upcoming ? "Upcoming" : "Past"}
                      </Badge>
                      {booking.upcoming ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setCancelError(null);
                            setToCancel(booking);
                          }}
                        >
                          <XCircle className="size-4" />
                          Cancel
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        ) : null}
      </main>

      <AlertDialog open={toCancel !== null} onOpenChange={(open) => !open && setToCancel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking?</AlertDialogTitle>
            <AlertDialogDescription>
              {toCancel
                ? `${toCancel.roomName} on ${toCancel.date}, ${toCancel.startTime}–${toCancel.endTime}, will be cancelled.`
                : null}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {cancelError ? <p className="text-sm text-destructive">{cancelError}</p> : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep booking</AlertDialogCancel>
            <AlertDialogAction onClick={confirmCancel}>Cancel booking</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default MyBookings;
