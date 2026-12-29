import { useRef, useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import type { DashboardData, FundOption } from "@/lib/types";

type Props = {
  funds: FundOption[];
  busy: boolean;
  setBusy: (busy: boolean) => void;
  saved?: (dashboard: DashboardData) => void;
  refresh?: () => Promise<boolean | void> | boolean | void;
};

function blankRow(id: number, fundId: string) {
  return {
    id, fundId, transactionDate: new Date().toISOString().slice(0, 10),
    transactionType: "Purchase", amountInvested: "", units: "", nav: "", currentNav: "",
  };
}

type Row = ReturnType<typeof blankRow>;

export function BulkTransactions({ funds, busy, setBusy, saved, refresh }: Props) {
  const firstFund = funds[0]?.fundId ?? "";
  const nextId = useRef(1);
  const [rows, setRows] = useState(() => [blankRow(0, firstFund)]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function change(next: Row[]) {
    setError("");
    setNotice("");
    setRows(next);
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setNotice("");
    setError("");
    try {
      const transactions = rows.map(row => ({
        transactionDate: row.transactionDate, fundId: row.fundId,
        transactionType: row.transactionType, amountInvested: Number(row.amountInvested),
        units: row.units ? Number(row.units) : undefined,
        nav: row.nav ? Number(row.nav) : undefined,
        currentNav: row.currentNav ? Number(row.currentNav) : undefined,
      }));
      const response = await fetch("/api/transactions", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactions }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "Unable to save transactions.");
      setRows([blankRow(nextId.current++, firstFund)]);
      setNotice(`Saved ${rows.length} ${rows.length === 1 ? "transaction" : "transactions"}.`);
      if (saved) saved(payload.dashboard);
      else await refresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save transactions.");
    } finally {
      setBusy(false);
    }
  }

  if (!funds.length) return <p className="muted">No investment holdings available.</p>;
  return (
    <form onSubmit={submit}>
      <fieldset className="bulk-grid" disabled={busy}>
        <div className="table-scroll">
          <table aria-label="Bulk transactions">
            <thead><tr>
              {["#", "Date", "Asset / folio", "Type", "Amount", "Transaction NAV", "Units", "Current NAV", "Actions"].map(title =>
                <th key={title}>{title}</th>)}
            </tr></thead>
            <tbody>
              {rows.map((row, index) => {
                const type = funds.find(f => f.fundId === row.fundId)?.assetType;
                const mf = type === "Mutual Fund";
                const scheme = type === "Govt Scheme";
                const update = (patch: Partial<Row>) =>
                  change(rows.map(other => other.id === row.id ? { ...other, ...patch } : other));
                const calculated = row.amountInvested && Number(row.nav) > 0
                  ? (Number(row.amountInvested) / Number(row.nav)).toFixed(mf ? 3 : 4) : "";
                const label = (name: string) => name + " row " + (index + 1);
                return (
                  <tr key={row.id}>
                    <td>{index + 1}</td>
                    <td><input aria-label={label("Date")} type="date" required value={row.transactionDate}
                      onChange={e => update({ transactionDate: e.target.value })} /></td>
                    <td><select aria-label={label("Asset")} required value={row.fundId}
                      onChange={e => update({ fundId: e.target.value, transactionType: "Purchase", units: "", nav: "", currentNav: "" })}>
                      {funds.map(f => <option key={f.fundId} value={f.fundId}>{f.name}</option>)}
                    </select></td>
                    <td><select aria-label={label("Type")} value={row.transactionType}
                      onChange={e => update({ transactionType: e.target.value })}>
                      <option value="Purchase">Lumpsum</option>
                      {mf && <option>SIP</option>}
                      {scheme && <option>Interest Credited</option>}
                      <option>Redemption</option>
                    </select></td>
                    <td><input aria-label={label("Amount")} type="number" min="0.01" step="0.01" required
                      value={row.amountInvested} onChange={e => update({ amountInvested: e.target.value })} /></td>
                    <td><input aria-label={label("Transaction NAV")} type="number" min="0.0001" step="0.0001"
                      required={mf} value={row.nav} onChange={e => update({ nav: e.target.value })} /></td>
                    <td><input aria-label={label("Units")} type="number" min={mf ? "0.001" : "0.0001"}
                      step={mf ? "0.001" : "0.0001"} required={!mf && !scheme} readOnly={mf}
                      value={mf ? calculated : row.units} placeholder={scheme ? calculated : ""}
                      onChange={e => update({ units: e.target.value })} /></td>
                    <td>{mf && <input aria-label={label("Current NAV")} type="number" min="0.0001" step="0.0001"
                      placeholder="Optional" value={row.currentNav} onChange={e => update({ currentNav: e.target.value })} />}</td>
                    <td className="actions-cell">
                      <button type="button" className="plain-icon" title="Copy row" aria-label={label("Copy")}
                        disabled={rows.length >= 100} onClick={() => change([...rows.slice(0, index + 1),
                          { ...row, id: nextId.current++ }, ...rows.slice(index + 1)])}><Copy size={16} /></button>
                      <button type="button" className="plain-icon" title="Remove row" aria-label={label("Remove")}
                        onClick={() => change(rows.length === 1 ? [blankRow(nextId.current++, firstFund)]
                          : rows.filter(other => other.id !== row.id))}><Trash2 size={16} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="bulk-actions">
          <button className="secondary-button" type="button" disabled={rows.length >= 100}
            onClick={() => change([...rows, blankRow(nextId.current++, rows[rows.length - 1].fundId)])}>
            <Plus size={16} /> Add row
          </button>
          {error ? <span role="alert" className="error-text">{error}</span> : <span role="status">{notice}</span>}
          <div className="form-footer">
            <button type="submit">{busy ? "Saving..." : `Save ${rows.length} ${rows.length === 1 ? "entry" : "entries"}`}</button>
          </div>
        </div>
      </fieldset>
    </form>
  );
}
