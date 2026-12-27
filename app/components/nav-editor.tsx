import { useEffect, useRef, useState } from "react";
import type { DashboardData, FundSummary } from "@/lib/types";

type Props = {
  funds: FundSummary[];
  bulk: boolean;
  close: () => void;
  saved: (data: DashboardData) => void;
};

export function NavEditor({ funds, bulk, close, saved }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata" }).format(new Date()));
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  const navUpdates = funds.flatMap(({ fundId, latestNav }) => {
    const latest = values[fundId];
    if (!latest || Number(latest) === latestNav) return [];
    return [{ fundId, latestNav: Number(latest), latestNavDate: date }];
  });

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!navUpdates.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/funds", {
        method: "PATCH", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ navUpdates }),
      });
      const result = await response.json();
      if (!response.ok || !result.dashboard) throw new Error(result.error || "Unable to save NAVs.");
      saved(result.dashboard);
      close();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save NAVs.");
      setBusy(false);
    }
  }

  const form = (
    <form className="nav-editor" onSubmit={submit}>
      {bulk && <h2 id="nav-heading">Update mutual fund NAVs</h2>}
      <label>NAV date
        <input type="date" required value={date} disabled={busy} onChange={event => setDate(event.target.value)} />
      </label>
      {funds.map(fund => (
        <label key={fund.fundId}>
          {bulk ? <span>{fund.name} {fund.folioNumber && " / " + fund.folioNumber}
            <small className="subtle-line">{fund.latestNav.toFixed(4)} {fund.latestNavDate}</small>
          </span> : "New NAV"}
          <input type="number" min="0.0001" step="0.0001" placeholder={fund.latestNav.toFixed(4)}
            value={values[fund.fundId] ?? ""} disabled={busy}
            onChange={event => setValues({ ...values, [fund.fundId]: event.target.value })} />
        </label>
      ))}
      {error && <p role="alert" className="error-text">{error}</p>}
      <div className="nav-actions">
        <button className="link-button" type="button" onClick={close} disabled={busy}>Cancel</button>
        <button className="link-button" disabled={busy || !navUpdates.length}>
          {busy ? "Saving..." : bulk ? "Save changes (" + navUpdates.length + ")" : "Save"}
        </button>
      </div>
    </form>
  );
  return bulk ? (
    <dialog ref={dialog} aria-labelledby="nav-heading" onCancel={event => busy ? event.preventDefault() : close()}>
      {form}
    </dialog>
  ) : form;
}
