"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function safeNext(next: string | null): string {
  // Only allow same-site admin paths, to avoid open redirects.
  if (next && next.startsWith("/admin") && !next.startsWith("//")) return next;
  return "/admin/products";
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error || "Login failed.");
        setLoading(false);
        return;
      }
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  }

  return (
    <form className="admin-login-card" onSubmit={onSubmit}>
      <div className="admin-login-brand">
        <img src="/images/logo.png" alt="" className="admin-header-logo-img" />
        <span className="admin-header-brand-title">
          QUANTUMWEAR<span className="logo-x">X</span>
        </span>
      </div>
      <span className="admin-header-portal-badge">ADMIN PORTAL</span>
      <h1 className="admin-login-title">Sign in</h1>

      <label className="admin-login-label" htmlFor="admin-email">Email</label>
      <input
        id="admin-email"
        type="email"
        autoComplete="username"
        required
        className="admin-login-input"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />

      <label className="admin-login-label" htmlFor="admin-password">Password</label>
      <input
        id="admin-password"
        type="password"
        autoComplete="current-password"
        required
        className="admin-login-input"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
      />

      {error && (
        <p className="admin-login-error" role="alert">
          {error}
        </p>
      )}

      <button type="submit" className="admin-login-button" disabled={loading}>
        {loading ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <div className="admin-login-root">
      <Suspense fallback={null}>
        <LoginForm />
      </Suspense>
    </div>
  );
}
