// /wiki → start page of the documentation
import { redirect } from "next/navigation";

export default function WikiIndex() {
  redirect("/wiki/start");
}
