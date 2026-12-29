import { SUPPORT_EMAIL } from "@/lib/constants";

export function SupportEmail() {
  return (
    <a href={`mailto:${SUPPORT_EMAIL}`} className="text-fab-gold hover:underline">
      {SUPPORT_EMAIL}
    </a>
  );
}
