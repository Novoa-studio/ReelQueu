import type { Metadata } from "next";
import { RecapView } from "@/components/views/recap-view";

export const metadata: Metadata = { title: "Ma semaine" };

export default function RecapPage() {
  return <RecapView />;
}
