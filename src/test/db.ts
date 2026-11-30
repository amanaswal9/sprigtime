import { SprigtimeDB, setDbForTests } from "@/services/database/db";

let counter = 0;

// Give each test its own empty in-memory database (fake-indexeddb).
export async function freshDb(): Promise<SprigtimeDB> {
  const d = new SprigtimeDB(`test-${Date.now()}-${++counter}`);
  await d.open();
  setDbForTests(d);
  return d;
}
