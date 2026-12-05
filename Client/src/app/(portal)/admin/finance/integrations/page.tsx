"use client";
import { useEffect, useState } from "react";
import {
  WorkspaceEmpty,
  WorkspaceError,
  WorkspaceHeading,
} from "@/components/admin-workspace";
import { apiFetch } from "@/lib/api/client";
type Provider = {
  name: string;
  type: string;
  configurationPresent: boolean;
  runtimeVerified: boolean;
  capabilities: string[];
};
export default function FinanceIntegrationsPage() {
  const [providers, setProviders] = useState<Provider[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void apiFetch<{ providers: Provider[] }>(
      "/admin/finance/integrations",
    ).then((r) => {
      if (!active) return;
      if (!r.ok) {
        setError(`${r.status ? `HTTP ${r.status}: ` : ""}${r.message}`);
        return;
      }
      setProviders(r.data.providers);
    });
    return () => {
      active = false;
    };
  }, []);
  return (
    <>
      <WorkspaceHeading
        eyebrow="Finance"
        title="Payment integrations"
        description="Safe configuration presence and supported capability display. No provider secrets or live configuration controls are exposed."
      />
      <p className="workspace-source-note">
        Configuration presence is not runtime verification. Runtime health is
        not claimed without a verified live health check.
      </p>
      {error && <WorkspaceError message={error} />}{" "}
      {!providers ? (
        <WorkspaceEmpty message="Loading payment integrations…" />
      ) : (
        <section className="workspace-grid">
          {providers.map((p) => (
            <article className="workspace-panel" key={p.name}>
              <h2>{p.name}</h2>
              <p>{p.type}</p>
              <dl>
                <div>
                  <dt>Configuration present</dt>
                  <dd>{p.configurationPresent ? "Yes" : "No"}</dd>
                </div>
                <div>
                  <dt>Runtime verified</dt>
                  <dd>{p.runtimeVerified ? "Yes" : "Not verified"}</dd>
                </div>
              </dl>
              <h3>Capabilities</h3>
              <ul>
                {p.capabilities.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
