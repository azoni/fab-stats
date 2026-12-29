import { renderJsonLdScript, type JsonLd } from "@/lib/kg/json-ld";

/** Structured data for search engines, in the page's HTML. */
export function JsonLdScript({ data }: { data: JsonLd[] }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: renderJsonLdScript(data) }} />;
}
