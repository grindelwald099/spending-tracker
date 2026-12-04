import type { Metadata } from "next";
import { ExportHub } from "@/components/cloud/ExportHub";

export const metadata: Metadata = { title: "Export Hub" };

export default function ExportsPage() {
  return <ExportHub />;
}
