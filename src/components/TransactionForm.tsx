"use client";

import React, { useState, useMemo } from "react";
import { useAppState } from "@/hooks/useAppState";
import { Modal } from "./ui/Modal";
import { DatePicker } from "./ui/DatePicker";
import { CategorySelect } from "./ui/CategorySelect";
import { CategoryIcon } from "./ui/categoryVisuals";
import { computeReimburseCoverage } from "@/lib/reimburse";
import { buildPayoffSuggestions } from "@/lib/payoffSuggestions";
import { DAY_SHORT, defaultWorkdays, shiftWeek, toYmd, weekDates, weekLabel, weekStart } from "@/lib/weekDays";
import {
  Plus,
  Trash2,
  Edit2,
  ArrowRightLeft,
  Calendar,
  AlertCircle,
  Percent,
  Briefcase,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export function TransactionForm() {
  const {
    banks,
    categories,
    transactions,
    fixedCosts,
    addTransaction,
    addTransactionsBatch,
    updateTransaction,
    deleteTransaction,
    showConfirm,
    showAlert,
    formatRp,
    settings,
  } = useAppState();

  // Status limit reimburse per transaksi (untuk label di riwayat)
  const reimburseById = useMemo(
    () => computeReimburseCoverage(transactions, settings.reimburseLimit).byId,
    [transactions, settings.reimburseLimit]
  );

  // Rekening default (diatur di menu Rekening Bank) dipakai bila belum memilih rekening lain
  const defaultBankId = banks.some((b) => b.id === settings.defaultBankId) ? settings.defaultBankId! : "";

  const [activeSubTab, setActiveSubTab] = useState<"expense" | "income" | "transfer">("expense");

  // Draft filters are only applied after clicking Proses.
  const [historyMode, setHistoryMode] = useState<"daily" | "monthly">("monthly");
  const [filterDate, setFilterDate] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  });
  const [filterMonth, setFilterMonth] = useState(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  });
  const [processedFilter, setProcessedFilter] = useState<{ mode: "daily" | "monthly"; value: string } | null>(null);
  const historyValue = historyMode === "daily" ? filterDate : filterMonth;

  // States form regular
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [description, setDescription] = useState("");
  const [pickedBankId, setBankId] = useState("");
  const bankId = pickedBankId || defaultBankId;
  const [categorySelect, setCategorySelect] = useState("");
  const [discount, setDiscount] = useState("");
  const [reimbursable, setReimbursable] = useState(false);
  const [transferToBankId, setTransferToBankId] = useState("");

  // Transfer ke kartu kredit / paylater: saran nominal (lunasi semua, pemakaian bulan lalu/ini)
  const transferTarget = activeSubTab === "transfer" ? banks.find((b) => b.id === transferToBankId) : undefined;
  const payoff = useMemo(
    () => buildPayoffSuggestions(transferTarget, transactions, date),
    [transferTarget, transactions, date]
  );
  const isDebtTarget = transferTarget?.account_type === "paylater" || transferTarget?.account_type === "credit_card";

  // States fast log templates
  const [quickQty, setQuickQty] = useState<Record<string, number>>({});
  const [pickedQuickBankId, setQuickBankId] = useState("");
  const quickBankId = pickedQuickBankId || defaultBankId;
  const [quickDate, setQuickDate] = useState(() => new Date().toISOString().split("T")[0]);
  const [quickReimbursable, setQuickReimbursable] = useState(false);
  // Mode seminggu: template yang sama dicatat di beberapa hari (mis. parkir tiap hari kerja)
  const [quickMode, setQuickMode] = useState<"day" | "week">("day");
  const todayYmd = toYmd(new Date());
  const [weekMonday, setWeekMonday] = useState(() => weekStart(toYmd(new Date())));
  const [pickedDays, setPickedDays] = useState<string[] | null>(null); // null = pilihan otomatis

  const selectedTemplates = useMemo(
    () =>
      fixedCosts
        .filter((fc) => (quickQty[fc.id] || 0) > 0)
        .map((fc) => ({ fc, qty: quickQty[fc.id] })),
    [fixedCosts, quickQty]
  );
  const thisWeek = useMemo(() => weekDates(weekMonday), [weekMonday]);
  // Tanggal → nama template terpilih yang sudah tercatat di tanggal itu (keterangan = nama template,
  // atau "Nama (x2)"), untuk menandai & memperingatkan supaya tidak dobel.
  const loggedByDate = useMemo(() => {
    const map = new Map<string, string[]>();
    if (selectedTemplates.length === 0) return map;
    const dates = new Set([...thisWeek, quickDate]);
    for (const t of transactions) {
      if (t.type !== "expense" || !dates.has(t.date)) continue;
      const desc = String(t.description ?? "").trim().toLowerCase();
      for (const { fc } of selectedTemplates) {
        const name = String(fc.name);
        const n = name.toLowerCase();
        if (desc !== n && !desc.startsWith(`${n} (x`)) continue;
        const names = map.get(t.date) ?? [];
        if (!names.includes(name)) map.set(t.date, [...names, name]);
      }
    }
    return map;
  }, [transactions, thisWeek, quickDate, selectedTemplates]);
  const loggedDays = new Set(thisWeek.filter((d) => loggedByDate.has(d)));
  const weekDays = pickedDays ?? defaultWorkdays(weekMonday, todayYmd).filter((d) => !loggedDays.has(d));
  // Hari yang akan dicatat padahal template-nya sudah ada di hari itu
  const duplicateDays = (quickMode === "week" ? weekDays : [quickDate]).filter((d) => loggedByDate.has(d));
  const duplicateText = duplicateDays
    .map((d) => {
      const label = new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { weekday: "short", day: "numeric", month: "short" });
      return `${loggedByDate.get(d)!.join(", ")} (${label})`;
    })
    .join("; ");
  const perDayTotal = selectedTemplates.reduce((sum, t) => sum + Number(t.fc.amount) * t.qty, 0);

  const toggleWeekDay = (d: string) =>
    setPickedDays((weekDays.includes(d) ? weekDays.filter((x) => x !== d) : [...weekDays, d]).sort());
  const moveWeek = (delta: number) => {
    setWeekMonday((m) => shiftWeek(m, delta));
    setPickedDays(null);
  };

  // States edit modal
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editTx, setEditTx] = useState<any>(null);
  const [editAmount, setEditAmount] = useState("");
  const [editDate, setEditDate] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editBankId, setEditBankId] = useState("");
  const [editCategorySelect, setEditCategorySelect] = useState("");
  const [editDiscount, setEditDiscount] = useState("");
  const [editReimbursable, setEditReimbursable] = useState(false);


  // Helper parsing numeric input
  const cleanNumber = (str: string) => {
    const clean = str.replace(/\D/g, "");
    return clean ? parseInt(clean, 10) : 0;
  };

  const handleAmountChange = (val: string, setter: (s: string) => void) => {
    const num = cleanNumber(val);
    setter(num ? new Intl.NumberFormat("id-ID").format(num) : "");
  };

  // Ganti tab: kategori pengeluaran & pemasukan berbeda, jadi pilihan di-reset
  const switchSubTab = (tab: "expense" | "income" | "transfer") => {
    setActiveSubTab(tab);
    setCategorySelect("");
  };

  // Filter & group transactions for the submitted period.
  const filteredTransactionsGrouped = useMemo(() => {
    if (!processedFilter) return [];
    const list = transactions.filter((t) =>
      t.date && t.date.slice(0, processedFilter.mode === "daily" ? 10 : 7) === processedFilter.value
    );

    // Group by date
    const grouped: Record<string, { items: any[]; total: number }> = {};
    list.forEach((t) => {
      const dateStr = t.date;
      if (!grouped[dateStr]) {
        grouped[dateStr] = { items: [], total: 0 };
      }
      grouped[dateStr].items.push(t);
      if (t.type === "expense" && t.categoryName !== "Transfer Keluar") {
        grouped[dateStr].total += Number(t.amount) || 0;
      }
    });

    // Sort dates desc
    return Object.keys(grouped)
      .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())
      .map((dateStr) => ({
        date: dateStr,
        items: grouped[dateStr].items,
        total: grouped[dateStr].total,
      }));
  }, [transactions, processedFilter]);

  // Submit regular transaction
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanAmt = cleanNumber(amount);
    if (cleanAmt <= 0) {
      showAlert("Masukkan nominal transaksi!", "error");
      return;
    }

    if (!bankId) {
      showAlert("Pilih akun bank!", "error");
      return;
    }

    let payload: any = {
      type: activeSubTab,
      amount: cleanAmt,
      date,
      description,
      bankId,
    };

    if (activeSubTab === "transfer") {
      if (!transferToBankId) {
        showAlert("Pilih akun tujuan!", "error");
        return;
      }
      if (bankId === transferToBankId) {
        showAlert("Akun asal dan tujuan tidak boleh sama!", "error");
        return;
      }
      payload.transferToBankId = transferToBankId;
    } else {
      if (!categorySelect) {
        showAlert("Pilih kategori!", "error");
        return;
      }
      payload.categoryId = categorySelect;
      payload.discount = cleanNumber(discount);
      if (activeSubTab === "expense") payload.reimbursable = reimbursable;
    }

    const res = await addTransaction(payload);
    if (res.status === "success") {
      setAmount("");
      setDescription("");
      setDiscount("");
      setReimbursable(false);
      showAlert("Transaksi berhasil dicatat!", "success");
    } else {
      showAlert(res.message || "Gagal mencatat transaksi.", "error");
    }
  };

  // Handle template counter changes
  const updateQuickQty = (id: string, delta: number) => {
    setQuickQty((prev) => {
      const cur = prev[id] || 0;
      const next = cur + delta;
      return { ...prev, [id]: next < 0 ? 0 : next };
    });
  };

  // Submit template fast logging
  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!quickBankId) {
      showAlert("Pilih akun bank!", "error");
      return;
    }

    const itemsToLog = Object.keys(quickQty)
      .filter((id) => quickQty[id] > 0)
      .map((id) => {
        const fc = fixedCosts.find((item) => item.id === id);
        return { fc, qty: quickQty[id] };
      });

    if (itemsToLog.length === 0) {
      showAlert("Pilih minimal satu template dengan menekan tombol (+)!", "error");
      return;
    }

    if (quickMode === "week" && weekDays.length === 0) {
      showAlert("Pilih minimal satu hari!", "error");
      return;
    }

    if (duplicateDays.length > 0) {
      showConfirm(
        `Sudah tercatat: ${duplicateText}. Tetap catat lagi? Bisa jadi dobel.`,
        () => void saveQuickLog(itemsToLog),
        { title: "Kemungkinan transaksi dobel", type: "warning" }
      );
      return;
    }
    await saveQuickLog(itemsToLog);
  };

  const saveQuickLog = async (itemsToLog: { fc: (typeof fixedCosts)[number] | undefined; qty: number }[]) => {
    if (quickMode === "week") {
      const items = weekDays.flatMap((day) =>
        itemsToLog
          .filter((item) => item.fc)
          .map((item) => ({
            type: "expense" as const,
            amount: Number(item.fc.amount) * item.qty,
            date: day,
            description: item.fc.name + (item.qty > 1 ? ` (x${item.qty})` : ""),
            bankId: quickBankId,
            categoryId: item.fc.subCategoryId || item.fc.categoryId,
            reimbursable: quickReimbursable,
          }))
      );
      const res = await addTransactionsBatch(items);
      if (res.status !== "success") {
        showAlert(res.message || "Gagal mencatat transaksi.", "error");
        return;
      }
      setQuickQty({});
      setQuickReimbursable(false);
      setPickedDays(null);
      showAlert(`${items.length} transaksi untuk ${weekDays.length} hari berhasil dicatat!`, "success");
      return;
    }

    for (const item of itemsToLog) {
      if (!item.fc) continue;
      const totalAmount = item.fc.amount * item.qty;
      const suffix = item.qty > 1 ? ` (x${item.qty})` : "";

      await addTransaction({
        type: "expense",
        amount: totalAmount,
        date: quickDate,
        description: item.fc.name + suffix,
        bankId: quickBankId,
        categoryId: item.fc.subCategoryId || item.fc.categoryId,
        reimbursable: quickReimbursable,
      });
    }

    // Reset Counters
    setQuickQty({});
    setQuickReimbursable(false);
    showAlert("Semua transaksi cepat berhasil dicatat!", "success");
  };

  // Open Edit modal
  const handleEditClick = (tx: any) => {
    setEditTx(tx);
    setEditAmount(new Intl.NumberFormat("id-ID").format(tx.amount));
    setEditDate(tx.date);
    setEditDescription(tx.description);
    setEditBankId(tx.bankId);
    setEditDiscount(tx.discount ? new Intl.NumberFormat("id-ID").format(tx.discount) : "");
    setEditReimbursable(!!tx.reimbursable);

    setEditCategorySelect(tx.subCategoryId || tx.categoryId || "");

    setIsEditOpen(true);
  };

  // Submit Edit transaction
  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleanAmt = cleanNumber(editAmount);
    if (cleanAmt <= 0) {
      showAlert("Masukkan nominal transaksi!", "error");
      return;
    }

    let payload: any = {
      id: editTx.id,
      type: editTx.type,
      amount: cleanAmt,
      date: editDate,
      description: editDescription,
      bankId: editBankId,
    };

    payload.categoryId = editCategorySelect;
    payload.discount = cleanNumber(editDiscount);
    if (editTx.type === "expense") payload.reimbursable = editReimbursable;

    const res = await updateTransaction(payload);
    if (res.status === "success") {
      setIsEditOpen(false);
      setEditTx(null);
      showAlert("Transaksi berhasil diubah!", "success");
    } else {
      showAlert(res.message || "Gagal mengubah transaksi.", "error");
    }
  };

  // Delete transaction
  const handleDeleteClick = (id: string) => {
    showConfirm(
      "Hapus data transaksi ini?",
      async () => {
        const res = await deleteTransaction(id);
        if (res.status === "success") {
          showAlert("Transaksi berhasil dihapus!", "success");
        } else {
          showAlert(res.message || "Gagal menghapus transaksi.", "error");
        }
      },
      { title: "Hapus Transaksi", type: "danger" }
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Forms column */}
      <div className="lg:col-span-1 space-y-6">
        {/* Transaction logger form */}
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
          <div className="flex bg-slate-100 p-1 rounded-xl mb-5">
            <button
              onClick={() => switchSubTab("expense")}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                activeSubTab === "expense"
                  ? "bg-white text-rose-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Pengeluaran
            </button>
            <button
              onClick={() => switchSubTab("income")}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all ${
                activeSubTab === "income"
                  ? "bg-white text-emerald-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              Pemasukan
            </button>
            <button
              onClick={() => switchSubTab("transfer")}
              className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1 ${
                activeSubTab === "transfer"
                  ? "bg-white text-emerald-600 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Amount */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Nominal
              </label>
              <input
                type="text"
                required
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value, setAmount)}
                placeholder="Rp 0"
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm transition-all"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Date */}
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Tanggal
                </label>
                <DatePicker
                  value={date}
                  onChange={setDate}
                />
              </div>

              {/* Discount (only for expense) */}
              {activeSubTab === "expense" ? (
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Hemat / Diskon
                  </label>
                  <input
                    type="text"
                    value={discount}
                    onChange={(e) => handleAmountChange(e.target.value, setDiscount)}
                    placeholder="Rp 0"
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm transition-all"
                  />
                </div>
              ) : (
                <div />
              )}
            </div>

            {/* Category (regular transactions) */}
            {activeSubTab !== "transfer" && (
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  Kategori
                </label>
                <CategorySelect
                  categories={categories}
                  type={activeSubTab}
                  value={categorySelect}
                  onChange={setCategorySelect}
                />
              </div>
            )}

            {/* Ditanggung reimburse kantor (hanya pengeluaran) */}
            {activeSubTab === "expense" && (
              <ReimbursableCheckbox checked={reimbursable} onChange={setReimbursable} />
            )}

            {/* Bank Accounts */}
            <div className="grid grid-cols-2 gap-3">
              {/* Account / Source Account */}
              <div className="col-span-1">
                <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  {activeSubTab === "transfer" ? "Dari Rekening" : "Akun Bank"}
                </label>
                <select
                  required
                  value={bankId}
                  onChange={(e) => setBankId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm"
                >
                  <option value="">Pilih...</option>
                  {banks.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                      {b.id === defaultBankId ? " (default)" : ""}
                    </option>
                  ))}
                </select>
              </div>

              {/* Destination Account (transfer) */}
              {activeSubTab === "transfer" ? (
                <div className="col-span-1">
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                    Ke Rekening
                  </label>
                  <select
                    required
                    value={transferToBankId}
                    onChange={(e) => setTransferToBankId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm"
                  >
                    <option value="">Pilih...</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.id === defaultBankId ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div />
              )}
            </div>

            {/* Saran nominal bayar tagihan kartu kredit / paylater */}
            {isDebtTarget && (
              <div className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800">
                  <Sparkles className="h-3.5 w-3.5" />
                  {payoff.outstanding > 0
                    ? `Tagihan ${transferTarget.name}: ${formatRp(payoff.outstanding)}`
                    : `${transferTarget.name} lagi ga ada tagihan`}
                </p>
                {payoff.items.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {payoff.items.map((s) => {
                      const formatted = new Intl.NumberFormat("id-ID").format(s.amount);
                      const active = amount === formatted;
                      return (
                        <button
                          key={s.key}
                          type="button"
                          onClick={() => {
                            setAmount(formatted);
                            if (!description.trim()) setDescription(`Bayar ${transferTarget.name}`);
                          }}
                          className={`rounded-full border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                            active
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-emerald-200 bg-white text-emerald-800 hover:border-emerald-400"
                          }`}
                        >
                          {s.label} · {formatRp(s.amount)}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Description */}
            <div>
              <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Keterangan
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Makan siang, bensin, dll"
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm transition-all"
              />
            </div>

            <button
              type="submit"
              className={`w-full py-3 text-white rounded-xl font-bold text-sm shadow-md transition-transform hover:scale-[1.01] active:scale-[0.99] ${
                activeSubTab === "expense"
                  ? "bg-rose-500 shadow-rose-200/50 hover:bg-rose-600"
                  : activeSubTab === "income"
                  ? "bg-emerald-500 shadow-emerald-200/50 hover:bg-emerald-600"
                  : "bg-emerald-600 shadow-emerald-200/50 hover:bg-emerald-700"
              }`}
            >
              Simpan Transaksi
            </button>
          </form>
        </div>

        {/* Fast Log templates */}
        {fixedCosts.length > 0 && (
          <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm">
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider mb-4">
              Catat Cepat
            </h3>
            <form onSubmit={handleQuickSubmit} className="space-y-4">
              <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
                {(
                  [
                    ["day", "Satu hari"],
                    ["week", "Seminggu"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setQuickMode(mode)}
                    className={`rounded-lg py-1.5 text-xs font-bold transition-all ${
                      quickMode === mode ? "bg-white text-amber-600 shadow-sm" : "text-slate-500 hover:text-slate-700"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className={quickMode === "day" ? "grid grid-cols-2 gap-3" : ""}>
                <div>
                  <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                    Akun Bank
                  </label>
                  <select
                    required
                    value={quickBankId}
                    onChange={(e) => setQuickBankId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 p-2 text-xs bg-white focus:ring-2 focus:ring-emerald-500 outline-none shadow-sm"
                  >
                    <option value="">Pilih...</option>
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                        {b.id === defaultBankId ? " (default)" : ""}
                      </option>
                    ))}
                  </select>
                </div>
                {quickMode === "day" && (
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                      Tanggal
                    </label>
                    <DatePicker value={quickDate} onChange={setQuickDate} />
                  </div>
                )}
              </div>

              {quickMode === "week" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => moveWeek(-1)}
                      aria-label="Minggu sebelumnya"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <div className="text-center">
                      <p className="text-xs font-bold text-slate-700">{weekLabel(weekMonday)}</p>
                      {weekMonday === weekStart(todayYmd) && (
                        <p className="text-[10px] font-semibold text-amber-600">Minggu ini</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => moveWeek(1)}
                      aria-label="Minggu berikutnya"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-7 gap-1">
                    {thisWeek.map((d, i) => {
                      const on = weekDays.includes(d);
                      const logged = loggedDays.has(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleWeekDay(d)}
                          aria-pressed={on}
                          title={logged ? "Sudah ada transaksi template ini di hari ini" : undefined}
                          className={`relative flex flex-col items-center rounded-lg border py-1.5 transition-colors ${
                            on
                              ? "border-amber-500 bg-amber-500 text-white"
                              : "border-slate-200 bg-white text-slate-500 hover:border-amber-300"
                          } ${d > todayYmd && !on ? "opacity-50" : ""}`}
                        >
                          <span className="text-[10px] font-semibold">{DAY_SHORT[i]}</span>
                          <span className="text-xs font-bold tabular-nums">{Number(d.slice(8))}</span>
                          {logged && (
                            <span
                              className={`absolute right-1 top-1 h-1.5 w-1.5 rounded-full ${on ? "bg-white" : "bg-emerald-500"}`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  <p className="text-[10px] leading-relaxed text-slate-400">
                    Hari kerja otomatis tercentang. Klik hari untuk menambah/menghapus (mis. libur).
                    {loggedDays.size > 0 && " Titik hijau = sudah tercatat, dilewati otomatis."}
                  </p>
                </div>
              )}

              {/* Template Items List */}
              <div className="space-y-2 max-h-[250px] overflow-y-auto pr-1">
                {fixedCosts.map((fc) => (
                  <div
                    key={fc.id}
                    className="flex items-center justify-between p-2.5 border border-slate-100 rounded-xl hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex-1">
                      <p className="text-xs font-bold text-slate-700">{fc.name}</p>
                      <p className="text-[10px] text-rose-500 font-semibold mt-0.5">
                        {formatRp(fc.amount)}
                        {quickMode === "week" && <span className="font-medium text-slate-400"> / hari</span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 bg-slate-100 rounded-lg p-0.5 border border-slate-200 shrink-0">
                      <button
                        type="button"
                        onClick={() => updateQuickQty(fc.id, -1)}
                        className="w-6 h-6 flex items-center justify-center rounded bg-white text-slate-600 hover:text-rose-600 font-bold transition-all shadow-sm"
                      >
                        -
                      </button>
                      <span className="w-5 text-center text-xs font-bold text-slate-800">
                        {quickQty[fc.id] || 0}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuickQty(fc.id, 1)}
                        className="w-6 h-6 flex items-center justify-center rounded bg-white text-slate-600 hover:text-emerald-600 font-bold transition-all shadow-sm"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {duplicateDays.length > 0 && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    Sudah tercatat: <b>{duplicateText}</b>. Kalau disimpan lagi bisa dobel
                    {quickMode === "week" ? " — klik harinya untuk membatalkan." : "."}
                  </span>
                </div>
              )}
              {quickMode === "week" && selectedTemplates.length > 0 && weekDays.length === 0 && loggedDays.size > 0 && (
                <p className="rounded-xl bg-emerald-50 p-2.5 text-[11px] font-semibold text-emerald-700">
                  Semua hari kerja minggu ini sudah tercatat.
                </p>
              )}

              <ReimbursableCheckbox checked={quickReimbursable} onChange={setQuickReimbursable} />

              <button
                type="submit"
                className="w-full py-2.5 bg-amber-500 hover:bg-amber-600 text-white rounded-xl font-bold text-xs shadow-md shadow-amber-200/50 transition-all"
              >
                {quickMode === "week"
                  ? perDayTotal > 0 && weekDays.length > 0
                    ? `Catat ${weekDays.length} hari · ${formatRp(perDayTotal * weekDays.length)}`
                    : "Catat Seminggu"
                  : "Catat Transaksi Cepat"}
              </button>
            </form>
          </div>
        )}
      </div>

      {/* History column */}
      <div className="lg:col-span-2 min-w-0 space-y-6">
        {/* Transactions log list */}
        <div className="bg-white rounded-2xl p-4 sm:p-6 border border-slate-100 shadow-sm space-y-5">
          <div className="flex flex-col gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                Riwayat Transaksi
              </h3>
              <p className="text-[10px] text-slate-400 mt-0.5">Pilih tanggal atau bulan, lalu klik Proses untuk melihat riwayat.</p>
            </div>
            {/* History period filters */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (historyValue) setProcessedFilter({ mode: historyMode, value: historyValue });
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <div className="flex gap-1 rounded-xl bg-slate-100 p-1" role="group" aria-label="Periode riwayat">
                {(["daily", "monthly"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={historyMode === mode}
                    onClick={() => {
                      setHistoryMode(mode);
                      setProcessedFilter(null);
                    }}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold focus-visible:outline-2 focus-visible:outline-emerald-600 ${historyMode === mode ? "bg-white text-emerald-700 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
                  >
                    {mode === "daily" ? "Harian" : "Bulanan"}
                  </button>
                ))}
              </div>
              <label htmlFor="history-period" className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                {historyMode === "daily" ? "Tanggal:" : "Bulan:"}
              </label>
              <input
                id="history-period"
                type={historyMode === "daily" ? "date" : "month"}
                required
                value={historyValue}
                onChange={(e) => {
                  if (historyMode === "daily") setFilterDate(e.target.value);
                  else setFilterMonth(e.target.value);
                  setProcessedFilter(null);
                }}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 bg-white outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer shadow-sm"
              />
              <button
                type="submit"
                disabled={!historyValue}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Proses
              </button>
            </form>
          </div>

          <div className="custom-scrollbar space-y-5 max-h-[680px] overflow-y-auto pr-2 [scrollbar-gutter:stable]" role="region" aria-label="Daftar riwayat transaksi" tabIndex={0}>
            {!processedFilter ? (
              <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl">
                <Calendar className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-500">Klik Proses untuk menampilkan riwayat {historyMode === "daily" ? "tanggal" : "bulan"} yang dipilih.</p>
              </div>
            ) : filteredTransactionsGrouped.length === 0 ? (
              <div className="text-center py-12 border-2 border-dashed border-slate-100 rounded-2xl">
                <AlertCircle className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-xs text-slate-400 font-semibold">
                  Belum ada transaksi dicatat untuk {processedFilter.mode === "daily" ? "tanggal" : "bulan"} yang dipilih.
                </p>
              </div>
            ) : (
              filteredTransactionsGrouped.map((group) => {
                const dateObj = new Date(group.date + "T00:00:00");
                const dayLabel = dateObj.toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                });
                return (
                  <section key={group.date} aria-label={dayLabel}>
                    {/* Group Header */}
                    <div className="sticky top-0 z-10 flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2.5 rounded-lg border border-slate-100">
                      <div>
                        <h4 className="text-xs font-semibold text-slate-700">{dayLabel}</h4>
                        <p className="text-[10px] text-slate-500 mt-0.5">{group.items.length} transaksi</p>
                      </div>
                      <div className="text-right">
                        <p className="text-[9px] text-slate-500 mb-0.5">Pengeluaran</p>
                        <p className="text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {formatRp(group.total)}
                        </p>
                      </div>
                    </div>

                    {/* Group Items */}
                    <div className="divide-y divide-slate-100">
                      {group.items.map((tx) => {
                        const isInc = tx.type === "income";
                        const isTransfer =
                          tx.categoryName === "Transfer Masuk" ||
                          tx.categoryName === "Transfer Keluar";
                        const amtColor = isTransfer
                          ? "text-slate-600"
                          : isInc
                          ? "text-emerald-600"
                          : "text-rose-600";
                        const sign = isTransfer ? "" : isInc ? "+" : "-";

                        return (
                          <div
                            key={tx.id}
                            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 gap-y-1 px-2 py-3 sm:px-3 hover:bg-slate-50/70 transition-colors"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <div
                                className={`hidden sm:block shrink-0 p-2 rounded-lg ${
                                  isTransfer
                                    ? "bg-slate-100 text-slate-600"
                                    : isInc
                                    ? "bg-emerald-100 text-emerald-600"
                                    : "bg-rose-100 text-rose-600"
                                }`}
                              >
                                <CategoryIcon name={tx.categoryName || "Transaksi"} className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-slate-800 break-words">
                                  {tx.subCategoryName || tx.categoryName || "Transaksi"}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-1 break-words">
                                  {tx.description || tx.categoryName}
                                </p>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 mt-1.5 text-[10px] text-slate-500">
                                  {tx.subCategoryName && <span>{tx.categoryName}</span>}
                                  <span className="bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded">
                                    {tx.bankName}
                                  </span>
                                  {tx.reimbursable &&
                                    (() => {
                                      const cov = reimburseById.get(tx.id);
                                      const over = !cov || cov.covered === 0;
                                      const partial = !!cov && cov.covered > 0 && cov.personal > 0;
                                      return (
                                        <span
                                          className={`text-[8px] px-1.5 py-0.5 rounded border font-bold flex items-center gap-0.5 ${
                                            over || partial
                                              ? "bg-amber-50 text-amber-700 border-amber-100"
                                              : "bg-sky-50 text-sky-700 border-sky-100"
                                          }`}
                                        >
                                          <Briefcase className="w-2.5 h-2.5" />
                                          {over
                                            ? "Lewat limit · pribadi"
                                            : partial
                                              ? `Kantor · pribadi ${formatRp(cov!.personal)}`
                                              : "Ditanggung kantor"}
                                        </span>
                                      );
                                    })()}
                                  {tx.discount > 0 && (
                                    <span className="text-[8px] bg-emerald-50 text-emerald-600 px-1.5 py-0.5 rounded border border-emerald-100 font-bold flex items-center gap-0.5">
                                      <Percent className="w-2.5 h-2.5" /> Hemat {formatRp(tx.discount)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className={`text-xs font-bold tabular-nums whitespace-nowrap ${amtColor}`}>
                                {sign}
                                {formatRp(tx.amount)}
                              </span>

                              {/* Edit/Delete Actions */}
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  aria-label={`Edit transaksi ${tx.description || tx.subCategoryName || tx.categoryName}`}
                                  title="Edit transaksi"
                                  onClick={() => handleEditClick(tx)}
                                  className="p-2 hover:bg-slate-100 rounded-lg text-slate-400 hover:text-emerald-600 focus-visible:outline-2 focus-visible:outline-emerald-600"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  aria-label={`Hapus transaksi ${tx.description || tx.subCategoryName || tx.categoryName}`}
                                  title="Hapus transaksi"
                                  onClick={() => handleDeleteClick(tx.id)}
                                  className="p-2 hover:bg-rose-50 rounded-lg text-slate-400 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-rose-600"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Edit Modal */}
      <Modal
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setEditTx(null);
        }}
        title="Edit Transaksi"
      >
        {editTx && (
          <form onSubmit={handleEditSubmit} className="space-y-4">
            {/* Amount */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Nominal
              </label>
              <input
                type="text"
                required
                value={editAmount}
                onChange={(e) => handleAmountChange(e.target.value, setEditAmount)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              {/* Date */}
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Tanggal
                </label>
                <DatePicker
                  value={editDate}
                  onChange={setEditDate}
                />
              </div>

              {/* Discount */}
              {editTx.type === "expense" ? (
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Hemat / Diskon
                  </label>
                  <input
                    type="text"
                    value={editDiscount}
                    onChange={(e) => handleAmountChange(e.target.value, setEditDiscount)}
                    className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
                  />
                </div>
              ) : (
                <div />
              )}
            </div>

            {/* Category (only editable for non-transfers) */}
            {editTx.categoryName !== "Transfer Masuk" &&
              editTx.categoryName !== "Transfer Keluar" && (
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                    Kategori
                  </label>
                  <CategorySelect
                    categories={categories}
                    type={editTx.type}
                    value={editCategorySelect}
                    onChange={setEditCategorySelect}
                  />
                </div>
              )}

            {editTx.type === "expense" &&
              editTx.categoryName !== "Transfer Keluar" && (
                <ReimbursableCheckbox checked={editReimbursable} onChange={setEditReimbursable} />
              )}

            {/* Bank Account */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Akun Bank
              </label>
              <select
                required
                value={editBankId}
                onChange={(e) => setEditBankId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm bg-white focus:ring-2 focus:ring-emerald-500 outline-none"
              >
                {banks.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Description */}
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                Keterangan
              </label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditOpen(false);
                  setEditTx(null);
                }}
                className="flex-1 py-3 rounded-xl border border-slate-200 text-slate-600 font-semibold hover:bg-slate-50 text-sm transition-all"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-emerald-600 text-white font-semibold hover:bg-emerald-700 text-sm transition-all shadow-md shadow-emerald-100"
              >
                Simpan Perubahan
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}

/** Centang "ditanggung reimburse kantor" untuk pengeluaran transport/makan kerja. */
function ReimbursableCheckbox({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
        checked ? "border-sky-200 bg-sky-50/70" : "border-slate-200 bg-white hover:border-slate-300"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 size-4 shrink-0 accent-sky-600"
      />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <Briefcase className="w-3.5 h-3.5 text-sky-600" /> Ditanggung reimburse kantor
        </span>
        <span className="mt-0.5 block text-[10px] leading-relaxed text-slate-500">
          Centang untuk transport/makan kerja. Makan atau jajan pribadi biarkan kosong.
        </span>
      </span>
    </label>
  );
}
