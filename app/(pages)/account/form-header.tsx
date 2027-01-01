import { BackButton } from "@/components/back-button";

export function FormHeader({ title, lead }: { title: string; lead?: string }) {
  return (
    <div className="privacy-header">
      <div className="wrap">
        <BackButton fallback="/account" />
        <div>
          <h1>{title}</h1>
          {lead && <p>{lead}</p>}
        </div>
      </div>
    </div>
  );
}
