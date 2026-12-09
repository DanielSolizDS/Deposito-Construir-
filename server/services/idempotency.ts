import crypto from "node:crypto";
import type { AuthRequest } from "../auth.ts";

function canonical(value: unknown): string {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object") {
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map(
          (key) =>
            JSON.stringify(key) +
            ":" +
            canonical((value as Record<string, unknown>)[key]),
        )
        .join(",") +
      "}"
    );
  }
  return JSON.stringify(value) ?? "null";
}

export function requestIdentity(
  req: AuthRequest,
  scope: string,
): { key: string; hash: string } {
  const raw = String(req.headers["idempotency-key"] || "").trim();
  if (raw.length > 128 || (raw && !/^[\w.-]+$/.test(raw)))
    throw new Error("Chave de idempotência inválida.");
  const actor = req.user ? `user:${req.user.id}` : "guest";
  return {
    key: raw
      ? crypto
          .createHash("sha256")
          .update(`${scope}:${actor}:${raw}`)
          .digest("hex")
      : "",
    hash: crypto.createHash("sha256").update(canonical(req.body)).digest("hex"),
  };
}
