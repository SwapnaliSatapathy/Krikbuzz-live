import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { AlertCircle, Loader2, UserPlus } from "lucide-react";
import { useAuth } from "../context/useAuth";
import AuthShell from "../components/AuthShell";

export default function SignupPage() {
  const { isAuthenticated, isAuthLoading, signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isAuthLoading && isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!name.trim() || !email.trim() || !password) {
      setErrorMessage("Name, email and password are required.");
      return;
    }

    if (password.length < 6) {
      setErrorMessage("Password must be at least 6 characters.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      await signup({
        name: name.trim(),
        email: email.trim(),
        password,
      });
      navigate("/", { replace: true });
    } catch (error) {
      setErrorMessage(
        error?.response?.data?.message || "Signup failed. Please try again."
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthShell
      heading="Sign up"
      footer={
        <p className="text-sm text-muted">
          <span>Already have an account? </span>
          <Link
            to="/login"
            className="font-semibold text-four underline decoration-four/70 underline-offset-4 transition-colors hover:text-navy hover:decoration-navy"
          >
            Log in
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

      <form onSubmit={handleSubmit} className="space-y-5" aria-label="Sign up">
        <div>
          <label
            htmlFor="signup-name"
            className="mb-2 block text-[15px] font-medium text-navy"
          >
            Name
          </label>
          <input
            id="signup-name"
            type="text"
            autoComplete="name"
            required
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="Your display name"
            className="field min-h-[56px]"
          />
        </div>

        <div>
          <label
            htmlFor="signup-email"
            className="mb-2 block text-[15px] font-medium text-navy"
          >
            Email
          </label>
          <input
            id="signup-email"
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
            htmlFor="signup-password"
            className="mb-2 block text-[15px] font-medium text-navy"
          >
            Password
          </label>
          <input
            id="signup-password"
            type="password"
            autoComplete="new-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMessage) setErrorMessage(null);
            }}
            placeholder="At least 6 characters"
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
              Creating account...
            </>
          ) : (
            <>
              <UserPlus className="h-5 w-5" aria-hidden="true" />
              Create account
            </>
          )}
        </button>
      </form>
    </AuthShell>
  );
}
