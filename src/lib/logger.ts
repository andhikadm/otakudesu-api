type LogLevel = "info" | "warn" | "error";

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
}

function write(level: LogLevel, message: string, meta?: Record<string, unknown>): void {
  const timestamp = formatDate(new Date());
  const levelUpper = level.toUpperCase();

  let line = "";
  if (meta && typeof meta.method === "string" && typeof meta.path === "string") {
    const { method, path, status, duration_ms, ip, ...rest } = meta;
    const parts = [];
    if (status !== undefined) parts.push(`status: ${status}`);
    if (duration_ms !== undefined) parts.push(`duration: ${duration_ms}ms`);
    if (ip !== undefined) parts.push(`ip: ${ip}`);

    for (const [key, val] of Object.entries(rest)) {
      parts.push(`${key}: ${typeof val === "object" ? JSON.stringify(val) : val}`);
    }

    const resultInfo = parts.join(", ");
    line = `[${levelUpper}][${timestamp}] ${method} | ${path} | ${resultInfo}`;
  } else {
    const parts = [];
    if (meta) {
      for (const [key, val] of Object.entries(meta)) {
        parts.push(`${key}: ${typeof val === "object" ? JSON.stringify(val) : val}`);
      }
    }
    const metaStr = parts.length ? ` | ${parts.join(", ")}` : "";
    line = `[${levelUpper}][${timestamp}] ${message}${metaStr}`;
  }

  if (level === "error") {
    console.error(line);
    return;
  }

  if (level === "warn") {
    console.warn(line);
    return;
  }

  console.log(line);
}

export const logger = {
  info(message: string, meta?: Record<string, unknown>): void {
    write("info", message, meta);
  },
  warn(message: string, meta?: Record<string, unknown>): void {
    write("warn", message, meta);
  },
  error(message: string, meta?: Record<string, unknown>): void {
    write("error", message, meta);
  },
};
