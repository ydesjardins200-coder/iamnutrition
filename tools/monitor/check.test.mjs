import test from "node:test";
import assert from "node:assert/strict";
import { check, targets } from "./check.mjs";
const [site, api, proxy] = targets({});
const skip = async () => {};
for (const [probe, good, bad] of [
  [site, "<title>I AM NUTRITION</title><h1>Accueil</h1>", "<title>I AM NUTRITION</title>"],
  [api, '{"database": "ok"}', '{"database":"down"}'],
  [proxy, '[{"code":"Sedentary"}]', '{"error":"Sedentary"}']
]) {
  test(probe[0], async () => {
    assert.equal((await check(probe, async () => new Response(good), skip)).attempt, 1);
    assert.equal((await check(probe, async () => new Response(bad), skip)).ok, false);
    assert.equal((await check(probe, async () => new Response(good,{status:503}), skip)).ok, false);
    let calls = 0;
    const result = await check(probe, async () => {
      if (++calls === 1) throw new Error("offline");
      return new Response(good);
    }, skip);
    assert.equal(result.attempt, 2);
  });
}
test("Configuration et contenu illisible", async () => {
  assert.throws(() => targets({ PROD_WEB_URL: "http://example.org" }));
  assert.equal(targets({ PROD_WEB_URL: "https://example.org/" })[2][1], "https://example.org/api/meta/activity-levels");
  assert.equal((await check(api, async () => new Response("<html>"), skip)).ok, false);
  assert.equal((await check(site, async () => { throw new DOMException("", "TimeoutError"); }, skip)).reason, "délai dépassé");
});
