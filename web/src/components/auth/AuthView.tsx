'use client';

/**
 * @file AuthView.tsx
 * @description Login, Registration, and Complete Profile screen for Gigan Finance Web.
 */

import { Lock, Mail, MapPin, Phone, ShieldCheck, User, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import React, { useMemo, useState } from 'react';
import { INDONESIAN_CITY_COORDS } from '../../constants/indonesianRegions';
import { useGiganApp } from '../../contexts/GiganAppContext';
import {
  normalizeWhatsAppNumber,
  userAdminRepository,
} from '../../repositories/userAdminRepository';
import { supabase } from '../../services/supabaseClient';
import { fromSupabaseError } from '../../utils/errors';

export function AuthView(): React.JSX.Element {
  const router = useRouter();
  const { userId, isSuperAdmin, profile, refreshAdminData } = useGiganApp();
  const needsProfileCompletion = Boolean(userId && !isSuperAdmin && !profile);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [province, setProvince] = useState('DKI Jakarta');
  const [city, setCity] = useState('Jakarta Selatan');
  const [address, setAddress] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const provinces = useMemo(
    () => Array.from(new Set(INDONESIAN_CITY_COORDS.map((c) => c.province))),
    [],
  );

  const citiesForProvince = useMemo(
    () => INDONESIAN_CITY_COORDS.filter((c) => c.province === province),
    [province],
  );

  const handleProvinceChange = (nextProv: string) => {
    setProvince(nextProv);
    const firstCity = INDONESIAN_CITY_COORDS.find((c) => c.province === nextProv);
    if (firstCity) setCity(firstCity.city);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.trim() || !password) {
      setError('Email dan kata sandi wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const { data: signInData, error: authErr } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (authErr) throw fromSupabaseError(authErr);
      const user = signInData.user;
      const role = user?.app_metadata?.role ?? user?.user_metadata?.role ?? '';
      if (
        (user?.email ?? '').trim().toLowerCase() === 'giganfinance@gmail.com' ||
        role === 'superadmin'
      ) {
        router.replace('/admin');
        return;
      }
      await refreshAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal masuk.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);

    if (fullName.trim().length < 2) {
      setError('Nama lengkap minimal 2 karakter.');
      return;
    }
    const normWa = normalizeWhatsAppNumber(whatsappNumber);
    if (!/^628[0-9]{7,13}$/.test(normWa)) {
      setError('Nomor WhatsApp tidak valid (contoh: 081234567890).');
      return;
    }
    if (address.trim().length < 5) {
      setError('Alamat lengkap minimal 5 karakter.');
      return;
    }
    if (!email.trim() || password.length < 8) {
      setError('Email wajib diisi dan kata sandi minimal 8 karakter.');
      return;
    }
    if (!acceptPrivacy) {
      setError('Anda wajib menyetujui Prinsip Privasi & Ketentuan Layanan.');
      return;
    }

    setLoading(true);
    try {
      const uniq = await userAdminRepository.checkRegistrationUniqueness({
        email,
        whatsappNumber: normWa,
      });
      if (!uniq.ok) {
        setError(uniq.message || 'Email atau nomor WhatsApp sudah terdaftar.');
        return;
      }

      const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            full_name: fullName.trim(),
          },
        },
      });
      if (signUpErr) throw fromSupabaseError(signUpErr);

      const coord = INDONESIAN_CITY_COORDS.find(
        (c) => c.province === province && c.city === city,
      );

      if (signUpData.session) {
        await userAdminRepository.completeRegistration({
          fullName: fullName.trim(),
          address: address.trim(),
          whatsappNumber: normWa,
          province,
          city,
          latitude: coord?.latitude ?? null,
          longitude: coord?.longitude ?? null,
        });
        await refreshAdminData();
      } else {
        setInfo(
          'Pendaftaran berhasil! Silakan cek kotak masuk email Anda untuk konfirmasi sebelum masuk.',
        );
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mendaftar.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (fullName.trim().length < 2 || address.trim().length < 5) {
      setError('Nama lengkap dan alamat lengkap wajib diisi.');
      return;
    }
    setLoading(true);
    try {
      const coord = INDONESIAN_CITY_COORDS.find(
        (c) => c.province === province && c.city === city,
      );
      await userAdminRepository.completeRegistration({
        fullName: fullName.trim(),
        address: address.trim(),
        whatsappNumber: whatsappNumber ? normalizeWhatsAppNumber(whatsappNumber) : null,
        province,
        city,
        latitude: coord?.latitude ?? null,
        longitude: coord?.longitude ?? null,
      });
      await refreshAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal melengkapi profil.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-teal-50 via-slate-50 to-emerald-50 px-4 py-10">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <img
            src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ''}/logo.png`}
            alt="Gigan Finance"
            className="h-12 w-12 rounded-xl object-cover shadow-sm ring-1 ring-teal-600/20"
          />
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Gigan Finance Web
            </h1>
            <p className="text-xs text-slate-500">
              Pencatatan Keuangan Personal &amp; Keluarga · Privacy-First
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900">
          <div className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <div>
              <p className="font-semibold">Jaminan Privasi 100% Data Keuangan</p>
              <p className="mt-0.5 text-teal-800">
                Seluruh nominal transaksi, saldo, tabungan, dan goals disimpan di{' '}
                <strong>Google Spreadsheet milik Anda sendiri</strong> dan cache lokal browser.
                Server hanya menyimpan identitas akun &amp; workspace.
              </p>
            </div>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
        {info && (
          <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
            {info}
          </div>
        )}

        {needsProfileCompletion ? (
          <form onSubmit={handleCompleteProfile} className="space-y-4">
            <h2 className="text-base font-bold text-slate-900">Lengkapi Biodata Akun</h2>
            <p className="text-xs text-slate-500">
              Lengkapi biodata untuk membuat Personal Workspace Anda secara otomatis.
            </p>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nama Lengkap *
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Budi Santoso"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Nomor WhatsApp
              </label>
              <input
                type="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="081234567890"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Provinsi</label>
                <select
                  value={province}
                  onChange={(e) => handleProvinceChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kota</label>
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                >
                  {citiesForProvince.map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Alamat Lengkap *
              </label>
              <textarea
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Jl. Sudirman No. 10..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                required
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              {loading ? 'Menyimpan...' : 'Simpan & Masuk ke Dashboard'}
            </button>
          </form>
        ) : (
          <>
            <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'login'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  mode === 'register'
                    ? 'bg-white text-teal-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Akun Baru
              </button>
            </div>

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Email</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
                      required
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
                >
                  {loading ? 'Memproses...' : 'Masuk ke Gigan Finance'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3.5">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Nama Lengkap *
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Budi Santoso"
                        className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      No. WhatsApp *
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                      <input
                        type="tel"
                        value={whatsappNumber}
                        onChange={(e) => setWhatsappNumber(e.target.value)}
                        placeholder="081234567890"
                        className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Provinsi *
                    </label>
                    <select
                      value={province}
                      onChange={(e) => handleProvinceChange(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                    >
                      {provinces.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kota / Kab *
                    </label>
                    <select
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                    >
                      {citiesForProvince.map((c) => (
                        <option key={c.city} value={c.city}>
                          {c.city}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Alamat Lengkap *
                  </label>
                  <div className="relative">
                    <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Jl. Merdeka No. 45, RT 02/03"
                      className="w-full rounded-xl border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-teal-500"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Email *
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                      required
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Kata Sandi (min. 8) *
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Min. 8 karakter"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-teal-500"
                      required
                    />
                  </div>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-600">
                  <input
                    type="checkbox"
                    checked={acceptPrivacy}
                    onChange={(e) => setAcceptPrivacy(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                  />
                  <span>
                    Saya menyetujui Kebijakan Privasi &amp; Ketentuan Layanan Gigan Finance.
                  </span>
                </label>

                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-teal-600 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  {loading ? 'Mendaftarkan...' : 'Daftar & Buat Workspace Personal'}
                </button>
              </form>
            )}

            <div className="mt-5 border-t border-slate-100 pt-4 text-center">
              <Link
                href="/admin"
                className="text-xs font-semibold text-slate-500 transition hover:text-teal-700"
              >
                Masuk sebagai Super Admin / Developer &rarr;
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
