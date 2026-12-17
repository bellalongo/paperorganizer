import { redirect } from "next/navigation";

/** "My annotations" is now part of "My papers". */
export default function AnnotationsPage() {
  redirect("/papers?filter=annotated");
}
