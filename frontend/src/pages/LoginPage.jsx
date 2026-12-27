import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AlertCircle, Loader2, LogIn } from "lucide-react";
import { useAuth } from "../context/useAuth";
import AuthShell from "../components/AuthShell";

export default function LoginPage() {
  const { isAuthenticated, isAuthLoading, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isAuthLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!email.trim() || !password) {
      setErrorMessage("Email and password are required.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await login({ email: email.trim(), password });
      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message || "Invalid email or password."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      heading="Log in"
      footer={
        <p className="text-sm text-muted">
          <span>New here? </span>
          <Link
            to="/signup"
            className="font-semibold text-four underline decoration-four/70 underline-offset-4 transition-colors hover:text-navy hover:decoration-navy"
          >
            Create an account
          </Link>
        </p>
      }
    >
      {errorMessage && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-xl border border-ball/25 bg-ball/[0.06] px-3.5 py-3 text-sm font-medium text-ball-dark"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ball" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5" aria-label="Log in">
        <div>
          <label
            htmlFor="login-email"
            className="mb-2 block text-[15px] font-medium text-navy"
          >
            Email
          </label>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="fan@krikbuzz.live"
            className="field min-h-[56px]"
          />
        </div>

        <div>
          <label
            htmlFor="login-password"
            className="mb-2 block text-[15px] font-medium text-navy"
          >
            Password
          </label>
          <input
            id="login-password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Enter your password"
            className="field min-h-[56px]"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="btn btn-primary mt-2 h-[60px] min-h-[60px] w-full text-base"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              Logging in...
            </>
          ) : (
            <>
              <LogIn className="h-5 w-5" aria-hidden="true" />
              Log in
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
