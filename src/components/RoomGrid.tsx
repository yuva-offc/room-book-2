/**
 * Colour-coded grid of 30-minute slots, one row per room. Free slots open the
 * booking form; booked slots show the owner's name on hover or tap.
 *
 *   <RoomGrid rooms={rooms} bookings={bookings} onFreeSlot={(roomId, time) => ...} />
 */
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface Room {
  id: string;
  name: string;
  capacity: number;
}

export interface DayBooking {
  id: string;
  roomId: string;
  startTime: string;
  endTime: string;
  ownerName: string;
  mine: boolean;
}

function formatMinutes(total: number): string {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

const SLOT_STARTS = Array.from({ length: 20 }, (_, i) => formatMinutes(8 * 60 + i * 30));

export function RoomGrid({
  rooms,
  bookings,
  onFreeSlot,
}: {
  rooms: Room[];
  bookings: DayBooking[];
  onFreeSlot: (roomId: string, startTime: string) => void;
}) {
  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm border bg-card" /> Free
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-primary/25" /> Booked
        </span>
        <span className="flex items-center gap-2">
          <span className="size-3 rounded-sm bg-accent ring-1 ring-primary/40" /> Your booking
        </span>
      </div>

      {rooms.map((room) => (
        <section key={room.id} aria-label={room.name} className="space-y-3">
          <div className="flex items-baseline justify-between gap-4">
            <h3 className="font-semibold">{room.name}</h3>
            <span className="text-sm text-muted-foreground">Seats {room.capacity}</span>
          </div>
          <div className="overflow-x-auto pb-2">
            <div className="min-w-[640px] space-y-1">
              <div className="flex gap-1 text-xs text-muted-foreground">
                {SLOT_STARTS.map((time) => (
                  <span key={time} className="flex-1 whitespace-nowrap">
                    {time.endsWith(":00") && Number(time.slice(0, 2)) % 2 === 0 ? time : ""}
                  </span>
                ))}
              </div>
              <div className="flex gap-1">
                {SLOT_STARTS.map((time) => {
                  const booking = bookings.find(
                    (b) => b.roomId === room.id && b.startTime <= time && time < b.endTime,
                  );
                  const testId = `slot-${room.id}-${time}`;
                  if (!booking) {
                    return (
                      <button
                        key={time}
                        type="button"
                        data-testid={testId}
                        aria-label={`Book ${room.name} at ${time}`}
                        onClick={() => onFreeSlot(room.id, time)}
                        className="h-10 flex-1 rounded-md border bg-card transition-colors hover:border-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      />
                    );
                  }
                  const label = booking.mine ? `${booking.ownerName} (you)` : booking.ownerName;
                  return (
                    <Tooltip key={time}>
                      <TooltipTrigger asChild>
                        <span
                          tabIndex={0}
                          data-testid={testId}
                          aria-label={`${time} booked by ${label}`}
                          className={cn(
                            "h-10 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                            booking.mine ? "bg-accent ring-1 ring-primary/40" : "bg-primary/25",
                          )}
                        />
                      </TooltipTrigger>
                      <TooltipContent>{label}</TooltipContent>
                    </Tooltip>
                  );
                })}
              </div>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
