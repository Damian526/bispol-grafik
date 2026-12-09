import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const putMock = vi.fn(async (pathname: string, body: string) => {
  store.set(pathname, body);
  return { pathname };
});
vi.mock("@vercel/blob", () => ({
  put: (...args: [string, string]) => putMock(...args),
  list: async ({ prefix }: { prefix: string }) => ({
    blobs: [...store.keys()].filter((k) => k.startsWith(prefix)).map((pathname) => ({ pathname })),
    hasMore: false,
  }),
  get: async (pathname: string) =>
    store.has(pathname) ? { statusCode: 200, stream: new Response(store.get(pathname)!).body } : null,
}));

const storage = await import("./storage");

beforeEach(() => {
  store.clear();
  putMock.mockClear();
  vi.stubEnv("VERCEL", "1");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "test-token");
  vi.stubEnv("PANEL_PASSWORD", "sekret");
});
afterEach(() => vi.unstubAllEnvs());

describe("saveStatus", () => {
  it("na Vercel wymaga tokenu Blob i hasła", () => {
    expect(storage.saveStatus()).toEqual({ canSave: true, needsPassword: true });

    vi.stubEnv("PANEL_PASSWORD", "");
    expect(storage.saveStatus()).toMatchObject({ canSave: false, needsPassword: false });
    expect(storage.saveStatus().reason).toContain("PANEL_PASSWORD");

    vi.stubEnv("PANEL_PASSWORD", "sekret");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    expect(storage.saveStatus().canSave).toBe(false);
    expect(storage.saveStatus().reason).toContain("BLOB_READ_WRITE_TOKEN");
  });

  it("lokalnie zapisuje na dysk bez wymogu tokenu i hasła", () => {
    vi.stubEnv("VERCEL", "");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("PANEL_PASSWORD", "");
    expect(storage.storageMode()).toBe("disk");
    expect(storage.saveStatus()).toEqual({ canSave: true, needsPassword: false });
  });
});

describe("passwordMatches", () => {
  it("akceptuje tylko dokładne hasło", () => {
    expect(storage.passwordMatches("sekret")).toBe(true);
    expect(storage.passwordMatches("Sekret")).toBe(false);
    expect(storage.passwordMatches("")).toBe(false);
    expect(storage.passwordMatches(undefined)).toBe(false);
    vi.stubEnv("PANEL_PASSWORD", "");
    expect(storage.passwordMatches("")).toBe(false);
  });
});

describe("Blob jako magazyn", () => {
  it("zapisuje prywatny plik z nadpisywaniem pod stałą nazwą", async () => {
    await storage.saveMonth("2027-02.csv", "dzien,zmiana\n1,1\n");
    expect(putMock).toHaveBeenCalledWith("grafik/2027-02.csv", "dzien,zmiana\n1,1\n", {
      access: "private",
      addRandomSuffix: false,
      allowOverwrite: true,
      contentType: "text/csv; charset=utf-8",
    });
    expect(await storage.monthExists("2027-02.csv")).toBe(true);
    expect(await storage.monthExists("2027-03.csv")).toBe(false);
  });

  it("wykrywa też miesiące, które są tylko w repozytorium (csv/)", async () => {
    expect(await storage.monthExists("2026-12.csv")).toBe(true);
  });

  it("miesiąc z Blob dodaje nowe dni i zastępuje cały miesiąc z dysku", async () => {
    store.set("grafik/2027-02.csv", "dzien,zmiana\n1,3\n2,W\n");
    store.set("grafik/2026-12.csv", "dzien,zmiana\n1,W\n"); // zastępuje cały grudzień z csv/
    store.set("grafik/notes.txt", "ignoruj");

    const { schedule } = await storage.loadCurrentWithStorage();
    expect(schedule["2027-02-01"]?.shift).toBe("trzecia zmiana");
    expect(schedule["2027-02-02"]?.shift).toBe("wolne");
    expect(schedule["2026-12-01"]?.shift).toBe("wolne");
    expect(schedule["2026-12-02"]).toBeUndefined(); // dni z dysku zniknęły — miesiąc jest zastąpiony w całości
    expect(schedule["2027-01-10"]).toBeDefined(); // styczeń z csv/ bez zmian
  });

  it("awaria Blob nie psuje grafiku — zostają dane z repozytorium", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    store.set("grafik/2027-02.csv", "to nie jest csv z kolumną zmiana\n1,2\n");
    const { schedule } = await storage.loadCurrentWithStorage();
    expect(schedule["2026-12-01"]).toBeDefined();
    expect(schedule["2027-02-01"]).toBeUndefined();
  });
});
