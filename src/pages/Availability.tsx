import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { CalendarPlus, LogOut } from "lucide-react";

import { BookingForm } from "@/components/BookingForm";
import { RoomGrid, type DayBooking, type Room } from "@/components/RoomGrid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ErrorState } from "@/components/states/ErrorState";
import { LoadingState } from "@/components/states/LoadingState";
import { useAuth } from "@/lib/auth";

interface DayResponse {
  weekend: boolean;
  rooms: Room[];
  bookings: DayBooking[];
}

function todayLocal(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const Availability = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [date, setDate] = useState(todayLocal);
  const [day, setDay] = useState<DayResponse | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [form, setForm] = useState<{ roomId: string; startTime: string } | null>(null);

  const load = useCallback(async () => {
    setStatus("loading");
    try {
      const response = await fetch(`/api/bookings?action=day&date=${date}`);
      if (!response.ok) throw new Error("load failed");
      setDay((await response.json()) as DayResponse);
      setStatus("ready");
    } catch {
      setStatus("error");
    }
  }, [date]);

  useEffect(() => {
    load();
  }, [load]);

  const onSignOut = async () => {
    await signOut();
    navigate("/signin", { replace: true });
  };

  const onBooked = (bookedDate: string) => {
    setForm(null);
    setDate(bookedDate);
    if (bookedDate === date) load();
  };

  return (
    <div className="min-h-svh bg-background">
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div>
            <h1 className="text-xl font-semibold">Room availability</h1>
            <p className="text-sm text-muted-foreground">Signed in as {user?.name}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" asChild>
              <Link to="/my-bookings">My bookings</Link>
            </Button>
            <Button onClick={() => setForm({ roomId: "", startTime: "" })}>
              <CalendarPlus className="size-4" />
              New booking
            </Button>
            <Button variant="outline" onClick={onSignOut}>
              <LogOut className="size-4" />
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
        <div className="max-w-xs space-y-2">
          <Label htmlFor="day">Day</Label>
          <Input id="day" type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </div>

        {status === "loading" ? <LoadingState variant="table" count={2} /> : null}

        {status === "error" ? (
          <ErrorState message="We could not load the rooms for this day." onRetry={load} />
        ) : null}

        {status === "ready" && day?.weekend ? (
          <div className="rounded-lg border bg-card px-6 py-12 text-center text-muted-foreground">
            Rooms are not bookable on weekends
          </div>
        ) : null}

        {status === "ready" && day && !day.weekend ? (
          <RoomGrid
            rooms={day.rooms}
            bookings={day.bookings}
            onFreeSlot={(roomId, startTime) => setForm({ roomId, startTime })}
          />
        ) : null}
      </main>

      {form ? (
        <BookingForm
          rooms={day?.rooms ?? []}
          initialDate={date}
          initialRoomId={form.roomId}
          initialStart={form.startTime}
          onClose={() => setForm(null)}
          onBooked={onBooked}
        />
      ) : null}
    </div>
  );
};

export default Availability;
