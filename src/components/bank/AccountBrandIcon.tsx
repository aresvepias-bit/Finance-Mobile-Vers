"use client";

import Image from "next/image";
import { useState } from "react";
import { Banknote, Building2, CreditCard, Smartphone, ShoppingBag, Wallet } from "lucide-react";
import { findAccountBrand } from "./accountBrands";

export function AccountBrandIcon({ name, type }: { name: string; type: string }) {
  const brand = findAccountBrand(name, type);
  const [failedLogo, setFailedLogo] = useState<string | null>(null);
  const Icon = type === "cash" ? Banknote : type === "ewallet" ? Smartphone : type === "paylater" ? ShoppingBag : type === "emoney" || type === "credit_card" ? CreditCard : type === "bank" || !type ? Building2 : Wallet;

  return <span className="flex h-12 w-20 shrink-0 items-center justify-center rounded-xl border border-white/70 bg-white p-2 shadow-sm">
    {brand && failedLogo !== brand.id ? <Image src={`/brands/${brand.id}.svg`} width={64} height={32} unoptimized alt={`Logo ${brand.label}`} className="h-8 w-16 object-contain" onError={() => setFailedLogo(brand.id)} /> : <Icon aria-label={`Ikon ${type || "bank"}`} className="size-6 text-slate-600" />}
  </span>;
}
