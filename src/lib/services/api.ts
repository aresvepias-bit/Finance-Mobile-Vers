/** Aksi massal dari menu Riwayat Transaksi */
export type BulkTransactionAction =
  | { action: "reimbursable"; ids: string[]; reimbursable: boolean }
  | { action: "category"; ids: string[]; categoryId: string }
  | { action: "delete"; ids: string[] };

export interface BatchTransactionItem {
  type: "expense" | "income";
  amount: number;
  date: string;
  description?: string;
  bankId: string;
  categoryId: string;
  reimbursable?: boolean;
}

export interface ApiResult<T = any> {
  status: "success" | "error";
  message?: string;
  data?: T;
}

export interface ProfileUpdate {
  username?: string;
  email?: string;
  newPassword?: string;
  /** Wajib saat mengganti password atau email */
  currentPassword?: string;
}

const handleResponse = async (res: Response): Promise<ApiResult> => {
  try {
    const data = await res.json();
    // Sesi habis / tidak valid di endpoint data: minta aplikasi kembali ke layar login
    if (res.status === 401 && !res.url.includes("/api/auth/") && typeof window !== "undefined") {
      window.dispatchEvent(new Event("session-expired"));
    }
    if (!res.ok) {
      return { status: "error", message: data.message || "Request failed" };
    }
    return data;
  } catch (e) {
    return { status: "error", message: "Gagal memproses data server." };
  }
};

const sendJson = async (url: string, method: "POST" | "PUT", body: unknown) =>
  handleResponse(await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }));

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export const apiService = {
  // Auth APIs
  async login(email: string, password: string): Promise<ApiResult> {
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    return handleResponse(res);
  },

  async logout(): Promise<ApiResult> {
    const res = await fetch("/api/auth/logout", { method: "POST" });
    return handleResponse(res);
  },

  async getSession(): Promise<ApiResult> {
    const res = await fetch("/api/auth/session");
    return handleResponse(res);
  },

  async updateProfile(data: ProfileUpdate): Promise<ApiResult> {
    const res = await fetch("/api/auth/profile", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // User management (Superadmin)
  async getUsers(): Promise<ApiResult> {
    const res = await fetch("/api/users");
    return handleResponse(res);
  },

  async addUser(data: { username: string; email: string; password: string; role: string }): Promise<ApiResult> {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateUser(data: { id: string; username?: string; email?: string; role?: string; password?: string; unlock?: boolean }): Promise<ApiResult> {
    const res = await fetch("/api/users", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteUser(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/users?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Batch load
  async loadBatchData(): Promise<ApiResult> {
    const res = await fetch("/api/batch");
    return handleResponse(res);
  },

  // Categories
  async addCategory(name: string, type: string, parentId?: string): Promise<ApiResult> {
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, type, parentId }),
    });
    return handleResponse(res);
  },

  async updateCategory(id: string, name: string): Promise<ApiResult> {
    const res = await fetch("/api/categories", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name }),
    });
    return handleResponse(res);
  },

  async deleteCategory(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/categories?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Banks
  async addBank(name: string, accountNumber: string, initialBalance: number, accountType: string, walletName?: string): Promise<ApiResult> {
    const res = await fetch("/api/banks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, accountNumber, initialBalance, accountType, walletName }),
    });
    return handleResponse(res);
  },

  async updateBank(data: { id: string; name?: string; accountNumber?: string; walletName?: string }): Promise<ApiResult> {
    const res = await fetch("/api/banks", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteBank(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/banks?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Transactions
  async addTransaction(data: {
    type: string;
    amount: number;
    date: string;
    description: string;
    bankId: string;
    categoryId?: string;
    discount?: number;
    transferToBankId?: string;
    reimbursable?: boolean;
  }): Promise<ApiResult> {
    const res = await fetch("/api/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateTransaction(data: {
    id: string;
    type: string;
    amount: number;
    date: string;
    description: string;
    bankId: string;
    categoryId: string;
    discount?: number;
    reimbursable?: boolean;
  }): Promise<ApiResult> {
    const res = await fetch("/api/transactions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // AI (Gemini): tanya jawab & insight bulanan
  async aiChat(data: { month: string; wallet: string; messages: { role: "user" | "model"; text: string }[] }): Promise<ApiResult> {
    const res = await fetch("/api/ai/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async aiInsights(data: { month: string; wallet: string }): Promise<ApiResult> {
    const res = await fetch("/api/ai/insights", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async addTransactionsBatch(items: BatchTransactionItem[]): Promise<ApiResult> {
    const res = await fetch("/api/transactions/batch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    return handleResponse(res);
  },

  async bulkTransactions(data: BulkTransactionAction): Promise<ApiResult> {
    const res = await fetch("/api/transactions/bulk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteTransaction(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/transactions?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Budgets
  async saveBudget(month: string, categoryId: string, limit: number, note?: string): Promise<ApiResult> {
    const res = await fetch("/api/budgets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ month, categoryId, limit, note }),
    });
    return handleResponse(res);
  },

  async deleteBudget(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/budgets?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async copyBudgets(sourceMonth: string, targetMonth: string): Promise<ApiResult> {
    const res = await fetch("/api/budgets/copy", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sourceMonth, targetMonth }),
    });
    return handleResponse(res);
  },

  // Fixed Costs
  async addFixedCost(name: string, amount: number, categoryId: string): Promise<ApiResult> {
    const res = await fetch("/api/fixed-costs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, amount, categoryId }),
    });
    return handleResponse(res);
  },

  async deleteFixedCost(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/fixed-costs?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Deposits
  async addDeposit(data: {
    name: string;
    bankId: string;
    amount: number;
    rate: number;
    tenor: number;
    startDate: string;
    taxPct?: number;
    aro?: "none" | "principal" | "principal_interest";
    recordTransfer?: boolean;
  }): Promise<ApiResult> {
    return sendJson("/api/portfolio/deposits", "POST", data);
  },

  /** withdraw: cairkan; rollover: perpanjang; update: ubah nama/ARO/pajak */
  async depositAction(data: {
    id: string;
    action: "withdraw" | "rollover" | "update";
    date?: string;
    interest?: number;
    bankId?: string;
    rate?: number;
    tenor?: number;
    capitalize?: boolean;
    name?: string;
    aro?: "none" | "principal" | "principal_interest";
    taxPct?: number;
  }): Promise<ApiResult> {
    return sendJson("/api/portfolio/deposits", "PUT", data);
  },

  async deleteDeposit(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/deposits?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Cryptos
  async addCrypto(name: string, quantity: number, valueIdr: number): Promise<ApiResult> {
    const res = await fetch("/api/portfolio/cryptos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, quantity, valueIdr }),
    });
    return handleResponse(res);
  },

  async updateCrypto(id: string, name: string, quantity: number, valueIdr: number): Promise<ApiResult> {
    const res = await fetch("/api/portfolio/cryptos", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, name, quantity, valueIdr }),
    });
    return handleResponse(res);
  },

  async deleteCrypto(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/cryptos?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Investasi saham & kripto
  async addInvestmentTrade(data: {
    kind: "stock" | "crypto";
    symbol: string;
    name?: string;
    side: "buy" | "sell";
    date: string;
    quantity: number;
    price: number;
    fee: number;
    bankId?: string | null;
    broker?: string;
    note?: string;
    planId?: string;
  }): Promise<ApiResult> {
    const res = await fetch("/api/portfolio/investments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateInvestmentAsset(data: { id: string; name?: string; priceSource?: "auto" | "manual"; manualPrice?: number | null }): Promise<ApiResult> {
    const res = await fetch("/api/portfolio/investments", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteInvestmentTrade(tradeId: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/investments?tradeId=${encodeURIComponent(tradeId)}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async deleteInvestmentAsset(assetId: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/investments?assetId=${encodeURIComponent(assetId)}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async refreshInvestmentPrices(force = false): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/investments/prices${force ? "?force=1" : ""}`);
    return handleResponse(res);
  },

  async addDividend(data: { symbol: string; date: string; amount: number; bankId?: string | null; note?: string }): Promise<ApiResult> {
    return sendJson("/api/portfolio/investments", "POST", { ...data, kind: "stock", side: "dividend" });
  },

  async saveInvestmentPlan(data: {
    id?: string;
    kind?: "stock" | "crypto";
    symbol?: string;
    amount?: number;
    dayOfMonth?: number;
    bankId?: string | null;
    broker?: string;
    active?: boolean;
    skip?: boolean;
  }): Promise<ApiResult> {
    return sendJson("/api/portfolio/investments/plans", data.id ? "PUT" : "POST", { ...data, today: localToday() });
  },

  async deleteInvestmentPlan(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/investments/plans?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async savePriceAlert(data: { id?: string; assetId?: string; type?: string; value?: number; active?: boolean }): Promise<ApiResult> {
    return sendJson("/api/portfolio/investments/alerts", data.id ? "PUT" : "POST", data);
  },

  async deletePriceAlert(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/portfolio/investments/alerts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Ecommerce Platforms
  async addEcomPlatform(platform: string, storeName?: string): Promise<ApiResult> {
    const res = await fetch("/api/ecommerce/platforms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ platform, storeName }),
    });
    return handleResponse(res);
  },

  async deleteEcomPlatform(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/ecommerce/platforms?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Ecommerce Transactions
  async addEcomTransaction(data: {
    date: string;
    platformId: string;
    itemName: string;
    categoryId: string;
    amount: number;
    bankId: string;
    tenor: number;
  }): Promise<ApiResult> {
    const res = await fetch("/api/ecommerce/transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteEcomTransaction(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/ecommerce/transactions?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Inventory
  async addInventoryItem(data: {
    itemName: string;
    categoryId: string;
    purchasePrice: number;
    purchaseDate: string;
    lifespanMonths: number;
    condition: string;
    source?: string;
    ecomId?: string;
  }): Promise<ApiResult> {
    const res = await fetch("/api/inventory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateInventoryItem(data: {
    id: string;
    itemName: string;
    categoryId: string;
    purchasePrice: number;
    purchaseDate: string;
    lifespanMonths: number;
    condition: string;
  }): Promise<ApiResult> {
    const res = await fetch("/api/inventory", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteInventoryItem(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/inventory?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Settings
  async saveSetting(key: string, value: unknown): Promise<ApiResult> {
    const res = await fetch("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
    });
    return handleResponse(res);
  },

  // Import riwayat Gojek
  /** Password PDF dikirim sekali untuk membuka file di server, tidak disimpan. */
  async parseBankStatement(file: File, password: string): Promise<ApiResult & { needsPassword?: boolean }> {
    const form = new FormData();
    form.append("file", file);
    if (password) form.append("password", password);
    const res = await fetch("/api/import/statement/parse", { method: "POST", body: form });
    const data = await res.json().catch(() => ({ status: "error", message: "Gagal memproses data server." }));
    if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event("session-expired"));
    return data;
  },

  async importStatementInterest(data: { bankId: string; categoryId?: string | null; accountNo: string; rows: { date: string; amount: number; balance: number | null }[] }): Promise<ApiResult> {
    return sendJson("/api/import/statement", "POST", data);
  },

  async parseGojekPdf(file: File): Promise<ApiResult> {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/import/gojek/parse", { method: "POST", body: form });
    return handleResponse(res);
  },

  async importGojek(rows: Record<string, unknown>[]): Promise<ApiResult> {
    const res = await fetch("/api/import/gojek", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rows }),
    });
    return handleResponse(res);
  },

  // Pockets (pos alokasi)
  async savePocket(data: Record<string, unknown>): Promise<ApiResult> {
    const res = await fetch("/api/pockets", {
      method: data.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deletePocket(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/pockets?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async addPocketEntry(data: { pocketId: string; type: "deposit" | "withdraw"; amount: number; date?: string; note?: string }): Promise<ApiResult> {
    const res = await fetch("/api/pockets/entries", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deletePocketEntry(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/pockets/entries?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async allocatePockets(data: { month: string; date?: string; allocations: { pocketId: string; amount: number }[] }): Promise<ApiResult> {
    const res = await fetch("/api/pockets/allocate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // Installments (cicilan)
  async saveInstallment(data: Record<string, unknown>): Promise<ApiResult> {
    const res = await fetch("/api/installments", {
      method: data.id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteInstallment(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/installments?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },

  async payInstallment(data: { id: string; date?: string; bankId?: string; amount?: number }): Promise<ApiResult> {
    const res = await fetch("/api/installments/pay", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async undoInstallmentPayment(paymentId: string): Promise<ApiResult> {
    const res = await fetch(`/api/installments/pay?paymentId=${paymentId}`, { method: "DELETE" });
    return handleResponse(res);
  },

  // Subscriptions
  async addSubscription(data: {
    name: string;
    email?: string;
    amount: number;
    billingCycle: string;
    dueDate: string;
    categoryId: string;
    bankId: string;
  }): Promise<ApiResult> {
    const res = await fetch("/api/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateSubscription(data: {
    id: string;
    name: string;
    email?: string;
    amount: number;
    billingCycle: string;
    dueDate: string;
    categoryId: string;
    bankId: string;
    status: string;
  }): Promise<ApiResult> {
    const res = await fetch("/api/subscriptions", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async deleteSubscription(id: string): Promise<ApiResult> {
    const res = await fetch(`/api/subscriptions?id=${id}`, { method: "DELETE" });
    return handleResponse(res);
  },
};
