/**
 * Dialog to book a room for a date, start time and end time. The server checks
 * every rule and returns the message and the fields to mark.
 *
 *   {formOpen && <BookingForm rooms={rooms} initialDate="2026-01-12" initialRoomId="" initialStart="" onClose={...} onBooked={(date) => ...} />}
 */
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Room } from "@/components/RoomGrid";

export function BookingForm({
  rooms,
  initialDate,
  initialRoomId,
  initialStart,
  onClose,
  onBooked,
}: {
  rooms: Room[];
  initialDate: string;
  initialRoomId: string;
  initialStart: string;
  onClose: () => void;
  onBooked: (date: string) => void;
}) {
  const [roomId, setRoomId] = useState(initialRoomId);
  const [date, setDate] = useState(initialDate);
  const [startTime, setStartTime] = useState(initialStart);
  const [endTime, setEndTime] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setFields([]);
    try {
      const response = await fetch("/api/bookings?action=create", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ roomId, date, startTime, endTime }),
      });
      const data = (await response.json().catch(() => ({}))) as { error?: string; fields?: string[] };
      if (!response.ok) {
        setError(data.error ?? "Could not save the booking. Try again.");
        setFields(data.fields ?? []);
        return;
      }
      onBooked(date);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  const invalid = (field: string) => fields.includes(field);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>New booking</DialogTitle>
          <DialogDescription>Choose a room and a time between 08:00 and 18:00.</DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          {error ? (
            <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </div>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="room">Room</Label>
            <Select value={roomId} onValueChange={setRoomId}>
              <SelectTrigger id="room" aria-invalid={invalid("roomId")}>
                <SelectValue placeholder="Choose a room" />
              </SelectTrigger>
              <SelectContent>
                {rooms.map((room) => (
                  <SelectItem key={room.id} value={room.id}>
                    {room.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="booking-date">Date</Label>
            <Input
              id="booking-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              aria-invalid={invalid("date")}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="start-time">Start time</Label>
              <Input
                id="start-time"
                type="time"
                step={1800}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                aria-invalid={invalid("startTime")}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="end-time">End time</Label>
              <Input
                id="end-time"
                type="time"
                step={1800}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                aria-invalid={invalid("endTime")}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="size-4 animate-spin" /> : null}
              Book room
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
