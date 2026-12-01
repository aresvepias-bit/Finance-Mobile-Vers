"use client";

import React, { useState, useMemo } from "react";
import { useAppState } from "@/hooks/useAppState";
import { canWrite } from "@/lib/users";
import { Modal } from "./ui/Modal";
import { AccountCard } from "./bank/AccountCard";
import { AccountBrandIcon } from "./bank/AccountBrandIcon";
import { ACCOUNT_BRANDS } from "./bank/accountBrands";
import {
  CreditCard,
  ArrowDownLeft,
  ArrowUpRight,
  Layers,
  Smartphone,
  Building2,
  Coins,
  Wallet,
  ShoppingBag,
  PlusCircle,
} from "lucide-react";

type EditableAccount = { id: string; name: string; account_number?: string; wallet_name?: string };

// E-wallet and E-money presets mapping
const EWALLET_BRANDS = ["GoPay", "OVO", "DANA", "ShopeePay", "LinkAja"];
const EMONEY_BRANDS = ["Flazz BCA", "E-Money Mandiri", "Brizzi BRI", "TapCash BNI", "KMT KRL"];



export function BanksView() {
  const { banks, addBank, updateBank, deleteBank, formatRp, showAlert, showConfirm, wallets, user, settings, saveSetting } = useAppState();
  const defaultBankId = settings.defaultBankId;

  // Rekening default: otomatis terpilih di Catat Transaksi & Catat Cepat. Klik lagi untuk membatalkan.
  const toggleDefaultBank = async (bank: { id: string; name: string }) => {
    const isDefault = defaultBankId === bank.id;
    const res = await saveSetting("defaultBankId", isDefault ? null : bank.id);
    if (res.status === "success") {
      showAlert(isDefault ? `${bank.name} bukan rekening default lagi.` : `${bank.name} otomatis terpilih di Catat Transaksi.`, "success");
    } else {
      showAlert(res.message || "Gagal menyimpan rekening default.", "error");
    }
  };

  const editable = canWrite(user?.role);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [activeFilter, setActiveFilter] = useState("all");

  // Form states
  const [bankType, setBankType] = useState("bank");
  const [bankName, setBankName] = useState("");
  const [ewalletBrand, setEwalletBrand] = useState("");
  const [emoneyBrand, setEmoneyBrand] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [initialBalance, setInitialBalance] = useState("");
  const [walletName, setWalletName] = useState("Pribadi");

  // Edit states
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editBankItem, setEditBankItem] = useState<EditableAccount | null>(null);
  const [editName, setEditName] = useState("");
  const [editNo, setEditNo] = useState("");
  const [editWallet, setEditWallet] = useState("Pribadi");


  const cleanNumber = (str: string) => {
    const clean = str.replace(/\D/g, "");
    return clean ? parseInt(clean, 10) : 0;
  };

  const handleAmountChange = (val: string, setter: (s: string) => void) => {
    if (!val) {
      setter("");
      return;
    }
    const num = cleanNumber(val);
    if (num === 0) {
      setter("0");
    } else {
      setter(new Intl.NumberFormat("id-ID").format(num));
    }
  };

  // Filter bank list
  const filteredBanks = useMemo(() => {
    if (activeFilter === "all") return banks;
    return banks.filter((b) => (b.account_type || "bank") === activeFilter);
  }, [banks, activeFilter]);

  // Asset and debt calculations
  const stats = useMemo(() => {
    let assets = 0;
    let debt = 0;

    banks.forEach((b) => {
      const bal = Number(b.currentBalance) || 0;
      const isDebt = b.account_type === "paylater" || b.account_type === "credit_card";
      if (isDebt) {
        if (bal < 0) debt += Math.abs(bal);
      } else {
        if (bal > 0) assets += bal;
      }
    });

    return { assets, debt };
  }, [banks]);

  // Handle new account submission
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (saving) return;
    let finalName = bankName.trim();
    if (bankType === "ewallet") {
      if (!ewalletBrand) {
        showAlert("Pilih brand E-Wallet!", "error");
        return;
      }
      finalName = ewalletBrand;
    } else if (bankType === "emoney") {
      if (!emoneyBrand) {
        showAlert("Pilih tipe E-Money!", "error");
        return;
      }
      finalName = emoneyBrand;
    }

    if (!finalName) {
      showAlert("Nama akun bank wajib diisi!", "error");
      return;
    }

    const cleanBal = cleanNumber(initialBalance);
    const numNo = accountNumber || "-";

    setSaving(true);
    try {
      const res = await addBank(finalName, numNo, cleanBal, bankType, walletName.trim() || "Pribadi");
      if (res.status === "success") {
        showAlert(`${finalName} masuk dompet ${walletName.trim() || "Pribadi"} dengan saldo awal ${formatRp(cleanBal)}.`, "success", "Rekening ditambahkan");
        setIsAddOpen(false);
        setActiveFilter("all");
        // Reset form
        setBankName("");
        setAccountNumber("");
        setInitialBalance("");
        setEwalletBrand("");
        setEmoneyBrand("");
      } else {
        showAlert(res.message || "Gagal membuat akun.", "error");
      }
    } catch {
      showAlert("Tidak bisa menyimpan rekening. Coba lagi.", "error");
    } finally {
      setSaving(false);
    }
  };

  // Open Edit modal
  const handleEditClick = (b: EditableAccount) => {
    setEditBankItem(b);
    setEditName(b.name);
    setEditNo(b.account_number === "-" ? "" : b.account_number || "");
    setEditWallet(b.wallet_name || "Pribadi");
    setIsEditOpen(true);
  };

  // Submit Edit changes
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editBankItem) return;
    if (!editName.trim()) {
      showAlert("Nama akun wajib diisi!", "error");
      return;
    }
    const res = await updateBank({
      id: editBankItem.id,
      name: editName,
      accountNumber: editNo,
      walletName: editWallet.trim() || "Pribadi",
    });
    if (res.status === "success") {
      showAlert(`${editName} tersimpan di dompet ${editWallet.trim() || "Pribadi"}.`, "success", "Rekening diperbarui");
      setIsEditOpen(false);
      setEditBankItem(null);
    } else {
      showAlert(res.message || "Gagal memperbarui rekening.", "error");
    }
  };

  // Delete account
  const handleDeleteClick = async (id: string) => {
    showConfirm(
      "Hapus akun bank ini? Seluruh transaksi terkait akan ikut terhapus!",
      async () => {
        const res = await deleteBank(id);
        if (res.status !== "success") {
          showAlert(res.message || "Gagal menghapus akun.", "error");
        }
      },
      { title: "Konfirmasi Hapus", type: "danger" }
    );
  };

  // Urutan & label tipe akun untuk daftar yang dikelompokkan
  const ACCOUNT_TYPES: { id: string; label: string; icon: typeof Wallet }[] = [
    { id: "bank", label: "Bank", icon: Building2 },
    { id: "ewallet", label: "E-Wallet", icon: Smartphone },
    { id: "emoney", label: "E-Money", icon: Coins },
    { id: "cash", label: "Tunai", icon: Wallet },
    { id: "credit_card", label: "Kartu Kredit", icon: CreditCard },
    { id: "paylater", label: "Paylater", icon: ShoppingBag },
  ];

  const groupedBanks = ACCOUNT_TYPES.map((t) => {
    const items = filteredBanks.filter((b) => (b.account_type || "bank") === t.id);
    const subtotal = items.reduce((sum, b) => sum + (Number(b.currentBalance) || 0), 0);
    return { ...t, items, subtotal };
  }).filter((g) => g.items.length > 0);

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.2em] text-emerald-700">MY MONEY</p><h1 className="text-3xl font-semibold tracking-tight text-slate-900">Rekening & dompet</h1><p className="mt-2 text-sm text-slate-500">Satu pandangan untuk semua saldo lo.</p></div>
        {editable && <button type="button" aria-haspopup="dialog" onClick={() => setIsAddOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-emerald-800 px-5 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600"><PlusCircle className="size-4" />Tambah rekening</button>}
      </header>

      <section aria-label="Ringkasan rekening" className="grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <div className="relative isolate flex min-h-56 flex-col justify-between overflow-hidden rounded-[28px] bg-[#1c3027] p-6 text-white sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-32 -z-10 size-96 rounded-full border-[48px] border-emerald-200/[0.06]" />
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-40 right-8 -z-10 size-80 rounded-full border border-emerald-200/10" />
          <div className="flex items-center justify-between gap-3"><p className="text-sm text-emerald-100/75">Total saldo bersih</p><div className="flex size-10 items-center justify-center rounded-full border border-white/10 bg-white/5"><Wallet className="size-5 text-emerald-200" /></div></div>
          <p className="my-4 break-words text-4xl font-medium tracking-tight tabular-nums sm:text-5xl">{formatRp(stats.assets - stats.debt)}</p>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4"><span className="flex items-center gap-2 text-xs text-white/65"><Layers className="size-3.5" />{banks.length} rekening terdaftar</span><span className="text-[10px] uppercase tracking-[0.15em] text-emerald-200/60">Your money, in focus</span></div>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <div className="flex min-w-0 items-center gap-3 rounded-[24px] border border-emerald-100 bg-emerald-50/70 p-4 sm:flex-row sm:items-center sm:justify-start sm:p-5"><span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700"><ArrowDownLeft className="size-5" /></span><div className="min-w-0"><p className="text-xs text-emerald-900/65">Aset likuid</p><p className="mt-1 break-words text-lg font-semibold tracking-tight text-emerald-900 tabular-nums sm:text-2xl">{formatRp(stats.assets)}</p></div></div>
          <div className="flex min-w-0 items-center gap-3 rounded-[24px] border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-start sm:p-5"><span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-600"><ArrowUpRight className="size-5" /></span><div className="min-w-0"><p className="text-xs text-slate-500">Kartu & paylater</p><p className={`mt-1 break-words text-lg font-semibold tracking-tight tabular-nums sm:text-2xl ${stats.debt > 0 ? "text-rose-600" : "text-slate-900"}`}>{formatRp(stats.debt)}</p></div></div>
        </div>
      </section>

      {editable && <Modal isOpen={isAddOpen} onClose={() => setIsAddOpen(false)} title="Tambah rekening">
          <form onSubmit={handleSubmit} className="space-y-4" aria-busy={saving}>
            <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3">
              <AccountBrandIcon name={bankType === "ewallet" ? ewalletBrand : bankType === "emoney" ? emoneyBrand : bankName} type={bankType} />
              <p className="text-xs leading-relaxed text-slate-500">Logo mengikuti nama bank atau layanan yang dipilih.</p>
            </div>
            {/* Type */}
            <div>
              <label htmlFor="new-account-1" className="block text-xs font-medium text-slate-600 mb-2">
                Tipe Akun
              </label>
              <select id="new-account-1"
                value={bankType}
                onChange={(e) => setBankType(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-base bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
              >
                <option value="bank">Bank / Rekening</option>
                <option value="ewallet">E-Wallet</option>
                <option value="emoney">E-Money</option>
                <option value="credit_card">Kartu Kredit</option>
                <option value="paylater">Paylater (Cicilan)</option>
                <option value="cash">Uang Tunai (Cash)</option>
              </select>
            </div>

            {/* Name input conditional */}
            {bankType === "ewallet" ? (
              <div>
                <label htmlFor="new-account-2" className="block text-xs font-medium text-slate-600 mb-2">
                  Brand E-Wallet
                </label>
                <select id="new-account-2"
                  required
                  value={ewalletBrand}
                  onChange={(e) => setEwalletBrand(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-base bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                >
                  <option value="">Pilih Brand...</option>
                  {EWALLET_BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            ) : bankType === "emoney" ? (
              <div>
                <label htmlFor="new-account-3" className="block text-xs font-medium text-slate-600 mb-2">
                  Jenis E-Money
                </label>
                <select id="new-account-3"
                  required
                  value={emoneyBrand}
                  onChange={(e) => setEmoneyBrand(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-base bg-white focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                >
                  <option value="">Pilih Jenis...</option>
                  {EMONEY_BRANDS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label htmlFor="new-account-4" className="block text-xs font-medium text-slate-600 mb-2">
                  Nama Akun / Nama Bank
                </label>
                <input id="new-account-4"
                  type="text"
                  required
                  value={bankName}
                  list="indonesia-account-brands"
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder={
                    bankType === "paylater"
                      ? "Misal: Shopee Paylater"
                      : bankType === "credit_card"
                      ? "Misal: CC BCA Batman"
                      : bankType === "cash"
                      ? "Misal: Dompet Utama"
                      : "Misal: BCA, Bank Mandiri"
                  }
                  className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                />
                <datalist id="indonesia-account-brands">
                  {ACCOUNT_BRANDS.filter(brand => brand.types.includes(bankType)).map(brand => <option key={brand.id} value={brand.label} />)}
                </datalist>
              </div>
            )}

            {/* Account Number (skip for Cash) */}
            {bankType !== "cash" && (
              <div>
                <label htmlFor="new-account-5" className="block text-xs font-medium text-slate-600 mb-2">
                  {bankType === "ewallet" ? "Nomor HP E-Wallet" : "Nomor Rekening / Kartu"}
                </label>
                <input id="new-account-5"
                  type="text"
                  inputMode="numeric"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Misal: 08123456... atau 123456..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
                />
              </div>
            )}

            {/* Dompet */}
            <div>
              <label htmlFor="new-account-6" className="block text-xs font-medium text-slate-600 mb-2">
                Dompet / Buku
              </label>
              <input id="new-account-6"
                list="wallet-options"
                value={walletName}
                onChange={(e) => setWalletName(e.target.value)}
                placeholder="Pribadi, Kontrakan, Usaha..."
                className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
              />
              <datalist id="wallet-options">
                {wallets.map((w) => (
                  <option key={w} value={w} />
                ))}
              </datalist>
              <p className="text-[10px] text-slate-400 mt-1.5">Ketik nama baru untuk membuat dompet.</p>
            </div>

            {/* Initial Balance */}
            <div>
              <label htmlFor="new-account-7" className="block text-xs font-medium text-slate-600 mb-2">
                Saldo Awal
              </label>
              <input id="new-account-7"
                type="text"
                required
                inputMode="numeric"
                value={initialBalance}
                onChange={(e) => handleAmountChange(e.target.value, setInitialBalance)}
                placeholder="Rp 0"
                className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-none transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 w-full py-3 disabled:opacity-50 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold text-sm  transition-all flex items-center justify-center gap-2"
            >
              <PlusCircle className="w-4 h-4 shrink-0" />
              <span>{saving ? "Menyimpan..." : "Simpan rekening"}</span>
            </button>
          </form>
      </Modal>}

      <div aria-label="Filter tipe rekening" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200/80 bg-white p-1.5 custom-scrollbar">
        {[{ id: "all", label: "Semua" }, ...ACCOUNT_TYPES].map(filter => <button key={filter.id} aria-pressed={activeFilter === filter.id} onClick={() => setActiveFilter(filter.id)} className={`min-h-11 shrink-0 rounded-xl px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-emerald-600 ${activeFilter === filter.id ? "bg-emerald-100 text-emerald-900" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>{filter.label}</button>)}
      </div>

      {groupedBanks.length === 0 ? <div className="rounded-2xl border border-dashed border-slate-200 py-14 text-center"><Wallet className="mx-auto mb-4 size-7 text-slate-400" /><p className="font-medium text-slate-700">Belum ada rekening{activeFilter !== "all" ? " dengan tipe ini" : ""}.</p><p className="mt-2 text-sm text-slate-500">{editable ? "Tambah rekening untuk mulai mencatat saldo." : "Rekening akan muncul di sini setelah ditambahkan."}</p></div> : groupedBanks.map(group => <section key={group.id}>
        <div className="mb-3 flex items-center justify-between gap-3"><h2 className="flex items-center gap-2 text-sm font-medium text-slate-600"><group.icon className="size-4" />{group.label}<span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{group.items.length}</span></h2><span className="text-xs text-slate-500 tabular-nums">{formatRp(group.subtotal)}</span></div>
        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{group.items.map(bank => <AccountCard key={bank.id} bank={bank} typeLabel={bank.wallet_name || "Pribadi"} renderAmount={formatRp} onEdit={() => handleEditClick(bank)} onDelete={() => handleDeleteClick(bank.id)} editable={editable} isDefault={defaultBankId === bank.id} onToggleDefault={editable ? () => toggleDefaultBank(bank) : undefined} />)}</div>
      </section>)}

      {/* Edit Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setEditBankItem(null);
        }}
        title={`Edit ${editBankItem?.name ?? "Rekening"}`}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Nama Rekening</label>
            <input
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 outline-none"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Nomor Rekening</label>
              <input
                value={editNo}
                onChange={(e) => setEditNo(e.target.value)}
                placeholder="-"
                className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">Dompet / Buku</label>
              <input
                list="wallet-options-edit"
                value={editWallet}
                onChange={(e) => setEditWallet(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-base focus:ring-2 focus:ring-emerald-500 outline-none"
              />
              <datalist id="wallet-options-edit">
                {wallets.map((w) => (
                  <option key={w} value={w} />
                ))}
              </datalist>
            </div>
          </div>
          <p className="text-[10px] text-slate-400 leading-relaxed">
            Saldo awal tidak bisa diubah di sini. Untuk menyesuaikan saldo, catat transaksi pemasukan/pengeluaran supaya riwayatnya tetap akurat.
          </p>
          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsEditOpen(false);
                setEditBankItem(null);
              }}
              className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 text-sm"
            >
              Batal
            </button>
            <button type="submit" className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-bold hover:bg-emerald-700 text-sm shadow-md shadow-emerald-100">
              Simpan
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
