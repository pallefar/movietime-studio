"use client";
import { useState } from "react";
import { request, problem } from "./io";
export default function NewEpisode({
  endpoint,
  cancel,
  open,
}: {
  endpoint: string;
  cancel: () => void;
  open: (id: string) => void;
}) {
  const [title, setTitle] = useState("");
  const [script, setScript] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function build() {
    setBusy(true);
    setError("");
    try {
      const data = await request<{ episode: string }>(endpoint + "/breakdown", {
        title,
        script,
      });
      open(data.episode);
    } catch (e) {
      setError(problem(e));
      setBusy(false);
    }
  }
  return (
    <div className="ds-shade">
      <div
        className="ds-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="New 3D sequence"
      >
        <h2>Write a sequence</h2>
        <p>
          Start a new episode. Use one shot per line and # for scene headings.
          Add a duration of 1–30 seconds, or use the default of 4 seconds.
        </p>
        <label>
          Episode name
          <input
            autoFocus
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="The crossing"
          />
        </label>
        <label>
          Shot list
          <textarea
            rows={9}
            maxLength={30000}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder={
              "# Coast at dusk\n5s Wide shot of two travelers walking on the shore\n4s Push in on a crystal\n# Workshop\n6s The artisan reaches over the table"
            }
          />
        </label>
        <p>
          Studio uses scene and motion keywords to place the first models.
          Refine the layout in the viewport.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="ds-line">
          <button onClick={cancel} disabled={busy}>
            Cancel
          </button>
          <button
            className="ds-accent"
            disabled={!title.trim() || !script.trim() || busy}
            onClick={build}
          >
            {busy ? "Building…" : "Build in 3D"}
          </button>
        </div>
      </div>
    </div>
  );
}
