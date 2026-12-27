"use client";
import { useState } from "react";
import { Cloud, RefreshCw } from "lucide-react";
import { request, problem } from "./io";

import type { DirectorCatalog as Catalog } from "@/lib/director-catalog";
export default function Inventory({ endpoint }: { endpoint: string }) {
  const [catalog, setCatalog] = useState<Catalog>();
  const [loading, setLoading] = useState(false);
  async function refresh() {
    setLoading(true);
    try {
      setCatalog(await request<Catalog>(endpoint + "/catalog"));
    } catch (e) {
      setCatalog({ ready: false, reason: problem(e) });
    } finally {
      setLoading(false);
    }
  }
  return (
    <section>
      <div className="ds-line">
        <h3>
          <Cloud size={15} />
          Studio Cloud inventory
        </h3>
        <button
          title="Refresh cloud inventory"
          disabled={loading}
          onClick={refresh}
        >
          <RefreshCw className={loading ? "animate-spin" : ""} size={15} />
        </button>
      </div>
      {!catalog ? (
        <button className="ds-wide" disabled={loading} onClick={refresh}>
          {loading ? "Checking…" : "Check cloud models & LoRAs"}
        </button>
      ) : !catalog.ready ? (
        <p role="status">{catalog.reason}</p>
      ) : (
        <>
          <p>
            Last reported by Cloud. Connect a worker to Studio to render with
            its installed models.
          </p>
          {!catalog.workers.length && <p>No workers reported.</p>}
          {catalog.workers.map((w) => (
            <details key={w.id} className="ds-fold" open>
              <summary>
                {w.name} · {w.online ? "Online" : "Offline"}
              </summary>
              {w.directorVideo ? (
                <div>
                  <b>
                    {w.directorVideo.model} · {w.directorVideo.engine}
                  </b>
                  <p>
                    {w.online && w.directorVideo.ready
                      ? "Image to video ready"
                      : w.directorVideo.reason || "Unavailable"}
                  </p>
                  <p>
                    {w.directorVideo.loras.length
                      ? "LoRAs · " + w.directorVideo.loras.join(", ")
                      : "No LoRAs reported"}
                  </p>
                </div>
              ) : (
                <p>No video capabilities reported.</p>
              )}
              {w.models.map((m) => (
                <p key={m.id}>
                  {m.name} · {m.kind} · {m.downloaded ? "Installed" : "Listed"}
                </p>
              ))}
            </details>
          ))}
          <details className="ds-fold">
            <summary>Cloud providers · {catalog.providers.length}</summary>
            {catalog.providers.map((p) => (
              <p key={p.id}>
                <b>{p.name}</b> · {p.model || "No default model"} ·{" "}
                {p.enabled ? "Enabled" : "Disabled"}
              </p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
