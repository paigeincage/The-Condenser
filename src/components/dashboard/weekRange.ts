export interface DashboardWeekRange {
  label: string;
  dateTime: string;
}

function isoDate(value: Date): string {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, '0');
  const day = String(value.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getDashboardWeekRange(now = new Date()): DashboardWeekRange {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceMonday = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - daysSinceMonday);

  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  const startMonth = start.toLocaleDateString('en-US', { month: 'short' });
  const endMonth = end.toLocaleDateString('en-US', { month: 'short' });
  const sameMonth =
    start.getFullYear() === end.getFullYear() &&
    start.getMonth() === end.getMonth();
  const sameYear = start.getFullYear() === end.getFullYear();

  let label: string;
  if (sameMonth) {
    label = `${startMonth} ${start.getDate()}–${end.getDate()}`;
  } else if (sameYear) {
    label = `${startMonth} ${start.getDate()}–${endMonth} ${end.getDate()}`;
  } else {
    label = `${startMonth} ${start.getDate()}, ${start.getFullYear()}–${endMonth} ${end.getDate()}, ${end.getFullYear()}`;
  }

  return {
    label,
    dateTime: `${isoDate(start)}/${isoDate(end)}`,
  };
}
