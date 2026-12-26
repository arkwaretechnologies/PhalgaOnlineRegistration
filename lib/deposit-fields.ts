export function parseDepositDate(raw: string): string | null {
  const match = raw.trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ].*)?$/);
  if (!match) return null;
  const date = match[1];
  const [year, month, day] = date.split('-').map((part) => parseInt(part, 10));
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return date;
}

export function parseDepositTime(raw: string): string | null {
  const match = raw.trim().match(/^(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  const hours = parseInt(match[1], 10);
  const minutes = parseInt(match[2], 10);
  const seconds = parseInt(match[3] ?? '00', 10);
  if (hours > 23 || minutes > 59 || seconds > 59) return null;
  return `${match[1]}:${match[2]}:${match[3] ?? '00'}`;
}

export function isMissingDepositSplitColumn(error: { message?: string; code?: string } | null): boolean {
  const message = String(error?.message ?? '').toLowerCase();
  return (
    error?.code === '42703' ||
    error?.code === 'PGRST204' ||
    message.includes('dateofdeposit') ||
    message.includes('timeofdeposit')
  );
}

export function splitDepositWrite(date: string, time: string) {
  return {
    dateofdeposit: date,
    timeofdeposit: time,
  };
}

export function legacyDepositWrite(date: string, time: string) {
  return {
    deposit_datetime: `${date}T${time}`,
  };
}
