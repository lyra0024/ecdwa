const ROW_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
const SEATS_PER_ROW = ROW_LETTERS.length;

export interface SeatInfo {
  id: string;
  row: number;
  letter: string;
  occupied: boolean;
}

export function buildSeatLayout(
  totalSeats: number,
  occupiedIds: Set<string>,
): { rows: number; seats: SeatInfo[] } {
  const rowCount = Math.ceil(totalSeats / SEATS_PER_ROW);
  const seats: SeatInfo[] = [];
  let assigned = 0;

  for (let row = 1; row <= rowCount && assigned < totalSeats; row++) {
    for (const letter of ROW_LETTERS) {
      if (assigned >= totalSeats) break;
      const id = `${row}${letter}`;
      seats.push({
        id,
        row,
        letter,
        occupied: occupiedIds.has(id),
      });
      assigned++;
    }
  }

  return { rows: rowCount, seats };
}
