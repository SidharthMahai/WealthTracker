"use client";
import { useAssets } from "@/app/components/use-assets";

import { Pencil, X, History } from "lucide-react";
import { NavEditor } from "./nav-editor";
import { useTableSort, jumpTo } from "./table-sort";
import { useRef, startTransition, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Sector,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AddInvestmentForm } from "@/app/components/add-investment-form";
import { TransactionHistoryTable } from "@/app/components/transaction-history-table";
import { NavHistoryChart } from "@/app/components/nav-history-chart";
import type { DashboardData, TransactionRecord, FundSummary } from "@/lib/types";

type PortfolioDashboardProps = {
  dashboard: DashboardData;
};

const allocationColors = [
  "#22577a",
  "#57cc99",
  "#c7d2fe",
  "#c44536",
  "#7b6d8d",
  "#2a9d8f",
];

const RADIAN = Math.PI / 180;

export function PortfolioDashboard({ dashboard }: PortfolioDashboardProps) {
  const router = useRouter();
  const [currentDashboard, setCurrentDashboard] = useState(dashboard);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState("");
  const [lastUpdatedAt, setLastUpdatedAt] = useState<number | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [activeAllocationIndex, setActiveAllocationIndex] = useState<number | null>(
    null
  );
  const [flowScope, setFlowScope] = useState<
    "all" | "mutual_funds" | "govt_schemes"
  >("all");
  const [flowFocus, setFlowFocus] = useState<"purchase" | "current">("current");
  const [showNewFundForm, setShowNewFundForm] = useState(false);
  const emptyHolding = {
    name: "",
    category: "",
    assetType: "Mutual Fund",
    folioNumber: "",
    accountNumber: "",
    ifscCode: "",
    startDate: new Date().toISOString().slice(0, 10),
    latestNav: "",
    currentBalance: "",
  };
  const [newFundForm, setNewFundForm] = useState(emptyHolding);
  const [editingId, setEditingId] = useState("");
  const [holdingError, setHoldingError] = useState("");
  const [holdingFilter, setHoldingFilter] = useState("");
  const [navTarget, setNavTarget] = useState<string | null>(null);
  const history = useRef<(fundId: string) => void>(null);
  const duplicate = useRef<(transaction: TransactionRecord) => void>(null);
  const sort = useTableSort<"name" | "category" | "type" | "units" | "cost" | "value" | "profit" | "returns">("name");

  function showHoldings(type: string) {
    setHoldingFilter(type);
    jumpTo("holdings");
  }

  useEffect(() => {
    setCurrentDashboard(dashboard);
  }, [dashboard]);

  useEffect(() => {
    const storedTheme = window.localStorage.getItem("investment-theme");
    const preferredTheme =
      storedTheme === "light" || storedTheme === "dark"
        ? storedTheme
        : window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light";

    setTheme(preferredTheme);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("investment-theme", theme);
  }, [theme]);

  async function fetchDashboardSnapshot(): Promise<DashboardData> {
    const response = await fetch(`/api/dashboard?ts=${Date.now()}`, {
      cache: "no-store",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Cache-Control": "no-cache",
        Pragma: "no-cache",
      },
    });

    if (!response.ok) {
      throw new Error("Could not refresh the dashboard data.");
    }

    return (await response.json()) as DashboardData;
  }

  async function refreshDashboard(): Promise<boolean> {
    setRefreshing(true);
    setRefreshError("");

    try {
      const payload = await fetchDashboardSnapshot();
      setCurrentDashboard(payload);
      setLastUpdatedAt(Date.now());
      startTransition(() => {
        router.refresh();
      });
      return true;
    } catch (error) {
      setRefreshError(
        error instanceof Error
          ? error.message
          : "Could not refresh the dashboard data."
      );
      return false;
    } finally {
      setRefreshing(false);
    }
  }

  const fundChartWidth = useMemo(
    () => Math.max(1760, currentDashboard.fundChart.length * 200),
    [currentDashboard.fundChart.length]
  );

  const activeFundSummaries = useMemo(
    () => currentDashboard.fundSummaries.filter(hasOpenPosition),
    [currentDashboard.fundSummaries]
  );

  const workbookConfigured =
    currentDashboard.workbookName !== "No workbook configured";
  const isNewBankAccount = newFundForm.assetType.startsWith("Bank Account");
  const isNewIndianBankAccount = newFundForm.assetType === "Bank Account (INR)";
  const isNewUsdBankAccount = newFundForm.assetType === "Bank Account (USD)";

  const fundMetaById = useMemo(() => {
    return new Map(
      currentDashboard.funds.map((fund) => [
        fund.fundId,
        {
          name: fund.name,
          assetType: fund.assetType,
        },
      ])
    );
  }, [currentDashboard.funds]);

  const yearlyContributionBreakdown = useMemo(() => {
    return buildYearlyContributionBreakdown(
      currentDashboard.transactions,
      fundMetaById
    );
  }, [currentDashboard.transactions, fundMetaById]);

  const { assets, assetError, refreshAssets, editCash } = useAssets();
  const additionalAssetValue = assets && assets.goldValue !== null ? assets.cash + assets.goldValue : null;
  const totalNetWorth = additionalAssetValue === null
    ? null
    : currentDashboard.metrics.netWorthCurrentValue + additionalAssetValue;

  const xomPriceUsd = currentDashboard.fundSummaries.find(fund => fund.fundId === "STOCK-XOM")?.stockPriceUsd;

  const netWorthTone =
    currentDashboard.metrics.mutualFundProfitLoss +
      currentDashboard.metrics.schemeInterestCredited >=
    0
      ? "positive"
      : "negative";

  const flowChartData = useMemo(() => {
    if (flowScope === "all") {
      return currentDashboard.portfolioFlowChart;
    }

    const assetTypeByFundId = new Map(
      currentDashboard.fundSummaries.map((fund) => [
        fund.fundId,
        (fund.assetType || "").toLowerCase(),
      ])
    );
    const latestNavByFundId = new Map(
      currentDashboard.fundSummaries.map((fund) => [fund.fundId, fund.latestNav])
    );

    const desiredType = flowScope === "mutual_funds" ? "mutual fund" : "govt scheme";
    const scopedTransactions = currentDashboard.transactions.filter(
      (transaction) => assetTypeByFundId.get(transaction.fundId) === desiredType
    );

    return buildPortfolioFlowChartScoped(scopedTransactions, latestNavByFundId);
  }, [currentDashboard.fundSummaries, currentDashboard.portfolioFlowChart, currentDashboard.transactions, flowScope]);

  function applyDashboardUpdate(next: DashboardData) {
    setCurrentDashboard(next);
    setLastUpdatedAt(Date.now());
    startTransition(() => {
      router.refresh();
    });
  }

  const mutualFunds = activeFundSummaries.filter(f => f.assetType === "Mutual Fund");

  function openHolding(fund?: FundSummary) {
    setEditingId(fund?.fundId ?? "");
    setHoldingError("");
    setNewFundForm(fund ? {
      ...emptyHolding, name: fund.name, category: fund.category, assetType: fund.assetType,
      folioNumber: fund.folioNumber, accountNumber: fund.accountNumber,
      ifscCode: fund.ifscCode, startDate: fund.startDate,
    } : emptyHolding);
    setShowNewFundForm(true);
    jumpTo("holdings");
  }

  async function updateBalanceForBankAccount(fund: {
    fundId: string;
    name: string;
    assetType: string;
    currentUnits: number;
  }) {
    const currencyLabel = fund.assetType === "Bank Account (USD)" ? "USD" : "INR";
    const balanceInput = window.prompt(
      `Update current balance for ${fund.name} (${currencyLabel}):`,
      String(fund.currentUnits || "")
    );

    if (balanceInput === null) {
      return;
    }

    const nextBalance = Number(balanceInput);
    if (!Number.isFinite(nextBalance) || nextBalance < 0) {
      window.alert("Please enter a valid balance.");
      return;
    }

    try {
      setRefreshing(true);
      setRefreshError("");
      const response = await fetch("/api/funds", {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fundId: fund.fundId,
          currentBalance: nextBalance,
        }),
      });

      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        dashboard?: DashboardData;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to update bank balance.");
      }

      if (payload.dashboard) {
        applyDashboardUpdate(payload.dashboard);
      } else {
        await refreshDashboard();
      }
    } catch (error) {
      setRefreshError(
        error instanceof Error ? error.message : "Unable to update bank balance."
      );
    } finally {
      setRefreshing(false);
    }
  }

  async function editNpsValue(fund: { fundId: string; currentValue: number }) {
    const input = window.prompt("NPS current value (INR)", String(fund.currentValue));
    if (input === null) return;
    const currentValue = Number(input);
    if (!input.trim() || !Number.isFinite(currentValue) || currentValue < 0) {
      setRefreshError("Enter a valid non-negative current value."); return;
    }
    setRefreshing(true); setRefreshError("");
    try {
      const response = await fetch("/api/funds", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ fundId: fund.fundId, currentValue }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Unable to update NPS.");
      applyDashboardUpdate(result.dashboard);
    } catch (error) { setRefreshError(error instanceof Error ? error.message : "Unable to update NPS."); }
    finally { setRefreshing(false); }
  }

  async function saveHolding(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setRefreshing(true);
      setRefreshError("");
      const response = await fetch("/api/funds", {
        method: editingId ? "PATCH" : "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingId ? { fundId: editingId, details: newFundForm } : {
          ...newFundForm,
          latestNav: newFundForm.latestNav ? Number(newFundForm.latestNav) : undefined,
          currentBalance: newFundForm.currentBalance
            ? Number(newFundForm.currentBalance)
            : undefined,
        }),
      });
      const payload = (await response.json()) as {
        ok?: boolean;
        error?: string;
        dashboard?: DashboardData;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to create fund.");
      }

      if (payload.dashboard) {
        applyDashboardUpdate(payload.dashboard);
      } else {
        await refreshDashboard();
      }

      setShowNewFundForm(false);
      setEditingId("");
      setHoldingError("");
    } catch (error) {
      setHoldingError(
        error instanceof Error ? error.message : "Unable to save holding."
      );
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <main className="page-shell">
      <section className="hero">
        <div>
          <p className="eyebrow">My Investment Tracker</p>
          <h1>One place for my workbook, entries, and charts.</h1>
          <p className="hero-copy">
            This is a personal dashboard for my own investments, with INR-first
            numbers, rounded purchase amounts, and clear units and NAV tracking.
          </p>
          {refreshing ? <p className="muted">Updating…</p> : null}
          {refreshError ? <p className="error-text">{refreshError}</p> : null}
          {lastUpdatedAt ? (
            <p className="muted">
              Last updated:{" "}
              {new Intl.DateTimeFormat("en-IN", {
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              }).format(new Date(lastUpdatedAt))}
            </p>
          ) : null}
        </div>

        <div className="hero-card">
          <div className="hero-card-row">
            <div>
              <p className="muted">Workbook</p>
              <h2>{currentDashboard.workbookName}</h2>
            </div>
            <button
              type="button"
              className="theme-toggle"
              onClick={() =>
                setTheme((currentTheme) =>
                  currentTheme === "light" ? "dark" : "light"
                )
              }
            >
              {theme === "light" ? "Dark mode" : "Light mode"}
            </button>
          </div>

          <p className="muted hero-path">{currentDashboard.workbookPath}</p>
          <div className="workbook-actions">
            <a className="workbook-link" href="/workbook" target="_blank" rel="noreferrer">
              Open workbook viewer
            </a>
            {workbookConfigured ? (
              <a
                className="workbook-link workbook-link-secondary"
                href="/api/workbook"
                target="_blank"
                rel="noreferrer"
              >
                Open .xlsx
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {assetError && <p className="error-text" role="alert">{assetError}</p>}
      <section className="metrics-grid">
        <MetricCard
          onSelect={() => showHoldings("")} label="Net worth (current)"
          value={totalNetWorth === null ? "Unavailable" : formatInrCompact(totalNetWorth)}
          detail={totalNetWorth === null ? "Waiting for cash and gold valuation" : formatInrFull(totalNetWorth)}
          tone={netWorthTone}
        />
        <MetricCard
          onSelect={() => showHoldings("Mutual Fund")} label="Mutual funds (purchase)"
          value={formatInrCompact(currentDashboard.metrics.mutualFundPurchaseValue)}
          detail={formatInrFull(currentDashboard.metrics.mutualFundPurchaseValue)}
        />
        <MetricCard
          onSelect={() => showHoldings("Mutual Fund")} label="Mutual funds (current)"
          value={formatInrCompact(currentDashboard.metrics.mutualFundCurrentValue)}
          detail={
            <>
              {formatInrFull(currentDashboard.metrics.mutualFundCurrentValue)}
            </>
          }
        />
        <MetricCard
          onSelect={() => showHoldings("Mutual Fund")} label="Mutual funds (profit/loss)"
          value={formatInrCompact(currentDashboard.metrics.mutualFundProfitLoss)}
          detail={
            <>
              {formatInrFull(currentDashboard.metrics.mutualFundProfitLoss)} ·{" "}
              <strong>
                Return {formatPercent(currentDashboard.metrics.mutualFundAbsoluteReturn)}
              </strong>
            </>
          }
          tone={
            currentDashboard.metrics.mutualFundProfitLoss >= 0 ? "positive" : "negative"
          }
        />
        <MetricCard
          onSelect={() => showHoldings("Stock")} label="Stocks (current)"
          value={formatInrCompact(currentDashboard.metrics.stockCurrentValue)}
          detail={<><a href="https://finance.yahoo.com/quote/XOM/" target="_blank" rel="noreferrer">XOM · Yahoo Finance</a>{xomPriceUsd != null ? ` · ${formatUsd(xomPriceUsd)} USD/share` : " · USD price unavailable"}</>}
          tone="positive"
        />
        <MetricCard
          onSelect={() => showHoldings("Govt Scheme")} label="Govt schemes (current)"
          value={formatInrCompact(currentDashboard.metrics.schemeCurrentValue)}
          detail={
            <>
              {formatInrFull(currentDashboard.metrics.schemeCurrentValue)}
            </>
          }
        />
        <MetricCard
          onSelect={() => showHoldings("Govt Scheme")} label="Govt schemes (interest)"
          value={formatInrCompact(currentDashboard.metrics.schemeInterestCredited)}
          detail={
            <>
              {formatInrFull(currentDashboard.metrics.schemeInterestCredited)} ·{" "}
              <strong>
                Return {formatPercent(currentDashboard.metrics.schemeAbsoluteReturn)}
              </strong>
            </>
          }
          tone={
            currentDashboard.metrics.schemeInterestCredited >= 0 ? "positive" : "negative"
          }
        />
        <MetricCard onSelect={() => showHoldings("Physical Gold")} label="Gold (current)" value={assets?.goldValue != null ? formatInrCompact(assets.goldValue) : "Unavailable"} detail={<><a href="https://ratetoday.co.in/gold/delhi" target="_blank" rel="noreferrer">Delhi 24KT</a>{assets?.rate != null ? ` · ${formatInrFull(assets.rate)}/g` : " · Rate unavailable"}</>} />
        <MetricCard
          onSelect={() => showHoldings("Bank Account (USD)")} label="Cash in bank (US)"
          value={formatUsd(currentDashboard.fundSummaries
            .filter(fund => fund.assetType === "Bank Account (USD)")
            .reduce((total, fund) => total + (fund.bankBalanceUsd ?? fund.currentUnits), 0))}
        />
        <MetricCard
          onSelect={() => showHoldings("Bank Account (INR)")} label="Cash in bank (India)"
          value={formatInrCompact(currentDashboard.fundSummaries
            .filter(fund => fund.assetType === "Bank Account (INR)")
            .reduce((total, fund) => total + fund.currentValue, 0))}
        />
        <MetricCard onSelect={() => showHoldings("Cash")} label="Cash in hand" value={assets ? formatInrCompact(assets.cash) : "—"} />
      </section>

      <section className="wide-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">By Fund</p>
              <h2>Purchase value vs current value</h2>
            </div>
            <p className="muted">
              Full fund names stay readable here, even when the list gets long.
            </p>
          </div>

          <div className="chart-scroll">
            <div className="chart-frame wide-chart-frame" style={{ width: `${fundChartWidth}px` }}>
              <BarChart
                id="fund-bar-chart"
                width={fundChartWidth}
                height={400}
                data={currentDashboard.fundChart}
                margin={{ top: 26, right: 20, left: 8, bottom: 54 }}
                barCategoryGap={24}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="name"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  height={120}
                  angle={-45}
                  textAnchor="end"
                  tickMargin={16}
                  tick={renderFundTick}
                />
                <YAxis
                  tickFormatter={(value) => formatAxisLakhs(value)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(34, 87, 122, 0.05)" }}
                  formatter={(value: number, _name: string, item) => {
                    const label =
                      item?.dataKey === "invested" ? "Purchase value" : "Current value";
                    return [formatInrFull(Number(value)), label];
                  }}
                />
                <Bar
                  dataKey="invested"
                  isAnimationActive={false}
                  name="Purchase value"
                  fill="#22577a"
                  radius={[8, 8, 0, 0]}
                  activeBar={{
                    fill: "#1f4d6d",
                    stroke: "rgba(31, 77, 109, 0.25)",
                    strokeWidth: 1,
                    filter: "drop-shadow(0px 8px 14px rgba(31, 77, 109, 0.22))",
                  }}
                >
                  <LabelList
                    dataKey="invested"
                    position="top"
                    formatter={(value: number) => formatChartTopLabel(value)}
                    className="chart-label"
                  />
                </Bar>
                <Bar
                  dataKey="currentValue"
                  isAnimationActive={false}
                  name="Current value"
                  radius={[8, 8, 0, 0]}
                  activeBar={{
                    stroke: "rgba(34, 87, 122, 0.2)",
                    strokeWidth: 1,
                    filter: "drop-shadow(0px 8px 14px rgba(34, 87, 122, 0.16))",
                  }}
                >
                  <LabelList
                    dataKey="currentValue"
                    position="top"
                    formatter={(value: number) => formatChartTopLabel(value)}
                    className="chart-label"
                  />
                  {currentDashboard.fundChart.map((fund) => (
                    <Cell
                      key={fund.fundId}
                      fill={fund.currentValue >= fund.invested ? "#57cc99" : "#c44536"}
                    />
                  ))}
                </Bar>
              </BarChart>
            </div>
          </div>
        </div>
      </section>

      <section className="wide-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Portfolio Flow</p>
              <h2>Purchase value vs current value flow</h2>
            </div>
            <p className="muted">Current value uses the latest statement NAV for held units.</p>
          </div>
          <div className="chart-controls">
            <div className="toggle-group">
              <button
                type="button"
                className={`toggle-pill ${flowScope === "all" ? "active" : ""}`}
                onClick={() => setFlowScope("all")}
              >
                All
              </button>
              <button
                type="button"
                className={`toggle-pill ${
                  flowScope === "mutual_funds" ? "active" : ""
                }`}
                onClick={() => setFlowScope("mutual_funds")}
              >
                Mutual funds
              </button>
              <button
                type="button"
                className={`toggle-pill ${
                  flowScope === "govt_schemes" ? "active" : ""
                }`}
                onClick={() => setFlowScope("govt_schemes")}
              >
                Govt schemes
              </button>
            </div>

            <div className="toggle-group">
              <button
                type="button"
                className={`toggle-pill ${
                  flowFocus === "purchase" ? "active" : ""
                }`}
                onClick={() => setFlowFocus("purchase")}
              >
                Purchase value
              </button>
              <button
                type="button"
                className={`toggle-pill ${
                  flowFocus === "current" ? "active" : ""
                }`}
                onClick={() => setFlowFocus("current")}
              >
                Current value
              </button>
            </div>
          </div>
          <div className="chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                id="portfolio-flow-chart"
                data={flowChartData}
              >
                <defs>
                  <linearGradient id="purchaseGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22577a" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#22577a" stopOpacity={0.05} />
                  </linearGradient>
                  <linearGradient id="currentGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#57cc99" stopOpacity={0.5} />
                    <stop offset="95%" stopColor="#57cc99" stopOpacity={0.05} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="period"
                  tickFormatter={formatPeriodTick}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={24}
                />
                <YAxis
                  tickFormatter={(value) => formatAxisLakhs(value)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    formatInrFull(value),
                    name === "Purchase value" ? "Purchase value" : "Current value",
                  ]}
                  labelFormatter={(label) => `Period: ${formatPeriodLabel(label)}`}
                />
                <Area
                  type="monotone"
                  dataKey="purchaseValue"
                  isAnimationActive={false}
                  name="Purchase value"
                  stroke="#22577a"
                  fillOpacity={flowFocus === "purchase" ? 1 : 0.18}
                  strokeOpacity={flowFocus === "purchase" ? 1 : 0.35}
                  fill="url(#purchaseGradient)"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: "#22577a", fill: "#ffffff" }}
                />
                <Area
                  type="monotone"
                  dataKey="currentValueGain"
                  isAnimationActive={false}
                  name="Current value"
                  stroke="#57cc99"
                  fillOpacity={flowFocus === "current" ? 0.9 : 0.14}
                  strokeOpacity={flowFocus === "current" ? 1 : 0.35}
                  fill="url(#currentGradient)"
                  connectNulls
                  activeDot={{ r: 5, strokeWidth: 2, stroke: "#57cc99", fill: "#ffffff" }}
                />
                <Area
                  type="monotone"
                  dataKey="currentValueLoss"
                  isAnimationActive={false}
                  name="Current value"
                  stroke="#c44536"
                  fillOpacity={flowFocus === "current" ? 0.14 : 0.08}
                  strokeOpacity={flowFocus === "current" ? 1 : 0.35}
                  fill="#f5b0a7"
                  connectNulls
                  legendType="none"
                  activeDot={{ r: 5, strokeWidth: 2, stroke: "#c44536", fill: "#ffffff" }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {workbookConfigured ? (
        <section className="wide-grid">
          <AddInvestmentForm ref={duplicate}
            onAssetsUpdated={refreshAssets}
            funds={currentDashboard.funds}
            onSaved={refreshDashboard}
            onDashboardUpdated={applyDashboardUpdate}
          />
        </section>
      ) : null}

      <section className="wide-grid">
        <div className="panel chart-panel">
          <div className="panel-heading">
            <div>
              <p className="eyebrow">Every Year</p>
              <h2>Yearly contribution bar chart</h2>
            </div>
            <p className="muted">One bar for each financial year&apos;s total invested amount.</p>
          </div>
          <div className="chart-frame yearly-chart-frame">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                id="yearly-contrib-chart"
                data={currentDashboard.yearlyChart}
                margin={{ top: 22, right: 16, left: 6, bottom: 58 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="financialYear"
                  tickLine={false}
                  axisLine={false}
                  interval={0}
                  angle={-45}
                  textAnchor="end"
                  height={90}
                  tickMargin={16}
                />
                <YAxis
                  tickFormatter={(value) => formatAxisLakhs(value)}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  cursor={{ fill: "rgba(34, 87, 122, 0.05)" }}
                  content={({ active, label }) => {
                    if (!active || !label) {
                      return null;
                    }

                    const financialYear = String(label);
                    const breakdown =
                      yearlyContributionBreakdown.get(financialYear) ?? null;

                    return (
                      <div className="chart-tooltip">
                        <p className="chart-tooltip-title">{financialYear}</p>
                        <p className="chart-tooltip-row">
                          Total invested:{" "}
                          <strong>
                            {formatInrFull(
                              breakdown?.total ??
                                yearlyChartValueForLabel(
                                  currentDashboard.yearlyChart,
                                  financialYear
                                )
                            )}
                          </strong>
                        </p>
                        {breakdown ? (
                          <>
                            <p className="chart-tooltip-row">
                              Mutual funds:{" "}
                              <strong>{formatInrFull(breakdown.mutualFunds)}</strong>
                            </p>
                            <p className="chart-tooltip-row">
                              PPF: <strong>{formatInrFull(breakdown.ppf)}</strong>
                            </p>
                            <p className="chart-tooltip-row">
                              EPF: <strong>{formatInrFull(breakdown.epf)}</strong>
                            </p>
                          </>
                        ) : null}
                      </div>
                    );
                  }}
                />
                <Bar
                  dataKey="contributions"
                  isAnimationActive={false}
                  name="Yearly contributions"
                  fill="#22577a"
                  radius={[8, 8, 0, 0]}
                  activeBar={{
                    fill: "#1f4d6d",
                    stroke: "rgba(31, 77, 109, 0.25)",
                    strokeWidth: 1,
                    filter: "drop-shadow(0px 8px 14px rgba(31, 77, 109, 0.22))",
                  }}
                >
                  <LabelList
                    dataKey="contributions"
                    position="top"
                    formatter={(value: number) => formatChartTopLabel(value)}
                    className="chart-label"
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="wide-grid">
        <div className="panel chart-panel">
            <div className="panel-heading">
              <div>
                <p className="eyebrow">Allocation</p>
                <h2>Current value by category</h2>
              </div>
              <p className="muted">Category values are shown here even without hover.</p>
            </div>

          <div className="allocation-layout">
            <div className="allocation-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart id="allocation-pie-chart" margin={{ top: 8, right: 28, bottom: 8, left: 28 }}>
                  <Pie
                    data={currentDashboard.categoryChart}
                    isAnimationActive={false}
                    dataKey="currentValue"
                    nameKey="category"
                    innerRadius={62}
                    outerRadius={106}
                    paddingAngle={4}
                    activeIndex={
                      activeAllocationIndex === null ? undefined : activeAllocationIndex
                    }
                    activeShape={renderActiveAllocationShape}
                    onMouseEnter={(_, index) => setActiveAllocationIndex(index)}
                    onMouseLeave={() => setActiveAllocationIndex(null)}
                    labelLine
                    label={renderAllocationOutsidePercentLabel}
                  >
                    {currentDashboard.categoryChart.map((entry, index) => (
                      <Cell
                        key={entry.category}
                        fill={allocationColors[index % allocationColors.length]}
                        fillOpacity={
                          activeAllocationIndex === null || activeAllocationIndex === index
                            ? 1
                            : 0.22
                        }
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value: number) => formatInrFull(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="allocation-legend">
              {currentDashboard.categoryChart.map((category, index) => {
                const share =
                  currentDashboard.metrics.netWorthCurrentValue === 0
                    ? 0
                    : category.currentValue /
                      currentDashboard.metrics.netWorthCurrentValue;

                return (
                  <div
                    className={`allocation-item ${
                      activeAllocationIndex === index ? "is-active" : ""
                    }`}
                    key={category.category}
                    onMouseEnter={() => setActiveAllocationIndex(index)}
                    onMouseLeave={() => setActiveAllocationIndex(null)}
                  >
                    <span
                      className="allocation-swatch"
                      style={{
                        backgroundColor:
                          allocationColors[index % allocationColors.length],
                      }}
                    />
                    <div>
                      <strong>{category.category}</strong>
                      <p>
                        {formatInrFull(category.currentValue)} · {formatPercent(share)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {workbookConfigured ? (
        <section className="wide-grid">
          <NavHistoryChart
            transactions={currentDashboard.transactions}
            funds={currentDashboard.funds}
          />
        </section>
      ) : null}

      <section id="holdings" tabIndex={-1} className="panel table-panel">
        <div className="panel-heading">
          <div>
            <p className="eyebrow">Holdings</p>
            <h2>Fund summary</h2>
            {holdingFilter && !["Mutual Fund", "Banks"].includes(holdingFilter) && <button className="link-button" onClick={() => setHoldingFilter("")}
              aria-label={"Clear filter: " + holdingFilter}>{holdingFilter} <X size={14} /></button>}
          </div>
          <div className="panel-heading-actions">
            {mutualFunds.length > 0 && <button type="button" className="secondary-button"
              disabled={refreshing || navTarget !== null} onClick={() => setNavTarget("bulk")}>Update NAVs</button>}
            <button type="button" className="secondary-button" disabled={refreshing}
              onClick={() => showNewFundForm ? setShowNewFundForm(false) : openHolding()}>
              {showNewFundForm ? "Cancel" : "Add new holding"}
            </button>
          </div>
        </div>

        <div className="toggle-group holding-filters" role="group" aria-label="Filter holdings">
          {[["", "All"], ["Mutual Fund", "Mutual funds"], ["Banks", "Banks"]].map(([type, label]) => (
            <button type="button" key={type} aria-pressed={holdingFilter === type}
              className={`toggle-pill ${holdingFilter === type ? "active" : ""}`}
              onClick={() => setHoldingFilter(type)}>{label}</button>
          ))}
        </div>
        {navTarget === "bulk" && <NavEditor funds={mutualFunds} bulk close={() => setNavTarget(null)} saved={applyDashboardUpdate} />}
        {showNewFundForm ? (
          <form className="panel inset-panel" onSubmit={saveHolding}>
            <div className="panel-heading compact-heading">
              <div>
                <h2>{editingId ? "Edit holding" : "New holding"}</h2>
              </div>
              {holdingError && <p role="alert" className="error-text">{holdingError}</p>}
            </div>

            <div className="form-grid">
              <label>
                <span>{isNewBankAccount ? "Bank / Account Name" : "Fund Name"}</span>
                <input
                  type="text"
                  value={newFundForm.name}
                  onChange={(event) =>
                    setNewFundForm((current) => ({ ...current, name: event.target.value }))
                  }
                  required
                />
              </label>

              {editingId && newFundForm.assetType === "Stock" ? null : !isNewBankAccount ? (
                <label>
                  <span>Folio Number</span>
                  <input
                    type="text"
                    value={newFundForm.folioNumber}
                    onChange={(event) =>
                      setNewFundForm((current) => ({
                        ...current,
                        folioNumber: event.target.value,
                      }))
                    }
                  />
                </label>
              ) : (
                <label>
                  <span>Account Number</span>
                  <input
                    type="text"
                    value={newFundForm.accountNumber}
                    onChange={(event) =>
                      setNewFundForm((current) => ({
                        ...current,
                        accountNumber: event.target.value,
                      }))
                    }
                    required
                  />
                </label>
              )}

              <label>
                <span>Type</span>
                <select
                  disabled={!!editingId}
                  value={newFundForm.assetType}
                  onChange={(event) =>
                    setNewFundForm((current) => ({
                      ...current,
                      assetType: event.target.value,
                      folioNumber: event.target.value.startsWith("Bank Account")
                        ? ""
                        : current.folioNumber,
                      accountNumber: event.target.value.startsWith("Bank Account")
                        ? current.accountNumber
                        : "",
                      ifscCode: event.target.value === "Bank Account (INR)"
                        ? current.ifscCode
                        : "",
                      latestNav:
                        event.target.value === "Govt Scheme" ||
                        event.target.value === "Mutual Fund"
                          ? current.latestNav
                          : "",
                      currentBalance: event.target.value.startsWith("Bank Account")
                        ? current.currentBalance
                        : "",
                    }))
                  }
                >
                  <option value="Mutual Fund">Mutual Fund</option>
                  <option value="Govt Scheme">Govt Scheme</option>
                  <option value="Stock">Stock</option>
                  <option value="Bank Account (INR)">Bank Account (INR)</option>
                  <option value="Bank Account (USD)">Bank Account (USD)</option>
                </select>
              </label>

              <label>
                <span>Category</span>
                <input
                  type="text"
                  value={newFundForm.category}
                  onChange={(event) =>
                    setNewFundForm((current) => ({
                      ...current,
                      category: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              {isNewIndianBankAccount ? (
                <label>
                  <span>IFSC Code</span>
                  <input
                    type="text"
                    value={newFundForm.ifscCode}
                    onChange={(event) =>
                      setNewFundForm((current) => ({
                        ...current,
                        ifscCode: event.target.value.toUpperCase(),
                      }))
                    }
                    required
                  />
                </label>
              ) : null}

              <label>
                <span>Start Date</span>
                <input
                  type="date"
                  value={newFundForm.startDate}
                  onChange={(event) =>
                    setNewFundForm((current) => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                  required
                />
              </label>

              {editingId ? null : isNewBankAccount ? (
                <label>
                  <span>
                    Current Balance {isNewUsdBankAccount ? "(USD)" : "(INR)"}
                  </span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={newFundForm.currentBalance}
                    onChange={(event) =>
                      setNewFundForm((current) => ({
                        ...current,
                        currentBalance: event.target.value,
                      }))
                    }
                    required
                  />
                </label>
              ) : newFundForm.assetType !== "Stock" ? (
                <label>
                  <span>Current NAV</span>
                  <input
                    type="number"
                    min="0"
                    step="0.0001"
                    value={newFundForm.latestNav}
                    onChange={(event) =>
                      setNewFundForm((current) => ({
                        ...current,
                        latestNav: event.target.value,
                      }))
                    }
                    placeholder="Optional"
                  />
                </label>
              ) : null}
            </div>

            <div className="form-footer">
              <p className="muted">
                {editingId ? "" : isNewUsdBankAccount
                  ? "USD accounts use live USD to INR conversion for totals."
                  : isNewBankAccount
                    ? "Bank balances are stored as current holdings snapshots."
                    : "This adds the fund master row only."}
              </p>
              <button type="submit" disabled={refreshing}>
                {editingId ? "Save changes" : "Create holding"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="table-scroll">
          <table className="holdings-table">
            <thead>
              <tr>
                {sort.heading("name", "Fund")}
                {sort.heading("category", "Category")}
                {sort.heading("type", "Type")}
                {sort.heading("units", "Balance / Units")}
                {sort.heading("cost", "Purchase Value")}
                {sort.heading("value", "Current Value", "current-value-col")}
                {sort.heading("profit", "Profit or Loss", "profit-col")}
                {sort.heading("returns", "Return")}
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {[
                { name: "Cash in hand", category: "Cash", type: "Cash", units: assets?.cash ?? null,
                  cost: null, value: assets?.cash ?? null, profit: null, returns: null, row: <tr key="cash-in-hand">
                <td><strong>Cash in hand</strong></td><td>Cash</td><td>Cash</td>
                <td className="numeric-cell">{assets ? formatInrFull(assets.cash) : "—"}</td><td>—</td>
                <td className="numeric-cell current-value-col">{assets ? formatInrFull(assets.cash) : "—"}</td>
                <td>—</td><td>—</td><td className="actions-cell"><button type="button" className="link-button" onClick={editCash} disabled={!assets}>Edit balance</button></td>
              </tr> },
              ...(assets?.gold.map((item, index) => ({
                name: `Gold · ${item.karat} KT`, category: "Gold", type: "Physical Gold",
                units: item.grams, cost: null, profit: null, returns: null,
                value: assets.rate === null ? null : item.grams * item.karat / 24 * assets.rate,
                row: <tr key={`gold-${index}`}>
                  <td><strong>Gold · {item.karat} KT</strong><span className="subtle-line">{item.acquisition} · {item.date}</span></td>
                  <td>Gold</td><td>Physical Gold</td><td className="numeric-cell">{item.grams} g</td><td>—</td>
                  <td className="numeric-cell current-value-col">{assets.rate === null ? "Unavailable" : formatInrFull(item.grams * item.karat / 24 * assets.rate)}</td><td>—</td><td>—</td><td>—</td>
                </tr>
              })) ?? []),
              ...activeFundSummaries.map((fund) => ({
                name: fund.name, category: fund.category, type: fund.assetType,
                units: fund.currentUnits, value: fund.currentValue,
                cost: hasReturns(fund) ? fund.totalInvested : null,
                profit: hasReturns(fund) ? fund.profitLoss : null,
                returns: hasReturns(fund) ? fund.absoluteReturn : null,
                row: <tr key={fund.fundId}>
                  <td>
                    {fund.assetType.startsWith("Bank Account") ? <strong>{fund.name}</strong> : (
                      <button className="history-link" type="button" title="View transactions"
                        onClick={() => history.current?.(fund.fundId)}>
                        {fund.name} <History size={15} />
                      </button>
                    )}
                    {fund.accountNumber ? (
                      <span className="subtle-line">A/C {fund.accountNumber}</span>
                    ) : fund.folioNumber ? (
                      <span className="subtle-line">Folio {fund.folioNumber}</span>
                    ) : null}
                    {fund.ifscCode ? (
                      <span className="subtle-line">IFSC {fund.ifscCode}</span>
                    ) : null}
                  </td>
                  <td>{fund.category}</td>
                  <td>{fund.assetType || "—"}</td>
                  <td className="numeric-cell">
                    {formatUnitsValue(fund.currentUnits, fund.assetType)}
                  </td>
                  <td className="numeric-cell">
                    {fund.assetType === "Stock" || fund.assetType.startsWith("Bank Account")
                      ? "—"
                      : formatInrFull(fund.totalInvested)}
                  </td>
                  <td className="numeric-cell current-value-col">
                    {formatInrFull(fund.currentValue)}
                    {fund.assetType === "Stock" && fund.stockPriceUsd ? (
                      <span className="subtle-line nav-meta">
                        1 share: {formatUsd(fund.stockPriceUsd)}
                      </span>
                    ) : fund.assetType === "Bank Account (USD)" && fund.bankBalanceUsd ? (
                      <span className="subtle-line nav-meta">
                        Balance {formatUsd(fund.bankBalanceUsd)}
                        {fund.bankFxInrPerUsd
                          ? ` · FX ${formatNavInr(fund.bankFxInrPerUsd)}/USD`
                          : ""}
                      </span>
                    ) : fund.assetType === "Bank Account (INR)" ? (
                      <span className="subtle-line nav-meta">
                        Balance {formatInrFull(fund.currentUnits)}
                      </span>
                    ) : fund.assetType === "Mutual Fund" ? (
                      <span className="subtle-line nav-meta">
                        NAV {fund.latestNav.toFixed(4)}
                        <button type="button" className="plain-icon" title="Edit NAV" aria-label={"Edit NAV for " + fund.name}
                          disabled={refreshing || navTarget !== null} onClick={() => setNavTarget(fund.fundId)}>
                          <Pencil size={14} />
                        </button>
                        {fund.latestNavDate ? ` (${fund.latestNavDate})` : ""}
                      </span>
                    ) : null}
                    {navTarget === fund.fundId && <NavEditor funds={[fund]} bulk={false}
                      saved={applyDashboardUpdate} close={() => setNavTarget(null)} />}
                  </td>
                  <td
                    className={`numeric-cell profit-col ${
                      fund.profitLoss >= 0 ? "text-positive" : "text-negative"
                    }`}
                  >
                    {fund.assetType === "Stock" || fund.assetType.startsWith("Bank Account")
                      ? "—"
                      : formatInrFull(fund.profitLoss)}
                  </td>
                  <td
                    className={`numeric-cell ${
                      fund.absoluteReturn >= 0 ? "text-positive" : "text-negative"
                    }`}
                  >
                    {fund.assetType === "Stock" || fund.assetType.startsWith("Bank Account")
                      ? "—"
                      : formatPercent(fund.absoluteReturn)}
                  </td>
                  <td className="actions-cell">
                    {/\bnps\b|national pension/i.test(fund.name) ? (
                      <button type="button" className="link-button" onClick={() => editNpsValue(fund)} disabled={refreshing}>Edit current value</button>
                    ) : fund.assetType.startsWith("Bank Account") ? (
                      <button
                        type="button"
                        className="link-button"
                        onClick={() => updateBalanceForBankAccount(fund)}
                        disabled={refreshing}
                      >
                        Edit balance
                      </button>
                    ) : null}
                    <button type="button" className="link-button" title="Edit details" aria-label={"Edit details for " + fund.name}
                      disabled={refreshing} onClick={() => openHolding(fund)}>
                      <Pencil size={15} />
                    </button>
                  </td>
                </tr>
              }))
              ].filter(holding => holdingFilter === "Banks"
                ? holding.type.startsWith("Bank Account")
                : !holdingFilter || holding.type === holdingFilter)
                .sort((a, b) => sort.compare(a[sort.key], b[sort.key]))
                .map(holding => holding.row)}
              <tr className="empty-holdings"><td colSpan={9}>No matching holdings.</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      {workbookConfigured ? (
        <TransactionHistoryTable ref={history}
          onDuplicate={tx => duplicate.current?.(tx)}
          transactions={currentDashboard.transactions}
          funds={currentDashboard.funds}
          onChanged={refreshDashboard}
          onDashboardUpdated={applyDashboardUpdate}
        />
      ) : null}
    </main>
  );
}

function MetricCard({
  onSelect,
  label,
  value,
  detail,
  tone = "neutral",
}: {
  onSelect: () => void;
  label: string;
  value: string;
  detail?: React.ReactNode;
  tone?: "neutral" | "positive" | "negative";
}) {
  return (
    <article className={`metric-card metric-${tone}`}>
      <p><button type="button" className="metric-trigger" onClick={onSelect}>{label}</button></p>
      <h2>{value}</h2>
      {detail ? <span className="metric-detail">{detail}</span> : null}
    </article>
  );
}

function formatInrFull(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
}

function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

function formatNavInr(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

function formatUnitsValue(value: number, assetType = "") {
  const decimals = assetType === "Mutual Fund" ? 3 : assetType.startsWith("Bank Account") ? 2 : 4;
  const truncated = truncateDecimals(value, decimals);
  return new Intl.NumberFormat("en-IN", {
    maximumFractionDigits: decimals,
    minimumFractionDigits: 0,
  }).format(truncated);
}

function hasReturns(fund: FundSummary) {
  return fund.assetType !== "Stock" && !fund.assetType.startsWith("Bank Account");
}

function hasOpenPosition(fund: DashboardData["fundSummaries"][number]) {
  if (fund.assetType.startsWith("Bank Account")) {
    return Math.abs(fund.currentValue) > 0.005;
  }

  return (
    Math.abs(fund.currentUnits) > 0.0001 ||
    Math.abs(fund.currentValue) > 0.005 ||
    Math.abs(fund.totalInvested) > 0.005
  );
}

function truncateDecimals(value: number, decimals: number) {
  if (!Number.isFinite(value) || !Number.isFinite(decimals) || decimals <= 0) {
    return value;
  }
  const factor = 10 ** Math.min(12, Math.floor(decimals));
  return Math.trunc(value * factor) / factor;
}

function formatInrCompact(value: number) {
  const absoluteValue = Math.abs(value);
  if (absoluteValue >= 10000000) {
    return `₹${(value / 10000000).toFixed(2)} crore`;
  }
  if (absoluteValue >= 100000) {
    return `₹${(value / 100000).toFixed(2)} lakh`;
  }
  if (absoluteValue >= 1000) {
    return `₹${(value / 1000).toFixed(1)}k`;
  }
  return formatInrFull(value);
}

function formatAxisLakhs(value: number) {
  if (Math.abs(value) >= 100000) {
    return `${(value / 100000).toFixed(1)}L`;
  }
  if (Math.abs(value) >= 1000) {
    return `${Math.round(value / 1000)}k`;
  }
  return String(Math.round(value));
}

function formatPercent(value: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value);
}

function formatChartTopLabel(value: number) {
  if (Math.abs(value) >= 100000) {
    return `₹${(value / 100000).toFixed(1)}L`;
  }
  if (Math.abs(value) >= 1000) {
    return `₹${Math.round(value / 1000)}k`;
  }
  return `₹${Math.round(value)}`;
}

function formatAllocationLabel(value: number) {
  if (value < 0.05) {
    return "";
  }

  return formatPercent(value);
}

function renderAllocationOutsidePercentLabel(props: {
  cx?: number;
  cy?: number;
  midAngle?: number;
  innerRadius?: number;
  outerRadius?: number;
  percent?: number;
}) {
  const {
    cx = 0,
    cy = 0,
    midAngle = 0,
    innerRadius = 0,
    outerRadius = 0,
    percent = 0,
  } = props;

  const label = formatAllocationLabel(percent);
  if (!label) {
    return null;
  }

  const radius = outerRadius + 18;
  const x = cx + radius * Math.cos(-midAngle * RADIAN);
  const y = cy + radius * Math.sin(-midAngle * RADIAN);

  return (
    <text
      x={x}
      y={y}
      textAnchor={x > cx ? "start" : "end"}
      dominantBaseline="central"
      style={{
        fill: "var(--text)",
        fontSize: 14,
        fontWeight: 800,
        pointerEvents: "none",
      }}
    >
      {label}
    </text>
  );
}

function renderActiveAllocationShape(props: {
  cx?: number;
  cy?: number;
  innerRadius?: number;
  outerRadius?: number;
  startAngle?: number;
  endAngle?: number;
  fill?: string;
}) {
  const {
    cx,
    cy,
    innerRadius = 0,
    outerRadius = 0,
    startAngle,
    endAngle,
    fill,
  } = props;

  return (
    <Sector
      cx={cx}
      cy={cy}
      innerRadius={innerRadius}
      outerRadius={outerRadius + 10}
      startAngle={startAngle}
      endAngle={endAngle}
      fill={fill}
      style={{ filter: "drop-shadow(0px 10px 22px rgba(15, 23, 42, 0.18))" }}
    />
  );
}

type YearlyContributionBreakdown = {
  financialYear: string;
  total: number;
  mutualFunds: number;
  ppf: number;
  epf: number;
};

function buildYearlyContributionBreakdown(
  transactions: DashboardData["transactions"],
  fundMetaById: Map<string, { name: string; assetType: string }>
) {
  const result = new Map<string, YearlyContributionBreakdown>();

  for (const transaction of transactions) {
    if (transaction.direction !== "Contribution") {
      continue;
    }

    const financialYear = transaction.financialYear;
    const amount = Number.isFinite(transaction.normalizedAmount)
      ? transaction.normalizedAmount
      : 0;
    if (!financialYear || amount === 0) {
      continue;
    }

    const breakdown =
      result.get(financialYear) ??
      ({
        financialYear,
        total: 0,
        mutualFunds: 0,
        ppf: 0,
        epf: 0,
      } satisfies YearlyContributionBreakdown);

    breakdown.total += amount;

    const meta = fundMetaById.get(transaction.fundId);
    const assetType = (meta?.assetType ?? "").toLowerCase();
    const name = (meta?.name ?? transaction.fundName ?? "").toLowerCase();

    if (assetType === "mutual fund") {
      breakdown.mutualFunds += amount;
    } else if (assetType === "govt scheme") {
      if (name.includes("ppf") || name.includes("public provident")) {
        breakdown.ppf += amount;
      } else if (name.includes("epf") || name.includes("employee provident")) {
        breakdown.epf += amount;
      } else if (name.includes("provident fund")) {
        breakdown.epf += amount;
      }
    }

    result.set(financialYear, breakdown);
  }

  return result;
}

function yearlyChartValueForLabel(
  yearlyChart: DashboardData["yearlyChart"],
  label: string
) {
  const match = yearlyChart.find((row) => row.financialYear === label);
  return match ? match.contributions : 0;
}

function renderFundTick(props: {
  x?: number;
  y?: number;
  payload?: { value?: string };
}) {
  const { x = 0, y = 0, payload } = props;
  const value = payload?.value ?? "";
  const [firstLine, secondLine] = splitFundLabel(value);

  return (
    <g transform={`translate(${x},${y})`}>
      <text
        x={0}
        y={0}
        dy={12}
        textAnchor="end"
        fill="var(--muted)"
        fontSize={12}
        transform="rotate(-45)"
      >
        <tspan x={0} dy={0}>
          {firstLine}
        </tspan>
        {secondLine ? (
          <tspan x={0} dy={14}>
            {secondLine}
          </tspan>
        ) : null}
      </text>
    </g>
  );
}

function splitFundLabel(name: string) {
  const words = name.split(" ");
  if (words.length <= 2) {
    return [name, ""] as const;
  }

  const maxLineLength = 18;
  let firstLineWords: string[] = [];
  let secondLineWords: string[] = [];

  for (const word of words) {
    if (secondLineWords.length > 0) {
      secondLineWords.push(word);
      continue;
    }

    const candidate = [...firstLineWords, word].join(" ");
    if (candidate.length <= maxLineLength || firstLineWords.length === 0) {
      firstLineWords.push(word);
      continue;
    }

    secondLineWords = [word];
  }

  if (secondLineWords.length === 0) {
    const midpoint = Math.ceil(words.length / 2);
    firstLineWords = words.slice(0, midpoint);
    secondLineWords = words.slice(midpoint);
  }

  return [firstLineWords.join(" "), secondLineWords.join(" ")] as const;
}

function formatPeriodTick(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    return value;
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return value;
  }

  return `${MONTH_SHORT[monthIndex] ?? ""} ${year}`;
}

function formatPeriodLabel(value: string) {
  const match = value.match(/^(\d{4})-(\d{2})$/);
  if (!match) {
    return value;
  }

  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex)) {
    return value;
  }

  return `${MONTH_LONG[monthIndex] ?? ""} ${year}`;
}

function buildPortfolioFlowChartScoped(
  transactions: Array<{
    transactionDate: string;
    fundId: string;
    direction: "Contribution" | "Redemption";
    normalizedAmount: number;
    units: number;
    entryId: string;
  }>,
  latestNavByFundId: Map<string, number>
) {
  const sortedTransactions = transactions
    .slice()
    .filter((transaction) => Boolean(transaction.transactionDate))
    .sort(
      (left, right) =>
        left.transactionDate.localeCompare(right.transactionDate) ||
        left.entryId.localeCompare(right.entryId)
    );

  const positions = new Map<string, { costBasis: number; units: number }>();
  const snapshots = new Map<string, { period: string; purchaseValue: number; currentValue: number }>();

  let portfolioPurchaseValue = 0;
  let portfolioCurrentValue = 0;

  for (const transaction of sortedTransactions) {
    const latestNav = latestNavByFundId.get(transaction.fundId) ?? 0;
    const position = positions.get(transaction.fundId) ?? { costBasis: 0, units: 0 };

    if (transaction.direction === "Contribution") {
      position.costBasis += transaction.normalizedAmount;
      position.units += transaction.units;
      portfolioPurchaseValue += transaction.normalizedAmount;
      portfolioCurrentValue += transaction.units * latestNav;
    } else {
      const averageCostPerUnit = position.units > 0 ? position.costBasis / position.units : 0;
      const redeemedUnits = Math.min(transaction.units, position.units);
      const costReduction = redeemedUnits * averageCostPerUnit;

      position.costBasis = Math.max(0, position.costBasis - costReduction);
      position.units = Math.max(0, position.units - transaction.units);
      portfolioPurchaseValue = Math.max(0, portfolioPurchaseValue - costReduction);
      portfolioCurrentValue = Math.max(0, portfolioCurrentValue - transaction.units * latestNav);
    }

    positions.set(transaction.fundId, position);
    const period = transaction.transactionDate.slice(0, 7);
    const purchaseValue = roundToTwo(portfolioPurchaseValue);
    const currentValue = roundToTwo(portfolioCurrentValue);

    snapshots.set(period, { period, purchaseValue, currentValue });
  }

  return Array.from(snapshots.values())
    .sort((left, right) => left.period.localeCompare(right.period))
    .map((snapshot) => ({
      ...snapshot,
      currentValueGain: snapshot.currentValue >= snapshot.purchaseValue ? snapshot.currentValue : null,
      currentValueLoss: snapshot.currentValue < snapshot.purchaseValue ? snapshot.currentValue : null,
    }));
}

function roundToTwo(value: number) {
  return Number(value.toFixed(2));
}

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const MONTH_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
