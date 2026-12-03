"use client";
import { createContext, useContext, useState, useEffect } from "react";

export type TradeData = {
  // Step 1
  commodity: string;
  quantity: string;
  unit: string;
  pricePerUnit: string;
  currency: string;
  sellerAddress: string;
  // Step 2
  buyerRatio: number;
  sellerRatio: number;
  deliveryDays: string;
  notes: string;
};

type TradeContextType = {
  step: number;
  setStep: (s: number) => void;
  data: TradeData;
  update: (partial: Partial<TradeData>) => void;
  restoreDraft: (draft: Record<string, unknown>) => void;
};

const defaults: TradeData = {
  commodity: "",
  quantity: "",
  unit: "kg",
  pricePerUnit: "",
  currency: "NGN",
  sellerAddress: "",
  buyerRatio: 50,
  sellerRatio: 50,
  deliveryDays: "7",
  notes: "",
};

const TradeContext = createContext<TradeContextType>({} as TradeContextType);

const STORAGE_KEY = "amana:draft-trade";

function readStoredDraft(): { data?: Partial<TradeData>; step?: number } | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object"
      ? (parsed as { data?: Partial<TradeData>; step?: number })
      : null;
  } catch {
    return null;
  }
}

export function TradeProvider({
  children,
  initialValues = {},
}: {
  children: React.ReactNode;
  initialValues?: Record<string, string>;
}) {
  const [step, setStep] = useState(1);
  const [data, setData] = useState<TradeData>(() => {
    const stored = readStoredDraft();
    if (stored?.data) return { ...defaults, ...stored.data };

    return {
      ...defaults,
      commodity: initialValues.commodity ?? defaults.commodity,
      quantity: initialValues.quantity ?? defaults.quantity,
      unit: initialValues.unit ?? defaults.unit,
      pricePerUnit:
        initialValues.pricePerUnit ?? initialValues.price ?? defaults.pricePerUnit,
      sellerAddress:
        initialValues.sellerAddress ??
        (initialValues.seller?.startsWith("G") ? initialValues.seller : defaults.sellerAddress),
    };
  });

  // Persist draft locally — survives refresh/restart, replays via offline queue
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ data, step, savedAt: new Date().toISOString() }));
    } catch {}
  }, [data, step]);

  // Restore step on mount
  useEffect(() => {
    const stored = readStoredDraft();
    if (stored?.step && stored.step >= 1 && stored.step <= 3) {
      setStep(stored.step);
    }
  }, []);

  const update = (partial: Partial<TradeData>) =>
    setData((prev) => ({ ...prev, ...partial }));

  const restoreDraft = (draft: Record<string, unknown>) => {
    const candidate = draft.data && typeof draft.data === "object"
      ? draft.data as Partial<TradeData>
      : draft as Partial<TradeData>;
    setData({ ...defaults, ...candidate });
    if (typeof draft.step === "number" && draft.step >= 1 && draft.step <= 3) {
      setStep(draft.step);
    }
  };

  return (
    <TradeContext.Provider value={{ step, setStep, data, update, restoreDraft }}>
      {children}
    </TradeContext.Provider>
  );
}

export const useTrade = () => useContext(TradeContext);
