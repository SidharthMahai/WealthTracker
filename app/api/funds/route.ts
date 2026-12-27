import { NextResponse } from "next/server";
import { addFund, updateBankAccountBalance, updateHoldings, updateNpsCurrentValue } from "@/lib/portfolio";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const fetchCache = "force-no-store";

export async function POST(request: Request) {
  try {
    const payload = await request.json();
    const result = await addFund(payload);
    return NextResponse.json(
      { ok: true, ...result },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to create fund.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function PATCH(request: Request) {
  try {
    const payload = (await request.json()) as {
      details?: unknown;
      navUpdates?: unknown;
      fundId?: string;
      latestNav?: number;
      latestNavDate?: string;
      currentBalance?: number;
      currentValue?: number;
    };

    if (payload.details !== undefined || payload.navUpdates !== undefined) {
      const result = await updateHoldings(payload);
      return NextResponse.json({ ok: true, ...result }, { headers: { "Cache-Control": "no-store" } });
    }

    if (!payload.fundId) {
      return NextResponse.json({ error: "Fund ID is required." }, { status: 400 });
    }

    const result =
      payload.currentValue !== undefined
        ? await updateNpsCurrentValue({ fundId: payload.fundId, currentValue: payload.currentValue })
        : payload.currentBalance !== undefined
        ? await updateBankAccountBalance({
            fundId: payload.fundId,
            currentBalance: Number(payload.currentBalance),
          })
        : await updateHoldings({ navUpdates: [{
            fundId: payload.fundId,
            latestNav: Number(payload.latestNav),
            latestNavDate: payload.latestNavDate || new Date().toISOString().slice(0, 10),
          }] });

    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update fund.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
