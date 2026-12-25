import type { Metadata } from "next";
import { ModelCheck } from "@/components/ModelCheck";

export const metadata: Metadata = {
  title: "Model check · Orion Philosophy",
  description: "Checks, in your browser, that the website's model matches the training notebook.",
};

export default function CheckPage() {
  return <ModelCheck />;
}
