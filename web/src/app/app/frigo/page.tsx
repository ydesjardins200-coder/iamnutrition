import { redirect } from "next/navigation";

/** "Mon frigo" was removed from the app (plan du revamp, December 2026): old links go to Today. */
export default function FridgeRemoved() {
  redirect("/app");
}
