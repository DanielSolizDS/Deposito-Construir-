let apiBase: string | null = "";
export function configureApiBase(value: string | null): void {
  if (value === null) {
    apiBase = null;
    return;
  }
  if (!value) {
    apiBase = "";
    return;
  }
  const parsed = new URL(value);
  if (
    (parsed.protocol !== "https:" &&
      !(
        parsed.protocol === "http:" &&
        ["localhost", "127.0.0.1"].includes(parsed.hostname)
      )) ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== "/"
  )
    throw new Error(
      "Informe a URL HTTPS do servidor, sem caminho, senha ou parâmetros.",
    );
  apiBase = parsed.origin;
}
export function getApiBase() {
  return apiBase;
}

let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function getAuthToken(): string | null {
  return inMemoryToken;
}

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  if (apiBase === null)
    throw new Error(
      "Configure o servidor nas configurações para usar a integração online.",
    );
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (inMemoryToken) {
    headers["Authorization"] = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(apiBase + url, {
    ...options,
    headers,
    credentials: "include",
  });

  const contentType = res.headers.get("content-type") || "";
  const data = contentType.includes("application/json")
    ? await res.json()
    : await res.text();

  if (!res.ok) {
    const errMsg =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: string }).error)
        : `Erro ${res.status}`;
    const err = new Error(errMsg) as Error & {
      status?: number;
      payload?: unknown;
    };
    err.status = res.status;
    err.payload = data;
    throw err;
  }

  return data as T;
}
