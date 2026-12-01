"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useAppState } from "@/hooks/useAppState";
import { apiService } from "@/lib/services/api";
import { ROLES, ROLE_INFO, PASSWORD_RULE, isValidEmail, passwordProblem, type Role, type UserRecord } from "@/lib/users";
import { Lock, Mail, Pencil, Plus, Trash2, Unlock, Users, X } from "lucide-react";

const emptyForm = { id: "", username: "", email: "", password: "", role: "admin" as Role };

const ROLE_BADGE: Record<Role, string> = {
  superadmin: "bg-amber-50 text-amber-700 border-amber-100",
  admin: "bg-emerald-50 text-emerald-700 border-emerald-100",
  viewer: "bg-slate-100 text-slate-600 border-slate-200",
};

export function UserManagementView() {
  const { user, showAlert, showConfirm } = useAppState();

  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(emptyForm);

  // Tanpa dependensi showAlert (dibuat ulang tiap render) supaya efek muat tidak berulang terus
  const loadUsers = useCallback(
    () =>
      apiService.getUsers().then((res) => {
        if (res.status === "success") {
          setUsers(res.data || []);
          setLoadError("");
        } else {
          setLoadError(res.message || "Gagal memuat daftar user.");
        }
        setLoadingUsers(false);
      }),
    []
  );

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const startEdit = (u: UserRecord) => setForm({ id: u.id, username: u.username, email: u.email || "", password: "", role: u.role });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const username = form.username.trim();
    const email = form.email.trim();

    if (!username || !email || (!form.id && !form.password)) {
      showAlert(form.id ? "Username dan email wajib diisi!" : "Username, email, dan password wajib diisi!", "error");
      return;
    }
    if (username.includes("@")) {
      showAlert("Username tidak boleh mengandung @ (pakai kolom email).", "error");
      return;
    }
    if (!isValidEmail(email)) {
      showAlert("Format email tidak valid!", "error");
      return;
    }
    const problem = form.password ? passwordProblem(form.password) : null;
    if (problem) {
      showAlert(problem, "error");
      return;
    }

    setSaving(true);
    const res = form.id
      ? await apiService.updateUser({ id: form.id, username, email, role: form.role, password: form.password || undefined })
      : await apiService.addUser({ username, email, password: form.password, role: form.role });
    setSaving(false);

    if (res.status === "success") {
      showAlert(
        form.id ? `Perubahan ${username} tersimpan.` : `${username} bisa login dengan ${email.toLowerCase()}.`,
        "success",
        form.id ? "User diperbarui" : "User ditambahkan"
      );
      setForm(emptyForm);
      loadUsers();
    } else {
      showAlert(res.message || "Gagal menyimpan user.", "error");
    }
  };

  const handleUnlock = async (u: UserRecord) => {
    const res = await apiService.updateUser({ id: u.id, unlock: true });
    if (res.status === "success") {
      showAlert(`${u.username} bisa login lagi.`, "success", "Kunci dibuka");
      loadUsers();
    } else {
      showAlert(res.message || "Gagal membuka kunci.", "error");
    }
  };

  const handleDelete = (u: UserRecord) => {
    showConfirm(
      `Hapus user ${u.username}? Akun ini tidak bisa login lagi. Data keuangan tidak ikut terhapus.`,
      async () => {
        const res = await apiService.deleteUser(u.id);
        if (res.status === "success") {
          if (form.id === u.id) setForm(emptyForm);
          showAlert(`${u.username} dihapus.`, "success", "User dihapus");
          loadUsers();
        } else {
          showAlert(res.message || "Gagal menghapus user.", "error");
        }
      },
      { title: "Hapus User", type: "danger" }
    );
  };

  const inputCls = "w-full rounded-xl border border-slate-200 p-3 text-sm focus:ring-2 focus:ring-emerald-500 outline-none bg-white";
  const labelCls = "block text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1.5";
  const roleCount = (role: Role) => users.filter((u) => u.role === role).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Form user */}
      <div className="lg:col-span-1">
        <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm lg:sticky lg:top-6">
          <div className="flex items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-emerald-50 text-emerald-600 rounded-xl">
                <Users className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">{form.id ? "Ubah User" : "Tambah User"}</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Semua user memakai data keuangan yang sama</p>
              </div>
            </div>
            {form.id && (
              <button type="button" onClick={() => setForm(emptyForm)} className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100" title="Batal ubah">
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label className={labelCls}>Username</label>
              <input
                required
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                maxLength={40}
                placeholder="istri, ayah, dll"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Email Login</label>
              <input
                type="email"
                required
                autoCapitalize="none"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="nama@email.com"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>
                {form.id ? (
                  <>
                    Reset Password <span className="normal-case font-semibold text-slate-300">(kosongkan bila tidak diubah)</span>
                  </>
                ) : (
                  "Password Awal"
                )}
              </label>
              <input
                type="password"
                autoComplete="new-password"
                maxLength={128}
                required={!form.id}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="Minimal 8 karakter"
                className={inputCls}
              />
              <p className="text-[10px] text-slate-400 font-semibold mt-1.5">{PASSWORD_RULE} Berikan ke user lewat jalur pribadi.</p>
            </div>

            <div>
              <label className={labelCls}>Peran</label>
              <div className="space-y-2">
                {ROLES.map((role) => {
                  const active = form.role === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setForm({ ...form, role })}
                      className={`w-full text-left rounded-xl border px-3 py-2.5 transition-all ${
                        active ? "border-emerald-500 bg-emerald-50/60 ring-1 ring-emerald-500" : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <span className="block text-xs font-bold text-slate-800">{ROLE_INFO[role].label}</span>
                      <span className="block text-[10px] text-slate-500 font-semibold mt-0.5">{ROLE_INFO[role].description}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-sm shadow-md shadow-emerald-100 flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <Plus className="w-4 h-4" /> {saving ? "Menyimpan..." : form.id ? "Simpan Perubahan" : "Tambah User"}
            </button>
          </form>
        </div>
      </div>

      {/* Ringkasan + daftar user */}
      <div className="lg:col-span-2 space-y-6">
        <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 shadow-lg relative overflow-hidden">
          <div className="absolute -right-16 -top-16 w-56 h-56 rounded-full bg-emerald-500/10 blur-2xl pointer-events-none" />
          <div className="relative">
            <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Total User</p>
            <p className="text-3xl font-black mt-1 tabular-nums">{loadingUsers ? "—" : users.length}</p>
          </div>
          <div className="relative grid grid-cols-3 gap-3 mt-5">
            {ROLES.map((role) => (
              <div key={role} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-widest text-slate-400 truncate">{ROLE_INFO[role].label}</p>
                <p className="text-sm font-black mt-1 tabular-nums">{loadingUsers ? "—" : roleCount(role)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-100 shadow-sm divide-y divide-slate-100">
          {loadingUsers ? (
            <p className="p-6 text-center text-xs font-semibold text-slate-400">Memuat daftar user...</p>
          ) : loadError ? (
            <p className="p-6 text-center text-xs font-semibold text-rose-600">{loadError}</p>
          ) : users.length === 0 ? (
            <p className="p-6 text-center text-xs font-semibold text-slate-400">Belum ada user.</p>
          ) : (
            users.map((u) => {
              const isSelf = u.username === user?.username;
              return (
                <div key={u.id} className={`p-4 flex items-center gap-3 ${form.id === u.id ? "bg-emerald-50/40" : ""}`}>
                  <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center text-sm font-black uppercase shrink-0">
                    {u.username.slice(0, 1)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-slate-800 truncate">{u.username}</span>
                      <span className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md border ${ROLE_BADGE[u.role] || ROLE_BADGE.viewer}`}>
                        {ROLE_INFO[u.role]?.label || u.role}
                      </span>
                      {isSelf && <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-100">Anda</span>}
                      {u.lockedUntil && (
                        <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-100 flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" /> Terkunci
                        </span>
                      )}
                    </div>
                    <p className={`text-[11px] font-semibold mt-0.5 truncate flex items-center gap-1 ${u.email ? "text-slate-500" : "text-amber-600"}`}>
                      <Mail className="w-3 h-3 shrink-0" />
                      {u.email || "Belum ada email, belum bisa login pakai email"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {u.lockedUntil && (
                      <button onClick={() => handleUnlock(u)} className="p-2 rounded-lg text-slate-400 hover:bg-emerald-50 hover:text-emerald-600" title="Buka kunci">
                        <Unlock className="w-4 h-4" />
                      </button>
                    )}
                    {isSelf ? (
                      // Akun sendiri: ganti email/password wajib pakai password saat ini, jadi lewat Profil
                      <span className="text-[10px] font-semibold text-slate-400 text-right leading-tight max-w-28">
                        Ubah di Pengaturan → Profil
                      </span>
                    ) : (
                      <>
                        <button onClick={() => startEdit(u)} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700" title="Ubah">
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button onClick={() => handleDelete(u)} className="p-2 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600" title="Hapus">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
