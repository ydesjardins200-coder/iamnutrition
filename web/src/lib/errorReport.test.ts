import { describe, expect, it } from "vitest";
import { toReport } from "./errorReport";

const ORIGIN = "https://iam.test";
const ours = `TypeError: x\n    at r (${ORIGIN}/_next/static/chunks/app/app/page-1a2b3c4d5e6f.js:1:2345)`;
const err = (name: string, message: string, stack = ours) => Object.assign(new Error(message), { name, stack });

describe("toReport", () => {
  it("sends a crash of our own code, without the page's parameters", () => {
    expect(toReport(err("TypeError", "Cannot read properties of undefined (reading 'meals')"), "/app/journal?repas=Lunch#x", ORIGIN))
      .toMatchObject({ kind: "TypeError", message: "Cannot read properties of undefined (reading 'meals')", path: "/app/journal", stack: ours });
  });
  it("stays quiet about the network, refused requests and visitors who leave", () => {
    for (const e of [err("TypeError", "Failed to fetch"), err("TypeError", "Load failed"), err("ApiError", "Erreur 500"), err("AbortError", "The user aborted a request."), err("Error", "Script error.")])
      expect(toReport(e, "/app", ORIGIN)).toBeNull();
  });
  it("stays quiet about extensions, unless one of our pages broke", () => {
    const e = err("TypeError", "boom", "TypeError: boom\n at chrome-extension://abc/content.js:1:1");
    expect(toReport(e, "/app", ORIGIN)).toBeNull();
    expect(toReport(e, "/app", ORIGIN, true)).not.toBeNull();
  });
  it("never sends the content of something thrown that is not an error", () => {
    expect(toReport({ firstName: "Camille", weightKg: 70 }, "/app", ORIGIN, true)).toMatchObject({ kind: "Error", message: "Valeur lancée sans erreur", stack: "" });
    expect(JSON.stringify(toReport("Camille", "/app", ORIGIN, true))).not.toContain("Camille");
  });
});
